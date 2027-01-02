/** Houses as plain arrays, in the worker: walls from the outline, a real roof over it, and from near porches, sunshades and tanks. Windows, doors and tiles are drawn by the shader, from metres on the wall. */
import { heightIn, HOUSE, ROOF, type House, type Pack } from '../data/pack'
import { apart, rest, type Body } from './party'
import { onPorch, POST, porchOf, postsOf, solidPorch, STAIR, stepsOf, type Porch } from './porch'
import { isTower, REGIONS, regionOf } from './regions'
import { SOLID, solid } from './solid'
import { chance, EMPTY, flat, hips, inside, moved, room, Sheet, Streets, tidy, transfer, turn, type Part, type Ring } from './shape'

/** What a face is made of, as the shader knows it. */
export const OF = { wall: 0, plain: 1, tiles: 2, level: 3, metal: 4, wood: 5, tank: 6, slate: 7, floor: 8, awning: 9, tower: 10 } as const
export const WIDE = 10, THIN = 8
/** Steps of the small numbers in a corner: bays of a wall, metres, width of a bay, height of a storey. */
export const STEP = { bay: 256, metre: 100, wide: 0.08, high: 0.05 } as const
export interface HouseData { parts: (Part | null)[]; region: number; count: number; porches: Porch[]; /** What of the porches is solid, for the physics: see solid.ts. */ solids: Float32Array }

