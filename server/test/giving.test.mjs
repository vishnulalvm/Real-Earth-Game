// The whole way of a gift: given, checked, looked at by its giver, accepted by the owner, in the land, taken back. No internet: the world is invented in makers.mjs.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { openGiving } from '../giving.mjs'
import { readPackage } from './reading.mjs'
import { B, POND, TOKEN, X, Y, asc, blocksOf, chgt, csv, drone, edges, file, gpx, house, inSquare, land, readings, spot, thing, until, walk, warm, world } from './makers.mjs'

const CELL = 5e-5, inside = inSquare(0.3, 0.3, 0.7, 0.7), version = r => readPackage(r.body).version, bad = g => g.body.findings.filter(f => f.mark === 'bad').map(f => f.say).join(' ')
/// The blocks that the baker would get now, read from the store by a second reader of the same folder.
async function handed(w, x = X, y = Y) { const g = openGiving({ root: w.root, squares: w.s.squares, weather: async () => null }); try { return blocksOf(await g.blocks(x, y)) } finally { g.close() } }
const all = async (w, list) => Object.fromEntries(await Promise.all(list.map(async ([x, y]) => [`${x}/${y}`, version(await w.square(x, y))])))

test('heights: given, seen by the giver only, accepted, in the land of everybody, taken back', async t => {
  const w = await world(t), around = []; for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) around.push([X + u, Y + v]); const before = await all(w, around); assert(Object.values(before).every(v => v === 1))
  const g = await w.give('height', asc(inside, CELL), { credit: ' Anitha <b>K</b>\u202e ', made: '2026-11-03' }); assert.equal(g.status, 200, JSON.stringify(g.body)); assert.equal(g.body.state, 'waiting'); assert.equal(g.body.credit, 'Anitha b K /b'); assert.equal(g.body.licence, 'CC BY 4.0'); assert(g.body.trust > 0.9, JSON.stringify(g.body.findings)); assert.equal(g.body.squares, 1); assert.equal(g.body.sketch.given.length, g.body.sketch.known.length)
  // Waiting: nothing changes for others. The giver gets a square of his own, which is not stored.
  assert.deepEqual(await handed(w), []); const seen = await w.square(X, Y, `?gift=${g.body.secret}`); assert.equal(seen.status, 200); assert.equal(readPackage(seen.body).x, X); assert.equal(version(seen), 2); assert.equal(version(await w.square(X, Y)), 1); assert.equal((await w.call('/api/changes?since=0')).body.squares.length, 25)
  assert.equal((await w.square(X, Y, `?gift=${'x'.repeat(32)}`)).status, 404); assert.equal((await w.square(X, Y, `?gift=${g.body.id}`)).status, 401); const mine = await w.call(`/api/contributions?gift=${g.body.secret}`); assert.equal(mine.body.state, 'waiting'); assert(!('secret' in mine.body))

  const { now } = (await w.call('/api/changes?since=0')).body, list = await w.call('/api/contributions', { headers: w.owner }); assert.deepEqual(list.body.gifts.map(v => v.id), [g.body.id]); assert(!JSON.stringify(list.body).includes(g.body.secret))
  const yes = await w.decide(g.body.id, 'accept'); assert.equal(yes.body.state, 'accepted'); assert.equal(yes.body.again, 9)
  // Exactly the square and its neighbours are made again, without anybody asking for them, so that a running game hears of it.
  const changed = await until(async () => { const c = (await w.call(`/api/changes?since=${now}`)).body.squares; return c.length >= 9 && c }); assert.deepEqual(changed.map(c => `${c[0]}/${c[1]}`).sort(), around.filter(([x, y]) => Math.abs(x - X) < 2 && Math.abs(y - Y) < 2).map(p => p.join('/')).sort()); const after = await all(w, around); for (const [x, y] of around) assert.equal(after[`${x}/${y}`], Math.abs(x - X) < 2 && Math.abs(y - Y) < 2 ? 2 : 1)

  const b = await handed(w); assert.deepEqual(b.map(v => v.tag), ['CHGT', 'META']); const h = chgt(b[0].data); for (const [i, j] of [[0, 0], [7, 11], [h.w - 1, h.h - 1]]) assert(Math.abs(h.value(i, j) - land(h.north - (j + 0.5) * (h.north - h.south) / h.h, h.west + (i + 0.5) * (h.east - h.west) / h.w)) < 0.01); assert(h.weight > 0.4 && h.weight <= 1)
  const meta = JSON.parse(b[1].data); assert.equal(meta.sources[0].credit, 'Heights: Anitha b K /b, CC BY 4.0, changed'); assert.equal(meta.sources[0].date, '2026-11-03'); assert.deepEqual(Object.keys(meta.quality), ['height']); assert(meta.quality.height > 30 && meta.quality.height < 60)
  const next = await handed(w, X + 1, Y); assert.deepEqual(next.map(v => v.tag), ['CHGT']); assert(next[0].data.equals(b[0].data)); assert.deepEqual(await handed(w, X + 2, Y), [])
  const q = (await w.call(`/api/quality/15/${X}/${Y}`)).body; assert.equal(q.quality.height, meta.quality.height); assert.equal(q.layers.height.from[1].name, 'Anitha b K /b'); assert(!q.help.join().includes('Nobody has given heights'))

  // Decided: the secret link shows the same as everybody sees.
  assert.equal(version(await w.square(X, Y, `?gift=${g.body.secret}`)), 2); const marks = [], { touch } = w.s.squares; w.s.squares.touch = (...a) => { marks.push(a); return touch(...a) }
  const back = await w.call('/api/contributions/take-back', { method: 'POST', body: JSON.stringify({ gift: g.body.secret }) }); assert.equal(back.body.state, 'withdrawn'); assert.equal(back.body.credit, null); assert.deepEqual(readdirSync(join(w.root, 'gifts', 'files')), []); assert.equal(marks.length, 9); assert(marks.every(m => m[2] === true)); await until(async () => version(await w.square(X, Y)) === 3); assert.deepEqual(await handed(w), []); assert(!readFileSync(join(w.root, 'gifts', 'gifts.db')).includes(g.body.secret)); assert.equal((await w.decide(g.body.id, 'accept')).status, 409)
})

