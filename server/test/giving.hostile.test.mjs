// Somebody tries to break in, to break the server, or to spoil the world.
import test from 'node:test'
import assert from 'node:assert/strict'
import { request } from 'node:http'
import { connect } from 'node:net'
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { B, TOKEN, X, Y, asc, drone, edges, file, gpx, house, inSquare, land, spot, thing, walk, world } from './makers.mjs'

const b = inSquare(0.3, 0.3, 0.6, 0.6), CELL = 5e-5, good = asc(b, CELL), files = w => readdirSync(join(w.root, 'gifts', 'files'))
/// A request with exactly these headers, which fetch would not send.
const raw = (w, path, { method = 'GET', headers = {}, body } = {}) => new Promise((ok, bad) => { const r = request(`${w.at}${path}`, { method, headers }, a => { let s = ''; a.on('data', d => { s += d }); a.on('end', () => ok({ status: a.statusCode, body: s })) }); r.on('error', bad); r.end(body) })

test('nothing is taken without a kind, a word about the rights, or when it comes from another page', async t => {
  const w = await world(t); assert.equal((await w.give('virus', good)).status, 400); assert.match((await w.give('height', good, { rights: '' })).body.error, /confirm/); assert.equal((await w.give('height', good, {}, { Origin: 'https://evil.example' })).status, 403); assert.equal((await raw(w, '/api/contributions?kind=height&rights=yes', { method: 'POST', body: good, headers: { 'Sec-Fetch-Site': 'cross-site' } })).status, 403)
  assert.equal((await w.give('height', good, { made: '2026-02-31' })).status, 400); assert.equal((await w.give('height', good, { made: '2999-01-01' })).status, 400); assert.equal((await w.give('picture', drone(b, 64), { ...edges(b), west: 'x' })).status, 400); assert.equal((await w.give('height', '')).status, 400); assert.deepEqual(files(w), [])
})
test('files that are too large are refused before they are read, and packed ones too', async t => {
  const w = await world(t); assert.equal((await raw(w, '/api/contributions?kind=weather&rights=yes', { method: 'POST', headers: { 'Content-Length': 5e9 } }).catch(() => ({ status: 413 }))).status, 413)
  // Without a length: the server stops listening after its limit.
  const s = connect(w.s.port, '127.0.0.1'); let said = '', sent = 0; s.on('data', d => { said += d }); s.on('error', () => {}); s.write('POST /api/contributions?kind=weather&rights=yes HTTP/1.1\r\nHost: x\r\nTransfer-Encoding: chunked\r\n\r\n'); const part = Buffer.concat([Buffer.from('10000\r\n'), Buffer.alloc(65536, 49), Buffer.from('\r\n')]), end = new Promise(f => s.on('close', f)); for (; sent < 40 << 20 && !s.destroyed; sent += 65536) if (!s.write(part)) await Promise.race([new Promise(f => s.once('drain', f)), end]); await end; assert.match(said, /413/); assert(sent < 30 << 20)
  assert.equal((await w.give('height', gzipSync(good), {}, { 'Content-Encoding': 'gzip' })).status, 415); assert.match((await w.give('height', gzipSync(good))).body.error, /Unpack/); assert.match((await w.give('map', Buffer.from('PK\x03\x04aaaaaaaaaa'))).body.error, /zip/); assert.equal((await w.call('/api/world')).status, 200)
})
test('names with paths and scripts lead nowhere', async t => {
  const w = await world(t), names = ['../../../server/main.mjs', '/etc/passwd', '..%2f..%2fx.hgt', 'a\0b.hgt', '<img src=x onerror=alert(1)>', 'C:\\x']; for (const [i, name] of names.entries()) { const g = await w.give('height', asc(b, CELL * (1 + i / 50)), { name, credit: `<script>alert(1)</script>${name}` }); assert.equal(g.status, 200, JSON.stringify(g.body)); assert(!/[<>"&`]/.test(g.body.credit)) }
  assert.equal(files(w).length, names.length); assert(files(w).every(f => /^[0-9a-f]{24}\.f32$/.test(f))); assert(!existsSync(join(w.root, '..', 'server')))
  const g = await w.give('height', gpx(walk(b, 300), '<wpt lat="10.7" lon="76.7"><name>]]><script>alert(1)</script></name></wpt>'), { credit: 'സീത\u200d ക\u202e\u0000' }); assert.equal(g.body.credit, 'സീത\u200d ക'); assert(!JSON.stringify(g.body).includes('script') && !JSON.stringify(g.body).includes('Nobody Invented'))
  for (const p of ['/give/../../server/main.mjs', '/give.mjs', '/public/give.html', '/%2e%2e/give.html', '/give%00.html', '/giving.mjs', '/.env', '/constructor', '/__proto__']) assert.equal((await raw(w, p)).status, 404, p)
})
test('only the owner reviews, and only with the whole token', async t => {
  const w = await world(t), g = (await w.give('height', good)).body, tries = [{}, { Authorization: 'Bearer ' }, { Authorization: `Bearer ${TOKEN.slice(0, -1)}` }, { Authorization: `Bearer ${TOKEN}x` }, { Authorization: TOKEN }, { Authorization: `Basic ${TOKEN}` }]
  for (const h of tries) { assert.equal((await w.decide(g.id, 'accept', h)).status, 401); assert.equal((await w.call('/api/contributions', { headers: h })).status, 401) } assert.equal((await w.call(`/api/contributions?gift=${g.secret}`)).body.state, 'waiting')
  assert.equal((await w.decide(g.id, 'accept', { ...w.owner, Origin: 'https://evil.example' })).status, 403); assert.equal((await w.decide(g.id, 'delete')).status, 400); assert.equal((await w.decide(999, 'accept')).status, 404); assert.equal((await w.call(`/api/contributions/${g.id}`, { method: 'POST', headers: w.owner, body: '[]' })).status, 400); assert.equal((await w.call(`/api/contributions/${g.id}`, { method: 'POST', headers: w.owner, body: `{"do":"accept","why":"${'x'.repeat(9000)}"}` })).status, 413)
  for (const gift of ["' or 1=1 --", '%', '', '1', 'x'.repeat(32)]) assert.equal((await w.call(`/api/contributions?gift=${encodeURIComponent(gift)}`)).status, 404); assert.equal((await w.call('/api/contributions/take-back', { method: 'POST', body: JSON.stringify({ gift: { $ne: 1 } }) })).status, 404); assert.equal((await w.call("/api/contributions?state=' or 1=1", { headers: w.owner })).status, 400)
})
test('without a token only this machine itself reviews: no proxy, no foreign name, no foreign page', async t => {
  const w = await world(t, { token: '' }), g = (await w.give('height', good)).body, host = `127.0.0.1:${w.s.port}`, body = '{"do":"accept"}', to = `/api/contributions/${g.id}`
  for (const headers of [{ 'X-Forwarded-For': '203.0.113.5' }, { 'X-Real-IP': '127.0.0.1' }, { Forwarded: 'for=127.0.0.1' }, { Host: 'evil.example' }, { Host: `earth.example:${w.s.port}` }, { Host: '127.0.0.1.evil.example' }]) { assert.equal((await raw(w, '/api/contributions', { headers })).status, 401, JSON.stringify(headers)); assert.equal((await raw(w, to, { method: 'POST', headers, body })).status, 401, JSON.stringify(headers)) }
  assert.equal((await raw(w, to, { method: 'POST', body, headers: { Origin: 'https://evil.example' } })).status, 403); assert.equal((await raw(w, to, { method: 'POST', body, headers: { Origin: 'null' } })).status, 403)
  // A proxy such as nginx speaks HTTP/1.0 to us when nobody told it otherwise, and says nothing about the visitor.
  const old = await new Promise(f => { const s = connect(w.s.port, '127.0.0.1'); let d = ''; s.on('data', v => { d += v }); s.on('close', () => f(d)); s.write(`GET /api/contributions HTTP/1.0\r\nHost: ${host}\r\n\r\n`) }); assert.match(old, / 401 /); assert.equal((await raw(w, to, { method: 'POST', body })).status, 200)
})
test('one visitor cannot fill the store', async t => {
  const w = await world(t, { gifts: { rate: { gifts: [3, 3600e3], looks: [5, 60e3] } } }), all = []; for (let i = 0; i < 5; i++) all.push((await w.give('height', asc(b, CELL * (1 + i / 40)))).status); assert.deepEqual(all, [200, 200, 200, 429, 429]); const looks = []; for (let i = 0; i < 7; i++) looks.push((await w.call(`/api/quality/15/${X}/${Y}`)).status); assert.deepEqual(looks.slice(-2), [429, 429])
})
test('a file that would take for ever, or all the memory, breaks only its own thread', async t => {
  const w = await world(t, { gifts: { time: 1500 } }), begin = Date.now(), slow = [w.give('map', '{"type":"FeatureCollection","features":[' + Array(20000).fill(JSON.stringify(thing({ crop: 'tea' }, 'Polygon', [[[B.west, B.south], [B.west + 0.04, B.south], [B.west + 0.04, B.south + 0.04], [B.west, B.south + 0.04]]]))).map((s, i) => s.replace(String(B.west), String(B.west + i * 1e-6))).join() + ']}'), w.give('weather', '{"readings":' + '['.repeat(1e6) + ']'.repeat(1e6) + '}')]
  while (true) { const s = performance.now(); assert.equal((await w.call('/api/world')).status, 200); assert(performance.now() - s < 400, 'the server stopped answering'); if (await Promise.race([Promise.all(slow).then(() => true), new Promise(f => setTimeout(f, 60))])) break }
  for (const r of await Promise.all(slow)) { assert.equal(r.status, 400, JSON.stringify(r.body).slice(0, 300)); assert(r.body.error.length > 20) } assert(Date.now() - begin < 15000); assert.deepEqual(files(w), [])
})
test('data that come from Google are refused', async t => { const w = await world(t); assert.match((await w.give('height', gpx(walk(b, 200)).replace('creator="Test"', 'creator="Google Earth Pro"'))).body.error, /Google/); const m = await w.give('map', file(house(spot([2600, 3000]), { building: 'yes', source: 'Bing Maps' }))); assert(m.body.trust < 0.1); assert.match(m.body.findings[0].say, /keep their rights/) })
test('a gift whose file is lost does not take the land away', async t => {
  const w = await world(t), g = (await w.give('height', asc(b, CELL, (x, y) => land(x, y) + 1))).body; assert.equal((await w.square(X, Y)).status, 200); await w.decide(g.id, 'accept'); for (const f of files(w)) (await import('node:fs')).rmSync(join(w.root, 'gifts', 'files', f)); w.s.squares.touch(X, Y); assert.equal((await w.square(X, Y)).status, 200)
})
