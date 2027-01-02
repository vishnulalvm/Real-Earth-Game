// The way from a visitor's own AI into "My assets" and into the world. /mcp/KEY is for the AI, /mcp/file/TICKET for a finished file, /api/ai for the page. All of it is told in contract.txt under AI.
import { body, json, sameSite } from '../giving/guard.mjs'
import { MOST } from '../giving/limits.mjs'
import { gate } from '../visitors.mjs'
import { openBoxes, isKey } from './boxes.mjs'
import { INSTRUCTIONS } from './guide.mjs'
import { FILE, MESSAGE, POSTER, RATE, no } from './limits.mjs'
import { answer } from './protocol.mjs'
import { tidy } from './recipe.mjs'
import { TOOLS, openTools } from './tools.mjs'
import { openWorkshop } from './workshop.mjs'

const INFO = { name: 'real-earth', title: 'Real Earth', version: '2.2.0', description: 'Makes 3D things, shops, billboards, avatars and better places for the game Real Earth, and improves its trees and houses' }
/// The names under which the programs introduce themselves, as people know them.
const KNOWN = [[/claude[-_ ]?code/i, 'Claude Code'], [/claude|anthropic/i, 'Claude'], [/openai|chatgpt/i, 'ChatGPT'], [/cursor/i, 'Cursor'], [/gemini/i, 'Gemini'], [/copilot|visual studio code|vscode/i, 'VS Code']]
const nameOf = c => { const t = tidy(c?.title, 30) || tidy(c?.name, 30); return t && (KNOWN.find(([re]) => re.test(`${c.name} ${t}`))?.[1] ?? t) }

