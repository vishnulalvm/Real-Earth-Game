// What is drawn before a house and on a bridge is solid as well: the floor of a porch, its posts and steps, railings. With a small pretend land, and with a real square of Palakkad.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vitest'
import { buildHouses, OF, THIN, WIDE } from '../src/built/houses.build'
import { onPorch, postsOf, type Porch } from '../src/built/porch'
import { buildRoads } from '../src/built/roads.build'
import { heightIn, readPack, type House, type Pack, type Road } from '../src/data/pack'
import { createRules } from '../src/person/jeep-rules'
import { createPhysics, STEP, type Physics } from '../src/person/physics'
import { buildSurface } from '../src/person/surface'
import { createWalker, type Walker } from '../src/person/walker'
import { frameAt } from '../src/world/geo'
import type { Ground, Piece } from '../src/world/parts'

const SIDE = 1200, still = { x: 0, z: 0, run: false, jump: false }
const shares = (l: number[], y?: number) => Float32Array.from(y === undefined ? l.map((v) => v / SIDE) : l.flatMap((v, i) => i % 2 ? [y, v / SIDE] : [v / SIDE]))
/** Land from a formula, with a house beside a street from west to east at z = 500. The house has its front to the north. */
function village(hill: (x: number, z: number) => number, o: { seed?: number; roads?: Road[]; floor?: number; wide?: number } = {}) {
  const { wide = 12 } = o, n = 257, heights = new Float32Array((n + 2) ** 2); for (let j = 0; j < n + 2; j++) for (let i = 0; i < n + 2; i++) heights[j * (n + 2) + i] = hill(((i - 1) / 256) * SIDE, ((j - 1) / 256) * SIDE)
  const house: House = { kind: 0, floors: 1, roof: 1, colour: 3, floor: o.floor ?? 5, height: 3.4, seed: o.seed ?? 77, rings: [shares([600, 512, 600 + wide, 512, 600 + wide, 521, 600, 521])] }, street: Road = { kind: 4, surface: 0, bridge: false, width: 5, name: '', points: shares([300, 500, 900, 500], 5) }
  const pack = { bytes: new ArrayBuffer(0), x: 23370, y: 15398, version: 1, side: SIDE, n, heights: () => heights, picture: () => null, roads: () => o.roads ?? [street], houses: () => o.roads ? [] : [house], waters: () => [], cover: () => null } as unknown as Pack
  return groundOf(pack, SIDE)
}
function groundOf(pack: Pack, side: number) {
  const piece: Piece = { tile: { x: 0, y: 0 }, version: 1, pack, x: 0, z: 0 }, houses = buildHouses(pack, side).data, roads = buildRoads(pack, side).data, surface = buildSurface(pack, side).data
  const ground: Ground = { frame: { zero: { x: 0, y: 0 }, side }, pieces: () => [piece], onPieces: () => () => {}, onShift: () => () => {}, height: (x, z) => x >= 0 && z >= 0 && x < side && z < side ? heightIn(pack.heights(), pack.n, x / side, z / side) : null, roads: () => surface, solids: () => [houses.solids, roads.solids] }
  return { ground, houses, roads }
}
/** Not every house has a porch: takes the first that has one of the wanted width. */
function withPorch(hill: (x: number, z: number) => number, wanted: (p: Porch) => boolean, floor?: number, wide?: number) { for (let seed = 1; seed < 400; seed++) { const v = village(hill, { seed, floor, wide }), p = v.houses.porches[0]; if (p && wanted(p)) return { ...v, porch: p } } throw Error('no such porch') }
/** Walks to a place, straight, for so many seconds. */
function walk(physics: Physics, w: Walker, x: number, z: number, seconds: number, each?: () => void) { for (let t = 0; t < seconds; t += STEP) { const dx = x - w.at.x, dz = z - w.at.z, l = Math.hypot(dx, dz); if (l < 0.05) break; physics.around([w.at]); physics.step(STEP, () => w.tick({ x: dx / l, z: dz / l, run: false, jump: false })); each?.() } }

