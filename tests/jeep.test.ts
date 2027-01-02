// The jeep on pretend hills with a winding road. On real land: jeep-real.test.ts.
import { PerspectiveCamera, Scene, Vector3 } from 'three'
import { expect, test } from 'vitest'
import { COVER, SURFACE, type Pack, type Road } from '../src/data/pack'
import { cornerOf, frameAt, type Tile } from '../src/world/geo'
import type { Piece } from '../src/world/parts'
import { makeLook } from '../src/world/look'
import { createJeep } from '../src/person/jeep'
import { createPhysics, STEP } from '../src/person/physics'
import { buildHouses } from '../src/built/houses.build'
import { follow, gas, landOf, none, run, start, up, type Land } from './jeep.help'

/** Land from a formula, `across` squares wide and one high, with a road of so many points: x, z in metres. */
function pretend(height: (x: number, z: number) => number, line: [number, number][], { across = 3, surface = SURFACE.tar as number, width = 6, house = null as [number, number, number, number] | null, /** Its outline runs the wrong way round. */ back = false, roof = 0, cover = -1 } = {}): Land {
  const frame = frameAt({ lat: 10.77, lon: 76.74 }), side = frame.side, n = 257, cell = side / (n - 1)
  const pieces = Array.from({ length: across * 2 }, (_, k): Piece => {
    const tile: Tile = { x: frame.zero.x + (k % across), y: frame.zero.y + Math.floor(k / across) }, at = cornerOf(frame, tile), h = new Float32Array((n + 2) ** 2)
    for (let j = 0; j < n + 2; j++) for (let i = 0; i < n + 2; i++) h[j * (n + 2) + i] = height(at.x + (i - 1) * cell, at.z + (j - 1) * cell)
    const inside = line.filter(([x, z], i) => [line[i - 1], [x, z], line[i + 1]].some((p) => p && p[0] >= at.x - 1 && p[0] <= at.x + side + 1 && p[1] >= at.z && p[1] < at.z + side))
    const roads: Road[] = inside.length > 1 ? [{ kind: 3, surface, bridge: false, width, name: 'Pretend Road', points: Float32Array.from(inside.flatMap(([x, z]) => [(x - at.x) / side, height(x, z), (z - at.z) / side])) }] : []
    return { tile, version: 1, ...at, pack: { side, n, heights: () => h, roads: () => roads, houses: () => (house && house[0] >= at.x && house[0] < at.x + side && house[1] >= at.z && house[1] < at.z + side ? [{ kind: 0, floors: 1, roof, colour: 0, floor: height(house[0], house[1]), height: 4, seed: 1, rings: [Float32Array.from((back ? [[0, 1], [1, 1], [1, 0], [0, 0]] : [[0, 0], [1, 0], [1, 1], [0, 1]]).flatMap(([a, b]) => [(house[0] + a * house[2] - at.x) / side, (house[1] + b * house[3] - at.z) / side]))] }] : []), waters: () => [], cover: () => (cover < 0 ? null : { n: 1, cells: Uint8Array.of(cover) }) } as unknown as Pack }
  })
  return landOf(pieces, frame)
}
const winding = (long: number): [number, number][] => Array.from({ length: Math.floor(long / 9) }, (_, i) => { const x = 60 + i * 9; return [x, 600 + 70 * Math.sin(x / 130) + 22 * Math.sin(x / 47)] })
const straight = (from: number, to: number): [number, number][] => Array.from({ length: Math.ceil((to - from) / 9) + 1 }, (_, i) => [from + i * 9, 600])
const hills = (x: number, z: number) => 100 + 14 * Math.sin(x / 170) + 5 * Math.sin(x / 61 + z / 90) + 6 * Math.cos(z / 120)

test('follows a winding road at 80 km/h, with its wheels on the ground', async () => {
  const line = winding(3200), { land, physics, jeep } = await start(pretend(hills, line), line[1][0], line[1][1], Math.PI / 2), pilot = follow(jeep, line, 22.2); let off = 0, low = 0, fast = 0, side = 0, t = 0
  while (!pilot.done && t < 300) { run(physics, jeep, () => pilot.want(), 1, () => { const h = land.height(jeep.at.x, jeep.at.z)!; low = Math.min(low, jeep.at.y - h); off = Math.max(off, jeep.at.y - h); fast = Math.max(fast, jeep.speed); side = Math.max(side, 1 - up(jeep)) }); t++ }
  console.log(`road of 3.1 km in ${t} s, fastest ${(fast * 3.6).toFixed(0)} km/h, over the land ${low.toFixed(2)}..${off.toFixed(2)} m`); expect(pilot.done).toBe(true); expect(low).toBeGreaterThan(-0.4); expect(off).toBeLessThan(1.2); expect(fast * 3.6).toBeGreaterThan(76); expect(side).toBeLessThan(0.2)
})

