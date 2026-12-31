/** One season being played: the clock, the weather, what E does where, the hints, and saving. No pictures here, so that a test can play it. */
import { can, day, forecast, newSeason, over, pass, summary, work, type Gate, type Hour, type Season, type Work } from './season'
import { keep, type Shelf } from './save'
import { VALUES as V } from './values'

/** An hour as the server gives it, with all that the sky wants to know. */
export interface Weather extends Hour { from: number; clouds: number }
export interface Say { (text: string | null, more?: { stays?: number; action?: { label: string; run: () => void } }): void }
export interface Spot { x: number; z: number }
export type Where = 'field' | 'gate' | 'yard' | 'market'
/** What E does here. `can` false: the words say what is missing. */
export interface Offer { work: Work; where: Where; words: string; note: string | null; can: boolean }
/** What the panel shows. A new one each time something changes. */
export interface Shown {
  ready: boolean; day: number; days: number; night: boolean; skipping: boolean
  money: number; /** mm */ water: number; /** 0..100 */ health: number; /** Only while it grows. */ grows: boolean; /** Share of water in the cut rice, in %, or null. */ damp: number | null
  forecast: { when: string; words: string }[]
  hint: string | null; offer: Offer | null; doing: string | null; trouble: string | null
  end: ReturnType<typeof summary> | null
}
/** Seconds for a day, and for each work. */
export const PACE = { day: 60, morning: 6, evening: 19, dawn: 5.5, night: 15 }
export const TAKES: Record<Work, number> = { prepare: 4, sow: 4, weed: 3, harvest: 4, pack: 3, load: 3, sell: 2, in: 2, out: 2, closed: 2 }
const DOES: Record<Work, [string, string]> = {
  prepare: ['Prepare the field', 'Preparing the field'], sow: ['Sow the rice', 'Sowing'], weed: ['Pull out the weeds', 'Pulling out the weeds'], harvest: ['Harvest the rice', 'Harvesting'],
  pack: ['Put the rice into sacks', 'Filling the sacks'], load: ['Load the sacks', 'Loading the sacks'], sell: ['Sell the rice', 'Selling the rice'], in: ['Let water in', 'Opening the gate'], out: ['Let water out', 'Opening the gate'], closed: ['Close the gate', 'Closing the gate'],
}
const COST: Partial<Record<Work, number>> = V.cost
export const rupees = (n: number): string => `₹${Math.round(n).toLocaleString('en-IN')}`

export interface PlayOptions {
  hours: Weather[]; year: number; sold?: number; season?: Season; shelf: Shelf | null; say: Say; lon?: number
  /** Where a place is within reach of this point. */
  at: (where: Where, x: number, z: number) => boolean
  /** Where the jeep stands: then loading and selling need it. Without it nobody asks for one. Who sits in it can only load and sell. */
  jeep?: () => (Spot & { driving?: boolean }) | null
  /** A screen without keys: the hints name the button instead of E. */
  touch?: boolean
  /** Before the new state is shown: the world can begin its movement. */
  begins?: (what: Work, seconds: number) => void
}
export interface Play {
  readonly season: Season
  /** Hours since 0:00 on the first day, with the part of the hour. */
  readonly time: number
  readonly shown: Shown
  readonly doing: { work: Work; part: number } | null
  on: (listener: () => void) => () => void
  offer: (x: number, z: number) => Offer | null
  act: () => boolean
  update: (dt: number, person: Spot) => void
  skipNight: () => void
  weather: () => Weather
  words: () => string[]
  /** Another season with the money that is left. */
  again: (hours: Weather[], year: number) => void
  save: () => void
}
const MORNING = (h: number) => h % 24 === PACE.morning

