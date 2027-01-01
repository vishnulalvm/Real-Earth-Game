/** What the page shows of the people who are near, and of the room with friends: the list in the menu, and short words when somebody comes. It asks nothing of the world but where one is. */
import { EQUATOR, ZOOM, placeAt, tileAt, type Place } from '../world/geo'
import { act, say, ui, type RoomShown } from '../ui/store'
import { colourOf } from './bodies'
import { nameFor, type Friend } from './others'
import { createTogether, type Together } from './together'
import { hashFor, linkFrom, newRoom, onlyHere } from './wire'

/** Milliseconds between two words that a stranger has come. */
const SELDOM = 60_000
const names = (all: string[]) => `${all.slice(0, 2).join(all.length === 2 ? ' and ' : ', ')}${all.length > 2 ? ` and ${all.length - 2} more` : ''} ${all.length > 1 ? 'are' : 'is'}`
/** In steps that one can walk: nobody needs to see "73 m" change all the time. */
const metres = (m: number) => (m < 1000 ? Math.round(m / 5) * 5 : Math.round(m / 100) * 100)

export interface Meeting {
  together: Together
  /** The link of a friend was opened: one meets them as soon as one is on the ground. */
  open: (room: string, place: Place) => void
  /** One has landed. After so many milliseconds it says who is near. Gives how long that line stays. */
  landed: (after: number) => number
}
/** `here`: where the visitor is on the ground, or null. `beside`: goes to somebody who is not far. `go`: flies to a place. */
export function createMeeting({ here, beside, go }: { here: () => Place | null; beside: (id: number) => boolean; go: (p: Place) => void }): Meeting {
  let link: string | null = null, reach: RoomShown['reach'] = 'all', greeted = false, told = -Infinity
  const together = createTogether({ url: `${location.origin.replace(/^http/, 'ws')}/api/live`, on: {
    changed: show,
    came: (f) => { if (!here()) return; if (f.friend) return say(`${nameFor(f)} is here now.`, { stays: 4 }); if (!greeted || ui.get().hint || performance.now() - told < SELDOM || together.people().length > 1) return; told = performance.now(); say(`${nameFor(f)} is near.`, { stays: 5 }) },
    left: (f) => { if (here() && f.friend) say(`${nameFor(f)} has left.`, { stays: 4 }) },
    state: (s) => { if (s === 'lost' && here() && ui.get().room?.friends.length) say('The connection to the others is lost. It is tried again.', { stays: 6 }) },
    guest: (f, on) => { if (here()) say(on ? `${nameFor(f)} rides with you.` : `${nameFor(f)} has got out.`, { stays: 4 }) },
    full: () => say('The room of your friends is full. You still meet who is near.', { stays: 8 }),
  } })
  const away = (f: Friend, me: Place): number | null => { const w = f.track.last, at = tileAt(me); return w && w.what !== 'nowhere' ? metres(Math.hypot(w.x - at.x, w.y - at.y) * (EQUATOR / 2 ** ZOOM) * Math.cos((me.lat * Math.PI) / 180)) : null }
  function show(): void {
    const me = here(); if (!me && !link) return ui.set({ room: null })
    const room: RoomShown = { line: together.full ? 'full' : (together.state ?? 'joining'), link, reach, colour: together.colour === null ? null : colourOf(together.colour),
      friends: me ? together.people().map((f) => ({ id: f.id, name: nameFor(f), colour: colourOf(f.colour), friend: f.friend, away: !!f.track.last?.away, far: away(f, me) })).sort((a, b) => +b.friend - +a.friend || (a.far ?? Infinity) - (b.far ?? Infinity) || a.id - b.id) : [] }
    if (JSON.stringify(room) !== JSON.stringify(ui.get().room)) ui.set({ room })
  }
  setInterval(show, 1000)
  const open = (room: string, place: Place) => {
    const from = (origin: string) => origin + location.pathname + hashFor(place, room), mine = from(location.origin), local = onlyHere(location.hostname)
    link = mine; reach = local ? 'here' : 'all'; together.meet(room); show()
    // Asked each time: the address changes with the network the computer is in.
    if (local) fetch('/api/world').then((r) => r.json()).then((w: { wifi?: unknown }) => { const origin = linkFrom(location.origin, w.wifi); if (link !== mine || origin === location.origin) return; link = from(origin); reach = 'wifi'; show() }).catch(() => {})
  }

  act.invite = () => { const p = here(); if (!p) return; const room = newRoom(); history.replaceState(null, '', hashFor(p, room)); open(room, p) }
  act.leaveRoom = () => { link = null; together.meet(null); history.replaceState(null, '', location.pathname + location.search); show(); say('You have left your friends. People near you still see you.', { stays: 4 }) }
  act.call = (name) => { const called = name.trim().slice(0, 20); ui.set({ called }); together.name(called) }
  act.goTo = (id) => {
    const f = together.people().find((o) => o.id === id), w = f?.track.last; if (!f || !w || w.what === 'nowhere') return say(f ? `${nameFor(f)} is still on the way down.` : 'They have left.', { stays: 4 })
    ui.set({ panel: null }); if (!beside(id)) go(placeAt({ x: w.x, y: w.y }))
  }
  together.name(ui.get().called)
  return {
    together, open,
    landed(after) {
      greeted = false; show(); const near = together.people().length; setTimeout(() => { greeted = true; const all = together.people(); if (!here() || !all.length) return; told = performance.now(); say(`${names(all.map(nameFor))} near. They see you and read what you say.`, { stays: 7 }) }, after); return near ? 7500 : 0
    },
  }
}
