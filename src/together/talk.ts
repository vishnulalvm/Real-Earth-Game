/** The live connection to everybody who is near. When it breaks it comes back by itself. It knows nothing of pictures. */
import { isCode } from '../person/avatar'
import { readAll, readHas, readHit, type Has, type Hit, type Where } from './wire'

/** Where somebody left the jeep: on the map tiles, metres over the sea, radians. */
export type Parked = [x: number, y: number, high: number, heading: number]
/** `look`: the code of how one looks, see avatar.ts. null: as everybody who chose nothing. `drives`, `holds`: what of the things in the world, or of one's own, one sits on or has in the hand. */
export interface Card { name: string; parked: Parked | null; look: string | null; drives?: Has | null; holds?: Has | null }
/** Somebody sits on a seat of `with`: the number of who drives, 'you' for the visitor, null for somebody whom this page does not know. The seats are in person/seats.ts, the first one is 1. */
export interface Ride { with: number | 'you' | null; seat: number }
/** `id`: only this page uses it for them. `colour`: everybody sees the same one. `friend`: in the same room. */
export interface Someone extends Card { id: number; colour: number; friend: boolean; ride: Ride | null }
/** 'lost': it is tried again. 'refused': it is not. */
export type State = 'joining' | 'in' | 'lost' | 'refused'
export interface Hear {
  state: (s: State) => void
  /** Everybody who is there, from anew. `you`: one's own colour. */
  all: (you: number, people: Someone[]) => void
  came: (p: Someone) => void; is: (p: Someone) => void; gone: (id: number) => void
  where: (id: number, w: Where) => void
  said: (id: number, text: string, end: boolean) => void
  /** Whether there was a place in the room of the friends. One is among the people who are near in any case. */
  room: (in_: boolean) => void
  /** One sits on a seat of somebody, by their number. null: there was none, or the ride is over. */
  ride?: (r: { with: number; seat: number } | null) => void
  /** Where living things are that the page of somebody moves. Each row is read by life.ts. */
  beasts?: (id: number, rows: unknown[]) => void
  /** Somebody shot, or a hunter on their page bit. */
  hit?: (id: number, h: Hit) => void
}
export interface Talk { card: (c: Card) => void; room: (key: string | null) => void; where: (b: Uint8Array<ArrayBuffer>) => void; /** What one is saying, as it grows. */ say: (text: string, end: boolean) => void; /** Wants a seat of somebody, or gets out. False: there is no connection. */ ride: (id: number | null) => boolean; /** Living things, as life.ts writes them. */ beasts: (rows: unknown[]) => void; hit: (h: Hit) => void; end: () => void }
export type Socket = Pick<WebSocket, 'send' | 'close' | 'readyState' | 'bufferedAmount'> & { binaryType: string; onopen: ((e: never) => void) | null; onclose: ((e: { code: number }) => void) | null; onmessage: ((e: { data: unknown }) => void) | null; onerror: ((e: never) => void) | null }

const WRONG = 4002, OPEN = 1
/** Milliseconds between two cards: the server ends a connection that talks without a break, and somebody may jump in and out of the jeep for fun. And between two pieces of what one says. */
const PAUSE = 600, WORDS = 500
const parked = (p: unknown): Parked | null => (Array.isArray(p) && p.length === 4 && p.every((n) => typeof n === 'number' && Number.isFinite(n)) ? (p as Parked) : null)
const small = (v: unknown, end: number): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < end
const rideOf = (v: unknown): Ride | null => { const r = v as Partial<Ride> | null | undefined; return r && small(r.seat, 8) && r.seat > 0 ? { with: r.with === 'you' || small(r.with, 256) ? r.with : null, seat: r.seat } : null }
const someone = (p: unknown): Someone | null => { const o = p as Partial<Someone> | null; return o && small(o.id, 256) ? { id: o.id, name: typeof o.name === 'string' ? o.name.slice(0, 80) : '', parked: parked(o.parked), look: isCode(o.look) ? o.look : null, colour: small(o.colour, 256) ? o.colour : 0, friend: o.friend === true, ride: rideOf(o.ride), drives: readHas(o.drives), holds: readHas(o.holds, true) } : null }

