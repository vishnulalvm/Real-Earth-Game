/** The visitor's bike on pretend land: how it drives, what stops it, what colour it gets, and where one sits on a 3D file. */
import { BoxGeometry, Group, Mesh } from 'three'
import { describe, expect, test } from 'vitest'
import { farFrom, mainColour, rideOf, seatOf } from '../src/assets/ride'
import type { Pack, Road } from '../src/data/pack'
import { FEEL, type BikeKind } from '../src/person/bike-feel'
import { createBikeRules } from '../src/person/bike-rules'
import type { Drive } from '../src/person/jeep-rules'
import { createPhysics, STEP } from '../src/person/physics'
import { buildSurface } from '../src/person/surface'
import { cornerOf, frameAt } from '../src/world/geo'
import { landOf } from './jeep.help'

interface More { house?: [number, number, number, number]; pond?: [number, number, number]; /** A bridge 6 m wide from the first point to the second: x, y, z. */ bridge?: [number, number, number][]; /** Its finished surface is not there yet. */ late?: boolean; tree?: { x: number; z: number; radius: number } }
async function ride(kind: BikeKind, height: (x: number, z: number) => number, x: number, z: number, heading: number, { house, pond, bridge, late, tree }: More = {}) {
  const frame = frameAt({ lat: 10.77, lon: 76.74 }), side = frame.side, n = 257, cell = side / (n - 1), at = cornerOf(frame, frame.zero), h = new Float32Array((n + 2) ** 2)
  for (let j = 0; j < n + 2; j++) for (let i = 0; i < n + 2; i++) h[j * (n + 2) + i] = height(at.x + (i - 1) * cell, at.z + (j - 1) * cell)
  const u = (v: number, o: number) => (v - o) / side, houses = house ? [{ kind: 0, floors: 1, roof: 0, colour: 0, floor: height(house[0], house[1]), height: 4, seed: 1, name: '', rings: [Float32Array.from([[0, 0], [1, 0], [1, 1], [0, 1]].flatMap(([a, b]) => [u(house[0] + a * house[2], at.x), u(house[1] + b * house[3], at.z)]))] }] : []
  const waters = pond ? [{ kind: 0, line: false, width: 0, name: '', rings: [Float32Array.from([[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([a, b]) => [u(pond[0] + a * pond[2], at.x), height(pond[0] - pond[2], pond[1]), u(pond[1] + b * pond[2], at.z)]))] }] : []
  const road = { kind: 3, surface: 0, bridge: true, width: 6, name: '', points: Float32Array.from((bridge ?? []).flatMap(([a, b, c]) => [u(a, at.x), b, u(c, at.z)])) } as Road, state = { ready: !late }
  const pack = { side, n, heights: () => h, roads: () => (bridge ? [road] : []), houses: () => houses, waters: () => waters, cover: () => null } as unknown as Pack, land = landOf([{ tile: { ...frame.zero }, version: 1, ...at, pack } as never], frame); if (bridge) land.roads = () => (state.ready ? buildSurface(pack, side).data : null); if (tree) land.trunks = (x, z, r) => (Math.hypot(tree.x - x, tree.z - z) < r ? [tree] : [])
  const physics = await createPhysics(land), bike = createBikeRules(land, physics); land.onShift((a, b) => bike.shift(a, b)); expect(bike.put(kind, x, z, heading)).toBe(true)
  const go = (want: Partial<Drive>, seconds: number, each?: () => void) => { for (let t = 0; t < seconds - 1e-9; t += STEP) { physics.around([bike.at]); physics.step(STEP, () => bike.tick({ gas: 0, steer: 0, brake: false, ...want }, 0)); each?.() } }
  return { land, physics, bike, go, road, state }
}
const flat = () => 100, E = Math.PI / 2

describe('riding', () => {
  for (const kind of ['motorbike', 'bicycle'] as const) test(`${kind}: gets fast, stops, and stays where it stands`, async () => {
    const { bike, go } = await ride(kind, flat, 100, 600, E); const top = FEEL[kind].top * FEEL[kind].rough
    go({ gas: 1 }, 14); expect(bike.speed).toBeGreaterThan(top * 0.75); expect(bike.speed).toBeLessThan(top * 1.02); expect(bike.at.x).toBeGreaterThan(130); expect(Math.abs(bike.at.z - 600)).toBeLessThan(0.1); expect(Math.abs(bike.at.y - 100)).toBeLessThan(0.02)
    const from = bike.at.x; go({ brake: true }, 5); expect(bike.speed).toBe(0); expect(bike.at.x - from).toBeLessThan(25); const { x, z } = bike.at; go({}, 5); expect(bike.at).toMatchObject({ x, z }); go({ gas: -1 }, 3); expect(bike.speed).toBeLessThan(0); expect(bike.speed).toBeGreaterThan(-1.5); expect(bike.at.x).toBeLessThan(x)
  })
  test('on a bridge, under it, over its whole length, and lifted when the finished road lies higher', async () => {
    const { bike, go } = await ride('motorbike', flat, 330, 600, E, { bridge: [[300, 100.8, 600], [420, 107, 600]] }), on = (x: number) => 100.8 + ((x - 300) / 120) * 6.2; let off = 0
    expect(bike.at.y).toBeCloseTo(on(330) + 0.06, 1); go({ gas: 1 }, 5, () => { if (bike.at.x < 412) off = Math.max(off, Math.abs(bike.at.y - on(bike.at.x) - 0.06)) }); expect(bike.at.x).toBeGreaterThan(360); expect(off).toBeLessThan(0.25)
    bike.put('motorbike', 412, 600, 0, 100); expect(bike.at.y).toBeCloseTo(100, 1); bike.put('motorbike', 412, 600, 0, 106); expect(bike.at.y).toBeGreaterThan(106)
    const r = await ride('motorbike', flat, 330, 600, E, { bridge: [[300, 100.8, 600], [420, 107, 600]], late: true }), y = r.bike.at.y; r.road.points[1] += 0.9; r.road.points[4] += 0.9; r.state.ready = true; r.physics.around([r.bike.at], true); r.go({ brake: true }, 1); expect(r.bike.at.y - y).toBeCloseTo(0.9, 1)
  })
  test('it leans into a bend, more when it is fast, and never too far', async () => {
    const { bike, go } = await ride('motorbike', flat, 300, 600, E); let most = 0; go({ gas: 1 }, 1); const slow = Math.abs(bike.lean); go({ gas: 1, steer: 1 }, 6, () => { most = Math.max(most, bike.lean) })
    expect(slow).toBeLessThan(0.01); expect(most).toBeGreaterThan(0.2); expect(most).toBeLessThan(0.7); expect(bike.heading).toBeGreaterThan(E + 1); go({ gas: 0.3, steer: -1 }, 3); expect(bike.lean).toBeLessThan(-0.1); go({ gas: 0.3 }, 3); expect(Math.abs(bike.lean)).toBeLessThan(0.03)
  })
  test('hills: the wheels stay on the ground, it is slower uphill, and a wall of earth stops it', async () => {
    const hill = (x: number, z: number) => 100 + 8 * Math.sin(x / 40) + 3 * Math.cos(z / 25), { bike, go, land } = await ride('motorbike', hill, 200, 600, E); let off = 0
    go({ gas: 1 }, 20, () => { off = Math.max(off, Math.abs(bike.at.y - land.height(bike.at.x, bike.at.z)!)) }); expect(off).toBeLessThan(0.25)
    const up = await ride('bicycle', (x) => 100 + Math.max(x - 200, 0) * 0.12, 210, 600, E), even = await ride('bicycle', flat, 210, 600, E); up.go({ gas: 1 }, 8); even.go({ gas: 1 }, 8); expect(up.bike.speed).toBeLessThan(even.bike.speed * 0.95); expect(up.bike.speed).toBeGreaterThan(0.5); expect(up.bike.pitch).toBeCloseTo(Math.atan(0.12), 1)
    const wall = await ride('motorbike', (x) => 100 + Math.min(Math.max(x - 240, 0) * 3, 30), 220, 600, E); wall.go({ gas: 1 }, 8); expect(wall.bike.at.x).toBeLessThan(243)
  })
  test('a house, a tree and deep water stop it, and it comes away again', async () => {
    const house = await ride('motorbike', flat, 200, 600, E, { house: [230, 590, 10, 20] }); house.go({ gas: 1 }, 6); expect(house.bike.at.x).toBeLessThan(230 - FEEL.motorbike.half + 0.1); expect(house.bike.at.x).toBeGreaterThan(226); expect(house.bike.speed).toBeLessThan(0.2); const { x } = house.bike.at; house.go({ gas: -1 }, 3); expect(house.bike.at.x).toBeLessThan(x - 0.8)
    const tree = await ride('motorbike', flat, 200, 600, E, { tree: { x: 220, z: 600, radius: 0.25 } }); tree.go({ gas: 1 }, 5); expect(tree.bike.at.x).toBeLessThan(219)
    const pond = await ride('motorbike', (x, z) => 100 - (Math.hypot(x - 260, z - 600) < 22 ? 3 : 0), 200, 600, E, { pond: [260, 600, 24] }); pond.go({ gas: 1 }, 8); expect(pond.bike.deep).toBeLessThan(0.6); expect(pond.bike.at.x).toBeLessThan(242)
  })
  test('in front of a wall it starts to the free side, and the zero point can move', async () => {
    const { bike, land, go } = await ride('motorbike', flat, 228.6, 600, E, { house: [230, 590, 10, 20] }); expect(Math.sin(bike.heading)).toBeLessThan(0.6); const { x } = bike.at, side = land.frame.side; go({ gas: 1 }, 1); const before = bike.at.x; land.move(side, 0); expect(bike.at.x).toBeCloseTo(before + side, 3); expect(x).toBeLessThan(229)
  })
})
describe('what the visitor gave', () => {
  test('bikes can be ridden, dogs cannot', () => {
    expect(rideOf('motorbike', 'x')).toBe('motorbike'); expect(rideOf('bicycle', 'x')).toBe('bicycle'); expect(rideOf('dog', 'My bike')).toBeNull(); expect(rideOf(undefined, 'My motorbike')).toBe('motorbike'); expect(rideOf(undefined, 'My bicycle')).toBe('bicycle'); expect(rideOf(undefined, 'My red cow')).toBeNull()
  })
  test('the colour of the tank wins over the wall behind it, and a black bike is black', () => {
    const w = 60, h = 40, make = (wall: number[], tank: number[] | null) => { const p = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, inside = Math.hypot((x - 30) / 26, (y - 20) / 18) < 1, c = tank && x > 24 && x < 38 && y > 12 && y < 19 ? tank : (x + y) % 2 ? wall : [30, 30, 32]; p.set(c, i); p[i + 3] = inside ? 255 : 0 } return p }, rgb = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16))
    const red = rgb(mainColour(make([200, 185, 155], [180, 20, 28]), w, h)); expect(red[0]).toBeGreaterThan(150); expect(red[1]).toBeLessThan(60); const blue = rgb(mainColour(make([200, 185, 155], [30, 70, 170]), w, h)); expect(blue[2]).toBeGreaterThan(blue[0] + 80); expect(Math.max(...rgb(mainColour(make([120, 120, 120], null), w, h)))).toBeLessThan(140); expect(mainColour(new Uint8ClampedArray(16), 2, 2)).toMatch(/^#[\da-f]{6}$/)
  })
  test('on a 3D file the handlebar is in front, whichever way it was made', () => {
    for (const [x, z, front] of [[0, -1, 0], [0, 1, Math.PI], [1, 0, E], [-1, 0, -E]] as const) {
      const g = new Group(), box = (w: number, h: number, d: number, px: number, py: number, pz: number) => { const m = new Mesh(new BoxGeometry(x ? d : w, h, x ? w : d)); m.position.set(px, py, pz); g.add(m) }; box(0.3, 0.8, 2, 0, 0.4, 0); box(0.7, 0.3, 0.1, x * 0.6, 0.95, z * 0.6); const s = seatOf(g); expect(Math.cos(s.front - front)).toBeCloseTo(1, 5); expect(s.seat).toBeCloseTo(0.8, 5)
    }
  })
})

