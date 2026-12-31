// The baker as wasm, with land that is made here. No internet.
import test from 'node:test'
import assert from 'node:assert/strict'
import { bake, block, square } from '../baker.mjs'
import { boundsOf } from '../places.mjs'
import { readPackage } from './reading.mjs'
import { tile, heights, given, photo, things, png, f32, u32 } from './tiles.mjs'
import { edges, roads, within } from './looking.mjs'
import { heightBlock } from '../giving/blocks.mjs'

// The corner where four squares and four map tiles meet: the hardest place for equal edges.
const X = 23367, Y = 15397, hill = (x, y) => { const u = (x - (X + 1) * 256) / 256, v = (y - (Y + 1) * 256) / 256; return 900 + 130 * Math.sin(u * 5 + 1) * Math.cos(v * 4) + 60 * u + 9 * Math.sin(u * 40) * Math.sin(v * 37) }
const pictures = new Map(), height = (x, y) => { const k = `${x} ${y}`; if (!pictures.has(k)) pictures.set(k, heights((i, j) => hill(x * 256 + i + .5, y * 256 + j + .5))); return pictures.get(k) }
// Places are told in squares from that corner. A map tile is 2 squares wide, draws 38 m beyond its edge, and rounds for itself.
const inTile = (a, b) => ([u, v]) => [Math.round((u - (a - 1) * 2) * 2048), Math.round((v - (b - 1) * 2) * 2048)]
const LINES = [[{ class: 'primary' }, [[-.9, -.3], [-.2, .13], [.3, .1], [.9, .45]]], [{ class: 'minor', surface: 'paved' }, [[.11, -.9], [.02, -.2], [-.04, .3], [.1, .9]]], [{ class: 'path' }, [[-.8, -.8], [-.1, -.02], [.6, .7]]], [{ class: 'minor', brunnel: 'bridge' }, [[.42, -.1], [.44, .15]]], [{ class: 'minor' }, [[.4, -.8], [.42, -.1]]], [{ class: 'minor' }, [[.44, .15], [.5, .9]]]]
const STREAM = [[-.95, .5], [-.4, .42], [-.02, .5], [.3, .7], [.95, .8]], POND = [[-.03, -.52], [.03, -.52], [.035, -.45], [-.03, -.46]], RIVER = [[-.95, -.62], [-.3, -.6], [.3, -.66], [.95, -.6], [.95, -.55], [.3, -.61], [-.3, -.55], [-.95, -.57]]
const HOUSES = [[-.301, -.2], [.0002, .3], [-.0001, .33], [.25, -.0003], [.5, .5], [.7, .2]], box = ([u, v], s = .008) => [[u - s / 2, v - s / 2], [u + s / 2, v - s / 2], [u + s / 2, v + s / 2], [u - s / 2, v + s / 2]]
const world = tile2 => { const [a, b] = tile2, put = inTile(a, b), from = (a - 1) * 2 - .032, to = from + 2.064, top = (b - 1) * 2 - .032, low = top + 2.064, near = p => p[0] > from && p[0] < to && p[1] > top && p[1] < low
  // Lines are given in short pieces, each to every tile that it comes near.
  const pieces = l => { const out = []; let now = []; for (let i = 0; i + 1 < l.length; i++) for (let k = 0; k <= 40; k++) { const q = [l[i][0] + (l[i + 1][0] - l[i][0]) * k / 40, l[i][1] + (l[i + 1][1] - l[i][1]) * k / 40]; if (near(q)) { const r = put(q); if (!now.length || r[0] !== now.at(-1)[0] || r[1] !== now.at(-1)[1]) now.push(r) } else { if (now.length > 1) out.push(now); now = [] } } if (now.length > 1) out.push(now); return out }
  const whole = (list, clip = v => v) => list.map(p => put(clip(p)).map((v, i) => Math.min(4160, Math.max(-64, v))))
  return tile({ transportation: LINES.map(([t, l]) => [2, pieces(l), t]).filter(f => f[1].length), waterway: [[2, pieces(STREAM), { class: 'stream' }]].filter(f => f[1].length), water: [[3, [whole(POND)], { class: 'pond', id: '7' }], [3, [whole(RIVER)], { class: 'river', id: '8' }]], building: [[3, HOUSES.filter(near).map(h => whole(box(h))), { render_height: 5 }]].filter(f => f[1].length) }) }
const parts = (x, y, maps = true) => { const out = []; for (let b = 0; b < 3; b++) for (let a = 0; a < 3; a++) out.push(block(`H${a}${b} `, height(x + a - 1, y + b - 1))); const tx = x >> 1, ty = y >> 1; for (const b of [1, y & 1 ? 2 : 0]) for (const a of [1, x & 1 ? 2 : 0]) if (maps || a === 1 && b === 1) out.push(block(a === 1 && b === 1 ? 'MAP ' : `M${a}${b} `, world([tx + a - 1 - (X >> 1), ty + b - 1 - (Y >> 1)]))); return out }
const one = (x, y, more = [], maps) => readPackage(bake([square(15, x, y, 3), ...parts(x, y, maps), ...more])), four = (more = () => [], maps) => new Map([0, 1].flatMap(j => [0, 1].map(i => [`${X + i} ${Y + j}`, one(X + i, Y + j, more(X + i, Y + j), maps)])))
const plain = four()

