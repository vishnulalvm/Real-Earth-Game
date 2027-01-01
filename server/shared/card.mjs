// What people read who stand before a shop or a billboard. Everybody sees it, so each word is checked here, whether it comes from an AI or from the page.
import { CARD, no } from './limits.mjs'
import { tidy } from '../mcp/recipe.mjs'

/// An address that may stand on a card: https, a real name, no password in it. Null when it is none.
export function webOf(v) { let u; try { u = new URL(/^[a-z][a-z\d+.-]*:/i.test(v) ? v : `https://${v}`) } catch { return null } return u.protocol === 'https:' && !u.username && !u.password && !u.port && /^(?=.{4,253}$)([a-z\d]([a-z\d-]{0,61}[a-z\d])?\.)+[a-z][a-z\d-]{0,61}[a-z\d]$/i.test(u.hostname) ? u.href.slice(0, CARD.link) : null }
/// `old`: what stands there already; what is not named stays. `spotOf(id)`: a place where something stands, or null. Gives back the clean card, or null when nothing is left.
export function readCard(v, { old = null, spotOf = () => null } = {}) {
  if (v === null) return null; if (!v || typeof v !== 'object' || Array.isArray(v)) throw no('A card is an object with "title", "about", "offer", "hours", "phone" and "link".')
  const c = { title: '', about: '', offer: '', hours: '', phone: '', link: '', to: null, ...old }
  for (const k of ['title', 'about', 'offer', 'hours']) if (v[k] !== undefined) { if (v[k] !== null && typeof v[k] !== 'string') throw no(`"${k}" must be a text.`); c[k] = tidy(v[k] ?? '', CARD[k]) }
  if (v.phone !== undefined) { const p = String(v.phone ?? '').trim(); if (p && !/^\+?[\d ()-]{5,24}$/.test(p)) throw no('"phone" must be a number such as "+91 98765 43210".'); c.phone = p.replace(/[()]/g, '').replace(/\s+/g, ' ') }
  if (v.link !== undefined) { const l = typeof v.link === 'string' ? v.link.trim() : ''; c.link = l ? webOf(l) : ''; if (c.link === null) throw no('"link" must be the https address of a page, for example "https://www.example.com/menu".') }
  if (v.to !== undefined) { const s = v.to === null || v.to === '' ? null : spotOf(v.to); if (v.to && !s) throw no('"to" must be the id of a place where a thing stands, or null.', 404); c.to = s ? s.id : null }
  return Object.entries(c).some(([k, t]) => k !== 'to' && t) ? c : null
}
