/** The rules of the farm, without pictures. The same choices with the same weather always give the same result. */
import { VALUES as V } from './values'

export interface Hour { temperature: number; humidity: number; rain: number; wind: number }
export type Stage = 'bare' | 'prepared' | 'growing' | 'yard' | 'sacks' | 'loaded' | 'sold'
export type Gate = 'closed' | 'in' | 'out'
export type Work = 'prepare' | 'sow' | 'weed' | 'harvest' | 'pack' | 'load' | 'sell' | Gate
export interface Season {
  hour: number; stage: Stage; gate: Gate; money: number; spent: number
  /** 0..1 each. `flat`: the share that a storm has laid down. */
  growth: number; health: number; weeds: number; flat: number; fallen: number
  /** mm on the field, hours in a row that were too dry or too deep, share of water in the grain. */
  water: number; dryHours: number; deepHours: number; grain: number
  /** Kilos, once it is cut. */
  kilos: number; earned: number
  /** Health at the start of each day, for the best and the worst day. */
  days: number[]; lost: { dry: number; deep: number; weeds: number; storm: number; late: number; wet: number }
}
const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v))
export const day = (s: Season) => Math.floor(s.hour / 24)
export const over = (s: Season) => s.stage === 'sold' || day(s) >= V.days
export const look = (s: Season): 'bare' | 'wet' | 'seedling' | 'green' | 'golden' | 'flat' | 'cut' => s.stage === 'bare' ? 'bare' : s.stage === 'prepared' ? 'wet' : s.stage !== 'growing' ? 'cut' : s.flat > 0.4 ? 'flat' : s.growth < 0.2 ? 'seedling' : s.growth < V.ripeFrom - 0.06 ? 'green' : 'golden'

export const newSeason = (money: number = V.money): Season => ({
  hour: 0, stage: 'bare', gate: 'closed', money: Math.max(money, V.least), spent: 0, growth: 0, health: 1, weeds: 0, flat: 0, fallen: 0, water: 0, dryHours: 0, deepHours: 0, grain: V.grain.field, kilos: 0, earned: 0, days: [],
  lost: { dry: 0, deep: 0, weeds: 0, storm: 0, late: 0, wet: 0 },
})

/** One hour goes by. */
export function pass(before: Season, w: Hour, underRoof = false): Season {
  if (over(before)) return before
  const s: Season = { ...before, lost: { ...before.lost }, days: before.hour % 24 === 0 ? [...before.days, before.health] : before.days }
  s.hour++
  const rain = clamp(w.rain, 0, 200), leaves = V.water.ground + Math.max(0, w.temperature - 10) * V.water.air
  s.water += rain - leaves
  if (s.gate === 'in' && s.water < V.water.level) s.water = Math.min(V.water.level, s.water + V.water.in)
  if (s.gate === 'out') s.water -= V.water.out
  s.water = clamp(s.water, 0, V.water.wall)
  if (s.stage === 'growing') {
    const [a, b] = V.warm, t = w.temperature, warmth = t < a ? clamp((t - V.cold) / (a - V.cold)) : t > b ? clamp((V.hot - t) / (V.hot - b)) : 1
    s.weeds = clamp(s.weeds + V.weeds.grow * (s.water > 25 ? V.weeds.underWater : 1) * (1 - s.weeds * 0.5))
    s.growth = clamp(s.growth + (warmth * (1 - 0.35 * s.weeds) * (0.55 + 0.45 * s.health)) / V.ripe)
    s.dryHours = s.water < V.water.dry && s.growth < 0.93 ? s.dryHours + 1 : 0; s.deepHours = s.water > V.water.deep ? s.deepHours + 1 : 0
    const flower = s.growth > V.flower[0] && s.growth < V.flower[1] ? 2 : 1, harm = (key: 'dry' | 'deep' | 'weeds', much: number) => { const h = Math.min(s.health, much); s.health -= h; s.lost[key] += h }
    if (s.dryHours > V.water.patience) harm('dry', V.harm.dry * flower)
    if (s.deepHours > V.water.patience) harm('deep', V.harm.deep * flower)
    if (s.weeds > 0.35) harm('weeds', V.harm.weeds * (s.weeds - 0.35) * 1.5)
    if (!s.dryHours && !s.deepHours && s.weeds < 0.3) s.health = clamp(s.health + V.heal)
    if (s.growth > V.ripeFrom) {
      if (w.wind > V.storm.wind) { const lies = Math.min(1 - s.flat, V.storm.flat * ((w.wind - V.storm.wind) / 6 + 0.5) * (rain > 0.5 ? V.storm.rain : 1)); s.flat += lies; s.lost.storm += lies }
      if (s.growth >= 1) { const f = Math.min(1 - s.fallen, V.over); s.fallen += f; s.lost.late += f }
      s.grain = clamp(s.grain + rain * V.grain.rain - V.grain.dries * 0.35 * dries(w), V.grain.good + 0.02, V.grain.most)
    }
  }
  // Cut rice dries in the sun and gets wet in the rain, on the yard and on the open jeep. In sacks at home it is under a roof.
  if (s.stage === 'yard' || (s.stage === 'loaded' && !underRoof)) { const wet = Math.min(V.grain.most - s.grain, rain * V.grain.rain * (s.stage === 'yard' ? V.grain.sheet : 1)); s.grain += wet; if (s.stage === 'loaded') s.lost.wet += wet; else s.grain = clamp(s.grain - V.grain.dries * dries(w), 0.12, V.grain.most) }
  return s
}
const dries = (w: Hour) => (w.rain > 0.05 ? 0 : clamp((w.temperature - 18) / 14) * clamp((98 - w.humidity) / 35) * (0.7 + 0.3 * clamp(w.wind / 15)))

