// How the files of the finished page go out: how long a browser may keep them, how they are packed, and that nothing outside of the page is given away.
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { brotliDecompressSync, gunzipSync } from 'node:zlib'
import { request } from 'node:http'
import { serve } from '../main.mjs'
import { forever, keeps, openSending } from '../sending.mjs'

const CODE = `export const a = ${JSON.stringify('palm tree '.repeat(4000))}`, PAGE = `<!doctype html><title>Earth</title>${'<p>land</p>'.repeat(200)}`, WASM = Buffer.from([0, 97, 115, 109, 1, 0, 0, 0, ...new Uint8Array(5000)]), PICTURE = Buffer.alloc(4000, 7)
function page(t) {
  const game = mkdtempSync(join(tmpdir(), 'page-')); mkdirSync(join(game, 'assets')); mkdirSync(join(game, 'earth')); t.after(() => rmSync(game, { recursive: true, force: true }))
  for (const [name, b] of [['index.html', PAGE], ['manifest.json', JSON.stringify({ name: 'x'.repeat(2000) })], ['assets/index-Ab12_-9z.js', CODE], ['assets/rapier-C6GCbKVJ.wasm', WASM], ['earth/clouds.webp', PICTURE]]) writeFileSync(join(game, name), b); return game
}
/// fetch unpacks by itself, so here the bytes are taken as they come.
const raw = (at, path, heads = {}) => new Promise((ok, no) => request(at + path, { headers: heads }, r => { const all = []; r.on('data', c => all.push(c)); r.on('end', () => ok({ status: r.statusCode, heads: r.headers, body: Buffer.concat(all) })) }).on('error', no).end())
/// No land is asked for here, so no source gives any.
const none = { quality: 1, read: async () => null }
async function open(t) { const game = page(t), s = await serve({ port: 0, root: game, game, sources: { heights: none, picture: none, map: none } }); t.after(() => s.close()); return (path, heads) => raw(`http://127.0.0.1:${s.port}`, path, heads) }

test('only a name with a sum of its content is kept for a year', () => {
  for (const p of ['/assets/index-Ab12_-9z.js', '/assets/rapier-C6GCbKVJ.wasm', '/assets/index-CxIfHhTm.css']) assert.ok(forever(p), p)
  for (const p of ['/index.html', '/', '/manifest.json', '/earth/clouds.webp', '/assets/index.js', '/assets/a/b-Ab12_-9z.js', '/earth/index-Ab12_-9z.js', '/api/assets/x-Ab12_-9z.js']) assert.ok(!forever(p), p)
  assert.equal(keeps('/index.html', 'text/html'), 'no-cache'); assert.match(keeps('/earth/clouds.webp', 'image/webp'), /max-age=604800/)
})
test('the page itself is asked for every time, its parts never again', async t => {
  const get = await open(t)
  for (const p of ['/', '/index.html']) { const r = await get(p); assert.equal(r.status, 200); assert.equal(r.heads['cache-control'], 'no-cache'); assert.equal(r.body.toString(), PAGE) }
  const js = await get('/assets/index-Ab12_-9z.js'); assert.match(js.heads['cache-control'], /max-age=31536000.*immutable/)
  assert.match((await get('/earth/clouds.webp')).heads['cache-control'], /max-age=604800/); assert.equal((await get('/manifest.json')).heads['cache-control'], 'no-cache')
})
test('each browser gets the packing that it understands, and the same bytes come out', async t => {
  const get = await open(t), path = '/assets/index-Ab12_-9z.js'
  const [b, g, n] = [await get(path, { 'accept-encoding': 'gzip, deflate, br, zstd' }), await get(path, { 'accept-encoding': 'gzip' }), await get(path)]
  assert.equal(b.heads['content-encoding'], 'br'); assert.equal(brotliDecompressSync(b.body).toString(), CODE)
  assert.equal(g.heads['content-encoding'], 'gzip'); assert.equal(gunzipSync(g.body).toString(), CODE)
  assert.equal(n.heads['content-encoding'], undefined); assert.equal(n.body.toString(), CODE)
  // What keeps answers on the way has to know that they differ.
  for (const r of [b, g]) assert.match(r.heads.vary, /accept-encoding/i); assert.ok(b.body.length < n.body.length / 10)
  const w = await get('/assets/rapier-C6GCbKVJ.wasm', { 'accept-encoding': 'br' }); assert.equal(w.heads['content-type'], 'application/wasm'); assert.deepEqual(brotliDecompressSync(w.body), WASM)
  const p = await get('/earth/clouds.webp', { 'accept-encoding': 'br' }); assert.equal(p.heads['content-encoding'], undefined, 'a picture is packed already'); assert.deepEqual(p.body, PICTURE)
})
test('who has the same page already gets no bytes', async t => {
  const get = await open(t), first = await get('/index.html'); assert.ok(first.heads.etag)
  const again = await get('/index.html', { 'if-none-match': first.heads.etag }); assert.equal(again.status, 304); assert.equal(again.body.length, 0); assert.equal(again.heads['cache-control'], 'no-cache')
})
test('a changed file goes out new, and no file outside of the page', async t => {
  const game = page(t), s = openSending(game), before = await s.file('index.html', 'text/html', ''); writeFileSync(join(game, 'index.html'), `${PAGE}!!`); const after = await s.file('index.html', 'text/html', '')
  assert.notEqual(before.tag, after.tag); assert.equal(after.body.toString(), `${PAGE}!!`); assert.equal(await s.file('not-there.js', 'text/javascript', 'br'), null)
  const get = await open(t); for (const p of ['/../server/main.mjs', '/..%2f..%2fetc%2fpasswd', '/assets/%2e%2e/%2e%2e/package.json']) { const r = await get(p); assert.ok(!/serve|root:|dependencies/.test(r.body.toString()), p) }
})
test('packed answers do not fill the memory, and the same answer is packed once', async () => {
  const s = openSending('/nowhere', { most: 2000 }), body = Buffer.from('x'.repeat(5000)), a = await s.pack(body, 'application/json', 'br', 'a'), again = await s.pack(body, 'application/json', 'br', 'a'); assert.equal(a.body, again.body)
  const noise = k => Buffer.from(Array.from({ length: 3000 }, (_, i) => (i * 7919 * k) % 251)); for (let k = 1; k < 9; k++) await s.pack(noise(k), 'application/json', 'br', `n${k}`)
  assert.notEqual((await s.pack(body, 'application/json', 'br', 'a')).body, a.body, 'the oldest was let go'); assert.equal((await s.pack(Buffer.from('small'), 'text/plain', 'br', 'b')).how, undefined)
})
