/** What drives and what flies: each kind has its own motor, its own horn, and wheels or water under it. One's own vehicle and those of others are made with the same few tools. */
import { brush, flow, glide, layer, tone, type Kit, type Layer, type Turning } from './kit'
import { gearFor, part01, turns, type Heard } from './plan'

export type Vehicle = 'jeep' | 'motorbike' | 'bicycle' | 'car' | 'auto' | 'van' | 'truck' | 'bus' | 'boat' | 'helicopter' | 'balloon' | 'glider'
/** `speed`: 1 is 27 metres a second. `gas`: for a balloon the burner. `slip`: 0..1, how much the wheels slide. */
export interface Drive { kind: Vehicle; speed: number; gas: number; rough: boolean; brakes: boolean; slip: number }
interface Make {
  noise: Turning | null; loud: number
  /** How fast it idles, and how many times faster it turns at the end of each gear. */ idle: number; top: number
  /** Hertz: what one hears of it with the foot off the gas, and how much more with it. */ dark: number; opens: number
  /** This is its full speed, as `speed` counts. */ fast: number
  wheels: number; /** How much of the wind one feels. */ wind: number
  /** What is done before it goes: a door, and a starter. */ door: number; starter: number
  /** Metres after which others hear half of it. */ reach: number
  horn: ((k: Kit, t: number) => void) | null
  /** It flies: no wheels, and no gears. `spins`: seconds until the rotor turns fast. `whine`: the turbine over it. `glides`: without gas its motor is off in the air. `burns`: it has no motor but a flame. */
  air?: { spins?: number; whine?: number; glides?: boolean; burns?: number }
}
const note = (k: Kit, t: number, f: number, pan: number, hold: number, peak = 0.085) => { tone(k, { t, type: 'triangle', from: f * 0.985, to: f, peak, attack: 0.03, hold, release: 0.15, pan, far: 0.35 }); tone(k, { t, from: f * 3, peak: peak * 0.15, attack: 0.04, hold, release: 0.13, pan }) }
/** The large horns push the air out of a pipe: many high tones in it. */
const pipe = (k: Kit, t: number, f: number, pan: number, hold: number) => { note(k, t, f, pan, hold, 0.075); tone(k, { t, from: f * 2, peak: 0.03, attack: 0.05, hold, release: 0.14, pan, far: 0.4 }); tone(k, { t, from: f * 5, peak: 0.007, attack: 0.06, hold, release: 0.1, pan }) }
const MAKES: Record<Vehicle, Make> = {
  jeep: { noise: 'engine', loud: 0.17, idle: 1, top: 2.3, dark: 680, opens: 380, fast: 1, wheels: 1, wind: 0.5, door: 0.7, starter: 0.5, reach: 20, horn: (k, t) => { note(k, t, 311, -0.08, 0.34); note(k, t, 392, 0.08, 0.34) } },
  motorbike: { noise: 'single', loud: 0.15, idle: 1, top: 3.5, dark: 760, opens: 1500, fast: 1.1, wheels: 0.5, wind: 1, door: 0, starter: 0.3, reach: 22, horn: (k, t) => { note(k, t, 415, 0, 0.2, 0.07); tone(k, { t, from: 415 * 5, peak: 0.008, attack: 0.03, hold: 0.2, release: 0.1 }) } },
  bicycle: { noise: null, loud: 0, idle: 0, top: 1, dark: 0, opens: 0, fast: 0.35, wheels: 0.45, wind: 0.8, door: 0, starter: 0, reach: 4, horn: (k, t) => { for (const at of [0, 0.15]) for (const [f, peak, release] of [[2310, 0.05, 0.5], [3080, 0.022, 0.34], [5390, 0.01, 0.16]] as const) tone(k, { t: t + at, from: f, peak, attack: 0.002, release, pan: 0.05, far: 0.3 }) } },
  car: { noise: 'smooth', loud: 0.13, idle: 0.95, top: 3.2, dark: 620, opens: 700, fast: 1.3, wheels: 0.9, wind: 0.25, door: 0.55, starter: 0.35, reach: 12, horn: (k, t) => { note(k, t, 392, -0.06, 0.28, 0.075); note(k, t, 494, 0.06, 0.28, 0.07) } },
  auto: { noise: 'buzz', loud: 0.082, idle: 0.95, top: 2.6, dark: 1250, opens: 1500, fast: 0.55, wheels: 0.5, wind: 0.5, door: 0, starter: 0.4, reach: 18, horn: (k, t) => { for (const at of [0, 0.2]) { note(k, t + at, 494, 0, 0.07, 0.06); note(k, t + at, 622, 0, 0.07, 0.035) } } },
  van: { noise: 'engine', loud: 0.15, idle: 1.08, top: 2.3, dark: 560, opens: 420, fast: 1.1, wheels: 1, wind: 0.25, door: 0.8, starter: 0.4, reach: 15, horn: (k, t) => { note(k, t, 349, -0.06, 0.32); note(k, t, 440, 0.06, 0.32, 0.07) } },
  truck: { noise: 'heavy', loud: 0.21, idle: 0.9, top: 2, dark: 640, opens: 620, fast: 0.8, wheels: 1.2, wind: 0.25, door: 1, starter: 0.6, reach: 28, horn: (k, t) => { pipe(k, t, 165, -0.1, 0.7); pipe(k, t, 208, 0.1, 0.7) } },
  bus: { noise: 'heavy', loud: 0.18, idle: 1, top: 2, dark: 720, opens: 620, fast: 0.85, wheels: 1.1, wind: 0.2, door: 0.9, starter: 0.6, reach: 25, horn: (k, t) => { pipe(k, t, 233, -0.08, 0.26); pipe(k, t + 0.34, 294, 0.08, 0.5) } },
  boat: { noise: 'outboard', loud: 0.11, idle: 1, top: 2.7, dark: 780, opens: 900, fast: 0.55, wheels: 0, wind: 0.6, door: 0, starter: 0.5, reach: 22, horn: (k, t) => { pipe(k, t, 147, 0, 1); tone(k, { t, from: 146.1, type: 'triangle', peak: 0.05, attack: 0.08, hold: 1, release: 0.2 }) } },
  helicopter: { noise: 'rotor', loud: 0.14, idle: 1, top: 1.16, dark: 1900, opens: 1500, fast: 0.9, wheels: 0, wind: 0.5, door: 0.45, starter: 0.7, reach: 75, horn: null, air: { spins: 4.5, whine: 1.6 } },
  balloon: { noise: null, loud: 0, idle: 0, top: 1, dark: 0, opens: 0, fast: 0.25, wheels: 0, wind: 0.6, door: 0, starter: 0, reach: 40, horn: null, air: { burns: 0.34 } },
  // A small motor with a propeller before it: it drones, and in the air one can switch it off.
  glider: { noise: 'smooth', loud: 0.14, idle: 1.9, top: 1.9, dark: 1150, opens: 1500, fast: 0.75, wheels: 0, wind: 1.5, door: 0, starter: 0.35, reach: 45, horn: null, air: { glides: true } },
}
export const VEHICLES = Object.keys(MAKES) as Vehicle[]
const soon = (k: Kit) => k.ctx.currentTime + 0.02
export const reachOf = (kind: Vehicle): number => MAKES[kind]?.reach ?? 15
export const playHorn = (k: Kit, kind: Vehicle): void => MAKES[kind]?.horn?.(k, soon(k))
/** What flies has no horn. */
export const hasHorn = (kind: Vehicle): boolean => !!MAKES[kind]?.horn
export const flies = (kind: Vehicle): boolean => !!MAKES[kind]?.air