test('two gifts: the better one comes first, the same weights in every square, and refusing an accepted one takes it out', async t => {
  const w = await world(t), fine = await w.give('height', asc(inside, 2e-5)), rough = await w.give('height', asc(inSquare(-0.5, 0.2, 1.5, 0.8), 1.5e-4)); for (const g of [fine, rough]) { assert.equal(g.status, 200, JSON.stringify(g.body)); await w.decide(g.body.id, 'accept') }
  const here = (await handed(w)).filter(b => b.tag === 'CHGT').map(b => chgt(b.data)), side = (await handed(w, X + 1, Y)).filter(b => b.tag === 'CHGT').map(b => chgt(b.data)); assert.equal(here.length, 2); assert(here[0].weight > here[1].weight); assert.deepEqual(here.map(c => c.weight), side.map(c => c.weight))
  await w.decide(fine.body.id, { do: 'refuse', why: 'Wrong place <script>' }); const one = (await handed(w)).filter(b => b.tag === 'CHGT'); assert.equal(one.length, 1); const said = (await w.call(`/api/contributions?gift=${fine.body.secret}`)).body; assert.equal(said.state, 'refused'); assert.equal(said.why, 'Wrong place script'); assert.equal((await w.decide(fine.body.id, 'accept')).body.state, 'accepted')
})

test('a large gift is cut, and neighbours see exactly the same heights where they meet', async t => {
  const w = await world(t), cell = 2.5e-4, g = await w.give('height', asc(inSquare(-6, -6, 7, 7), cell)); assert.equal(g.status, 200, JSON.stringify(g.body)); assert.equal(g.body.squares, 169); await w.decide(g.body.id, 'accept')
  const [a, b] = await Promise.all([handed(w), handed(w, X + 1, Y)]), p = chgt(a[0].data), q = chgt(b[0].data); assert(p.w < 160 && p.west < B.west - (B.east - B.west) * 0.99 && p.east > B.east + (B.east - B.west) * 0.99)
  const shift = Math.round((q.west - p.west) / cell); assert(Math.abs(q.west - p.west - shift * cell) < 1e-9); for (let j = 0; j < p.h; j += 7) for (let i = shift; i < p.w; i += 5) assert.equal(p.value(i, j), q.value(i - shift, j))
})

