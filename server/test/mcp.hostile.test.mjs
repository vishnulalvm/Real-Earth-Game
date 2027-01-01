// What somebody could try with a link to an AI: too much, too large, broken, false files, other pages, other people's links.
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { NEWEST, box, file, newKey, opened } from './asking.mjs'
import { readGlb } from '../mcp/glb.mjs'

let s; before(async () => { s = await opened({ time: 60e3, rate: { makes: [500, 60e3], calls: [5000, 60e3], link: [5000, 60e3], page: [5000, 60e3] } }) }); after(() => s.close())
/// Asks for an address and sends a file there: what the AI reads.
async function upload(key, bytes, args = {}, method = 'PUT') { const { said, bad } = await s.tool(key, 'upload_asset', { name: 'Boat', length: 4, ...args }); assert(!bad, said); const to = /"(http[^"]+)"/.exec(said)[1]; const r = await fetch(to, { method, body: bytes }); return { status: r.status, said: await r.text(), to } }

test('the address: a wrong one, another page, another kind of data, far too much', async () => {
  const key = newKey(); for (const bad of ['x', `${key}x`, `${key}/more`, 'a'.repeat(5000)]) { const r = await fetch(`${s.base}/mcp/${bad}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }); assert.equal(r.status, 404, bad.slice(0, 30)); assert(!(await r.text()).includes(key)) }
  const list = { jsonrpc: '2.0', id: 1, method: 'tools/list' }; for (const Origin of ['https://evil.example', 'null', 'nonsense']) assert.equal((await s.post(key, list, { Origin })).status, 403); assert.equal((await s.post(key, list, { Origin: s.base })).status, 200)
  assert.equal((await s.post(key, '{"jsonrpc"')).body.error.code, -32700); for (const v of ['[]', '5', 'null', '"x"', '{}', '{"jsonrpc":"1.0","id":1,"method":"ping"}', '{"jsonrpc":"2.0","id":{},"method":"ping"}', '{"jsonrpc":"2.0","id":1,"method":5}', '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":[]}']) { const r = await s.post(key, v); assert.equal(r.status, 400, v); assert(r.body.error.message) }
  assert.equal((await s.post(key, list, { 'Content-Type': 'text/plain' })).status, 415); assert.equal((await s.post(key, list, { Accept: 'text/html' })).status, 406); assert.equal((await s.post(key, { ...list, params: { x: 'x'.repeat(600 << 10) } })).status, 413)
})
test('the page: only with a whole link, and not from another page', async () => {
  const key = newKey(); assert.equal((await s.page(null)).status, 401); assert.equal((await s.page('short')).status, 401); assert.equal((await s.page(key, '', undefined, { Origin: 'https://evil.example' })).status, 403); assert.equal((await s.page(key, '', undefined, { 'Sec-Fetch-Site': 'cross-site' })).status, 403); assert.equal((await s.page(key, '/end', {}, { Origin: 'https://evil.example' })).status, 403)
  await s.tool(key, 'make_asset', { name: 'x', parts: [box()] }); for (const body of [{ things: 5, gone: 'x' }, { things: { '../../x': 1, x: 'y' }, gone: [5, {}, null] }, {}]) assert.equal((await s.page(key, '/had', body)).status, 204); assert.equal((await s.waits(key)).things.length, 1); assert.equal((await s.page(key, '/had', [1])).status, 400)
})
test('words that JavaScript itself knows, and very deep ones, do nothing', async () => {
  const key = newKey(); for (const parts of [[{ shape: '__proto__' }], [{ shape: 'constructor' }], '[{"shape":"box","__proto__":{"size":[1,1,1]}}]', '[1', { length: 3 }, [[box()]], [null], ['box']]) { const r = await s.tool(key, 'make_asset', { name: 'x', parts }); assert(r.bad, JSON.stringify(parts)); assert(!/undefined|\.mjs/.test(r.said), r.said) }
  const deep = `${'['.repeat(20_000)}${']'.repeat(20_000)}`; assert((await s.tool(key, 'make_asset', { name: 'x', parts: deep })).bad); const b = await s.tool(key, 'make_asset', { name: 'x', parts: [box({ [`${'k'.repeat(4000)}`]: 1 })] }); assert(b.said.length < 2000)
  for (const args of [5, 'x', [1]]) { const r = await s.fresh(key, 'tools/call', { name: 'list_assets', arguments: args }); assert.equal(r.body.result.isError, true) } assert.equal({}.size, undefined)
})
test('an upload becomes a thing: turned, scaled, on the ground, and only what the game needs', async () => {
  const key = newKey(), bytes = file(j => { j.asset.copyright = 'secret note'; j.nodes[0].extras = { turns: 'roll', note: 'x' }; j.extras = { a: 1 }; j.cameras = [{ type: 'perspective', perspective: { yfov: 1, znear: 1 } }]; j.nodes[0].camera = 0 }), { status, said } = await upload(key, bytes); assert.equal(status, 200, said); assert.match(said, /"Boat" was taken/); assert.match(said, /4 m long/)
  const [t] = (await s.waits(key)).things; assert.equal(t.name, 'Boat'); assert(Math.abs(t.wide - 4) < 0.01); const g = readGlb(await s.fetched(key, t)); assert.deepEqual(Object.keys(g.json).sort(), ['accessors', 'asset', 'bufferViews', 'buffers', 'meshes', 'nodes', 'scene', 'scenes'].sort()); assert(!JSON.stringify(g.json).includes('secret note')); const ys = g.draws.flatMap(d => [...d.p].filter((_, i) => i % 3 === 1)); assert(Math.min(...ys) > -1e-5)
  const l = await s.tool(key, 'look_at_asset', { id: t.id }); assert(l.picture); const c = await s.tool(key, 'change_asset', { id: t.id, edit: [{ name: 'x', color: 'red' }] }); assert(c.bad); assert.match(c.said, /came as a finished file/)
  await s.page(key, '/had', { things: { [t.id]: t.rev } }); const later = await s.tool(key, 'look_at_asset', { id: t.id }); assert(later.picture); assert.match(later.said, /The game has the file already/)
})
test('an address for a file works for one file, and says nothing about the link', async () => {
  const key = newKey(), a = await upload(key, file()); assert(!a.to.includes(key)); assert.equal(a.status, 200, a.said); assert.equal((await fetch(a.to, { method: 'PUT', body: file() })).status, 404); assert.equal((await fetch(`${s.base}/mcp/file/${newKey()}`, { method: 'PUT', body: file() })).status, 404)
  // After a mistake the same address still works.
  const b = await upload(key, Buffer.from('nothing')); assert(b.status >= 400 && b.status < 500, b.said); assert.equal((await fetch(b.to, { method: 'GET' })).status, 405); assert.equal((await fetch(b.to, { method: 'PUT', body: file(), headers: { Origin: s.base } })).status, 403); assert.equal((await fetch(b.to, { method: 'POST', body: file() })).status, 200)
  const c = await s.tool(key, 'upload_asset', { name: 'x', length: 2 }); await s.page(key, '/end', {}); assert.equal((await fetch(/"(http[^"]+)"/.exec(c.said)[1], { method: 'PUT', body: file() })).status, 404)
  assert((await s.tool(newKey(), 'upload_asset', { name: 'x' })).bad)
})
test('a file that is broken, too heavy, or wants something from elsewhere is refused with a reason', async () => {
  // Each with a link of its own, for ten open addresses are the most for one.
  const no = async (bytes, re = /./) => { const r = await upload(newKey(), bytes); assert(r.status >= 400 && r.status < 500, `${r.status} ${r.said}`); assert.match(r.said, re); assert(!/\.mjs|undefined/.test(r.said), r.said) }
  await no(file().subarray(0, 60)); const long = file(); long.writeUInt32LE(1_000_000, 8); await no(long);
  // Nothing is ever fetched from an address that stands in a file: it could be one of our own network.
  await no(file(j => { j.buffers.push({ byteLength: 4, uri: 'http://127.0.0.1:8787/api/world' }) })); await no(file(j => { j.images = [{ uri: 'https://evil.example/a.png' }] })); await no(file(j => { j.images = [{ uri: 'data:image/svg+xml;base64,AAAA' }] }))
  await no(file(j => { j.extensionsUsed = j.extensionsRequired = ['KHR_draco_mesh_compression'] }), /draco|compress/i)
  for (const change of [j => { j.nodes[0].children = [0] }, j => { j.accessors[0].count = 1e9 }, j => { j.accessors[0].byteOffset = -12 }, j => { j.bufferViews[0].byteLength = 1e9 }, j => { j.meshes[0].primitives[0].attributes.POSITION = 77 }, j => { j.scenes[0].nodes = [] }]) await no(file(change))
  await no(file(undefined, { index: [0, 1, 9] })); await no(file(undefined, { points: [0, 0, 0, NaN, 0, 0, 0, 1, 2] })); await no(file(undefined, { index: Array.from({ length: 3 * 100_001 }, (_, i) => i % 3) }), /triangles/)
  // A picture that says it is larger than a phone can hold.
  const png = Buffer.alloc(40); Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13]).copy(png); png.write('IHDR', 12); png.writeUInt32BE(30_000, 16); png.writeUInt32BE(30_000, 20); await no(file(undefined, { more: (j, add) => { j.images = [{ mimeType: 'image/png', bufferView: add(png) }]; j.textures = [{ source: 0 }]; j.materials = [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }]; j.meshes[0].primitives[0].material = 0 } }), /2048|large/)
  await no(Buffer.alloc(13 << 20), /too large|12 MB/)
})
test('too often, too many, and too long: each has its end, and it says when to go on', async () => {
  let now = 1e12; const few = await opened({ now: () => now, rate: { makes: [3, 60e3], calls: [9, 60e3], link: [60, 60e3], page: [4, 60e3] } }), key = newKey(); try {
    for (let i = 0; i < 3; i++) assert(!(await few.tool(key, 'make_asset', { name: 'x', parts: [box()] })).bad); const r = await few.tool(key, 'make_asset', { name: 'x', parts: [box()] }); assert(r.bad); assert.match(r.said, /Wait a minute/)
    for (let i = 0; i < 5; i++) await few.post(key, { jsonrpc: '2.0', id: 1, method: 'ping' }); const l = await few.post(key, { jsonrpc: '2.0', id: 1, method: 'ping' }); assert.equal(l.status, 429); assert.equal(l.headers.get('retry-after'), '60'); for (let i = 0; i < 4; i++) assert.equal((await few.page(key)).status, 200); assert.equal((await few.page(key)).status, 429)
    now += 61e3; assert(!(await few.tool(key, 'make_asset', { name: 'x', parts: [box()] })).bad)
    // After a day everything is forgotten, also when nobody fetched it.
    now += 25 * 3600e3; few.mcp.boxes.tidy(); assert.equal(few.mcp.boxes.bytes, 0); assert.equal(few.mcp.boxes.size, 0)
  } finally { await few.close() }
  const all = newKey(); for (let i = 0; i < 30; i++) { const r = await s.tool(all, 'make_asset', { name: `x ${i}`, parts: [box()] }); assert(!r.bad, r.said) } const r = await s.tool(all, 'make_asset', { name: 'x', parts: [box()] }); assert(r.bad); assert.match(r.said, /There are 30 things/)
})
test('a job that hangs is stopped, and the next one works', async () => {
  const slow = await opened({ time: 1 }), q = { name: 'x', parts: Array.from({ length: 60 }, (_, i) => ({ shape: 'sphere', radius: 0.5, at: [i, 1, 0] })) }, said = console.error; console.error = () => {}; try { const r = await slow.tool(newKey(), 'make_asset', q); assert(r.bad); assert.match(r.said, /too long/) } finally { console.error = said; await slow.close() }
  // Many at the same time, and each gets its own.
  const all = await Promise.all(Array.from({ length: 12 }, (_, i) => s.tool(newKey(), 'make_asset', { name: `Number ${i}`, parts: [box()] }))); all.forEach((r, i) => assert.match(r.said, new RegExp(`"Number ${i}" is made`)))
})
test('the version in the header alone is not enough', async () => { assert.equal((await s.post(newKey(), { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'list_assets' } }, { 'MCP-Protocol-Version': NEWEST, 'Mcp-Method': 'tools/call', 'Mcp-Name': 'list_assets' })).status, 400) })
