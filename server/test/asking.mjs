// Plays an AI and a page for the tests of server/mcp: a small server with the same ways as main.mjs, and how both talk to it.
import { createServer } from 'node:http'
import { randomBytes } from 'node:crypto'
import { openMcp } from '../mcp/index.mjs'

export const META = 'io.modelcontextprotocol/', NEWEST = '2026-07-28', newKey = () => randomBytes(24).toString('base64url')
export const WORDS = (more = {}) => ({ [`${META}protocolVersion`]: NEWEST, [`${META}clientInfo`]: { name: 'tester', version: '1' }, [`${META}clientCapabilities`]: {}, ...more })

export async function opened(options) {
  const mcp = openMcp(options), server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x'); if (url.pathname.startsWith('/mcp/')) return void await mcp.serve(req, res, url.pathname, { 'X-Content-Type-Options': 'nosniff' })
    const way = mcp.ways.find(w => w[0] === req.method && w[1].test(url.pathname)); try { if (!way) throw Object.assign(Error('no such address'), { status: 404 }); const out = await way[2](way[1].exec(url.pathname), url.searchParams, req); if (out === null) return void res.writeHead(204).end(); res.writeHead(200).end(Buffer.isBuffer(out) ? out : JSON.stringify(out)) } catch (e) { res.writeHead(e.status ?? 500).end(JSON.stringify({ error: e.message })) }
  })
  await new Promise(ok => server.listen(0, '127.0.0.1', ok)); const base = `http://127.0.0.1:${server.address().port}`
  return { base, mcp, ...asking(base), close: () => new Promise(ok => { mcp.close(); server.closeAllConnections(); server.close(ok) }) }
}
/// How an AI and a page talk to the server at this address.
export function asking(base) {
  /// Raw: what one sends is what goes out.
  async function post(key, message, headers = {}) { const r = await fetch(`${base}/mcp/${key}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...headers }, body: typeof message === 'string' ? message : JSON.stringify(message) }), t = await r.text(); return { status: r.status, headers: r.headers, text: t, body: t && /json/.test(r.headers.get('content-type') ?? '') ? JSON.parse(t) : null } }
  /// In the newest revision, as Claude Code does it.
  const fresh = (key, method, params = {}, headers = {}) => post(key, { jsonrpc: '2.0', id: 1, method, params: { _meta: WORDS(), ...params } }, { 'MCP-Protocol-Version': NEWEST, 'Mcp-Method': method, ...(method === 'tools/call' && { 'Mcp-Name': params.name }), ...headers })
  /// A tool: {said, picture, bad}.
  async function tool(key, name, args = {}) { const { body, status } = await fresh(key, 'tools/call', { name, arguments: args }); if (!body?.result) throw new Error(`${status} ${JSON.stringify(body)}`); const c = body.result.content, said = c.filter(o => o.type === 'text').map(o => o.text).join('\n'), p = c.find(o => o.type === 'image'); return { said, picture: p && Buffer.from(p.data, 'base64'), bad: body.result.isError, id: /^id: (\S+)$/m.exec(said)?.[1] } }
  /// The page.
  const page = (key, path = '', body, headers = {}) => fetch(`${base}/api/ai${path}`, { headers: { ...(key && { 'AI-Key': key }), ...headers }, ...(body !== undefined && { method: 'POST', body: JSON.stringify(body) }) })
  const waits = async key => (await page(key)).json(), fetched = async (key, t) => Buffer.from(await (await page(key, `/${t.id}?rev=${t.rev}`)).arrayBuffer())
  return { post, fresh, tool, page, waits, fetched }
}
export const box = (more = {}) => ({ name: 'block', shape: 'box', size: [1, 0.5, 2], at: [0, 0.25, 0], color: '#c81e1e', ...more })
/// The list of parts that the guide gives for a bicycle, taken out of its text as an AI would do it.
export const partsIn = text => JSON.parse(text.slice(text.indexOf('[{'), text.lastIndexOf('}]') + 2))
/// A GLB with one triangle or more, and whatever else one wants to have in it.
export function file(change = j => j, { points = [0, 0, 0, 1, 0, 0, 0, 1, 2], index = null, more = null } = {}) {
  const p = Buffer.from(new Float32Array(points).buffer), i = index ? Buffer.from(new Uint16Array(index).buffer) : null, parts = [p], views = [{ buffer: 0, byteOffset: 0, byteLength: p.length }]; let at = p.length
  const add = b => { const pad = Buffer.alloc((4 - b.length % 4) % 4); views.push({ buffer: 0, byteOffset: at, byteLength: b.length }); parts.push(b, pad); at += b.length + pad.length; return views.length - 1 }
  const v = points.length / 3, lo = [0, 1, 2].map(k => Math.min(...points.filter((_, n) => n % 3 === k))), hi = [0, 1, 2].map(k => Math.max(...points.filter((_, n) => n % 3 === k)))
  const json = { asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], meshes: [{ primitives: [{ attributes: { POSITION: 0 }, ...(i && { indices: 1 }) }] }], accessors: [{ bufferView: 0, componentType: 5126, count: v, type: 'VEC3', min: lo, max: hi }], bufferViews: views, buffers: [] }
  if (i) json.accessors.push({ bufferView: add(i), componentType: 5123, count: index.length, type: 'SCALAR' }); more?.(json, add); json.buffers = [{ byteLength: at }]
  const made = change(json) ?? json, text = Buffer.from(JSON.stringify(made)), j = Buffer.concat([text, Buffer.alloc((4 - text.length % 4) % 4, 32)]), bin = Buffer.concat(parts), head = Buffer.alloc(12), word = (n, t) => { const b = Buffer.alloc(8); b.writeUInt32LE(n, 0); b.write(t, 4, 'latin1'); return b }
  head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + j.length + 8 + bin.length, 8); return Buffer.concat([head, word(j.length, 'JSON'), j, word(bin.length, 'BIN\0'), bin])
}
