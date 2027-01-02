// The small server of Real Earth: the game itself, finished squares of land, and what is known about them. The forms are in contract.txt.
import { createServer } from 'node:http'
import { networkInterfaces } from 'node:os'
import { join, normalize, extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { openSquares } from './squares.mjs'
import { openSources } from './sources/index.mjs'
import { openWeather } from './weather.mjs'
import { openClouds } from './clouds.mjs'
import { openGiving } from './giving.mjs'
import { farWays } from './far.mjs'
import { openLive } from './together/live.mjs'
import { openMcp } from './mcp/index.mjs'
import { openWorkshop } from './mcp/workshop.mjs'
import { openShared } from './shared/index.mjs'
import { openCommons } from './commons/index.mjs'
import { gate } from './visitors.mjs'
import { fromHere } from './giving/guard.mjs'
import { keeps, openSending } from './sending.mjs'

const HERE = fileURLToPath(new URL('.', import.meta.url))
const KINDS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ttf': 'font/ttf' }
export const no = (status, why) => Object.assign(Error(why), { status })

/// The address of this computer in the network at home, or undefined. Only addresses that no stranger on the internet can reach count. It is looked up each time, because it changes with the network.
export const homeAddress = (all = networkInterfaces()) => Object.entries(all).sort(([a], [b]) => +/^en|^eth|^wl/.test(b) - +/^en|^eth|^wl/.test(a)).flatMap(([, l]) => l ?? []).find(a => a.family === 'IPv4' && !a.internal && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address))?.address

/// So many squares may be made anew for one visitor in ten minutes. That is seven landings at places where nobody was before. What is stored already is never counted.
const MAKES = 600

