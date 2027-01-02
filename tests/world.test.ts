/** Things that stand in the world for everybody: which are drawn, what they stand on, and that one can walk into a shop. With a pretend land, real physics, and the 3D file that the server makes. */
import { Scene } from 'three'
import { beforeAll, describe, expect, test } from 'vitest'
import { baseFor, footOf, inwards, outside, topAt, type Foot } from '../src/assets/base'
import type { Near, NearSpot, NearThing } from '../src/assets/mine'
import { BUDGET, before, choose, createShared, reachOf, type Wish } from '../src/assets/world'
import { createPhysics, STEP } from '../src/person/physics'
import { buildSurface } from '../src/person/surface'
import { createWalker } from '../src/person/walker'
import type { Pack } from '../src/data/pack'
import { heightIn } from '../src/data/pack'
import { BARE, inBare, moveBare, noBare, setBare } from '../src/world/bare'
import { toPlace } from '../src/world/geo'
import type { Ground, Piece } from '../src/world/parts'

describe('what is drawn', () => {
  const wish = (id: string, far: number, over: Partial<Wish> = {}): Wish => ({ id, thing: id, far, reach: 100, triangles: 1000, calls: 2, ...over })
  test('what fills most of the picture, and nothing out of sight', () => { expect([...choose([wish('b', 50), wish('a', 10), wish('c', 101)], BUDGET[2])]).toEqual(['a', 'b']); expect(reachOf({ wide: 10, high: 5 }, 2)).toBeGreaterThan(reachOf({ wide: 1, high: 1 }, 2)); expect(reachOf({ wide: 10, high: 5 }, 0)).toBeLessThan(reachOf({ wide: 10, high: 5 }, 2)) })
  test('never more than the picture can bear', () => {
    for (const b of BUDGET) { const list = Array.from({ length: 400 }, (_, i) => wish(`s${i}`, 1 + (i * 37) % 99, { thing: `t${i % 90}`, triangles: 500 + ((i % 90) * 311) % 9000, calls: 1 + (i % 90) % 7 })), got = choose(list, b), l = list.filter((w) => got.has(w.id)), models = new Map(l.map((w) => [w.thing, w.calls])); expect(got.size).toBeGreaterThan(10); expect(l.reduce((n, w) => n + w.triangles, 0)).toBeLessThanOrEqual(b.triangles); expect(models.size).toBeLessThanOrEqual(b.models); expect([...models.values()].reduce((n, c) => n + c, 0)).toBeLessThanOrEqual(b.calls) }
  })
  test('one that is heavier than all of it is seen alone, and many copies cost one model', () => { expect([...choose([wish('palace', 5, { triangles: 9e6, calls: 999 }), wish('b', 20)], BUDGET[0])]).toEqual(['palace']); expect(choose(Array.from({ length: 100 }, (_, i) => wish(`t${i}`, i * 0.5, { thing: 'tree', triangles: 800 })), BUDGET[0]).size).toBe(100) })
})
describe('standing before something', () => {
  test('is measured from its walls, and by where one looks', () => {
    // 10 m wide, 4 m deep, its front to the south. One stands 7 m south of its middle.
    expect(before([10, 3, 4], 180, 0, 7, 0)).toMatchObject({ far: 5 }); expect(before([10, 3, 4], 180, 0, 7, 0).past).toBeCloseTo(0, 6); expect(before([10, 3, 4], 180, 0, 7, Math.PI).past).toBeCloseTo(Math.PI, 6); expect(before([10, 3, 4], 90, 7, 0, -Math.PI / 2)).toMatchObject({ far: 5 }); expect(before([10, 3, 4], 90, 7, 0, -Math.PI / 2).past).toBeCloseTo(0, 6); expect(before([10, 3, 4], 0, 1, 1, 2)).toEqual({ far: 0, past: 0 })
  })
  test('there and back is the same point', () => { for (const turn of [0, 33, 90, 200, 359]) { const o = outside(3, -5, turn), p = inwards(o.x, o.z, turn); expect(p.x).toBeCloseTo(3, 9); expect(p.z).toBeCloseTo(-5, 9) } const f = outside(0, -1, 90); expect(f.x).toBeCloseTo(1, 9); expect(f.z).toBeCloseTo(0, 9) })
})
describe('the ground of a building', () => {
  const foot: Foot = { x0: -2, x1: 2, z0: -1.5, z1: 1.5 }
  test('a roof that reaches out does not stand on it', () => { expect(footOf([-2, 0, -1.5, 2, 0, 1.5, -4, 3, -4, 4, 3, 4])).toEqual(foot) })
  test('on level land there is none, and where no land is there is no building', () => { expect(baseFor(foot, 0, () => 5)).toMatchObject({ y: 5, points: null, ramp: 0 }); expect(baseFor(foot, 1, () => 5)!.y).toBe(6); expect(baseFor(foot, 0, () => null)).toBeNull() })
  test('on a slope the floor lies on the highest point, and the foundation reaches under the lowest', () => {
    for (const [sx, sz] of [[0.2, 0], [0, 0.2], [0, -0.2], [-0.3, 0.3]]) { const high = (x: number, z: number) => 50 + x * sx + z * sz, b = baseFor(foot, 0, high)!; let low = Infinity; for (let i = 1; i < b.points!.length; i += 3) low = Math.min(low, b.points![i]); for (const x of [-2, 0, 2]) for (const z of [-1.5, 0, 1.5]) { expect(high(x, z)).toBeLessThanOrEqual(b.y + 1e-9); expect(high(x, z)).toBeGreaterThan(b.y + low) } expect(b.points!.length % 9).toBe(0); expect(b.points!.every(Number.isFinite)).toBe(true) }
  })
  test('a ramp goes down to the ground before the front, and is not steep', () => {
    for (const fall of [0.1, 0.2, 0.3, 0.45]) { const high = (_: number, z: number) => 50 + z * fall, b = baseFor(foot, 0.4, high)!; expect(b.ramp).toBeGreaterThan(0); expect(b.y + b.end).toBeLessThanOrEqual(high(0, foot.z0 - b.ramp)); expect(b.y + b.end).toBeGreaterThan(high(0, foot.z0 - b.ramp) - 0.1); expect(-b.end / b.ramp).toBeLessThan(0.65); expect(topAt(foot, b, 0, 0)).toBe(b.y); expect(topAt(foot, b, 0, foot.z0 - b.ramp / 2)).toBeCloseTo(b.y + b.end / 2, 6); expect(topAt(foot, b, 9, 0)).toBeNull(); expect(topAt(foot, b, 0, foot.z0 - b.ramp - 1)).toBeNull() }
    expect(baseFor(foot, 0, (_, z) => 50 - z * 0.3)!.ramp).toBe(0)
  })
})
describe('where nothing grows', () => {
  test('is a list of rectangles that goes with the land', () => {
    const v = noBare(), a = (30 * Math.PI) / 180; expect(inBare(v, 0, 0, 5)).toBe(false); setBare(v, [{ x: 10, z: 20, c: Math.cos(a), s: Math.sin(a), a: 4, b: 1 }, { x: -50, z: 0, c: 1, s: 0, a: 2, b: 2 }]); expect(v).toHaveLength(BARE * 8)
    const at = (u: number, w: number) => [10 + Math.cos(a) * u - Math.sin(a) * w, 20 + Math.sin(a) * u + Math.cos(a) * w] as const; expect(inBare(v, ...at(3.9, 0.9), 0)).toBe(true); expect(inBare(v, ...at(4.1, 0), 0)).toBe(false); expect(inBare(v, ...at(0, 1.1), 0)).toBe(false); expect(inBare(v, ...at(0, 1.1), 0.5)).toBe(true); expect(inBare(v, -49, 1, 0)).toBe(true)
    moveBare(v, 100, -100); expect(inBare(v, 110, -80, 0)).toBe(true); expect(inBare(v, 10, 20, 0)).toBe(false); setBare(v, Array.from({ length: 30 }, (_, i) => ({ x: i * 10, z: 0, c: 1, s: 0, a: 1, b: 1 }))); expect(v).toHaveLength(BARE * 8); expect(inBare(v, (BARE - 1) * 10, 0, 0)).toBe(true); expect(inBare(v, BARE * 10, 0, 0)).toBe(false); setBare(v, []); expect(inBare(v, 0, 0, 0)).toBe(false)
  })
})

