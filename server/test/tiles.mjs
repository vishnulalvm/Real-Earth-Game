// Writes small map tiles (Mapbox Vector Tile 2.1) and pictures for tests, good ones and wicked ones.
import { deflateSync, crc32 } from 'node:zlib'
import { block } from '../baker.mjs'
export const varint = v => { const b = []; v = BigInt(v); while (v > 127n) { b.push(Number(v & 127n) | 128); v >>= 7n } b.push(Number(v)); return Buffer.from(b) }
export const field = (n, bytes) => Buffer.concat([varint(n << 3 | 2), varint(bytes.length), bytes]), number = (n, v) => Buffer.concat([varint(n << 3), varint(v)])
const zig = v => v < 0 ? -v * 2 - 1 : v * 2, packed = list => Buffer.concat(list.map(varint))
/// `shape`: 1 points, 2 lines, 3 areas; `parts` are lists of [x, y] in 4096ths of the tile.
export const pen = (shape, parts) => { const out = []; let x = 0, y = 0; for (const p of parts) p.forEach(([u, v], i) => { if (i === 0) out.push(9); if (i === 1) out.push((p.length - 1) * 8 + 2); out.push(zig(u - x), zig(v - y)); x = u; y = v; if (shape === 3 && i === p.length - 1) out.push(15) }); return out }
/// `layers`: {name: [[shape, parts, {tags}], ...]}. `raw` numbers in place of the parts are written as they are.
export function tile(layers, { extent = 4096 } = {}) {
  return Buffer.concat(Object.entries(layers).map(([name, features]) => { const keys = [], values = [], at = (l, v) => { const i = l.indexOf(v); return i < 0 ? l.push(v) - 1 : i }
    const f = features.map(([shape, parts, tags = {}]) => { const t = Object.entries(tags).flatMap(([k, v]) => [at(keys, k), at(values, v)]); return field(2, Buffer.concat([field(2, packed(t)), number(3, shape), field(4, packed(typeof parts[0] === 'number' ? parts : pen(shape, parts)))])) })
    return field(3, Buffer.concat([number(15, 2), field(1, Buffer.from(name)), ...f, ...keys.map(k => field(3, Buffer.from(k))), ...values.map(v => field(4, typeof v === 'number' ? Number.isInteger(v) ? number(5, v) : Buffer.concat([varint(25), f64(v)]) : field(1, Buffer.from(v)))), number(5, extent)])) }))
}
export const f64 = (...v) => { const b = Buffer.alloc(v.length * 8); v.forEach((x, i) => b.writeDoubleLE(x, i * 8)); return b }, f32 = (...v) => { const b = Buffer.alloc(v.length * 4); v.forEach((x, i) => b.writeFloatLE(x, i * 4)); return b }, u32 = (...v) => { const b = Buffer.alloc(v.length * 4); v.forEach((x, i) => b.writeUInt32LE(x, i * 4)); return b }
/// A PNG whose points come from `colour(x, y)` -> [r, g, b].
export const png = (w, h, colour) => { const part = (t, d) => { const x = Buffer.concat([Buffer.from(t), d]), n = Buffer.alloc(4), c = Buffer.alloc(4); n.writeUInt32BE(d.length); c.writeUInt32BE(crc32(x)); return Buffer.concat([n, x, c]) }, head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head.set([8, 2, 0, 0, 0], 8)
  const rows = Buffer.alloc(h * (w * 3 + 1)); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) rows.set(colour(x, y), y * (w * 3 + 1) + 1 + x * 3); return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), part('IHDR', head), part('IDAT', deflateSync(rows)), part('IEND', Buffer.alloc(0))]) }
/// A tile of heights from metres(x, y).
export const heights = metres => png(256, 256, (x, y) => { const v = Math.round((metres(x, y) + 32768) * 256); return [v >> 16, v >> 8 & 255, v & 255] })
/// Heights that a user gave: `at(lon, lat)` in the middle of each value.
export const given = ({ west, south, east, north }, w, h, weight, at) => { const d = Buffer.alloc(w * h * 4); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) d.writeFloatLE(at(west + (i + .5) / w * (east - west), north - (j + .5) / h * (north - south)), (j * w + i) * 4); return block('CHGT', Buffer.concat([f64(west, south, east, north), u32(w, h), f32(weight), u32(0), d])) }
export const photo = ({ west, south, east, north }, weight, bytes) => block('CPIC', Buffer.concat([f64(west, south, east, north), f32(weight), u32(0), bytes]))
export const things = (features, weight = .8) => block('CMAP', Buffer.from(JSON.stringify({ type: 'FeatureCollection', weight, features: features.map(([properties, type, coordinates]) => ({ type: 'Feature', properties, geometry: { type, coordinates } })) })))