/// `shared`: the library and the world, from server/shared/index.mjs. `shop`: the thread that builds, when somebody else needs it too.
export function openMcp({ now = Date.now, rate = {}, time, shop = openWorkshop({ time }), shared = null, squares = null, giving = null, commons = null } = {}) {
  const boxes = openBoxes({ now }), gates = Object.fromEntries(Object.entries({ ...RATE, ...rate }).map(([k, [most, ms]]) => [k, gate(most, { ms, now })]))
  /// The same gate, for a link instead of an address.
  const often = (what, b) => gates[what]({ socket: { remoteAddress: b.id } })

  const tools = openTools({ boxes, shop, now, shared, squares, giving, commons, may: b => often('land', b) })
  /// The box of a link, with the person to whom it belongs. Null when the link is over.
  const open = key => { const b = shared?.store.isOver(boxes.hash(key)) ? null : boxes.open(key); if (b && shared) b.owner ??= shared.store.ownerOf(b.id); return b }

  /// Everything under /mcp/. The address has a secret in it: it is never written down, and no error says it.
  async function serve(req, res, path, heads) {
    const say = (status, v, more = {}) => { const b = v === null ? '' : Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)); res.writeHead(status, { ...heads, 'Cache-Control': 'no-store', ...(v !== null && { 'Content-Type': typeof v === 'string' ? 'text/plain; charset=utf-8' : 'application/json' }), 'Content-Length': b.length, ...more }).end(req.method === 'HEAD' ? undefined : b) }
    const wrong = (status, message, more) => say(status, { jsonrpc: '2.0', error: { code: -32000, message } }, more)
    try {
      const file = /^\/mcp\/file\/([\w-]{32})$/.exec(path); if (file) return await take(req, file[1], say)
      // A page of somebody else must not talk to this server through the browser of a visitor. Programs send no Origin.
      if (req.headers.origin) { let from = null; try { from = new URL(req.headers.origin).host } catch { /* then it is none of ours */ } if (!from || from !== req.headers.host) return wrong(403, 'This page may not use this address.') }
      const key = /^\/mcp\/([\w-]{32})\/?$/.exec(path)?.[1]; if (!key) return wrong(404, 'This link is not complete. Copy it again in the game: menu, My assets, Make things with your AI.')
      if (!gates.calls(req)) return wrong(429, 'That was a lot in a short time. Go on in a minute.', { 'Retry-After': '60' }); const b = open(key); if (!b) return wrong(404, 'This link is over. The player has made a new one in the game: menu, My assets, Make things with your AI.')
      if (req.method !== 'POST') return wrong(405, 'This address takes only POST, in the way of the Model Context Protocol.', { Allow: 'POST' })
      if (!/^application\/json\b/i.test(req.headers['content-type'] ?? '')) return wrong(415, 'Send application/json.'); if (req.headers.accept && !/application\/(json|\*)|\*\/\*/i.test(req.headers.accept)) return wrong(406, 'The answers here are application/json.')
      const raw = await body(req, MESSAGE); let m; try { m = JSON.parse(raw) } catch { return say(400, { jsonrpc: '2.0', error: { code: -32700, message: 'This is not JSON.' } }) }
      const where = `${/^https$/i.test(req.headers['x-forwarded-proto'] ?? '') || req.socket.encrypted ? 'https' : 'http'}://${/^[\w.:[\]-]{1,255}$/.test(req.headers.host ?? '') ? req.headers.host : 'localhost'}`
      const a = await answer({ info: INFO, instructions: INSTRUCTIONS, tools: TOOLS, has: tools.has, met(c) { b.used = now(); const n = nameOf(c); if (n) b.who = n },
        // What goes wrong in a tool is said to the AI, so that it can do it better. It is no error of the protocol.
        async call(name, q) { const bad = text => ({ content: [{ type: 'text', text }], isError: true }); b.used = now(); if (!often('link', b) || (/^(make|change|look|improve_game|add_game)/.test(name) && !often('makes', b))) return bad('That was a lot in a short time. Wait a minute, then go on.'); try { return { content: await tools.call(b, name, q, where), isError: false } } catch (e) { if (!e.status) console.error('mcp:', e.stack); return bad(e.status ? e.message : 'This could not be done just now. Try it again.') } },
      }, m, req.headers); return say(a.status, a.body)
    } catch (e) { if (!e.status) console.error('mcp:', e.stack); if (!res.headersSent) wrong(e.status ?? 500, e.status ? e.message : 'Something went wrong here. Try it again.'); else res.destroy() }
  }
  /// A finished file. The answer is read by an AI in its terminal, so it is plain text.
  async function take(req, ticket, say) {
    const line = (status, text) => say(status, `${text}\n`); try {
      if (!['PUT', 'POST'].includes(req.method)) return say(405, 'Send the GLB file with PUT: curl -T thing.glb ADDRESS\n', { Allow: 'PUT, POST' }); if (!gates.calls(req)) return line(429, 'That was a lot in a short time. Go on in a minute.')
      const t = boxes.redeem(ticket); if (!t) return line(404, 'This address is used up or too old. Call upload_asset again.'); if (req.headers.origin || (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'none')) return line(403, 'This cannot be sent from a page.'); if (!often('makes', t.box)) return line(429, 'That was a lot in a short time. Wait a minute, then go on.')
      const b = await body(req, t.how.gift ? MOST[t.how.kind] : t.how.poster ? POSTER : FILE), r = await tools.take(t, b); return line(200, r.said)
    } catch (e) { if (!e.status) console.error('mcp:', e.stack); return line(e.status ?? 500, e.status ? e.message : 'This file could not be read here.') }
  }

  // ---- For the page
  const mine = req => { sameSite(req); if (!gates.page(req)) throw no('That was a lot in a short time.', 429); const key = req.headers['ai-key']; if (!isKey(key)) throw no('The link is missing.', 401); const b = open(key); if (!b) throw no('This link is over.', 410); b.seen = now(); claim(b, req); return [b, key] }
  /// The first person who comes with a link gets it. And where that person stands now, for "here": in memory only.
  function claim(b, req) {
    const me = shared?.ownerOf(req, false); if (me && !b.owner && gates.fresh(req)) { b.owner = shared.store.bind(b.id, me); void tools.settle(b).catch(e => console.error('mcp:', e.stack)) }
    const at = /^(-?\d{1,2}(?:\.\d{1,15})?),(-?\d{1,3}(?:\.\d{1,15})?),(-?\d{1,4}(?:\.\d{1,15})?)$/.exec(req.headers['ai-here'] ?? ''); if (at && b.owner === me && Math.abs(+at[1]) <= 85 && Math.abs(+at[2]) <= 180) b.here = { lat: +at[1], lon: +at[2], heading: +at[3], at: now() }
  }
  const ID = /^[a-z\d-]{1,40}$/
  return {
    serve,
    ways: [
      ['GET', /^\/api\/ai$/, (m, q, req) => { const [b] = mine(req); return { used: b.used ? now() - b.used : null, who: b.who, wear: b.wear, world: b.world, things: [...b.things.values()].filter(t => !t.had).map(t => ({ id: t.id, rev: t.rev, lib: t.lib, name: t.name, what: t.what, wide: t.facts.wide, high: t.facts.high, small: `data:image/png;base64,${t.small.toString('base64')}`, rider: t.facts.rider, life: t.facts.life ?? null, bytes: t.glb.length })), gone: [...b.gone.keys()] } }],
      ['GET', /^\/api\/ai\/([a-z\d-]{1,40})$/, (m, q, req) => { const [b] = mine(req), t = b.things.get(m[1]); if (!t?.glb || t.rev !== +q.get('rev')) throw no('There is no such thing here any more.', 404); return Buffer.from(t.glb) }],
      ['POST', /^\/api\/ai\/had$/, async (m, q, req) => { const [b] = mine(req), v = await json(req); if (v.wear && v.wear === b.wear) b.wear = null; const things = v.things && typeof v.things === 'object' ? Object.entries(v.things).filter(([id, r]) => ID.test(id) && Number.isInteger(r)).slice(0, 100) : []; boxes.had(b, things, Array.isArray(v.gone) ? v.gone.filter(g => typeof g === 'string').slice(0, 100) : []); return null }],
      ['POST', /^\/api\/ai\/end$/, (m, q, req) => { sameSite(req); if (!gates.page(req)) throw no('That was a lot in a short time.', 429); const key = req.headers['ai-key']; if (!isKey(key)) throw no('The link is missing.', 401); boxes.end(key); shared?.store.endLink(boxes.hash(key)); return null }],
    ],
    boxes, close() { shop.close(); boxes.close() },
  }
}
