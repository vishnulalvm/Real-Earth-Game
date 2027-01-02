/**
 * The solid world, only near those who move in it: ground, roads, bridges and walls within about 150 m. One Rapier world for the person and the jeep.
 * Rapier is large, so it is loaded here and only here, when a place was chosen. In the loop: physics.step(dt) first, then person.update(dt), jeep.update(dt).
 */
import type * as Rapier from '@dimforge/rapier3d-compat'
import { Matrix4, Quaternion, ShapeUtils, Vector2, Vector3 } from 'three'
import { SETTINGS } from '../settings'
import { COVER, SURFACE, type House, type Pack, type Road, type Water } from '../data/pack'
import type { Ground, Piece } from '../world/parts'
import { NINE, SOLID } from '../built/solid'

/** Who may touch whom. Bodies that move (the jeep) take `MOVES`, the capsule of the person has `PERSON`. Posts and railings are thin: `TRUNK` for who walks, `STOP` for what drives, and the camera sees past them. */
export const TOUCH = { GROUND: 1, ROAD: 2, WALL: 4, MOVES: 8, PERSON: 16, TRUNK: 32, STOP: 64 } as const
export const touches = (is: number, whom = 0xffff) => ((is << 16) | whom) >>> 0
export const STEP = 1 / 60
/** Roads are drawn so far above their own height, see ROAD in the contract. Feet and wheels stand on what one sees. */
export const ROAD_UP = 0.06
/** A square is 8 x 8 blocks of 32 x 32 cells, about 150 m wide each. */
const BLOCKS = 8, CELLS = 32
/** Walls are only made in blocks nearer than this: nobody reaches those further away before they are there. */
const WALLS = 60
/** No bridge is higher over the land, and under a bridge there must be so much room that somebody can be there. */
const HIGHEST = 150, ROOM = 2.2
/** Trunks of trees: so near, so high, and asked for again after so many metres. A square can hold thousands of them. */
const TRUNKS = 25, TRUNK_HIGH = 3, TRUNK_AGAIN = 8

/** Grass and wet fields give none. */
const DUST: Record<number, number> = { [COVER.unknown]: 0.4, [COVER.farmland]: 0.6, [COVER.built]: 0.6, [COVER.sand]: 1, [COVER.bare]: 1, [COVER.scrub]: 0.4, [COVER.road]: 0.6, [COVER.palms]: 0.4 }

export type Under = 'earth' | 'hard'
export interface Support { y: number; on: Under }
export interface Physics {
  R: typeof Rapier
  world: Rapier.World
  /** Keeps the solid world around these places. `all`: at once, not a little in each frame. */
  around: (points: { x: number; z: number }[], all?: boolean) => void
  /** Runs as many steps of 1/60 s as have passed. `each` and all those from `every` are called before each step. */
  step: (dt: number, each?: () => void) => void
  every: (call: () => void) => () => void
  /** How far we are between the last step and the next, 0..1. Draw things at before + (now - before) * between. */
  readonly between: number
  /** What one stands on at x, z when one's knees are at `top`: land, road, bridge or roof. Null where no land is yet. */
  under: (x: number, top: number, z: number) => Support | null
  /**
   * What one is put on at x, z: the highest road or bridge there, or the land. A road can lie more than a knee over the land, so nobody may look for it from the land.
   * `near`: where there is more than one floor, over and under a bridge, the one nearest to this height. Null where no land is yet.
   */
  level: (x: number, z: number, near?: number) => number | null
  /** Goes up when something new became solid: the finished road can lie higher than the rough one somebody stands on. Then ask `over`. */
  readonly laid: number
  /** How far somebody at this height has to be lifted onto the road over their feet, 0 when they stand right. */
  over: (x: number, y: number, z: number) => number
  /** Metres of water over the land there, 0 when dry. `level` is where its surface is. */
  water: (x: number, z: number) => { deep: number; level: number }
  /** 0..1: how much dust the bare ground there gives when it is dry. */
  dusty: (x: number, z: number) => number
  /** Inside a house, or nearer than `space` metres to its walls. */
  inHouse: (x: number, z: number, space?: number) => boolean
  /** A trunk of a tree nearer than `space` metres to its bark. */
  atTrunk: (x: number, z: number, space: number) => boolean
  /** Metres that are free of walls from a in the direction d (length 1), at most `far`. */
  free: (a: { x: number; y: number; z: number }, d: { x: number; y: number; z: number }, far: number) => number
  shift: (x: number, z: number) => void
  dispose: () => void
}

