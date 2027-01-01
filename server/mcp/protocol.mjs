// The Model Context Protocol over HTTP ("Streamable HTTP"), without a package: one message comes, one answer goes, both as JSON. Read on 1 January 2027 at modelcontextprotocol.io.
// Since the revision 2026-07-28 there is no greeting and no session: each request says its own version. Older programs greet first (initialize). Both are served, and nobody is remembered.
export const NEW = ['2026-07-28'], OLD = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05']
const META = 'io.modelcontextprotocol/', HOUR = 3600e3, isObject = v => !!v && typeof v === 'object' && !Array.isArray(v)
const fail = (id, code, message, status = 200, data) => ({ status, body: { jsonrpc: '2.0', ...(id !== undefined && { id }), error: { code, message, ...(data && { data }) } } })
/// A name in a header can be packed, when it has other letters than plain ones.
const plain = v => { const m = /^=\?base64\?([A-Za-z\d+/=]*)\?=$/.exec(v ?? ''); return m ? Buffer.from(m[1], 'base64').toString('utf8') : v }

/// Answers what came in the body of a POST: {status, body}; body null means that nothing is said. `server`: {info, instructions, tools, has(name), call(name, arguments) -> {content, isError}, met(client)}.
export async function answer(server, message, headers) {
  const said = headers['mcp-protocol-version']
  // Several messages at once: only the revision 2025-03-26 had that.
  if (Array.isArray(message)) { if (said && !['2025-03-26', '2024-11-05'].includes(said)) return fail(undefined, -32600, 'Send one message in each request.', 400); if (!message.length || message.length > 20) return fail(undefined, -32600, 'Send 1 to 20 messages.', 400); const all = []; for (const m of message) { const a = await answer(server, m, { ...headers, batch: true }); if (a.body) all.push(a.body) } return all.length ? { status: 200, body: all } : { status: 202, body: null } }
  if (!isObject(message) || message.jsonrpc !== '2.0') return fail(undefined, -32600, 'This is not a message of JSON-RPC 2.0.', 400)
  const { id, method, params } = message; if (method === undefined && ('result' in message || 'error' in message)) return { status: 202, body: null }
  if (typeof method !== 'string') return fail(undefined, -32600, 'The message has no method.', 400); if (!('id' in message)) return { status: 202, body: null }
  if (typeof id !== 'string' && !(typeof id === 'number' && Number.isFinite(id))) return fail(undefined, -32600, 'The id must be a text or a number.', 400); if (params !== undefined && !isObject(params)) return fail(id, -32602, '"params" must be an object.', 400)
  const meta = isObject(params?._meta) ? params._meta : {}, version = meta[`${META}protocolVersion`], isNew = version !== undefined || NEW.includes(said)
  if (!isNew && said !== undefined && !OLD.includes(said)) return fail(id, -32022, 'Unsupported protocol version', 400, { supported: [...NEW, ...OLD], requested: said })
  return isNew ? fresh() : old()

  async function fresh() {
    if (version === undefined) return fail(id, -32602, `"${META}protocolVersion" is missing in _meta.`, 400); if (said === undefined) return fail(id, -32020, 'Header mismatch: MCP-Protocol-Version is missing.', 400); if (said !== version) return fail(id, -32020, `Header mismatch: MCP-Protocol-Version is '${said}', but the body says '${version}'.`, 400)
    if (!NEW.includes(version)) return fail(id, -32022, 'Unsupported protocol version', 400, { supported: [...NEW, ...OLD], requested: version })
    if (headers['mcp-method'] !== method) return fail(id, -32020, `Header mismatch: Mcp-Method is '${headers['mcp-method'] ?? ''}', but the body says '${method}'.`, 400); if (method === 'tools/call' && plain(headers['mcp-name']) !== params.name) return fail(id, -32020, `Header mismatch: Mcp-Name is '${headers['mcp-name'] ?? ''}', but the body says '${params.name}'.`, 400)
    if (!isObject(meta[`${META}clientCapabilities`])) return fail(id, -32602, `"${META}clientCapabilities" is missing in _meta.`, 400); server.met(meta[`${META}clientInfo`])
    const good = r => ({ status: 200, body: { jsonrpc: '2.0', id, result: { resultType: 'complete', ...r, _meta: { [`${META}serverInfo`]: server.info } } } })
    if (method === 'server/discover') return good({ supportedVersions: [...NEW, ...OLD], capabilities: { tools: {} }, instructions: server.instructions, ttlMs: HOUR, cacheScope: 'public' })
    if (method === 'tools/list') return good({ tools: server.tools, ttlMs: HOUR, cacheScope: 'public' })
    if (method === 'tools/call') { if (!server.has(params.name)) return fail(id, -32602, `Unknown tool: ${String(params.name).slice(0, 60)}`); return good(await server.call(params.name, params.arguments)) }
    return fail(id, -32601, `Method not found: ${method.slice(0, 60)}`, 404)
  }
  async function old() {
    const good = result => ({ status: 200, body: { jsonrpc: '2.0', id, result } })
    if (method === 'initialize') { if (headers.batch) return fail(id, -32600, 'initialize must come alone.'); if (typeof params?.protocolVersion !== 'string') return fail(id, -32602, '"protocolVersion" is missing.'); server.met(params.clientInfo); return good({ protocolVersion: OLD.includes(params.protocolVersion) ? params.protocolVersion : OLD[0], capabilities: { tools: {} }, serverInfo: server.info, instructions: server.instructions }) }
    if (method === 'ping') return good({}); if (method === 'tools/list') { server.met(); return good({ tools: server.tools }) }
    if (method === 'tools/call') { if (!server.has(params?.name)) return fail(id, -32602, `Unknown tool: ${String(params?.name).slice(0, 60)}`); server.met(); return good(await server.call(params.name, params.arguments)) }
    return fail(id, -32601, `Method not found: ${method.slice(0, 60)}`)
  }
}
