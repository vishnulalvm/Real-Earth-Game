// When a square is stored, served again, and made again. No internet: the raw data is made here.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { deflateSync, crc32 } from 'node:zlib'
import { openSquares } from '../squares.mjs'
import { readPackage } from './reading.mjs'
/// A PNG of one colour. In a tile of heights red 128, green 100 is 100 m.
export const png = (w, h, r, g, b) => { const part = (t, d) => { const n = Buffer.alloc(4), c = Buffer.alloc(4), x = Buffer.concat([Buffer.from(t), d]); n.writeUInt32BE(d.length); c.writeUInt32BE(crc32(x)); return Buffer.concat([n, x, c]) }, head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head.set([8, 2, 0, 0, 0], 8)
  const row = Buffer.concat([Buffer.from([0]), Buffer.concat(Array(w).fill(Buffer.from([r, g, b])))]); return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), part('IHDR', head), part('IDAT', deflateSync(Buffer.concat(Array(h).fill(row)))), part('IEND', Buffer.alloc(0))]) }
const world = (t, over = {}) => { const root = mkdtempSync(join(tmpdir(), 'earth-')), state = { asked: 0, green: 100, picture: true, time: 1e12 }, sources = { heights: { read: async () => { state.asked++; return png(256, 256, 128, state.green, 0) } }, picture: { read: async () => { if (!state.picture) throw Error('refused'); return png(256, 256, 90, 120, 60) } }, map: { read: async () => null }, ...over }
  const s = openSquares(root, { sources, now: () => state.time }); t.after(() => { s.close(); rmSync(root, { recursive: true }) }); return { s, state } }
const X = 23369, Y = 15397
test('a square is made once and then served from the store', async t => { const { s, state } = world(t), a = await s.get(X, Y), n = state.asked, b = await s.get(X, Y); assert.equal(a.version, 1); assert.equal(b.version, 1); assert.equal(state.asked, n); const p = readPackage(await s.bytes(b)); assert(Math.abs(p.height(5, 5) - 100) < 0.16) })
test('many who ask at once make it once', async t => { const { s } = world(t), all = await Promise.all(Array.from({ length: 8 }, () => s.get(X, Y))); assert(all.every(v => v.version === 1)) })
test('better data makes a new version, the same data does not', async t => { const { s, state } = world(t); await s.get(X, Y); s.touch(X, Y); assert.equal((await s.get(X, Y)).version, 1); const { now } = s.since(0); state.green = 110; s.touch(X, Y); assert.equal((await s.get(X, Y)).version, 2); assert.deepEqual(s.since(now).squares, [[X, Y, 2]]) })
test('a picture that failed is asked for again later, and nobody waits for it', async t => { const { s, state } = world(t); state.picture = false; const a = await s.get(X, Y); assert(!readPackage(await s.bytes(a)).sections['PIC ']); state.picture = true; assert.equal((await s.get(X, Y)).version, 1); state.time += 4 * 60e3; await s.get(X, Y)
  for (let i = 0; i < 50 && s.since(0).squares[0][2] < 2; i++) await new Promise(f => setTimeout(f, 50)); assert(readPackage(await s.bytes(await s.get(X, Y))).sections['PIC ']) })
test('worse data never replaces better data', async t => { const { s, state } = world(t); await s.get(X, Y); state.picture = false; state.green = 120; s.touch(X, Y); const b = await s.get(X, Y); assert.equal(b.version, 1); assert(readPackage(await s.bytes(b)).sections['PIC ']) })