test('four squares at the corner of four map tiles have exactly the same heights where they meet, with roads, a river and a pond across', () => {
  const e = edges(plain); assert(e.points > 4 * 700); assert.equal(e.wrong, 0); assert(e.roads >= 8); assert.equal(e.open, 0, JSON.stringify(e))
  // The test must be able to fail: without the neighbours' tiles the edges part.
  assert(edges(four(undefined, false)).wrong > 0)
})
test('the ground does not stick through a road, and is flat from side to side', () => { for (const p of plain.values()) { const r = roads(p); assert(r.metres > 1000); assert(r.most < .3, `${r.most}`); assert(r.over < .001) } })
test('a bridge goes straight from side to side', () => { const b = [...plain.values()].flatMap(p => p.roads.filter(r => r.flags & 1).map(r => r.points)); assert(b.length >= 2); for (const p of b) { const [a, z] = [p[0], p.at(-1)]; for (const q of p) { const t = (q[2] - a[2]) / (z[2] - a[2]); assert(Math.abs(a[1] + (z[1] - a[1]) * t - q[1]) < .1) } } })
test('every house is in exactly one square', () => { const n = [...plain.values()].map(p => p.buildings.length); assert.equal(n.reduce((a, b) => a + b), HOUSES.length); for (const p of plain.values()) for (const b of p.buildings) { const low = Math.min(...b.rings[0].map(q => p.ground(q[0], q[1]))); assert(b.floors >= 1 && Math.abs(b.floor - low) < .3) } })
test('a house that a tile cuts off on both sides is built in two halves, without a gap', () => {
  const wide = (a, b) => tile({ building: [[3, [[[-64, 900], [90, 900], [90, 1000], [-64, 1000]].map(([x, y]) => [x + (a ? 4096 : 0) - 0, y]).map(([x, y]) => [a ? Math.min(4160, x + 0) : x, y])], { render_height: 9 }]] })
  const left = tile({ building: [[3, [[[4000, 900], [4160, 900], [4160, 1000], [4000, 1000]]], { render_height: 9 }]] }), right = wide(0, 0), H = block('H11 ', heights(() => 50)), p = readPackage(bake([square(15, 1001, 1000, 1), H, block('MAP ', left)])), q = readPackage(bake([square(15, 1002, 1000, 1), H, block('MAP ', right)]))
  assert.equal(p.buildings.length, 1); assert.equal(q.buildings.length, 1); assert.equal(Math.max(...p.buildings[0].rings[0].map(v => v[0])), 1); assert.equal(Math.min(...q.buildings[0].rings[0].map(v => v[0])), 0); assert.equal(p.buildings[0].floors, 2)
})
test('water lies in the ground, a pond is level, and a stream runs down but for the places where it dives under a road', () => {
  for (const p of plain.values()) { assert(p.water.length); for (const w of p.water) { const r = w.rings[0], y = r.map(q => q[1]); if (w.form) { const s = Math.sign(y.at(-1) - y[0]); assert(y.filter((v, i) => i && (v - y[i - 1]) * s < -.01).length <= y.length / 12, y.map(v => v.toFixed(1)).join()) } else { if (w.kind === 1) assert(Math.max(...y) === Math.min(...y)); let wet = 0, dry = 0; for (let j = .5; j < 90; j++) for (let i = .5; i < 90; i++) if (within(w.rings, i / 90, j / 90, 2)) { let s = 0, n = 0; for (const q of r) { const d = 1 / ((q[0] - i / 90) ** 2 + (q[2] - j / 90) ** 2 + 1e-9) ** 2; s += d * q[1]; n += d } p.ground(i / 90, j / 90) < s / n ? wet++ : dry++ } assert(wet >= dry * 3, `kind ${w.kind}: ${wet} wet, ${dry} dry`) } } }
})
const b = boundsOf(X, Y), east = boundsOf(X + 1, Y), over = { west: b.west + (b.east - b.west) * .6, east: east.west + (east.east - east.west) * .4, north: b.north - (b.north - b.south) * .5, south: b.south - (b.north - b.south) * .4 }
const ground = (lon, lat) => hill((lon + 180) / 360 * 2 ** 23, (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) * 2 ** 22)
test('heights of users are mixed in, fade out, leave holes alone, and edges stay equal', () => {
  const mid = [(over.west + over.east) / 2, (over.south + over.north) / 2], g = given(over, 260, 250, 1, (x, y) => Math.hypot(x - mid[0], y - mid[1]) < .0004 ? NaN : ground(x, y) + 6), s = four(() => [g]), e = edges(s); assert.equal(e.wrong, 0)
  const p = s.get(`${X} ${Y}`), old = plain.get(`${X} ${Y}`), P = (x, y) => p.height(x, y); assert(Math.abs(P(235, 175) - old.height(235, 175) - 6) < 2, `${P(235, 175) - old.height(235, 175)}`); assert.equal(P(20, 20), old.height(20, 20)); assert(p.quality.height > old.quality.height && p.quality.all > old.quality.all)
})
test('one large grid of heights is cut differently for each square, and the edges stay equal', async () => {
  const far = boundsOf(X + 1, Y + 1), g = { id: 3, west: b.west - .0131, north: b.north + .0117, east: far.east + .0123, south: far.south - .0142, w: 2300, h: 2210 }, d = Buffer.alloc(g.w * g.h * 4); for (let j = 0; j < g.h; j++) for (let i = 0; i < g.w; i++) d.writeFloatLE((i - 1300) ** 2 + (j - 900) ** 2 < 300 ? NaN : ground(g.west + (i + .5) / g.w * (g.east - g.west), g.north - (j + .5) / g.h * (g.north - g.south)) + 3 * Math.sin(i / 3), (j * g.w + i) * 4)
  const cuts = new Map(); for (const j of [0, 1]) for (const i of [0, 1]) cuts.set(`${X + i} ${Y + j}`, await heightBlock(g, .77, X + i, Y + j, async (from, to) => d.subarray(from * g.w * 4, to * g.w * 4)))
  assert(new Set([...cuts.values()].map(c => c.length + c.readDoubleLE(8))).size > 1); const e = edges(four((x, y) => [cuts.get(`${x} ${y}`)])); assert.equal(e.wrong, 0, JSON.stringify(e))
})
test('the best gift lies on top, and META tells quality and source', () => {
  const s = one(X, Y, [given(over, 60, 60, .9, () => 1500), given(over, 60, 60, .9, () => 1000), block('META', Buffer.from('{"sources":[{"layer":"height","name":"gift-1","credit":"Heights: Anu","quality":70}],"quality":{"height":61}}'))]); assert(s.height(215, 200) > 1400); assert.equal(s.quality.height, 61); assert.equal(s.sources.length, 3); assert.equal(s.sources.at(-1).credit, 'Heights: Anu')
})
test('a finer picture gives a larger one', () => { const p = one(X, Y, [photo({ ...over, west: b.west + .001, north: b.north - .001 }, 1, png(900, 900, () => [250, 10, 10]))]); assert.equal(p.picture.w, 1024); const o = (600 * 1024 + 600) * 3; assert(p.picture.rgb[o] > 240 && p.picture.rgb[o + 1] < 20); assert(p.quality.picture > 40) })
test('what users draw takes the place of the public things below it', () => {
  const at = (u, v) => [b.east + u * (b.east - b.west), b.south - v * (b.north - b.south)], h = HOUSES[0], list = [[{ is: 'building', kind: 3, floors: 2, roof: 1, height: 7 }, 'Polygon', [[...box(h, .009), box(h, .009)[0]].map(q => at(...q))]], [{ is: 'road', class: 2, width: 7, surface: 1 }, 'LineString', LINES[0][1].map(q => at(...q))], [{ is: 'field', area: 9 }, 'Polygon', [[[-.9, .6], [-.5, .6], [-.5, .9], [-.9, .9], [-.9, .6]].map(q => at(...q))]]]
  const s = four(() => [things(list)]); assert.equal(edges(s).wrong, 0); const p = s.get(`${X} ${Y}`); assert.equal([...s.values()].reduce((n, q) => n + q.buildings.length, 0), HOUSES.length); assert(p.buildings.some(q => q.kind === 3 && q.floors === 2 && q.height === 7)); assert(p.roads.some(r => r.cls === 2 && r.surface === 1)); assert(![...s.values()].some(q => q.roads.some(r => r.cls === 1)))
  assert.equal(s.get(`${X} ${Y + 1}`).area.at[Math.floor(.75 * 64) * 64 + Math.floor(.3 * 64)], 9)
})
test('the same input gives the same bytes', () => { const i = [square(15, X, Y, 1), ...parts(X, Y)]; assert(bake(i).equals(bake(i))) })
test('a damaged block is left out with a sentence, and without heights there is a reason', () => {
  const p = one(X, Y, [block('CHGT', Buffer.alloc(50)), block('CPIC', Buffer.concat([Buffer.alloc(32), f32(1), u32(0, 5)])), block('CMAP', Buffer.from('{"features":[{')), block('META', Buffer.from('nothing'))]); assert.equal(p.sections.NOTE.toString().split('\n').length, 4)
  assert.throws(() => bake([square(15, X, Y, 1)]), /heights of this square are missing/); assert.throws(() => bake([Buffer.from('abc')]), /ends too early/); assert.throws(() => bake([block('H11 ', height(X, Y))]), /which square/); assert.throws(() => bake([square(15, X, Y, 1), block('H11 ', height(X, Y)), Buffer.from('CHGT\xff\xff\xff\x7f', 'latin1')]), /longer than the input/); assert.throws(() => bake([square(15, 40000, 1, 1), block('H11 ', height(X, Y))]), /no such square/)
})