/** What can be done now. */
export function can(s: Season, work: Work): boolean {
  if (over(s)) return false
  const pays = (n: number) => s.money >= n
  switch (work) {
    case 'prepare': return s.stage === 'bare' && pays(V.cost.prepare)
    case 'sow': return s.stage === 'prepared' && pays(V.cost.sow)
    case 'weed': return s.stage === 'growing' && s.weeds > 0.05 && pays(V.cost.weed)
    // Nobody is kept from the harvest by an empty purse: the helpers wait for their money until the sale.
    case 'harvest': return s.stage === 'growing' && s.growth > 0.7
    case 'pack': return s.stage === 'yard'
    case 'load': return s.stage === 'sacks'
    case 'sell': return s.stage === 'loaded'
    default: return s.gate !== work && (s.stage === 'prepared' || s.stage === 'growing')
  }
}
export function work(before: Season, what: Work): Season {
  if (!can(before, what)) return before
  const s = { ...before, lost: { ...before.lost } }, pay = (n: number) => { s.money -= n; s.spent += n }
  switch (what) {
    case 'prepare': pay(V.cost.prepare); s.stage = 'prepared'; break
    case 'sow': pay(V.cost.sow); s.stage = 'growing'; s.growth = 0.02; s.health = 1; s.weeds = 0; break
    case 'weed': pay(V.cost.weed); s.weeds *= 0.12; break
    case 'harvest': pay(V.cost.harvest); s.kilos = V.best * s.health * clamp((s.growth - 0.55) / 0.42) * (1 - s.flat * V.lost) * (1 - s.fallen); s.stage = 'yard'; s.gate = 'closed'; break
    case 'pack': s.stage = 'sacks'; break
    case 'load': s.stage = 'loaded'; break
    case 'sell': s.earned = Math.round(s.kilos * V.price * clamp(1 - Math.max(0, s.grain - V.grain.good) * V.grain.penalty, 0.15)); s.money += s.earned; s.stage = 'sold'; break
    default: s.gate = what
  }
  return s
}
export const sacks = (s: Season) => Math.ceil(s.kilos / V.sack)

/** The forecast for the next two days: the real days, with a fixed random error. Right most of the time, as in real life. */
export function forecast(hours: Hour[], from: number, seed: number): { rain: number; wind: number; words: string }[] {
  return [1, 2].map((k) => {
    const start = (Math.floor(from / 24) + k) * 24, part = hours.slice(start, start + 24); if (!part.length) return { rain: 0, wind: 0, words: 'no forecast' }
    let h = Math.imul(start ^ (seed * 7919), 2654435761) >>> 0; h ^= h >>> 15; const luck = (Math.imul(h, 2246822519) >>> 0) / 2 ** 32, wrong = luck < 0.12 + 0.1 * (k - 1)
    const real = part.reduce((a, b) => a + b.rain, 0), rain = wrong ? (real > 8 ? real * 0.1 : 18 + luck * 60) : real * (0.8 + 0.4 * luck), wind = Math.max(...part.map((p) => p.wind)) * (wrong ? 0.6 : 0.95 + 0.1 * luck)
    return { rain, wind, words: `${rain < 1 ? 'dry' : rain < 10 ? 'some rain' : rain < 40 ? 'rain' : 'heavy rain'}${wind > V.storm.wind ? ', strong wind' : ''}` }
  })
}

/** What to say at the end. */
export function summary(s: Season) {
  const grown = s.days.slice(0, V.days), change = grown.map((h, i) => (i ? h - grown[i - 1] : 0)), worst = change.indexOf(Math.min(...change, 0)), best = change.indexOf(Math.max(...change, 0))
  const help: [number, string][] = [[s.lost.dry, 'More water: open the gate before the field is dry.'], [s.lost.deep, 'Let water out after heavy rain.'], [s.lost.weeds, 'Weed earlier.'], [s.lost.storm * V.lost, 'Harvest before the storm.'], [s.lost.late, 'Harvest as soon as it is golden.'], [Math.max(0, s.grain - V.grain.good) * V.grain.penalty, s.lost.wet > 0.01 ? 'Drive to the market on a dry day.' : 'Dry the rice longer in the sun.']]
  help.sort((a, b) => b[0] - a[0])
  return { sacks: sacks(s), earned: s.earned, profit: s.earned - s.spent, best: best + 1, worst: worst + 1, help: s.stage !== 'sold' ? 'The season ended before the rice was sold.' : help[0][0] > 0.03 ? help[0][1] : 'Nothing. That was very good work.' }
}
