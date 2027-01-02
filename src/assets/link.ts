/**
 * The link for the visitor's own AI. What the AI makes waits on our server until this page fetches it and keeps it in "My assets". The forms and the times are in contract.txt under AI.
 * The link is a key: whoever has it can put things here. So it stays in this browser, goes to the server only in a header, and never into the address of a page.
 */
import { useSyncExternalStore } from 'react'
import { isCode } from '../person/avatar'
import { haveKey, isId, newKey } from './mine'
import type { Arrival, AssetShelf, Rider } from './shelf'

export { newKey }

/** `used`: when an AI used it last, by the clock of this computer. */
export interface LinkShown { link: string | null; used: number | null; who: string | null; /** The server does not answer. */ lost: boolean; /** There is no room for what came. */ full: boolean }
/** Something that waits on the server. */
interface Waits { id: string; rev: number; /** Its id in the library of the server, when it is there. */ lib: string | null; name: string; what: string; wide: number; high: number; small: string | null; rider: Rider | null; bytes: number }
export type Came = { id: string; name: string; how: 'new' | 'better' }

const KEPT = 'ai-link', KEY = /^[\w-]{32}$/, ID = /^[a-z\d-]{1,40}$/, SOON = 3000, STANDING = 15_000, SELDOM = 60_000, MINUTE = 60_000
/** The own things that an AI made have this before the name that the server gave. */
export const MADE = 'ai-'

/** What the server says is waiting. What is not whole is left out. */
export function readWaits(raw: unknown): { used: number | null; who: string | null; things: Waits[]; gone: string[]; /** An avatar that the AI wants one to put on. */ wear: string | null; /** Another number: something changed in the world. */ world: number } {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, length = (v: unknown): v is number => typeof v === 'number' && v >= 0.05 && v <= 60
  const things = (Array.isArray(o.things) ? o.things : []).flatMap((t: Waits | null) => (t && typeof t === 'object' && ID.test(t.id) && Number.isInteger(t.rev) && typeof t.name === 'string' && t.name && typeof t.what === 'string' && length(t.wide) && length(t.high) && t.bytes > 20 ? [{ id: t.id, rev: t.rev, lib: isId(t.lib) ? t.lib : null, name: t.name.slice(0, 40), what: t.what, wide: t.wide, high: t.high, small: typeof t.small === 'string' && t.small.startsWith('data:image/png;base64,') ? t.small : null, rider: t.rider ?? null, bytes: t.bytes }] : []))
  return { used: typeof o.used === 'number' && o.used >= 0 ? o.used : null, who: typeof o.who === 'string' && o.who ? o.who.slice(0, 30) : null, things, gone: (Array.isArray(o.gone) ? o.gone : []).filter((g): g is string => typeof g === 'string' && ID.test(g)), wear: isCode(o.wear) ? o.wear : null, world: typeof o.world === 'number' ? o.world : 0 }
}
/** A whole GLB: its first word, its version, and as long as it says itself. */
export const isGlb = (b: ArrayBuffer): boolean => { const v = new DataView(b); return b.byteLength > 20 && v.getUint32(0, true) === 0x46546c67 && v.getUint32(4, true) === 2 && v.getUint32(8, true) === b.byteLength }

let state: LinkShown = { link: null, used: null, who: null, lost: false, full: false }, key: string | null = null
const listeners = new Set<() => void>(), set = (change: Partial<LinkShown>) => { if (Object.entries(change).every(([k, v]) => state[k as keyof LinkShown] === v)) return; state = { ...state, ...change }; for (const l of listeners) l() }
/** What the panel shows. */
export const useLink = (): LinkShown => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l) } }, () => state)