test('heights with another zero, in feet, or from another place are found', async t => {
  const w = await world(t), gps = gpx(walk(inside, 700, -94)), low = await w.give('height', gps); assert(low.body.trust < 0.2); assert.match(bad(low), /94 m too low.*another zero/s)
  const moved = await w.give('height', gps, { fit: 'yes' }); assert(moved.body.trust > 0.85, JSON.stringify(moved.body.findings)); assert.match(moved.body.findings[0].say, /moved up by 9[34]/)
  assert.match(bad(await w.give('height', asc(inside, CELL, (a, b) => land(a, b) * 3.28))), /feet/); const far = inSquare(9.2, 9.2, 9.6, 9.6); assert.match(JSON.stringify((await w.give('height', asc(inside, CELL, (a, b) => 120 + 45 * Math.sin(a * 9000)))).body.findings), /shape of the land differs/)
  const spikes = await w.give('height', asc(inside, CELL, (a, b) => land(a, b) + (Math.floor(a / CELL) % 5 ? 0 : 400))); assert.match(bad(spikes), /% of the heights are far away/); assert.match(bad(await w.give('height', asc(far, CELL, () => 120))), /Every height is the same/)
  assert.equal((await w.give('height', gps)).status, 409); const both = await Promise.all([1, 2].map(() => w.give('height', csv(inside, CELL)))); assert.deepEqual(both.map(g => g.status).sort(), [200, 409])
})

test('pictures: compared with the satellite, cleaned, and handed to exactly the squares they touch', async t => {
  const w = await world(t), b = inSquare(0.5, 0.1, 1.5, 0.9), g = await w.give('picture', drone(b, 700), edges(b)); assert.equal(g.status, 200, JSON.stringify(g.body)); assert(g.body.trust > 0.9, JSON.stringify(g.body.findings)); assert.equal(g.body.squares, 2); assert.equal(g.body.sketch.given.length, g.body.sketch.known.length)
  await w.decide(g.body.id, 'accept'); const [mine, side, none] = await Promise.all([handed(w), handed(w, X + 1, Y), handed(w, X - 1, Y)]); assert.deepEqual([mine, side, none].map(l => l.map(v => v.tag).join()), ['CPIC,META', 'CPIC,META', '']); assert.equal(mine[0].data.readDoubleLE(0), b.west); assert(mine[0].data.subarray(40).equals(drone(b, 700)))
  assert.match(bad(await w.give('picture', drone(b, 300, { at: () => [90, 120, 60] }), edges(b))), /one colour/); const away = await w.give('picture', drone(b, 300, { at: (a, c) => { const v = 90 + 50 * Math.sin(a * 5100 + 1) * Math.sin(c * 4700); return [v, v, v] } }), edges(b)); assert(away.body.trust < 0.6); assert.match(JSON.stringify(away.body.findings), /does not look like/)
  assert.match((await w.give('picture', drone(b, 200), edges(inSquare(0, 0, 0.05, 1)))).body.error, /stretched/); assert.match((await w.give('picture', drone(b, 200))).body.error, /west, south, east and north/); assert.match((await w.give('picture', drone(b, 8), edges(b))).body.error, /coarser/)
  const clear = await w.give('picture', drone(b, 200, { ways: 4, at: (a, c) => [90 + (a * 3e5 % 60), 120, 60, c < B.east ? 0 : 255] }), edges(b)); assert.match(JSON.stringify(clear.body.findings), /50 %.*old picture stays/)
})

