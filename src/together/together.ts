/** Who is near the visitor, and telling them where one is and what one says. From coming down until leaving the ground: before and after that there is no connection. */
import { createTrack } from './follow'
import type { Friend } from './others'
import { talk, type Card, type Parked, type Someone, type State, type Talk } from './talk'
import { write, type Where } from './wire'

/** Milliseconds between two places, between two signs of life of somebody who stands, and the longest that the way down waits to hear who is there. */
const EACH = 100, STILL = 1000, WAIT = 500
export interface Events { changed: () => void; came: (f: Friend) => void; left: (f: Friend) => void; state: (s: State) => void; /** There is no place in the room of the friends. */ full: () => void; /** Somebody sits down beside the visitor who drives, or gets out again. */ guest?: (f: Friend, on: boolean) => void }
/** On the map tiles, and metres over the sea. */
export interface At { x: number; y: number; high: number }
type Here = Omit<Where, 'time' | 'away'>
export interface Together {
  /** null: there is no connection, for one is not on the ground. */
  readonly state: State | null
  /** One's own colour, by its number. */
  readonly colour: number | null
  /** The room of the friends: one meets them wherever they are. It stays until `meet(null)`, also on the Earth. `full`: one is not in it. */
  readonly room: string | null; readonly full: boolean
  meet: (room: string | null) => void
  people: () => Friend[]
  name: (name: string) => void
  /** How one looks, by its code. */
  look: (code: string) => void
  /** One comes down there. Ends when it is known who is near, or after a short while. */
  arrive: (at: At) => Promise<void>
  /** Where exactly, when that was chosen. */
  down: (at: At) => void
  /** Where the visitor is, in every frame on the ground. */
  here: (w: Here, now: number) => void
  parked: (p: Parked | null) => void
  say: (text: string, end: boolean) => void
  /** With whom one rides and on which seat, as the server says it. null: with nobody. */
  readonly ride: { with: number; seat: number } | null
  /** Asks for a seat of somebody who drives. `no`: there is none any more. */
  sit: (id: number, no: () => void) => void
  getOut: () => void
  /** One leaves the ground: nothing is sent any more. */
  leave: () => void
}

export function createTogether({ url, on, clock = () => performance.now(), begin = talk, wait = (ms) => new Promise((f) => setTimeout(f, ms)) }: { url: string; on: Events; clock?: () => number; begin?: typeof talk; wait?: (ms: number) => Promise<void> }): Together {
  const all = new Map<number, Friend>(); let line: Talk | null = null, room: string | null = null, full = false, state: State | null = null, colour: number | null = null, card: Card = { name: '', parked: null, look: null }, sent = -Infinity, before: Here | null = null, know = () => {}, ride: { with: number; seat: number } | null = null, asks: (() => void) | null = null
  const friend = (p: Someone): Friend => ({ ...p, track: createTrack(), said: null })
  const send = (w: Here, now: number, away: boolean) => { sent = now; line?.where(write({ ...w, away, time: Math.round(now) & 65535 })) }
  const coming = (at: At): Here => ({ what: 'nowhere', ...at, heading: 0, look: 0, vx: 0, vz: 0, pitch: 0, roll: 0, bar: 0, deep: 0, grounded: true, lights: false, brakes: false, lies: false })
  const same = (a: Here | null, b: Here) => !!a && a.what === b.what && Math.abs(a.x - b.x) + Math.abs(a.y - b.y) < 1e-5 && Math.abs(a.high - b.high) < 0.02 && Math.abs(a.heading - b.heading) + Math.abs(a.look - b.look) + Math.abs(a.bar - b.bar) < 0.03 && Math.abs(a.vx) + Math.abs(a.vz) + Math.abs(b.vx) + Math.abs(b.vz) < 0.05 && a.lights === b.lights && a.brakes === b.brakes && a.grounded === b.grounded && a.lies === b.lies
  // Nobody draws a page that is hidden, so it says once that nobody looks at it.
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (!line || !before) return; if (document.hidden) send({ ...before, vx: 0, vz: 0 }, clock(), true); else sent = -Infinity })

  /** Who drove is gone, or has another number now. */
  const without = (id: number | null) => { for (const f of all.values()) if (f.ride && typeof f.ride.with === 'number' && (id === null || f.ride.with === id)) f.ride = { ...f.ride, with: null }; if (ride && (id === null || ride.with === id)) ride = null }
  function leave(): void { line?.end(); line = before = state = ride = asks = null; full = false; all.clear(); know(); on.changed() }
  return {
    get room() { return room }, get full() { return full }, get state() { return state }, get colour() { return colour }, get ride() { return ride }, people: () => [...all.values()], leave,
    meet(key) { if (room === key && !full) return; room = key; full = false; line?.room(key); on.changed() },
    async arrive(at) {
      line?.end(); all.clear(); ride = asks = null; full = false; sent = -Infinity; before = coming(at); const known = new Promise<void>((f) => { know = f })
      line = begin({ url, room, card, at: () => [before?.x ?? at.x, before?.y ?? at.y], hear: {
        // Their places come right after their names, and the way down needs both.
        state(s) { const old = state; state = s; if (s === 'in' && !all.size) know(); if (s === 'lost' || s === 'refused') { all.clear(); ride = asks = null; know() } if (s !== old) { on.state(s); on.changed() } },
        all(mine, people) { colour = mine; all.clear(); ride = asks = null; for (const p of people) all.set(p.id, friend(p)); sent = -Infinity; if (before && typeof document !== 'undefined' && document.hidden) send(before, clock(), true); on.changed() },
        came(p) { const f = friend(p); all.set(p.id, f); on.came(f); on.changed() },
        is(p) { const f = all.get(p.id); if (!f) return; const sat = f.ride?.with === 'you', sits = p.ride?.with === 'you'; Object.assign(f, p); if (sat !== sits) on.guest?.(f, sits); on.changed() },
        gone(id) { const f = all.get(id); if (!f) return; all.delete(id); without(id); on.left(f); on.changed() },
        where(id, w) { all.get(id)?.track.add(w, clock()); know() },
        said(id, text, end) { const f = all.get(id); if (f) f.said = { text, at: clock(), end } },
        room(good) { full = !good; if (full) on.full(); on.changed() },
        // An answer that comes when nobody waits for it any more: one has gone away in the meantime.
        ride(r) { const no = asks; asks = null; if (!r) { ride = null; if (no) no() } else if (no && all.has(r.with)) ride = r; else line?.ride(null) },
      } })
      await Promise.race([known, wait(WAIT)])
    },
    down(at) { before = coming(at); send(before, clock(), false) },
    name(name) { card = { ...card, name }; line?.card(card) },
    // Who chose nothing is told apart by the colour of their top, and that is only for who has no look.
    look(code) { const look = code === 'r-plain' ? null : code; if (look === card.look) return; card = { ...card, look }; line?.card(card) },
    parked(p) { if (!p && !card.parked) return; card = { ...card, parked: p }; line?.card(card) },
    say(text, end) { line?.say(text, end) },
    sit(id, no) { if (ride || asks) return; asks = no; if (!line?.ride(id)) { asks = null; no() } },
    getOut() { asks = null; if (!ride) return; ride = null; line?.ride(null); sent = -Infinity },
    here(w, now) {
      if (!line) return; const quiet = same(before, w); if (state !== 'in') { before = w; return } if (now - sent < (quiet ? STILL : EACH) - 4) return
      before = w; send(w, now, false)
    },
  }
}
