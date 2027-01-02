// What players made goes out as files and comes back whole, and nothing goes out that is not for everybody.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { TABLES } from '../commons/index.mjs'
import { openStore } from '../shared/store.mjs'
import { back, save } from '../../tools/players.mjs'

test('what stands for everybody goes out without its place, and comes back', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'players-')); t.after(() => rmSync(dir, { recursive: true, force: true })); const from = join(dir, 'a'), to = join(dir, 'b'), folder = join(dir, 'out'), owner = createHash('sha256').update('somebody').digest('hex')
  const s = openStore(from), make = (name, glb) => s.save(owner, { raw: { name }, name, what: 'tree', facts: { size: [1, 2, 1] }, glb: Buffer.from(glb), small: Buffer.from('picture') }), open = await make('Open', 'glb one'), hidden = await make('Hidden', 'glb two'), nowhere = await make('Nowhere', 'glb three')
  s.card(open.id, { phone: '0123456789' }); const spot = s.db.prepare('insert into spots values (?, ?, ?, 1, 1, 12.34567, 76.54321, 0, 0, 0, 0, 0, ?)'); spot.run('spot-of-the-open', open.id, owner, 0); spot.run('spot-of-the-hidd', hidden.id, owner, 1); s.bind('the secret link', owner)
  const c = new DatabaseSync(join(from, 'things', 'commons.db')); c.exec(TABLES); c.prepare('insert into assets values (?, ?, ?, ?, ?, ?, 5, 2)').run('papaya', 'plant', 'Papaya', 'Kerala', '{"places":[]}', owner); for (const [rev, state] of [[1, 'live'], [2, 'live'], [3, 'taken out']]) c.prepare('insert into versions values (?, ?, ?, null, ?, ?, ?, ?, 7, ?)').run('papaya', rev, `{"height":${rev}}`, '{}', 'a note', owner, 'an AI', state); c.close()
  assert.equal(save(from, folder).length, 2); const all = readdirSync(folder, { recursive: true, withFileTypes: true }).filter(f => f.isFile()), text = all.map(f => readFileSync(join(f.parentPath, f.name), 'latin1')).join('\n'); assert.equal(all.length, 3)
  for (const no of ['12.34567', '76.54321', '0123456789', 'the secret link', 'Hidden', 'Nowhere', 'spot-of']) assert.ok(!text.includes(no), no); assert.ok(hidden && nowhere)
  assert.deepEqual(back(to, folder).sort(), ['Open', 'Papaya']); assert.deepEqual(back(to, folder), [], 'twice changes nothing')
  const b = openStore(to), same = b.get(open.id); assert.deepEqual({ ...same, card: null }, { ...s.get(open.id), card: null }); assert.equal(String(await b.bytes(same)), 'glb one'); assert.equal(b.list(owner).length, 1)
  const d = new DatabaseSync(join(to, 'things', 'commons.db')); assert.deepEqual(d.prepare('select rev, recipe, who from versions order by rev').all().map(v => [v.rev, v.recipe, v.who]), [[1, '{"height":1}', 'an AI'], [2, '{"height":2}', 'an AI']]); d.close()
  // What is gone from the game is gone from the folder too.
  s.db.exec('delete from spots'); assert.equal(save(from, folder).length, 1); assert.equal(readdirSync(join(folder, 'things')).length, 0)
})
