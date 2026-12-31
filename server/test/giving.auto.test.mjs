// How gifts go without the owner, which is the normal way: what passes the checks is in the world at once, what does not is sent back with the reason.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { readPackage } from './reading.mjs'
import { X, Y, asc, csv, drone, edges, file, gpx, house, inSquare, land, readings, spot, thing, until, walk, world } from './makers.mjs'

const CELL = 5e-5, inside = inSquare(0.3, 0.3, 0.7, 0.7), alone = (t, gifts) => world(t, { gifts: { review: false, ...gifts } }), files = w => readdirSync(join(w.root, 'gifts', 'files')), square = async w => readPackage((await w.square(X, Y)).body)

test('a good gift is in the land of everybody without anybody accepting it, and goes when it is taken back', async t => {
  const w = await alone(t), before = await square(w), { now } = (await w.call('/api/changes?since=0')).body
  const g = await w.give('height', asc(inside, CELL, (a, b) => land(a, b) + 4), { credit: 'Anitha' }); assert.equal(g.status, 200, JSON.stringify(g.body)); assert.equal(g.body.state, 'accepted'); assert.equal(g.body.again, 1); assert(g.body.decided)
  // A game that runs hears of it: nobody asked for the square in between.
  await until(async () => (await w.call(`/api/changes?since=${now}`)).body.squares.some(s => s[0] === X && s[1] === Y)); const after = await square(w); assert.equal(after.version, before.version + 1); assert(after.height(128, 128) - before.height(128, 128) > 1); assert(after.sources.some(s => /Anitha/.test(s.credit)))
  await w.call('/api/contributions/take-back', { method: 'POST', body: JSON.stringify({ gift: g.body.secret }) }); const back = await until(async () => { const p = await square(w); return p.version > after.version && p }); assert.equal(back.height(128, 128), before.height(128, 128)); assert.deepEqual(files(w), [])
})
test('the owner can still take a gift out again', async t => {
  const w = await alone(t), g = (await w.give('height', asc(inside, CELL))).body; await square(w); assert.equal((await w.call(`/api/contributions/${g.id}`, { method: 'POST', body: '{"do":"refuse"}' })).status, 401)
  const list = (await w.call('/api/contributions?state=accepted', { headers: w.owner })).body; assert.deepEqual(list.gifts.map(v => v.id), [g.id]); assert.equal((await w.decide(g.id, { do: 'refuse', why: 'Wrong place' })).body.state, 'refused'); assert(!(await square(w)).sources.some(s => s.name === `gift-${g.id}`))
})
test('what is clearly wrong is sent back with the reason, and nothing of it is kept', async t => {
  const w = await alone(t), b = inSquare(0.5, 0.1, 1.5, 0.9), not = async (g, why) => { const r = await g; assert.equal(r.status, 422, JSON.stringify(r.body).slice(0, 300)); assert.match(r.body.error, why) }
  await not(w.give('height', asc(inside, CELL, (a, c) => land(a, c) * 3.28), { fit: 'auto' }), /not put into the world.*in feet/); await not(w.give('height', gpx(walk(inside, 700, -94))), /94 m too low/); await not(w.give('picture', drone(b, 300, { at: () => [90, 120, 60] }), edges(b)), /one colour/)
  await not(w.give('picture', drone(b, 300, { at: (a, c) => { const v = 90 + 50 * Math.sin(a * 5100 + 1) * Math.sin(c * 4700); return [v, v, v] } }), edges(b)), /does not look like the satellite picture/); await not(w.give('map', file(...Array.from({ length: 6 }, (_, i) => house(spot([2220 + i * 30, 2300]))))), /stand in water/)
  await not(w.give('map', file(house(spot([2600, 3000]), { building: 'yes', source: 'Bing Maps' }))), /keep their rights/); await not(w.give('weather', readings(Date.now() - 36e5, 5, { over: () => ({ temperature: 45 }) })), /temperature is usually/)
  await not(w.give('height', csv(inSquare(0, 0, 1, 1), 4e-4)), /not finer than what we have/); assert.deepEqual(files(w), []); assert.deepEqual((await w.call('/api/contributions?state=waiting', { headers: w.owner })).body.counts, {})
})
test('a small doubt does not keep a gift out: one that could not be compared, or a picture of one garden', async t => {
  const small = inSquare(0.4, 0.4, 0.5, 0.5), w = await alone(t), one = await w.give('picture', drone(small, 300), edges(small)); assert.equal(one.body.state, 'accepted', JSON.stringify(one.body)); assert(one.body.trust < 0.8)
  const none = async () => { throw Error('refused') }, q = await world(t, { sources: { heights: { read: none }, picture: { read: none }, map: { read: none } }, gifts: { review: false, weather: none } }); for (const g of [q.give('height', asc(inside, CELL)), q.give('picture', drone(small, 200), edges(small)), q.give('map', file(house(spot([2600, 3000])))), q.give('weather', readings(Date.now() - 36e5, 4))]) { const r = await g; assert.equal(r.body.state, 'accepted', JSON.stringify(r.body)) }
})
test('fit=auto lifts the track of a receiver with another zero, and leaves a good survey alone', async t => {
  const w = await alone(t), track = await w.give('height', gpx(walk(inside, 700, -94)), { fit: 'auto' }); assert.equal(track.body.state, 'accepted', JSON.stringify(track.body)); assert.match(track.body.findings[0].say, /moved up by 9[34]/)
  const survey = await w.give('height', asc(inside, CELL, (a, b) => land(a, b) - 3), { fit: 'auto' }); assert.equal(survey.body.state, 'accepted'); assert(!JSON.stringify(survey.body.findings).includes('moved'))
})
test('a weather station counts at once and may send on', async t => {
  const w = await alone(t), g = (await w.give('weather', readings(Date.now() - 30 * 6e4, 3))).body; assert.equal(g.state, 'accepted', JSON.stringify(g)); assert.equal(g.live, true); assert.equal((await w.call(`/api/quality/15/${X}/${Y}`)).body.layers.weather.from.length, 1)
  assert.equal((await w.call(`/api/contributions/readings?gift=${g.secret}`, { method: 'POST', body: readings(Date.now() - 5 * 6e4, 1) })).status, 200); assert.equal((await w.call(`/api/contributions/readings?gift=${g.secret}`, { method: 'POST', body: readings(Date.now() - 2 * 6e4, 1, { over: () => ({ temperature: 55, humidity: 3, wind: 150 }) }) })).status, 422)
})
test('the map under a picture: the satellite picture, and lines of houses, roads and water', async t => {
  const w = await alone(t), at = `${X >> 1}/${Y >> 1}`, p = await w.call(`/api/known/picture/14/${at}`); assert.equal(p.status, 200); assert.match(p.heads.get('content-type'), /^image\//); const m = (await w.call(`/api/known/map/14/${at}`)).body; assert.equal(m.size, 4096); assert.deepEqual([m.houses.length, m.roads.length, m.water.length], [1, 1, 1]); assert.deepEqual(m.roads[0], [2100, 2600, 3900, 2600]); assert.deepEqual(m.houses[0].slice(0, 4), [2700, 2700, 2720, 2700])
  assert.deepEqual((await w.call('/api/known/map/14/5/5')).body.houses, []); assert.equal((await w.call('/api/known/map/14/16384/1')).status, 400); assert.equal((await w.call('/api/known/heights/14/1/1')).status, 404)
})
