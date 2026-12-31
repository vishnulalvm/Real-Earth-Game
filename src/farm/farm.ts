/**
 * The rice farm: puts together the land for it (find.ts), the season (play.ts) and the field in the world (field.ts). All of it is loaded with one `import('../farm/farm')`,
 * and nothing outside needs any of it before. It hides nothing of others: `bare` says where the farm lies.
 */
import type { Object3D } from 'three'
import type { Ground, Look } from '../world/parts'
import { placeAt, tileOf, toMetres, type Place } from '../world/geo'
import { createField, type Field } from './field'
import { findFarm, type Found } from './find'
import { createPlay, type Offer, type Play, type Say, type Shown, type Spot, type Weather, type Where } from './play'
import { kept, type Shelf } from './save'
import { can, over, sacks } from './season'
import { within } from './shapes'

export { FarmPanel } from './Panel'
export type { Offer, Shown, Spot, Weather }
export interface FarmOptions {
  scene: Object3D; ground: Ground; look: Look; /** Where to look for a field. */ place: Place; say: Say; calm: boolean
  /** Where the jeep stands, or null. When it is given, the sacks are loaded and sold only with the jeep beside, and they lie on its `bed`. */
  jeep?: () => (Spot & { driving: boolean; bed: Object3D }) | null
  server?: string
}
export interface Farm {
  /** True when the field is there and the weather is known. False: it could not begin, and the visitor was told why. */
  ready: Promise<boolean>
  /** Where to put the person at the start, on the yard, looking at the field. Null before it is ready. */
  readonly start: (Spot & { heading: number }) | null
  readonly market: Spot | null
  /** From the yard along the roads to the market, once there is something to sell. For the map. */
  readonly way: Spot[] | null
  /** Where something can be done now. For the map. */
  spots: () => (Spot & { label: string; work: string })[]
  near: (x: number, z: number) => Offer | null
  /** Starts the work that E does where the person stands. False: there is none. */
  act: () => boolean
  update: (dt: number, person: Spot) => void
  skipNight: () => void
  /** Another season, with the money that is left. */
  again: () => void
  /** The weather and the moment of the farm, for the sky. Null as long as it is not ready: then the real ones stay. */
  weather: () => Weather | null
  at: () => Date | null
  /** What the panel shows, and how it hears of a change. */
  readonly state: Shown
  on: (listener: () => void) => () => void
  /** Is this point on the farm? `more` metres around count, too. Wild plants and trunks have to stay out. */
  bare: (x: number, z: number, more?: number) => boolean
  /** The same for the shaders: two rectangles, each its middle and direction, then their half sizes. Metres near zero. */
  readonly rectangles: number[]
  /** Saves, so that it goes on here next time. Call `dispose` afterwards. */
  leave: () => void
  numbers: () => Record<string, number | string>
  dispose: () => void
}
const YEAR = 2025, WAITS = 10_000
const NOTHING: Shown = { ready: false, day: 1, days: 120, night: false, skipping: false, money: 0, water: 0, health: 100, grows: false, damp: null, forecast: [], hint: null, offer: null, doing: null, trouble: null, end: null }
const browserShelf = (): Shelf | null => { try { return localStorage } catch { return null } }

/** The weather of a past season. Only the middle of the square is sent, never the place itself. */
export async function seasonOf(place: Place, year: number, server = '', stop?: AbortSignal): Promise<Weather[]> {
  const t = tileOf(place), m = placeAt({ x: t.x + 0.5, y: t.y + 0.5 }), r = await fetch(`${server}/api/season?lat=${m.lat.toFixed(4)}&lon=${m.lon.toFixed(4)}&year=${year}`, { signal: stop }); if (!r.ok) throw Error(`season: ${r.status}`)
  return readSeason(await r.json())
}
/** What comes over the net is checked: a missing number takes that of the hour before. */
export function readSeason(raw: unknown): Weather[] {
  const list = (raw as { hours?: unknown } | null)?.hours; if (!Array.isArray(list) || list.length < 24) throw Error('This is not a season.')
  const limits: [keyof Weather, number, number, number][] = [['temperature', -60, 60, 27], ['humidity', 0, 100, 85], ['rain', 0, 200, 0], ['wind', 0, 300, 10], ['from', 0, 360, 260], ['clouds', 0, 1, 0.6]]; let before = Object.fromEntries(limits.map(([k, , , or]) => [k, or])) as unknown as Weather
  return list.map((h: Record<string, unknown> | null) => (before = Object.fromEntries(limits.map(([k, low, high]) => { const v = h?.[k]; return [k, typeof v === 'number' && Number.isFinite(v) ? Math.min(high, Math.max(low, v)) : before[k]] })) as unknown as Weather))
}

