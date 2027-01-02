// The way from an AI into the game: the protocol in its new and its old form, each tool, what the page fetches, and that two links never see each other.
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { META, NEWEST, WORDS, box, newKey, opened, partsIn } from './asking.mjs'
import { readGlb } from '../mcp/glb.mjs'

let s; before(async () => { s = await opened({ time: 60e3, rate: { makes: [500, 60e3], calls: [5000, 60e3], link: [5000, 60e3], page: [5000, 60e3] } }) }); after(() => s.close())
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47]), size = p => [p.readUInt32BE(16), p.readUInt32BE(20)]
const near = (a, b, by = 0.02) => assert(Math.abs(a - b) <= by, `${a} is not ${b}`)

test('the newest revision: no greeting, each message says what it is', async () => {
  const key = newKey(), d = await s.fresh(key, 'server/discover'); assert.equal(d.status, 200); assert.equal(d.headers.get('cache-control'), 'no-store'); const r = d.body.result
  assert.equal(r.resultType, 'complete'); assert.equal(r.supportedVersions[0], NEWEST); assert(r.supportedVersions.includes('2025-06-18')); assert.deepEqual(r.capabilities, { tools: {} }); assert.match(r.instructions, /make_asset/); assert.equal(r._meta[`${META}serverInfo`].name, 'real-earth'); assert.equal(typeof r.ttlMs, 'number'); assert.equal(r.cacheScope, 'public')
  const l = (await s.fresh(key, 'tools/list')).body.result; assert.deepEqual(l.tools.map(t => t.name), ['read_guide', 'make_asset', 'change_asset', 'look_at_asset', 'list_assets', 'remove_asset', 'upload_asset', 'look_at_place', 'place_asset', 'take_away', 'improve_place', 'write_card', 'add_picture', 'make_avatar', 'change_avatar', 'list_game_assets', 'look_at_game_asset', 'improve_game_asset', 'add_game_asset', 'undo_game_asset'])
  for (const t of l.tools) { assert.equal(t.inputSchema.type, 'object'); assert(t.description.length > 60 && t.description.length < 4096, `${t.name}: ${t.description.length}`); assert(t.title); assert.equal(typeof t.annotations.readOnlyHint, 'boolean') } assert(r.instructions.length < 4096)
})
test('the newest revision: what does not fit is refused in the way the protocol says', async () => {
  const key = newKey(), code = async (...a) => { const { status, body } = await s.post(key, ...a); return [status, body?.error?.code, body?.error?.data] }, head = { 'MCP-Protocol-Version': NEWEST, 'Mcp-Method': 'tools/list' }, ask = (params = { _meta: WORDS() }, method = 'tools/list') => ({ jsonrpc: '2.0', id: 7, method, params })
  assert.deepEqual(await code(ask(), { ...head, 'Mcp-Method': 'tools/call' }), [400, -32020, undefined]); assert.deepEqual(await code(ask(), { 'MCP-Protocol-Version': NEWEST }), [400, -32020, undefined]); assert.deepEqual(await code(ask(), { ...head, 'MCP-Protocol-Version': '2025-11-25' }), [400, -32020, undefined])
  assert.deepEqual(await code(ask({}), head), [400, -32602, undefined]); assert.deepEqual(await code(ask({ _meta: { [`${META}protocolVersion`]: NEWEST } }), head), [400, -32602, undefined])
  const far = await code(ask({ _meta: WORDS({ [`${META}protocolVersion`]: '2031-01-01' }) }), { ...head, 'MCP-Protocol-Version': '2031-01-01' }); assert.deepEqual(far.slice(0, 2), [400, -32022]); assert.equal(far[2].requested, '2031-01-01'); assert(far[2].supported.includes(NEWEST))
  assert.deepEqual((await code(ask(undefined, 'resources/list'), { ...head, 'Mcp-Method': 'resources/list' })).slice(0, 2), [404, -32601])
  const call = name => ({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { _meta: WORDS(), name: 'list_assets', arguments: {} }, ...name }), to = { ...head, 'Mcp-Method': 'tools/call' }; assert.deepEqual((await code(call(), { ...to, 'Mcp-Name': 'make_asset' })).slice(0, 2), [400, -32020]); assert.equal((await s.post(key, call(), { ...to, 'Mcp-Name': `=?base64?${Buffer.from('list_assets').toString('base64')}?=` })).status, 200)
  assert.equal((await s.fresh(key, 'tools/call', { name: 'rm -rf', arguments: {} })).body.error.code, -32602); assert.equal((await s.fresh(key, 'tools/call', { name: 'constructor', arguments: {} })).body.error.code, -32602)
})
test('older programs greet first, and each gets the revision that it asks for', async () => {
  const key = newKey(), greet = v => ({ jsonrpc: '2.0', id: 'a', method: 'initialize', params: { protocolVersion: v, capabilities: {}, clientInfo: { name: 'claude-code', version: '9' } } })
  for (const v of ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05']) { const { status, body } = await s.post(key, greet(v)); assert.equal(status, 200); assert.equal(body.id, 'a'); assert.equal(body.result.protocolVersion, v); assert.equal(body.result.serverInfo.name, 'real-earth'); assert(body.result.instructions); assert(!('resultType' in body.result)) }
  assert.equal((await s.post(key, greet('1999-01-01'))).body.result.protocolVersion, '2025-11-25'); assert.equal((await s.waits(key)).who, 'Claude Code')
  const note = await s.post(key, { jsonrpc: '2.0', method: 'notifications/initialized' }, { 'MCP-Protocol-Version': '2025-06-18' }); assert.equal(note.status, 202); assert.equal(note.text, '')
  const h = { 'MCP-Protocol-Version': '2025-06-18' }; assert.deepEqual((await s.post(key, { jsonrpc: '2.0', id: 2, method: 'ping' }, h)).body.result, {}); assert.equal((await s.post(key, { jsonrpc: '2.0', id: 3, method: 'tools/list' }, h)).body.result.tools.length, 20)
  const c = await s.post(key, { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'list_assets' } }); assert.equal(c.body.result.isError, false); assert.match(c.body.result.content[0].text, /Nothing was made/)
  assert.equal((await s.post(key, { jsonrpc: '2.0', id: 5, method: 'prompts/list' }, h)).body.error.code, -32601); assert.equal((await s.post(key, { jsonrpc: '2.0', id: 5, method: 'ping' }, { 'MCP-Protocol-Version': '1.0' })).status, 400)
  // Several at once: only one of the old revisions had that.
  const two = [{ jsonrpc: '2.0', id: 1, method: 'ping' }, { jsonrpc: '2.0', method: 'notifications/initialized' }, { jsonrpc: '2.0', id: 2, method: 'ping' }]; assert.deepEqual((await s.post(key, two)).body.map(m => m.id), [1, 2]); assert.equal((await s.post(key, two, { 'MCP-Protocol-Version': '2025-06-18' })).status, 400)
  for (const method of ['GET', 'DELETE']) { const r = await fetch(`${s.base}/mcp/${key}`, { method }); assert.equal(r.status, 405); assert.equal(r.headers.get('allow'), 'POST') }
})

