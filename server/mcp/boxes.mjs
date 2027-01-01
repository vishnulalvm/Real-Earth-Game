// What the AIs of the visitors made and no page has fetched yet, one box for each link. In memory only: nothing of it is written down, and after a day it is gone. Of a link only its hash is known.
import { createHash, randomBytes } from 'node:crypto'
import { ALL, ENDED, KEEP, LINKS, OVER, PICTURE, THINGS, TICKET, WAITING, no } from './limits.mjs'

const hash = v => createHash('sha256').update(v).digest('hex')
export const isKey = v => typeof v === 'string' && /^[\w-]{32}$/.test(v)
const weight = t => (t.glb?.length ?? 0) + (t.picture?.length ?? 0) + (t.small?.length ?? 0) + (t.size ?? 0)

export function openBoxes({ now = Date.now } = {}) {
  const boxes = new Map(), ended = new Map(), tickets = new Map(); let all = 0
  const drop = (b, id) => { const t = b.things.get(id); if (t) { all -= weight(t); b.things.delete(id) } }
  /// Changes a thing and keeps the sum of all bytes right.
  const set = (t, change) => { all -= weight(t); Object.assign(t, change); all += weight(t) }
  function tidy() {
    const t = now(); for (const [k, at] of ended) if (at < t - OVER || ended.size > ENDED) ended.delete(k); else break
    for (const [k, v] of tickets) if (v.until < t) tickets.delete(k)
    for (const [k, b] of boxes) { for (const [id, o] of b.things) { if (o.at < t - KEEP) drop(b, id); else if (o.picture && o.at < t - PICTURE) set(o, { picture: null }) } for (const [id, at] of b.gone) if (at < t - KEEP) b.gone.delete(id); if (!b.things.size && !b.gone.size && Math.max(b.seen, b.used) < t - KEEP) boxes.delete(k) }
  }
  const clock = setInterval(tidy, 60e3); clock.unref()
  /// The box of a link. The key itself is never kept: it is looked up by its hash, so the time that takes tells nothing about it. Null when the link is over.
  function open(key) {
    const k = hash(key); if (ended.has(k)) return null; let b = boxes.get(k); if (b) return b
    if (boxes.size >= LINKS) { tidy(); for (const [o, v] of boxes) { if (boxes.size < LINKS) break; if (!v.things.size) boxes.delete(o) } if (boxes.size >= LINKS) throw no('Too many people make things just now. Please try again later.', 503) }
    b = { id: k, things: new Map(), gone: new Map(), seen: 0, used: 0, who: null, last: null }; boxes.set(k, b); return b
  }
  /// A short name that an AI can say again, and that no other thing of this link has.
  const nameOf = (b, name) => { const s = name.normalize('NFKD').toLowerCase().replace(/[^a-z\d]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24) || 'thing'; for (;;) { const id = `${s}-${randomBytes(3).toString('hex').slice(0, 4)}`; if (!b.things.has(id)) return id } }
  return {
    open, hash,
    /// Keeps what was made. `id` missing: it is new.
    put(b, { id, raw, name, what, facts, glb, small, picture = null }) {
      // While it was built the visitor may have ended the link.
      if (boxes.get(b.id) !== b) throw no('This link is over. The player has made a new one in the game.', 404)
      const old = id && b.things.get(id), size = raw ? JSON.stringify(raw).length * 2 : 0, waits = [...b.things.values()].reduce((s, t) => s + (t === old ? 0 : t.glb?.length ?? 0), 0); if (!old && b.things.size >= THINGS) throw no(`There are ${THINGS} things from this link already. Take one out with remove_asset, or wait: each is forgotten a day after its last change. It stays in the game.`, 429)
      if (waits + glb.length > WAITING) throw no('So much is waiting for the game already. The player has to open the game first, so that it can take it.', 429); if (all + glb.length + size > ALL) { tidy(); if (all + glb.length + size > ALL) throw no('The server has no room for more things just now. Please try again later.', 503) }
      const t = old || { id: nameOf(b, name), rev: 0, at: 0 }; if (!old) b.things.set(t.id, t); set(t, { raw: raw ?? null, name, what, facts, glb, small, picture, size, rev: t.rev + 1, at: now(), had: false }); b.last = t.id; return t
    },
    remove(b, id) { const t = b.things.get(id); if (!t) return null; drop(b, id); b.gone.set(id, now()); return t },
    /// The page has them: the files go. The recipe stays, so that the AI can change the thing.
    had(b, things, gone) { for (const [id, rev] of things) { const t = b.things.get(id); if (t && t.rev === rev) set(t, { glb: null, small: null, had: true }) } for (const id of gone) b.gone.delete(id) },
    end(key) { const k = hash(key), b = boxes.get(k); if (b) for (const id of [...b.things.keys()]) drop(b, id); boxes.delete(k); for (const [t, v] of tickets) if (v.box === k) tickets.delete(t); ended.delete(k); ended.set(k, now()) },
    /// An address for one file. It says nothing about the link to which it belongs.
    ticket(b, how) { let mine = 0; for (const v of tickets.values()) if (v.box === b.id) mine++; if (mine >= 10) throw no('Ten addresses for uploading are open already. Use one of them, or wait half an hour.', 429); const t = randomBytes(24).toString('base64url'); tickets.set(t, { box: b.id, how, until: now() + TICKET }); return t },
    /// Who comes with a ticket: {box, how}, or null. It is used up only when `done` is called, so a file with a mistake can be sent again.
    redeem(t) { const v = tickets.get(t), b = v && v.until >= now() && boxes.get(v.box); return b ? { box: b, how: v.how, done: () => tickets.delete(t) } : null },
    tidy, get bytes() { return all }, get size() { return boxes.size }, close() { clearInterval(clock); boxes.clear(); tickets.clear(); ended.clear() },
  }
}
