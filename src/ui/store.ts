/** What the buttons and panels show. The loop that draws never runs inside React: it changes this, and React follows. */
import { useSyncExternalStore } from 'react'
import type { Place } from '../world/geo'
import type { KeptPlace } from '../saving/saving'
import type { State as Line } from '../together/talk'
import type { Reading } from '../assets/world'
import { isCode } from '../person/avatar'
import type { Gesture } from '../person/gestures'

export type Mode = 'earth' | 'flying' | 'making' | 'ground'
export type Panel = 'menu' | 'places' | 'settings' | 'credits' | 'weather' | 'assets' | 'friends' | 'avatar' | 'shops' | null
/** From where one looks: behind the person or jeep, through the eyes, or from high above. */
export type ViewShown = 'behind' | 'eyes' | 'above'
/** One of the visitor's own things. `placed`: it stands somewhere in the world. */
export interface AssetShown { id: string; name: string; small: string | null; placed: boolean }
/** Somebody who is near, or a friend wherever they are. `friend`: they came by the same link. `far`: metres, or null while they come down. */
export interface FriendShown { id: number; name: string; colour: string; friend: boolean; far: number | null; away: boolean }
/** `link`: it brings friends into one's own room, null: none was made. 'full': the room has no place. */
export interface RoomShown { line: Line | 'full'; link: string | null; /** Who can open the link: everybody, who is in the same Wi-Fi, or only this computer. */ reach: 'all' | 'wifi' | 'here'; colour: string | null; friends: FriendShown[] }
/** The microphone. 'refused': the visitor or the phone does not allow it. 'none': this browser cannot write down what is said. */
export type Mic = 'off' | 'starting' | 'on' | 'refused' | 'none'
export interface Hint { text: string; action?: { label: string; run: () => void }; /** Seconds until it goes away by itself. Missing: it stays until something else is said. */ stays?: number }
export interface Credit { /** height, picture, map, weather or clouds. */ layer?: string; text: string; links: { words: string; url: string }[] }
export interface WeatherShown { symbol: string; words: string; temperature: number; wind: number; rain: number; humidity: number; age: number; missing: boolean; /** It was asked for and did not come, see Reading. */ failed: boolean; /** km/h and metres, where they are known. */ gusts?: number; sight?: number; /** The clock of the place, see Weather. */ zone?: number }
export type Quality = 'auto' | 'low' | 'medium' | 'high'
export interface State {
  mode: Mode; panel: Panel; hint: Hint | null
  /** The small line that says what is being made. */
  making: string | null
  finding: boolean
  /** Counts up when the location button has to shake its head. */
  no: number
  name: string | null
  bigMap: boolean
  weather: WeatherShown | null
  credits: Credit[]
  quality: Quality; calm: boolean; sees: number
  /** Always by day, also at night: a setting. `dayHere`: only at this place, from the button that is offered at night. It ends when one leaves, and is not saved. */
  day: boolean; dayHere: boolean
  /** Sharp ground: live satellite pictures of Mapbox around the person. Off until the visitor wants it. */
  sharp: boolean
  /** The public key for it, and the words that have to be shown with it. null: the server has no key, so the switch is not there. */
  mapbox: { token: string; credit: Credit } | null
  /** 0..1 */
  sound: number
  /** The jeep: how fast it goes when somebody drives it, and whether one stands beside it. */
  kmh: number | null; beside: boolean
  /** It is the visitor's own bike that one rides or stands beside, not the jeep. */
  bike: boolean
  /** Somebody beside whom one stands has a free seat in their jeep or on their bike. */
  offer: { id: number; name: string; bike: boolean } | null
  /** The name of who drives, while one rides along. null: one drives oneself, or walks. */
  guest: string | null
  /** What one drives: has it a horn, do its lamps shine, and does it lie on its side? */
  horn: boolean; lamps: boolean; tipped: boolean
  /** One lies on the ground. */
  lies: boolean
  view: ViewShown
  /** The card of a shop, a billboard or another thing before which one stands. */
  reading: Reading | null
  /** The code of one's own avatar, see AVATARS in contract.txt. */
  look: string
  /** Things that other people put into the world are seen. */
  others: boolean
  /** The visitor's own things, from the page /give. */
  assets: AssetShown[]
  /** The places that the visitor saved in this browser. */
  kept: KeptPlace[]
  /** Who is near. null: one is not on the ground, and nobody is told anything. */
  room: RoomShown | null
  /** The name that the others see. It may be empty. */
  called: string
  /** The visit began with the location button, so this may be somebody's home. */
  home: boolean
  /** A place was chosen, and before the flight the visitor is asked for a name. null: nothing is asked. */
  asking: { place: Place; home: boolean } | null
  /** A phone or tablet is held upright. Then a page asks to turn it, and everything else rests. */
  upright: boolean
  mic: Mic
  /** What the visitor is saying just now, as far as it is written down already. */
  heard: string | null
  /** The language that the visitor speaks, like "ml-IN". */
  speaks: string
}
const kept = (() => { try { return JSON.parse(localStorage.getItem('settings') ?? '{}') as Partial<State> & { always?: boolean } } catch { return {} } })()
/** The language of the phone, until the visitor chooses another one. */
const LANGUAGE = navigator.language || 'en-IN'
const calmSystem = matchMedia('(prefers-reduced-motion: reduce)').matches

