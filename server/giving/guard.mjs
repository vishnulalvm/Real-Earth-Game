// Who may do what, and how often. Nothing about a visitor is written down: ../visitors.mjs keeps addresses in memory only, for counting.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { gate } from '../visitors.mjs'
import { no, RATE } from './limits.mjs'

export const hash = v => createHash('sha256').update(v).digest('hex')
export const newSecret = () => randomBytes(24).toString('base64url')
export const isSecret = v => typeof v === 'string' && /^[\w-]{32}$/.test(v)

const LOCAL = /^(127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/, HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/i
const PASSED = ['forwarded', 'x-forwarded-for', 'x-forwarded-host', 'x-forwarded-proto', 'x-real-ip', 'via', 'cf-connecting-ip']
/// True for a program or page on this machine itself. A proxy on this machine comes from the same address, and a foreign page can reach it through the owner's browser: neither may count.
export const fromHere = req => LOCAL.test(req.socket.remoteAddress ?? '') && HOST.test(req.headers.host ?? '') && !PASSED.some(h => h in req.headers) && req.httpVersion !== '1.0' && process.env.TRUST_PROXY !== '1'

/// Requests that change something are taken only from our own pages, or from a program that is no browser.
export function sameSite(req) {
  const { origin, host } = req.headers, site = req.headers['sec-fetch-site']
  let from = host; if (origin) try { from = new URL(origin).host } catch { from = null }
  if (from !== host || site && site !== 'same-origin' && site !== 'none') throw no('This can only be sent from the page of the game itself.', 403)
}

export function openGuard({ token = process.env.EARTH_OWNER_TOKEN ?? '', now = Date.now, rate = {} } = {}) {
  token = token.trim(); const key = token.length >= 20 ? Buffer.from(hash(token)) : null, gates = Object.fromEntries(Object.entries({ ...RATE, ...rate }).map(([k, [most, ms]]) => [k, [gate(most, { ms, now }), ms]]))
  if (token && !key) console.error('EARTH_OWNER_TOKEN is shorter than 20 characters, so it is not used. Only this machine itself can review gifts.')
  /// Counts this visitor, or refuses when it is too much.
  function count(what, req) { const [open, ms] = gates[what]; if (!open(req)) throw no(`That was a lot in a short time. Please go on in ${ms > 60e3 ? 'an hour' : 'a minute'}.`, 429) }
  /// Passes when the owner asks, else it is an error.
  function owner(req) {
    if (!key) { if (!fromHere(req)) throw no('Only the owner of this server can do that, on the machine of the server itself.', 401); return }
    count('tries', req); const said = /^Bearer (.{1,400})$/.exec(req.headers.authorization ?? '')?.[1]; if (!said) throw no('Only the owner of this server can do that. Give the token.', 401)
    // Both sides are hashed first, so that neither the time nor the length tells anything about the token.
    if (!timingSafeEqual(Buffer.from(hash(said.trim())), key)) throw no('This is not the token of the owner.', 401)
  }
  return { count, owner, isOwner: req => { try { owner(req); return true } catch { return false } }, token: !!key }
}

/// The body of a request, never more than `most` bytes. What is too long is not read to its end.
export async function body(req, most) {
  const drop = () => { req.pause(); setTimeout(() => req.destroy(), 1500).unref() }, large = () => { drop(); return no(`The file is too large. At most ${most >= 1 << 20 ? `${Math.floor(most / (1 << 20))} MB` : `${most >> 10} KB`} are possible here. Cut it into parts.`, 413) }
  if (req.headers['content-encoding'] && req.headers['content-encoding'] !== 'identity') { drop(); throw no('Send the file as it is, not packed.', 415) }
  if (+req.headers['content-length'] > most) throw large()
  const parts = []; let n = 0
  try { for await (const p of req.iterator({ destroyOnReturn: false })) { n += p.length; if (n > most) throw large(); parts.push(p) } } catch (e) { if (e.status) throw e; throw no('The file did not arrive completely. Please send it again.') }
  return Buffer.concat(parts, n)
}
export async function json(req, most = 8 << 10) { const b = await body(req, most); try { const v = JSON.parse(b); if (v && typeof v === 'object' && !Array.isArray(v)) return v } catch { /* said below */ } throw no('This is not the form that was expected.') }
