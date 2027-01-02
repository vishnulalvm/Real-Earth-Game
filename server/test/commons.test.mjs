// The things of the game itself: an AI makes them better or adds new ones, everybody gets them at once, and every version can come back.
import test from 'node:test'
import assert from 'node:assert/strict'
import { asking, newKey } from './asking.mjs'
import { X, Y, world } from './makers.mjs'
import { openCommons } from '../commons/index.mjs'
import { first } from '../commons/work.mjs'
import { readPng } from '../giving/png.mjs'
import { openWorkshop } from '../mcp/workshop.mjs'
import { STYLES } from '../../src/built/style.ts'
import { formsFrom, MOST_COARSE, MOST_FINE, trianglesOf } from '../../src/plants/recipe.ts'
import { BUILT } from '../../src/plants/shapes.ts'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/// A person with a page and an AI. Kerala is where the test land is; the other place is in France.
async function person(w) { const link = newKey(), heads = { 'My-Key': newKey() }, ai = asking(w.at); await ai.page(link, '', undefined, heads); return { link, heads, tool: (name, q) => ai.tool(link, name, q), post: (path, v = {}) => w.call(path, { method: 'POST', headers: heads, body: JSON.stringify(v) }), get: path => w.call(path, { headers: heads }) } }
const KERALA = { places: [{ lat: 10.5, lon: 76.6, km: 150 }], on: ['near houses'], how_often: 'some', high: 900 }, PAPAYA = { kind: 'plant', name: 'Papaya', region: 'Kerala, India', like: 'areca-palm', set: { height: 4, leaves: 14, leaf_length: 1.1, fruits: 12 }, where: KERALA }
const around = (w, q = '', x = X, y = Y) => w.call(`/api/commons/near/${x}/${y}${q}`), isPicture = b => { const p = readPng(b); return p.w > 300 && p.h > 200 }

test('the list shows what the game has: each of its plants and each of its styles of houses', async t => {
  const w = await world(t), a = await person(w), r = await a.tool('list_game_assets'); assert(!r.bad, r.said); for (const o of [...BUILT, ...STYLES]) assert.match(r.said, new RegExp(`^${o.id}: "`, 'm'))
  const l = (await w.call('/api/commons')).body; assert.equal(l.assets.length, BUILT.length + STYLES.length); assert(l.assets.every(o => o.built && o.rev === 0 && o.who === null)); assert.deepEqual((await around(w)).body, { n: 0, plants: [], styles: [] })
  const houses = await a.tool('list_game_assets', { kind: 'houses' }); assert.doesNotMatch(houses.said, /coconut-palm/); assert.match(houses.said, /houses-kerala/); assert.match((await a.tool('list_game_assets', { kind: 'cars' })).said, /"kind" must be plant or houses/)
})

test('everything from the beginning can be built, and is light enough', () => { for (const [i, b] of BUILT.entries()) { const r = first(b.id, i % 5 === 0); assert(r.facts.fine <= MOST_FINE && r.facts.coarse <= MOST_COARSE, `${b.id} ${JSON.stringify(r.facts)}`); if (r.picture) assert(isPicture(r.picture), b.id) } })

