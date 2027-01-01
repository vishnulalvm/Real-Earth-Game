import { expect, test } from 'vitest'
import type { Weather } from '../src/data/weather'
import { clearAir, dress, HIGH, readAir, WIDE, type Dressed } from '../src/sky/air'
import { moonFrom, starsFrom } from '../src/sky/moon'
import { createSlow, skyNumbers, soakedBy, wetAfter, windAt } from '../src/sky/numbers'
import { Vector3 } from 'three'
import { dropsFor, DROPS, makeLightning } from '../src/sky/rain'
import { levelFor } from '../src/sky/shade'
import { sunFrom } from '../src/sky/sun'

const CLEAR: Weather = { temperature: 30, humidity: 55, rain: 0, wind: 8, from: 270, clouds: 0.1 }, STORM: Weather = { temperature: 24, humidity: 96, rain: 45, wind: 60, from: 0, clouds: 1 }
const up = (deg: number) => Math.sin((deg * Math.PI) / 180)
const airOf = (w: Weather, deg: number) => { const d: Dressed = { table: new Float32Array(WIDE * HIGH * 3), mean: [0, 0, 0] }; dress(clearAir(up(deg)), up(deg), skyNumbers(w, up(deg)), 0, 0, d); return d }

test('a clear noon: strong sun, little haze, no rain', () => {
  const n = skyNumbers(CLEAR, up(55)); expect(n.sun).toBeGreaterThan(2.7); expect(n.night).toBe(0); expect(n.hazeTo).toBeGreaterThan(12_000); expect(n.grey).toBe(0); expect(n.mist).toBe(0); expect(n.storm).toBe(false)
})
test('a storm: hardly any sun, grey, near haze', () => {
  const n = skyNumbers(STORM, up(55)); expect(n.sun).toBeLessThan(0.4); expect(n.storm).toBe(true); expect(n.dark).toBeGreaterThan(0.4); expect(n.hazeTo).toBeLessThan(1200); expect(n.grey).toBe(1); expect(n.fill).toBeGreaterThan(0.4)
})
test('it never rains from a clear sky', () => { expect(skyNumbers({ ...CLEAR, rain: 3, clouds: 0 }, 0.8).cover).toBeGreaterThan(0.85) })
test('mist comes with damp still air, and the wind and the noon sun take it away', () => {
  const damp = { ...CLEAR, humidity: 99, wind: 2 }; expect(skyNumbers(damp, up(6)).hazeTo).toBeLessThan(400); expect(skyNumbers({ ...damp, wind: 25 }, up(6)).hazeTo).toBeGreaterThan(5000); expect(skyNumbers(damp, up(60)).hazeTo).toBeGreaterThan(3000)
})
test('the wind blows away from where it comes', () => {
  const west = skyNumbers({ ...CLEAR, from: 270, wind: 36 }, 1); expect(west.windX).toBeCloseTo(10); expect(west.windZ).toBeCloseTo(0)
  const north = skyNumbers({ ...CLEAR, from: 0, wind: 36 }, 1); expect(north.windZ).toBeCloseTo(10); expect(north.windX).toBeCloseTo(0)
})
test('night comes slowly with the sun, and is never black', () => {
  let before = -1; for (let deg = 5; deg >= -20; deg--) { const n = skyNumbers(CLEAR, up(deg)); expect(n.night).toBeGreaterThanOrEqual(before); before = n.night; expect(n.fill).toBeGreaterThan(0.3) } expect(before).toBe(1)
})
test('the colours: blue above at noon, warm towards a low sun, blue again after it has set, pale under clouds', { timeout: 40_000 }, () => {
  const noon = readAir(airOf(CLEAR, 60).table, 0.5, 1.4), low = readAir(airOf(CLEAR, 1).table, 0, 0.05), after = readAir(airOf(CLEAR, -5).table, 0.6, 1.2), grey = readAir(airOf({ ...STORM, rain: 0 }, 50).table, 0.5, 0.8)
  expect(noon[2]).toBeGreaterThan(noon[0] * 2); expect(low[0]).toBeGreaterThan(low[2] * 1.5); expect(after[2]).toBeGreaterThan(after[0] * 1.3); expect(Math.max(...grey) / Math.min(...grey)).toBeLessThan(1.25)
  for (const deg of [-30, -8, 0, 20, 88]) for (const v of airOf(CLEAR, deg).table) expect(v >= 0 && v < 1.6).toBe(true)
})
test('weather changes slowly: clouds before rain, and the wind turns the short way', () => {
  const s = createSlow({ ...CLEAR, from: 350 }); expect(s.set({ ...STORM, from: 20 }, 20)).toBe(true); expect(s.now.rain).toBe(0)
  let last = s.now.clouds; for (let i = 0; i < 20 * 60; i++) { s.step(1 / 60); expect(Math.abs(s.now.clouds - last)).toBeLessThan(0.002); last = s.now.clouds; expect(s.now.from > 345 || s.now.from <= 20.001).toBe(true); if (i === 7 * 60) { expect(s.now.rain).toBe(0); expect(s.now.clouds).toBeGreaterThan(0.3) } }
  s.step(0.1); expect(s.now).toEqual({ ...STORM, from: 20 })
})
/** Singapore on 1 January 2027: a shut sheet of ice clouds, hardly a low one, rain in the last hours. */
const SHEET: Weather = { ...CLEAR, temperature: 26, humidity: 94, rain: 0, wind: 7.8, clouds: 0.99, low: 0.14, middle: 0.12, high: 0.99, sight: 7460, gusts: 18.7, thunder: false, rained: [0.03, 1.05, 3.95, 2.7, 1.78, 0.67] }
test('thin clouds high up let the sun through, heaps do not', () => {
  const thin = skyNumbers(SHEET, up(50)), none = skyNumbers({ ...SHEET, high: 0 }, up(50)), shut = skyNumbers({ ...SHEET, low: 1 }, up(50)), old = skyNumbers({ ...CLEAR, clouds: 0.99 }, up(50))
  expect(thin.cover).toBeLessThan(0.3); expect(thin.veil).toBeCloseTo(1, 1); expect(thin.sun).toBeGreaterThan(1.8); expect(thin.sun).toBeLessThan(none.sun); expect(none.veil).toBe(0); expect(none.high).toBeCloseTo(0.1); expect(shut.sun).toBeLessThan(0.4); expect(old.sun).toBeLessThan(0.4)
  const middle = skyNumbers({ ...SHEET, low: 0, middle: 1, high: 0 }, up(50)); expect(middle.middle).toBeCloseTo(1); expect(middle.cover).toBeCloseTo(0.8); expect(shut.middle).toBe(0)
})
test('one sees as far as the service says, but never less than one needs to walk', () => {
  expect(skyNumbers(SHEET, up(50)).hazeTo).toBeCloseTo(7460, -2); expect(skyNumbers({ ...SHEET, sight: 60_000, humidity: 50 }, up(50)).hazeTo).toBe(14_000); expect(skyNumbers({ ...SHEET, sight: 400 }, up(50)).hazeTo).toBeLessThanOrEqual(400); expect(skyNumbers({ ...SHEET, sight: 10 }, up(50)).hazeTo).toBe(90)
  // also with the noon sun, and in wind: it was seen, not guessed
  expect(skyNumbers({ ...SHEET, sight: 400, wind: 40 }, up(70)).mist).toBeGreaterThan(0.7)
})
test('what was not known goes over slowly too', () => {
  const s = createSlow(CLEAR); s.set(SHEET, 20); let n = skyNumbers(s.now, up(50)), most = 0
  for (let i = 0; i < 20 * 60 + 5; i++) { s.step(1 / 60); const m = skyNumbers(s.now, up(50)); most = Math.max(most, Math.abs(m.cover - n.cover), Math.abs(m.high - n.high), Math.abs(m.grey - n.grey), Math.abs(m.hazeTo - n.hazeTo) / 14_000); n = m } expect(most).toBeLessThan(0.006); expect(s.now).toEqual(SHEET)
  // nobody sees anything at all, and back
  s.set({ ...SHEET, sight: 0 }, 1); for (let i = 0; i < 11; i++) { s.step(0.1); expect(s.now.sight).toBeGreaterThanOrEqual(0) } s.set(SHEET, 1); for (let i = 0; i < 11; i++) { s.step(0.1); expect(s.now.sight).toBeGreaterThan(0) }
  s.set(CLEAR, 5); for (let i = 0; i < 51; i++) s.step(0.1); for (const k of ['low', 'middle', 'high', 'sight', 'gusts', 'thunder'] as const) expect(s.now[k]).toBeUndefined()
})
test('the ground is wet from the rain of the last hours, and dry where that was long ago', () => {
  const after = (rained: number[], more: Partial<Weather> = {}) => soakedBy({ ...SHEET, rained, ...more }); expect(soakedBy(SHEET)).toBeGreaterThan(0.25); expect(after([0, 0, 0, 0, 0, 0])).toBe(0); expect(soakedBy(CLEAR)).toBe(0)
  expect(after([0, 0, 0, 0, 0, 5])).toBeGreaterThan(0.95); expect(after([9, 0, 0, 0, 0, 0])).toBe(0); expect(after([0, 0, 0, 0, 5, 0], { humidity: 40, wind: 30 })).toBeLessThan(after([0, 0, 0, 0, 5, 0])); expect(after([0, 0, 0, 0, 0, 5], { temperature: -6 })).toBe(0)
})
test('the wind breathes, its gusts come and go, and on the whole it stays the wind that was measured', () => {
  const w = { ...CLEAR, wind: 22.3, gusts: 50.8 }; let most = 0, least = 99, sum = 0, step = 0, last = windAt(w, 0); const n = 60_000; for (let i = 0; i < n; i++) { const v = windAt(w, i / 50); most = Math.max(most, v); least = Math.min(least, v); sum += v; step = Math.max(step, Math.abs(v - last)); last = v }
  expect(most).toBeGreaterThan(45); expect(most).toBeLessThanOrEqual(50.81); expect(least).toBeGreaterThan(15); expect(sum / n).toBeGreaterThan(19); expect(sum / n).toBeLessThan(28); expect(step).toBeLessThan(1); expect(windAt(CLEAR, 7)).toBe(CLEAR.wind); expect(windAt({ ...CLEAR, gusts: 2 }, 7)).toBe(CLEAR.wind)
})
test('the same weather in each frame does not start the change again', () => {
  const s = createSlow(CLEAR); s.set(STORM, 10); for (let i = 0; i < 101; i++) { expect(i === 0 || s.set({ ...STORM }, 10)).toBe(i === 0); s.step(0.1) } expect(s.now.rain).toBe(45)
})
test('the ground gets wet soon and dries slowly', () => {
  let wet = 0; for (let i = 0; i < 40; i++) wet = wetAfter(wet, { ...CLEAR, rain: 6 }, 1); expect(wet).toBeGreaterThan(0.85)
  const soon = wetAfter(wet, CLEAR, 60); expect(soon).toBeGreaterThan(0.7); let dry = wet, minutes = 0; while (dry > 0 && minutes < 200) { dry = wetAfter(dry, CLEAR, 60); minutes++ } expect(minutes).toBeGreaterThan(8); expect(minutes).toBeLessThan(60)
})
test('more rain, more drops, up to a limit; more clouds, a lower level', () => { expect(dropsFor(0)).toBe(0); expect(dropsFor(1)).toBeLessThan(dropsFor(10)); expect(dropsFor(200)).toBe(DROPS); expect(levelFor(0.2)).toBeGreaterThan(levelFor(0.8)) })
test('the moon: full on 24 December 2026, opposite to the sun, and new on 9 December', () => {
  const p = { lat: 10.77, lon: 76.74 }, angle = (at: Date) => { const s = sunFrom(p, at), m = moonFrom(p, at); return (Math.acos(s.x * m.x + s.y * m.y + s.z * m.z) * 180) / Math.PI }
  expect(angle(new Date('2026-12-24T01:28:00Z'))).toBeGreaterThan(173); expect(angle(new Date('2026-12-09T00:52:00Z'))).toBeLessThan(7)
})
test('the stars turn around the pole', () => {
  const p = { lat: 10.77, lon: 76.74 }, a = (10.77 * Math.PI) / 180, pole = [0, Math.sin(a), -Math.cos(a)] as const
  for (const h of [0, 5, 13]) { const m = starsFrom(p, new Date(Date.UTC(2026, 11, 31, h))), z = m[2]! * pole[0] + m[5]! * pole[1] + m[8]! * pole[2]; expect(z).toBeCloseTo(1, 5) }
})
test('thunder comes after the light, as late as the sound needs, and only in a storm', () => {
  const run = (storm: number, calm: boolean) => { const heard: number[] = [], l = makeLightning({ calm, random: () => 0.5, thunder: (m) => heard.push(m) }); let light = 0, seen = -1, late = -1; for (let t = 0; t < 40; t += 0.02) { l.update(0.02, storm, new Vector3(), 0); if (l.now() > 0.3 && seen < 0) seen = t; if (heard.length && late < 0) late = t; light = Math.max(light, l.now()) } l.dispose(); return { heard, light, wait: late - seen } }
  const storm = run(1, false); expect(storm.heard.length).toBeGreaterThan(1); expect(storm.light).toBeGreaterThan(0.8); expect(storm.wait).toBeCloseTo(storm.heard[0]! / 340, 0)
  expect(run(0, false)).toMatchObject({ heard: [], light: 0 }); const calm = run(1, true); expect(calm.light).toBe(0); expect(calm.heard.length).toBeGreaterThan(1)
})