export function serve({ root = join(HERE, '../store'), game = process.env.GAME ?? join(HERE, '../dist'), start = { lat: 10.77, lon: 76.74 }, sources, google, mapbox, gifts, port = 8787, host = '127.0.0.1', makes = MAKES, /* what people put into the world; the browser tests keep theirs elsewhere */ things = process.env.THINGS || root } = {}) {
  let giving, shared; const squares = openSquares(root, { sources, given: (x, y) => giving.blocks(x, y), hiding: (x, y) => shared.hiding(x, y) }), known = openSources({ google, mapbox }), weather = openWeather({ root, stations: async (lat, lon) => giving.stations?.(lat, lon) ?? [] })
  giving = openGiving({ root, squares, ...gifts })
  const making = gate(makes, { ms: 600e3 }), live = openLive(), shop = openWorkshop(); shared = openShared({ root: things, squares, shop, guard: giving.guard })
  const commons = openCommons({ root: things, shop, ownerOf: shared.ownerOf, guard: giving.guard })
  const mcp = openMcp({ shop, shared, squares, giving: giving.hand, commons }), sending = openSending(game)
  const ways = [
    ['GET', /^\/api\/world$/, (m, q, req) => { const to = host === '0.0.0.0' && fromHere(req) && homeAddress(); return { start, ...known.world, ...to && { wifi: `http://${to}:${server.address().port}` } } }],
    ['GET', /^\/api\/square\/15\/(\d{1,5})\/(\d{1,5})$/, async (m, q, req) => { if (q.has('gift')) return giving.preview(+m[1], +m[2], q.get('gift'), req); if (!squares.has(+m[1], +m[2]) && !making(req)) throw no(429, 'You asked for very much new land. Wait a few minutes.'); const s = await squares.get(+m[1], +m[2]); return +q.get('have') === s.version ? null : await squares.bytes(s).then(b => Object.assign(b, { same: `${s.x}/${s.y}/${b.readUInt32LE(20)}` })) }],
    ['GET', /^\/api\/changes$/, (m, q) => squares.since(Math.max(0, Math.floor(+q.get('since')) || 0))],
    ...farWays(root, squares.sources), ...known.ways, ...weather.ways, ...openClouds({ root }).ways, ...giving.ways, ...mcp.ways, ...shared.ways, ...commons.ways,
  ]
  const server = createServer(async (req, res) => {
    // Shared memory for the threads of the game needs the first two.
    const heads = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' }
    const accept = req.headers['accept-encoding'] ?? '', answer = (status, type, { body, how }) => { if (how) heads['Content-Encoding'] = how; res.writeHead(status, { ...heads, 'Content-Type': type, 'Content-Length': body.length, Vary: 'Accept-Encoding' }).end(req.method === 'HEAD' ? undefined : body) }
    // `same`: an answer with this name always has the same bytes, so it is packed only once.
    const send = async (status, body, type, same) => answer(status, type, await sending.pack(Buffer.from(body), type, accept, same))
    try {
      const url = new URL(req.url, 'http://x'), method = req.method === 'HEAD' ? 'GET' : req.method
      // For the visitor's own AI. Its address has a secret in it, so it is answered before anything else could write it down.
      if (url.pathname.startsWith('/mcp/')) return void await mcp.serve(req, res, url.pathname, heads)
      if (url.pathname.startsWith('/api/')) {
        heads['Cache-Control'] = 'no-store'
        const way = ways.find(w => w[0] === method && w[1].test(url.pathname)); if (!way) throw no(404, 'There is no such address.')
        const out = await way[2](way[1].exec(url.pathname), url.searchParams, req); if (out?.keep) heads['Cache-Control'] = `public, max-age=${out.keep}`
        if (out === null) return void res.writeHead(204, heads).end(); if (Buffer.isBuffer(out)) return void await send(200, out, out.type ?? 'application/octet-stream', out.same)
        return void await send(200, JSON.stringify(out), KINDS['.json'])
      }
      if (method !== 'GET') throw no(405, 'Only GET works here.')
      const path = normalize(decodeURIComponent(url.pathname)); if (path.includes('\0') || path.split('/').some(p => p.startsWith('.'))) throw no(404, 'There is no such page.')
      const page = await giving.page(path); if (page) { Object.assign(heads, page.heads); return void await send(200, page.body, page.type) }
      const name = { '/': '/index.html', '/better': '/better.html' }[path] ?? path, type = KINDS[extname(name)] ?? 'application/octet-stream', file = await sending.file(name, type, accept); if (!file) throw no(404, path === '/' || path === '/better' ? 'The page is not built yet. Run: npm run build' : 'There is no such page.')
      heads['Cache-Control'] = keeps(name, type); heads.ETag = file.tag; if (req.headers['if-none-match'] === file.tag) return void res.writeHead(304, heads).end()
      answer(200, type, file)
    } catch (e) { if (!e.status) console.error(e); if (!res.headersSent) await send(e.status ?? 502, JSON.stringify({ error: e.status ? e.message : 'The land could not be made just now. Try again.' }), KINDS['.json']); else res.destroy() }
  })
  server.on('upgrade', live.up)
  return new Promise((ok, bad) => server.once('error', bad).listen(port, host, () => ok({ port: server.address().port, squares, close: () => live.close().then(() => new Promise(f => { server.closeAllConnections(); server.close(() => { weather.close(); giving.close(); mcp.close(); shared.close(); commons.close(); squares.close(); f() }) })) })))
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { for (const f of ['.env', '../.env']) try { process.loadEnvFile(join(HERE, f)) } catch (e) { if (e.code !== 'ENOENT') throw e }; const s = await serve({ port: +(process.env.PORT ?? 8787), ...process.env.OPEN_TO_WIFI === '1' && { host: '0.0.0.0' } }); console.log(`Real Earth: http://localhost:${s.port}`)
  if (process.env.OPEN_TO_WIFI === '1') console.log(`Open for every device in this network: http://${homeAddress() ?? '(no network found)'}:${s.port}`)
  // The clouds of the world come from far away and can need half a minute. So they are fetched before somebody waits for them.
  const look = () => fetch(`http://localhost:${s.port}/api/clouds?small`).then(r => r.arrayBuffer()).catch(() => {}); look(); setInterval(look, 20 * 60e3).unref() }
