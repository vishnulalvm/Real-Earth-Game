// Reads houses, roads and water out of a finished square, and takes houses out of it where something else stands now. The form is LAND PACKAGE in contract.txt.

const HOUSE = ['house', 'shop', 'public building', 'religious building', 'factory', 'shed'], ROOF = ['flat', 'tiles', 'metal'], ROAD = ['trunk road', 'primary road', 'secondary road', 'tertiary road', 'small road', 'service road', 'track', 'path', 'railway'], SURFACE = ['tar', 'concrete', 'earth', 'paving']
const N = 32768, RAD = Math.PI / 180
/// Where a place lies on the map tiles of zoom 15, with the part behind the comma. And back.
export const onMap = (lat, lon) => [(lon + 180) / 360 * N, (1 - Math.asinh(Math.tan(lat * RAD)) / Math.PI) / 2 * N]
export const fromMap = (x, y) => ({ lat: Math.atan(Math.sinh(Math.PI * (1 - 2 * y / N))) / RAD, lon: x / N * 360 - 180 })
/// Metres of a whole square there.
export const sideAt = lat => 40075016.686 * Math.cos(lat * RAD) / N
const METRE = 111319.49
/// A place so many metres to the east and north of another one.
export const moved = (lat, lon, east, north) => ({ lat: lat + north / METRE, lon: lon + east / (METRE * Math.cos(lat * RAD)) })
export const apart = (a, b) => Math.hypot((a.lat - b.lat) * METRE, (a.lon - b.lon) * METRE * Math.cos(a.lat * RAD))

function part(b, tag) { for (let i = 0; i < b.readUInt16LE(6); i++) { const at = 32 + i * 16; if (b.toString('latin1', at, at + 4) === tag) return { entry: at, from: b.readUInt32LE(at + 4), long: b.readUInt32LE(at + 8) } } return null }
/// Each house with the bytes that it takes in the section: [{from, to, kind, floors, roof, height, rings}]. Rings are shares of the square.
function housesIn(b) {
  const p = part(b, 'BLDG'); if (!p) return { p, list: [] }; let at = p.from + 4; const list = []
  for (let k = b.readUInt32LE(p.from); k > 0; k--) { const from = at, h = { from, kind: b[at], floors: b[at + 1], roof: b[at + 2], height: b.readFloatLE(at + 8), rings: [] }; let r = b.readUInt16LE(at + 16); at += 20; for (; r > 0; r--) { const n = b.readUInt16LE(at), ring = []; at += 4; for (let i = 0; i < n; i++, at += 8) ring.push([b.readFloatLE(at), b.readFloatLE(at + 4)]); h.rings.push(ring) } h.to = at; list.push(h) }
  return { p, list }
}
const inside = (x, y, ring) => { let yes = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i], c = ring[j]; if (a[1] > y !== c[1] > y && x < (c[0] - a[0]) * (y - a[1]) / (c[1] - a[1]) + a[0]) yes = !yes } return yes }
/// The middle of an outline by its area, not by its corners.
function middle(ring) { let a = 0, x = 0, y = 0; const [ox, oy] = ring[0]; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [px, py, qx, qy] = [ring[j][0] - ox, ring[j][1] - oy, ring[i][0] - ox, ring[i][1] - oy], c = px * qy - qx * py; a += c; x += (px + qx) * c; y += (py + qy) * c } return Math.abs(a) < 1e-14 ? [ox, oy] : [ox + x / (3 * a), oy + y / (3 * a)] }

/// The square without the houses that are hidden: that in whose outline a place lies, and those whose middle lies under the thing there. Everything else stays byte for byte.
export function without(b, x, y, hides) {
  const { p, list } = housesIn(b); if (!p || !list.length || !hides.length) return b
  const spots = hides.map(s => { const [mx, my] = onMap(s.lat, s.lon), side = sideAt(s.lat), a = s.turn * RAD; return { x: mx - x, y: my - y, c: Math.cos(a), s: Math.sin(a), w: (s.size[0] / 2 + 0.5) / side, l: (s.size[2] / 2 + 0.5) / side } })
  const hidden = h => { const ring = h.rings[0]; if (!ring || ring.length < 3) return false; const [cx, cy] = middle(ring); return spots.some(s => { if (inside(s.x, s.y, ring)) return true; const dx = cx - s.x, dy = cy - s.y; return Math.abs(dx * s.c + dy * s.s) < s.w && Math.abs(dy * s.c - dx * s.s) < s.l }) }
  const stay = list.filter(h => !hidden(h)); if (stay.length === list.length) return b
  const count = Buffer.alloc(4); count.writeUInt32LE(stay.length, 0); const body = Buffer.concat([count, ...stay.map(h => b.subarray(h.from, h.to))])
  // The section keeps its place and gets shorter. What it does not need any more becomes zeros, so the other sections need not move.
  const out = Buffer.from(b); out.fill(0, p.from, p.from + p.long); body.copy(out, p.from); out.writeUInt32LE(body.length, p.entry + 8); return out
}

