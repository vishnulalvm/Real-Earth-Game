import { Euler, Quaternion, Vector3 } from 'three'
import { expect, test } from 'vitest'
import { createTilt, GAIN } from '../src/person/tilt'

const DEG = 180 / Math.PI, BACK = new Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2), Z = new Vector3(0, 0, 1)
/** What a phone says when its screen stands like this in the world (x east, y up, z south). The screen lies `angle` degrees turned on the phone. */
function says(q: Quaternion, angle: number): [number, number, number] { const e = new Euler().setFromQuaternion(q.clone().multiply(new Quaternion().setFromAxisAngle(Z, angle / DEG)).multiply(BACK.clone().invert()), 'YXZ'); return [e.y * DEG, e.x * DEG, -e.z * DEG] }
/** How one holds it: `back`: how far its upper edge leans away, 0 upright before the face, 90 flat on the knees. Then it is turned around the line to the sky (right is more), and its upper edge goes up (the view goes up). */
const held = (back: number, right: number, higher = 0, roll = 0) => new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -right / DEG).multiply(new Quaternion().setFromEuler(new Euler((-back + higher) / DEG, 0, 0))).multiply(new Quaternion().setFromAxisAngle(Z, roll / DEG))
/** Moves it from one to the other in so many seconds, and says how far the view went, in degrees. */
function move(from: Quaternion, to: Quaternion, seconds = 0.5, angle = 90): { x: number; y: number } {
  const t = createTilt(), n = Math.round(seconds * 60), q = new Quaternion(); let x = 0, y = 0; t.put(...says(from, angle), angle, 10); t.take(10)
  for (let i = 1; i <= n; i++) { t.put(...says(q.copy(from).slerp(to, i / n), angle), angle, 10 + i / 60); const d = t.take(10 + i / 60); x += d.x; y += d.y } return { x: x * DEG, y: y * DEG }
}

test('to the right is to the right, and up is up, however the phone is held and whichever way its screen lies', () => {
  for (const angle of [0, 90, 180, 270]) for (const back of [0, 30, 60, 85]) {
    const right = move(held(back, 0), held(back, 20), 0.5, angle), left = move(held(back, 0), held(back, -20), 0.5, angle), up = move(held(back, 0), held(back, 0, 15), 0.5, angle), about = `${angle} ${back}`
    expect(right.x, about).toBeGreaterThan(20 * GAIN.side * 0.95); expect(right.x, about).toBeLessThan(20 * GAIN.side * 1.42); expect(left.x, about).toBeCloseTo(-right.x, 1); expect(Math.abs(right.y), about).toBeLessThan(2)
    expect(up.y, about).toBeCloseTo(-15 * GAIN.up, 0); expect(Math.abs(up.x), about).toBeLessThan(1)
  }
})
test('it does not matter to which side of the world one looks, and it goes over north without a jump', () => {
  const one = move(held(40, 0), held(40, 20)); for (const from of [90, 170, 350]) { const o = move(held(40, from), held(40, from + 20)); expect(o.x).toBeCloseTo(one.x, 1); expect(o.y).toBeCloseTo(one.y, 1) }
  const t = createTilt(); let x = 0; for (let i = 0; i <= 120; i++) { t.put((380 - i) % 360, 45, 0, 0, i / 60); x += t.take(i / 60).x } expect(x * DEG).toBeGreaterThan(100); expect(x * DEG).toBeLessThan(120 * GAIN.side * 1.42)
})
test('a phone that is tipped to its side, like a wheel, does not turn the view when it stands upright', () => { const o = move(held(0, 0), held(0, 0, 0, 20)); expect(Math.abs(o.x)).toBeLessThan(1); expect(Math.abs(o.y)).toBeLessThan(1) })
test('a hand that is not quite still does not move the view', () => { const o = move(held(40, 0), held(40, 1), 2); expect(Math.abs(o.x)).toBeLessThan(0.5); const real = move(held(40, 0), held(40, 10), 2); expect(real.x).toBeGreaterThan(15) })
test('after a pause, a turned screen or nonsense it begins anew', () => {
  const t = createTilt(), sum = { x: 0, y: 0 }, add = (time: number) => { const d = t.take(time); sum.x += d.x; sum.y += d.y }; expect(t.works).toBe(false); t.put(null, null, null, 0, 1); expect(t.works).toBe(false); t.put(10, 40, 0, 0, 1); expect(t.works).toBe(true); add(1)
  t.put(60, 40, 0, 0, 2); add(2); /* a second later */ t.put(60, 40, 0, 90, 2.02); add(2.02); /* the screen turned */ t.put(150, 40, 0, 90, 2.04); add(2.04); /* too far at once */ for (const v of [NaN, Infinity]) { t.put(v, 40, 0, 90, 2.06); t.put(150, 40, 0, 90, v); add(2.06) } expect(sum).toEqual({ x: 0, y: 0 })
  // What was collected while nobody looked is thrown away.
  t.put(150, 40, 0, 90, 5); for (let i = 1; i < 60; i++) t.put(150 - i, 40, 0, 90, 5 + i / 60); expect(t.take(6)).toEqual({ x: 0, y: 0 }); t.put(90, 40, 0, 90, 6 + 1 / 60); expect(Math.abs(t.take(6.05).x)).toBeGreaterThan(0)
})