interface Index { roads: { road: Road; from: number }[][]; houses: House[][]; /** How far the houses of a block reach out of it, in shares of the square. */ reach: number[]; waters: { water: Water; box: number[]; level: boolean }[] }
const indexes = new WeakMap<Pack, Index>()
/** Sorts what a square holds into its blocks, once. */
function indexOf(pack: Pack): Index {
  const known = indexes.get(pack); if (known) return known
  const lists = <T>() => Array.from({ length: BLOCKS * BLOCKS }, (): T[] => []), cell = (u: number) => Math.min(Math.max(Math.floor(u * BLOCKS), 0), BLOCKS - 1)
  const index: Index = { roads: lists(), houses: lists(), reach: Array.from({ length: BLOCKS * BLOCKS }, () => 0), waters: [] }
  for (const road of pack.roads()) { const p = road.points; for (let i = 0; i + 5 < p.length; i += 3) index.roads[cell((p[i + 2] + p[i + 5]) / 2) * BLOCKS + cell((p[i] + p[i + 3]) / 2)].push({ road, from: i }) }
  for (const h of pack.houses()) { const r = h.rings[0]; if (!r || r.length < 6) continue; let x = 0, z = 0; for (let i = 0; i < r.length; i += 2) { x += r[i]; z += r[i + 1] } const i = cell((x * 2) / r.length), j = cell((z * 2) / r.length), k = j * BLOCKS + i; index.houses[k].push(h); for (const o of h.rings) for (let q = 0; q < o.length; q += 2) index.reach[k] = Math.max(index.reach[k], i / BLOCKS - o[q], o[q] - (i + 1) / BLOCKS, j / BLOCKS - o[q + 1], o[q + 1] - (j + 1) / BLOCKS) }
  for (const water of pack.waters()) {
    const r = water.rings[0]; if (!r?.length) continue
    const box = [1e9, 1e9, -1e9, -1e9]; let lo = 1e9, hi = -1e9
    for (let i = 0; i < r.length; i += 3) { box[0] = Math.min(box[0], r[i]); box[1] = Math.min(box[1], r[i + 2]); box[2] = Math.max(box[2], r[i]); box[3] = Math.max(box[3], r[i + 2]); lo = Math.min(lo, r[i + 1]); hi = Math.max(hi, r[i + 1]) }
    if (water.line) { const w = water.width / 2 / pack.side; box[0] -= w; box[1] -= w; box[2] += w; box[3] += w }
    index.waters.push({ water, box, level: hi - lo < 0.01 })
  }
  indexes.set(pack, index); return index
}

/** Is a point inside of rings (a hole counts as outside)? `each`: numbers for one point. */
function inside(rings: Float32Array[], each: number, x: number, z: number): boolean {
  let is = false
  for (const r of rings) for (let i = 0, j = r.length - each; i < r.length; j = i, i += each) {
    const zi = r[i + each - 1], zj = r[j + each - 1]
    if (zi > z !== zj > z && x < ((r[j] - r[i]) * (z - zi)) / (zj - zi) + r[i]) is = !is
  }
  return is
}
/** The nearest point on a line of points: distance squared, and the height there when each point has three numbers. */
function nearest(r: Float32Array, each: number, x: number, z: number, closed: boolean): { d2: number; y: number } {
  let d2 = Infinity, y = 0
  for (let i = closed ? 0 : each, j = closed ? r.length - each : 0; i < r.length; j = i, i += each) {
    const ax = r[j], az = r[j + each - 1], dx = r[i] - ax, dz = r[i + each - 1] - az, t = Math.min(Math.max(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0), 1), d = (ax + dx * t - x) ** 2 + (az + dz * t - z) ** 2
    if (d < d2) { d2 = d; y = each === 3 ? r[j + 1] + (r[i + 1] - r[j + 1]) * t : 0 }
  }
  return { d2, y }
}

