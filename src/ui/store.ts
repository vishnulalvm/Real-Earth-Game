/** What the buttons and panels show. The loop that draws never runs inside React: it changes this, and React follows. */
import { useSyncExternalStore } from 'react'
import type { Place } from '../world/geo'
import type { KeptPlace } from '../saving/saving'

export type Mode = 'earth' | 'flying' | 'making' | 'ground'
export type Panel = 'menu' | 'places' | 'settings' | 'credits' | 'weather' | 'assets' | null
/** From where one looks: behind the person or jeep, through the eyes, or from high above. */
export type ViewShown = 'behind' | 'eyes' | 'above'
/** One of the visitor's own things. `placed`: it stands somewhere in the world. */
export interface AssetShown { id: string; name: string; small: string | null; placed: boolean }
export interface Hint { text: string; action?: { label: string; run: () => void }; /** Seconds until it goes away by itself. Missing: it stays until something else is said. */ stays?: number }
export interface Credit { text: string; links: { words: string; url: string }[] }
export interface WeatherShown { symbol: string; words: string; temperature: number; wind: number; rain: number; humidity: number; age: number; missing: boolean }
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
  /** Show the place by day, also at night. */
  day: boolean
  /** 0..1 */
  sound: number
  /** The jeep: how fast it goes when somebody drives it, and whether one stands beside it. */
  kmh: number | null; beside: boolean
  /** It is the visitor's own bike that one rides or stands beside, not the jeep. */
  bike: boolean
  view: ViewShown
  /** The visitor's own things, from the page /give. */
  assets: AssetShown[]
  /** The places that the visitor saved in this browser. */
  kept: KeptPlace[]
}
const kept = (() => { try { return JSON.parse(localStorage.getItem('settings') ?? '{}') as Partial<State> } catch { return {} } })()
const calmSystem = matchMedia('(prefers-reduced-motion: reduce)').matches

let state: State = {
  mode: 'earth', panel: null, hint: null, making: null, view: 'behind', assets: [], finding: false, no: 0, name: null, bigMap: false, weather: null, credits: [],
  quality: (['auto', 'low', 'medium', 'high'] as const).find((q) => q === kept.quality) ?? 'auto', calm: typeof kept.calm === 'boolean' ? kept.calm : calmSystem, day: kept.day === true, sound: typeof kept.sound === 'number' ? Math.min(1, Math.max(0, kept.sound)) : 0.6, kmh: null, beside: false, bike: false, kept: [], sees: typeof kept.sees === 'number' ? Math.min(1, Math.max(0, kept.sees)) : 0.7,
}
/** How the settings are for somebody who comes for the first time. */
export const FRESH = { quality: 'auto', calm: calmSystem, sees: 0.7, day: false, sound: 0.6 } as const
const listeners = new Set<() => void>()
export const ui = {
  get: () => state,
  set(change: Partial<State>): void {
    if (Object.entries(change).every(([k, v]) => state[k as keyof State] === v)) return
    state = { ...state, ...change }
    if ('quality' in change || 'calm' in change || 'sees' in change || 'day' in change || 'sound' in change) try { localStorage.setItem('settings', JSON.stringify({ quality: state.quality, calm: state.calm, sees: state.sees, day: state.day, sound: state.sound })) } catch { /* a private window keeps nothing */ }
    for (const l of listeners) l()
  },
  on: (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } },
}
export const useUI = <T,>(pick: (s: State) => T): T => useSyncExternalStore(ui.on, () => pick(state))

/** What the buttons do. The page fills these in. */
export interface Actions { locate: () => void; north: () => void; view: () => void; zoom: (by: number) => void; fly: (p: Place) => void; earth: () => void; skip: () => void; jeep: () => void; /** Gets on what stands beside, or off again: jeep or bike. */ ride: () => void; /** Puts one of the visitor's things where one stands, or takes it away. */ asset: (id: string, put: boolean) => void; keep: () => void; forget: (id: string) => void; forgetAll: () => void; stick: (x: number, y: number, run: boolean) => void; map: (canvas: HTMLCanvasElement, big: boolean) => void; correct: (x: number, y: number) => void }
const nothing = () => {}
export const act: Actions = { locate: nothing, north: nothing, view: nothing, zoom: nothing, fly: nothing, earth: nothing, skip: nothing, jeep: nothing, ride: nothing, asset: nothing, keep: nothing, forget: nothing, forgetAll: nothing, stick: nothing, map: nothing, correct: nothing }

/** Things that change in every frame go straight to their element, past React. */
export const live: { heading: (degrees: number) => void } = { heading: nothing }

let gone = 0
/** One line at the top. The newest one wins. */
export function say(text: string | null, more: Omit<Hint, 'text'> = {}): void {
  clearTimeout(gone); ui.set({ hint: text ? { text, ...more } : null })
  if (text && more.stays) gone = window.setTimeout(() => ui.set({ hint: null }), more.stays * 1000)
}
