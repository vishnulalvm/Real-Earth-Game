// The whole way with real data from the internet. The raw files are kept in store/, so it asks each address once.
import test from 'node:test'
import assert from 'node:assert/strict'
import { serve } from '../main.mjs'
import { tileOf } from '../places.mjs'
import { readPackage } from './reading.mjs'
const s = await serve({ port: 0 }), at = `http://127.0.0.1:${s.port}`
const square = async (x, y) => { const r = await fetch(`${at}/api/square/15/${x}/${y}`); assert.equal(r.status, 200, await r.clone().text().catch(() => '')); return readPackage(Buffer.from(await r.arrayBuffer())) }
test.after(() => s.close())
test('Palakkad: neighbours have exactly the same heights on their edges', async () => {
  const { x, y } = tileOf(10.77, 76.74), [a, e, d] = await Promise.all([square(x, y), square(x + 1, y), square(x, y + 1)])
  for (let i = 0; i < a.n; i++) { assert.equal(a.height(a.n - 1, i), e.height(0, i)); assert.equal(a.height(i, a.n - 1), d.height(i, 0)); assert.equal(a.height(a.n, i), e.height(1, i)) }
  const all = Array.from({ length: a.n }, (_, i) => a.height(i, 128)); console.log('Palakkad', a.side.toFixed(1), 'm wide, heights', Math.min(...all).toFixed(1), 'to', Math.max(...all).toFixed(1), Object.fromEntries(Object.entries(a.sections).map(([k, v]) => [k, v.length])))
  assert(Math.min(...all) > 20 && Math.max(...all) < 300); assert(a.sections['PIC '])
})
test('Munnar has mountains', async () => { const { x, y } = tileOf(10.089, 77.06), a = await square(x, y); let lo = 1e9, hi = -1e9; for (let j = 0; j < a.n; j++) for (let i = 0; i < a.n; i++) { lo = Math.min(lo, a.height(i, j)); hi = Math.max(hi, a.height(i, j)) } console.log('Munnar', lo.toFixed(0), 'to', hi.toFixed(0)); assert(lo > 1000 && hi - lo > 100) })
test('a stored square is served again without being made again, and 204 when the game has it', async () => {
  const { x, y } = tileOf(10.77, 76.74), a = await square(x, y), t = performance.now(), r = await fetch(`${at}/api/square/15/${x}/${y}?have=${a.version}`); assert.equal(r.status, 204); assert(performance.now() - t < 100)
})
test('wrong addresses get a sentence', async () => { for (const [p, n] of [['/api/square/15/40000/1', 400], ['/api/nothing', 404], ['/../env.sh', 404]]) { const r = await fetch(at + p); assert.equal(r.status, n, p); assert((await r.json()).error) } })
