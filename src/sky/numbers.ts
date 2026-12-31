/** From the weather and the height of the sun to the numbers of the sky and the light. Pure functions, tested without a picture. */
import { isStorm, mistOf, snowShare, type Weather } from '../data/weather'

export const clamp01 = (x: number): number => Math.min(1, Math.max(0, x))
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t
/** 0 at a, 1 at b, soft at both ends. a may be the larger one. */
export const ramp = (a: number, b: number, x: number): number => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t) }
/** A value between the points of a table. */
export function along(table: readonly (readonly [number, number])[], x: number): number {
  if (x <= table[0]![0]) return table[0]![1]
  for (let i = 1; i < table.length; i++) { const [a, from] = table[i - 1]!, [b, to] = table[i]!; if (x <= b) return mix(from, to, (x - a) / (b - a)) }
  return table[table.length - 1]![1]
}
export const degreesUp = (up: number): number => (Math.asin(Math.min(1, Math.max(-1, up))) * 180) / Math.PI

export interface SkyNumbers {
  /** Share of the sky that low clouds and thin high clouds take. */
  cover: number; high: number
  /** 0 blue .. 1 grey sky. How dark a thick cloud makes the day, 0..1. */
  grey: number; dark: number
  mist: number; storm: boolean
  /** How much of what falls is snow, 0..1. */
  snow: number
  /** Dust in hot dry air. */
  hot: number
  hazeFrom: number; hazeTo: number
  night: number
  /** Strength of the lights: straight from the sun, and from all of the sky. */
  sun: number; fill: number
  /** Metres a second to the east and to the south. */
  windX: number; windZ: number
}
/** By the height of the sun in degrees. */
const SUN = [[-1, 0], [1, 0.45], [4, 1.35], [10, 2.2], [20, 2.7], [35, 2.95]] as const
const FILL = [[-14, 0.42], [-8, 0.5], [-4, 0.74], [0, 0.98], [6, 1.18], [20, 1.4], [40, 1.5]] as const

export function skyNumbers(w: Weather, up: number): SkyNumbers {
  const deg = degreesUp(up), mist = mistOf(w, up), rains = ramp(0, 1.5, w.rain), storm = isStorm(w), snow = snowShare(w)
  // it does not rain from a clear sky, whatever the reading says
  const cover = Math.max(clamp01(w.clouds), rains * 0.92), grey = ramp(0.6, 1, cover), 
    // snow lets much light through, and is itself light: the sky is brighter than in rain. But one sees less far in it
    dark = 0.62 * ramp(1, 45, w.rain) * (storm ? 1 : 0.8) * (1 - 0.8 * snow) - 0.1 * snow * rains, falls = w.rain * (1 + 5 * snow)
  const clear = 14_000 * (1 - 0.35 * ramp(70, 98, w.humidity)), wet = clear * (900 / clear) ** (Math.min(1, falls / 50) ** 0.5), hazeTo = wet * (280 / wet) ** mist
  const a = (w.from * Math.PI) / 180, speed = w.wind / 3.6
  return {
    cover, high: 0.25 + 0.5 * ramp(0.05, 0.5, w.clouds), grey, dark, mist, storm, snow, hot: ramp(34, 41, w.temperature) * ramp(55, 30, w.humidity),
    hazeFrom: hazeTo * mix(0.25, 0.03, Math.max(mist, 0.6 * ramp(0, 20, falls))), hazeTo, night: ramp(1, -7, deg),
    sun: along(SUN, deg) * (1 - 0.93 * ramp(0.45, 0.98, cover)) * (1 - 0.6 * mist), fill: along(FILL, deg) * (1 + 0.3 * grey + 0.2 * mist) * (1 - dark),
    windX: -Math.sin(a) * speed, windZ: Math.cos(a) * speed,
  }
}
/** How wet the ground is after `dt` seconds: soon in rain, and dry again only after a quarter of an hour or more. Snow does not make it wet, and what is wet freezes. */
export function wetAfter(wet: number, w: Weather, dt: number): number {
  const goal = ramp(0, 2, w.rain * (1 - snowShare(w))) * ramp(-1.5, 0.5, w.temperature)
  if (goal > wet) return goal + (wet - goal) * Math.exp((-dt * (0.6 + w.rain)) / 90)
  const drying = (0.4 + Math.max(0, w.temperature) / 30 + w.wind / 30) * (1.15 - w.humidity / 100) / 900 + ramp(0, -3, w.temperature) / 240
  return Math.max(goal, wet - dt * drying)
}

const MEASURED = ['snowfall', 'snowDepth', 'freezing', 'elevation'] as const, KEYS = ['temperature', 'humidity', 'rain', 'wind', 'from', 'clouds', ...MEASURED] as const
/** Weather that goes over slowly to another one. `set` may be called in each frame: only another goal starts a new change. */
export interface Slow { now: Weather; /** True when it was a new goal. */ set: (goal: Weather, seconds: number) => boolean; step: (dt: number) => void }
export function createSlow(first: Weather): Slow {
  const now = { ...first }; let from = { ...first }, goal = { ...first }, long = 0, gone = 0
  const at = (t: number) => {
    const s = ramp(0, 1, t)
    for (const k of ['temperature', 'humidity', 'wind', 'clouds'] as const) now[k] = mix(from[k], goal[k], s)
    // the short way around
    now.from = (((from.from + (((goal.from - from.from + 540) % 360) - 180) * s) % 360) + 360) % 360
    // clouds come first and then their rain. When it ends, the rain ends first
    now.rain = mix(from.rain, goal.rain, goal.rain > from.rain ? ramp(0.4, 1, t) : ramp(0, 0.6, t))
  }
  return {
    now,
    set: (to, seconds) => {
      if (KEYS.every((k) => to[k] === goal[k]) && (seconds > 0 || gone >= long)) return false
      from = { ...now }; goal = { ...to }; long = Math.max(0, seconds); gone = 0; if (!long) Object.assign(now, goal)
      // what was measured of the snow is not drawn itself. The snow line that follows from it slides by its own time
      for (const k of MEASURED) now[k] = goal[k]
      return true
    },
    step: (dt) => { if (gone >= long) return; gone += dt; if (gone >= long) Object.assign(now, goal); else at(gone / long) },
  }
}
