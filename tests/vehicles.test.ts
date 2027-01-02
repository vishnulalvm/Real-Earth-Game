/** What an AI made and somebody drives, on pretend land: a car, an auto, a van, a truck, a bus and a boat. How each goes and turns, what stops it, and where one sits. */
import { Group, Mesh, MeshStandardMaterial, Object3D, Scene, Vector3 } from 'three'
import { describe, expect, test } from 'vitest'
import type { DriveKind, DriveLife } from '../src/assets/life'
import { farFrom, getOn, rideOf } from '../src/assets/ride'
import type { Pack, Road } from '../src/data/pack'
import { feelOf, FEEL, FIT, fitOf, helmOf, toneOf, viewOf, type BikeKind } from '../src/person/bike-feel'
import { createBikeLook } from '../src/person/bike-look'
import { createBikeRules, floatsAt } from '../src/person/bike-rules'
import { bikeShapes } from '../src/person/bike-shape'
import type { Drive } from '../src/person/jeep-rules'
import { ashore, outOfBox } from '../src/person/out'
import { createPhysics, STEP, TOUCH, touches } from '../src/person/physics'
import { SEATS, seatsOf, STOCK } from '../src/person/seats'
import { cornerOf, frameAt } from '../src/world/geo'
import { makeLook } from '../src/world/look'
import { landOf } from './jeep.help'