describe('driving a bus', () => {
  const size = FEEL.bus.box!
  test('it gets fast, stops, goes backwards, and never leans into a bend', async () => {
    const { bike, go } = await ride('bus', flat, 100, 600, E); expect(Math.sin(bike.heading)).toBeCloseTo(1, 3); go({ gas: 1 }, 14); expect(bike.speed).toBeGreaterThan(8); expect(bike.speed).toBeLessThan(FEEL.bus.top + 0.1)
    let most = 0; go({ gas: 0.3, steer: 1 }, 3, () => { most = Math.max(most, Math.abs(bike.lean)); if (Math.abs(bike.lean) > 0.005) expect(bike.lean).toBeLessThan(0) }); expect(most).toBeGreaterThan(0.01); expect(most).toBeLessThan(0.06)
    go({ brake: true }, 6); expect(bike.speed).toBe(0); const { x, z } = bike.at; go({}, 2); expect(Math.hypot(bike.at.x - x, bike.at.z - z)).toBeLessThan(0.001); go({ gas: -1 }, 3); expect(bike.speed).toBeLessThan(-1)
  })
  test('the bend is as wide as that of a real one, and the back wheels do not slide to the side', async () => {
    const { bike, go } = await ride('bus', flat, 300, 600, E); let west = 1e9, east = -1e9, slid = 0; const back = () => ({ x: bike.at.x - Math.sin(bike.heading) * 2.82, z: bike.at.z + Math.cos(bike.heading) * 2.82 }); go({ gas: 0.25, steer: 1 }, 6); let was = back()
    go({ gas: 0.25, steer: 1 }, 30, () => { const b = back(), dx = b.x - was.x, dz = b.z - was.z; slid = Math.max(slid, Math.abs(dx * Math.cos(bike.heading) + dz * Math.sin(bike.heading))); was = b; west = Math.min(west, bike.at.x); east = Math.max(east, bike.at.x) })
    expect(east - west).toBeGreaterThan(17); expect(east - west).toBeLessThan(30); expect(slid).toBeLessThan(0.004)
  })
  test('a house stops it at its bumper, and then it can go back', async () => {
    const { bike, go } = await ride('bus', flat, 200, 600, E, { house: [230, 590, 10, 20] }); go({ gas: 1 }, 10); expect(bike.at.x).toBeLessThan(230 - size.front + 0.1); expect(bike.at.x).toBeGreaterThan(230 - size.front - 1); expect(bike.speed).toBeLessThan(0.3); const { x } = bike.at; go({ gas: -1 }, 4); expect(bike.at.x).toBeLessThan(x - 3)
  })
  test('its long side does not go through a tree when it turns', async () => {
    const tree = { x: 306, z: 604.2, radius: 0.25 }, { bike, go } = await ride('bus', flat, 300, 600, E, { tree }); let near = 1e9
    go({ gas: 0.5, steer: 1 }, 8, () => { const dx = tree.x - bike.at.x, dz = tree.z - bike.at.z, s = Math.sin(bike.heading), c = Math.cos(bike.heading), along = dx * s - dz * c, side = Math.abs(dx * c + dz * s); near = Math.min(near, Math.hypot(Math.max(side - size.wide, 0), Math.max(along - size.front, -along - size.back, 0))) }); expect(near).toBeGreaterThan(0.1)
  })
  test('on rough ground too it does not creep through the tree at its bumper, and it can go back', async () => {
    for (const side of [-0.9, -0.6, 0, 0.8]) for (const steer of [0, 1]) {
      const tree = { x: 325, z: 600 + side, radius: 0.23 }, { bike, go } = await ride('bus', (x, z) => Math.sin(x * 0.35) * 0.35 + Math.sin(z * 0.5) * 0.15, 300, 600, E, { tree }), ahead = () => (tree.x - bike.at.x) * Math.sin(bike.heading) - (tree.z - bike.at.z) * Math.cos(bike.heading), beside = () => Math.abs((tree.x - bike.at.x) * Math.cos(bike.heading) + (tree.z - bike.at.z) * Math.sin(bike.heading))
      let most = 0; go({ gas: 0.6 }, 4); go({ gas: 1, steer }, 12, () => { if (beside() < size.wide && ahead() < size.front && ahead() > -size.back) most = Math.max(most, size.front - ahead()) }); expect(most).toBeLessThan(0.3)
      const { x } = bike.at; if (!steer) { go({ gas: -1 }, 4); expect(bike.at.x).toBeLessThan(x - 2) }
    }
  })
  test('one gets on from its side, and a bike only from near its middle', () => {
    expect(rideOf('bus', 'x')).toBe('bus'); expect(farFrom('bus', 2, -4, 0, 11.4)).toBeCloseTo(0.75, 5); expect(farFrom('bus', 4, 2, 90, 11.4)).toBeCloseTo(0.75, 5); expect(farFrom('bus', 0, -9, 0, 11.4)).toBeCloseTo(3.3, 5); expect(farFrom('motorbike', 3, 4, 20, 2)).toBe(5)
  })
})