function door(k: Kit, t: number, size: number): void {
  brush(k, { t, noise: 'brown', type: 'lowpass', from: 420 - 190 * size, to: 110, peak: 0.55 * (0.6 + 0.4 * size), attack: 0.005, release: 0.1 + 0.06 * size, pan: -0.15 })
  brush(k, { t: t + 0.008, noise: 'pink', from: 1900 - 700 * size, q: 1.1, peak: 0.13, attack: 0.003, release: 0.05, pan: -0.15, far: 0.15 })
}
/** The little motor that turns the large one until it runs by itself. */
function start(k: Kit, t: number, seconds: number, size: number): void { brush(k, { t, noise: 'buzz', type: 'bandpass', from: 620 - 180 * size, to: 760 - 180 * size, q: 0.9, rate: 0.56 - 0.12 * size, peak: 0.34, attack: 0.03, hold: seconds - 0.12, release: 0.09, grains: Math.round(seconds * 20) }) }
/** The brakes of a bus or a truck let their air out. */
const sigh = (k: Kit, t: number) => brush(k, { t, noise: 'white', type: 'highpass', from: 3400, to: 1700, q: 0.4, peak: 0.1, attack: 0.012, hold: 0.07, release: 0.42, far: 0.25 })
function bump(k: Kit, t: number, hard: number): void {
  brush(k, { t, noise: 'brown', type: 'lowpass', from: 380, to: 90, peak: 0.5 + 0.5 * hard, attack: 0.004, release: 0.2, far: 0.2 }); brush(k, { t: t + 0.006, noise: 'pink', from: 1250, to: 520, q: 0.6, peak: 0.12 + 0.3 * hard, attack: 0.003, release: 0.17, grains: 7, far: 0.3 })
  if (hard > 0.4) tone(k, { t, from: 210, to: 168, peak: 0.07 * hard, attack: 0.003, release: 0.3, far: 0.3 })
}

