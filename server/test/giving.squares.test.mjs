// What gifts ask of the stored squares: taking out, coming in the middle of baking, and gifts that the baker cannot read.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openSquares } from '../squares.mjs'
import { block } from '../baker.mjs'
import { readPackage } from './reading.mjs'
import { X, Y, heightTile, pictureTile } from './makers.mjs'

const world = (t, given) => { const root = mkdtempSync(join(tmpdir(), 'gifts-')), state = { picture: true }, sources = { heights: { read: async (r, z, x, y) => heightTile(z, x, y) }, picture: { read: async (r, z, x, y) => state.picture ? pictureTile(z, x, y) : null }, map: { read: async () => null } }, s = openSquares(root, { sources, given }); t.after(() => { s.close(); rmSync(root, { recursive: true }) }); return { s, state, root } }
const quiet = async f => { const old = console.error, said = []; console.error = (...a) => said.push(a.join(' ')); try { await f() } finally { console.error = old } return said }

test('land without a gift comes back even though it is worse, but only when something was taken out', async t => {
  const { s, state, root } = world(t); await s.get(X, Y); state.picture = false; s.touch(X, Y); assert.equal((await s.get(X, Y)).version, 1); s.touch(X, Y, true); s.touch(X, Y); const b = await s.get(X, Y); assert.equal(b.version, 2); assert.equal(b.stale, 0); assert.deepEqual(readdirSync(join(root, 'squares', '15', String(X))), [`${Y}.2.rew`]); assert((await s.bytes({ ...b, version: 1 })).equals(await s.bytes(b))); assert(!readPackage(await s.bytes(b)).sections['PIC '])
})
test('a gift that comes in the middle of baking is not lost', async t => {
  let list = [], go; const wait = new Promise(f => { go = f }); let first = true; const { s } = world(t, async () => { const now = list; if (first) { first = false; await wait } return now }), one = s.get(X, Y); await new Promise(f => setTimeout(f, 80)); list = [block('META', Buffer.from('{}'))]; s.touch(X, Y); const two = s.get(X, Y); go(); assert.equal((await one).version, 1); assert.equal((await two).version, 2); assert.equal((await s.get(X, Y)).version, 2)
})
test('blocks that the baker cannot read are left out, and the land stays', async t => {
  // The baker looks for the picture up to the end of its input, and so finds a block that is longer than what is there.
  const { s, state } = world(t, async () => [Buffer.from('CHGT\xff\xff\xff\x7f', 'latin1')]); state.picture = false; const said = await quiet(async () => { assert.equal((await s.get(X, Y)).version, 1) }); assert.match(said.join(), /without its gifts/)
})
test('a preview is made new and leaves nothing behind', async t => {
  const { s, root } = world(t); let asked = 0; const p = await s.preview(X, Y, async () => { asked++; return [] }); assert.equal(readPackage(p).x, X); assert.equal(asked, 1); assert.deepEqual(readdirSync(root).filter(f => f === 'squares'), []); assert.equal(s.since(0).squares.length, 0)
})
test('whoever asks after a change always gets land with that change, however close the changes come', async t => {
  let n = 0, last = -1; const { s } = world(t, async () => { last = n; return [block('META', Buffer.from(String(n)))] }); await s.get(X, Y)
  const stale = () => s.db.prepare('select stale from squares').get().stale, tick = () => new Promise(f => setImmediate(f)); let hit = 0
  for (let i = 0; i < 12; i++) {
    const before = ++n; s.touch(X, Y, true); let done = false; const first = s.get(X, Y).then(() => { done = true }); while (last !== before) await tick()
    // The second change comes after the baker read the first one. Then we wait for the moment in which the store says that all is well, although the bake is not over.
    n++; s.touch(X, Y, true); while (stale() && !done) await tick(); if (!done) hit++; await s.get(X, Y); assert.equal(last, n, `round ${i}`); await first
  }
  assert(hit > 0, 'the moment was never met')
})
