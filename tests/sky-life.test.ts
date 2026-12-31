import { PerspectiveCamera, Scene, Vector3, type InstancedBufferAttribute, type Mesh } from 'three'
import { expect, test } from 'vitest'
import type { Weather } from '../src/data/weather'
import { birdsLike, circlingLike, createLife, firefliesLike, swimmingLike, walkingLike } from '../src/sky/life'
import { makeLook } from '../src/world/look'

const FINE: Weather = { temperature: 29, humidity: 60, rain: 0, wind: 8, from: 270, clouds: 0.2 }, STORM: Weather = { ...FINE, rain: 30, wind: 60, clouds: 1 }
const chance = (seed = 7) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
function world({ calm = false, green = 1, lat = 10.8, seed = 7 } = {}) {
  const scene = new Scene(), look = makeLook(), life = createLife({ scene, look, calm, height: (x) => 100 + x * 0.01, region: () => ({ lat, lon: 76, green, date: new Date('2026-12-24T06:00:00Z') }), random: chance(seed), clock: () => 1.7e9 + seed * 1e5 }), camera = new PerspectiveCamera(), focus = new Vector3(0, 100, 0); camera.position.set(0, 102, 5)
  const run = (seconds: number, w: Weather, sun: number, each?: () => void) => { for (let t = 0; t < seconds; t += 0.05) { life.update(camera, focus, 0.05, w, sun); each?.() } }
  const of = (name: string) => scene.getObjectByName(name) as Mesh, places = (name: string) => (of(name).geometry.getAttribute('place') as InstancedBufferAttribute).array as Float32Array
  return { scene, life, focus, run, of, places }
}
test('birds: by day, not in rain, storm, mist or at night', () => {
  expect(birdsLike(FINE, 0.6)).toBe(1); expect(birdsLike(FINE, -0.1)).toBe(0); expect(birdsLike({ ...FINE, rain: 0.5 }, 0.6)).toBe(0); expect(birdsLike(STORM, 0.6)).toBe(0); expect(birdsLike({ ...FINE, humidity: 100, wind: 1 }, 0.1)).toBeLessThan(0.1)
})
test('kites circle in warm air with the sun well up, sea birds and eagles also in the cold', () => {
  expect(circlingLike(FINE, 0.6, true)).toBe(1); expect(circlingLike({ ...FINE, temperature: 2 }, 0.6, true)).toBe(0); expect(circlingLike({ ...FINE, temperature: 2 }, 0.6, false)).toBe(1); expect(circlingLike(FINE, 0.05, true)).toBe(0); expect(circlingLike(STORM, 0.6, false)).toBe(0)
})
test('on the ground: by day, in a few drops too, but not in rain. Only ducks do not mind it', () => {
  expect(walkingLike(FINE, 0.6)).toBe(1); expect(walkingLike(FINE, -0.1)).toBe(0); expect(walkingLike({ ...FINE, rain: 2 }, 0.6)).toBe(0); expect(swimmingLike({ ...FINE, rain: 2 }, 0.6)).toBe(1); expect(swimmingLike(STORM, 0.6)).toBe(0); expect(swimmingLike(FINE, -0.2)).toBe(0)
})
test('fireflies: on warm, dry, quiet nights where it is green', () => {
  expect(firefliesLike(FINE, -0.4, 1)).toBe(1); expect(firefliesLike(FINE, 0.1, 1)).toBe(0); expect(firefliesLike({ ...FINE, temperature: 12 }, -0.4, 1)).toBe(0); expect(firefliesLike({ ...FINE, rain: 1 }, -0.4, 1)).toBe(0)
  expect(firefliesLike({ ...FINE, wind: 30 }, -0.4, 1)).toBe(0); expect(firefliesLike(FINE, -0.4, 0)).toBe(0); expect(firefliesLike(FINE, -0.4, 1, 1)).toBeLessThan(0.3)
})
test('in half an hour of a fine day flocks of 2 to 12 come and go, with pauses, and at most three circle', { timeout: 40_000 }, () => {
  const w = world(), seen = new Set<number>(); let away = 0, steps = 0, kites = 0
  w.run(1800, FINE, 0.6, () => { const c = w.life.count; steps++; if (c.flock) { seen.add(c.flock) } else away++; kites = Math.max(kites, c.circling) })
  expect(seen.size).toBeGreaterThan(1); for (const n of seen) { expect(n).toBeGreaterThanOrEqual(2); expect(n).toBeLessThanOrEqual(12) } expect(away / steps).toBeGreaterThan(0.2); expect(away / steps).toBeLessThan(0.9); expect(kites).toBeGreaterThan(0); expect(kites).toBeLessThanOrEqual(3); expect(w.of('fireflies').visible).toBe(false)
  for (const v of w.places('birds')) expect(Number.isFinite(v)).toBe(true)
})
test('when a storm comes they all leave within some seconds, and none comes back in it', { timeout: 40_000 }, () => {
  const w = world(); w.life.fly(); w.run(30, FINE, 0.6); expect(w.life.count.flock).toBeGreaterThan(1); w.run(8, STORM, 0.6); expect(w.life.count).toEqual({ flock: 0, circling: 0, ground: 0, flies: 0 }); expect(w.of('birds').visible).toBe(false); w.run(400, STORM, 0.6, () => expect(w.life.count.flock).toBe(0))
})
test('they fade in and out, and never just vanish', () => {
  const w = world(), shown = () => ((w.of('birds').geometry.getAttribute('wing') as InstancedBufferAttribute).array as Float32Array)[3]!; w.run(1.5, FINE, 0.6); w.life.fly(); let last = 0
  const soft = () => { const now = w.life.count.flock ? shown() : 0; expect(Math.abs(now - last)).toBeLessThan(0.03); last = now } ; w.run(10, FINE, 0.6, soft); expect(last).toBe(1); w.run(10, FINE, -0.4, soft); expect(last).toBe(0)
})
test('calm: no flock at all', { timeout: 40_000 }, () => { const w = world({ calm: true }); w.run(900, FINE, 0.6, () => expect(w.life.count.flock).toBe(0)) })
test('fireflies stay within 25 m of the person, low over the ground, also when the person walks on', () => {
  const w = world(), near = () => { const s = w.places('fireflies'); for (let i = 0; i < s.length; i += 4) { expect(Math.hypot(s[i]! - w.focus.x, s[i + 2]! - w.focus.z)).toBeLessThan(26.5); const up = s[i + 1]! - (100 + s[i]! * 0.01); expect(up).toBeGreaterThan(0.4); expect(up).toBeLessThan(1.7) } }
  w.run(20, FINE, -0.4); expect(w.life.count.flies).toBeGreaterThan(50); near(); w.focus.x += 60; w.run(3, FINE, -0.4); near(); expect(w.of('birds').visible).toBe(false)
})
test('when the zero point moves, they move along', () => {
  const w = world(); w.life.fly(); w.run(5, FINE, 0.6); const before = w.places('birds').slice(0, 3); w.life.moved(1200, -1200); w.focus.x += 1200; w.focus.z -= 1200; w.run(0.05, FINE, 0.6); const after = w.places('birds')
  expect(Math.abs(after[0]! - before[0]! - 1200)).toBeLessThan(2); expect(Math.abs(after[2]! - before[2]! + 1200)).toBeLessThan(2)
})
test('after it ends nothing is left in the scene', () => { const w = world(); w.life.dispose(); expect(w.scene.children).toHaveLength(0) })
