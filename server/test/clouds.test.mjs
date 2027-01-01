// The clouds of the world without the internet: a made-up forecast, packed here as ECMWF packs its own.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { inflateSync } from 'node:zlib'
import { readField, unpack } from '../sources/grib.mjs'
import { clouds, nearest, placesIn } from '../sources/ecmwf.mjs'
import { half, openClouds, picture, png } from '../clouds.mjs'

let seed = 7; const chance = () => (seed = (seed * 48271) % 2147483647) / 2147483647
/// Packs numbers after CCSDS 121.0-B. Each block takes any of the ways that can hold it, so that all of them are tried. `used` counts them.
function packed(values, { bits, block, often }, used = {}) {
  const out = []; let n = 0, byte = 0; const put = (v, k) => { for (let i = k - 1; i >= 0; i--) { byte = (byte << 1) | ((v >> i) & 1); if (++n % 8 === 0) { out.push(byte); byte = 0 } } }, zeros = k => { for (let i = 0; i < k; i++) put(0, 1); put(1, 1) }
  const idBits = bits > 8 ? 4 : 3, plain = 2 ** idBits - 1, most = 2 ** bits - 1, half = 2 ** (bits - 1), size = block * often
  for (let o = 0; o < values.length; o += size) {
    const part = values.slice(o, o + size); while (part.length % block) part.push(part.at(-1))
    const steps = part.map((v, i) => { if (!i) return v; const was = part[i - 1], d = v - was, room = was >= half ? most - was : was; return Math.abs(d) <= room ? (d >= 0 ? 2 * d : -2 * d - 1) : was >= half ? most - v : v })
    for (let b = 0, blocks = steps.length / block; b < blocks;) {
      const s = steps.slice(b * block, (b + 1) * block), first = b ? 0 : 1, rest = s.slice(first), sum = rest.reduce((a, v) => a + v, 0), ref = () => { if (first) put(s[0], bits) }, name = k => { used[k] = (used[k] ?? 0) + 1 }
      if (!sum) {
        let many = 1; const end = Math.min(blocks, (Math.floor(b / 64) + 1) * 64); while (b + many < end && steps.slice((b + many) * block, (b + many + 1) * block).every(v => !v)) many++
        const toEnd = many >= 5 && b + many === Math.min(often, (Math.floor(b / 64) + 1) * 64); name(toEnd ? 'zeros to the end' : 'zeros'); put(0, idBits); put(0, 1); ref(); zeros(toEnd ? 4 : many < 5 ? many - 1 : many); b += many; continue
      }
      if (s.every((v, i) => i % 2 || (i || !first ? v : 0) + s[i + 1] <= 12) && chance() < 0.7) { name('pairs'); put(0, idBits); put(1, 1); ref(); for (let i = 0; i < block; i += 2) { const a = i || !first ? s[i] : 0, c = s[i + 1]; zeros((a + c) * (a + c + 1) / 2 + c) } }
      else if (chance() < 0.2) { name('plain'); put(plain, idBits); for (const v of s) put(v, bits) }
      else { const k = Math.min(plain - 2, Math.max(0, Math.round(Math.log2(sum / block + 1)))); name(`split ${k}`); put(k + 1, idBits); ref(); for (const v of rest) zeros(v >> k); if (k) for (const v of rest) put(v & (2 ** k - 1), k) }
      b++
    }
  }
  while (n % 8) put(0, 1); return Buffer.from(out)
}
/// Like clouds: wide clear and closed parts, and soft or wild edges between them.
const like = (count, most) => { const v = []; let now = 0, kind = 0; for (let i = 0; i < count; i++) { if (i % 97 === 0) kind = Math.floor(chance() * 4); now = kind === 0 ? 0 : kind === 1 ? most : kind === 2 ? Math.min(most, Math.max(0, now + Math.round((chance() - 0.5) * 3))) : Math.floor(chance() * (most + 1)); v.push(now) } return v }
test('every way of packing is read back', () => {
  for (const how of [{ bits: 7, block: 32, often: 128 }, { bits: 12, block: 16, often: 64 }, { bits: 8, block: 8, often: 10 }]) for (const count of [1, 31, 4096, 20_011]) { const v = like(count, how.bits === 7 ? 64 : 2 ** how.bits - 1), used = {}; if (count > 9999) v.fill(0, 4000, 13_000); assert.deepEqual([...unpack(packed(v, how, used), { ...how, count })], v); if (how.bits === 7 && count > 9999) assert(['zeros', 'zeros to the end', 'pairs', 'plain', 'split 0', 'split 3'].every(k => used[k]), JSON.stringify(used)) }
  assert.throws(() => unpack(Buffer.alloc(3), { bits: 7, block: 32, often: 128, count: 5000 }), /too early/); assert.throws(() => unpack(Buffer.alloc(30), { bits: 7, block: 32, often: 128, count: 5000 }), /too early/); assert.throws(() => unpack(Buffer.alloc(3), { bits: 30, block: 32, often: 128, count: 5 }), /not known/)
})

