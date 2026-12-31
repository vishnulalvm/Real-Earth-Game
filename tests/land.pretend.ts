/** A pretend world, for tests: hills made with a formula, the same package form as the real server. Started alone it is a server: node tests/land.pretend.ts PORT */
import { createServer } from 'node:http'
import { deflateSync } from 'node:zlib'

/** Metres at a place, counted in squares of the whole Earth. A whole number of 1/32 m, as in the real packages. */
export const hill = (u: number, v: number, lift = 0) => Math.round((120 + 60 * Math.sin(u * 1.7) * Math.cos(v * 1.3) + 9 * Math.sin(u * 23 + v * 17) + lift) * 32) / 32
const colour = (u: number, v: number) => [90 + 40 * Math.sin(u * 9), 110 + 40 * Math.sin(v * 7 + u), 70 + 30 * Math.sin((u + v) * 5)]
/** `lift` raises the middle of the square and leaves its edges: better data. */
export function pretendPack(x: number, y: number, version = 1, lift = 0, tint = 0): ArrayBuffer {
  const n = 257, w = n + 2, m = 128, heights = new Uint8Array(12 + w * w * 2), hv = new DataView(heights.buffer), h = new Float64Array(w * w)
  for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { const a = (i - 1) / 256, b = (j - 1) / 256, in_ = Math.max(0, Math.sin(Math.PI * a)) * Math.max(0, Math.sin(Math.PI * b)); h[j * w + i] = hill(x + a, y + b, a > 0 && a < 1 && b > 0 && b < 1 ? lift * in_ : 0) }
  const base = Math.floor(Math.min(...h)); hv.setUint32(0, n, true); hv.setFloat32(4, base, true); hv.setFloat32(8, 1 / 32, true); h.forEach((q, i) => hv.setUint16(12 + i * 2, Math.round((q - base) * 32), true))
  const pic = new Uint8Array(8 + m * m * 3); new DataView(pic.buffer).setUint32(0, m, true); new DataView(pic.buffer).setUint32(4, m, true)
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) pic.set(colour(x + (i + 0.5) / m, y + (j + 0.5) / m).map((c, k) => c + (k === 0 ? tint : 0)), 8 + (j * m + i) * 3)
  // One road from west to east through the middle.
  const road = new DataView(new ArrayBuffer(4 + 12 + 24)); road.setUint32(0, 1, true); road.setUint8(4, 4); road.setFloat32(8, 5, true); road.setUint16(12, 2, true); road.setUint16(14, 65535, true); [0, hill(x, y + 0.5), 0.5, 1, hill(x + 1, y + 0.5), 0.5].forEach((q, i) => road.setFloat32(16 + i * 4, q, true))
  return packOf(x, y, version, { 'HGT ': heights, 'PIC ': pic, ROAD: new Uint8Array(road.buffer) })
}
export function packOf(x: number, y: number, version: number, parts: Record<string, Uint8Array>): ArrayBuffer {
  const list = Object.entries(parts), out = new Uint8Array(32 + list.length * 16 + list.reduce((a, [, b]) => a + b.length, 0)), v = new DataView(out.buffer), letters = (at: number, t: string) => { for (let i = 0; i < 4; i++) out[at + i] = t.charCodeAt(i) }
  letters(0, 'REW1'); v.setUint16(4, 1, true); v.setUint16(6, list.length, true); [15, x, y, version].forEach((q, i) => v.setUint32(8 + i * 4, q, true)); v.setFloat32(28, 1200, true)
  let at = 32 + list.length * 16
  list.forEach(([tag, b], i) => { letters(32 + i * 16, tag); v.setUint32(36 + i * 16, at, true); v.setUint32(40 + i * 16, b.length, true); out.set(b, at); at += b.length })
  return out.buffer
}

const table = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c })
function png(rgb: (i: number, j: number) => number[]): Buffer {
  const raw = Buffer.alloc(256 * (256 * 3 + 1)); for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) raw.set(rgb(i, j).map(Math.round), j * 769 + 1 + i * 3)
  const chunk = (tag: string, d: Buffer) => { const b = Buffer.concat([Buffer.alloc(4), Buffer.from(tag, 'latin1'), d, Buffer.alloc(4)]); b.writeUInt32BE(d.length); let c = 0xffffffff; for (const x of b.subarray(4, -4)) c = table[(c ^ x) & 255] ^ (c >>> 8); b.writeUInt32BE((c ^ 0xffffffff) >>> 0, b.length - 4); return b }
  const head = Buffer.alloc(13); head.writeUInt32BE(256); head.writeUInt32BE(256, 4); head.set([8, 2], 8)
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 1 })), chunk('IEND', Buffer.alloc(0))])
}
/** What the server really has in its far pictures is dark: the page makes them brighter. */
const dark = (c: number) => (1 - (1 - Math.min(Math.max(c, 0), 255) / 255) ** (1 / 1.75)) * 255

/** POST /set?down=1&slow=MS&better=X,Y changes how it behaves. GET /asked tells how often each thing was asked for. */
export function pretendServer(port: number) {
  let down = false, slow = 0, changes = 0; const better = new Map<string, [number, number]>(), asked = new Map<string, number>()
  return createServer(async (q, r) => {
    const url = new URL(q.url!, 'http://x'), p = url.pathname.split('/'), send = (status: number, type: string, body?: Uint8Array | string) => { r.writeHead(status, { 'content-type': type, 'access-control-allow-origin': '*' }); r.end(body) }
    if (p[1] === 'set') { const s = url.searchParams; if (s.has('down')) down = s.get('down') === '1'; if (s.has('slow')) slow = Number(s.get('slow')); if (s.has('better')) { const k = s.get('better')!.replace(',', '/'); better.set(k, [(better.get(k)?.[0] ?? 1) + 1, ++changes]) }; return send(200, 'text/plain', 'ok') }
    if (p[1] === 'asked') return send(200, 'application/json', JSON.stringify([...asked]))
    if (down) return void r.destroy()
    if (slow) await new Promise((go) => { setTimeout(go, slow) })
    if (p[2] === 'changes') { const since = Number(url.searchParams.get('since')); return send(200, 'application/json', JSON.stringify({ now: changes, squares: [...better].filter(([, b]) => b[1] > since).map(([k, b]) => [...k.split('/').map(Number), b[0]]) })) }
    asked.set(url.pathname, (asked.get(url.pathname) ?? 0) + 1)
    if (p[2] === 'square') { const [x, y] = [Number(p[4]), Number(p[5])], v = better.get(`${x}/${y}`)?.[0] ?? 1; if (url.searchParams.get('have') === String(v)) return send(204, 'text/plain'); return send(200, 'application/octet-stream', new Uint8Array(pretendPack(x, y, v, 6 * (v - 1), v % 2 ? 0 : 60))) }
    if (p[2] === 'far') { const [z, x, y] = p.slice(4).map(Number), s = 2 ** (15 - z), at = (i: number) => (i + 0.5) / 256 * s; return send(200, 'image/png', png((i, j) => { const [u, v] = [x * s + at(i), y * s + at(j)]; if (p[3] === 'picture') return colour(u, v).map(dark); const h = Math.round((hill(u, v) + 32768) * 256); return [h >> 16, (h >> 8) & 255, h & 255] })) }
    send(404, 'application/json', '{"error":"There is nothing here."}')
  }).listen(port, '127.0.0.1')
}
if (process.argv[1]?.endsWith('land.pretend.ts')) pretendServer(Number(process.argv[2] ?? 5291))
