/**
 * What the visitor keeps on the server, and what stands in the world for everybody: the key of this browser, and one function for each way. The forms are in contract.txt under THINGS IN THE WORLD, SHOPS AND BILLBOARDS and AVATARS.
 * The key is the only proof of whose a thing is. It stays in this browser and goes to the server only in a header.
 * Everything that comes is read with care: what is not whole is left out.
 */
import type { Place } from '../world/geo'
import { readLife, type Life } from './life'
import type { Rider } from './shelf'

/** What people read who stand before a thing. `to`: where the shop stands that a billboard tells about. */
export interface Card { title: string; about: string; offer: string; hours: string; phone: string; link: string; to: CardGoal | null }
export interface CardGoal extends Place { spot: string; name: string }
/** A place of a thing. `lift`: metres over the ground. `low`: under a bridge, not on it. `hides`: the plain house of the map goes away. `private`: only its owner sees it; when it is missing it stays as it was, and a new one is for everybody. */
export interface Stand extends Place { turn: number; lift: number; low: boolean; hides: boolean; private?: boolean }
export interface NearThing { rev: number; name: string; what: string; wide: number; high: number; size: Three; triangles: number; bytes: number; rider: Rider | null; /** One can walk into it. */ inside: boolean; /** What it can do: be driven, live, be held. null: it only stands there. */ life: Life | null; card: Card | null }
export interface NearSpot extends Stand { id: string; thing: string; mine: boolean }
export interface Near { n: number; /** One is the owner of the server. */ owner: boolean; things: Map<string, NearThing>; spots: NearSpot[] }
export interface Seen { came: number; called: number; link: number; way: number }
export interface Sign { name: string; wide: number; high: number; has: boolean }
/** Something out of one's own library. */
export interface Kept { id: string; short: string; kind: 'thing' | 'avatar'; rev: number; name: string; what: string; wide: number; high: number; small: string | null; rider: Rider | null; life: Life | null; bytes: number; card: Card | null; signs: Sign[]; spots: (Stand & { id: string; seen: Seen })[] }
export type Did = keyof Seen
type Three = [number, number, number]

const KEPT = 'my-key', KEY = /^[\w-]{32}$/, ID = /^[\w-]{16}$/
export const isId = (v: unknown): v is string => typeof v === 'string' && ID.test(v)
export function newKey(): string { let s = ''; for (const b of crypto.getRandomValues(new Uint8Array(24))) s += String.fromCharCode(b); return btoa(s).replaceAll('+', '-').replaceAll('/', '_') }

let known: string | null = null
/** The key of this browser, or null while there is none. */
export function myKey(): string | null { if (known) return known; try { const k = localStorage.getItem(KEPT); if (k && KEY.test(k)) known = k } catch { /* a private window */ } return known }
/** The key, made now when there is none: from here on the visitor is somebody on the server. In a private window it is good for this visit. */
export function haveKey(): string { const k = myKey() ?? (known = newKey()); saveKey(); return k }
/** Writes it again after everything else was forgotten: without it nobody could ever take away what this visitor put into the world. */
export function saveKey(): void { if (known) try { localStorage.setItem(KEPT, known) } catch { /* as above */ } }