const SIDE = 1200
/** Land from a formula, without roads and houses. */
function land(hill: (x: number, z: number) => number): Ground {
  const n = 257, heights = new Float32Array((n + 2) ** 2); for (let j = 0; j < n + 2; j++) for (let i = 0; i < n + 2; i++) heights[j * (n + 2) + i] = hill(((i - 1) / 256) * SIDE, ((j - 1) / 256) * SIDE)
  const pack = { bytes: new ArrayBuffer(0), x: 23370, y: 15398, version: 1, side: SIDE, n, heights: () => heights, picture: () => null, roads: () => [], houses: () => [], waters: () => [], cover: () => null } as unknown as Pack, piece: Piece = { tile: { x: 0, y: 0 }, version: 1, pack, x: 0, z: 0 }, surface = buildSurface(pack, SIDE).data
  return { frame: { zero: { x: 23370, y: 15398 }, side: SIDE }, pieces: () => [piece], onPieces: () => () => {}, onShift: () => () => {}, height: (x, z) => (x >= 0 && z >= 0 && x < SIDE && z < SIDE ? heightIn(pack.heights(), n, x / SIDE, z / SIDE) : null), roads: () => surface, solids: () => [] }
}
/** 5 m wide, 4 m deep: a front that is open 1.1 m wide, and a back door. */
const SHOP = { name: 'Shop', what: 'shop', parts: [{ name: 'room', shape: 'room', size: [5, 3, 4], color: '#d8c27a', openings: [{ side: 'front', at: 0, width: 1.1, height: 2.2, fill: 'open' }] }] }, AT = { x: 600, z: 600 }, ID = 'AAAAAAAAAAAAAAAA', SPOT = 'BBBBBBBBBBBBBBBB'
let file: ArrayBuffer, facts: { size: [number, number, number]; triangles: number }
beforeAll(async () => {
  const from = (p: string) => import(/* @vite-ignore */ new URL(`../server/mcp/${p}`, import.meta.url).href) as Promise<Record<string, (...a: unknown[]) => unknown>>, { build } = await from('build.mjs'), { readRecipe } = await from('recipe.mjs'), made = build(readRecipe(SHOP)) as { glb: Uint8Array; facts: typeof facts }; file = Uint8Array.from(made.glb).buffer; facts = made.facts
})
async function standing(hill: (x: number, z: number) => number, turn: number, over: { thing?: Partial<NearThing>; spot?: Partial<NearSpot> } = {}) {
  const ground = land(hill), physics = await createPhysics(ground), bare = { value: noBare() }, moved: string[] = []; let asked = 0
  const shared = createShared({ scene: new Scene(), ground, bare, physics: () => physics, calm: true, level: (x, z) => ground.height(x, z), file: () => { asked++; return Promise.resolve(file.slice(0)) }, prepare: () => Promise.resolve(), moved: (id) => moved.push(id) })
  const thing: NearThing = { rev: 1, name: 'Shop', what: 'shop', wide: 5, high: 3, size: facts.size, triangles: facts.triangles, bytes: 9, rider: null, inside: true, life: null, card: { title: 'Shop', about: '', offer: '', hours: '', phone: '', link: '', to: null }, ...over.thing }, spot: NearSpot = { id: SPOT, thing: ID, ...toPlace(ground.frame, AT.x, AT.z), turn, lift: 0, low: false, hides: false, mine: false, ...over.spot }, near: Near = { n: 1, owner: false, things: new Map([[ID, thing]]), spots: [spot] }
  const run = async (focus: { x: number; y: number; z: number }, seconds: number) => { for (let t = 0; t < seconds; t += 0.1) { shared.update(focus, 0.1, { night: 0, amount: 2, big: false }); await new Promise((f) => setTimeout(f, 0)) } }
  return { ground, physics, shared, near, bare, moved, run, asked: () => asked }
}
/** Walks to a point of the thing, straight. Gives where one is then, seen from the thing. */
function walks(s: Awaited<ReturnType<typeof standing>>, w: ReturnType<typeof createWalker>, turn: number, x: number, z: number, seconds: number) {
  const o = outside(x, z, turn), to = { x: AT.x + o.x, z: AT.z + o.z }; for (let t = 0; t < seconds; t += STEP) { const dx = to.x - w.at.x, dz = to.z - w.at.z, l = Math.hypot(dx, dz); if (l < 0.05) break; s.physics.around([w.at]); s.physics.step(STEP, () => w.tick({ x: dx / l, z: dz / l, run: false, jump: false })) } return inwards(w.at.x - AT.x, w.at.z - AT.z, turn)
}
describe('a shop in the world', () => {
  for (const [name, hill, turn] of [['on level land', () => 5, 0], ['turned', () => 5, 130], ['on a slope, with a ramp to its door', (_: number, z: number) => 5 + z * 0.22, 0], ['on a slope along the road', (x: number) => 5 + x * 0.15, 0]] as const) test(`${name}: one walks in through the door and not through the wall`, async () => {
    const s = await standing(hill, turn), w = createWalker(s.ground, s.physics), far = (s.shared.show(s.near), s.shared.front(s.near.spots[0])!), o = outside(0, -far - 2, turn); w.stand(AT.x + o.x, AT.z + o.z); await s.run(w.at, 3); expect(s.asked()).toBe(1); expect(s.shared.numbers()).toMatchObject({ 'things here': '1 of 1', 'solid things': 1 })
    // Through the door to the middle of the room, on its floor.
    const at = walks(s, w, turn, 0, 0, 16); expect(Math.hypot(at.x, at.z)).toBeLessThan(0.1); const inside = w.at.y; expect(inside).toBeGreaterThan(s.ground.height(w.at.x, w.at.z)! - 0.01)
    // Not out through the back wall, and out again through the door.
    expect(walks(s, w, turn, 0, 6, 4).z).toBeLessThan(2); walks(s, w, turn, 0, 0, 4); expect(walks(s, w, turn, 0, -far - 1, 16).z).toBeLessThan(-far)
    // Beside the door there is a wall.
    walks(s, w, turn, 1.7, -far - 1, 6); expect(walks(s, w, turn, 1.7, 0, 9).z).toBeLessThan(-1.9); s.shared.dispose(); s.physics.dispose()
  })
  test('nothing grows in it, and its card can be read from before it', async () => {
    const s = await standing(() => 5, 0); s.shared.show(s.near); const me = { x: AT.x, y: 5, z: AT.z - 8 }; await s.run(me, 2); expect(inBare(s.bare.value, AT.x + 2, AT.z + 1.5, 0)).toBe(true); expect(inBare(s.bare.value, AT.x + 4, AT.z, 0)).toBe(false)
    expect(s.shared.reading(me.x, me.z, Math.PI, null)).toMatchObject({ spot: SPOT, name: 'Shop', mine: false }); expect(s.shared.reading(me.x, me.z, 0, null)).toBeNull(); expect(s.shared.reading(AT.x, AT.z - 20, Math.PI, null)).toBeNull(); expect(s.shared.spots()).toMatchObject([{ name: 'Shop' }])
    // Who does not want to see it does not run into it either.
    s.shared.show(s.near, () => false); await s.run(me, 1); expect(s.shared.numbers()).toMatchObject({ 'things here': '0 of 0', 'solid things': 0 }); expect(inBare(s.bare.value, AT.x, AT.z, 0)).toBe(false); s.shared.dispose(); s.physics.dispose()
  })
  test('that comes where somebody stands does not catch them', async () => {
    const s = await standing(() => 5, 0, { spot: {} }), w = createWalker(s.ground, s.physics); w.stand(AT.x + 2.4, AT.z); s.shared.show(s.near); await s.run(w.at, 3); expect(s.shared.numbers()).toMatchObject({ 'things here': '1 of 1', 'solid things': 0 }); expect(walks(s, w, 0, 8, 0, 8).x).toBeGreaterThan(7); await s.run(w.at, 1); expect(s.shared.numbers()).toMatchObject({ 'solid things': 1 }); s.shared.dispose(); s.physics.dispose()
  })
  test('a bike of somebody else goes back to its place, and one\'s own stays where one got off', async () => {
    const rider = { seat: 0.8, hands: null, feet: null }; for (const own of [false, true]) { const s = await standing(() => 5, 0, { thing: { what: 'bicycle', rider, inside: false }, spot: { mine: own } }); s.shared.show(s.near); await s.run({ x: AT.x, y: 5, z: AT.z + 1 }, 2); expect(s.shared.near(AT.x, AT.z + 1)?.id).toBe(SPOT); expect(s.shared.take(SPOT)?.kind).toBe('bicycle'); expect(s.shared.near(AT.x, AT.z)).toBeNull(); expect(s.shared.back(SPOT, AT.x + 50, AT.z, 1, false)).toBe(own ? 'stays' : 'goes'); expect(s.moved).toEqual(own ? [SPOT] : []); await s.run({ x: AT.x, y: 5, z: AT.z }, 1.5); expect(!!s.shared.near(AT.x, AT.z)).toBe(!own); s.shared.dispose(); s.physics.dispose() }
  })
  test('a file that cannot be had is asked for again, but not at every moment', async () => {
    const s = await standing(() => 5, 0); let n = 0; const shared = createShared({ scene: new Scene(), ground: s.ground, bare: s.bare, physics: () => s.physics, calm: true, level: () => 5, file: () => { n++; return Promise.reject(Error('no')) }, prepare: () => Promise.resolve(), moved: () => {} }); shared.show(s.near); for (let t = 0; t < 70; t += 0.25) { shared.update({ x: AT.x, y: 5, z: AT.z - 9 }, 0.25, { night: 0, amount: 2, big: false }); await new Promise((f) => setTimeout(f, 0)) } expect(n).toBeGreaterThan(1); expect(n).toBeLessThan(5); shared.dispose(); s.shared.dispose(); s.physics.dispose()
  })
})