let shelf: AssetShelf | null = null, tell: (came: Came[]) => void = () => {}, trouble: () => void = () => {}, where: () => { lat: number; lon: number; heading: number } | null = () => null, wear: ((code: string) => void) | null = null, changed: () => void = () => {}, world: number | null = null
/** How many look at "My assets" just now, until when it is asked often, what could not be kept, and what is here although the server may not know it yet. */
let watched = 0, until = 0, clock = 0, asking = false, again = false, misses = 0; const stuck = new Set<string>(), here = new Set<string>()
/** Only while one stands on the ground: so the AI knows what "here" is. */
const standing = (): Record<string, string> => { const p = where(); return p ? { 'AI-Here': `${p.lat.toFixed(6)},${p.lon.toFixed(6)},${Math.round(((p.heading % 360) + 360) % 360)}` } : {} }
const ask = (path: string, k: string, body?: unknown, seconds = 20) => fetch(`/api/ai${path}`, { headers: { 'AI-Key': k, 'My-Key': haveKey(), ...(path === '' && standing()), ...(body !== undefined && { 'Content-Type': 'application/json' }) }, ...(body !== undefined && { method: 'POST', body: JSON.stringify(body) }), cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(seconds * 1000) })
function use(k: string | null): void { key = k; world = null; stuck.clear(); here.clear(); misses = 0; set({ link: k && `${location.origin}/mcp/${k}`, used: null, who: null, lost: false, full: false }) }
function plan(): void {
  clearTimeout(clock); if (!key || !shelf || document.hidden) return
  const pace = watched || Date.now() < until ? SOON : where() ? STANDING : SELDOM; clock = window.setTimeout(() => void look(), Math.min(pace * 2 ** Math.min(misses, 5), Math.max(pace, SELDOM)))
}
/** Asks the server once, and takes in what is there. */
async function look(): Promise<void> {
  if (!key || !shelf || document.hidden) return; if (asking) { again = true; return } asking = true; clearTimeout(clock); const mine = key
  try {
    const r = await ask('', mine); if (key !== mine) return
    // Another window ended it.
    if (r.status === 410) { keep(null); return use(null) }
    if (!r.ok) throw new Error(String(r.status))
    const { used, who, things, gone, wear: code, world: now } = readWaits(await r.json()); if (key !== mine) return; misses = 0; set({ lost: false, who, used: used === null ? null : Date.now() - used })
    // An AI is at work just now: what it makes should be here at once.
    if (used !== null && used < 5 * MINUTE) until = Math.max(until, Date.now() + 5 * MINUTE)
    const came: Came[] = [], had: Record<string, number> = {}, out: string[] = []; let broke: unknown = null
    for (const t of things) try {
      const mark = `${t.id} ${t.rev}`; if (stuck.has(mark)) continue; if (here.has(mark)) { had[t.id] = t.rev; continue }
      const f = await ask(`/${t.id}?rev=${t.rev}`, mine, undefined, 180); if (key !== mine) return; if (f.status === 404) { again = true; continue } if (!f.ok) throw new Error(String(f.status))
      const b = await f.arrayBuffer(); if (b.byteLength !== t.bytes || !isGlb(b)) { stuck.add(mark); continue }
      const a: Arrival = { id: MADE + t.id, name: t.name, what: t.what, file: new Blob([b], { type: 'model/gltf-binary' }), small: t.small, wide: t.wide, high: t.high, rider: t.rider, lib: t.lib }, how = await shelf.put(a)
      // It stays on the server, and is tried again when "My assets" is opened.
      if (how === 'full' || how === 'no') { stuck.add(mark); set({ full: true }); trouble(); continue }
      here.add(mark); had[t.id] = t.rev; came.push({ id: a.id, name: a.name, how })
    } catch (e) { broke = e; break } // What came before that is kept.
    for (const id of gone) if (await shelf.drop(MADE + id)) out.push(id)
    if (came.length || out.length) { until = Math.max(until, Date.now() + 10 * MINUTE); if (came.length) set({ full: false }); tell(came) }
    // One who talks with the AI about their clothes sees the next change soon too.
    const dressed = code && wear ? code : null; if (dressed) { until = Math.max(until, Date.now() + 10 * MINUTE); wear!(dressed) } if (world !== null && world !== now) { until = Math.max(until, Date.now() + 10 * MINUTE); changed() } world = now
    if (Object.keys(had).length || out.length || dressed) { const ok = await ask('/had', mine, { things: had, gone: out, ...(dressed && { wear: dressed }) }); if (!ok.ok) throw new Error(String(ok.status)) }
    if (broke) throw broke
  } catch { misses++; if (key === mine) set({ lost: misses > 1 }) } finally { asking = false; if (again) { again = false; until = Math.max(until, Date.now() + SOON) } plan() }
}
const keep = (k: string | null) => { try { if (k) localStorage.setItem(KEPT, k); else localStorage.removeItem(KEPT) } catch { /* A private window: then it is good for this visit. */ } }
const end = (k: string) => { void ask('/end', k, {}).catch(() => {}) }

export const ai = {
  /** Begins when the page does. `tell`: this came, or with an empty list: something went. `trouble`: no room. */
  start(o: { shelf: AssetShelf; tell: (came: Came[]) => void; trouble: () => void; /** Where the visitor stands and looks (degrees), or null. */ where: typeof where; /** null: this page has no avatar, so the clothes wait on the server for the game. */ wear: typeof wear; /** The AI changed something in the world. */ changed: () => void }): void {
    ({ shelf, tell, trouble, where, wear, changed } = o); let old: string | null = null; try { old = localStorage.getItem(KEPT) } catch { /* fine */ } if (old && KEY.test(old)) use(old)
    document.addEventListener('visibilitychange', () => { if (document.hidden) return clearTimeout(clock); until = Math.max(until, Date.now() + 2 * MINUTE); void look() })
    addEventListener('storage', (e) => { if (e.key !== KEPT && e.key !== null) return; const k = e.key === null ? null : e.newValue; if (k === key) return; use(k && KEY.test(k) ? k : null); void look() })
    // Just come down to the ground: the AI hears of it at once, for "put it in front of me".
    let stood = false; setInterval(() => { const now = !!where(); if (now && !stood && key) void look(); stood = now }, 1000)
    void look()
  },
  /** A new link. The old one is over from this moment. */
  make(): string { const old = key, k = newKey(); use(k); keep(k); if (old) end(old); this.soon(); return state.link! },
  /** No link any more. */
  end(): void { const old = key; use(null); keep(null); clearTimeout(clock); if (old) end(old) },
  /** The visitor gives the link to an AI now, so something may come soon. */
  soon(): void { until = Date.now() + 10 * MINUTE; void look() },
  /** "My assets" is open. Gives back what to call when it is closed. */
  watch(): () => void { watched++; stuck.clear(); void look(); return () => { watched--; plan() } },
}
