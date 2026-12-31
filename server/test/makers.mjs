// Makes gifts and a small world for the tests. Everything is invented: no real person, no real station, no internet.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { deflateSync } from 'node:zlib'
import { boundsOf } from '../places.mjs'
import { writePng } from '../giving/png.mjs'
import { serve } from '../main.mjs'

export const X = 23369, Y = 15397, B = boundsOf(X, Y), TOKEN = 'only-for-the-tests-0123456789'
/// The height of the invented land in metres: a smooth hill, the same for the public tiles and for a true gift.
export const land = (lat, lon) => 120 + 25 * Math.sin((lat - 10.7) * 300) + 20 * Math.cos((lon - 76.7) * 260)
const D = Math.PI / 180, lonAt = (x, z) => x / 2 ** z * 360 - 180, latAt = (y, z) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / 2 ** z))) / D

export function heightTile(z, x, y) { const rgb = new Uint8Array(256 * 256 * 3); for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) { const v = land(latAt(y + (j + 0.5) / 256, z), lonAt(x + (i + 0.5) / 256, z)) + 32768, o = (j * 256 + i) * 3; rgb[o] = v >> 8; rgb[o + 1] = v & 255; rgb[o + 2] = (v % 1) * 256 } return writePng(256, 256, rgb) }
/// Light and dark fields, the same from the satellite and from the drone.
export const shade = (lat, lon) => { const v = 90 + 60 * Math.sin(lat * 2500) * Math.cos(lon * 2100); return [v, v + 25, v - 20].map(c => Math.max(0, Math.min(255, Math.round(c)))) }
const paint = (w, h, at, ways = 3) => { const p = new Uint8Array(w * h * ways); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) p.set(at(i, j), (j * w + i) * ways); return writePng(w, h, p) }
export const pictureTile = (z, x, y) => paint(256, 256, (i, j) => shade(latAt(y + (j + 0.5) / 256, z), lonAt(x + (i + 0.5) / 256, z)))

/// A public map tile with one pond, one house and one road. Corners are 0..4096.
export const POND = [[2200, 2200], [2500, 2200], [2500, 2500], [2200, 2500]], HOUSE = [[2700, 2700], [2720, 2700], [2720, 2720], [2700, 2720]], ROAD = [[2100, 2600], [3900, 2600]]
function mapTile() {
  const int = v => { const o = []; do { o.push(v % 128 + (v > 127 ? 128 : 0)); v = Math.floor(v / 128) } while (v); return o }, field = (n, b) => [...int(n * 8 + 2), ...int(b.length), ...b], zig = v => int(v < 0 ? -2 * v - 1 : 2 * v)
  const thing = (kind, pts) => { let x = 0, y = 0; const go = p => { const o = [...zig(p[0] - x), ...zig(p[1] - y)]; [x, y] = p; return o }, g = [...int(9), ...go(pts[0]), ...int((pts.length - 1) * 8 + 2), ...pts.slice(1).flatMap(go), ...kind === 3 ? int(15) : []]; return field(2, [...int(24), ...int(kind), ...field(4, g)]) }
  const sheet = (name, ...t) => field(3, [...field(1, [...Buffer.from(name)]), ...t.flat(), ...int(40), ...int(4096), ...int(120), ...int(2)]); return Buffer.from([...sheet('water', thing(3, POND)), ...sheet('building', thing(3, HOUSE)), ...sheet('transportation', thing(2, ROAD))])
}
/// Degrees of a corner of the public map tile that holds the square of the tests.
export const spot = ([u, v]) => [lonAt((X >> 1) + u / 4096, 14), latAt((Y >> 1) + v / 4096, 14)]

/// Here every gift waits for the owner, so that a test can look at it before and after. How it goes without the owner is in giving.auto.test.mjs.
export function world(t, { gifts = {}, token = TOKEN, sources = {} } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'gifts-')), asked = { height: 0, picture: 0, map: 0, weather: 0 }, tiles = new Map(), once = (k, f) => { if (!tiles.has(k)) tiles.set(k, f()); return tiles.get(k) }
  const free = { heights: { quality: 30, read: async (r, z, x, y) => { asked.height++; return once(`h${z}/${x}/${y}`, () => heightTile(z, x, y)) } }, picture: { quality: 25, read: async (r, z, x, y) => { asked.picture++; return once(`p${z}/${x}/${y}`, () => pictureTile(z, x, y)) } }, map: { quality: 40, read: async (r, z, x, y) => { asked.map++; return x === X >> 1 && y === Y >> 1 ? mapTile() : null } }, ...sources }
  const weather = async ({ from, to }) => { asked.weather++; const time = []; for (let v = Math.floor(from / 36e5) * 36e5; v <= to + 36e5; v += 36e5) time.push(v); return { time, temperature: time.map(warm), humidity: time.map(() => 70), wind: time.map(() => 12) } }
  return serve({ port: 0, root, sources: free, game: root, gifts: { token, weather, review: true, rate: { gifts: [1000, 1000], looks: [10000, 1000] }, ...gifts } }).then(s => {
    const at = `http://127.0.0.1:${s.port}`; t.after(async () => { await s.close(); rmSync(root, { recursive: true, force: true }) })
    const call = async (path, how = {}) => { const r = await fetch(at + path, how), type = r.headers.get('content-type') ?? ''; return { status: r.status, heads: r.headers, body: /json/.test(type) ? await r.json() : Buffer.from(await r.arrayBuffer()) } }
    return { s, root, at, asked, call, owner: { Authorization: `Bearer ${token}` },
      give: (kind, file, more = {}, heads = {}) => call(`/api/contributions?${new URLSearchParams({ kind, rights: 'yes', ...more })}`, { method: 'POST', body: file, headers: heads }),
      decide: (id, what, heads = { Authorization: `Bearer ${token}` }) => call(`/api/contributions/${id}`, { method: 'POST', headers: heads, body: JSON.stringify(typeof what === 'string' ? { do: what } : what) }), square: (x, y, q = '') => call(`/api/square/15/${x}/${y}${q}`) }
  })
}
/// Waits until something is true, at most some seconds.
export async function until(f, ms = 5000) { const end = Date.now() + ms; for (;;) { const v = await f(); if (v) return v; if (Date.now() > end) throw Error('it never happened'); await new Promise(g => setTimeout(g, 15)) } }