/** `at`: where one is on the map tiles, asked for each time the connection opens. */
export function talk({ url, room, card, at, hear, open = (u) => new WebSocket(u) as unknown as Socket, later = (f, ms) => { const id = setTimeout(f, ms); return () => clearTimeout(id) } }: { url: string; room: string | null; card: Card; at: () => [number, number]; hear: Hear; open?: (url: string) => Socket; later?: (f: () => void, ms: number) => () => void }): Talk {
  let way: Socket | null = null, inside = false, tries = 0, over = false, stop = () => {}, pause: (() => void) | null = null, told: Card | null = null, knows: string | null = null, colour: number | null = null, words: { say: string; end: boolean } | null = null, hush: (() => void) | null = null
  const send = (what: unknown) => { if (way?.readyState === OPEN) way.send(JSON.stringify(what)) }, still = () => { pause?.(); hush?.(); pause = hush = words = null }
  const inRoom = (good: boolean) => { if (!good) room = knows = null; hear.room(good) }
  function begin(): void {
    const w = (way = open(url)); w.binaryType = 'arraybuffer'; w.onopen = () => send({ join: (knows = room), card: (told = card), at: at(), colour }); w.onerror = () => {}
    w.onmessage = ({ data }) => {
      if (way !== w || over) return
      if (data instanceof ArrayBuffer) { if (inside) for (const p of readAll(data)) hear.where(p.id, p.where); return }
      let m: Record<string, unknown>; try { m = JSON.parse(String(data)) as Record<string, unknown> } catch { return } if (!m || typeof m !== 'object') return
      if (Array.isArray(m.people) && small(m.you, 256)) { inside = true; tries = 0; colour = m.you; hear.all(m.you, m.people.map(someone).filter((p) => p !== null)); if (knows) inRoom(m.full !== true); tell(); hear.state('in'); return }
      const came = someone(m.came), is = someone(m.is); if (came) hear.came(came); if (is) hear.is(is); if (small(m.gone, 256)) hear.gone(m.gone)
      if (small(m.said, 256) && typeof m.text === 'string') hear.said(m.said, m.text.slice(0, 2000), m.end === true); if (typeof m.room === 'boolean' && knows) inRoom(m.room)
      if (small(m.beasts, 256) && Array.isArray(m.list)) hear.beasts?.(m.beasts, m.list); if (small(m.by, 256) && 'hit' in m) { const h = readHit(m); if (h) hear.hit?.(m.by, h) }
      if ('ride' in m) { const r = rideOf(m.ride); hear.ride?.(r && typeof r.with === 'number' ? { with: r.with, seat: r.seat } : null) }
    }
    w.onclose = ({ code }) => {
      if (way !== w || over) return; way = null; inside = false; still()
      if (code === WRONG) { over = true; return hear.state('refused') }
      // Sooner at first, then slower, and never all at the same moment.
      hear.state('lost'); stop = later(begin, Math.min(15_000, 1000 * 1.8 ** tries++) * (0.7 + Math.random() * 0.6))
    }
  }
  /** The first news goes at once, and of all that comes during the pause only the newest. */
  function tell(): void {
    if (!inside || pause || (told === card && knows === room)) return
    send({ ...(told !== card && { card: (told = card) }), ...(knows !== room && { room: (knows = room) }) }); pause = later(() => { pause = null; tell() }, PAUSE)
  }
  function speak(): void { if (hush || !words) return; send(words); words = null; hush = later(() => { hush = null; speak() }, WORDS) }
  hear.state('joining'); begin()
  return {
    card(c) { card = c; tell() }, room(key) { room = key; tell() },
    // When the line is slow, an old place is of no use to anybody. And what was said while nobody could hear it is not said again.
    where(b) { if (inside && way?.readyState === OPEN && way.bufferedAmount < 2000) way.send(b) }, say(text, end) { if (!inside) return; words = { say: text, end }; speak() },
    ride(id) { if (!inside || way?.readyState !== OPEN) return false; send({ ride: id }); return true },
    // As with the places: on a slow line the next ones are better than old ones.
    beasts(rows) { if (inside && way && way.bufferedAmount < 2000) send({ beasts: rows }) }, hit({ key, from, to, hurt }) { if (inside) send({ hit: key, from, to, ...(hurt && { hurt }) }) },
    end() { over = true; inside = false; stop(); still(); const w = way; way = null; w?.close() },
  }
}
