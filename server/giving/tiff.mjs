// Reads the plain kinds of GeoTIFF with heights: one layer of numbers in degrees, not packed or packed with deflate. Everything else is refused with what to do.
import { inflateSync } from 'node:zlib'
import { CELLS, no } from './limits.mjs'

const DO = 'In QGIS: Export, Save as, GeoTIFF, EPSG:4326, compression "Deflate" or none. With GDAL: gdalwarp -t_srs EPSG:4326 -co COMPRESS=DEFLATE in.tif out.tif'
const SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8 }

export function readTiff(b) {
  const little = b[0] === 0x49, d = new DataView(b.buffer, b.byteOffset, b.byteLength), u16 = o => d.getUint16(o, little), u32 = o => d.getUint32(o, little)
  if (u16(2) !== 42) throw no(`This is a BigTIFF, which cannot be read here. ${DO} -co BIGTIFF=NO`)
  const first = u32(4), n = u16(first), tags = new Map()
  for (let i = 0; i < n; i++) { const o = first + 2 + i * 12; tags.set(u16(o), { type: u16(o + 2), count: u32(o + 4), at: o + 8 }) }
  // A list never has more numbers than the file has bytes: DataView throws at the end of the file.
  const list = (tag, or) => { const t = tags.get(tag); if (!t) return or; const s = SIZE[t.type]; if (!s || t.count * s > b.length || t.count > 4e6) throw Error('a wrong tag'); let o = t.count * s <= 4 ? t.at : u32(t.at); const out = []
    for (let i = 0; i < t.count; i++, o += s) out.push(t.type === 3 ? u16(o) : t.type === 4 ? u32(o) : t.type === 12 ? d.getFloat64(o, little) : t.type === 11 ? d.getFloat32(o, little) : d.getUint8(o)); return out }
  const one = (tag, or) => list(tag, [or])[0]
  const w = one(256, 0), h = one(257, 0), bits = one(258, 1), packed = one(259, 1), layers = one(277, 1), kind = one(339, 1), predictor = one(317, 1)
  if (!(w >= 2 && h >= 2)) throw Error('no size'); if (w * h > CELLS) throw no(`The file has ${w} x ${h} points. At most ${CELLS / 1e6} million are possible. Cut it into parts.`)
  if (layers !== 1) throw no('This GeoTIFF is a picture with colours, not a file of heights. Give a picture as PNG or JPEG, with its four edges.')
  if (packed !== 1 && packed !== 8 && packed !== 32946) throw no(`This GeoTIFF is packed in a way that cannot be read here. ${DO}`)
  const read = { '32 3': o => d32(o), '64 3': o => d64(o), '16 2': o => s16(o), '16 1': o => n16(o), '32 2': o => s32(o) }[`${bits} ${kind}`]
  if (!read || predictor > 3 || predictor === 3 && kind !== 3) throw no(`This kind of numbers in a GeoTIFF cannot be read here (${bits} bits). Heights as Float32 or Int16 work. ${DO} -ot Float32`)

  // Where it lies. Key 1024: 1 is metres on a flat map, 2 is degrees. Key 1025: 2 means that the numbers belong to points, not to cells.
  const keys = list(34735, []), geo = k => { for (let i = 4; i + 3 < keys.length; i += 4) if (keys[i] === k && keys[i + 1] === 0) return keys[i + 3] }
  const scale = list(33550), tie = list(33922); if (!scale || !tie || tie.length < 6) throw no(`The GeoTIFF does not say where it lies, or it is turned. ${DO}`)
  if (geo(1024) === 1 || geo(1024) === 3) throw no(`This GeoTIFF is in metres of a map (EPSG ${geo(3072) ?? 'unknown'}), and only degrees can be read here. ${DO}`)
  const half = geo(1025) === 2 ? 0.5 : 0, west = tie[3] - (tie[0] + half) * scale[0], north = tie[4] + (tie[1] + half) * scale[1]

  const bytes = bits / 8, tiled = tags.has(322), tw = tiled ? one(322) : w, th = tiled ? one(323) : Math.min(h, one(278, h)); if (!(tw >= 1 && th >= 1) || tw * th > CELLS * 2) throw Error('wrong parts')
  const from = list(tiled ? 324 : 273), long = list(tiled ? 325 : 279), across = Math.ceil(w / tw), down = Math.ceil(h / th); if (!from || !long || from.length < across * down || long.length < from.length) throw Error('parts are missing')
  // Else a small file could ask for millions of huge parts that are never used.
  if (across * down * tw * th > 4 * w * h + 4e6) throw Error('wrong parts')
  const none = tags.has(42113) ? parseFloat(String.fromCharCode(...list(42113).slice(0, 40))) : NaN, data = new Float32Array(w * h).fill(NaN); let p, v
  const d32 = o => v.getFloat32(o, little), d64 = o => v.getFloat64(o, little), s16 = o => v.getInt16(o, little), n16 = o => v.getUint16(o, little), s32 = o => v.getInt32(o, little)
  for (let r = 0; r < down; r++) for (let c = 0; c < across; c++) {
    const i = r * across + c, rows = tiled ? th : Math.min(th, h - r * th), want = tw * rows * bytes
    if (from[i] + long[i] > b.length) throw Error('a part lies behind the end'); if (long[i] === 0) continue
    p = b.subarray(from[i], from[i] + long[i])
    // Unpacking stops at the size that the part must have, so a small file cannot fill the memory.
    p = packed === 1 ? Buffer.from(p) : inflateSync(p, { maxOutputLength: Math.max(want, 64) }); if (p.length < want) throw Error('a part is too short')
    if (predictor > 1) undo(p, tw, rows, bytes, predictor, little)
    v = new DataView(p.buffer, p.byteOffset, p.byteLength)
    for (let y = 0; y < rows && r * th + y < h; y++) for (let x = 0; x < tw && c * tw + x < w; x++) { const n = read((y * tw + x) * bytes); data[(r * th + y) * w + c * tw + x] = n === none ? NaN : n }
  }
  return { west, north, east: west + w * scale[0], south: north - h * scale[1], w, h, data }
}

/// Some programs store differences between neighbours, since they pack better. 2: of whole numbers. 3: of the single bytes of floats, sorted by place.
function undo(p, tw, rows, bytes, how, little) {
  const long = tw * bytes, row = Buffer.alloc(long)
  for (let y = 0; y < rows; y++) { const o = y * long
    if (how === 2) { const v = new DataView(p.buffer, p.byteOffset + o, long); for (let x = 1; x < tw; x++) bytes === 2 ? v.setUint16(x * 2, v.getUint16(x * 2, little) + v.getUint16(x * 2 - 2, little), little) : bytes === 4 ? v.setUint32(x * 4, v.getUint32(x * 4, little) + v.getUint32(x * 4 - 4, little), little) : 0; continue }
    for (let i = 1; i < long; i++) p[o + i] += p[o + i - 1]
    p.copy(row, 0, o, o + long); for (let x = 0; x < tw; x++) for (let k = 0; k < bytes; k++) p[o + x * bytes + (little ? bytes - 1 - k : k)] = row[k * tw + x] }
}