/** The very triangles that are drawn: Rapier parts each cell from its north-east to its south-west corner, as we do (tests/person.test.ts proves it). Column by column. */
export function blockHeights(heights: Float32Array, n: number, i0: number, j0: number, cells = CELLS): Float32Array {
  const out = new Float32Array((cells + 1) ** 2), wide = n + 2
  for (let i = 0; i <= cells; i++) for (let j = 0; j <= cells; j++) out[i * (cells + 1) + j] = heights[(j0 + j + 1) * wide + i0 + i + 1]
  return out
}

/** Level strips along the parts of roads, in metres from the corner of the square. */
function strips(parts: { road: Road; from: number }[], side: number): { points: Float32Array; index: Uint32Array } {
  const points = new Float32Array(parts.length * 12), index = new Uint32Array(parts.length * 6)
  const across = (p: Float32Array, i: number, half: number): [number, number] => {
    const a = Math.max(i - 3, 0), b = Math.min(i + 3, p.length - 3), l1 = Math.hypot(p[i] - p[a], p[i + 2] - p[a + 2]) || 1, l2 = Math.hypot(p[b] - p[i], p[b + 2] - p[i + 2]) || 1
    let dx = (p[i] - p[a]) / l1 + (p[b] - p[i]) / l2, dz = (p[i + 2] - p[a + 2]) / l1 + (p[b + 2] - p[i + 2]) / l2; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l
    const straight = a === i ? 1 : Math.abs(((p[i] - p[a]) * dx + (p[i + 2] - p[a + 2]) * dz) / l1), w = half / Math.max(straight, 0.5)
    return [-dz * w, dx * w]
  }
  parts.forEach(({ road, from }, k) => {
    const p = road.points
    for (const e of [0, 1]) { const i = from + e * 3, [ox, oz] = across(p, i, road.width / 2), x = p[i] * side, z = p[i + 2] * side, y = p[i + 1] + ROAD_UP; points.set([x - ox, y, z - oz, x + ox, y, z + oz], k * 12 + e * 6) }
    index.set([0, 2, 1, 1, 2, 3].map((v) => k * 4 + v), k * 6)
  })
  return { points, index }
}

/**
 * Upright walls and a lid. They start a little below the floor, so that nobody slips under them.
 * With FIX_INTERNAL_EDGES a wall only holds what comes from its front, so all of them look out of the house: nothing drives in, and a jeep that is inside all the same, for the house came after it, drives out again.
 */
export function walls(house: House, side: number): { points: Float32Array; index: Uint32Array } {
  const rings = house.rings.filter((r) => r.length >= 6), flat = rings.map((r) => {
    const l: Vector2[] = []; for (let i = 0; i < r.length; i += 2) l.push(new Vector2(r[i] * side, r[i + 1] * side))
    // The outside clockwise on the map, a yard the other way. Not every package has it so, nor the outside first: a yard is what lies in another ring.
    const yard = rings.filter((o) => o !== r && inside([o], 2, (r[0] + r[2]) / 2, (r[1] + r[3]) / 2)).length % 2 === 1; return ShapeUtils.area(l) > 0 === yard ? l.reverse() : l
  }).sort((a, b) => Math.abs(ShapeUtils.area(b)) - Math.abs(ShapeUtils.area(a)))
  const all = flat.flat(), n = all.length, points = new Float32Array(n * 6), index: number[] = []
  all.forEach((p, i) => { points.set([p.x, house.floor - 0.8, p.y], i * 3); points.set([p.x, house.floor + house.height, p.y], (n + i) * 3) })
  let from = 0
  for (const ring of flat) { for (let i = 0; i < ring.length; i++) { const a = from + i, b = from + ((i + 1) % ring.length); index.push(a, n + a, b, n + a, n + b, b) } from += ring.length }
  for (const [a, b, c] of ShapeUtils.triangulateShape(flat[0], flat.slice(1))) index.push(n + a, n + c, n + b)
  return { points, index: new Uint32Array(index) }
}

