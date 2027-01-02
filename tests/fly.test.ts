/** Small things that fly, on pretend land: a helicopter, a balloon and a motor glider. How they take off, stay up, land and what stops them, and that large ones do not fly. */
import { Group, Mesh, Object3D, Scene } from 'three'
import { describe, expect, test } from 'vitest'
import { AIR, flies, readLife, type AirKind, type DriveLife } from '../src/assets/life'
import { rideOf } from '../src/assets/ride'
import type { Pack } from '../src/data/pack'
import { feelOf } from '../src/person/bike-feel'
import { createBikeLook } from '../src/person/bike-look'
import { CEILING, createBikeRules } from '../src/person/bike-rules'
import { bikeShapes } from '../src/person/bike-shape'
import type { Drive } from '../src/person/jeep-rules'
import { createPhysics, STEP, TOUCH, touches } from '../src/person/physics'
import { seatsOf, STOCK } from '../src/person/seats'
import { cornerOf, frameAt } from '../src/world/geo'
import { makeLook } from '../src/world/look'
import { landOf } from './jeep.help'

const E = Math.PI / 2, KINDS: AirKind[] = ['helicopter', 'balloon', 'glider']
interface More { house?: [x: number, z: number, wide: number, deep: number]; pond?: [x: number, z: number, wide: number, deep: number] }
async function air(kind: AirKind, { house, pond }: More = {}, x = 300, z = 600, height: (x: number, z: number) => number = () => 100) {
  const frame = frameAt({ lat: 10.77, lon: 76.74 }), side = frame.side, n = 257, cell = side / (n - 1), at = cornerOf(frame, frame.zero), h = new Float32Array((n + 2) ** 2); for (let j = 0; j < n + 2; j++) for (let i = 0; i < n + 2; i++) h[j * (n + 2) + i] = height(at.x + (i - 1) * cell, at.z + (j - 1) * cell)
  const u = (v: number, o: number) => (v - o) / side, houses = house ? [{ kind: 0, floors: 2, roof: 0, colour: 0, floor: 100, height: 8, seed: 1, name: '', rings: [Float32Array.from([[0, 0], [1, 0], [1, 1], [0, 1]].flatMap(([a, b]) => [u(house[0] + a * house[2], at.x), u(house[1] + b * house[3], at.z)]))] }] : []
  const waters = pond ? [{ kind: 1, line: false, width: 0, level: 100, name: '', rings: [Float32Array.from([[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([a, b]) => [u(pond[0] + a * pond[2], at.x), 100, u(pond[1] + b * pond[3], at.z)]))] }] : []
  const pack = { side, n, heights: () => h, roads: () => [], houses: () => houses, waters: () => waters, cover: () => null } as unknown as Pack, land = landOf([{ tile: { ...frame.zero }, version: 1, ...at, pack } as never], frame), physics = await createPhysics(land), b = createBikeRules(land, physics), put = b.put(kind, x, z, E, undefined, STOCK[kind])
  const go = (want: Partial<Drive>, seconds: number, each?: () => void) => { for (let t = 0; t < seconds - 1e-9; t += STEP) { physics.around([b.at]); physics.step(STEP, () => b.tick({ gas: 0, steer: 0, brake: false, ...want }, 0)); each?.() } }
  return { b, go, put, physics }
}
const over = (b: { at: { y: number } }) => b.at.y - 100

describe('in the air', () => {
  for (const kind of ['helicopter', 'balloon'] as const) test(`${kind}: goes straight up, stays there when nobody does anything, and comes down softly`, async () => {
    const { b, go, put } = await air(kind), { up } = feelOf(kind, STOCK[kind]).air!; expect(put).toBe(true); go({}, 2); expect(b.high).toBe(0); expect(over(b)).toBeCloseTo(0, 1)
    go({ rise: 1 }, 6); expect(b.high).toBeGreaterThan(up * 3); expect(b.high).toBeLessThan(up * 6.5); expect(Math.hypot(b.at.x - 300, b.at.z - 600)).toBeLessThan(0.5); go({}, 2); const { high } = b; go({}, 8); expect(Math.abs(b.high - high)).toBeLessThan(1.5)
    let fastest = 0, was = b.at.y; go({ rise: -1 }, 25, () => { if (b.high < 0.3) fastest = Math.max(fastest, (was - b.at.y) / STEP); was = b.at.y }); expect(b.high).toBe(0); expect(b.firm).toBe(true); expect(fastest).toBeLessThan(1.6)
  })
  test('a helicopter flies on, turns in the air, and who only pushes forward takes off too', async () => {
    const { b, go } = await air('helicopter', {}, 120), { top } = feelOf('helicopter', STOCK.helicopter); go({ gas: 1 }, 14); expect(b.high).toBeGreaterThan(1.5); expect(b.speed).toBeGreaterThan(top * 0.7); expect(b.at.x).toBeGreaterThan(200); expect(b.pitch).toBeLessThan(-0.05); go({}, 8); expect(Math.abs(b.speed)).toBeLessThan(2); const { heading } = b; go({ steer: 1 }, 2); expect(b.heading).toBeGreaterThan(heading + 1)
  })
  test('a motor glider needs speed: it stands still with "up" alone, rolls, takes off, sinks without gas and lands', async () => {
    const { b, go } = await air('glider', {}, 60), { lift } = feelOf('glider', STOCK.glider).air!; go({ rise: 1 }, 3); expect(b.high).toBe(0); let left = 0; go({ gas: 1 }, 12, () => { if (!left && b.high > 0.3) left = b.speed }); expect(left).toBeGreaterThanOrEqual(lift * 0.95); expect(b.high).toBeGreaterThan(3); go({ gas: 1, rise: 1 }, 6); const { high } = b; expect(high).toBeGreaterThan(8)
    go({}, 4); expect(b.high).toBeLessThan(high + 1); expect(b.speed).toBeGreaterThanOrEqual(lift * 0.8); go({ steer: 1, gas: 1 }, 3); expect(b.lean).toBeGreaterThan(0.08); go({ gas: -1 }, 60); expect(b.high).toBe(0); expect(Math.abs(b.speed)).toBeLessThan(3)
  })
  test('nobody gets higher than the ceiling', async () => { for (const kind of ['helicopter', 'balloon'] as const) { const { b, go } = await air(kind); go({ rise: 1 }, 1); b.at.y = 100 + CEILING - 25; go({ rise: 1 }, 22); expect(over(b)).toBeGreaterThan(CEILING * 0.85); expect(over(b)).toBeLessThan(CEILING + 1) } })
  test('a wall stops it, over the roof it flies on, and on the roof it can stand', async () => {
    const wall: More = { house: [330, 585, 30, 30] }, low = await air('helicopter', wall); low.go({ rise: 1 }, 0.6); low.go({ gas: 0.6 }, 12); const inside = low.b.at.x > 330 && low.b.at.x < 360 && over(low.b) < 7.5; expect(inside).toBe(false)
    const high = await air('helicopter', wall); high.go({ rise: 1 }, 5); high.go({ gas: 0.6 }, 3.5); while (high.b.at.x < 340 && high.b.speed > 0) high.go({ gas: 0.3 }, 0.1); high.go({}, 3); if (high.b.at.x < 358) { high.go({ rise: -1 }, 15); expect(high.b.high).toBe(0); expect(over(high.b)).toBeGreaterThan(7); expect(high.b.firm).toBe(false) }
  })
  test('over a tree it does not come down, and says that something is in its way', async () => {
    const { b, go, physics } = await air('helicopter'), { R, world } = physics; go({ rise: 1 }, 4); world.createCollider(R.ColliderDesc.cylinder(3, 0.25).setTranslation(300.3, 103, 600).setCollisionGroups(touches(TOUCH.WALL))); let told = false; go({ rise: -1 }, 12, () => { told ||= b.caught }); expect(told).toBe(true); expect(b.high).toBeGreaterThan(4); go({ rise: -1, gas: 1 }, 1.5); go({ gas: 1 }, 3); expect(b.caught).toBe(false); expect(b.at.x).toBeGreaterThan(306); go({}, 3); go({ rise: -1 }, 12); expect(b.high).toBe(0)
  })
  test('on the ground a glider rolls downhill without flying', async () => { const { b, go } = await air('glider', {}, 300, 600, (x) => 100 - Math.max(x - 290, 0) * 0.08); let most = 0; go({ gas: 0.3 }, 6, () => { most = Math.max(most, b.high) }); expect(b.at.x).toBeGreaterThan(305); expect(b.speed).toBeLessThan(feelOf('glider', STOCK.glider).air!.lift); expect(most).toBeLessThan(0.1) })
  test('it lands on water and not under it, and there nobody gets out', async () => { const { b, go } = await air('helicopter', { pond: [300, 600, 60, 60] }, 300, 600, (x, z) => (Math.abs(x - 300) < 58 && Math.abs(z - 600) < 58 ? 97 : 100.3)); let low = 1e9; go({ rise: 1 }, 2); go({ rise: -1 }, 6, () => { low = Math.min(low, b.at.y) }); expect(low).toBeGreaterThan(99.9); expect(b.firm).toBe(false) })
})

describe('what flies', () => {
  const { helicopter } = STOCK, large = (kind: AirKind, more: Partial<NonNullable<DriveLife['air']>>) => readLife({ ...STOCK[kind], air: { ...STOCK[kind].air!, ...more } })
  test('small ones fly, larger ones only stand there, and so does one that says nothing of its size', () => {
    for (const kind of KINDS) { expect(readLife(STOCK[kind])).toEqual(STOCK[kind]); expect(flies(kind)).toBe(true); expect(large(kind, { wide: AIR[kind].wide / 2 + 0.5 })).toBeNull(); expect(large(kind, { high: AIR[kind].high + 0.5 })).toBeNull() }
    expect(readLife({ ...helicopter, air: undefined })).toBeNull(); expect(rideOf('helicopter', 'Helicopter', readLife(helicopter))).toBe('helicopter'); expect(rideOf('helicopter', 'Helicopter', null)).toBeNull(); expect(readLife({ ...STOCK.car, air: { wide: 2, high: 2 } })).not.toHaveProperty('air'); for (const k of ['car', 'boat', 'jeep', null, 'constructor']) expect(flies(k)).toBe(false)
  })
  test('it has seats for those who come along, and a shape in code until its file is there', () => { for (const kind of KINDS) { expect(seatsOf(kind, STOCK[kind])).toHaveLength(STOCK[kind].seats.length); const { body } = bikeShapes(kind, STOCK[kind]); body.computeBoundingBox(); const b = body.boundingBox!; expect(b.min.y).toBeGreaterThan(-0.05); expect(b.max.y).toBeGreaterThan(STOCK[kind].box.high); expect(b.max.x).toBeLessThan(STOCK[kind].air!.wide + 0.3) } })
  test('its rotors turn around their own axis, and only they', () => {
    const look = createBikeLook(new Scene(), makeLook()), thing = new Group(), part = (turns: string | null, axis?: string) => { const o = new Object3D(); if (turns) o.userData = { turns, axis }; o.add(new Mesh()); thing.add(o); return o }, over = part('spin', 'y'), tail = part('spin', 'x'), body = part(null); look.wear('helicopter', thing, helicopter); for (let i = 0; i < 20; i++) look.spin(0.05)
    expect(over.rotation.y).not.toBe(0); expect(over.rotation.x).toBe(0); expect(tail.rotation.x).not.toBe(0); expect(tail.rotation.y).toBe(0); expect(body.rotation.y).toBe(0); look.move(3, 0, false); expect(tail.rotation.y).toBe(0)
  })
})