export const warm = t => 27 + 4 * Math.sin(t / 36e5 / 24 * 2 * Math.PI)
export const box = (west, south, east, north) => ({ west, south, east, north })
export const edges = b => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, String(v)]))
/// A part of the square of the tests, in shares of it from its north-west.
export const inSquare = (u0, v0, u1, v1) => box(B.west + u0 * (B.east - B.west), B.north - v1 * (B.north - B.south), B.west + u1 * (B.east - B.west), B.north - v0 * (B.north - B.south))
/// Heights as rows of a grid over a box.
export function grid(b, cell, at = land) { const w = Math.round((b.east - b.west) / cell), h = Math.round((b.north - b.south) / cell), v = []; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) v.push(at(b.north - (j + 0.5) * cell, b.west + (i + 0.5) * cell)); return { w, h, v, cell, west: b.west, north: b.north, south: b.north - h * cell } }
export const asc = (b, cell, at) => { const g = grid(b, cell, at); return `ncols ${g.w}\nnrows ${g.h}\nxllcorner ${g.west}\nyllcorner ${g.south}\ncellsize ${cell}\nNODATA_value -9999\n${Array.from({ length: g.h }, (_, j) => g.v.slice(j * g.w, (j + 1) * g.w).map(v => v.toFixed(2)).join(' ')).join('\n')}\n` }
export const csv = (b, cell, at) => { const g = grid(b, cell, at); return `lat,lon,elevation\n${g.v.map((v, i) => `${(g.north - (Math.floor(i / g.w) + 0.5) * cell).toFixed(7)},${(g.west + (i % g.w + 0.5) * cell).toFixed(7)},${v.toFixed(2)}`).join('\n')}\n` }
export const gpx = (points, more = '') => `<?xml version="1.0"?>\n<gpx version="1.1" creator="Test"><metadata><author><name>Nobody Invented</name></author></metadata><trk><name>Secret walk</name><trkseg>${points.map(([la, lo, e]) => `<trkpt lat="${la}" lon="${lo}"><ele>${e}</ele><time>2026-12-30T07:00:00Z</time></trkpt>`).join('')}</trkseg></trk>${more}</gpx>`
export const walk = (b, n, lift = 0) => Array.from({ length: n }, (_, i) => { const lat = b.south + (b.north - b.south) * i / n, lon = (b.west + b.east) / 2 + (b.east - b.west) * 0.3 * Math.sin(i / 60); return [lat, lon, land(lat, lon) + lift] })