export interface Motor {
  /** Something of it is still to be heard. */ readonly on: boolean
  /** As often as one likes. `loud`: 0..1, how much of it arrives. `bend`: higher when it comes nearer. null: nobody drives it any more. */
  set: (d: Drive | null, loud?: number, bend?: number) => void
}
/** `mine`: one sits in it. Then the wind, the door and the wheels that slide are heard too. */
export function createMotor(k: Kit, mine: boolean): Motor {
  let kind: Vehicle | null = null, gear = 0, rate = 0, was = 0, last = -1e9, runs = 0, still = true
  let turning: AudioParam | null = null, dark: AudioParam | null = null, rolls: AudioParam | null = null, clicks: AudioParam | null = null, blows: AudioParam | null = null, sings: AudioParam | null = null, flame: AudioParam | null = null
  const make = () => MAKES[kind ?? 'jeep']
  const water = () => kind === 'boat'
  const build = (): Record<'motor' | 'wheels' | 'free' | 'wind' | 'skid' | 'whine' | 'flame', Layer> => ({
    motor: layer(k, (to) => { const m = make(), a = flow(k, m.noise ?? 'engine', m.idle, [['lowpass', m.dark, 0.5]], to, m.loud); turning = a.source.playbackRate; dark = a.filters[0]!.frequency; return [a.source] }),
    wheels: layer(k, (to) => { if (water()) { const a = flow(k, 'pink', 0.8, [['lowpass', 900, 0.4]], to, 0.17), b = flow(k, 'bubbles', 1.25, [['lowpass', 1900, 0.4]], to, 0.05); rolls = a.filters[0]!.frequency; return [a.source, b.source] } const a = flow(k, 'pink', 0.9, [['bandpass', 650, 0.5]], to, 0.2); rolls = a.filters[0]!.frequency; return [a.source] }),
    // The free wheel of a bicycle ticks as long as nobody pedals.
    free: layer(k, (to) => { const a = flow(k, 'ticks', 1, [['bandpass', 3200, 0.5]], to, 0.055); clicks = a.source.playbackRate; return [a.source] }),
    wind: layer(k, (to) => { const a = flow(k, 'pink', 1, [['bandpass', 420, 0.45], ['lowpass', 2600, 0.4]], to, 0.3); blows = a.filters[0]!.frequency; return [a.source] }),
    skid: layer(k, (to) => { const tar = flow(k, 'white', 1, [['bandpass', 1020, 7]], to, 0.2), high = flow(k, 'white', 0.9, [['bandpass', 1530, 9]], to, 0.1), low = flow(k, 'pink', 1, [['lowpass', 1500, 0.4]], to, 0.1); return [tar.source, high.source, low.source] }),
    whine: layer(k, (to) => { const a = flow(k, 'white', 1, [['bandpass', 2100, 22]], to, 1), b = flow(k, 'white', 0.9, [['bandpass', 3250, 26]], to, 0.5); sings = a.filters[0]!.frequency; return [a.source, b.source] }),
    // A large gas flame: it roars deep, and it hisses.
    flame: layer(k, (to) => { const a = flow(k, 'pink', 0.85, [['lowpass', 950, 0.5]], to, 1), b = flow(k, 'brown', 1.5, [['lowpass', 260, 0.6]], to, 0.7), c = flow(k, 'white', 1, [['bandpass', 2900, 0.5]], to, 0.1); flame = a.filters[0]!.frequency; return [a.source, b.source, c.source] }),
  })
  let l = build()
  const parts = ['motor', 'wheels', 'free', 'wind', 'skid', 'whine', 'flame'] as const
  return {
    get on() { return parts.some((p) => l[p].on) },
    set(d, loud = 1, bend = 1) {
      const t = k.ctx.currentTime, gone = t - last
      if (!d || (kind && d.kind !== kind)) {
        if (kind) { const m = make(); for (const p of parts) l[p].level(0, p === 'motor' || p === 'whine' ? (m.air?.spins ? 1.6 : 0.7) : 0.5); if (turning) glide(turning, rate * 0.6, t, m.air?.spins ? 1.4 : 0.5); if (mine && m.door && Math.abs(was) < 0.08) door(k, t + 0.4, m.door); kind = null; l = build(); turning = dark = rolls = clicks = blows = sings = flame = null; gear = rate = was = 0 }
        if (!d) return
      }
      if (!MAKES[d.kind]) return
      const speed = part01(d.speed), gas = part01(d.gas)
      if (!kind) {
        kind = d.kind; still = true; was = speed; runs = t; const m = make()
        // Who drives off at once does not wait for the starter.
        if (mine && speed < 0.05) { let at = soon(k); if (m.door) { door(k, at, m.door); at += 0.34 } if (m.noise) { start(k, at, m.starter, m.door); runs = at + m.starter - 0.06 } }
      }
      const m = make(), at = part01(speed / m.fast); last = t
      // It was fast, and a moment later it is not: it has hit something.
      if (mine && gone < 0.3 && was - speed > 0.1) bump(k, soon(k), part01((was - speed - 0.1) / 0.35))
      if (speed > 0.06) still = false; else if (mine && !still && speed < 0.012) { still = true; if (kind === 'bus' || kind === 'truck') sigh(k, soon(k)) } was = speed
      if (m.noise) {
        const air = m.air, /* in the air, and no gas */ off = !!air?.glides && gas < 0.04 && speed > 0.15, go = (t >= runs || speed > 0.05) && !off, /* how far the rotor has come */ up = air?.spins && mine ? part01((t - runs) / air.spins) ** 0.7 : 1, first = part01(1 - (t - runs) / 0.7) * (mine ? 1 : 0); gear = gearFor(at, gear)
        const pulls = air ? part01(0.75 * gas + 0.25 * at) : (turns(at, gas, gear) - 1) / 1.3, want = m.idle * (1 + pulls * (m.top - 1) + (air?.spins ? 0 : 0.5 * first * (1 - at))) * (0.35 + 0.65 * up) * (1 + 0.018 * Math.sin(t * 2.3) + 0.012 * Math.sin(t * 5.1)) * bend; rate = Math.abs(want - rate) > 0.004 * m.idle ? want : rate
        l.motor.level(go ? loud * (0.62 + 0.2 * at + 0.18 * Math.max(gas, first * 0.6)) * (0.4 + 0.6 * up) : 0, off ? 0.9 : 0.5); if (turning) glide(turning, rate, t, 0.5); if (dark) glide(dark, m.dark + 0.35 * m.dark * at + m.opens * gas, t, 0.45)
        if (air?.whine) { l.whine.level(go ? loud * air.whine * (0.25 + 0.55 * up + 0.2 * gas) : 0, 0.9); if (sings) glide(sings, (900 + 1200 * up + 160 * gas) * bend, t, 0.6) }
      } else if (m.air?.burns) { l.flame.level(gas > 0.06 ? loud * m.air.burns * (0.55 + 0.45 * gas) : 0, gas > 0.06 ? 0.07 : 0.22); if (flame) glide(flame, 600 + 700 * gas, t, 0.2) } else { l.free.level(speed > 0.02 && gas < 0.05 ? loud * part01(0.4 + at) : 0, 0.15); if (clicks) glide(clicks, 0.45 + 2.6 * at, t, 0.3) }
      const roll = speed > 0.01 ? loud * (water() ? 0.9 * part01(0.25 + at) : m.wheels * speed ** 1.2 * (d.rough ? 1 : 0.7)) : 0; l.wheels.level(roll, 0.6); if (rolls) glide(rolls, water() ? 620 + 900 * at : d.rough ? 380 : 750, t, 0.6)
      if (!mine) return
      l.wind.level(m.wind * speed ** 1.8, 0.7); if (blows) glide(blows, 340 + 420 * speed, t, 0.8)
      l.skid.level(water() || m.air || d.rough ? 0 : part01((d.slip - 0.3) / 0.6) * part01(speed * 4) * (d.brakes || d.slip > 0.6 ? 1 : 0.6), 0.14)
    },
  }
}

/** A place somewhere around: what sounds there comes from its side, and far away only its deep tones are left. */
export interface Place { kit: Kit; put: (h: Heard) => void; free: () => void }
export function placeIn(k: Kit): Place {
  const pan = k.ctx.createStereoPanner(), dull = k.ctx.createBiquadFilter(), now = k.ctx.currentTime; dull.type = 'lowpass'; dull.Q.value = 0.4; dull.connect(pan); pan.connect(k.out); let first = true
  return { kit: { ...k, out: dull }, put(h) { const t = k.ctx.currentTime, f = 12000 * 0.035 ** h.dull; if (first) { first = false; pan.pan.setValueAtTime(h.pan, now); dull.frequency.setValueAtTime(f, now) } else { glide(pan.pan, h.pan, t, 0.3); glide(dull.frequency, f, t, 0.4) } }, free() { dull.disconnect(); pan.disconnect() } }
}
