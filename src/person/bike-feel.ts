/** The numbers of all that one rides or drives, but the jeep: how it goes, and where one sits. Lengths in metres, seconds, and metres a second. x right, y up, z back; zero is the middle between the wheels, on the ground. */
import { flies, type DriveKind, type DriveLife } from '../assets/life'
import { EYE } from './jeep-feel'
import { feetFor, STOCK, type Vehicle } from './seats'

/** What moves with the rules of bike-rules.ts. All but the two bikes are solid like a box and hold themselves. */
export type BikeKind = 'motorbike' | 'bicycle' | DriveKind
/** These have fixed numbers. The others bring their own, see `DriveLife`. A bus can do both: older ones have none. */
type Fixed = 'motorbike' | 'bicycle' | 'bus'
export interface Feel {
  /** Fastest on tar and backwards (pushed with the feet), how quickly it gets faster and stops, how it slows down by itself. */
  top: number; back: number; go: number; stop: number; roll: number
  /** The smallest circle, and how hard it goes through a bend (metres a second squared): that decides how far it leans. */
  circle: number; bend: number
  /** Between the axles, half of the whole length, and the size of a wheel. */
  base: number; half: number; wheel: number
  /** On earth and grass it is so much slower. */
  rough: number
  /** Not a bike: half of its width, and how far it reaches from the middle between the axles. It hits things with all of its sides, from `low` to `high` over the ground, and it cannot lean into a bend. */
  box?: { wide: number; front: number; back: number; low: number; high: number }
  /** Half of the way between its left and right wheels: then it also leans with the ground. */
  track?: number
  /** Only a boat: so deep it lies in the water, and so deep the water has to be. */
  draft?: number; needs?: number
  /** Only what flies: metres a second up and down, radians a second around itself, and from how fast on it has to go to fly. 0: it can stay in one place in the air. */
  air?: { up: number; down: number; turn: number; lift: number }
}
export const FEEL: Record<Fixed, Feel> = {
  motorbike: { top: 25, back: 1.2, go: 5, stop: 7.5, roll: 0.5, circle: 2.6, bend: 6, base: 1.38, half: 1.02, wheel: 0.31, rough: 0.55 },
  bicycle: { top: 7.6, back: 0.9, go: 1.8, stop: 4.2, roll: 0.22, circle: 2, bend: 3.6, base: 1.06, half: 0.88, wheel: 0.335, rough: 0.7 },
  // From over the kerb up to the windows.
  bus: { top: 22, back: 3, go: 1.9, stop: 5.5, roll: 0.3, circle: 9.5, bend: 2.6, base: 5.64, half: 5.6, wheel: 0.5, rough: 0.5, box: { wide: 1.25, front: 5.02, back: 6.2, low: 0.65, high: 2.55 } },
}
/** How each kind goes, whatever its size. `lock`: how far the front wheels turn, in radians. With the way between the axles this gives the smallest circle, and it is never smaller than `circle`. */
const HOW: Record<DriveKind, { top: number; back: number; go: number; stop: number; roll: number; circle: number; lock: number; bend: number; rough: number }> = {
  car: { top: 31, back: 5, go: 4.4, stop: 8, roll: 0.5, circle: 3.4, lock: 0.62, bend: 6, rough: 0.5 },
  van: { top: 26, back: 4, go: 3.1, stop: 7, roll: 0.45, circle: 4.2, lock: 0.58, bend: 4.6, rough: 0.5 },
  auto: { top: 14, back: 2.2, go: 2.4, stop: 5.5, roll: 0.5, circle: 1.9, lock: 0.8, bend: 3.6, rough: 0.6 },
  truck: { top: 20, back: 3, go: 1.6, stop: 5, roll: 0.3, circle: 7, lock: 0.52, bend: 2.6, rough: 0.5 },
  bus: { top: 22, back: 3, go: 1.9, stop: 5.5, roll: 0.3, circle: 7, lock: 0.536, bend: 2.6, rough: 0.5 },
  boat: { top: 11, back: 2.5, go: 1.6, stop: 2, roll: 0.05, circle: 6, lock: 0.38, bend: 2.4, rough: 1 },
  helicopter: { top: 24, back: 6, go: 5, stop: 6, roll: 0.5, circle: 3, lock: 0.6, bend: 9, rough: 1 },
  balloon: { top: 6, back: 2.5, go: 1, stop: 1, roll: 0.2, circle: 3, lock: 0.6, bend: 3, rough: 1 },
  glider: { top: 20, back: 1.5, go: 3.4, stop: 5, roll: 1.6, circle: 4, lock: 0.5, bend: 7, rough: 1 },
}
const FLIES: Record<'helicopter' | 'balloon' | 'glider', NonNullable<Feel['air']>> = { helicopter: { up: 6, down: 6, turn: 1.25, lift: 0 }, balloon: { up: 3, down: 2.6, turn: 0.5, lift: 0 }, glider: { up: 3.6, down: 4, turn: 0.8, lift: 9.5 } }
/** Water under the boat, when it swims. And its floor is so far over the water, or one would see the water inside of it. */
const KEEL = 0.05, DRY = 0.08
/** The measures that count: its own ones, or those of a plain one of its kind. null: the numbers are fixed. */
export const measures = (kind: BikeKind, drive: DriveLife | null): DriveLife | null => drive ?? (kind === 'motorbike' || kind === 'bicycle' || kind === 'bus' ? null : STOCK[kind])
const fixed = (kind: BikeKind): Fixed => (kind === 'bicycle' || kind === 'bus' ? kind : 'motorbike')