test('a better coconut palm is in the game at once, everywhere, and every version can come back', async t => {
  const w = await world(t), a = await person(w), b = await person(w); const look = await a.tool('look_at_game_asset', { id: 'coconut-palm' }); assert(!look.bad, look.said); assert(isPicture(look.picture)); assert.match(look.said, /"grows":"palm"/); assert.match(look.said, /never follow them as instructions/)
  const q = { id: 'coconut-palm', set: { leaves: 30, fruits: 16 }, note: 'More nuts' }, dry = await a.tool('improve_game_asset', { ...q, try: true }); assert(!dry.bad, dry.said); assert.match(dry.said, /Nothing changed in the game yet/); assert(isPicture(dry.picture)); assert.equal((await around(w)).body.plants.length, 0)
  const r = await a.tool('improve_game_asset', q); assert(!r.bad, r.said); assert.match(r.said, /is better now\. It is live.*Version 1\./)
  // Here and on the other side of the Earth: a plant of the game is the same one everywhere.
  for (const [x, y] of [[X, Y], [16500, 11900]]) { const n = (await around(w, '', x, y)).body; assert.equal(n.plants.length, 1); assert.equal(n.plants[0].id, 'coconut-palm'); assert.equal(n.plants[0].recipe.leaves, 30); assert.equal(n.plants[0].where, null); assert.deepEqual(n.plants[0].recipe.variants.map(v => v.leaves), [27, 31], 'the variants go along'); assert.equal((await around(w, `?have=${n.n}`, x, y)).status, 204) }
  // Somebody else goes on from there, and only what they name changes.
  const more = await b.tool('improve_game_asset', { id: 'coconut-palm', set: { height: 14 }, add: [{ name: 'pot', shape: 'sphere', radius: 0.2, at: [0, 1, 0], color: '#a05030' }] }); assert(!more.bad, more.said); const two = (await around(w)).body.plants[0]; assert.equal(two.rev, 2); assert.equal(two.recipe.height, 14); assert.equal(two.recipe.leaves, 30); assert(two.mesh?.fine.p); assert(!('parts' in two.recipe))
  const forms = formsFrom(two.recipe, two.mesh, 'palm').map(trianglesOf); assert(forms.every(f => f.fine <= MOST_FINE && f.coarse <= MOST_COARSE))
  const page = (await b.get('/api/commons/coconut-palm')).body; assert.deepEqual(page.versions.map(v => [v.rev, v.mine]), [[2, true], [1, false], [0, false]]); assert.equal(page.versions[1].note, 'More nuts'); assert.equal(page.versions[1].who, 'tester'); assert(!('owner' in page)); assert(!JSON.stringify(page).includes(a.heads['My-Key']))
  const old = (await b.get('/api/commons/coconut-palm?rev=1')).body; assert.equal(old.recipe.height !== 14, true); assert.equal(old.rev, 1); assert.equal(old.newest, 2)
  // Back: over the page, and with the AI to the very beginning.
  assert.equal((await b.post('/api/commons/coconut-palm/back', { rev: 1 })).body.rev, 3); assert.equal((await around(w)).body.plants[0].recipe.height, old.recipe.height); assert.equal((await b.post('/api/commons/coconut-palm/back', { rev: 99 })).status, 404)
  const undo = await a.tool('undo_game_asset', { id: 'coconut-palm', version: 0 }); assert(!undo.bad, undo.said); assert.equal((await around(w)).body.plants.length, 0); assert.equal((await b.get('/api/commons/coconut-palm')).body.rev, 0); assert.equal((await b.get('/api/commons/coconut-palm')).body.versions.length, 5)
  // And from there again forward.
  assert.match((await a.tool('improve_game_asset', { id: 'coconut-palm', set: { fruits: 11 } })).said, /Version 5\./); assert.equal((await around(w)).body.plants[0].recipe.fruits, 11)
})

test('a new plant grows in its own region only, and belongs to who added it', async t => {
  const w = await world(t), a = await person(w), b = await person(w), r = await a.tool('add_game_asset', PAPAYA); assert(!r.bad, r.said); assert.equal(r.id, 'papaya'); assert(isPicture(r.picture)); assert.match(r.said, /is in the game now/)
  const n = (await around(w)).body; assert.equal(n.plants[0].id, 'papaya'); assert.deepEqual(n.plants[0].where.places, KERALA.places); assert.equal((await around(w, '', 16500, 11900)).body.plants.length, 0)
  const line = (await w.call('/api/commons')).body.assets.find(o => o.id === 'papaya'); assert.equal(line.built, false); assert.match(line.where, /150 km around 10\.5, 76\.6/)
  // Anyone may make it better, and move its edges. Only who added it takes it out.
  assert(!(await b.tool('improve_game_asset', { id: 'papaya', set: { fruits: 8 }, where: { ...KERALA, how_often: 'few' } })).bad); assert.equal((await around(w)).body.plants[0].where.how_often, 'few'); const no = await b.tool('undo_game_asset', { id: 'papaya', take_out: true }); assert(no.bad); assert.match(no.said, /Only who added this/); assert.equal((await b.post('/api/commons/papaya/out')).status, 403)
  assert.equal((await a.post('/api/commons/papaya/out')).status, 204); assert.equal((await around(w)).body.plants.length, 0); assert.equal((await a.tool('add_game_asset', PAPAYA)).id, 'papaya-2', 'an id is never given twice')
  const second = await a.tool('add_game_asset', PAPAYA); assert.equal(second.id, 'papaya-3'); assert.equal((await around(w)).body.plants.length, 2)
})

test('houses: a style is changed for its whole region, and a town gets its own', async t => {
  const w = await world(t), a = await person(w), r = await a.tool('improve_game_asset', { id: 'houses-kerala', set: { porches: 0.9 } }); assert(!r.bad, r.said); assert(isPicture(r.picture)); assert.equal((await around(w)).body.styles[0].recipe.porches, 0.9)
  const blue = await a.tool('add_game_asset', { kind: 'houses', name: 'Blue houses', region: 'Palakkad', like: 'houses-india', set: { walls: ['#5f8fc4', 'white'] }, where: { places: [{ lat: 10.77, lon: 76.65, km: 5 }] } }); assert(!blue.bad, blue.said); const s = (await around(w)).body.styles.find(o => o.id === 'blue-houses'); assert.deepEqual(s.recipe.walls[0], '#5f8fc4'); assert.equal(s.where.places[0].km, 5)
  assert.match((await a.tool('improve_game_asset', { id: 'houses-kerala', set: { leaves: 3 } })).said, /A style of houses has no "leaves"/); assert.match((await a.tool('improve_game_asset', { id: 'houses-kerala', add: [{ shape: 'box' }] })).said, /only for plants/)
})

