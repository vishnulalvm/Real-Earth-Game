// A gift that the baker cannot use: the land stays, and the giver and the owner read why.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { readPackage } from './reading.mjs'
import { X, Y, asc, edges, inSquare, shade, until, world } from './makers.mjs'
import { png } from './tiles.mjs'
const over = inSquare(.2, .2, .8, .8), drone = png(300, 300, (i, j) => shade(over.north - (j + .5) / 300 * (over.north - over.south), over.west + (i + .5) / 300 * (over.east - over.west)))
test('a gift whose file got damaged is left out, and says so once', async t => {
  const w = await world(t), g = await w.give('picture', drone, edges(over)); assert.equal(g.status, 200, JSON.stringify(g.body)); assert.equal((await w.decide(g.body.id, 'accept')).status, 200)
  const good = readPackage((await w.square(X, Y)).body); assert(good.picture.w >= 256); assert(!good.sections.NOTE)
  const dir = join(w.root, 'gifts', 'files'); for (const f of readdirSync(dir)) writeFileSync(join(dir, f), 'no picture any more')
  for (const again of [1, 2]) { w.s.squares.touch(X, Y, true); await w.square(X, Y) }
  const p = readPackage((await w.square(X, Y)).body); assert(p.version > good.version); assert.match(p.sections.NOTE.toString(), new RegExp(`^gift ${g.body.id}: `)); assert(p.picture && p.buildings.length && p.water.length)
  const said = (await w.call(`/api/contributions?gift=${g.body.secret}`)).body.findings.filter(f => /could not be used/.test(f.say)); assert.equal(said.length, 1); assert.equal(said[0].mark, 'bad')
  const list = (await w.call('/api/contributions?state=accepted', { headers: w.owner })).body.gifts[0]; assert(list.findings.some(f => /could not be used/.test(f.say)))
})
test('heights that a user gave are in the land of the server', async t => {
  const w = await world(t), before = readPackage((await w.square(X, Y)).body), g = await w.give('height', asc(over, 5e-5, (la, lo) => 5 + 120 + 25 * Math.sin((la - 10.7) * 300) + 20 * Math.cos((lo - 76.7) * 260))); assert.equal(g.status, 200, JSON.stringify(g.body)); await w.decide(g.body.id, 'accept')
  const p = await until(async () => { const p = readPackage((await w.square(X, Y)).body); return p.version > before.version && p }); assert(!p.sections.NOTE, p.sections.NOTE?.toString()); const up = p.height(150, 90) - before.height(150, 90); assert(up > 1, `${up}`); assert.equal(p.height(3, 3), before.height(3, 3)); assert(p.sources.some(s => s.name === `gift-${g.body.id}`))
})