/// A GeoTIFF of the plain kind. `over` changes single tags: {259: [3, [5]]} says that it is packed with LZW.
export function tiff(g, { bits = 32, kind = 3, deflate = false, predictor = 1, tile = 0, big = false, over = {}, pack = deflateSync } = {}) {
  const bytes = bits / 8, put = (b, v, o) => kind === 3 ? big ? b.writeFloatBE(v, o) : b.writeFloatLE(v, o) : big ? b.writeInt16BE(Math.round(v), o) : b.writeInt16LE(Math.round(v), o), tw = tile || g.w, th = tile || 40, parts = []
  for (let y = 0; y < g.h; y += th) for (let x = 0; x < g.w; x += tw) { const rows = tile ? th : Math.min(th, g.h - y), b = Buffer.alloc(tw * rows * bytes); for (let j = 0; j < rows; j++) for (let i = 0; i < tw; i++) if (y + j < g.h && x + i < g.w) put(b, g.v[(y + j) * g.w + x + i], (j * tw + i) * bytes)
    if (predictor === 2) for (let j = 0; j < rows; j++) for (let i = tw - 1; i > 0; i--) { const o = (j * tw + i) * 2; b.writeUInt16LE(b.readUInt16LE(o) - b.readUInt16LE(o - 2) & 65535, o) }
    if (predictor === 3) for (let j = 0; j < rows; j++) { const o = j * tw * 4, row = Buffer.from(b.subarray(o, o + tw * 4)); for (let i = 0; i < tw; i++) for (let k = 0; k < 4; k++) b[o + k * tw + i] = row[i * 4 + 3 - k]; for (let i = tw * 4 - 1; i > 0; i--) b[o + i] -= b[o + i - 1] }
    parts.push(deflate ? pack(b) : b) }
  const tags = { 256: [4, [g.w]], 257: [4, [g.h]], 258: [3, [bits]], 259: [3, [deflate ? 8 : 1]], 277: [3, [1]], 317: [3, [predictor]], 339: [3, [kind]], 33550: [12, [g.cell, g.cell, 0]], 33922: [12, [0, 0, 0, g.west, g.north, 0]], 34735: [3, [1, 1, 0, 3, 1024, 0, 1, 2, 1025, 0, 1, 1, 2048, 0, 1, 4326]], 42113: [2, [...Buffer.from('-9999\0')]], ...tile ? { 322: [4, [tw]], 323: [4, [th]] } : { 278: [4, [th]] } }
  let at = 8; tags[tile ? 324 : 273] = [4, parts.map(p => { const o = at; at += p.length; return o })]; tags[tile ? 325 : 279] = [4, parts.map(p => p.length)]; for (const [k, v] of Object.entries(over)) if (v) tags[k] = v; else delete tags[k]
  const size = { 2: 1, 3: 2, 4: 4, 12: 8 }, n16 = (b, v, o) => big ? b.writeUInt16BE(v, o) : b.writeUInt16LE(v, o), n32 = (b, v, o) => big ? b.writeUInt32BE(v, o) : b.writeUInt32LE(v, o), head = Buffer.alloc(8); head.write(big ? 'MM' : 'II'); n16(head, 42, 2); n32(head, at, 4)
  const list = Object.entries(tags).map(([k, v]) => [+k, ...v]).sort((a, b) => a[0] - b[0]), dir = Buffer.alloc(2 + list.length * 12 + 4), extra = []; let e = at + dir.length; n16(dir, list.length, 0)
  list.forEach(([k, type, v], i) => { const b = Buffer.alloc(Math.max(4, v.length * size[type])); v.forEach((n, j) => type === 2 ? b[j] = n : type === 3 ? n16(b, n, j * 2) : type === 4 ? n32(b, n, j * 4) : big ? b.writeDoubleBE(n, j * 8) : b.writeDoubleLE(n, j * 8)); const o = 2 + i * 12; n16(dir, k, o); n16(dir, type, o + 2); n32(dir, v.length, o + 4); if (b.length <= 4) b.copy(dir, o + 8); else { n32(dir, e, o + 8); extra.push(b); e += b.length } })
  return Buffer.concat([head, ...parts, dir, ...extra])
}
/// A drone picture of a box, `w` points wide.
export const drone = (b, w, { at = shade, ways = 3 } = {}) => { const h = Math.round(w * (b.north - b.south) / (b.east - b.west) / Math.cos(b.north * D)); return paint(w, h, (i, j) => at(b.north - (j + 0.5) * (b.north - b.south) / h, b.west + (i + 0.5) * (b.east - b.west) / w), ways) }
export const thing = (properties, type, coordinates) => ({ type: 'Feature', properties, geometry: { type, coordinates } }), file = (...features) => JSON.stringify({ type: 'FeatureCollection', features })
/// A house of 10 x 8 metres.
export const house = ([lon, lat], properties = { building: 'yes' }) => { const x = 10 / 109400, y = 8 / 111320; return thing(properties, 'Polygon', [[[lon, lat], [lon + x, lat], [lon + x, lat + y], [lon, lat + y], [lon, lat]]]) }
export const readings = (from, n, { minutes = 10, over = () => ({}), lat = 10.775, lon = 76.745 } = {}) => `time,lat,lon,temperature,humidity,rain,wind,from\n${Array.from({ length: n }, (_, i) => { const t = from + i * minutes * 6e4, r = { temperature: warm(t).toFixed(1), humidity: 70 + i % 5, rain: 0.4, wind: 11, from: 270, ...over(t, i) }; return [new Date(t).toISOString(), lat, lon, r.temperature, r.humidity, r.rain, r.wind, r.from].join() }).join('\n')}\n`
/// Takes the blocks of contract.txt apart.
export function blocksOf(list) { const b = Buffer.concat(list), out = []; for (let at = 0; at < b.length;) { const n = b.readUInt32LE(at + 4); out.push({ tag: b.toString('latin1', at, at + 4), data: b.subarray(at + 8, at + 8 + n) }); at += 8 + n } return out }
export const chgt = d => { const [west, south, east, north] = [0, 8, 16, 24].map(o => d.readDoubleLE(o)), w = d.readUInt32LE(32), h = d.readUInt32LE(36); if (d.length !== 48 + w * h * 4) throw Error('a wrong length'); return { west, south, east, north, w, h, weight: d.readFloatLE(40), value: (i, j) => d.readFloatLE(48 + (j * w + i) * 4) } }