test('maps: houses in water and doubles are found, and each square gets its own things', async t => {
  const w = await world(t), at = i => spot([2600 + i * 40, 3000]), good = await w.give('map', file(...Array.from({ length: 20 }, (_, i) => house(at(i), { building: 'house', 'building:levels': 1 })), thing({ highway: 'residential' }, 'LineString', [spot([2100, 2600]), spot([3900, 2600])]), thing({ crop: 'rice' }, 'Polygon', [[spot([1000, 3000]), spot([2600, 3000]), spot([2600, 3400]), spot([1000, 3400])]])))
  assert.equal(good.status, 200, JSON.stringify(good.body)); assert.equal(good.body.licence, 'ODbL 1.0'); assert(good.body.trust > 0.9, JSON.stringify(good.body.findings)); const say = JSON.stringify(good.body.findings); assert.match(say, /20 houses, 1 road, 1 field/); assert.match(say, /No house stands in water/); assert.match(say, /on the public map already, in the same places/)
  const wet = await w.give('map', file(...Array.from({ length: 6 }, (_, i) => house(spot([POND[0][0] + 20 + i * 30, 2300]))), house(spot([2705, 2712])))); assert.match(bad(wet), /6 of 7 houses stand in water/); assert.match(JSON.stringify(wet.body.findings), /1 of 7 houses is on the public map/)
  await w.decide(good.body.id, 'accept'); const m = await handed(w), c = JSON.parse(m[0].data); assert.equal(m[0].tag, 'CMAP'); assert.equal(c.type, 'FeatureCollection'); assert(c.weight > 0.5); assert.deepEqual(c.features.map(f => f.properties.is).sort(), [...Array(20).fill('building'), 'field', 'road']); assert.deepEqual(c.features.at(-1).properties, { is: 'field', area: 2 }); const west = JSON.parse((await handed(w, X - 1, Y))[0].data); assert(west.features.every(f => f.properties.is !== 'building')); const meta = JSON.parse(m[1].data); assert(meta.quality.map > 40); assert.match(meta.sources[0].credit, /^Map: a player, ODbL 1.0/)
})

test('weather: a station is compared, and its fresh readings come out only after the owner said yes', async t => {
  let time = Date.UTC(2026, 11, 31, 12), w = await world(t, { gifts: { now: () => time } }); const g = await w.give('weather', readings(time - 48 * 36e5, 288)); assert.equal(g.status, 200, JSON.stringify(g.body)); assert(g.body.trust > 0.9, JSON.stringify(g.body.findings)); const giving = () => { const v = openGiving({ root: w.root, squares: w.s.squares, now: () => time }), r = v.stations(10.8, 76.8); v.close(); return r }
  assert.deepEqual(giving(), []); assert.equal((await w.give('weather', readings(time - 36e5, 5, { over: () => ({ temperature: 45 }) }))).body.findings.some(f => f.mark === 'bad'), true); assert.match(bad(await w.give('weather', readings(time - 72 * 36e5, 100, { over: () => ({ humidity: 55 }) }))), /humidity never changes/)
  const send = (n = 3, over) => w.call(`/api/contributions/readings?gift=${g.body.secret}`, { method: 'POST', body: readings(time - n * 6e5, n, { over }) }); assert.equal((await send()).status, 409); assert.equal((await w.decide(g.body.id, 'accept')).body.live, false); const s = giving(); assert.equal(s.length, 1); assert.deepEqual(Object.keys(s[0]).sort(), ['from', 'humidity', 'lat', 'lon', 'quality', 'rain', 'temperature', 'time', 'wind']); assert.equal(s[0].time, time - 6e5); assert(Math.abs(s[0].temperature - warm(s[0].time)) < 0.06); assert(s[0].quality >= 60 && s[0].quality <= 100)
  // Old readings are no weather of now. New ones only count when the owner allowed this station to send on.
  time += 3 * 36e5; assert.deepEqual(giving(), []); assert.equal((await send()).status, 403); await w.decide(g.body.id, { do: 'accept', live: true }); assert.equal((await send()).status, 200); assert.equal(giving().length, 1); const wild = await send(3, () => ({ temperature: 55, humidity: 3, wind: 150 })); assert.equal(wild.status, 422); assert.match(wild.body.error, /do not fit/); assert.equal((await w.call(`/api/quality/15/${X}/${Y}`)).body.layers.weather.from.length, 1)
})