/** Porches, railings and pillars, in the blocks of their middles. */
interface Bar { of: Float32Array; at: number }
const bars = new WeakMap<Float32Array, Bar[][]>()
function barsOf(of: Float32Array, side: number): Bar[][] {
  const known = bars.get(of); if (known) return known
  const out = Array.from({ length: BLOCKS * BLOCKS }, (): Bar[] => []), cell = (v: number) => Math.min(Math.max(Math.floor((v / side) * BLOCKS), 0), BLOCKS - 1)
  for (let at = 0; at < of.length; at += NINE) out[cell((of[at + 3] + of[at + 6]) / 2) * BLOCKS + cell((of[at + 1] + of[at + 4]) / 2)].push({ of, at })
  bars.set(of, out); return out
}
const GROUPS = { [SOLID.floor]: TOUCH.WALL, [SOLID.pillar]: TOUCH.WALL, [SOLID.post]: TOUCH.TRUNK | TOUCH.STOP, [SOLID.rail]: TOUCH.TRUNK | TOUCH.STOP, [SOLID.stop]: TOUCH.STOP } as Record<number, number>

interface Block { piece: Piece; i: number; j: number; ground: Rapier.Collider[]; walls: Rapier.Collider[]; left: (House | Bar)[] | null; /** Its porches and railings are not made yet. */ bare: boolean; /** Laid before the finished surface of the roads was there. */ rough: boolean }

let program: Promise<typeof Rapier> | null = null
/** One step in a tiny world. The browser turns the large part of the program that makes a step into machine code when it is called first, and on a phone that takes half a second: better now than in the middle of the fall. */
function warm(R: typeof Rapier): void {
  const w = new R.World({ x: 0, y: -9.81, z: 0 }), body = w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0, 0.4, 0))
  w.createCollider(R.ColliderDesc.heightfield(1, 1, new Float32Array(4), { x: 9, y: 1, z: 9 })); w.createCollider(R.ColliderDesc.cuboid(0.5, 0.5, 0.5), body); w.step(); w.step(); w.free()
}
/** The physics program itself. It is large, so it is fetched as soon as it is clear that somebody will walk, and only once. */
export const physicsProgram = (): Promise<typeof Rapier> => (program ??= import('@dimforge/rapier3d-compat').then(async (R) => { await R.init(); warm(R); return R }, (e) => { program = null; throw e }))

