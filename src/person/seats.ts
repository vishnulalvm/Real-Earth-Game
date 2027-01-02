/** Who rides along: how many seats there are beside the one of the driver, where they are, and how one sits there. Only numbers: the server gives out the seats with them, the page draws with them. */
import type { DriveKind, DriveLife } from '../assets/life'
import type { BikeKind } from './bike-feel'

type Point = [x: number, y: number, z: number]
export interface Seat {
  /** Where the hips are, on the vehicle: x right, y up, z back. */
  at: Point
  /** Radians, clockwise: 0 looks ahead. */
  turn: number
  /** The right hand and the right ankle, from the hips. The left ones are their mirrors. */
  hand: Point; foot: Point
  /** How far the knees go to the sides, how far the back leans to the front, and how much the fingers close. */
  knee: number; lean: number; grip: number
  /** Where one gets out first: metres to the right and ahead. */
  out: [right: number, ahead: number]
}
export type Vehicle = 'jeep' | BikeKind
const side = (s: 1 | -1, z: number): Seat => ({ at: [s * 0.52, 0.99, z], turn: s * -Math.PI / 2, hand: [0.13, 0.1, -0.27], foot: [0.1, -0.315, -0.36], knee: 0.2, lean: 0.02, grip: 0.35, out: [s * 1.5, -1.3] })
/** In the bus one sits on the benches behind the front door and beside it, and gets out through that door. */
const bench = (x: number, z: number): Seat => ({ at: [x, 1.64, z], turn: 0, hand: [0.13, 0.1, -0.29], foot: [0.1, -0.45, -0.4], knee: 0.2, lean: -0.1, grip: 0.35, out: [-2.1, 1.7] })
/** The measures of a plain one of each kind: for when those of the real one cannot be had. In the picture it is made in code then (bike-shape.ts). The old bus has numbers of its own. */
export const STOCK: Record<Exclude<DriveKind, 'bus'>, DriveLife> = {
  car: { is: 'drive', kind: 'car', base: 2.6, wheel: 0.32, half: 0.74, box: { wide: 0.87, front: 2.05, back: 2.05, high: 1.5 }, seat: [0.37, 0.6, 0.3], floor: 0.28, helm: [0.37, 0.92, -0.13, 1.05, 0.19], bars: false, seats: [[-0.37, 0.6, 0.3, 0], [-0.42, 0.62, 1.12, 0], [0.42, 0.62, 1.12, 0]] },
  auto: { is: 'drive', kind: 'auto', base: 2, wheel: 0.21, half: 0.52, box: { wide: 0.66, front: 1.32, back: 1.28, high: 1.75 }, seat: [0, 0.78, -0.22], floor: 0.34, helm: [0, 1.06, -0.62, 0.45, 0.32], bars: true, seats: [[-0.3, 0.8, 0.72, 0], [0.3, 0.8, 0.72, 0]] },
  van: { is: 'drive', kind: 'van', base: 2.9, wheel: 0.34, half: 0.78, box: { wide: 0.93, front: 2.15, back: 2.4, high: 2.05 }, seat: [0.42, 0.98, -0.85], floor: 0.5, helm: [0.42, 1.3, -1.27, 0.75, 0.2], bars: false, seats: [[-0.42, 0.98, -0.85, 0], [-0.5, 0.98, 0.25, 0], [0.1, 0.98, 0.25, 0], [0.55, 0.98, 0.25, 0], [-0.5, 0.98, 1.3, 0], [0.5, 0.98, 1.3, 0]] },
  truck: { is: 'drive', kind: 'truck', base: 4.4, wheel: 0.5, half: 0.95, box: { wide: 1.2, front: 3.35, back: 3.75, high: 3 }, seat: [0.6, 1.72, -2.35], floor: 1.16, helm: [0.6, 2.02, -2.8, 0.5, 0.23], bars: false, seats: [[-0.6, 1.72, -2.35, 0]] },
  boat: { is: 'drive', kind: 'boat', base: 3.3, wheel: 0, half: 0.9, box: { wide: 0.9, front: 2.75, back: 2.75, high: 1.25 }, seat: [0.35, 0.78, 0.75], floor: 0.34, helm: [0.35, 1.06, 0.32, 0.9, 0.18], bars: false, seats: [[-0.35, 0.78, 0.75, 0], [-0.4, 0.78, 1.75, 0], [0.4, 0.78, 1.75, 0]], draft: 0.26 },
  helicopter: { is: 'drive', kind: 'helicopter', base: 3.6, wheel: 0, half: 0.8, box: { wide: 0.8, front: 1.7, back: 4.3, high: 1.9 }, seat: [0.34, 0.85, -0.45], floor: 0.42, helm: [0.34, 1.15, -0.88, 0.5, 0.14], bars: false, seats: [[-0.34, 0.85, -0.45, 0]], air: { wide: 4, high: 2.7 } },
  balloon: { is: 'drive', kind: 'balloon', base: 0.9, wheel: 0, half: 0.75, box: { wide: 0.75, front: 0.75, back: 0.75, high: 1.15 }, seat: [0, 0.65, 0.35], floor: 0.1, helm: [0, 1.05, -0.05, 0.9, 0.14], bars: false, seats: [[-0.4, 0.65, -0.3, 0], [0.4, 0.65, -0.3, 0]], air: { wide: 6, high: 15 } },
  glider: { is: 'drive', kind: 'glider', base: 2.4, wheel: 0, half: 0.6, box: { wide: 0.6, front: 1.6, back: 2.4, high: 1.6 }, seat: [0, 0.6, -0.1], floor: 0.25, helm: [0, 0.95, -0.55, 0.6, 0.24], bars: true, seats: [[0, 0.72, 0.75, 0]], air: { wide: 5, high: 2.6 } },
}
/** Where the ankles of somebody are who sits with the hips so high over the floor: metres from the hips, up and ahead. `long`: how far the legs are stretched. */
export function feetFor(over: number, long = 0.6): [up: number, ahead: number] { const down = Math.min(Math.max(over - 0.095, 0), 0.8), d = down - 0.035; return [-down, Math.max(Math.sqrt(Math.max(long * long - d * d, 0)), 0.16)] }
/** On a seat of a vehicle that says itself where its seats are. One gets out at the side on which one sits, out of a bus always at the left, for there is its door. */
function seatOn(d: DriveLife, [x, y, z, turn]: DriveLife['seats'][number]): Seat {
  const [up, ahead] = feetFor(y - d.floor); return { at: [x, y, z], turn, hand: [0.13, 0.1, -0.29], foot: [0.1, up, -ahead], knee: 0.2, lean: -0.1, grip: 0.35, out: [(x > 0.15 && d.kind !== 'bus' ? 1 : -1) * (d.box.wide + 0.6), -z] }
}
const known = new WeakMap<DriveLife, Seat[]>()
/** Who rides along on this vehicle sits here. For the same `drive` always the very same list. null: an older thing with fixed places, or nobody knows its measures. */
export function seatsOf(kind: Vehicle, drive: DriveLife | null): Seat[] { if (!drive) return SEATS[kind]; let s = known.get(drive); if (!s) known.set(drive, (s = drive.seats.map((a) => seatOn(drive, a)))); return s }
/** The first one gets the first seat: beside the driver, and then the two benches in the back, where one looks at each other. */
export const SEATS: Record<Vehicle, Seat[]> = {
  jeep: [{ at: [-0.35, 0.92, 0.36], turn: 0, hand: [0.14, 0.1, -0.29], foot: [0.12, -0.245, -0.6], knee: 0.2, lean: -0.13, grip: 0.35, out: [-1.45, -0.1] }, side(-1, 0.96), side(1, 1.34)],
  // Hands at the waist of the one in front.
  motorbike: [{ at: [0, 0.945, 0.62], turn: 0, hand: [0.18, 0.17, -0.3], foot: [0.2, -0.43, -0.19], knee: 0.85, lean: 0.1, grip: 0.7, out: [-0.8, -0.3] }],
  bicycle: [{ at: [0, 0.84, 0.58], turn: 0, hand: [0.17, 0.25, -0.24], foot: [0.2, -0.5, -0.17], knee: 0.8, lean: 0.08, grip: 0.7, out: [-0.8, -0.3] }],
  bus: [bench(-1, -3.45), bench(-0.6, -3.45), bench(-1, -2.71), bench(-0.6, -2.71), bench(0.98, -2.06), bench(0.58, -2.06), bench(0.2, -2.06)],
  car: seatsOf('car', STOCK.car), auto: seatsOf('auto', STOCK.auto), van: seatsOf('van', STOCK.van), truck: seatsOf('truck', STOCK.truck), boat: seatsOf('boat', STOCK.boat),
  helicopter: seatsOf('helicopter', STOCK.helicopter), balloon: seatsOf('balloon', STOCK.balloon), glider: seatsOf('glider', STOCK.glider),
}
/** From the hips up to the eyes, and to where the name stands. */
export const EYES_UP = 0.64, NAME_UP = 1.02