const HOUR = 3600e3, NX = 48, NY = 25
/// One field as a GRIB2 file. Its first column is at 180 degrees, as that of ECMWF.
function field(values, { run, hours, over = {} }) {
  const part = (k, long, fill) => { const b = Buffer.alloc(long); b.writeUInt32BE(long); b[4] = k; fill(b); return b }, d = new Date(run), how = { bits: 7, block: 32, often: 128 }; seed = 7 /* the same field has the same bytes each time */; const data = packed(values, how)
  const body = Buffer.concat([
    part(1, 21, b => { b.writeUInt16BE(d.getUTCFullYear(), 12); b.set([d.getUTCMonth() + 1, d.getUTCDate(), d.getUTCHours(), 0, 0], 14) }), part(3, 72, b => { b.writeUInt32BE(NX * NY, 6); b.writeUInt32BE(NX, 30); b.writeUInt32BE(NY, 34); b.writeUInt32BE(90e6, 46); b.writeUInt32BE(over.west ?? 180e6, 50); b.writeUInt32BE(7.5e6, 63); b.writeUInt32BE(7.5e6, 67) }),
    part(4, 34, b => { b.set([6, 193], 9); b.writeUInt32BE(hours, 18) }), part(5, 25, b => { b.writeUInt32BE(NX * NY, 5); b.writeUInt16BE(over.template ?? 42, 9); b.writeUInt16BE(0x8006, 15); b[19] = 7; b[21] = 14; b[22] = 32; b.writeUInt16BE(128, 23) }), part(6, 6, b => { b[5] = 255 }), part(7, 5 + data.length, b => data.copy(b, 5)), Buffer.from('7777')])
  const head = Buffer.alloc(16); head.write('GRIB'); head[7] = 2; head.writeBigUInt64BE(BigInt(16 + body.length), 8); return Buffer.concat([head, body])
}
const all = v => Array(NX * NY).fill(v)
/// Runs that are there: low clouds only in the first column, high ones everywhere.
function world(t, over = {}) {
  const root = mkdtempSync(join(tmpdir(), 'clouds-')), state = { time: Date.UTC(2027, 0, 1, 10, 20), asked: [], missing: [], broken: [], low: all(0).map((_, i) => i % NX === 0 ? 64 : 0), middle: all(0), high: all(64), ...over }, said = []
  const ask = async (url, { headers } = {}) => {
    state.asked.push(url); await new Promise(f => setTimeout(f, 2)); const m = /\/(\d{8})\/(\d\d)z\/.*-(\d+)h-oper-fc\.(index|grib2)$/.exec(url), run = Date.UTC(+m[1].slice(0, 4), +m[1].slice(4, 6) - 1, +m[1].slice(6), +m[2]), hours = +m[3]
    if (state.broken.some(b => url.includes(b))) return new Response('SlowDown', { status: 503 }); if (state.missing.some(b => url.includes(b))) return new Response('no', { status: 404 })
    const files = ['low', 'middle', 'high'].map(k => field(state[k], { run, hours, over: state.over })), names = ['lcc', 'mcc', 'hcc']; let o = 1000; const lines = files.map((f, i) => { const l = { levtype: 'sfc', param: names[i], _offset: o, _length: f.length }; o += f.length + 50; return l })
    if (m[4] === 'index') return new Response([{ levtype: 'pl', param: 't', _offset: 0, _length: 9 }, ...lines].map(l => JSON.stringify(l)).join('\n') + '\n')
    const [from, to] = headers.Range.slice(6).split('-').map(Number), i = lines.findIndex(l => l._offset === from && to === from + l._length - 1); assert(i >= 0, 'only whole fields are asked for'); return new Response(files[i], { status: state.whole ? 200 : 206 })
  }
  const open = () => openClouds({ root, now: () => state.time, ask }); let c = open(); t.mock.method(console, 'error', (...a) => said.push(a.join(' '))); t.after(() => rmSync(root, { recursive: true, force: true }))
  return { state, said, ask, go: q => c.ways[0][2](null, new URLSearchParams(q)), restart: () => { c = open() }, calm: () => new Promise(f => setTimeout(f, 80)) }
}
/// The greys of a picture that png() wrote.
function read(b) { const w = b.readUInt32BE(16), h = b.readUInt32BE(20), raw = inflateSync(b.subarray(41, 41 + b.readUInt32BE(33))), grey = new Uint8Array(w * h); for (let y = 0; y < h; y++) { assert.equal(raw[y * (w + 1)], 2); for (let x = 0; x < w; x++) grey[y * w + x] = raw[y * (w + 1) + 1 + x] + (y ? grey[(y - 1) * w + x] : 0) } return { w, h, grey } }