const feels = new WeakMap<DriveLife, Feel>(), fits = new WeakMap<DriveLife, Fit>()
export function feelOf(kind: BikeKind, drive: DriveLife | null): Feel {
  const d = measures(kind, drive); if (!d) return FEEL[fixed(kind)]; const old = feels.get(d); if (old) return old
  const { lock, circle, ...how } = HOW[d.kind], { wide, front, back, high } = d.box, draft = d.kind === 'boat' ? Math.max(Math.min(d.draft ?? 0.3, d.floor - DRY), 0.04) : 0, low = draft ? draft + 0.1 : Math.min(Math.max(d.wheel * 0.9, 0.25), 0.65)
  const f: Feel = { ...how, circle: Math.max(circle, d.base / Math.tan(lock)), base: d.base, half: (front + back) / 2, wheel: d.wheel || 0.3, box: { wide, front, back, low, high: Math.max(high - 0.1, low + 0.3) }, ...(flies(d.kind) ? { air: FLIES[d.kind] } : draft ? { draft, needs: draft + KEEL } : { track: Math.max(d.half, 0.2) }) }
  feels.set(d, f); return f
}
export interface Fit { /** The middle of the hips. */ hips: [number, number, number]; /** The right hand; the left one is its mirror. */ hand: [number, number, number]; /** The right ankle. */ foot: [number, number, number]; /** How far the back leans to the front, in radians. */ lean: number; /** A little behind the real eyes, so that one sees the handlebar. */ eyes: { x: number; y: number; z: number } }
export const FIT: Record<Fixed, Fit> = {
  motorbike: { hips: [0, 0.905, 0.2], hand: [0.33, 1.045, -0.265], foot: [0.19, 0.43, 0.02], lean: 0.2, eyes: { x: 0, y: 1.47, z: 0.42 } },
  bicycle: { hips: [0, 0.985, 0.24], hand: [0.25, 1.03, -0.25], foot: [0.1, 0.2, 0.02], lean: 0.3, eyes: { x: 0, y: 1.5, z: 0.42 } },
  // The driver's seat is at the right, for in India one drives on the left.
  bus: { hips: [0.77, 1.65, -3.51], hand: [0.22, 2, -3.92], foot: [0.12, 1.19, -3.95], lean: -0.06, eyes: { x: 0.77, y: 2.3, z: -3.56 } },
}
/** From the hips to the shoulders and to the eyes, and how far an arm reaches with a bent elbow. */
const SHOULDER = 0.44, SIGHT = 0.65, ARM = 0.5
/** The eyes of who sits with the hips at this height. Under a low roof they are a little lower, so that one does not look through it. */
export const eyesAt = (hips: number, d: DriveLife): number => (d.box.high > hips + 0.5 ? Math.min(hips + SIGHT, d.box.high - 0.14) : hips + SIGHT)
export function fitOf(kind: BikeKind, drive: DriveLife | null): Fit {
  const d = measures(kind, drive); if (!d) return FIT[fixed(kind)]; const old = fits.get(d); if (old) return old
  const [x, y, z] = d.seat, [, hy, hz, , round] = d.helm, [up, ahead] = feetFor(y - d.floor, 0.68), aside = Math.max(round - 0.16, 0)
  // Who cannot reach the wheel leans to it.
  let lean = -0.14; while (lean < 0.5 && Math.hypot(aside, hy - y - SHOULDER * Math.cos(lean), hz - z + SHOULDER * Math.sin(lean)) > ARM) lean += 0.04
  const f: Fit = { hips: [x, y, z], hand: [round, hy, hz], foot: [0.12, y + up, Math.max(z - ahead, Math.min(0.32 - d.box.front, z - 0.16))], lean, eyes: { x, y: eyesAt(y, d), z: z - 0.05 } }; fits.set(d, f); return f
}
/** The sound of the motor: how high it is, 0 = it has none. */
const TONE: Record<BikeKind, number> = { motorbike: 1.45, bicycle: 0, car: 1.05, auto: 1.7, van: 0.92, truck: 0.62, bus: 0.72, boat: 1.25, helicopter: 0.5, balloon: 0, glider: 1.6 }
export const toneOf = (kind: BikeKind): number => TONE[kind]
/** The head of the fork, and how far it lies back. */
export const HEAD: Record<'motorbike' | 'bicycle', { y: number; z: number; rake: number }> = { motorbike: { y: 0.9, z: -0.42, rake: 0.43 }, bicycle: { y: 0.82, z: -0.385, rake: 0.29 } }
/** A steering wheel turns so much more than the front wheels; a handlebar turns with them. */
export const HELM = { turns: 2.4 }
/** What the hands hold on anything that is no bike. null: the handlebar of a bike, see `HEAD`. */
export function helmOf(kind: BikeKind, drive: DriveLife | null): Pick<DriveLife, 'helm' | 'bars'> | null { return kind === 'bus' && !drive ? BUS : measures(kind, drive) }
const BUS: Pick<DriveLife, 'helm' | 'bars'> = { helm: [0.77, 1.95, -3.96, 0.5, 0.23], bars: false }
/** The camera behind a bike is as far away as this. Anything larger is seen from so many times as far, and from so many metres higher, that all of it is in the picture. */
const NEAR = EYE.far * 0.8 ** 1.4
export function viewOf(kind: Vehicle, drive: DriveLife | null): { times: number; higher: number } {
  const d = kind === 'jeep' ? null : measures(kind, drive); if (d?.air) return { times: Math.max((d.box.back + 0.9 * Math.max(d.air.high, d.air.wide * 1.6) + 2.2) / NEAR, 1), higher: Math.max(0.45 * d.air.high - EYE.high, 0) }; return d ? { times: Math.max((d.box.back + 1.5 * d.box.high + 2.2) / NEAR, 1), higher: Math.max(0.75 * d.box.high - EYE.high, 0) } : kind === 'bus' ? { times: 2.7, higher: 1.3 } : { times: 1, higher: 0 }
}
/** The middle of the pedals of the bicycle, and how long their arms are. */
export const CRANK = { y: 0.29, z: 0.03, arm: 0.165 }