test('a porch has a floor to stand on, and one gets to the door between its posts', async () => {
  for (const many of [2, 3]) {
    const { ground, porch: p } = withPorch(() => 5, (q) => postsOf(q).length === many, 5, many === 2 ? 7 : 12), physics = await createPhysics(ground), w = createWalker(ground, physics), t = many === 3 ? p.half / 2 : 0
    const [ax, az] = onPorch(p, t, p.deep + 3), [bx, bz] = onPorch(p, t, 0.1); w.stand(ax, az); expect(w.at.y).toBeLessThan(5.2)
    const [mx, mz] = onPorch(p, t, p.deep / 2), under = physics.under(mx, p.foot + 0.6, mz)!; expect(under.y).toBeCloseTo(p.foot, 3); expect(under.on).toBe('hard'); expect(physics.under(mx, 5.45, mz)!.y).toBeCloseTo(p.foot, 3)
    let high = 0; walk(physics, w, bx, bz, 8, () => { high = Math.max(high, w.at.y) }); const far = (w.at.x - p.x) * p.ez - (w.at.z - p.z) * p.ex
    console.log(`${many} posts: porch ${(p.half * 2).toFixed(1)} x ${p.deep.toFixed(1)} m, floor ${(p.foot - 5).toFixed(2)} m over the ground, came to ${far.toFixed(2)} m before the door, feet at ${(w.at.y - 5).toFixed(2)}`)
    expect(far).toBeLessThan(0.5); expect(far).toBeGreaterThan(0.2); expect(w.at.y).toBeCloseTo(p.foot, 2); expect(high).toBeLessThan(p.foot + 0.01); expect(w.grounded).toBe(true)
    // The roof is low, but nobody bumps their head: a jump is as high as elsewhere.
    let up = 0; for (let i = 0; i < 40; i++) physics.step(STEP, () => { w.tick({ ...still, jump: i < 2 }); up = Math.max(up, w.at.y - p.foot) }); expect(up).toBeGreaterThan(0.4)
    // And the camera is not pushed: from the head outwards nothing is in its way, not even a post.
    for (const [x, z] of postsOf(p)) { const [hx, hz] = onPorch(p, t, p.deep / 2), d = Math.hypot(x - hx, z - hz); expect(physics.free({ x: hx, y: p.foot + 1.6, z: hz }, { x: (x - hx) / d, y: 0, z: (z - hz) / d }, 4)).toBe(4) }
    physics.dispose()
  }
})
test('a post stops who walks into it', async () => {
  const { ground, porch: p } = withPorch(() => 5, (q) => q.half > 1.5), physics = await createPhysics(ground), w = createWalker(ground, physics)
  for (const [x, z] of postsOf(p)) {
    const a: [number, number] = [x + p.ez * 2, z - p.ex * 2]; w.stand(...a); let near = 9; for (let i = 0; i < 120; i++) physics.step(STEP, () => { w.tick({ x: -p.ez, z: p.ex, run: true, jump: false }); near = Math.min(near, Math.hypot(w.at.x - x, w.at.z - z)) })
    expect(near).toBeGreaterThan(0.36); expect(near).toBeLessThan(0.6)
  }
  // Nobody is put into one either.
  const [x, z] = postsOf(p)[0]; w.stand(x, z); expect(Math.hypot(w.at.x - x, w.at.z - z)).toBeGreaterThan(0.3); physics.dispose()
})
test('the jeep does not drive into a porch, and is not put there', async () => {
  const { ground, porch: p } = withPorch(() => 5, (q) => q.half > 2.5 && q.deep > 1.5), physics = await createPhysics(ground), jeep = createRules(ground, physics), to = Math.atan2(-p.ez, -p.ex)
  for (const t of [0, p.half / 2]) {
    const [x, z] = onPorch(p, t, 8); expect(jeep.put(x, z, to)).toBe(true); let near = 99; for (let i = 0; i < 300; i++) { physics.around([jeep.at]); physics.step(STEP, () => jeep.tick({ gas: 0.5, steer: 0, brake: false }, 0)); near = Math.min(near, (jeep.at.x - p.x) * p.ez - (jeep.at.z - p.z) * p.ex) }
    console.log('jeep: its middle came to', near.toFixed(2), 'm before the wall, the porch is', p.deep.toFixed(2), 'm deep'); expect(near).toBeGreaterThan(p.deep + 1.2); expect(near).toBeLessThan(p.deep + 3)
  }
  const [x, z] = onPorch(p, 0, 1); jeep.put(x, z, to); expect(Math.hypot(jeep.at.x - x, jeep.at.z - z)).toBeGreaterThan(1.5); physics.dispose()
})
test('where the ground is low before it there are steps, drawn and solid, and one walks up', async () => {
  // Down to the street, 1.2 m on 6 m.
  const { ground, houses, porch: p } = withPorch((_, z) => 5 + Math.max(0, Math.min(6, z - 505)) * 0.25, (q) => q.steps > 1, 6.4), physics = await createPhysics(ground), w = createWalker(ground, physics)
  const [ax, az] = onPorch(p, p.at, p.deep + 3.5), [bx, bz] = onPorch(p, p.at, 0.1); w.stand(ax, az); const from = w.at.y; let most = 0, y = from; walk(physics, w, bx, bz, 12, () => { most = Math.max(most, w.at.y - y); y = w.at.y })
  console.log(`${p.steps} steps of ${p.rise.toFixed(2)} m, from ${from.toFixed(2)} up to ${w.at.y.toFixed(2)}, never more than ${most.toFixed(2)} m at once`); expect(w.at.y).toBeCloseTo(p.foot, 2); expect(most).toBeLessThan(0.3)
  // Each level face of the picture, looked at near its four corners, has the same height for the feet.
  // The fine parts of a house have corners of their own, and the steps are fine: so both meshes are looked at.
  let floors = 0; for (const part of houses.parts) if (part) for (const q of [part, ...(part.fine ? [{ ...part, ...part.fine }] : [])]) {
    const tops: number[][] = []; for (let i = 0; i < q.bytes.length / THIN; i++) if (q.bytes[i * THIN + 3] === OF.floor && q.bytes[i * THIN + 1] > 100) tops.push([0, 1, 2].map((c) => q.at[c] + q.shorts[i * WIDE + c] * q.scale))
    for (let i = 0; i < tops.length; i += 4) for (let k = 0; k < 4; k++) { const mid = (c: number) => (tops[i][c] + tops[i + 2][c]) / 2, at = (c: number) => tops[i + k][c] + (mid(c) - tops[i + k][c]) * 0.1; floors++; expect(Math.abs(physics.under(at(0), tops[i][1] + 0.3, at(2))!.y - tops[i][1])).toBeLessThan(0.02) }
  }
  expect(floors).toBe(4 * (p.steps + 1)); physics.dispose()
})
test('nobody walks off a bridge through its railing', async () => {
  const { ground } = village(() => 5, { roads: [{ kind: 4, surface: 0, bridge: true, width: 5, name: '', points: shares([500, 500, 560, 500], 9) }] }), physics = await createPhysics(ground), w = createWalker(ground, physics), jeep = createRules(ground, physics)
  for (const way of [1, -1]) { w.stand(530, 500); expect(w.at.y).toBeGreaterThan(9); for (let i = 0; i < 180; i++) physics.step(STEP, () => w.tick({ x: 0.3, z: way, run: true, jump: i === 60 })); expect(w.at.y).toBeGreaterThan(9); expect(Math.abs(w.at.z - 500)).toBeLessThan(2.4) }
  jeep.put(515, 500, 1.2); for (let i = 0; i < 240; i++) { physics.around([jeep.at]); physics.step(STEP, () => jeep.tick({ gas: 0.4, steer: 0, brake: false }, 0)) } expect(jeep.at.y).toBeGreaterThan(8.8); physics.dispose()
})

