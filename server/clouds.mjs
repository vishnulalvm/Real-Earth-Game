// The clouds of the whole Earth as they are now, as one grey picture for the page: see THE SERVER in contract.txt. All visitors share it, and a new one is fetched every third hour.
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { crc32, deflate } from 'node:zlib'
import { put } from './fetching.mjs'
import { clouds, ecmwf, nearest } from './sources/ecmwf.mjs'
import { forLand } from './sources/rules.mjs'

const pack = promisify(deflate), no = (status, why) => Object.assign(Error(why), { status })
/// Milliseconds: how long an old picture is better than none, and how long a service that failed is left alone. Seconds that a browser may keep it.
const USABLE = 12 * 3600e3, PAUSE = 5 * 60e3, KEEP = 900
/// How much of the ground each kind hides where it is closed. One sees through the ice clouds high up.
const HIDES = { low: 0.82, middle: 0.8, high: 0.52 }

/// One grey picture from the three kinds: 0 clear .. 255 all white. The first column is 180 degrees west, the first row is the North Pole and the last one the South Pole.
export function picture({ nx, ny, west, low, middle, high }) {
  const shares = Object.entries({ low, middle, high }).map(([k, f]) => ({ v: f.values, t: Float32Array.from({ length: 65536 }, (_, i) => 1 - HIDES[k] * Math.min(1, Math.max(0, f.low + i * f.scale))) })), out = new Uint8Array(nx * ny), first = Math.round((((-180 - west) % 360 + 360) % 360) / 360 * nx)
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const i = y * nx + (x + first) % nx; let open = 1; for (const s of shares) open *= s.t[s.v[i]]; out[y * nx + x] = Math.round(255 * (1 - open)) }
  return { w: nx, h: ny, grey: out }
}
/// Half as large in both directions, for phones. The poles stay the first and the last row.
export function half({ w, h, grey }) {
  const W = w >> 1, H = (h + 1) >> 1, out = new Uint8Array(W * H)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let sum = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) sum += grey[Math.min(h - 1, Math.max(0, 2 * y + j)) * w + (2 * x + i + w) % w] * (2 - Math.abs(i)) * (2 - Math.abs(j)); out[y * W + x] = Math.round(sum / 16) }
  return { w: W, h: H, grey: out }
}
/// A grey PNG. Each row holds the differences to the row above: that packs clouds well.
export async function png({ w, h, grey }) {
  const rows = Buffer.alloc((w + 1) * h); for (let y = 0; y < h; y++) { const o = y * (w + 1); rows[o] = 2; for (let x = 0; x < w; x++) rows[o + 1 + x] = grey[y * w + x] - (y ? grey[(y - 1) * w + x] : 0) }
  const part = (name, data) => { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length); b.write(name, 4, 'latin1'); data.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + data.length)), 8 + data.length); return b }, head = Buffer.alloc(13); head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head[8] = 8
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), part('IHDR', head), part('IDAT', await pack(rows, { level: 9 })), part('IEND', Buffer.alloc(0))])
}

export function openClouds({ root, now = Date.now, ask } = {}) {
  forLand(ecmwf); const how = ask ? { fetch: ask } : {}, file = name => join(root, 'raw', 'clouds', name)
  let have = null, again = 0, under = null, looked = null
  /// What was fetched before the server was started again.
  const old = async () => { try { const { at } = JSON.parse(await readFile(file('now.json'), 'utf8')), [large, small] = await Promise.all([readFile(file('large.png')), readFile(file('small.png'))]); if (Number.isFinite(at)) have ??= { at, large, small } } catch { /* the first time there is none */ } }
  const fetched = () => under ??= (async () => {
    const time = nearest(now()), all = picture(await clouds(time, now(), how)), [large, small] = await Promise.all([png(all), png(half(all))]); have = { at: time, large, small }
    await put(file('large.png'), large); await put(file('small.png'), small); await put(file('now.json'), JSON.stringify({ at: time }))
  })().catch(e => { again = now() + PAUSE; console.error('clouds:', e.message) }).finally(() => { under = null })
  const usable = () => have && Math.abs(now() - have.at) <= USABLE
  return { ways: [['GET', /^\/api\/clouds$/, async (m, q) => {
    await (looked ??= old()); if (have?.at !== nearest(now()) && now() >= again) { const coming = fetched(); if (!usable()) await coming }
    if (!usable()) throw no(503, 'The clouds are not known just now. Try again in a few minutes.')
    // A copy, for others may wait for the same bytes.
    return Object.assign(Buffer.from(q.has('small') ? have.small : have.large), { type: 'image/png', keep: KEEP })
  }]] }
}
