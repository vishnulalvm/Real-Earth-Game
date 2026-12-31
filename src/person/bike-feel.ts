/** The numbers of the two bikes: how they drive, and where one sits. Lengths in metres, seconds, and metres a second. x right, y up, z back; zero is the middle between the wheels, on the ground. */
export type BikeKind = 'motorbike' | 'bicycle'
export interface Feel {
  /** Fastest on tar and backwards (pushed with the feet), how quickly it gets faster and stops, how it slows down by itself. */
  top: number; back: number; go: number; stop: number; roll: number
  /** The smallest circle, and how hard it goes through a bend (metres a second squared): that decides how far it leans. */
  circle: number; bend: number
  /** Between the axles, half of the whole length, and the size of a wheel. */
  base: number; half: number; wheel: number
  /** On earth and grass it is so much slower. */
  rough: number
}
export const FEEL: Record<BikeKind, Feel> = {
  motorbike: { top: 25, back: 1.2, go: 5, stop: 7.5, roll: 0.5, circle: 2.6, bend: 6, base: 1.38, half: 1.02, wheel: 0.31, rough: 0.55 },
  bicycle: { top: 7.6, back: 0.9, go: 1.8, stop: 4.2, roll: 0.22, circle: 2, bend: 3.6, base: 1.06, half: 0.88, wheel: 0.335, rough: 0.7 },
}
export interface Fit { /** The middle of the hips. */ hips: [number, number, number]; /** The right hand; the left one is its mirror. */ hand: [number, number, number]; /** The right ankle. */ foot: [number, number, number]; /** How far the back leans to the front, in radians. */ lean: number; /** A little behind the real eyes, so that one sees the handlebar. */ eyes: { x: number; y: number; z: number } }
export const FIT: Record<BikeKind, Fit> = {
  motorbike: { hips: [0, 0.905, 0.2], hand: [0.33, 1.045, -0.265], foot: [0.19, 0.43, 0.02], lean: 0.2, eyes: { x: 0, y: 1.47, z: 0.42 } },
  bicycle: { hips: [0, 0.985, 0.24], hand: [0.25, 1.03, -0.25], foot: [0.1, 0.2, 0.02], lean: 0.3, eyes: { x: 0, y: 1.5, z: 0.42 } },
}
/** The head of the fork, and how far it lies back. */
export const HEAD: Record<BikeKind, { y: number; z: number; rake: number }> = { motorbike: { y: 0.9, z: -0.42, rake: 0.43 }, bicycle: { y: 0.82, z: -0.385, rake: 0.29 } }
/** The middle of the pedals of the bicycle, and how long their arms are. */
export const CRANK = { y: 0.29, z: 0.03, arm: 0.165 }