/// What stands and runs near a place, in words and degrees, for an AI: {houses, roads, water}. `b` is a finished square.
export function around(b, x, y, { lat, lon }, metres) {
  const side = sideAt(lat), [px, py] = onMap(lat, lon), at = ([u, v]) => ({ ...fromMap(x + u, y + v) }), east = u => (x + u - px) * side, south = v => (y + v - py) * side, near = ring => ring.some(([u, v]) => Math.hypot(east(u), south(v)) < metres)
  const houses = housesIn(b).list.filter(h => h.rings[0]?.length > 2 && near([...h.rings[0], middle(h.rings[0])])).map(h => ({ is: HOUSE[h.kind] ?? 'house', floors: h.floors, height: Math.round(h.height * 10) / 10, roof: ROOF[h.roof] ?? 'flat', middle: at(middle(h.rings[0])), ring: h.rings[0].map(at) }))
  const roads = [], p = part(b, 'ROAD'), names = [], q = part(b, 'NAME'); if (q) { let o = q.from + 4; for (let k = b.readUInt32LE(q.from); k > 0; k--) { const n = b.readUInt16LE(o + 2); names.push(b.toString('utf8', o + 12, o + 12 + n)); o += 12 + n } }
  if (p) { let o = p.from + 4; for (let k = b.readUInt32LE(p.from); k > 0; k--) { const kind = b[o], surface = b[o + 1], width = b.readFloatLE(o + 4), n = b.readUInt16LE(o + 8), name = names[b.readUInt16LE(o + 10)] ?? '', line = []; o += 12; for (let i = 0; i < n; i++, o += 12) line.push([b.readFloatLE(o), b.readFloatLE(o + 8)]); if (line.length > 1 && line.some(([u, v], i) => { if (!i) return false; const [a, c] = line[i - 1], [ax, ay, bx, by] = [east(a), south(c), east(u), south(v)], t = Math.min(Math.max(-(ax * (bx - ax) + ay * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1), 0), 1); return Math.hypot(ax + (bx - ax) * t, ay + (by - ay) * t) < metres })) roads.push({ is: ROAD[kind] ?? 'road', surface: SURFACE[surface] ?? 'tar', width: Math.round(width * 10) / 10, name, line: line.map(at) }) } }
  const water = [], w = part(b, 'WATR'); if (w) { let o = w.from + 4; for (let k = b.readUInt32LE(w.from); k > 0; k--) { const line = b[o + 1] === 1, width = b.readFloatLE(o + 4); let r = b.readUInt16LE(o + 12); o += 16; for (let first = true; r > 0; r--, first = false) { const n = b.readUInt16LE(o), ring = []; o += 4; for (let i = 0; i < n; i++, o += 12) ring.push([b.readFloatLE(o), b.readFloatLE(o + 8)]); if (first && near(ring)) water.push({ line, width: Math.round(width * 10) / 10, ring: ring.map(at) }) } } }
  return { houses, roads, water }
}
/// The colour of the picture at a share of the square: a function that gives [r, g, b].
export function pictureIn(b) { const p = part(b, 'PIC '); if (!p) return () => null; const w = b.readUInt32LE(p.from), h = b.readUInt32LE(p.from + 4), o = p.from + 8; return (u, v) => { const x = Math.min(Math.max(u * w - 0.5, 0), w - 1.001), y = Math.min(Math.max(v * h - 0.5, 0), h - 1.001), i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, at = (a, c, k) => b[o + (c * w + a) * 3 + k]; return [0, 1, 2].map(k => (at(i, j, k) * (1 - f) + at(i + 1, j, k) * f) * (1 - g) + (at(i, j + 1, k) * (1 - f) + at(i + 1, j + 1, k) * f) * g) } }
/// Metres over the sea at a share of the square.
export function heightsIn(b) { const p = part(b, 'HGT '), n = b.readUInt32LE(p.from), base = b.readFloatLE(p.from + 4), step = b.readFloatLE(p.from + 8), at = (i, j) => base + step * b.readUInt16LE(p.from + 12 + ((j + 1) * (n + 2) + i + 1) * 2); return (u, v) => { const x = Math.min(Math.max(u, 0), 1) * (n - 1), y = Math.min(Math.max(v, 0), 1) * (n - 1), i = Math.min(Math.floor(x), n - 2), j = Math.min(Math.floor(y), n - 2), f = x - i, g = y - j; return (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g } }
/// How good the data of a square are: 0 to 100.
export const qualityIn = b => ({ height: b[24], picture: b[25], map: b[26], all: b[27] })