test('only with the words of the guide an AI makes a bicycle that can be ridden, and the page gets it', async () => {
  const key = newKey(), all = (await s.tool(key, 'read_guide')).said; for (const w of ['-z', 'metres', 'mirror', 'wheel']) assert.match(all, new RegExp(w)); assert((await s.tool(key, 'read_guide', { about: 'dragon' })).bad)
  const parts = partsIn((await s.tool(key, 'read_guide', { about: 'bicycle' })).said), m = await s.tool(key, 'make_asset', { name: 'Red bicycle', what: 'bicycle', parts })
  assert(!m.bad, m.said); assert.match(m.said, /can be ridden/); assert.match(m.said, /waits for the player. Their game is not open now/); assert(!/Notes:/.test(m.said), m.said); assert.equal(m.picture.subarray(0, 4).compare(PNG), 0); assert.deepEqual(size(m.picture), [840, 640])
  const w = await s.waits(key); assert.equal(w.who, 'tester'); assert(w.used >= 0 && w.used < 60e3); assert.equal(w.things.length, 1); const [t] = w.things; assert.equal(t.id, m.id); assert.equal(t.rev, 1); assert.equal(t.what, 'bicycle'); near(t.wide, 1.76, 0.05); near(t.rider.seat, 0.89, 0.06); near(t.rider.hands[0], 0.25, 0.03); near(t.rider.hands[1], 1.03, 0.03); assert.match(t.small, /^data:image\/png;base64,/)
  const b = await s.fetched(key, t); assert.equal(b.length, t.bytes); const g = readGlb(b); assert(g.triangles > 2000 && g.triangles < 15_000); assert(g.draws.length <= 14, `${g.draws.length} draws`)
  const turns = Object.fromEntries(g.json.nodes.filter(n => n.extras).map(n => [n.name, n.extras.turns])); assert.deepEqual(turns, { back_wheel: 'roll', pedals: 'pedals', steer: 'steer', front_wheel: 'roll' })
  // The page has it: the file goes, the recipe stays.
  assert.equal((await s.page(key, '/had', { things: { [t.id]: 1 }, gone: [] })).status, 204); assert.equal((await s.waits(key)).things.length, 0); assert.equal((await s.page(key, `/${t.id}?rev=1`)).status, 404); assert.match((await s.tool(key, 'list_assets')).said, /the game has it, can be changed/); assert(s.mcp.boxes.bytes < 60_000, `${s.mcp.boxes.bytes} bytes are still there`)
  const l = await s.tool(key, 'look_at_asset', { id: t.id, view: 'right' }); assert(!l.bad); assert(size(l.picture)[0] > 400); assert((await s.tool(key, 'look_at_asset', { id: t.id, view: 'inside' })).bad)
})
test('a thing is changed by the names and colours of its parts, and keeps its id', async () => {
  const key = newKey(), parts = [box(), box({ name: 'lid', at: [0, 0.55, 0], size: [1, 0.1, 2], color: '#111111' })], { id } = await s.tool(key, 'make_asset', { name: 'Chest', parts }), change = q => s.tool(key, 'change_asset', { id, ...q })
  const a = await change({ edit: [{ name: 'lid', size: [1.2, 0.1, 2.4], new_name: 'top' }], recolor: [{ from: '#C81E1E', to: 'blue' }], add: [{ shape: 'sphere', radius: 0.05, at: [0, 0.62, -1.15], name: 'knob' }] }); assert(!a.bad, a.said); assert.equal(a.id, id); assert.match(a.said, /version 2/); assert.match(a.said, /2\.4 m long \(z\), 1\.2 m wide/)
  const [t] = (await s.waits(key)).things; assert.equal(t.rev, 2); assert.equal((await s.page(key, `/${id}?rev=1`)).status, 404)
  // An old answer of the page does not take away what came since.
  await s.page(key, '/had', { things: { [id]: 1 } }); assert.equal((await s.waits(key)).things.length, 1)
  const miss = await change({ edit: [{ name: 'lid', color: 'red' }] }); assert(miss.bad); assert.match(miss.said, /The names are "block", "top", "knob"/); assert.match((await change({ recolor: [{ from: '#123456', to: 'red' }] })).said, /The colours are/); assert.match((await change({ remove: ['top', 'knob'], name: 'Box' })).said, /"Box" is changed/); assert.match((await s.tool(key, 'change_asset', { id: 'nothing-1' })).said, /There is no thing with this id. There are: /)
})
test('what is wrong comes back as one sentence that says which part, and what to write', async () => {
  const key = newKey(), says = async (q, re) => { const r = await s.tool(key, 'make_asset', q); assert(r.bad, `taken: ${JSON.stringify(q).slice(0, 80)}`); assert.match(r.said, re); assert(r.said.length < 500); assert(!/undefined|NaN|\bat .*:\d+:\d+/.test(r.said), r.said) }, one = (p, re) => says({ name: 'x', parts: [p] }, re)
  await says({}, /"name" is missing/); await says({ name: 'x' }, /"parts" is missing/); await says({ name: 'x', parts: [] }, /"parts" is missing/); await says({ name: 'x', what: 'dragon', parts: [box()] }, /"what" must be one of/); await says({ name: 'x', parts: [box()], length: 9000 }, /"length" must be/)
  await one(5, /parts\[0\]: each part must be an object/); await one({ shape: 'blob' }, /"shape" must be one of box/); await one({ shape: 'box' }, /a box needs "size"/); await one({ shape: 'cylinder', radius: 3.5e9, height: 1 }, /"radius" must be from .*metres, not in centimetres/); await one(box({ name: 'seat', size: [1, 'a', 2] }), /parts\[0\] \("seat"\): "size" must be three numbers/); await one(box({ color: 'reddish' }), /must be a colour such as/); await one(box({ finish: 'gold' }), /"finish" must be one of/)
  await one({ shape: 'extrude', axis: 'x', depth: 1, outline: [[0, 0], [1, 1], [1, 0], [0, 1]] }, /cross each other/); await one({ shape: 'tube', points: [[0, 0, 0], [0, 1, 0]], radii: [0.1] }, /one number of metres for each of the 2 points/); await one(box({ repeat: { count: 9999, step: [0, 0, 1] } }), /"repeat.count"/); await one(box({ size: [900, 1, 1] }), /metres/)
  await says({ name: 'x', parts: Array.from({ length: 401 }, () => box()) }, /There are 401 parts. At most 400/); await says({ name: 'x', parts: Array.from({ length: 40 }, () => box({ repeat: { count: 200, step: [0.1, 0, 0] } })) }, /With all copies/); await says({ name: 'x', parts: Array.from({ length: 30 }, () => ({ shape: 'sphere', radius: 0.5, repeat: { count: 100, step: [0.1, 0, 0] } })) }, /thousand triangles/)
  // These are only told: the thing is made.
  const a = await s.tool(key, 'make_asset', { name: 'x', parts: [box({ wobble: 3, position: [0, 0.25, 0], at: undefined }), box({ name: 'cloud', at: [0, 5, 0] })] }); assert(!a.bad); assert.match(a.said, /"wobble" is not known for a box/); assert.match(a.said, /In the air, touching nothing: parts\[1\] \("cloud"\)/); const r = await s.tool(key, 'make_asset', { name: 'x', what: 'bicycle', parts: [box()] }); assert.match(r.said, /needs two parts with "shape":"wheel"/); assert.match(r.said, /No part has the name "seat"/)
})
test('what was taken away goes out of the game too, and a name is only text', async () => {
  const key = newKey(), { id } = await s.tool(key, 'make_asset', { name: '<img src=x onerror=alert(1)>\u202e  My\nbox', parts: [box()] }); const [t] = (await s.waits(key)).things; assert(!/[<>\n\u202e]/.test(t.name), t.name); assert.match(t.name, /My box/); assert.match(id, /^[a-z\d-]+$/)
  assert(!(await s.tool(key, 'remove_asset', { id })).bad); const w = await s.waits(key); assert.deepEqual([w.things, w.gone], [[], [id]]); await s.page(key, '/had', { things: {}, gone: [id] }); assert.deepEqual((await s.waits(key)).gone, []); assert((await s.tool(key, 'remove_asset', { id })).bad)
})
test('two links never see each other', async () => {
  const a = newKey(), b = newKey(), { id } = await s.tool(a, 'make_asset', { name: 'Mine', parts: [box()] }); await s.tool(b, 'make_asset', { name: 'Other', parts: [box()] })
  for (const [name, args] of [['look_at_asset', { id }], ['change_asset', { id, name: 'Stolen' }], ['remove_asset', { id }]]) { const r = await s.tool(b, name, args); assert(r.bad, name); assert(!r.said.includes('Mine') && !r.said.includes(id), r.said) }
  assert(!(await s.tool(b, 'list_assets')).said.includes('Mine')); assert.deepEqual((await s.waits(b)).things.map(t => t.name), ['Other']); assert.equal((await s.page(b, `/${id}?rev=1`)).status, 404); await s.page(b, '/had', { things: { [id]: 1 }, gone: [id] }); assert.deepEqual((await s.waits(a)).things.map(t => t.name), ['Mine'])
})
test('a link that is over answers nobody, and its things are gone', async () => {
  const old = newKey(), next = newKey(); await s.tool(old, 'make_asset', { name: 'x', parts: [box()] }); const bytes = s.mcp.boxes.bytes; assert.equal((await s.page(old, '/end', {})).status, 204); assert(s.mcp.boxes.bytes < bytes)
  const r = await s.fresh(old, 'tools/list'); assert.equal(r.status, 404); assert.match(r.body.error.message, /This link is over/); assert.equal((await s.page(old)).status, 410); assert.equal((await s.fresh(next, 'tools/list')).status, 200)
})
