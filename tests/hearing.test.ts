import { PerspectiveCamera, Quaternion, Vector3 } from 'three'
import { expect, test } from 'vitest'
import { createCamera } from '../src/person/camera'
import { createJeepCamera } from '../src/person/jeep-camera'
import type { Physics } from '../src/person/physics'
import type { Animal, Passing, Sound } from '../src/sound/sound'
import { createHearing, morningAt } from '../src/visit/hearing'
import type { Ground } from '../src/world/parts'

test('the morning is the time after sunrise, and not the evening with the same sun', () => {
  const PALAKKAD = { lat: 10.7745, lon: 76.6545 }, at = (hour: number) => morningAt(PALAKKAD, Date.UTC(2027, 0, 2, 0, 0) + (hour - 5.5) * 3600_000)
  expect(at(7)).toBeGreaterThan(0.9); expect(at(18)).toBe(0); expect(at(12)).toBeLessThan(0.05); expect(at(1)).toBe(0); expect(at(21)).toBe(0)
})

type Ask = { does: string[]; ear: number[]; list: Animal[]; cars: readonly Passing[]; says: { key: string; seconds: number } | null }
function listener(targets: object[] = [], callers: object[] = [], houses: [number, number][] = []) {
  const got: Ask = { does: [], ear: [], list: [], cars: [], says: null }, opened: string[] = [], camera = new PerspectiveCamera()
  const sound = { ear: (p: Vector3, yaw: number) => { got.ear = [p.x, p.z, yaw] }, animals: (l: Animal[]) => { got.list = [...l]; return got.says }, traffic: (l: Passing[]) => { got.cars = l }, does: (n: string, s?: number, on?: string) => { got.does.push(`${n}${on ? ` ${on}` : ''}`); expect(s ?? 0.5).toBeLessThanOrEqual(1); expect(s ?? 0.5).toBeGreaterThanOrEqual(0) } } as unknown as Sound
  const ring = (x: number, z: number) => ({ rings: [[x - 0.001, z - 0.001, x + 0.001, z - 0.001, x + 0.001, z + 0.001, x - 0.001, z + 0.001]] }), ground = { frame: { side: 1000 }, pieces: () => [{ x: 0, z: 0, pack: packed }] } as unknown as Ground, packed = { houses: () => { asked++; return [...houses.map(([x, z]) => ring(x, z)), { rings: [[]] }] } }; let asked = 0
  const hearing = createHearing({ sound, camera, ground, animals: { targets: () => targets, calls: (k: string, s: number) => { opened.push(`map ${k} ${s}`) } } as never, made: { callers: () => callers as never, calls: (k, s) => { opened.push(`made ${k} ${s}`) } } })
  return { hearing, got, opened, camera, asks: () => asked }
}
test('it tells the sound who is there, with the right voice and height, and opens the mouth of who calls', () => {
  const cow = { key: 'w1', kind: 'cow', x: 3, y: 1, z: -2, yaw: 0, speed: 1, high: 0.7, long: 1, wide: 0.4, down: false, tall: 1.35, runs: true }, dead = { ...cow, key: 'w2', down: true }, lion = { key: 'm1', thing: 'a', name: 'Small lion', life: { is: 'animal', way: 'walks', hunts: true, pet: false, high: 0.5, long: 1, wide: 0.2, legs: 4 }, x: 9, y: 0, z: 9, speed: 0, flies: false, runs: false }
  const { hearing, got, opened, camera } = listener([cow, dead], [lion, { ...lion, key: 'm2', thing: 'b', name: 'Goldfish' }, { ...lion, key: 'm3', thing: 'c', name: 'Crow', flies: true }]); camera.position.set(5, 2, 7); camera.lookAt(15, 2, 7); camera.updateMatrixWorld()
  hearing.update([{ key: 1, kind: 'bus', x: 0, y: 0, z: 0, speed: 3 }], false); expect(got.ear[0]).toBe(5); expect(got.ear[1]).toBe(7); expect(got.ear[2]).toBeCloseTo(Math.PI / 2); expect(got.cars).toHaveLength(1)
  expect(got.list.map((a) => a.key)).toEqual(['w1', 'm1', 'm2', 'm3']); expect(got.list[0]).toMatchObject({ high: 1.35, pitch: 1, legs: 4, runs: true }); expect(got.list[1]!.pitch).toBeGreaterThan(1.2); expect(got.list[2]!.voice).toBeNull(); expect(got.list[3]!.legs).toBe(0); expect(opened).toEqual([])
  got.says = { key: 'm1', seconds: 2 }; hearing.update([], false); expect(opened).toEqual(['map m1 2', 'made m1 2'])
})
test('a village is many houses near by, and each square is read only once', () => {
  const all: [number, number][] = Array.from({ length: 20 }, (_, i) => [0.5 + 0.005 * i, 0.5]), { hearing, asks } = listener([], [], all); expect(hearing.homes(500, 500, 0)).toBe(1); expect(hearing.homes(900, 900, 5)).toBe(0); expect(hearing.homes(500, 500, 6)).toBe(0); expect(hearing.homes(330, 500, 10)).toBeLessThan(0.5); expect(hearing.homes(-900, 500, 20)).toBe(0); expect(asks()).toBe(1)
})
test('a jump, a fall, the water and lying down are heard once each', () => {
  const { hearing, got } = listener(), w = { grounded: true, up: 0, deep: 0, lies: false, on: 'hard' }, go = (change: Partial<typeof w>) => { Object.assign(w, change); hearing.moves(w, 'tar'); return got.does.splice(0) }
  expect(go({})).toEqual([]); expect(go({})).toEqual([]); expect(go({ grounded: false, up: 3.5 })).toEqual(['jump']); expect(go({ up: -3.4 })).toEqual([]); expect(go({ grounded: true, up: 0 })).toEqual(['land tar']); expect(go({})).toEqual([])
  // Down a step of a stair: nothing.
  go({ grounded: false, up: 0 }); go({ up: -1 }); expect(go({ grounded: true, up: 0 })).toEqual([]); expect(go({ deep: 0.5 })).toEqual(['splash']); expect(go({ deep: 0.6 })).toEqual([]); go({ deep: 0 }); expect(go({ lies: true })).toEqual(['lie tar']); expect(go({ lies: false })).toEqual(['lie tar'])
  go({ grounded: false, up: -7 }); expect(go({ grounded: true, up: 0, deep: 1 })).toEqual(['splash', 'splash'])
  // Who gets out of a car somewhere else has not jumped there.
  hearing.moves(null, 'tar'); expect(go({ deep: 0, lies: true })).toEqual([])
})
test('the lamps click when they are switched, and not when one gets in', () => { const { hearing, got } = listener(), a = {}, b = {}; hearing.lamps(null, false); hearing.lamps(a, true); expect(got.does).toEqual([]); hearing.lamps(a, false); hearing.lamps(a, false); expect(got.does).toEqual(['lamp']); hearing.lamps(b, true); hearing.lamps(null, false); expect(got.does).toHaveLength(1) })