export function createPlay(o: PlayOptions): Play {
  let { hours, year } = o, season = o.season ?? newSeason(), sold = o.sold ?? 0, part = 0, skip = 0, doing: { work: Work; t: number; long: number } | null = null, here: Spot = { x: Infinity, z: Infinity }
  let told = '', resting = 0, hint: string | null = null, words: string[] = ['', ''], wordsOf = -1, dirty = true
  const listeners = new Set<() => void>(), save = () => keep(o.shelf, { season, sold, year })
  const at = (h: number) => hours[Math.min(hours.length - 1, Math.max(0, h))]
  /** The first day begins in the morning, not at midnight. */
  const dawn = () => { while (season.hour < PACE.morning) season = pass(season, at(season.hour)) }
  if (!o.season) { dawn(); save() }

  const near = (where: Where) => { const j = o.jeep?.(); return !o.jeep || (!!j && o.at(where, j.x, j.z)) }
  function offer(x: number, z: number): Offer | null {
    if (doing || over(season)) return null
    const s = season, make = (w: Work, where: Where, note: string | null = null): Offer => { const cost = COST[w], pays = !cost || w === 'harvest' || s.money >= cost; return { work: w, where, words: DOES[w][0], note: !pays ? `You need ${rupees(cost)}` : note ?? (cost ? rupees(cost) : null), can: pays && can(s, w) } }
    if (o.jeep?.()?.driving && s.stage !== 'sacks' && s.stage !== 'loaded') return null
    if (o.at('gate', x, z) && (s.stage === 'prepared' || s.stage === 'growing')) return make(s.gate !== 'closed' ? 'closed' : s.water >= V.water.level - 2 ? 'out' : 'in', 'gate')
    if (s.stage === 'loaded' && o.at('market', x, z)) return near('market') ? make('sell', 'market') : { ...make('sell', 'market', 'The sacks are on the jeep'), words: 'Bring the jeep here', can: false }
    if (o.at('yard', x, z)) {
      if (s.stage === 'yard') return make('pack', 'yard', s.grain > V.grain.good + 0.004 ? 'It is still wet' : 'It is dry')
      if (s.stage === 'sacks') return near('yard') ? make('load', 'yard') : { ...make('load', 'yard', 'To load the sacks'), words: 'Bring the jeep to the yard', can: false }
    }
    if (!o.at('field', x, z)) return null
    if (s.stage === 'bare') return make('prepare', 'field'); if (s.stage === 'prepared') return make('sow', 'field')
    if (s.stage !== 'growing') return null
    const ripe = s.growth >= V.ripeFrom; if (!ripe && s.weeds > 0.15) return make('weed', 'field')
    return s.growth > 0.7 ? make('harvest', 'field', ripe ? null : 'It is not ripe yet') : null
  }
  /** What a beginner has to know now. Nothing when all goes well. */
  const lesson = (): string | null => { const t = needs(); return t && o.touch ? t.replace(/([Pp])ress E/, (_, p: string) => (p === 'P' ? 'Tap the button' : 'tap the button')) : t }
  function needs(): string | null {
    const s = season; if (sold || doing || over(s)) return null
    switch (s.stage) {
      case 'bare': return 'Go to the field and press E to prepare it.'
      case 'prepared': return 'Press E in the field to sow the rice.'
      case 'growing':
        if (s.growth >= V.ripeFrom && words[0].includes('strong wind')) return 'Strong wind may come tomorrow. Harvest before it.'
        if (s.growth > 0.97) return 'The rice is golden. Press E in the field to harvest it.'
        if (s.dryHours > 8 && s.gate !== 'in') return 'The field is dry. Let water in at the gate.'
        if (s.deepHours > 8 && s.gate !== 'out') return 'There is too much water. Let some out at the gate.'
        return s.weeds > 0.3 ? 'Weeds grow between the rice. Press E in the field to pull them out.' : null
      case 'yard': return s.grain > V.grain.good + 0.004 ? 'The rice dries in the sun. Wait until it is dry.' : 'The rice is dry. Press E at the yard to fill the sacks.'
      case 'sacks': return o.jeep ? 'Bring the jeep to the yard and press E to load the sacks.' : 'Press E at the yard to load the sacks.'
      case 'loaded': return 'Bring the rice to the market. The blue line on the map is the way.'
      default: return null
    }
  }
  const time = () => season.hour + part, isNight = () => { const h = time() % 24; return h >= PACE.evening || h < PACE.dawn }
  function look(): Shown {
    const s = season, end = over(s) ? summary(s) : null, of = offer(here.x, here.z)
    return {
      ready: true, day: Math.min(V.days, day(s) + 1), days: V.days, night: !end && isNight(), skipping: skip > 0, money: s.money, water: Math.round(s.water), health: Math.round(s.health * 100), grows: s.stage === 'growing', damp: s.kilos > 0 && !end ? Math.round(s.grain * 100) : null,
      forecast: [{ when: 'Tomorrow', words: words[0] }, { when: 'The day after', words: words[1] }], hint: resting > 0 ? null : hint, offer: of, doing: doing ? DOES[doing.work][1] : null, trouble: null, end,
    }
  }
  let shown: Shown
  const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b)
  function refresh(): void { const next = look(); if (shown && same(shown, next)) return; shown = next; for (const l of listeners) l() }
  const read = () => { const d = day(season); if (d === wordsOf) return; wordsOf = d; words = forecast(hours, season.hour, year + sold).map((f) => f.words) }
  read(); hint = lesson(); shown = look()

  function hourGoes(): void {
    const before = season; season = pass(season, at(season.hour)); dirty = true; read()
    if (MORNING(season.hour) || (over(season) && !over(before))) save()
  }
  function finish(d: NonNullable<typeof doing>): void { doing = null; if (d.work === 'sell') { season = work(season, 'sell'); sold++; save() } dirty = true }
  return {
    get season() { return season }, get time() { return time() }, get shown() { return shown }, get doing() { return doing && { work: doing.work, part: Math.min(1, doing.t / doing.long) } },
    on: (l) => { listeners.add(l); return () => { listeners.delete(l) } }, offer, save, words: () => words, weather: () => at(season.hour),
    act() {
      const of = offer(here.x, here.z); if (!of?.can) return false
      doing = { work: of.work, t: 0, long: TAKES[of.work] }; o.begins?.(of.work, doing.long)
      // The field changes while one works. Only the money of the sale comes at the end.
      if (of.work !== 'sell') season = work(season, of.work)
      dirty = true; refresh(); return true
    },
    skipNight() { if (!isNight() || over(season) || skip > 0) return; const h = time() % 24; skip = (h >= PACE.evening ? 24 : 0) + PACE.morning - h; dirty = true; refresh() },
    update(dt, person) {
      dt = Math.min(Math.max(dt, 0), 1); here = { x: person.x, z: person.z }
      if (doing && (doing.t += dt) >= doing.long) finish(doing)
      if (!over(season)) {
        let go = (dt * 24) / PACE.day; if (skip > 0) { go = Math.min(skip, dt * PACE.night); skip = skip - go < 1e-6 ? 0 : skip - go }
        part += go; while (part >= 1 - 1e-9 && !over(season)) { part = Math.max(0, part - 1); hourGoes() }
      }
      // A hint stands at the top for a while, then it rests in the panel until it is done.
      const next = lesson(); if (next !== hint) { hint = next; dirty = true } if (resting > 0 && (resting -= dt) <= 0) dirty = true
      if (hint && hint !== told) { told = hint; resting = 9; o.say(hint, { stays: 9 }); dirty = true } else if (!hint && told) { if (resting > 0) o.say(null); told = ''; resting = 0 }
      if (dirty || shown.night !== isNight() || (shown.skipping && !skip) || !same(shown.offer, offer(here.x, here.z))) { dirty = false; refresh() }
    },
    again(next, of) { hours = next; year = of; season = newSeason(season.money); part = 0; skip = 0; doing = null; wordsOf = -1; dawn(); read(); save(); dirty = true; hint = null; told = ''; refresh() },
  }
}
export type { Gate, Season, Work }