// ---- Reading
type Raw = Record<string, unknown>
const isRaw = (v: unknown): v is Raw => !!v && typeof v === 'object' && !Array.isArray(v), number = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && v >= lo && v <= hi
const list = (v: unknown): Raw[] => (Array.isArray(v) ? v.filter(isRaw) : []), words = (v: unknown, most: number): string => (typeof v === 'string' ? v.slice(0, most) : '')
const three = (v: unknown, most: number): Three | null => (Array.isArray(v) && v.length === 3 && v.every((n) => number(n, -most, most)) ? [v[0], v[1], v[2]] : null)
const rider = (v: unknown): Rider | null => (isRaw(v) && number(v.seat, 0.3, 1.6) ? { seat: v.seat, hands: three(v.hands, 3), feet: three(v.feet, 3) } : null)
/** Only an address that begins with https, without a name or password in it. What the visitor sees on the button is where it goes. */
export function safeLink(v: unknown): string { if (typeof v !== 'string' || v.length > 300) return ''; try { const u = new URL(v); return u.protocol === 'https:' && !u.username && !u.password && u.hostname.includes('.') ? u.href : '' } catch { return '' } }
/** The number that a phone calls, or "" when it is none. */
export const safePhone = (v: string): string => { const n = v.replace(/[^\d+]/g, ''); return /^\+?\d{3,15}$/.test(n) ? n : '' }
const place = (o: Raw): Place | null => (number(o.lat, -85, 85) && number(o.lon, -180, 180) ? { lat: o.lat, lon: o.lon } : null)
export function readCard(v: unknown): Card | null {
  if (!isRaw(v)) return null; const at = isRaw(v.to) && isId(v.to.spot) ? place(v.to) : null
  const c: Card = { title: words(v.title, 80), about: words(v.about, 400), offer: words(v.offer, 160), hours: words(v.hours, 120), phone: words(v.phone, 30), link: safeLink(v.link), to: at && { ...at, spot: (v.to as Raw).spot as string, name: words((v.to as Raw).name, 80) } }
  return c.title || c.about || c.offer || c.hours || c.phone || c.link || c.to ? c : null
}
const stand = (o: Raw): Stand | null => { const p = place(o); return p && number(o.turn, -1e6, 1e6) ? { ...p, turn: o.turn, lift: number(o.lift, -10, 60) ? o.lift : 0, low: o.low === true, hides: o.hides === true, private: o.private === true } : null }
const rev = (v: unknown): v is number => Number.isInteger(v) && (v as number) > 0
export function readNear(raw: unknown): Near | null {
  if (!isRaw(raw) || !number(raw.n, 0, 1e15)) return null; const things = new Map<string, NearThing>()
  for (const [id, t] of Object.entries(isRaw(raw.things) ? raw.things : {})) {
    if (!isId(id) || !isRaw(t) || !rev(t.rev) || !number(t.wide, 0.05, 60) || !number(t.high, 0.05, 60)) continue; const size = three(t.size, 200)
    things.set(id, { rev: t.rev, name: words(t.name, 40), what: words(t.what, 20), wide: t.wide, high: t.high, size: size?.every((v) => v > 0) ? size : [t.wide, t.high, t.wide], triangles: number(t.triangles, 1, 1e7) ? t.triangles : 1e5, bytes: number(t.bytes, 1, 1e9) ? t.bytes : 0, rider: rider(t.rider), life: readLife(t.life), inside: t.inside === true, card: readCard(t.card) })
  }
  return { n: raw.n, owner: raw.owner === true, things, spots: list(raw.spots).flatMap((s) => { const at = stand(s); return at && isId(s.id) && isId(s.thing) && things.has(s.thing) ? [{ ...at, id: s.id, thing: s.thing, mine: s.mine === true }] : [] }) }
}
const count = (v: unknown): number => (number(v, 0, 1e9) ? Math.round(v) : 0)
export function readMine(raw: unknown): Kept[] {
  return list(isRaw(raw) ? raw.things : null).flatMap((t) => {
    if (!isId(t.id) || (t.kind !== 'thing' && t.kind !== 'avatar') || !rev(t.rev) || typeof t.name !== 'string') return []
    return [{ id: t.id, short: words(t.short, 40), kind: t.kind, rev: t.rev, name: words(t.name, 40), what: words(t.what, 20), wide: number(t.wide, 0.05, 60) ? t.wide : 1, high: number(t.high, 0.05, 60) ? t.high : 1, small: typeof t.small === 'string' && t.small.startsWith('data:image/png;base64,') ? t.small : null, rider: rider(t.rider), life: readLife(t.life), bytes: count(t.bytes), card: readCard(t.card),
      signs: list(t.signs).flatMap((s) => (typeof s.name === 'string' && number(s.wide, 0.01, 60) && number(s.high, 0.01, 60) ? [{ name: s.name.slice(0, 40), wide: s.wide, high: s.high, has: s.has === true }] : [])),
      spots: list(t.spots).flatMap((s) => { const at = stand(s), n = isRaw(s.seen) ? s.seen : {}; return at && isId(s.id) ? [{ ...at, id: s.id, seen: { came: count(n.came), called: count(n.called), link: count(n.link), way: count(n.way) } }] : [] }) }]
  })
}

