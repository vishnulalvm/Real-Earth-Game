/**
 * How the jeep feels. Every value for driving is here and nowhere else. Metres, seconds, kilograms, radians.
 * These three change the feeling most: SPRING.hard (soft boat or stiff cart), STEER.side (how sharply it takes curves) and GO.push (how eagerly it pulls away).
 */
export const SPRING = {
  /** How stiff the springs are. 12 rocks like a boat, 25 is an old jeep on a good day, 60 shakes. */
  hard: 27,
  /** How much the springs are slowed when they are pressed and when they open again. Too little: it keeps rocking. */
  press: 2.3, open: 3.0,
  /** How far a wheel can move up and down. */
  travel: 0.3,
  /** Length of a spring with no weight on it. */
  long: 0.5,
}
export const STEER = {
  /** The most that the front wheels turn, when slow. */
  most: 0.6,
  /** How hard a curve may push to the side, metres a second squared: from this follows how much less it steers when fast. 4 is a bus, 9 a race car. */
  side: 5.6,
  /** Shares of the full turn in a second: into the curve, and back to straight. */
  into: 2.1, back: 3.2,
}
export const GO = {
  /** How hard it pulls away, metres a second squared. */
  push: 3.4,
  /** How fast the foot goes down on the pedal, shares a second. */
  pedal: 2.6,
  /** How much of a hill the engine takes away: 0 crawls up, 1 does not feel hills. */
  hill: 0.7,
  /** The most the engine can give, hills and all; and its strength, watts for a kilogram: so steep hills are climbed slowly. */
  most: 6, power: 36,
  /** It rolls out like this without gas. */
  coast: 0.7,
  /** Top speed backwards. */
  reverse: 4.2,
}
export const STOP = {
  /** The foot brake and the hand brake, metres a second squared. */
  foot: 7.5, hand: 5,
  /** Slower than this and without gas it holds itself, also on a hill. */
  hold: 0.7,
  /** How softly it slows down when the land ahead is not there yet, and how many seconds it looks ahead. */
  soft: 3, ahead: 3,
}
export type Floor = 'tar' | 'earth' | 'field' | 'wet'
/** Each kind of ground: top speed, grip of the wheels, how it brakes who comes too fast, and how much it shakes. */
export const FLOOR: Record<Floor, { top: number; grip: number; drag: number; rough: number }> = {
  tar: { top: 25, grip: 1.9, drag: 1.2, rough: 0 },
  earth: { top: 15.5, grip: 1.45, drag: 1.8, rough: 0.5 },
  field: { top: 9.5, grip: 1.15, drag: 2.6, rough: 1 },
  wet: { top: 2.8, grip: 0.8, drag: 5, rough: 0.6 },
}
/** Share of the grip that is left when everything is wet from rain. */
export const RAIN = 0.72
export const BODY = {
  mass: 1300,
  /** Height of the middle of the weight. Low, so that it does not fall over. */
  middle: 0.5,
  /** How much it leans in curves and dips when braking: 1 is what nature does. */
  lean: 1.15, dip: 1.7,
  /** Small shaking on rough ground. */
  shake: 0.035,
}
/** Measures, which the drawn shape and the wheels share: from the middle to the axles, to the wheels, and the size of a wheel. */
export const SIZE = { axle: 1.15, track: 0.66, wheel: 0.365, long: 3.8, wide: 1.6 }
/** Where the driver sits (the hips), has the eyes, and holds the wheel: right, for in India one drives on the left. x right, y up, z back. `tilt`: how far the wheel lies back. */
export const SEAT = { x: 0.35, y: 0.92, z: 0.36 }, EYES = { x: 0.35, y: 1.56, z: 0.44 }, HANDS = { x: 0.35, y: 1.15, z: -0.03, round: 0.185, tilt: 0.94 }
export const EYE = {
  /** Behind the jeep: distance, height of what one looks at, how steeply one looks down. */
  far: 6.4, high: 1.35, down: 0.21,
  /** How quickly the view turns after the jeep, and how many seconds ahead it looks when fast. */
  follow: 2.6, ahead: 0.16,
  /** Seconds after which a turned view goes back by itself. */
  back: 1.6,
}
