// The small server of Real Earth: the game itself, finished squares of land, and what is known about them. The forms are in contract.txt.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { join, normalize, extname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzip as zip } from 'node:zlib'
import { promisify } from 'node:util'
import { openSquares } from './squares.mjs'
import { openSources } from './sources/index.mjs'
import { openWeather } from './weather.mjs'
import { openGiving } from './giving.mjs'
import { farWays } from './far.mjs'

const gzip = promisify(zip), HERE = fileURLToPath(new URL('.', import.meta.url))
const KINDS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ttf': 'font/ttf' }
export const no = (status, why) => Object.assign(Error(why), { status })

export function serve({ root = join(HERE, '../store'), game = process.env.GAME ?? join(HERE, '../dist'), start = { lat: 10.77, lon: 76.74 }, sources, google, gifts, port = 8787, host = '127.0.0.1' } = {}) {
  let giving; const squares = openSquares(root, { sources, given: (x, y) => giving.blocks(x, y) }), known = openSources({ google }), weather = openWeather({ root, stations: async (lat, lon) => giving.stations?.(lat, lon) ?? [] })
  giving = openGiving({ root, squares, ...gifts })
  const ways = [
    ['GET', /^\/api\/world$/, () => ({ start, ...known.world })],
    ['GET', /^\/api\/square\/15\/(\d{1,5})\/(\d{1,5})$/, async (m, q, req) => { if (q.has('gift')) return giving.preview(+m[1], +m[2], q.get('gift'), req); const s = await squares.get(+m[1], +m[2]); return +q.get('have') === s.version ? null : await squares.bytes(s) }],
    ['GET', /^\/api\/changes$/, (m, q) => squares.since(Math.max(0, Math.floor(+q.get('since')) || 0))],
    ...farWays(root, squares.sources), ...known.ways, ...weather.ways, ...giving.ways,
  ]
  const server = createServer(async (req, res) => {
    // Shared memory for the threads of the game needs the first two.
    const heads = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' }
    const send = async (status, body, type) => { let b = Buffer.from(body); if (/gzip/.test(req.headers['accept-encoding'] ?? '') && b.length > 1000 && !/image|font|model/.test(type)) { b = await gzip(b); heads['Content-Encoding'] = 'gzip' } res.writeHead(status, { ...heads, 'Content-Type': type, 'Content-Length': b.length }).end(req.method === 'HEAD' ? undefined : b) }
    try {
      const url = new URL(req.url, 'http://x'), method = req.method === 'HEAD' ? 'GET' : req.method
      if (url.pathname.startsWith('/api/')) {
        heads['Cache-Control'] = 'no-store'
        const way = ways.find(w => w[0] === method && w[1].test(url.pathname)); if (!way) throw no(404, 'There is no such address.')
        const out = await way[2](way[1].exec(url.pathname), url.searchParams, req); if (out?.keep) heads['Cache-Control'] = `public, max-age=${out.keep}`
        if (out === null) return void res.writeHead(204, heads).end(); if (Buffer.isBuffer(out)) return void await send(200, out, out.type ?? 'application/octet-stream')
        return void await send(200, JSON.stringify(out), KINDS['.json'])
      }
      if (method !== 'GET') throw no(405, 'Only GET works here.')
      const path = normalize(decodeURIComponent(url.pathname)); if (path.includes('\0') || path.split('/').some(p => p.startsWith('.'))) throw no(404, 'There is no such page.')
      const page = await giving.page(path); if (page) { Object.assign(heads, page.heads); return void await send(200, page.body, page.type) }
      const body = await readFile(join(game, path === '/' ? 'index.html' : path)).catch(() => { throw no(404, path === '/' ? 'The page is not built yet. Run: npm run build' : 'There is no such page.') }); const kind = KINDS[extname(path === '/' ? '.html' : path)] ?? 'application/octet-stream'
      heads['Cache-Control'] = 'no-cache'; await send(200, body, path === '/' ? KINDS['.html'] : kind)
    } catch (e) { if (!e.status) console.error(e); if (!res.headersSent) await send(e.status ?? 502, JSON.stringify({ error: e.status ? e.message : 'The land could not be made just now. Try again.' }), KINDS['.json']); else res.destroy() }
  })
  return new Promise((ok, bad) => server.once('error', bad).listen(port, host, () => ok({ port: server.address().port, squares, close: () => new Promise(f => { server.closeAllConnections(); server.close(() => { weather.close(); giving.close(); squares.close(); f() }) }) })))
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { try { process.loadEnvFile(join(HERE, '.env')) } catch (e) { if (e.code !== 'ENOENT') throw e }; const s = await serve({ port: +(process.env.PORT ?? 8787) }); console.log(`Real Earth: http://localhost:${s.port}`) }
