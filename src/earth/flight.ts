/** The way from space down to a place and back up, as pure calculation from start, end and time. */
import type { Place } from '../world/geo'
import { apart, between, clamp, RADIUS_KM, stand, standing, type View } from './view'
/** Seconds and kilometres of the way. */
export const FLIGHT = { turnLeast: 1.5, turnMost: 3, fall: 3.2, rise: 3, end: 40, /** The veil of cloud closes between these heights. */ veilFrom: 150, veilTo: 52, /** The fall begins when so much of the turn is over: so both become one movement. */ overlap: 0.8 }
export interface Flight { seconds: number; /** When the blue dot drops. */ dotAt: number; at(t: number): View; veil(t: number): number }

const soft = (t: number) => { const c = clamp(t, 0, 1); return c * c * c * (c * (c * 6 - 15) + 10) }
const step = (a: number, b: number, v: number) => { const c = clamp((v - a) / (b - a), 0, 1); return c * c * (3 - 2 * c) }
/** 0 above the clouds, 1 in the middle of them. */
export const veilAt = (km: number) => step(Math.log(FLIGHT.veilFrom), Math.log(FLIGHT.veilTo), Math.log(Math.max(km, 1)))

/** Down. `cruise`: the height, in Earth radii, from which one sees the whole Earth: a long way goes over it, a short one stays low. */
export function planFlight(from: View, to: Place, cruise: number): Flight {
  const angle = apart(from, to), a = stand(from), b = stand({ ...to, heading: 0 }), turn = clamp(FLIGHT.turnLeast + (FLIGHT.turnMost - FLIGHT.turnLeast) * angle / 150, FLIGHT.turnLeast, FLIGHT.turnMost)
  // Heights are felt as a share of themselves, so everything is reckoned with their logarithm.
  const start = Math.log(from.height), end = Math.log(FLIGHT.end / RADIUS_KM), top = Math.max(start, Math.min(Math.log(cruise), Math.log(Math.max(0.02, angle / 57 * 0.9)))), falls = turn * FLIGHT.overlap, seconds = falls + FLIGHT.fall
  const at = (t: number): View => {
    const up = start + (top - start) * soft(t / falls), height = Math.exp(up + (end - up) * soft((t - falls) / FLIGHT.fall))
    if (t >= seconds) return { ...to, heading: 0, height: Math.exp(end) }
    return { ...standing(between(a, b, soft(t / turn))), height }
  }
  return { seconds, dotAt: turn * 0.72, at, veil: (t) => veilAt(at(t).height * RADIUS_KM) }
}
/** Straight up again, out of the clouds. */
export function planRise(from: Place, height: number): Flight {
  const a = Math.log(FLIGHT.end / RADIUS_KM), b = Math.log(height), at = (t: number): View => ({ ...from, heading: 0, height: Math.exp(a + (b - a) * soft(0.08 + 0.92 * clamp(t / FLIGHT.rise, 0, 1))) })
  return { seconds: FLIGHT.rise, dotAt: 0, at, veil: (t) => veilAt(at(t).height * RADIUS_KM) }
}