// ---- The ways
/** The server said no, in its own words. 0: it did not answer. */
export class Refused extends Error { readonly status: number; constructor(say: string, status: number) { super(say); this.status = status } }
export const SILENT = 'The server does not answer. Please try again.'
interface How { body?: BodyInit; json?: unknown; /** Without a key nobody is told who asks. 'may' says too that one is the owner of the server, when the page /give knows that in this tab. */ key?: 'must' | 'may' | 'no'; seconds?: number }
const owner = (): string | null => { try { return sessionStorage.getItem('real-earth-owner') } catch { return null } }
async function ask(path: string, { body, json, key = 'must', seconds = 20 }: How = {}): Promise<Response> {
  const k = key === 'must' ? haveKey() : key === 'may' ? myKey() : null, token = key === 'may' ? owner() : null, sends = body !== undefined || json !== undefined; let r: Response
  try { r = await fetch(path, { method: sends ? 'POST' : 'GET', headers: { ...(k && { 'My-Key': k }), ...(token && { Authorization: `Bearer ${token}` }), ...(json !== undefined && { 'Content-Type': 'application/json' }) }, ...(sends && { body: json !== undefined ? JSON.stringify(json) : body }), credentials: 'omit', signal: AbortSignal.timeout(seconds * 1000) }) } catch { throw new Refused(SILENT, 0) }
  if (r.ok) return r; let say = 'The server could not do that. Please try again.'; try { const e = ((await r.json()) as { error?: unknown }).error; if (typeof e === 'string' && e) say = e.slice(0, 300) } catch { /* then the plain words */ } throw new Refused(say, r.status)
}
const told = async (r: Promise<Response>): Promise<Raw> => { const v: unknown = await (await r).json(); return isRaw(v) ? v : {} }
export interface Upload { name: string; what: string; /** Metres of its longest side on the ground. */ wide: number; /** To which side it looks in the file. */ front: '-z' | '+z' | '+x' | '-x' }
export const mine = {
  /** All that stands in the square X, Y and the eight around it. null: nothing changed since `have`. */
  async near(x: number, y: number, have: number | null): Promise<Near | null> { const r = await ask(`/api/things/near/15/${x}/${y}${have === null ? '' : `?have=${have}`}`, { key: 'may' }); if (r.status === 204) return null; const n = readNear(await r.json()); if (!n) throw new Refused(SILENT, 0); return n },
  file: async (id: string, at: number): Promise<ArrayBuffer> => (await ask(`/api/things/file/${id}?rev=${at}`, { key: 'no', seconds: 180 })).arrayBuffer(),
  /** One's own library. Empty, and nothing is asked, while this browser has no key. */
  async all(): Promise<Kept[]> { return myKey() ? readMine(await (await ask('/api/things/mine')).json()) : [] },
  async upload(file: Blob, u: Upload): Promise<{ id: string; rev: number }> { const r = await told(ask(`/api/things?${new URLSearchParams({ name: u.name, what: u.what, wide: String(u.wide), front: u.front, made: 'yes' })}`, { body: file, seconds: 300 })); if (!isId(r.id)) throw new Refused(SILENT, 0); return { id: r.id, rev: rev(r.rev) ? r.rev : 1 } },
  /** A new place for a thing, or with `spot` another one for the same. Gives the id of the place. */
  async put(what: { thing: string } | { spot: string }, at: Stand): Promise<string> { const { lat, lon, turn, lift, low, hides } = at, r = await told(ask('/api/things/put', { json: { ...what, lat, lon, turn, lift, low, hides, ...(at.private !== undefined && { private: at.private }) } })); if (!isId(r.spot)) throw new Refused(SILENT, 0); return r.spot },
  away: async (spot: string): Promise<void> => { await ask('/api/things/away', { json: { spot }, key: 'may' }) },
  drop: async (thing: string): Promise<void> => { await ask('/api/things/delete', { json: { thing } }) },
  card: async (thing: string, card: (Omit<Card, 'to'> & { to: string | null }) | null): Promise<void> => { await ask('/api/things/card', { json: { thing, card } }) },
  /** null takes the picture off the sign again. */
  picture: async (thing: string, sign: string, file: Blob | null): Promise<void> => { await ask(`/api/things/picture?${new URLSearchParams({ thing, sign, may: 'yes' })}`, { body: file ?? '', seconds: 120 }) },
  /** For the owner of the thing: how many came. Nobody has to wait for it, and nobody hears when it fails. */
  seen(spot: string, did: Did): void { void ask('/api/things/seen', { json: { spot, did }, key: 'no' }).catch(() => {}) },
  /** What belongs to the code of an avatar on the server. null: it was deleted. */
  async avatar(code: string): Promise<{ look: unknown; name: string; worn: boolean } | null> { try { const r = await told(ask(`/api/avatar/${code}`, { key: 'no' })); return { look: r.look, name: words(r.name, 40), worn: r.worn === true } } catch (e) { if (e instanceof Refused && e.status === 404) return null; throw e } },
  worn: async (code: string): Promise<ArrayBuffer> => (await ask(`/api/avatar/${code}/worn`, { key: 'no', seconds: 60 })).arrayBuffer(),
}
export type Mine = typeof mine