let state: State = {
  mode: 'earth', panel: null, hint: null, making: null, view: 'behind', assets: [], reading: null, look: isCode(kept.look) ? kept.look : 'r-plain', others: kept.others !== false, finding: false, no: 0, name: null, bigMap: false, weather: null, credits: [],
  quality: (['auto', 'low', 'medium', 'high'] as const).find((q) => q === kept.quality) ?? 'auto', calm: typeof kept.calm === 'boolean' ? kept.calm : calmSystem, /* Not the older name "day": the button for one place had written that too. */ day: kept.always === true, dayHere: false, sharp: kept.sharp === true, mapbox: null, sound: typeof kept.sound === 'number' ? Math.min(1, Math.max(0, kept.sound)) : 0.6, kmh: null, beside: false, offer: null, guest: null, bike: false, horn: false, lamps: false, tipped: false, lies: false, upright: false, kept: [], room: null, home: false, asking: null, mic: 'off', heard: null, speaks: typeof kept.speaks === 'string' ? kept.speaks.slice(0, 20) : LANGUAGE, called: typeof kept.called === 'string' ? kept.called.slice(0, 20) : '', sees: typeof kept.sees === 'number' ? Math.min(1, Math.max(0, kept.sees)) : 0.7,
}
/** How the settings are for somebody who comes for the first time. */
export const FRESH = { quality: 'auto', calm: calmSystem, sees: 0.7, day: false, dayHere: false, sharp: false, sound: 0.6, called: '', speaks: LANGUAGE, look: 'r-plain', others: true } as const
/** Is the place shown by day, whatever its clock says? */
export const byDay = (s: State = state): boolean => s.day || s.dayHere
const listeners = new Set<() => void>()
export const ui = {
  get: () => state,
  set(change: Partial<State>): void {
    if (Object.entries(change).every(([k, v]) => state[k as keyof State] === v)) return
    state = { ...state, ...change }
    if ('quality' in change || 'calm' in change || 'sees' in change || 'day' in change || 'sharp' in change || 'sound' in change || 'called' in change || 'speaks' in change || 'look' in change || 'others' in change) try { localStorage.setItem('settings', JSON.stringify({ quality: state.quality, calm: state.calm, sees: state.sees, always: state.day, sharp: state.sharp, sound: state.sound, called: state.called, speaks: state.speaks, look: state.look, others: state.others })) } catch { /* a private window keeps nothing */ }
    for (const l of listeners) l()
  },
  on: (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } },
}
export const useUI = <T,>(pick: (s: State) => T): T => useSyncExternalStore(ui.on, () => pick(state))

/** What the buttons do. The page fills these in. */
export interface Actions { locate: () => void; north: () => void; view: () => void; zoom: (by: number) => void; fly: (p: Place) => void; earth: () => void; skip: () => void; jeep: () => void; /** Gets on what stands beside, or off again: jeep or bike. */ ride: () => void; /** Puts one of the visitor's things where one stands, or takes it away. */ asset: (id: string, put: boolean) => void; keep: () => void; forget: (id: string) => void; forgetAll: () => void; stick: (x: number, y: number, run: boolean) => void; map: (canvas: HTMLCanvasElement, big: boolean) => void; /** Puts the sign for a free seat over that seat. */ seat: (sign: HTMLElement) => void; correct: (x: number, y: number) => void; /** Makes a room here, with a link for friends. */ invite: () => void; leaveRoom: () => void; call: (name: string) => void; goTo: (id: number) => void; /** The name is given: now the flight begins. */ named: (name: string) => void; /** No flight after all. */ notNamed: () => void; /** Switches the microphone on or off. */ mic: () => void; /** For fingers, what the keys do for others: Space, H, L and R. */ jump: () => void; /** Waving and so on, see gestures.ts. */ gesture: (name: Gesture) => void; lie: (on?: boolean) => void; brake: (on: boolean) => void; horn: () => void; lamps: () => void; lift: () => void }
const nothing = () => {}
export const act: Actions = { locate: nothing, north: nothing, view: nothing, zoom: nothing, fly: nothing, earth: nothing, skip: nothing, jeep: nothing, ride: nothing, asset: nothing, keep: nothing, forget: nothing, forgetAll: nothing, stick: nothing, map: nothing, seat: nothing, correct: nothing, invite: nothing, leaveRoom: nothing, call: nothing, goTo: nothing, named: nothing, notNamed: nothing, mic: nothing, jump: nothing, gesture: nothing, lie: nothing, brake: nothing, horn: nothing, lamps: nothing, lift: nothing }

/** Things that change in every frame go straight to their element, past React. */
export const live: { heading: (degrees: number) => void } = { heading: nothing }

let gone = 0
/** One line at the top. The newest one wins. */
export function say(text: string | null, more: Omit<Hint, 'text'> = {}): void {
  clearTimeout(gone); ui.set({ hint: text ? { text, ...more } : null })
  if (text && more.stays) gone = window.setTimeout(() => ui.set({ hint: null }), more.stays * 1000)
}