export async function createPhysics(ground: Ground): Promise<Physics> {
  const R = await physicsProgram()
  const world = new R.World({ x: 0, y: -9.81, z: 0 }); world.timestep = STEP
  const blocks = new Map<string, Block>(), hard = new Set<number>(), calls = new Set<() => void>()
  let seen: { x: number; z: number }[] = [], rest = 0, fresh = false, between = 0, laid = 0
  const side = () => ground.frame.side

  const put = (desc: Rapier.ColliderDesc, piece: Piece, is: number) => { fresh = true; return world.createCollider(desc.setTranslation(piece.x + desc.translation.x, desc.translation.y, piece.z + desc.translation.z).setCollisionGroups(touches(is)).setFriction(1)) }
  function lay(b: Block): void {
    const { pack } = b.piece, wide = (CELLS / (pack.n - 1)) * side(), k = b.j * BLOCKS + b.i
    const land = R.ColliderDesc.heightfield(CELLS, CELLS, blockHeights(pack.heights(), pack.n, b.i * CELLS, b.j * CELLS), { x: wide, y: 1, z: wide }, R.HeightFieldFlags.FIX_INTERNAL_EDGES)
    b.ground.push(put(land.setTranslation((b.i + 0.5) * wide, 0, (b.j + 0.5) * wide), b.piece, TOUCH.GROUND))
    const made = ground.roads?.(b.piece); b.rough = !made
    if (made) {
      for (const [s, hardly] of [[made[k].hard, true], [made[k].earth, false]] as const) if (s.index.length) { const c = put(R.ColliderDesc.trimesh(s.points, s.index), b.piece, TOUCH.ROAD); b.ground.push(c); if (hardly) hard.add(c.handle) }
      return
    }
    const parts = indexOf(pack).roads[k]
    for (const earth of [false, true]) {
      const some = parts.filter((p) => (p.road.surface === SURFACE.earth) === earth); if (!some.length) continue
      const s = strips(some, side()), c = put(R.ColliderDesc.trimesh(s.points, s.index), b.piece, TOUCH.ROAD); b.ground.push(c); if (!earth) hard.add(c.handle)
    }
  }
  const drop = (list: Rapier.Collider[]) => { for (const c of list) { hard.delete(c.handle); world.removeCollider(c, false) } list.length = 0 }
  /** Metres from the nearest of the places to a block. */
  const away = (b: { piece: Piece; i: number; j: number }) => { const w = side() / BLOCKS, x = b.piece.x + b.i * w, z = b.piece.z + b.j * w; let d = Infinity; for (const p of seen) d = Math.min(d, Math.hypot(Math.max(x - p.x, 0, p.x - x - w), Math.max(z - p.z, 0, p.z - z - w))); return d }

  /** Metres by which the walls of a block can be nearer than the block itself: a large hall reaches far out of it. */
  const reach = (b: { piece: Piece; i: number; j: number }) => indexOf(b.piece.pack).reach[b.j * BLOCKS + b.i] * side()

  function scan(): void {
    const near = SETTINGS.walk.physics, pieces = ground.pieces()
    for (const [key, b] of blocks) {
      const d = pieces.includes(b.piece) ? away(b) : Infinity, wall = d - reach(b)
      if (d > near * 1.25 && wall > WALLS * 1.6) { drop(b.ground); drop(b.walls); blocks.delete(key) } else if (wall > WALLS * 1.6 && b.left) { drop(b.walls); b.left = null }
    }
    for (const piece of pieces) for (let j = 0; j < BLOCKS; j++) for (let i = 0; i < BLOCKS; i++) {
      const key = `${piece.tile.x}/${piece.tile.y}/${i}/${j}`, d = away({ piece, i, j }), wall = d - reach({ piece, i, j }); if (d > near && wall > WALLS) continue
      let b = blocks.get(key); if (!b) { b = { piece, i, j, ground: [], walls: [], left: null, bare: true, rough: true }; blocks.set(key, b); lay(b) } else if (b.rough && ground.roads?.(piece)) { drop(b.ground); lay(b) }
      if (wall < WALLS && !b.left) { b.left = [...indexOf(piece.pack).houses[j * BLOCKS + i]]; b.bare = true }
      if (b.left && b.bare) { const made = ground.solids?.(piece); if (made) { b.bare = false; for (const s of made) b.left.push(...barsOf(s, side())[j * BLOCKS + i]) } }
    }
  }
  const dx = new Vector3(), dy = new Vector3(), dz = new Vector3(), turn = new Quaternion(), basis = new Matrix4()
  function bar({ of, at }: Bar, b: Block): void {
    const [is, ax, ay, az, bx, by, bz, half, high] = of.subarray(at, at + NINE), long = Math.hypot(bx - ax, by - ay, bz - az); if (long < 0.02) return
    dx.set(bx - ax, by - ay, bz - az).divideScalar(long); dz.set(-dx.z, 0, dx.x).normalize(); dy.crossVectors(dz, dx); turn.setFromRotationMatrix(basis.makeBasis(dx, dy, dz))
    b.walls.push(put(R.ColliderDesc.cuboid(long / 2, high / 2, half).setTranslation((ax + bx) / 2 + (dy.x * high) / 2, (ay + by) / 2 + (dy.y * high) / 2, (az + bz) / 2 + (dy.z * high) / 2).setRotation(turn), b.piece, GROUPS[is]))
  }
  /** Walls take the most time in a town, so only some in each frame. */
  function build(all: boolean): void {
    const end = performance.now() + 1
    for (const b of blocks.values()) while (b.left?.length) {
      const one = b.left.pop()!; if ('of' in one) { bar(one, b); if (!all && performance.now() > end) return; continue }
      const s = walls(one, side()); if (s.index.length) b.walls.push(put(R.ColliderDesc.trimesh(s.points, s.index, R.TriMeshFlags.FIX_INTERNAL_EDGES), b.piece, TOUCH.WALL))
      if (!all && performance.now() > end) return
    }
  }
  /** A ray to the ground. Where the corner of one road lies on the side of another there is a gap as thin as a hair: what falls through is asked again beside it. */
  const down = (x: number, y: number, z: number, long: number, whom: number) => { const cast = (o: number) => world.castRay(new R.Ray({ x: x + o, y, z: z + o * 0.6 }, { x: 0, y: -1, z: 0 }), long, true, undefined, touches(0xffff, whom)); return cast(0) ?? cast(0.01) }
  const trunks = new Map<string, Rapier.Collider>(); let asked: { x: number; z: number }[] = []
  function plant(points: { x: number; z: number }[], again: boolean): void {
    if (!ground.trunks || (!again && points.length === asked.length && points.every((p, i) => Math.hypot(p.x - asked[i].x, p.z - asked[i].z) < TRUNK_AGAIN))) return
    asked = points.map(({ x, z }) => ({ x, z })); const stay = new Set<string>()
    for (const p of asked) for (const t of ground.trunks(p.x, p.z, TRUNKS)) {
      const key = `${t.x.toFixed(2)} ${t.z.toFixed(2)}`, h = stay.has(key) ? null : ground.height(t.x, t.z); if (h === null) continue; stay.add(key); if (trunks.has(key)) continue
      fresh = true; trunks.set(key, world.createCollider(R.ColliderDesc.cylinder(TRUNK_HIGH / 2, Math.max(t.radius, 0.03)).setTranslation(t.x, h + TRUNK_HIGH / 2, t.z).setCollisionGroups(touches(TOUCH.TRUNK))))
    }
    for (const [key, c] of trunks) if (!stay.has(key)) { world.removeCollider(c, false); trunks.delete(key) }
  }
  const old = () => { if (fresh) laid++; fresh = false }
  /** Rapier only finds new and moved things after a step. This one takes next to no time (with 0 it does not look at what moved). */
  const settle = () => { world.timestep = 1e-6; world.step(); world.timestep = STEP; old() }
  const physics: Physics = {
    R, world, get between() { return between }, get laid() { return laid },
    around(points, all = false) {
      if (all || points.length !== seen.length || points.some((p, i) => Math.hypot(p.x - seen[i].x, p.z - seen[i].z) > 10)) { seen = points.map(({ x, z }) => ({ x, z })); scan() }
      plant(points, all); build(all); if (fresh && all) settle()
    },
    step(dt, each) {
      // What is longer than a tenth of a second was a pause, not a movement: the page was hidden, or the computer was busy.
      rest += Math.min(Math.max(dt, 0), 0.1)
      while (rest >= STEP - 1e-9) { rest -= STEP; each?.(); for (const c of calls) c(); world.step(); old() }
      between = Math.max(rest / STEP, 0)
    },
    every(call) { calls.add(call); return () => { calls.delete(call) } },
    under(x, top, z) {
      const h = ground.height(x, z); if (h === null) return null
      const long = top - h; if (long <= 0) return { y: h, on: 'earth' }
      const hit = down(x, top, z, long, TOUCH.ROAD | TOUCH.WALL | TOUCH.MOVES)
      if (!hit || hit.timeOfImpact <= 0) return { y: h, on: 'earth' }
      const road = hit.collider.collisionGroups() >>> 16 === TOUCH.ROAD
      return { y: top - hit.timeOfImpact, on: !road || hard.has(hit.collider.handle) ? 'hard' : 'earth' }
    },
    level(x, z, near = Infinity) {
      const h = ground.height(x, z); if (h === null) return null
      let y = h, from = h + HIGHEST, low = Infinity
      for (let i = 0; i < 6 && from > h; i++) {
        const hit = down(x, from, z, from - h, TOUCH.ROAD); if (!hit) break
        const at = from - hit.timeOfImpact; if (low === Infinity || Math.abs(at - near) < Math.abs(y - near)) y = at
        low = at; from = at - ROOM
      }
      return low !== Infinity && low - h > ROOM && Math.abs(h - near) < Math.abs(y - near) ? h : y
    },
    over(x, y, z) { const d = (physics.level(x, z, y) ?? y) - y; return d > 0 && d < ROOM ? d : 0 },
    water(x, z) {
      const s = side(), piece = ground.pieces().find((p) => x >= p.x && z >= p.z && x < p.x + s && z < p.z + s), dry = { deep: 0, level: -Infinity }; if (!piece) return dry
      const u = (x - piece.x) / s, v = (z - piece.z) / s; let level = -Infinity
      for (const { water: w, box, level: flat } of indexOf(piece.pack).waters) {
        if (u < box[0] || v < box[1] || u > box[2] || v > box[3]) continue
        if (w.line) { const n = nearest(w.rings[0], 3, u, v, false); if (n.d2 * s * s < (w.width / 2) ** 2) level = Math.max(level, n.y) } else if (inside(w.rings, 3, u, v)) level = Math.max(level, flat ? w.rings[0][1] : nearest(w.rings[0], 3, u, v, true).y)
      }
      if (level === -Infinity) return dry
      return { deep: Math.max(level - (ground.height(x, z) ?? level), 0), level }
    },
    dusty(x, z) {
      const s = side(), piece = ground.pieces().find((p) => x >= p.x && z >= p.z && x < p.x + s && z < p.z + s), cover = piece?.pack.cover(); if (!piece || !cover) return 0.5
      return DUST[cover.cells[Math.floor(((z - piece.z) / s) * cover.n) * cover.n + Math.floor(((x - piece.x) / s) * cover.n)]] ?? 0
    },
    inHouse(x, z, space = 0) {
      const s = side(), w = s / BLOCKS
      for (const b of blocks.values()) {
        // The middle of a house is in the block, its walls can reach out of it.
        const bx = b.piece.x + b.i * w, bz = b.piece.z + b.j * w, r = reach(b) + space; if (x < bx - r || z < bz - r || x > bx + w + r || z > bz + w + r) continue
        const u = (x - b.piece.x) / s, v = (z - b.piece.z) / s
        for (const h of indexOf(b.piece.pack).houses[b.j * BLOCKS + b.i]) if (inside(h.rings, 2, u, v) || (space && h.rings.some((r) => nearest(r, 2, u, v, true).d2 * s * s < space * space))) return true
      }
      return false
    },
    atTrunk(x, z, space) { return (ground.trunks?.(x, z, space + 2) ?? []).some((t) => Math.hypot(t.x - x, t.z - z) < t.radius + space) },
    free(a, d, far) { return world.castRay(new R.Ray(a, d), far, false, undefined, touches(0xffff, TOUCH.WALL))?.timeOfImpact ?? far },
    shift(x, z) {
      const by = (o: { translation: () => { x: number; y: number; z: number } }) => { const t = o.translation(); return { x: t.x + x, y: t.y, z: t.z + z } }
      world.forEachCollider((c) => { if (!c.parent()) c.setTranslation(by(c)) }); world.forEachRigidBody((b) => b.setTranslation(by(b), false))
      for (const p of seen) { p.x += x; p.z += z }
      // Their names are their places, so they are asked for anew.
      for (const c of trunks.values()) world.removeCollider(c, false); trunks.clear(); plant(seen, true)
      settle()
    },
    dispose() { offPieces(); offShift(); calls.clear(); blocks.clear(); world.free() },
  }
  const offShift = ground.onShift((x, z) => physics.shift(x, z)), offPieces = ground.onPieces(() => { if (seen.length) physics.around(seen, true) })
  return physics
}
