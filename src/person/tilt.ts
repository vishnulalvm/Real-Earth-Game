/** Turning the phone turns the view: from how the phone is held, now and a moment ago, to how far the view goes to the side and up or down. Only numbers, so it can be tested without a phone. */
import { Euler, Quaternion, Vector3 } from 'three'

/** So many times as far as the phone is turned. At 1 one would have to turn around oneself to look back. */
export const GAIN = { side: 1.7, up: 1.3 }
/** Radians a second: slower than this is a hand that is not quite still, and it counts less and less. */
const STILL = 0.05
/** Seconds without news, or radians at once: then it begins anew, and the view does not jump. */
const GAP = 0.25, JUMP = 0.7
const RAD = Math.PI / 180, BACK = new Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2), OUT = new Vector3(0, 0, 1)

export interface Tilt {
  /** What the sensor says: the three angles of the browser in degrees, how the picture is turned on the screen, and when, in seconds. */
  put: (alpha: number | null, beta: number | null, gamma: number | null, screen: number, time: number) => void
  /** How far the view goes since the last time, in radians: `x` to the right, `y` down. The same object each time. */
  take: (time: number) => { x: number; y: number }
  /** Has it heard real numbers? */ readonly works: boolean
}
export function createTilt(): Tilt {
  const now = new Quaternion(), was = new Quaternion(), by = new Quaternion(), turned = new Quaternion(), up = new Vector3(), e = new Euler(0, 0, 0, 'YXZ'), out = { x: 0, y: 0 }
  let last = -Infinity, angle = NaN, x = 0, y = 0, taken = -Infinity, works = false
  return {
    get works() { return works },
    put(alpha, beta, gamma, screen, time) {
      if (![alpha, beta, gamma, screen, time].every((v) => typeof v === 'number' && Number.isFinite(v))) return
      works = true; now.setFromEuler(e.set(beta! * RAD, alpha! * RAD, -gamma! * RAD)).multiply(BACK).multiply(turned.setFromAxisAngle(OUT, -screen * RAD))
      const dt = time - last, fresh = !(dt < GAP) || dt <= 0 || screen !== angle; last = time; angle = screen; if (fresh) { was.copy(now); return }
      // The turn between the two, as the screen sees it: x to its right, y to its upper edge, z towards the eyes.
      by.copy(was).invert().multiply(now); was.copy(now); if (by.w < 0) by.set(-by.x, -by.y, -by.z, -by.w)
      const s = Math.hypot(by.x, by.y, by.z), all = 2 * Math.atan2(s, by.w); if (s < 1e-9 || all > JUMP) return
      const k = (all / s) * Math.min(1, all / dt / STILL), wx = by.x * k, wy = by.y * k, wz = by.z * k
      // To the side is around the line to the sky, however the phone is held: upright before the face, or flat over the knees. Somebody who turns it only roughly so is understood too.
      up.set(0, 1, 0).applyQuaternion(turned.copy(now).invert()); const round = wy * up.y + wz * up.z, side = Math.sign(round) * Math.min(Math.abs(round) * 1.41, Math.hypot(wy, wz))
      x -= side * GAIN.side; y -= wx * GAIN.up
    },
    take(time) { const late = !(time - taken < GAP); taken = time; out.x = late ? 0 : x; out.y = late ? 0 : y; x = y = 0; return out },
  }
}
