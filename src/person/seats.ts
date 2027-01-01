/** Who rides along: how many seats there are beside the one of the driver, where they are, and how one sits there. Only numbers: the server gives out the seats with them, the page draws with them. */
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
/** The first one gets the first seat: beside the driver, and then the two benches in the back, where one looks at each other. */
export const SEATS: Record<Vehicle, Seat[]> = {
  jeep: [{ at: [-0.35, 0.92, 0.36], turn: 0, hand: [0.14, 0.1, -0.29], foot: [0.12, -0.245, -0.6], knee: 0.2, lean: -0.13, grip: 0.35, out: [-1.45, -0.1] }, side(-1, 0.96), side(1, 1.34)],
  // Hands at the waist of the one in front.
  motorbike: [{ at: [0, 0.945, 0.62], turn: 0, hand: [0.18, 0.17, -0.3], foot: [0.2, -0.43, -0.19], knee: 0.85, lean: 0.1, grip: 0.7, out: [-0.8, -0.3] }],
  bicycle: [{ at: [0, 0.84, 0.58], turn: 0, hand: [0.17, 0.25, -0.24], foot: [0.2, -0.5, -0.17], knee: 0.8, lean: 0.08, grip: 0.7, out: [-0.8, -0.3] }],
}
/** From the hips up to the eyes, and to where the name stands. */
export const EYES_UP = 0.64, NAME_UP = 1.02