const store = fileURLToPath(new URL('../store/squares/15/', import.meta.url)), server = process.env.EARTH ?? 'http://localhost:8787'
test('in Palakkad one comes to the door of nearly every house with a porch', async () => {
  const frame = frameAt({ lat: 10.775, lon: 76.655 }), { x, y } = frame.zero, dir = `${store}${x}/`, file = existsSync(dir) ? readdirSync(dir).filter((f) => f.startsWith(`${y}.`) && f.endsWith('.rew')).sort((a, b) => Number(b.split('.')[1]) - Number(a.split('.')[1]))[0] : undefined
  const pack = readPack(file ? new Uint8Array(readFileSync(dir + file)).buffer : await (await fetch(`${server}/api/square/15/${x}/${y}`)).arrayBuffer()), { ground, houses } = groundOf(pack, frame.side), physics = await createPhysics(ground), w = createWalker(ground, physics); let tried = 0, came = 0, slow = 0
  for (let i = 0; i < houses.porches.length; i += 8) {
    const p = houses.porches[i], t = p.half > 2.3 ? p.half / 2 : 0, [ax, az] = onPorch(p, t, p.deep + 1.4), [bx, bz] = onPorch(p, t, 0.1); w.stand(ax, az); if (Math.hypot(w.at.x - ax, w.at.z - az) > 0.8) continue
    tried++; walk(physics, w, bx, bz, 7, () => { const a = performance.now(); physics.around([w.at]); slow = Math.max(slow, performance.now() - a) }); const far = (w.at.x - p.x) * p.ez - (w.at.z - p.z) * p.ex; if (far < 0.6 && w.at.y > p.foot - 0.05) came++
  }
  console.log(`Palakkad: ${houses.porches.length} porches, tried ${tried}, came to the door ${came}, solids ${houses.solids.length / 9}, longest look around ${slow.toFixed(1)} ms`); expect(tried).toBeGreaterThan(40); expect(came / tried).toBeGreaterThan(0.93); physics.dispose()
}, 60_000)