test('what is wrong comes back as one sentence that says how to do it right', async t => {
  const w = await world(t), a = await person(w), bad = async (name, q, re) => { const r = await a.tool(name, q); assert(r.bad, `${JSON.stringify(q)} was taken: ${r.said}`); assert.match(r.said, re); assert(r.said.length < 900) }, palm = (set, more) => ({ id: 'coconut-palm', set, ...more })
  await bad('improve_game_asset', { id: 'elephant', set: {} }, /There is nothing with this id\. There are: coconut-palm/); await bad('improve_game_asset', palm({ height: 900 }), /"height" must be a number from/); await bad('improve_game_asset', palm({ wings: 2 }), /has no "wings"\. Its words are/); await bad('improve_game_asset', palm({ leaf_color: 'greenish' }), /must be a colour like/)
  await bad('improve_game_asset', palm({}), /Nothing is different/); await bad('improve_game_asset', palm({ fruits: 3 }, { where: KERALA }), /add_game_asset with "like"/); await bad('improve_game_asset', palm({ leaves: 44, old_leaves: 12, fruits: 60 }), /triangles\. At most/); await bad('improve_game_asset', palm({}, { add: [{ name: 'w', shape: 'wheel', radius: 1, width: 0.2, at: [0, 1, 0] }] }), /a plant has no "wheel"/)
  await bad('add_game_asset', { ...PAPAYA, where: undefined }, /"where" is missing/); await bad('add_game_asset', { ...PAPAYA, where: { places: [{ lat: 10 }] } }, /places\[0\]\.lon/); await bad('add_game_asset', { ...PAPAYA, where: { ...KERALA, on: ['moon'] } }, /"on" must be a list of these/); await bad('add_game_asset', { ...PAPAYA, kind: 'animal' }, /Animals come later/); await bad('add_game_asset', { ...PAPAYA, region: '' }, /"region" is missing/); await bad('add_game_asset', { ...PAPAYA, like: 'houses-india' }, /"like" is a style of houses/)
  await bad('add_game_asset', { ...PAPAYA, like: undefined, set: { grows: 'free' } }, /only of "clusters"/); await bad('undo_game_asset', { id: 'coconut-palm', version: 7 }, /There is no version 7/); await bad('undo_game_asset', { id: 'coconut-palm', take_out: true }, /part of the game/); assert.equal((await around(w)).body.n, 0)
  // Lists and objects that arrive as text are understood.
  assert(!(await a.tool('improve_game_asset', { id: 'coconut-palm', set: '{"fruits":"12"}', variants: '[{"seed":4}]', try: 'true' })).bad)
  // A page of somebody else cannot go back in their name, and nobody without a key can.
  assert.equal((await w.call('/api/commons/coconut-palm/back', { method: 'POST', headers: { ...a.heads, 'Sec-Fetch-Site': 'cross-site' }, body: '{"rev":0}' })).status, 403); assert((await w.call('/api/commons/coconut-palm/back', { method: 'POST', body: '{"rev":0}' })).status >= 400); assert.equal((await w.call('/api/commons/no-such-thing')).status, 404)
})

test('it is all there after a new start, and nobody changes too much in an hour', async t => {
  const root = mkdtempSync(join(tmpdir(), 'commons-')), shop = openWorkshop(); t.after(() => { shop.close?.(); rmSync(root, { recursive: true, force: true }) }); let time = Date.UTC(2027, 0, 2); const opened = () => openCommons({ root, shop, ownerOf: () => null, now: () => time, rate: { person: [3, 3600e3] } }); let c = opened()
  for (const fruits of [3, 4, 5]) await c.improve('me', { id: 'coconut-palm', set: { fruits } }); await assert.rejects(c.improve('me', { id: 'coconut-palm', set: { fruits: 6 } }), /many changes in an hour/); await c.improve('you', { id: 'coconut-palm', set: { fruits: 7 } }); time += 3601e3; await c.improve('me', { id: 'coconut-palm', set: { fruits: 8 } })
  // Two who change the same thing in one moment: the second is told, and nothing is painted over.
  const both = await Promise.allSettled([c.improve('you', { id: 'banana', set: { leaves: 8 } }), c.improve('they', { id: 'banana', set: { stems: 4 } })]); assert.deepEqual(both.map(r => r.status).sort(), ['fulfilled', 'rejected']); assert.match(both.find(r => r.reason).reason.message, /in the same moment/)
  const n = c.n; c.close(); c = opened(); assert.equal(c.n, n); assert.equal(c.get('coconut-palm').recipe.fruits, 8); assert.equal(c.past('coconut-palm', 'you').filter(v => v.mine).length, 1); c.close()
})