test('parked on a steep road for 60 seconds it stays, and it starts there uphill', async () => {
  for (const heading of [Math.PI / 2, -Math.PI / 2, 0.6]) {
    const line = straight(50, 900), { physics, jeep } = await start(pretend((x) => x * 0.25, line), 400, 600, heading); const a = jeep.at.clone(); jeep.wake(); run(physics, jeep, none, 60)
    const moved = jeep.at.distanceTo(a); console.log('25 % steep, 60 s:', (moved * 100).toFixed(1), 'cm, asleep', jeep.asleep); expect(moved).toBeLessThan(0.2)
    if (heading === Math.PI / 2) { run(physics, jeep, gas, 8); console.log('uphill after 8 s', (jeep.speed * 3.6).toFixed(0), 'km/h'); expect(jeep.speed).toBeGreaterThan(6); run(physics, jeep, { gas: 0, steer: 0, brake: true }, 6); expect(Math.abs(jeep.speed)).toBeLessThan(0.05) }
  }
})

test('the zero point moves at 90 km/h, and the jeep does not notice', async () => {
  const line = straight(40, 3500), land = pretend(hills, line), { physics, jeep } = await start(land, 60, 600, Math.PI / 2), side = land.frame.side
  const other = await start(pretend(hills, line), 60, 600, Math.PI / 2)
  run(physics, jeep, gas, 40); run(other.physics, other.jeep, gas, 40); console.log('after 40 s', (jeep.speed * 3.6).toFixed(1), 'km/h'); expect(jeep.speed * 3.6).toBeGreaterThan(82); expect(jeep.speed * 3.6).toBeLessThan(93)
  land.move(-side, 0); let worst = 0
  for (let i = 0; i < 90; i++) { run(physics, jeep, { ...gas, steer: 0.1 }, STEP); run(other.physics, other.jeep, { ...gas, steer: 0.1 }, STEP); worst = Math.max(worst, Math.hypot(jeep.at.x + side - other.jeep.at.x, jeep.at.y - other.jeep.at.y, jeep.at.z - other.jeep.at.z)) }
  console.log('off after the shift', worst.toFixed(4), 'm'); expect(worst).toBeLessThan(0.03)
})

test('stops softly before land that is not there yet', async () => {
  const line = straight(40, 1190), land = pretend(() => 50, line, { across: 1 }), { physics, jeep } = await start(land, 60, 600, Math.PI / 2); let hard = 0, last = 0
  run(physics, jeep, gas, 90, () => { hard = Math.max(hard, (last - jeep.speed) / STEP); last = jeep.speed }); console.log('stands', (land.frame.side - jeep.at.x).toFixed(1), 'm before the end, braking', hard.toFixed(1)); expect(jeep.at.x).toBeLessThan(land.frame.side - 2); expect(land.frame.side - jeep.at.x).toBeLessThan(40); expect(hard).toBeLessThan(6)
})

test('tar is quick, earth slower, a field slow; right is right; it leans out and dips; it brakes', async () => {
  const line = straight(40, 3500), fast: number[] = []
  for (const [surface, z] of [[SURFACE.tar, 600], [SURFACE.earth, 600], [SURFACE.tar, 640]]) { const { physics, jeep } = await start(pretend(() => 50, line, { surface }), 60, z, Math.PI / 2); run(physics, jeep, gas, 25); fast.push(jeep.speed * 3.6) }
  console.log('top speeds tar, earth, field', fast.map((f) => f.toFixed(0)).join(', ')); expect(fast[0]).toBeGreaterThan(80); expect(fast[0]).toBeLessThan(91); expect(fast[1]).toBeLessThan(60); expect(fast[2]).toBeLessThan(36)
  const { physics, jeep } = await start(pretend(() => 50, line, { width: 400 }), 60, 600, Math.PI / 2), roll = () => 2 * (jeep.q.x * jeep.q.y + jeep.q.w * jeep.q.z), nose = () => 2 * (jeep.q.y * jeep.q.z - jeep.q.w * jeep.q.x)
  run(physics, jeep, gas, 6); const before = jeep.heading(); run(physics, jeep, { gas: 0.5, steer: 1, brake: false }, 1.5); console.log('turned right by', (((jeep.heading() - before + 7) % 6.283 - 0.717) * 57.3).toFixed(0), 'degrees, leans', (Math.asin(roll()) * 57.3).toFixed(1)); expect(Math.sin(jeep.heading() - before)).toBeGreaterThan(0.2); expect(roll()).toBeGreaterThan(0.02)
  run(physics, jeep, gas, 5); let dip = 0; const v = jeep.speed, x = jeep.at.clone(); let t = 0; run(physics, jeep, { gas: -1, steer: 0, brake: false }, 5, () => { if (jeep.speed > 0.3) t += STEP; dip = Math.max(dip, nose()) }); console.log(`from ${(v * 3.6).toFixed(0)} km/h it stands after ${t.toFixed(1)} s and ${jeep.at.distanceTo(x).toFixed(0)} m, dips ${(dip * 57.3).toFixed(1)} degrees`); expect(dip).toBeGreaterThan(0.01); expect(jeep.speed).toBeLessThan(0)
})

