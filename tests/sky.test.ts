import { expect, test } from 'vitest'
import type { Weather } from '../src/data/weather'
import { clearAir, dress, HIGH, readAir, WIDE, type Dressed } from '../src/sky/air'
import { moonFrom, starsFrom } from '../src/sky/moon'
import { createSlow, skyNumbers, wetAfter } from '../src/sky/numbers'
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
