// The Google look against a small made-up Google on this computer. Nobody has a real key yet, so the true service was never asked.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { serve } from '../main.mjs'

const KEY = 'SECRET-KEY', PICTURE = Buffer.from('GOOGLE-CONTENT-picture'), MODEL = Buffer.concat([Buffer.from('glTF GOOGLE-CONTENT'), Buffer.alloc(2000)])
async function world(t, over = {}) {
  const state = { asked: [], sessions: 0, valid: null, broken: 0, time: Date.now() }, said = [], root = mkdtempSync(join(tmpdir(), 'google-'))
  for (const k of ['error', 'warn']) t.mock.method(console, k, (...a) => said.push(a.join(' ')))
  const fake = createServer((req, res) => {
    const u = new URL(req.url, 'http://x'), q = u.searchParams, json = (v, s = 200) => res.writeHead(s, { 'Content-Type': 'application/json; charset=UTF-8' }).end(JSON.stringify(v)); state.asked.push(`${req.method} ${u.pathname}`)
    let body = ''; req.on('data', d => body += d).on('end', () => {
      if (state.broken) return json({ error: { message: `bad key ${KEY}` } }, state.broken); if (q.get('key') !== KEY) return json({ error: {} }, 403)
      if (u.pathname === '/v1/createSession' && req.method === 'POST') { assert.deepEqual(JSON.parse(body), { mapType: 'satellite', language: 'en-US', region: 'IN' }); state.valid = `s${++state.sessions}`; return json({ session: state.valid, expiry: String(Math.floor(state.time / 1000) + 14 * 86400), tileWidth: 256, tileHeight: 256, imageFormat: 'jpeg' }) }
      if (u.pathname === '/v1/3dtiles/root.json') return json({ asset: { version: '1.0' }, root: { children: [{ content: { uri: '/v1/3dtiles/datasets/CgA/files/UlRP_-V.json?session=3dses' } }, { content: { uri: `/v1/3dtiles/datasets/CgA/files/x.glb?session=3dses&key=${KEY}` } }] } })
      if (u.pathname.startsWith('/v1/3dtiles/datasets/')) return q.get('session') !== '3dses' ? json({}, 403) : u.pathname.endsWith('.glb') ? void res.writeHead(200, { 'Content-Type': 'model/gltf-binary' }).end(MODEL) : json({ root: { content: { uri: '/v1/3dtiles/datasets/CgA/files/y.glb?session=3dses' } } })
      if (q.get('session') !== state.valid) return json({ error: {} }, 400); if (u.pathname === '/tile/v1/viewport') return json({ copyright: `Imagery ©2026 Airbus z${q.get('zoom')}`, maxZoomRects: [] })
      if (/^\/v1\/2dtiles\//.test(u.pathname)) return u.pathname.endsWith('/9/9') ? json({}, 404) : void res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=3600' }).end(PICTURE); json({}, 404)
    })
  }); await new Promise(f => fake.listen(0, '127.0.0.1', f))
  const s = await serve({ port: 0, root, google: { on: true, key: KEY, base: `http://127.0.0.1:${fake.address().port}`, now: () => state.time, ...over } })
  t.after(async () => { await s.close(); fake.closeAllConnections(); fake.close(); rmSync(root, { recursive: true }) })
  const seen = [], go = async path => { const r = await fetch(`http://127.0.0.1:${s.port}${path}`), b = Buffer.from(await r.arrayBuffer()); seen.push(String(b), JSON.stringify([...r.headers])); if (path.startsWith('/api/')) assert.equal(r.headers.get('cache-control'), 'no-store', path); return { status: r.status, type: r.headers.get('content-type'), b, json: () => JSON.parse(b) } }
  return { state, said, seen, root, go }
}
const files = d => readdirSync(d, { recursive: true }).map(f => join(d, f)).filter(f => statSync(f).isFile())

test('switched off, or without a key, there is no Google', async t => {
  for (const over of [{ on: false }, { key: '' }]) { const { go, state } = await world(t, over), w = (await go('/api/world')).json(); assert.equal(w.mode, 'public'); assert(!w.credits.some(c => c.layer === 'google')); for (const p of ['2d/1/0/0', '3d/root.json', 'credit?zoom=1&north=1&south=0&east=1&west=0']) assert.equal((await go(`/api/google/${p}`)).status, 404); assert.equal(state.asked.length, 0) }
})
test('pictures pass through with one session, the credit too, nothing is written and the key stays here', async t => {
  const { go, state, seen, said, root } = await world(t), before = files(root).map(f => f.replace(/-(wal|shm)$/, '')); assert.equal((await go('/api/world')).json().mode, 'google')
  const all = await Promise.all([0, 1, 0].map(x => go(`/api/google/2d/1/${x}/0`))); assert(all.every(a => a.status === 200 && a.type === 'image/jpeg' && a.b.equals(PICTURE))); assert.equal(state.sessions, 1); assert.equal(state.asked.filter(a => a.includes('2dtiles')).length, 3, 'nothing is kept, not even in memory')
  assert.deepEqual((await go('/api/google/credit?zoom=15&north=10.8&south=10.7&east=76.8&west=76.7')).json(), { text: 'Google Maps, Imagery ©2026 Airbus z15' })
  const start = (await go('/api/google/3d/root.json')).json(), uris = start.root.children.map(c => c.content.uri); assert.equal(uris[0], '/api/google/3d/datasets/CgA/files/UlRP_-V.json?session=3dses')
  const next = (await go(uris[0])).json().root.content.uri; assert.equal(next, '/api/google/3d/datasets/CgA/files/y.glb?session=3dses'); const m = await go(next); assert.equal(m.type, 'model/gltf-binary'); assert(m.b.equals(MODEL)); assert.equal((await go(`${uris[1]}&key=evil`)).status, 200)
  assert(!/SECRET/.test(JSON.stringify([seen, said]))); const after = files(root); assert.deepEqual([...new Set(after.map(f => f.replace(/-(wal|shm)$/, '')))], [...new Set(before)]); for (const f of after) assert(!readFileSync(f).includes('GOOGLE-CONTENT'))
})
test('the session is renewed before its end, and when Google does not take it any longer', async t => {
  const { go, state } = await world(t), p = '/api/google/2d/1/0/0'; await go(p); state.time += 13 * 864e5; await go(p); assert.equal(state.sessions, 1); state.time += 864e5 - 30 * 60e3; assert.equal((await go(p)).status, 200); assert.equal(state.sessions, 2)
  state.valid = 'other'; state.time += 5 * 60e3; assert.equal((await go(p)).status, 200); assert.equal(state.sessions, 3)
})
test('a refusal of Google gives a sentence without its words', async t => {
  const { go, state, seen, said } = await world(t); for (const [n, out] of [[403, 502], [429, 503], [500, 502]]) { state.broken = n; const a = await go('/api/google/3d/root.json'); assert.equal(a.status, out); assert.match(a.json().error, /^Google .*\.$/) }
  state.broken = 403; assert.equal((await go('/api/google/2d/1/0/0')).status, 502); const n = state.asked.length; assert.equal((await go('/api/google/2d/1/0/0')).status, 502); assert.equal(state.asked.length, n, 'a refused key is not tried again at once'); assert(!/SECRET/.test(JSON.stringify([seen, said])))
})
test('wrong addresses do not reach Google', async t => {
  const { go, state } = await world(t); for (const [p, n] of [['2d/1/2/0', 400], ['2d/23/0/0', 400], ['credit?zoom=1', 400], ['credit?zoom=1&north=0&south=5&east=1&west=0', 400], ['3d/datasets/a/files/b.glb', 400], ['3d/datasets/a/files/..%2f..%2fcreateSession', 404], ['3d/datasets/../../x.json?session=1', 404], ['session', 404]]) assert.equal((await go(`/api/google/${p}`)).status, n, p); assert.equal(state.asked.length, 0)
  assert.equal((await go('/api/google/2d/9/9/9')).status, 404)
})
test('the day has a limit for what costs money, and each player starts his own 3D visit', async t => {
  const { go, state } = await world(t, { looks: 2, pictures: 1 }), root = '/api/google/3d/root.json'; await go(root); await go(root); assert.equal(state.asked.length, 2); assert.equal((await go(root)).status, 503); await go('/api/google/2d/1/0/0'); assert.equal((await go('/api/google/2d/1/0/0')).status, 503)
  state.time += 864e5; assert.equal((await go(root)).status, 200)
})