test('a rice field holds it, and from its roof it comes back on its wheels', async () => {
  const { physics, jeep } = await start(pretend(() => 50, straight(40, 1190), { cover: COVER.rice }), 300, 700, 0); run(physics, jeep, gas, 8); console.log('rice field', (jeep.speed * 3.6).toFixed(1), 'km/h'); expect(jeep.speed).toBeGreaterThan(1); expect(jeep.speed * 3.6).toBeLessThan(12)
  physics.world.forEachRigidBody((b) => { b.setRotation({ x: 0, y: 0, z: 1, w: 0 }, true); b.setTranslation({ x: 300, y: 52.2, z: 640 }, true) }); run(physics, jeep, none, 5); expect(up(jeep)).toBeLessThan(0.5); const y = jeep.at.y
  jeep.upright(); run(physics, jeep, none, 3); console.log('upside down at', y.toFixed(2), 'then', jeep.at.y.toFixed(2), 'up', up(jeep).toFixed(3)); expect(up(jeep)).toBeGreaterThan(0.99); expect(Math.abs(jeep.at.y - 50)).toBeLessThan(0.05)
})

test('no house lets it in, from no side and at no speed, and one that came over it lets it out again', async () => {
  const line = straight(40, 1190), square: [number, number, number, number] = [500, 585, 30, 30]; let fast = 0
  for (const back of [false, true]) for (const far of [8, 40, 200]) for (const turn of [0, 0.5, 1, 1.4]) {
    const { physics, jeep } = await start(pretend(() => 50, line, { width: 400, house: square, back }), 500 - Math.cos(turn) * far, 600 - Math.sin(turn) * far * 0.95, Math.PI / 2 + turn); let inn = false
    run(physics, jeep, gas, 14, () => { fast = Math.max(fast, jeep.speed); inn ||= physics.inHouse(jeep.at.x, jeep.at.z) }); expect(inn, `from ${far} m, turned by ${turn}, outline ${back}`).toBe(false); physics.dispose()
  }
  for (const back of [false, true]) {
    const { physics, jeep } = await start(pretend(() => 50, line, { width: 400, house: square, back }), 480, 600, Math.PI / 2); physics.world.forEachRigidBody((b) => b.setTranslation({ x: 515, y: 50, z: 600 }, true)); run(physics, jeep, none, 0.5); expect(physics.inHouse(jeep.at.x, jeep.at.z)).toBe(true)
    run(physics, jeep, gas, 8); expect(physics.inHouse(jeep.at.x, jeep.at.z)).toBe(false); physics.dispose()
  }
  console.log('fastest against a wall', (fast * 3.6).toFixed(0), 'km/h')
})

test('the walls of a hall are there before one reaches them, and nobody gets the jeep inside of it', async () => {
  // Its middle is in a block that begins 110 m behind its wall.
  const hall: [number, number, number, number] = [340, 400, 400, 400], { physics, jeep } = await start(pretend(() => 50, straight(40, 1190), { width: 400, house: hall }), 200, 600, Math.PI / 2); let far = -1e9
  run(physics, jeep, gas, 15, () => { far = Math.max(far, jeep.at.x) }); console.log('stands', (340 - far).toFixed(1), 'm before the wall'); expect(far).toBeLessThan(340); expect(far).toBeGreaterThan(336)
  expect(jeep.put(540, 600, 0)).toBe(false); expect(jeep.put(345, 600, 0)).toBe(true); expect(physics.inHouse(jeep.at.x, jeep.at.z)).toBe(false); physics.dispose()
})