test('a field says for when and where it is, and other kinds are refused', () => {
  const run = Date.UTC(2027, 0, 1), f = readField(field(all(32), { run, hours: 9 })); assert.deepEqual([f.nx, f.ny, f.north, f.west, f.step, f.at, f.hours, f.scale, f.values[7]], [NX, NY, 90, 180, 7.5, run, 9, 1 / 64, 32])
  assert.throws(() => readField(field(all(1), { run, hours: 9, over: { template: 3 } })), /not known/); assert.throws(() => readField(field(all(1), { run, hours: 9 }).subarray(0, -9)), /whole/); assert.throws(() => readField(Buffer.from('<html> an error page </html>')), /whole/)
})
test('the first column of the picture is 180 degrees west, wherever the forecast begins', () => {
  const f = v => ({ values: v, low: 0, scale: 1 / 64 }), low = all(0).map((_, i) => i % NX === 0 ? 64 : 0)
  for (const [west, x] of [[180, 0], [-180, 0], [0, NX / 2]]) { const p = picture({ nx: NX, ny: NY, west, low: f(low), middle: f(all(0)), high: f(all(0)) }); assert(p.grey[x] > 200); assert.equal(p.grey.reduce((n, v) => n + (v > 0), 0), NY) }
})
test('a picture is packed so that it comes back, and its half has the same greys at the poles and across the edge', async () => {
  const p = { w: 48, h: 25, grey: Uint8Array.from(like(48 * 25, 255)) }, b = await png(p); assert.deepEqual(read(b), p); const h = half({ w: 48, h: 25, grey: new Uint8Array(48 * 25).fill(77) }); assert.equal(h.w, 24); assert.equal(h.h, 13); assert(h.grey.every(v => v === 77))
})
test('the clouds come as a grey picture, large and small, with one fetch for all, and are new every third hour', async t => {
  const { go, state, calm } = world(t), [a, b, s] = await Promise.all([go(''), go(''), go('small')]); assert.equal(a.type, 'image/png'); assert(a.equals(b)); assert.equal(state.asked.length, 4); assert.match(state.asked[0], /20270101\/00z\/ifs\/0p25\/oper\/20270101000000-9h-oper-fc\.index$/)
  const p = read(a); assert.equal(p.w, NX); assert(p.grey[0] > p.grey[9] && p.grey[9] > 50, 'one sees more through high clouds than through low ones'); assert.equal(read(s).w, NX / 2)
  state.time += HOUR / 12; await go(''); assert.equal(state.asked.length, 4); state.high = all(0); state.time += 2 * HOUR; const old = await go(''); assert(old.equals(a), 'nobody waits while there is a picture'); await calm(); assert.equal(read(await go('')).grey[9], 0); assert.equal(state.asked.length, 8)
})
test('a forecast that is not there yet is left out, and the copy helps when the service is busy', async t => {
  const { go, state } = world(t, { missing: ['/20270101/'] }); await go(''); assert.match(state.asked.at(-1), /20261231\/18z.*-15h-oper-fc/)
  const other = world(t, { broken: ['data.ecmwf.int'] }); await other.go(''); assert.match(other.state.asked.at(-1), /^https:\/\/ecmwf-forecasts\.s3\.eu-central-1\.amazonaws\.com\/20270101\/00z/)
})
test('after a start the last picture is taken from the disk, and when nothing comes it stays for 12 hours', async t => {
  const { go, state, restart, said, calm } = world(t), a = await go(''); restart(); state.broken = ['http']; assert((await go('')).equals(a)); assert.equal(state.asked.length, 4)
  state.time += 6 * HOUR; restart(); assert((await go('')).equals(a)); await new Promise(f => setTimeout(f, 1300)); assert(said.length > 0); const n = state.asked.length; await go(''); await calm(); assert.equal(state.asked.length, n, 'a service that failed is left alone')
  state.time += 9 * HOUR; await assert.rejects(go(''), e => e.status === 503 && /^[A-Z].*\.$/.test(e.message)); state.broken = []; state.time += 6 * 60e3; assert(read(await go('')).grey[0] > 0)
})
test('wrong clouds are never shown: another time, a whole file instead of a piece, a kind that is missing', async t => {
  const { ask, state } = world(t), time = nearest(state.time), how = { fetch: ask, tries: 1 }; assert.equal(new Date(time).getUTCHours(), 9); await clouds(time, state.time, how)
  state.whole = true; await assert.rejects(clouds(time, state.time, how), /piece/); assert.throws(() => placesIn('{"levtype":"sfc","param":"lcc","_offset":5,"_length":500}'), /no mcc/); assert.throws(() => placesIn('{"param":"lcc"'), SyntaxError)
})