const E = Math.PI / 2, BUS: DriveLife = { is: 'drive', kind: 'bus', base: 5.64, wheel: 0.5, half: 1.07, box: { wide: 1.25, front: 5.02, back: 6.2, high: 3.1 }, seat: [0.77, 1.65, -3.51], floor: 1.1, helm: [0.77, 1.95, -3.96, 0.5, 0.23], bars: false, seats: [[-0.8, 1.65, -2.7, 0], [0.8, 1.65, 1, Math.PI]] }
const { helicopter: _h, balloon: _b, glider: _g, ...GROUND } = STOCK, /* what flies has tests of its own: fly.test.ts */ OF = { ...GROUND, bus: BUS } as Record<DriveKind, DriveLife>, WHEELS = ['car', 'auto', 'van', 'truck', 'bus'] as const
interface More { house?: [x: number, z: number, wide: number, deep: number]; /** Around its middle: half of its sides. */ pond?: [x: number, z: number, wide: number, deep: number]; tree?: { x: number; z: number; radius: number }; /** A very wide road from the west to the east. */ tar?: boolean; drive?: DriveLife | null }
async function ride(kind: BikeKind, height: (x: number, z: number) => number, x: number, z: number, heading: number, { house, pond, tree, tar, drive = kind in OF ? OF[kind as DriveKind] : null }: More = {}) {
  const frame = frameAt({ lat: 10.77, lon: 76.74 }), side = frame.side, n = 257, cell = side / (n - 1), at = cornerOf(frame, frame.zero), h = new Float32Array((n + 2) ** 2); for (let j = 0; j < n + 2; j++) for (let i = 0; i < n + 2; i++) h[j * (n + 2) + i] = height(at.x + (i - 1) * cell, at.z + (j - 1) * cell)
  const u = (v: number, o: number) => (v - o) / side, houses = house ? [{ kind: 0, floors: 1, roof: 0, colour: 0, floor: height(house[0], house[1]), height: 4, seed: 1, name: '', rings: [Float32Array.from([[0, 0], [1, 0], [1, 1], [0, 1]].flatMap(([a, b]) => [u(house[0] + a * house[2], at.x), u(house[1] + b * house[3], at.z)]))] }] : []
  const waters = pond ? [{ kind: 1, line: false, width: 0, level: 100, name: '', rings: [Float32Array.from([[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([a, b]) => [u(pond[0] + a * pond[2], at.x), 100, u(pond[1] + b * pond[3], at.z)]))] }] : [], road = { kind: 3, surface: 0, bridge: true, width: 120, name: '', points: Float32Array.from(Array.from({ length: 59 }, (_, i) => [u(20 + i * 20, at.x), 100, u(600, at.z)]).flat()) } as Road
  const pack = { side, n, heights: () => h, roads: () => (tar ? [road] : []), houses: () => houses, waters: () => waters, cover: () => null } as unknown as Pack, land = landOf([{ tile: { ...frame.zero }, version: 1, ...at, pack } as never], frame); if (tree) land.trunks = (x, z, r) => (Math.hypot(tree.x - x, tree.z - z) < r ? [tree] : [])
  const physics = await createPhysics(land), bike = createBikeRules(land, physics), put = bike.put(kind, x, z, heading, undefined, drive)
  const go = (want: Partial<Drive>, seconds: number, each?: () => void) => { for (let t = 0; t < seconds - 1e-9; t += STEP) { physics.around([bike.at]); physics.step(STEP, () => bike.tick({ gas: 0, steer: 0, brake: false, ...want }, 0)); each?.() } }
  /** Keeps about this speed in a bend. */
  const round = (fast: number, steer: number, seconds: number, each?: () => void) => { for (let t = 0; t < seconds - 1e-9; t += STEP) go({ gas: bike.speed < fast ? 0.7 : 0, steer }, STEP, each) }
  /** How deep a thin post at x, z stands in its box: below zero it is beside it. */
  const inside = (px: number, pz: number) => { const { wide, front, back } = drive!.box, dx = px - bike.at.x, dz = pz - bike.at.z, s = Math.sin(bike.heading), c = Math.cos(bike.heading), along = dx * s - dz * c, across = Math.abs(dx * c + dz * s); return Math.min(wide - across, front - along, along + back) }
  return { land, physics, bike, go, round, put, inside }
}
const flat = () => 100, box = (kind: DriveKind) => OF[kind].box

describe('on wheels', () => {
  for (const kind of WHEELS) test(`${kind}: about its top speed, a stop, and slowly back`, async () => {
    const { bike, go } = await ride(kind, flat, 60, 600, E, { tar: true }), { top, back } = feelOf(kind, OF[kind]); go({ gas: 1 }, 24); expect(bike.on).toBe('hard'); expect(bike.speed).toBeGreaterThan(top * 0.88); expect(bike.speed).toBeLessThan(top * 1.02); expect(Math.abs(bike.at.z - 600)).toBeLessThan(0.1)
    const { x } = bike.at; go({ brake: true }, 8); expect(bike.speed).toBe(0); expect(bike.at.x - x).toBeLessThan(65); go({ gas: -1 }, 6); expect(bike.speed).toBeLessThan(-back * 0.8); expect(bike.speed).toBeGreaterThan(-back * 1.1)
  })
  test('each has its own temper: a car is the quickest, a truck and a bus need the widest bends, an auto the smallest', () => {
    const f = Object.fromEntries(WHEELS.map((k) => [k, feelOf(k, OF[k])])); expect(f.car.top).toBeGreaterThan(f.van.top); expect(f.van.top).toBeGreaterThan(f.truck.top); expect(f.auto.top * 3.6).toBeCloseTo(50, -1); expect(f.car.go).toBeGreaterThan(f.van.go); expect(f.van.go).toBeGreaterThan(f.truck.go)
    expect(f.auto.circle).toBeLessThan(f.car.circle); expect(f.car.circle).toBeLessThan(f.van.circle); expect(f.van.circle).toBeLessThan(f.truck.circle); expect(f.truck.circle).toBeLessThan(f.bus.circle); expect(f.bus.circle).toBeCloseTo(FEEL.bus.circle, 0)
    // No front wheel turns farther than it can: a longer one of the same kind needs a wider bend.
    for (const k of WHEELS) expect(Math.atan(OF[k].base / f[k].circle)).toBeLessThan(0.82); expect(feelOf('car', { ...OF.car, base: 3.4 }).circle).toBeGreaterThan(f.car.circle * 1.2)
  })
  for (const kind of WHEELS) test(`${kind}: turns in its circle, and the back wheels follow without sliding`, async () => {
    const { bike, round } = await ride(kind, flat, 300, 600, E), b = OF[kind].base / 2, { circle } = feelOf(kind, OF[kind]); let west = 1e9, east = -1e9, slid = 0, leans = 0; const back = () => ({ x: bike.at.x - Math.sin(bike.heading) * b, z: bike.at.z + Math.cos(bike.heading) * b }); round(2, 1, 6); let was = back()
    round(2, 1, circle * 4, () => { const p = back(), dx = p.x - was.x, dz = p.z - was.z; slid = Math.max(slid, Math.abs(dx * Math.cos(bike.heading) + dz * Math.sin(bike.heading))); was = p; west = Math.min(west, bike.at.x); east = Math.max(east, bike.at.x); leans = Math.max(leans, Math.abs(bike.lean)) })
    expect(east - west).toBeGreaterThan(circle * 1.9); expect(east - west).toBeLessThan(circle * 2.4 + 0.5); expect(slid).toBeLessThan(0.006); expect(leans).toBeLessThan(0.1)
  })
  for (const kind of WHEELS) test(`${kind}: a wall stops it at its bumper, fast and slow, and it can go back`, async () => {
    for (const gas of [1, 0.5]) {
      const { bike, go } = await ride(kind, flat, 200, 600, E, { house: [230, 590, 10, 20] }), { front } = box(kind); go({ gas }, gas < 1 ? 30 : 14); expect(bike.at.x).toBeLessThan(230 - front + 0.06); expect(bike.at.x).toBeGreaterThan(230 - front - 0.6); expect(bike.speed).toBeLessThan(0.2); go({ gas, steer: 1 }, 3); go({ gas, steer: -1 }, 3); expect(bike.at.x).toBeLessThan(230 - front + 0.3)
      const { x } = bike.at; go({ gas: -1 }, 5); expect(bike.at.x).toBeLessThan(x - 3)
    }
  })
  for (const kind of WHEELS) test(`${kind}: no tree gets into it, whichever side meets it, also on rough ground`, async () => {
    const rough = (x: number, z: number) => 100 + Math.sin(x * 0.35) * 0.3 + Math.sin(z * 0.5) * 0.15; for (const side of [-0.7, 0, 0.5]) for (const steer of [0, 1]) {
      const tree = { x: 318, z: 600 + side, radius: 0.2 }, { bike, go, inside } = await ride(kind, rough, 300, 600, E, { tree }); let most = -1e9; go({ gas: 0.6 }, 4); go({ gas: 1, steer }, 9, () => { most = Math.max(most, inside(tree.x, tree.z)) }); expect(most).toBeLessThan(0.12)
      if (!steer) { const { x } = bike.at; go({ gas: -1 }, 4); expect(bike.at.x).toBeLessThan(x - 1.5) }
    }
  })
  test('with its side at a wall it still drives straight on and back', async () => {
    const { bike, go } = await ride('truck', flat, 300, 600, E, { house: [280, 601.3, 90, 10] }); go({ gas: 0.5, steer: 1 }, 5); expect(bike.at.x).toBeGreaterThan(304); expect(bike.at.z).toBeLessThan(600.1); const { x } = bike.at; go({ gas: -1, steer: -1 }, 6); expect(bike.at.x).toBeLessThan(x - 5)
  })
  test('when something came to where it stands, it starts beside it, and gets out also while somebody sits in it', async () => {
    const { bike, put } = await ride('car', flat, 228.5, 600, E, { house: [230, 590, 10, 20] }); expect(put).toBe(true); expect(bike.at.x).toBeLessThan(230 - box('car').front + 0.05); expect(bike.at.x).toBeGreaterThan(226)
    const r = await ride('car', flat, 300, 600, E), { R, world } = r.physics, wall = world.createCollider(R.ColliderDesc.cuboid(6, 2, 0.5).setTranslation(300, 101, 601.2).setCollisionGroups(touches(TOUCH.WALL))); r.go({ gas: -1 }, 5); expect(Math.hypot(r.bike.at.x - 300, r.bike.at.z - 600)).toBeGreaterThan(3); expect(r.bike.at.z).toBeLessThan(600); world.removeCollider(wall, false)
  })
  test('deep water and a wall of earth stop it, and it comes out again', async () => {
    for (const kind of WHEELS) {
      const pond = await ride(kind, (x, z) => 100.2 - (Math.abs(x - 270) < 30 && Math.abs(z - 600) < 40 ? 3.2 : 0), 210, 600, E, { pond: [270, 600, 31, 41] }); let deep = 0; pond.go({ gas: 1 }, 12, () => { deep = Math.max(deep, pond.bike.deep) }); expect(deep).toBeLessThan(0.7); expect(pond.bike.at.x).toBeLessThan(248); const { x } = pond.bike.at; pond.go({ gas: -1 }, 5); expect(pond.bike.at.x).toBeLessThan(x - 2)
      const wall = await ride(kind, (x) => 100 + Math.min(Math.max(x - 240, 0) * 3, 30), 215, 600, E); wall.go({ gas: 1 }, 10); expect(wall.bike.at.x).toBeLessThan(244)
    }
  })
  test('on a slope to the side it lies as the ground does, and on a hill it goes up', async () => {
    const aside = await ride('van', (_x, z) => 100 + (z - 600) * -0.15, 300, 600, E); aside.go({ gas: 0.4 }, 3); expect(aside.bike.lean).toBeCloseTo(Math.atan(0.15), 1); const up = await ride('truck', (x) => 100 + Math.max(x - 200, 0) * 0.12, 210, 600, E); up.go({ gas: 1 }, 12); expect(up.bike.speed).toBeGreaterThan(1.5); expect(up.bike.pitch).toBeCloseTo(Math.atan(0.12), 1); expect(up.bike.at.y).toBeGreaterThan(102)
  })
  test('one gets out beside the seat, and at the other side when there is a wall', async () => {
    const { physics, bike } = await ride('car', flat, 300, 600, 0, { house: [301.1, 590, 10, 20] }), s = OF.car.seat, p = outOfBox(physics, bike.at, 0, box('car'), [s[0], -s[2]]); expect(p.x).toBeLessThan(300 - box('car').wide - 0.3); expect(Math.abs(p.z - 600)).toBeLessThan(2); const open = await ride('car', flat, 300, 600, 0), o = outOfBox(open.physics, open.bike.at, 0, box('car'), [s[0], -s[2]]); expect(o.x).toBeCloseTo(300 + box('car').wide + 0.6, 2); expect(o.z).toBeCloseTo(600 + s[2], 2)
  })
})

describe('a boat', () => {
  const { draft = 0 } = feelOf('boat', OF.boat), { box: hull } = OF.boat, lake = (wide = 60, deep = 2) => ({ height: (x: number, z: number) => (Math.abs(x - 300) < wide - 2 && Math.abs(z - 600) < 58 ? 100 - deep : 100.6), pond: [300, 600, wide, 60] as [number, number, number, number] })
  test('it floats, gets fast, glides on for long, and never leaves the water', async () => {
    const { height, pond } = lake(200), { bike, go, physics, put } = await ride('boat', height, 130, 600, E, { pond }); expect(put).toBe(true); let low = 1e9, high = -1e9; go({}, 5, () => { low = Math.min(low, bike.at.y); high = Math.max(high, bike.at.y) }); expect(low).toBeGreaterThan(100 - draft - 0.06); expect(high).toBeLessThan(100 - draft + 0.06); expect(high - low).toBeGreaterThan(0.01); expect(Math.hypot(bike.at.x - 130, bike.at.z - 600)).toBeLessThan(0.01); expect(floatsAt(physics, 200, 600, draft)).toBeCloseTo(100 - draft, 5); expect(floatsAt(physics, 200, 680, draft)).toBeNull()
    go({ gas: 1 }, 12); const { speed } = bike, { x } = bike.at; expect(speed).toBeGreaterThan(feelOf('boat', OF.boat).top * 0.8); go({}, 6); expect(bike.speed).toBeGreaterThan(speed * 0.35); expect(bike.at.x - x).toBeGreaterThan(20)
  })
  test('it turns only while it moves, slowly, slides to the outside and leans into the bend', async () => {
    const { height, pond } = lake(200), { bike, go } = await ride('boat', height, 200, 600, E, { pond }); go({ steer: 1 }, 4); expect(bike.heading).toBe(E); go({ gas: 0.5 }, 5); const from = bike.heading; let lean = 0, way = { ...bike.at }, slip = 0; go({ gas: 0.5, steer: 1 }, 0.25); expect(bike.heading - from).toBeLessThan(0.05)
    go({ gas: 0.5, steer: 1 }, 5, () => { lean = Math.max(lean, bike.lean); const to = Math.atan2(bike.at.x - way.x, way.z - bike.at.z), off = bike.heading - to; slip = Math.max(slip, Math.atan2(Math.sin(off), Math.cos(off))); way = { ...bike.at } }); expect(bike.heading - from).toBeGreaterThan(0.8); expect(bike.heading - from).toBeLessThan(5); expect(lean).toBeGreaterThan(0.04); expect(lean).toBeLessThan(0.35); expect(slip).toBeGreaterThan(0.03)
  })
  test('the shore stops it softly, from every side, and it can always go back', async () => {
    const { height, pond } = lake(); for (const [heading, steer] of [[E, 0], [-E, 0], [0, 0], [E + 0.6, 0], [E, 0.5], [0.4, -1]] as const) {
      const { bike, go, physics } = await ride('boat', height, 300, 600, heading, { pond }); let hardest = 0, was = 0, least = 9; const tips = () => { const s = Math.sin(bike.heading), c = -Math.cos(bike.heading); return [hull.front * 0.9, -hull.back * 0.9, 0].map((a) => physics.water(bike.at.x + s * a, bike.at.z + c * a).deep) }
      go({ gas: 1, steer }, 25, () => { hardest = Math.max(hardest, was - bike.speed); was = bike.speed; least = Math.min(least, ...tips()) }); expect(least).toBeGreaterThan(draft + 0.1); expect(hardest).toBeLessThan(0.6); if (!steer) expect(bike.speed).toBeLessThan(0.4)
      const p = { ...bike.at }; go({ gas: -1 }, 6); expect(Math.hypot(bike.at.x - p.x, bike.at.z - p.z)).toBeGreaterThan(3); expect(Math.min(...tips())).toBeGreaterThan(draft + 0.1)
    }
  })
  test('from the land beside it, it comes to the water, and without water it does not go', async () => {
    const { height, pond } = lake(), near = await ride('boat', height, 232, 600, 0, { pond }); expect(near.put).toBe(true); expect(near.physics.water(near.bike.at.x, near.bike.at.z).deep).toBeGreaterThan(draft + 0.1); near.go({ gas: 0.5 }, 3); expect(near.bike.speed).toBeGreaterThan(1); expect((await ride('boat', height, 100, 600, 0, { pond })).put).toBe(false)
    // A puddle is not deep enough.
    const puddle = lake(60, 0.3); expect((await ride('boat', puddle.height, 300, 600, 0, { pond: puddle.pond })).put).toBe(false)
  })
  test('its floor stays over the water, also when the file says that it lies deeper', () => { const f = feelOf('boat', { ...OF.boat, floor: 0.23, draft: 0.27 }); expect(f.draft).toBeCloseTo(0.15, 5); expect(f.needs).toBeCloseTo(0.2, 5); expect(f.box!.low).toBeGreaterThan(f.draft!) })
  test('getting out: onto the land when it is near, else the water beside it', async () => {
    const { height, pond } = lake(), { bike, go, physics, land } = await ride('boat', height, 300, 600, -E, { pond }), out = ashore(physics, bike.at, bike.heading, hull); expect(out.dry).toBe(false); expect(Math.hypot(out.x - bike.at.x, out.z - bike.at.z)).toBeLessThan(3); go({ gas: 1 }, 20); const p = ashore(physics, bike.at, bike.heading, hull); expect(p.dry).toBe(true); expect(land.height(p.x, p.z)!).toBeGreaterThan(99.8); expect(Math.hypot(p.x - bike.at.x, p.z - bike.at.z)).toBeLessThan(12)
  })
})

describe('where one sits', () => {
  test('every seat of a vehicle is where its file says, with the feet on the floor', () => {
    for (const d of Object.values(OF)) {
      const seats = seatsOf(d.kind, d); expect(seats).toBe(seatsOf(d.kind, d)); expect(seats.length).toBe(d.seats.length); seats.forEach((s, i) => { expect(s.at).toEqual(d.seats[i].slice(0, 3)); expect(s.turn).toBe(d.seats[i][3]); expect(s.at[1] + s.foot[1]).toBeCloseTo(d.floor + 0.095, 5); expect(s.foot[2]).toBeLessThan(-0.15); expect(Math.abs(s.out[0])).toBeGreaterThan(d.box.wide + 0.3) })
      const f = fitOf(d.kind, d); expect(f).toBe(fitOf(d.kind, d)); expect(f.hips).toEqual(d.seat); expect(f.foot[1]).toBeCloseTo(d.floor + 0.095, 5); expect(f.foot[2]).toBeLessThan(d.seat[2]); expect(f.eyes.x).toBe(d.seat[0]); expect(f.eyes.z).toBeGreaterThan(d.helm[2] + 0.2); expect(f.eyes.y).toBeLessThan(Math.max(d.box.high, d.seat[1] + 0.66)); expect(f.eyes.y).toBeGreaterThan(d.helm[1] + 0.1)
    }
  })
  test('the old bus, the bikes and the jeep are as they were', () => {
    expect(seatsOf('bus', null)).toBe(SEATS.bus); expect(SEATS.bus).toHaveLength(7); expect(fitOf('bus', null)).toBe(FIT.bus); expect(feelOf('bus', null)).toBe(FEEL.bus); expect(feelOf('bus', null)).toMatchObject({ top: 22, circle: 9.5, box: { wide: 1.25, front: 5.02, back: 6.2 } }); expect(helmOf('bus', null)!.helm).toEqual([0.77, 1.95, -3.96, 0.5, 0.23]); expect(viewOf('bus', null)).toEqual({ times: 2.7, higher: 1.3 }); expect(viewOf('motorbike', null)).toEqual({ times: 1, higher: 0 }); expect(toneOf('bus')).toBe(0.72); expect(toneOf('bicycle')).toBe(0)
  })
  test('the camera is so far away that one sees all of a long truck', () => {
    const behind = (d: DriveLife) => 6.4 * 0.8 ** 1.4 * viewOf(d.kind, d).times - d.box.back; for (const d of Object.values(OF)) expect(behind(d)).toBeGreaterThan(d.box.high * 1.1 + 1.5); expect(viewOf('truck', { ...OF.truck, box: { wide: 1.25, front: 6, back: 7, high: 3.6 } }).times).toBeGreaterThan(viewOf('truck', OF.truck).times * 1.2); expect(viewOf('bus', BUS).times).toBeCloseTo(2.7, 0)
  })
})

describe('how it looks', () => {
  const file = () => { const o = new Group(), axle = new Object3D(), turn = new Object3D(), front = new Object3D(), helm = new Object3D(); axle.userData = { turns: 'roll', r: 0.5 }; front.userData = { turns: 'roll', r: 0.25 }; turn.userData = { turns: 'steer' }; helm.userData = { turns: 'helm' }; turn.add(front); o.add(axle, turn, helm); return { o, axle, turn, front, helm } }
  test('the wheels of its file roll by their own size, the front ones steer, and the steering wheel turns more than a handlebar', () => {
    const look = createBikeLook(new Scene(), makeLook()), car = file(); look.wear('car', car.o, OF.car); look.move(0.5, 0.2, false); expect(car.axle.rotation.x).toBeCloseTo(-1, 5); expect(car.front.rotation.x).toBeCloseTo(-2, 5); expect(car.turn.rotation.y).toBeCloseTo(-0.2, 5); expect(car.helm.rotation.y).toBeLessThan(-0.4)
    const auto = file(); look.wear('auto', auto.o, OF.auto); look.move(0.5, 0.2, false); expect(auto.helm.rotation.y).toBeCloseTo(-0.2, 5); const old = file(); look.wear('bus', old.o); look.move(1, 0.2, false); expect(old.helm.rotation.y).toBeCloseTo(-0.48, 5); look.dispose()
  })
  test('a plain one in its size stands in for a file that is not there', () => {
    for (const d of [...Object.values(OF), { ...OF.truck, box: { wide: 1.25, front: 5, back: 6, high: 3.4 }, base: 7 }, { ...OF.boat, box: { wide: 1.4, front: 4.5, back: 4.5, high: 1.8 } }]) {
      const s = bikeShapes(d.kind, d); s.body.computeBoundingBox(); const b = s.body.boundingBox!; expect(s.of).not.toBeNull(); expect(b.max.x).toBeGreaterThan(d.box.wide * 0.9); expect(b.max.x).toBeLessThan(d.box.wide + 0.2); expect(-b.min.z).toBeCloseTo(d.box.front, 0); expect(b.max.z).toBeGreaterThan(d.box.back - 0.2); expect(b.max.z).toBeLessThan(d.box.back + 0.5); expect(b.min.y).toBeGreaterThan(-0.05); if (d.kind !== 'boat') expect(b.max.y).toBeCloseTo(d.box.high, 0); for (const a of s.body.getAttribute('position').array) if (!Number.isFinite(a)) throw Error(`${d.kind}: a broken corner`); expect(s.body.index!.count / 3).toBeLessThan(40_000)
    }
    const scene = new Scene(), look = createBikeLook(scene, makeLook()); look.wear('truck', null, OF.truck); look.move(1, 0.3, false); let meshes = 0; look.group.traverse((o) => { if ((o as Mesh).isMesh) { meshes++; expect((o as Mesh).material).toBeInstanceOf(MeshStandardMaterial) } }); expect(meshes).toBe(6); look.wear('truck', null, { ...OF.truck }); const shown = look.group.children.filter((c) => c instanceof Group && c.visible && c.children.length); expect(shown).toHaveLength(1); expect(new Vector3().setFromMatrixPosition(look.group.matrixWorld).length()).toBe(0); look.dispose()
  })
  test('what it is ridden as, and from how near', () => {
    expect(rideOf('car', 'My car', OF.car)).toBe('car'); expect(rideOf('car', 'My car')).toBeNull(); expect(rideOf('other', 'Canoe', OF.boat)).toBe('boat'); expect(rideOf('bicycle', 'x', null)).toBe('bicycle'); expect(rideOf('dog', 'My bike', { is: 'animal', way: 'walks', hunts: false, pet: true, high: 0.5, long: 1, wide: 0.2, legs: 4 })).toBeNull()
    expect(farFrom('car', 2, 0, 0, 4.2, 1.8)).toBeCloseTo(1.1, 5); expect(farFrom('truck', 0, -6, 0, 8, 2.4)).toBeCloseTo(2, 5); expect(farFrom('boat', 0, 3, 90, 6, 2)).toBeCloseTo(2, 5); expect(farFrom('bus', 2, -4, 0, 11.4)).toBeCloseTo(0.75, 5); for (const k of WHEELS) expect(getOn(k)).toBeLessThan(3)
  })
})