test('down a hill it does not roll in over the wall of a house that stands deep in the slope', async () => {
  for (const roof of [0, 1]) {
    const land = pretend((x) => 50 + x * 0.27, straight(40, 1190), { width: 400, house: [500, 590, 14, 20], roof }), solids = new Map(land.pieces().map((p) => [p, [buildHouses(p.pack, land.frame.side).data.solids]])); Object.assign(land, { solids: (p: Piece) => solids.get(p) })
    const { physics, jeep } = await start(land, 540, 600, -Math.PI / 2); let near = 1e9; run(physics, jeep, gas, 10, () => { near = Math.min(near, jeep.at.x) }); console.log('roof', roof, 'stands', (near - 514).toFixed(1), 'm above the house'); expect(near).toBeGreaterThan(514); expect(near).toBeLessThan(518); physics.dispose()
  }
})

test('the whole jeep: getting in, keys, camera, horn, lamps, and out again where there is room', async () => {
  // Rapier looks for the clock in the window, when there is one.
  Object.assign(globalThis, { window: Object.assign(new EventTarget(), { performance }), document: new EventTarget(), HTMLElement: class {}, HTMLButtonElement: class {}, Worker: class extends EventTarget { postMessage() {} terminate() {} } })
  // A house stands so near on the right side that nobody could get out there.
  const line = straight(40, 1190), land = pretend(() => 50, line, { house: [340, 603.4, 60, 12] }), physics = await createPhysics(land), look = makeLook(), scene = new Scene(), camera = new PerspectiveCamera()
  const jeep = createJeep({ scene, camera, ground: land, look, dom: new EventTarget() as unknown as HTMLElement, calm: false, physics }), key = (name: string, code: string) => window.dispatchEvent(Object.assign(new Event(name, { cancelable: true }), { code }))
  const pass = (seconds: number, after?: () => void) => { for (let t = 0; t < seconds; t += 1 / 60) { physics.around([jeep.place]); physics.step(1 / 60); jeep.update(1 / 60); after?.() } }
  expect(jeep.take()).toBe(false); expect(jeep.park(300, 602, Math.PI / 2)).toBe(true); pass(2); expect(jeep.near(300, 604)).toBe(true); expect(jeep.near(300, 606)).toBe(false)
  const heard: boolean[] = []; jeep.onHorn((on) => heard.push(on)); key('keydown', 'KeyW'); pass(1); expect(jeep.speed).toBeCloseTo(0); key('keyup', 'KeyW')
  camera.position.set(290, 60, 590); expect(jeep.take()).toBe(true); key('keydown', 'KeyH'); key('keyup', 'KeyH'); expect(heard).toEqual([true, false]); key('keydown', 'KeyL'); expect(jeep.lights).toBe(true)
  let jump = 0; const last = new Vector3().copy(camera.position); key('keydown', 'KeyW'); pass(4, () => { jump = Math.max(jump, camera.position.distanceTo(last)); last.copy(camera.position) }); key('keyup', 'KeyW'); expect(jeep.kmh).toBeGreaterThan(20); expect(jump).toBeLessThan(0.6)
  expect(camera.position.x).toBeLessThan(jeep.place.x - 4); expect(camera.position.y).toBeGreaterThan(50.5)
  while (jeep.place.x < 352) pass(1 / 60); key('keydown', 'Space'); pass(5); key('keyup', 'Space'); expect(jeep.kmh).toBeLessThan(0.5)
  key('keydown', 'KeyV'); pass(1.2); expect(camera.position.distanceTo(jeep.place)).toBeLessThan(2)
  const { x, z } = jeep.leave(); console.log('stands at', jeep.place.toArray().map((v) => v.toFixed(1)).join(', '), 'one gets out at', x.toFixed(1), z.toFixed(1), 'revs', jeep.revs.toFixed(2)); expect(jeep.driving).toBe(false); expect(physics.inHouse(x, z, 0.4)).toBe(false); expect(z).toBeLessThan(jeep.place.z)
  const before = camera.position.clone(); pass(1); expect(camera.position.distanceTo(before)).toBe(0)
  jeep.remove(); expect(jeep.here).toBe(false); expect(jeep.near(x, z)).toBe(false); expect(jeep.park(200, 602, 0)).toBe(true); jeep.dispose(); expect(scene.children.length).toBe(0); physics.dispose()
})
