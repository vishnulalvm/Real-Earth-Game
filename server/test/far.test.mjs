import test from 'node:test'
import assert from 'node:assert/strict'
import { farWays } from '../far.mjs'

const asked = [], read = async (root, z, x, y) => { asked.push([z, x, y]); if (x === 9) return null; if (x === 8) throw Error('refused'); return Buffer.from([1, 2, 3]) }
const [[, form, go]] = farWays('nowhere', { heights: { read }, picture: { read } }), ask = async path => { const m = form.exec(path); return m ? go(m) : 'no way' }

test('passes a tile on, with its kind and how long it may be kept', async () => {
  const h = await ask('/api/far/heights/11/1460/964'), p = await ask('/api/far/picture/12/2920/1928')
  assert.deepEqual([...h], [1, 2, 3]); assert.equal(h.type, 'image/png'); assert.equal(p.type, 'image/jpeg'); assert.equal(h.keep, 2592000)
})
test('refuses wrong numbers and asks nobody for them', async () => {
  const before = asked.length
  for (const path of ['/api/far/heights/1/0/0', '/api/far/heights/13/1/1', '/api/far/picture/2/4/0', '/api/far/picture/2/0/4']) await assert.rejects(ask(path), { status: 400 })
  assert.equal(await ask('/api/far/map/3/1/1'), 'no way'); assert.equal(await ask('/api/far/heights/3/-1/1'), 'no way'); assert.equal(asked.length, before)
})
test('says when there is nothing, and lets a failure through', async () => {
  await assert.rejects(ask('/api/far/heights/5/9/9'), { status: 404 }); await assert.rejects(ask('/api/far/heights/5/8/8'), /refused/)
})