/** A wall that stands out of the ground less than this does not hold a jeep: its bumper is higher. */
const CLIMB = 1.2
interface Own extends Body, Plan { h: House; rings: Ring[]; x: number; z: number; base: number; mark: number; colour: number }
/** What is decided before anything is drawn: where the front is, how high the house stands, and its roof. */
interface Plan { road: ReturnType<Streets['nearest']>; front: number; foot: number; over: number; bones: ReturnType<typeof hips>; rim: number; steep: number; size: number; mansard: boolean; sloped: boolean; tower: boolean }
export function buildHouses(pack: Pack, side: number): { data: HouseData; transfer: Transferable[] } {
  const region = regionOf(pack), look = REGIONS[region], ground = pack.heights(), high = (x: number, z: number) => heightIn(ground, pack.n, x / side, z / side)
  const groups: Own[][] = Array.from({ length: 16 }, () => []), town: Own[] = [], parts = EMPTY(), all = pack.houses(), streets = all.length ? new Streets(pack, side, 40, (r) => r.kind < 8) : null
  const porches: Porch[] = []; let count = 0
  for (const h of all) {
    const out = h.rings[0] ? tidy(h.rings[0], side) : []; if (out.length < 6 || !(h.height > 0.5) || turn(out) < 4) continue
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9
    for (let i = 0; i < out.length; i += 2) { x0 = Math.min(x0, out[i]); x1 = Math.max(x1, out[i]); z0 = Math.min(z0, out[i + 1]); z1 = Math.max(z1, out[i + 1]) }
    const x = (x0 + x1) / 2, z = (z0 + z1) / 2, at = (v: number) => Math.min(3, Math.max(0, Math.floor((v / side) * 4)))
    const storeys = Math.min(63, Math.max(h.floors, Math.ceil(h.height / 6), 1))
    const rings = [out, ...h.rings.slice(1).map((r) => tidy(r, side, true)).filter((r) => r.length)], one: Own = { h, rings, x, z, base: h.floor, mark: (Math.floor(chance(h.seed, 0) * 511) << 6) | storeys, colour: h.colour & 15, ...plan(h, rings, x, z) }
    groups[at(z) * 4 + at(x)].push(one); town.push(one); count++
  }
  apart(town)
  groups.forEach((all, k) => {
    const list = all.filter((o) => !o.gone); if (!list.length) return
    const low: [number, number, number] = [1e9, 1e9, 1e9], top: [number, number, number] = [-1e9, -1e9, -1e9]
    for (const { h, rings: [r] } of list) { low[1] = Math.min(low[1], h.floor - 2); top[1] = Math.max(top[1], h.floor + h.height + 8); for (let i = 0; i < r.length; i += 2) { low[0] = Math.min(low[0], r[i] - 3); top[0] = Math.max(top[0], r[i] + 3); low[2] = Math.min(low[2], r[i + 1] - 3); top[2] = Math.max(top[2], r[i + 1] + 3) } }
    const { at, scale } = room(low, top), s = new Sheet(at, scale, WIDE, THIN)
    for (const o of list) house(s, o)
    parts[k] = s.done()
  })
  const hard: number[] = []; for (const p of porches) solidPorch(p, hard); for (const o of town) if (!o.gone) uphill(o, hard); const solids = Float32Array.from(hard)
  return { data: { parts, region, count, porches, solids }, transfer: solids.length ? [...transfer(parts), solids.buffer as ArrayBuffer] : transfer(parts) }

  /** In a steep hill the ground behind a house is as high as its walls: there the roof, as high as it is drawn, stops what drives, or a jeep would roll in over the wall. */
  function uphill({ h, rings: [out], peak }: Own, to: number[]): void {
    const lid = h.floor + h.height; if (peak - lid < 0.1) return
    for (let i = 0, n = out.length; i < n; i += 2) { const j = (i + 2) % n, x0 = out[i], z0 = out[i + 1], x1 = out[j], z1 = out[j + 1]; if ([0, 0.25, 0.5, 0.75, 1].some((t) => high(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t) > lid - CLIMB)) solid(to, SOLID.stop, [x0, lid, z0], [x1, lid, z1], 0.1, peak - lid) }
  }
  function plan(h: House, rings: Ring[], x: number, z: number): Plan & Omit<Body, 'rings'> {
    // The house is let into the hill, and its door is where the road is.
    const [out] = rings, n = out.length, size = turn(out) / 2, seed = h.seed, road = streets!.nearest(x, z, 60); let front = 0, best = -1e9
    for (let i = 0; i < n; i += 2) {
      const j = (i + 2) % n, dx = out[j] - out[i], dz = out[j + 1] - out[i + 1], long = Math.hypot(dx, dz), mx = (out[i] + out[j]) / 2, mz = (out[i + 1] + out[j + 1]) / 2
      let good = Math.min(long, 12); if (road) { const wx = road.x - mx, wz = road.z - mz, w = Math.hypot(wx, wz) || 1; good = ((dz * wx - dx * wz) / (long * w)) * 14 + Math.min(long, 9) - w * 0.15 }
      if (good > best) { best = good; front = i }
    }
    const f2 = (front + 2) % n, fx = out[f2] - out[front], fz = out[f2 + 1] - out[front + 1], wide = Math.hypot(fx, fz), step = high((out[front] + out[f2]) / 2 + (fz / wide) * 0.6, (out[front + 1] + out[f2 + 1]) / 2 - (fx / wide) * 0.6)
    const foot = Math.max(h.floor, Math.min(step, h.floor + h.height * 0.55)) + (h.kind === HOUSE.shed || h.kind === HOUSE.industry ? 0.05 : look.porch ? 0.32 : 0.12), top = Math.max(h.floor + h.height, foot + 2.3)
    const tower = isTower(h, region) && size > 60, sloped = h.roof !== ROOF.flat && rings.length === 1 && !tower, metal = h.roof === ROOF.metal, shed = h.kind === HOUSE.shed, mansard = !tower && look.mansard && h.roof === ROOF.tiles && Math.max(h.floors, Math.ceil(h.height / 6)) > 2 && size > 40
    // Over simple outlines and small numbers of corners a real roof, else a low wall around a level one.
    const over = sloped ? (metal ? Math.min(look.over, 0.45) : shed ? look.over * 0.6 : look.over) : 0, bones = mansard && rings.length === 1 ? hips(out, over, 1.25) : sloped ? hips(out, over, !look.mansard || n === 8 ? 1e9 : 1.6) : null
    const rim = bones ? 0 : (shed && !tower) || size < 14 ? 0.12 : look.rim * (0.8 + 0.5 * chance(seed, 7))
    // Large halls would get a mountain for a roof.
    const steep = bones ? Math.min(mansard ? 1.9 : metal ? 0.2 : look.steep * (0.88 + 0.25 * chance(seed, 2)), (metal ? 3.5 : 5) / Math.max(bones.deep, 0.1)) : 0
    return { road, front, foot, over, bones, rim, steep, size, mansard, sloped, tower, y0: h.floor - 0.6, top, wall: top + rim, peak: bones ? top + bones.deep * steep : top + rim, level: !bones, lid: !bones ? top + 0.02 : bones.tops.length ? top + bones.deep * steep : NaN }
  }

  function house(s: Sheet, o: Own) {
    const { h, rings } = o, [out] = rings, n = out.length, { size } = o, seed = h.seed, home = [Math.round((o.x - s.at[0]) / s.scale), Math.round((o.z - s.at[2]) / s.scale), Math.round((o.base - s.at[1]) / s.scale)]
    // --- small helpers that know the house
    let nx = 0, ny = 1, nz = 0, of: number = OF.wall, bay = 0, floor = 0, door = 0, tag = o.colour
    const put = (x: number, y: number, z: number, u: number, v: number) => {
      const c = s.corner(x, y, z), i = c * WIDE, j = c * THIN, a = s.s, b = s.b
      a[i + 3] = o.mark; a[i + 4] = home[0]; a[i + 5] = home[1]; a[i + 6] = home[2]; a[i + 7] = u; a[i + 8] = v
      b[j] = nx * 127; b[j + 1] = ny * 127; b[j + 2] = nz * 127; b[j + 3] = of; b[j + 4] = bay; b[j + 5] = floor; b[j + 6] = door; b[j + 7] = tag; return c
    }
    const face = (x: number, y: number, z: number) => { const l = Math.hypot(x, y, z) || 1; nx = x / l; ny = y / l; nz = z / l }
    type P = [number, number, number]
    /** Four corners, anticlockwise as seen from outside; u runs from the first to the second, v from the first to the last. */
    const plate = (a: P, b: P, c: P, d: P, m: number) => {
      of = m; const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2]; face(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx)
      const u = Math.hypot(ux, uy, uz) * 100, v = Math.hypot(vx, vy, vz) * 100, k = put(a[0], a[1], a[2], 0, 0); put(b[0], b[1], b[2], u, 0); put(c[0], c[1], c[2], u, v); put(d[0], d[1], d[2], 0, v); s.tri(k, k + 1, k + 2); s.tri(k, k + 2, k + 3)
    }
    /** Upright faces all round a ring, seen from outside. */
    const band = (r: Ring, y0: number, y1: number, m: number, not?: (i: number) => boolean) => { for (let i = 0; i < r.length; i += 2) { if (not?.(i)) continue; const j = (i + 2) % r.length; plate([r[j], y0, r[j + 1]], [r[i], y0, r[i + 1]], [r[i], y1, r[i + 1]], [r[j], y1, r[j + 1]], m) } }
    /** A strip between two rings with the same number of points, seen from above. */
    const strip = (from: Ring, y0: number, to: Ring, y1: number, m: number, not?: (i: number) => boolean) => { for (let i = 0; i < from.length; i += 2) { if (not?.(i)) continue; const j = (i + 2) % from.length; plate([to[j], y1, to[j + 1]], [to[i], y1, to[i + 1]], [from[i], y0, from[i + 1]], [from[j], y0, from[j + 1]], m) } }
    /** A block along a direction (dx, dz), without a bottom. */
    const block = (x: number, z: number, dx: number, dz: number, a: number, b: number, y0: number, y1: number, m: number, lid = true) => {
      const c: Ring = [x - dx * a + dz * b, z - dz * a - dx * b, x + dx * a + dz * b, z + dz * a - dx * b, x + dx * a - dz * b, z + dz * a + dx * b, x - dx * a - dz * b, z - dz * a + dx * b]
      band(c, y0, y1, m); if (lid) plate([c[6], y1, c[7]], [c[4], y1, c[5]], [c[2], y1, c[3]], [c[0], y1, c[1]], m)
    }

    const { road, front, foot, top, over, bones, rim, steep, mansard, sloped, tower } = o, f2 = (front + 2) % n, fx = out[f2] - out[front], fz = out[f2 + 1] - out[front + 1], wide = Math.hypot(fx, fz), ex = fx / wide, ez = fz / wide, ox = ez, oz = -ex, midX = (out[front] + out[f2]) / 2, midZ = (out[front + 1] + out[f2 + 1]) / 2
    const floors = o.mark & 63, each = (top - foot) / floors, metal = h.roof === ROOF.metal, shed = h.kind === HOUSE.shed && !tower, hall = h.kind === HOUSE.industry && !tower, shop = h.kind === HOUSE.shop; floor = Math.min(127, Math.round(each / STEP.high))
    /** An edge of the outline whose wall another house has: nothing is fixed to it either. */
    const taken = (i: number) => !!o.gaps?.get(i / 2)?.some((g) => (g.to - g.from) * 2 > Math.hypot(out[(i + 2) % n] - out[i], out[(i + 3) % n] - out[i + 1]))

    // --- walls
    const per = tower ? 3 + 0.9 * chance(seed, 6) : shop ? 2.9 : hall ? 5 : h.kind === HOUSE.public ? 2.7 : look.tall ? 2.3 + 0.5 * chance(seed, 6) : 2.5 + 0.8 * chance(seed, 6)
    // Upwards the shader counts centimetres, on a tower parts of a storey: 800 m in centimetres would not fit.
    const levels = Math.min(250, Math.max(1, Math.round((top - foot) / Math.min(4.4, Math.max(2.9, (top - foot) / Math.max(1, h.floors)))))), up = tower ? (128 * levels) / (top - foot) : 100
    rings.forEach((r, ring) => {
      for (let i = 0; i < r.length; i += 2) {
        const j = (i + 2) % r.length, dx = r[j] - r[i], dz = r[j + 1] - r[i + 1], long = Math.hypot(dx, dz), is = !ring && i === front, bays = tower ? Math.min(120, Math.max(1, Math.round(long / per))) : long < 1.5 ? 0 : Math.min(120, Math.max(1, Math.round(long / per)))
        bay = bays ? Math.min(127, Math.round(long / bays / STEP.wide)) : 0; door = tower ? levels >> 1 : is && bays ? (bays >> 1) + 1 : 0; tag = o.colour | (is ? 16 : 0) | (shop ? 32 : 0) | (shed || hall ? 64 : 0); of = tower ? OF.tower : OF.wall; face(dz, 0, -dx)
        if (tower) floor = Math.min(127, Math.round((top - foot) / levels / STEP.high))
        const corner = (t: number, y: number) => put(r[i] + (dx * t) / long, y, r[i + 1] + (dz * t) / long, bays * 256 * (1 - t / long), (y - foot) * up)
        for (const [a, b, y0, y1] of rest(o.gaps?.get(ring * 1000 + i / 2), long, o.y0, o.wall)) { const k = corner(b, y0); corner(a, y0); corner(a, y1); corner(b, y1); s.tri(k, k + 1, k + 2); s.tri(k, k + 2, k + 3) }
      }
    })
    bay = door = 0; tag = o.colour; const sunk = Math.min(o.sunk ?? 0, 3) * 0.12
    if (bones) {
      const m = metal ? OF.metal : mansard || look.mansard ? OF.slate : OF.tiles, y = (t: number) => top + t * steep, up = Math.hypot(1, steep)
      for (const p of bones.slopes) {
        const e = p.edge * 2, g = (e + 2) % n, dx = out[g] - out[e], dz = out[g + 1] - out[e + 1], l = Math.hypot(dx, dz), u = (q: [number, number]) => (((q[0] - out[e]) * dx + (q[1] - out[e + 1]) * dz) / l + 2) * 100, v0 = (p.low + over) * up * 100, v1 = (p.high + over) * up * 100
        of = m; face(dz / l * steep, 1, -dx / l * steep)
        const near = (a: [number, number], b: [number, number]) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) < 0.02, k = put(p.b[0], y(p.low), p.b[1], u(p.b), v0); put(p.a[0], y(p.low), p.a[1], u(p.a), v0); put(p.d[0], y(p.high), p.d[1], u(p.d), v1)
        if (near(p.a, p.b)) continue
        if (near(p.c, p.d)) s.tri(k, k + 1, k + 2); else { put(p.c[0], y(p.high), p.c[1], u(p.c), v1); if (near(p.a, p.d)) s.tri(k, k + 1, k + 3); else { s.tri(k, k + 1, k + 2); s.tri(k, k + 2, k + 3) } }
      }
      for (const r of bones.tops) lid([r], o.lid - sunk, OF.level)
      s.to = s.near
      if (over > 0.2) band(moved(out, over), y(-over) - 0.13, y(-over), OF.wood, taken)
      // The roof of the ground floor goes on all round many houses with a tiled one.
    } else {
      lid(rings, o.lid - sunk, sloped && metal ? OF.metal : OF.level); s.to = s.near
      if (rim > 0.2) rings.forEach((r, k) => strip(moved(r, -0.16), top + rim, r, top + rim, OF.plain, k ? undefined : taken))
    }
    // --- what matters only from near; a little higher or lower than next door, where houses touch
    const own = (seed & 7) * 0.012
    if (!bones && look.shade && !shed && !hall) rings.forEach((r, k) => { const m = moved(r, 0.5), not = k ? undefined : taken, y = top + 0.03 + own; strip(r, y, m, y, OF.plain, not); band(m, y - 0.12, y, OF.plain, not) })
    if (look.shade && !shed && !hall && !tower && n <= 24) for (let f = 0; f < Math.min(floors, 5); f++) if (!bones || f + 1 < floors) { const y = foot + each * f + Math.min(2.32, each - 0.35) - own, m = moved(out, 0.42); strip(out, y + 0.05, m, y - 0.05, OF.plain, taken) }
    if (!bones && size > 28 && chance(seed, 10) < look.tank) {
      // A round tank of black plastic, as on every second roof, where there is room for it.
      const wx = out[front] + ex * 1.5 - ox * 1.5, wz = out[front + 1] + ez * 1.5 - oz * 1.5
      if (inside(out, wx, wz)) { const r = 0.52 + 0.14 * chance(seed, 11), y0 = top + 0.45; block(wx, wz, ex, ez, r * 0.8, r * 0.8, top, y0, OF.plain, false); round(wx, wz, r, y0, y0 + r * 1.9) }
    }
    const free = road ? Math.hypot(road.x - midX, road.z - midZ) - streets!.roads[road.road].width / 2 : 99
    if (shop && wide > 2.4 && look.shade && !tower && !taken(front)) {
      const d = Math.min(1.5, free - 0.2); if (d > 0.5) { const y = foot + Math.min(2.95, each - 0.1), a = 0.1, b = wide - 0.1, p = (t: number, q: number, v: number): P => [out[front] + ex * t + ox * q, v, out[front + 1] + ez * t + oz * q]; plate(p(b, d, y - 0.45), p(a, d, y - 0.45), p(a, 0.01, y), p(b, 0.01, y), OF.awning) }
    } else if (look.porch && !tower && !taken(front) && (h.kind === HOUSE.house || h.kind === HOUSE.public) && size > 34 && wide > 3.6 && free > 2.8 && chance(seed, 5) < look.porch) { const p = porchOf({ x: out[front], z: out[front + 1], ex, ez, wide, floor: h.floor, foot, each, free, seed, ground: high }); porches.push(p); porch(p) }
    s.to = s.main

    function lid(r: Ring[], y: number, m: number) {
      of = m; face(0, 1, 0); const t = flat(r); let k = s.n; const first = k
      for (const q of r) for (let i = 0; i < q.length; i += 2) k = put(q[i], y, q[i + 1], Math.round((q[i] - o.x) * 100), Math.round((q[i + 1] - o.z) * 100))
      for (let i = 0; i < t.length; i += 3) s.tri(first + t[i], first + t[i + 1], first + t[i + 2])
    }
    function round(x: number, z: number, r: number, y0: number, y1: number) {
      of = OF.tank; const sides = 9, k = s.n, y = [y0, y0 + (y1 - y0) * 0.8, y1], w = [r, r, r * 0.4]
      for (let l = 0; l < 3; l++) for (let i = 0; i <= sides; i++) { const a = (i / sides) * Math.PI * 2; face(Math.cos(a), l * 0.6, Math.sin(a)); put(x + Math.cos(a) * w[l], y[l], z + Math.sin(a) * w[l], i * 20, (y[l] - y0) * 100) }
      for (let l = 0; l < 2; l++) for (let i = 0; i < sides; i++) { const a = k + l * (sides + 1) + i, b = a + sides + 1; s.tri(a, b, a + 1); s.tri(a + 1, b, b + 1) }
      for (let i = 1; i + 1 < sides; i++) { const a = k + 2 * (sides + 1); s.tri(a, a + i + 1, a + i) }
    }
    function porch(o: Porch) {
      const { half, deep, foot, roof: y } = o, p = (t: number, q: number, v: number): P => { const [x, z] = onPorch(o, t, q); return [x, v, z] }
      const c = p(0, deep / 2, 0); block(c[0], c[2], ex, ez, half, deep / 2, o.low, foot, OF.floor)
      for (const [x, z] of postsOf(o)) block(x, z, ex, ez, POST, POST, foot, y - 0.02, OF.plain, false)
      for (const q of stepsOf(o)) block(q.x, q.z, ex, ez, STAIR.wide, STAIR.deep, foot - o.rise * (o.steps + 1) - 0.4, q.top, OF.floor)
      const w = half + 0.35, d = deep + 0.4
      if (bones) {
        const m = metal ? OF.metal : OF.tiles, rise = Math.min(0.85, d * 0.4), i = w - Math.min(w * 0.7, d * 0.8), e = y - 0.08
        plate(p(w, d, e), p(-w, d, e), p(-i, 0, e + rise), p(i, 0, e + rise), m)
        for (const g of [1, -1]) { of = m; const a = p(w * g, 0, e), b = p(w * g, d, e), t = p(i * g, 0, e + rise); face(ex * g * rise, w - i, ez * g * rise); const k = put(...a, 0, 0); put(...b, d * 100, 0); put(...t, 0, (w - i) * 105); if (g > 0) s.tri(k, k + 1, k + 2); else s.tri(k, k + 2, k + 1) }
        plate(p(w, d, e - 0.12), p(-w, d, e - 0.12), p(-w, d, e), p(w, d, e), OF.wood); plate(p(w, 0, e - 0.12), p(w, d, e - 0.12), p(w, d, e), p(w, 0, e), OF.wood); plate(p(-w, d, e - 0.12), p(-w, 0, e - 0.12), p(-w, 0, e), p(-w, d, e), OF.wood)
      } else { const q = p(0, d / 2, 0); block(q[0], q[2], ex, ez, w, d / 2, y, y + 0.14, OF.plain) }
    }
  }
}