export function createFarm({ scene, ground, look, place, say, calm, jeep, server = '' }: FarmOptions): Farm {
  const shelf = browserShelf(), stop = new AbortController(), listeners = new Set<() => void>(); let found: Found | null = null, field: Field | null = null, play: Play | null = null, gone = false, waiting: Shown = NOTHING, relay = 0, lying: number[] = []
  const changed = () => { for (const l of listeners) l() }, zone = place.lon > 68 && place.lon < 97.5 && place.lat > 6 && place.lat < 36 ? 5.5 : Math.round(place.lon / 15)
  const spots: Record<Where, () => Spot> = { field: () => found!.field, gate: () => found!.gate, yard: () => found!.yard, market: () => found!.market }
  const at = (where: Where, x: number, z: number): boolean => !!found && (where === 'field' ? within(found.field, x, z, 2.5) : where === 'yard' ? within(found.yard, x, z, 5) : Math.hypot(x - spots[where]().x, z - spots[where]().z) < (where === 'gate' ? 2.8 : 18))
  const everything = (): Spot[] => (found ? [found.field, found.yard, found.gate, found.board, found.market, ...found.way] : [])
  const ends = [
    ground.onShift((x, z) => { for (const s of everything()) { s.x += x; s.z += z } field?.shift(x, z) }),
    // The land under the field got better: lay it down again, when the ground has come to rest.
    ground.onPieces(() => { relay = 2.5 }),
  ]
  const heights = (): number[] => { const f = found!.field; return ground.pieces().some((p) => f.x >= p.x && f.z >= p.z && f.x < p.x + ground.frame.side && f.z < p.z + ground.frame.side) ? [[0, 0], [20, 15], [-20, 15], [20, -15], [-20, -15]].map(([a, b]) => ground.height(f.x + a, f.z + b) ?? f.y) : lying }

  /** Real land and real weather, both at once. */
  async function weatherFor(year: number): Promise<{ hours: Weather[]; year: number }> { try { return { hours: await seasonOf(place, year, server, stop.signal), year } } catch (e) { if (year === YEAR || gone) throw e; return { hours: await seasonOf(place, YEAR, server, stop.signal), year: YEAR } } }
  const trouble = (text: string, again?: () => void) => { waiting = { ...NOTHING, trouble: text }; say(text, again ? { action: { label: 'Try again', run: () => { say(null); again() } } } : { stays: 10 }); changed() }
  async function land(): Promise<boolean> {
    // All nine squares, so that the same land always gives the same field. After a while with those that came.
    for (const until = performance.now() + WAITS; ground.pieces().length < 9 && performance.now() < until && !gone; ) await new Promise((f) => setTimeout(f, 150))
    if (gone) return false
    const p = toMetres(ground.frame, place); found = findFarm(ground.pieces(), ground.frame.side, p.x, p.z); if (!found) return false
    field = createField({ scene, look, ground, found, calm }); lying = heights(); return true
  }
  const old = kept(shelf); let year = old?.year ?? YEAR
  /** Each season has the weather of another year, back to 2021, and then from the front. */
  const before = () => YEAR - ((YEAR - year + 1) % 5)
  function begin(): Promise<boolean> {
    return new Promise((done) => {
      const lands = found ? Promise.resolve(true) : land(), ask = () => {
        waiting = NOTHING; changed()
        Promise.all([lands, weatherFor(year)]).then(([there, w]) => {
          if (gone) return done(false)
          if (!there || !field) { trouble('There is no flat field here for a farm.'); return done(false) }
          year = w.year; play = createPlay({ hours: w.hours, year, sold: old?.sold, season: old?.season, shelf, say, at, jeep, touch: matchMedia('(pointer: coarse)').matches, begins: (what, seconds) => field?.work(what, seconds) }); play.on(changed); show(); changed(); done(true)
        }, () => { if (gone) return done(false); trouble('The weather of the season could not be loaded.', ask) })
      }
      ask()
    })
  }
  const show = () => { if (play && field) field.show(play.season, { rain: play.weather().rain, words: play.words() }) }
  const ready = begin()
  let seen: unknown = null

  const farm: Farm = {
    ready, get state() { return play?.shown ?? waiting },
    get start() { if (!found) return null; const { yard: y, field: f } = found, dx = f.x - y.x, dz = f.z - y.z, l = Math.hypot(dx, dz) || 1; return { x: y.x - (dx / l) * 1.5, z: y.z - (dz / l) * 1.5, heading: Math.atan2(dx, -dz) } },
    get market() { return found && { x: found.market.x, z: found.market.z } },
    get way() { return found && play && (play.season.stage === 'sacks' || play.season.stage === 'loaded') ? found.way : null },
    spots() {
      if (!found || !play || over(play.season)) return []
      const s = play.season, out: ReturnType<Farm['spots']> = [], add = (where: Where, label: string, work: string) => { const p = spots[where](); out.push({ x: p.x, z: p.z, label, work }) }
      if (s.stage === 'bare') add('field', 'Field', 'prepare'); else if (s.stage === 'prepared') add('field', 'Field', 'sow'); else if (s.stage === 'growing' && s.growth > 0.7) add('field', 'Field', 'harvest'); else if (can(s, 'weed') && s.weeds > 0.15) add('field', 'Field', 'weed')
      if (s.stage === 'prepared' || s.stage === 'growing') add('gate', 'Water gate', s.gate === 'closed' ? 'in' : 'closed')
      if (s.stage === 'yard' || s.stage === 'sacks') add('yard', 'Yard', s.stage === 'yard' ? 'pack' : 'load'); if (s.stage === 'loaded') add('market', 'Market', 'sell')
      return out
    },
    near: (x, z) => play?.offer(x, z) ?? null, act: () => { const did = play?.act() ?? false; if (did) show(); return did }, skipNight: () => play?.skipNight(),
    again() { if (!play || !over(play.season)) return; const p = play; void weatherFor(before()).then((w) => { if (!gone) { year = w.year; p.again(w.hours, year); show() } }, () => { if (!gone) say('The weather of the season could not be loaded.', { action: { label: 'Try again', run: () => { say(null); farm.again() } } }) }) },
    update(dt, person) {
      if (relay > 0 && (relay -= dt) <= 0 && found && field) { const now = heights(); if (now.some((h, i) => Math.abs(h - lying[i]) > 0.03)) { found.field.y += now[0] - lying[0]; lying = now; field.lay() } }
      if (play) { play.update(dt, person); if (seen !== play.season) { seen = play.season; show() } }
      // They are on the jeep when the loading is nearly done.
      if (field && play) field.cargo(play.season.stage === 'loaded' && !(play.doing?.work === 'load' && play.doing.part < 0.75) ? jeep?.()?.bed ?? null : null, sacks(play.season))
      field?.update(dt, person)
    },
    weather: () => play?.weather() ?? null,
    // 1 June, 0:00 in the time of the place, and the hours since then. The sky needs only the sun of the season, so the year does not matter.
    at: () => (play ? new Date(Date.UTC(YEAR, 5, 1) + (play.time - zone) * 36e5) : null),
    on: (l) => { listeners.add(l); return () => { listeners.delete(l) } },
    bare: (x, z, more = 0) => !!found && (within(found.field, x, z, more + 0.2) || within(found.yard, x, z, more + 1.5)),
    get rectangles() { return found ? [found.field, found.yard].flatMap((p) => [p.x, p.z, Math.cos(p.turn), Math.sin(p.turn)]).concat(found.field.long / 2 + 0.2, found.field.wide / 2 + 0.2, found.yard.long / 2 + 1.5, found.yard.wide / 2 + 1.5) : Array(12).fill(0) as number[] },
    leave() { if (play && over(play.season)) play.again([play.weather()], before()); else play?.save() },
    numbers: (): Record<string, number> => { const n = field?.numbers(); return n ? { 'farm triangles': n.triangles, 'farm hills': n.hills } : {} },
    dispose() { gone = true; stop.abort(); for (const e of ends) e(); field?.dispose(); field = null; listeners.clear() },
  }
  return farm
}