const open = { free: () => 1e9 } as unknown as Physics, flat = { height: () => 0 } as unknown as Ground
test('on foot the phone turns the view at once, and a shaking hand does not hold it', () => {
  const camera = new PerspectiveCamera(), eye = createCamera(camera, flat, open, false), place = new Vector3(), run = (seconds: number, each: () => void = () => {}) => { for (let i = 0; i < seconds * 60; i++) { each(); eye.update(place, 1.6, 1 / 60) } }; eye.jump(0, place); run(1)
  eye.tilt(0.5, 0, 1 / 60); run(1); expect(eye.yaw).toBeCloseTo(0.5, 2); for (let i = 0; i < 50; i++) eye.tilt(0, 0.3, 1 / 60); run(1); expect(-camera.rotation.x).toBeCloseTo(1.25, 1)
  // Keys alone turn the view after the way one goes. A hand that only shakes does not stop that.
  run(2, () => { eye.tilt(0.0001, 0, 1 / 60); eye.follow(1.2, 1 / 60) }); const now = eye.yaw; expect(now).toBeGreaterThan(0.52); run(1, () => { eye.tilt(0.02, 0, 1 / 60); eye.follow(-1.2, 1 / 60) }); expect(eye.yaw).toBeCloseTo(now + 1.2, 1)
})
test('while driving the view goes back by itself, although the hand shakes', () => {
  const camera = new PerspectiveCamera(), eye = createJeepCamera(camera, flat, open, true), place = new Vector3(0, 1, 0), q = new Quaternion(), d = new Vector3(), side = () => { camera.getWorldDirection(d); return Math.atan2(d.x, -d.z) }, run = (seconds: number, each: () => void = () => {}) => { for (let i = 0; i < seconds * 60; i++) { each(); eye.update(place, q, 0, 12, 1 / 60) } }; eye.take(place, 0); run(1)
  for (let i = 0; i < 20; i++) eye.tilt(0.05, 0, 1 / 60); run(0.7); expect(side()).toBeGreaterThan(0.8); run(6, () => eye.tilt(0.0002, 0, 1 / 60)); expect(Math.abs(side())).toBeLessThan(0.1)
})