test('quality: what is known, what would help, and a coarse map of it', async t => {
  const w = await world(t), q = (await w.call(`/api/quality/15/${X}/${Y}`)).body; assert.deepEqual(q.quality, { height: 30, picture: 25, map: 40, all: 32 }); assert.equal(q.help.length, 2); assert.match(q.help[0], /Nobody has given heights here/)
  const g = await w.give('height', csv(inSquare(0.02, 0.02, 0.98, 0.98), 1e-4)); await w.decide(g.body.id, 'accept'); const span = B.east - B.west, a = (await w.call(`/api/quality/area?${new URLSearchParams({ west: B.west - span * 1.5, east: B.east + span * 1.5, south: B.south - span * 1.4, north: B.north + span * 1.4 })}`)).body; assert.equal(a.step, 1); assert.equal(a.quality.length, a.w * a.h); a.quality.forEach((v, i) => { const here = a.x + i % a.w === X && a.y + Math.floor(i / a.w) === Y; assert(here ? v > 40 : v === 32, `${v}`) })
  const wide = (await w.call('/api/quality/area?west=70&east=78&south=8&north=14')).body; assert(wide.step === 32 && wide.w <= 32 && wide.h <= 32); assert.equal((await w.call('/api/quality/area?west=-170&east=170&south=-80&north=80')).status, 400); assert.equal((await w.call('/api/quality/area?west=5')).status, 400); assert.equal((await w.call('/api/quality/15/40000/1')).status, 400)
})

test('far in the north, where squares are small, a gift is still cut 750 m outside', async () => {
  const { cut } = await import('../giving/blocks.mjs'), { boundsOf, tileOf } = await import('../places.mjs'), { x, y } = tileOf(69, 20), b = boundsOf(x, y), c = cut({ west: 19, south: 68.5, east: 21, north: 69.5, w: 4000, h: 4000 }, x, y); assert((c.north - b.north) * 111320 > 749 && (b.south - c.south) * 111320 > 749); assert((b.west - c.west) * 111320 * Math.cos(69 * Math.PI / 180) > 749)
})
test('one more gift never makes the quality smaller', async () => { const { layer } = await import('../giving/quality.mjs'); for (let i = 0; i < 300; i++) { const v = k => (Math.sin(i * 12.9898 + k * 78.233) * 43758.5453 % 1 + 1) % 1, g = Array.from({ length: 5 }, (_, k) => ({ quality: 95 * v(k), trust: v(k + 9), share: v(k + 20) })); for (let n = 1; n <= 5; n++) assert(layer(30, g.slice(0, n)) >= layer(30, g.slice(0, n - 1))) } })
test('the page comes with its own files only, and allows no others', async t => {
  const w = await world(t), p = await w.call('/give'), html = String(p.body), csp = p.heads.get('content-security-policy'); assert.equal(p.status, 200); assert.match(p.heads.get('content-type'), /text\/html/); assert.match(csp, /default-src 'none'.*script-src 'self'.*frame-ancestors 'none'/); assert(!/unsafe|http/.test(csp)); assert(!/ on[a-z]+=|<style|style=|<script(?![^>]* src="\/give\.js")/.test(html)); for (const m of html.matchAll(/<(?:script|link|img)[^>]+(?:src|href)="([^"]+)"/g)) assert.match(m[1], /^(\/give\.|data:)/)
  for (const f of ['/give.js', '/give-photo.js', '/give-place.js', '/give-cut.js', '/give-assets.js', '/give.css']) { const r = await w.call(f); assert.equal(r.status, 200); assert(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(|@import|url\(/.test(String(r.body)), f) }
})

test('public services that do not answer make a gift doubtful, not impossible', async t => {
  const none = async () => { throw Error('refused') }, w = await world(t, { sources: { heights: { read: none }, picture: { read: none }, map: { read: none } }, gifts: { weather: none } }), b = inside
  const list = [await w.give('height', asc(b, CELL)), await w.give('picture', drone(b, 200), edges(b)), await w.give('map', file(house(spot([2600, 3000])))), await w.give('weather', readings(Date.now() - 36e5, 4))]; for (const g of list) { assert.equal(g.status, 200, JSON.stringify(g.body)); assert(g.body.trust > 0.2 && g.body.trust < 0.8, `${g.body.kind} ${g.body.trust}`); assert.match(JSON.stringify(g.body.findings), /could not be compared/) }
})
