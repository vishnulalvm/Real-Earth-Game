/** Where birds may stand: not in houses, on roads, under water, on steep slopes or in trees. And what is around: a town, a few houses, wet fields, water, the sea. All of it comes from the packages of the near squares. */
import { COVER, HOUSE, ROAD, WATER } from '../data/pack'
import { flat, tidy } from '../built/shape'
import type { Ground, Piece } from '../world/parts'

/** Metres around the visitor for which it is known. */
export const KNOWN = 150
/** What is around a spot. The numbers of houses are those within 60 m. */
export interface Around { houses: number; shops: number; /** Metres to the nearest wall. */ wall: number; cover: number; rice: boolean; /** Metres to fresh water, and to the sea. */ water: number; sea: number }
export interface Where {
  /** Reads what is near. Cheap as long as nobody went on: at most one square in a call. */
  look: (x: number, z: number) => void
  /** True when all squares around are read. */
  ready: () => boolean
  /** Forget all: the zero point moved. */
  clear: () => void
  around: (x: number, z: number, out: Around) => Around
  /** The top of the house at this place, or -Infinity. `more`: metres around it that count too. */
  house: (x: number, z: number, more: number) => number
  /** The highest top of all houses in the box around a line, or -Infinity: how high a flight must be. It also knows houses far away. */
  over: (x0: number, z0: number, x1: number, z1: number, more: number) => number
  /** On a road or a track, or less than `more` metres beside it. Paths do not count. */
  road: (x: number, z: number, more: number) => boolean
  /** The height of the water at this place, or null. */
  water: (x: number, z: number) => number | null
  /** A bird can stand here, or swim here. */
  free: (x: number, z: number) => boolean; afloat: (x: number, z: number) => boolean
  /** The sea is in one of the squares that are there: gulls come this far. */
  coast: () => boolean
}

/** Corners x, z in metres of the square, their heights, and three numbers of corners for each triangle. Empty: level. */
interface Surface { points: number[]; y: number[]; corners: number[] }
interface Known { piece: Piece; x: number; z: number; /** least x, least z, most x, most z, top, kind: metres of the square. */ houses: Float32Array; rings: (Float32Array | null)[] }
/** Point in a ring of `each` numbers a point: x first, z last. */
const inside = (r: Float32Array, x: number, z: number, each = 3) => { let hit = false; const q = each - 1; for (let i = 0, j = r.length - each; i < r.length; j = i, i += each) if (r[i + q]! > z !== r[j + q]! > z && x < ((r[j]! - r[i]!) * (z - r[i + q]!)) / (r[j + q]! - r[i + q]!) + r[i]!) hit = !hit; return hit }
/** Many houses close together: a town with streets. In the south people live close together in villages, too. */
export const isTown = (a: Around, lat: number): boolean => a.houses >= (Math.abs(lat) < 36 ? 46 : 20) || (a.shops > 3 && a.houses > 10)
export const isVillage = (a: Around, lat: number): boolean => a.houses >= 1.5 && !isTown(a, lat)

export function createWhere(ground: Pick<Ground, 'frame' | 'height' | 'pieces' | 'trunks'>): Where {
  const known = new Map<string, Known>(), side = ground.frame.side
  // lists of what is near, in metres near zero. They are filled again and again, and grow only until the largest is reached
  const box: number[] = [], outline: (Float32Array | null)[] = [], boxX: number[] = [], boxZ: number[] = [], way: number[] = [], wet: { ring: Float32Array; holes: Float32Array[]; line: boolean; half: number; level: number; kind: number; x: number; z: number; x0: number; z0: number; x1: number; z1: number }[] = []
  const shores = new Map<string, boolean>(); let sea = false
  let boxes = 0, ways = 0, wets = 0, atX = Infinity, atZ = 0, whole = false
  const HOUSE_ = 6, WAY = 5

  const read = (piece: Piece): Known => {
    const list = piece.pack.houses(), houses = new Float32Array(list.length * HOUSE_)
    list.forEach((h, i) => {
      let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; const r = h.rings[0]; if (r) for (let k = 0; k < r.length; k += 2) { const x = r[k]! * side, z = r[k + 1]! * side; a = Math.min(a, x); b = Math.min(b, z); c = Math.max(c, x); d = Math.max(d, z) }
      houses.set([a, b, c, d, h.floor + h.height + (h.roof ? 2.5 : 0.6), h.kind], i * HOUSE_)
    })
    return { piece, x: piece.x, z: piece.z, houses, rings: list.map((h) => h.rings[0] ?? null) }
  }
  /** Metres from a point to a line of x, y, z shares, and its height there. */
  let lineY = 0
  const toLine = (r: Float32Array, px: number, pz: number, x: number, z: number) => {
    let best = Infinity
    for (let i = 0; i + 5 < r.length; i += 3) { const ax = px + r[i]! * side, az = pz + r[i + 2]! * side, dx = (r[i + 3]! - r[i]!) * side, dz = (r[i + 5]! - r[i + 2]!) * side, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), d = (ax + dx * t - x) ** 2 + (az + dz * t - z) ** 2; if (d < best) { best = d; lineY = r[i + 1]! + (r[i + 4]! - r[i + 1]!) * t } }
    return Math.sqrt(best)
  }
  const at = (x: number, z: number): Known | null => { for (const k of known.values()) if (x >= k.x && z >= k.z && x < k.x + side && z < k.z + side) return k; return null }
  const cover = (x: number, z: number) => { const k = at(x, z), c = k?.piece.pack.cover(); return k && c ? c.cells[Math.min(c.n - 1, Math.floor(((z - k.z) / side) * c.n)) * c.n + Math.min(c.n - 1, Math.floor(((x - k.x) / side) * c.n))]! : COVER.unknown }
  const collect = (x: number, z: number) => {
    boxes = ways = wets = 0; const R = KNOWN
    for (const k of known.values()) {
      if (x < k.x - R || z < k.z - R || x > k.x + side + R || z > k.z + side + R) continue
      const h = k.houses, lx = x - k.x, lz = z - k.z
      for (let i = 0; i < h.length; i += HOUSE_) if (h[i]! < lx + R && h[i + 2]! > lx - R && h[i + 1]! < lz + R && h[i + 3]! > lz - R) { outline[boxes] = k.rings[i / HOUSE_]!; boxX[boxes] = k.x; boxZ[boxes] = k.z; const o = boxes++ * HOUSE_; box[o] = h[i]! + k.x; box[o + 1] = h[i + 1]! + k.z; box[o + 2] = h[i + 2]! + k.x; box[o + 3] = h[i + 3]! + k.z; box[o + 4] = h[i + 4]!; box[o + 5] = h[i + 5]! }
      for (const road of k.piece.pack.roads()) {
        if (road.kind === ROAD.path) continue; const p = road.points, half = (road.kind === ROAD.rail ? 1.7 : road.width / 2)
        for (let i = 0; i + 5 < p.length; i += 3) { const ax = p[i]! * side, az = p[i + 2]! * side, bx = p[i + 3]! * side, bz = p[i + 5]! * side; if (Math.min(ax, bx) > lx + R || Math.max(ax, bx) < lx - R || Math.min(az, bz) > lz + R || Math.max(az, bz) < lz - R) continue; const o = ways++ * WAY; way[o] = ax + k.x; way[o + 1] = az + k.z; way[o + 2] = bx + k.x; way[o + 3] = bz + k.z; way[o + 4] = half }
      }
      for (const w of k.piece.pack.waters()) {
        const r = w.rings[0]; if (!r) continue; let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (let i = 0; i < r.length; i += 3) { a = Math.min(a, r[i]!); b = Math.min(b, r[i + 2]!); c = Math.max(c, r[i]!); d = Math.max(d, r[i + 2]!) }
        if (a * side > lx + R || c * side < lx - R || b * side > lz + R || d * side < lz - R) continue
        const o = (wet[wets++] ??= { ring: r, holes: [], line: false, half: 0, level: 0, kind: 0, x: 0, z: 0, x0: 0, z0: 0, x1: 0, z1: 0 }); o.ring = r; o.holes = w.rings; o.line = w.line; o.half = w.width / 2; o.level = w.level; o.kind = w.kind; o.x = k.x; o.z = k.z; o.x0 = a * side + k.x - o.half; o.z0 = b * side + k.z - o.half; o.x1 = c * side + k.x + o.half; o.z1 = d * side + k.z + o.half
      }
    }
  }
  const wetAt = (o: (typeof wet)[number], x: number, z: number): number | null => {
    if (x < o.x0 || x > o.x1 || z < o.z0 || z > o.z1) return null
    if (o.line) return toLine(o.ring, o.x, o.z, x, z) < o.half ? lineY : null
    const u = (x - o.x) / side, v = (z - o.z) / side; if (!inside(o.ring, u, v)) return null
    for (let i = 1; i < o.holes.length; i++) if (inside(o.holes[i]!, u, v)) return null
    return o.level
  }
  /** The surface as `built/water.build.ts` draws it: between the corners of its shore, which are not all at one height. Made once for each water on which a bird swims. */
  const surfaces = new WeakMap<Float32Array, Surface>(); let steep = 0
  const surfaceOf = (o: (typeof wet)[number]): Surface => {
    const known = surfaces.get(o.ring); if (known) return known
    let least = Infinity, most = -Infinity; for (const r of o.holes) for (let i = 1; i < r.length; i += 3) { least = Math.min(least, r[i]!); most = Math.max(most, r[i]!) }
    const made: Surface = { points: [], y: [], corners: [] }; surfaces.set(o.ring, made); if (most - least < 0.01 && Math.abs(most - o.level) < 0.01) return made
    const rings = o.holes.map((r, i) => { const xz: number[] = []; for (let k = 0; k < r.length; k += 3) xz.push(r[k]!, r[k + 2]!); return { r, flat: tidy(xz, side, i > 0) } }).filter((q) => q.flat.length); if (rings[0]?.r !== o.ring) return made
    made.points = rings.flatMap((q) => q.flat); made.corners = flat(rings.map((q) => q.flat))
    for (let i = 0; i < made.points.length; i += 2) { let best = Infinity, y = o.level; for (const { r } of rings) for (let k = 0; k < r.length; k += 3) { const d = (r[k]! * side - made.points[i]!) ** 2 + (r[k + 2]! * side - made.points[i + 1]!) ** 2; if (d < best) { best = d; y = r[k + 1]! } } made.y.push(y) }
    return made
  }
  const surface = (o: (typeof wet)[number], x: number, z: number, level: number) => {
    steep = 0; if (o.line) return level; const { points: p, y, corners: t } = surfaceOf(o), px = x - o.x, pz = z - o.z
    for (let i = 0; i < t.length; i += 3) {
      const a = t[i]!, b = t[i + 1]!, c = t[i + 2]!, cx = p[c * 2]!, cz = p[c * 2 + 1]!, ax = p[a * 2]! - cx, az = p[a * 2 + 1]! - cz, bx = p[b * 2]! - cx, bz = p[b * 2 + 1]! - cz, d = ax * bz - az * bx; if (Math.abs(d) < 1e-6) continue
      const u = ((px - cx) * bz - (pz - cz) * bx) / d, v = (ax * (pz - cz) - az * (px - cx)) / d; if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue
      const ya = y[a]! - y[c]!, yb = y[b]! - y[c]!; steep = Math.hypot((ya * bz - yb * az) / d, (yb * ax - ya * bx) / d); return y[c]! + ya * u + yb * v
    }
    return level
  }
  const water: Where['water'] = (x, z) => { for (let i = 0; i < wets; i++) { const o = wet[i]!; if (o.kind === WATER.wetField) continue; const y = wetAt(o, x, z); if (y !== null) return surface(o, x, z, y) } return null }
  /** Inside the walls of a house, or nearer to them than `more`. Courtyards and the corners of the box around it do not count. */
  const walls = (i: number, x: number, z: number, more: number) => {
    const r = outline[i]; if (!r) return true; const u = x - boxX[i]!, v = z - boxZ[i]!; if (inside(r, u / side, v / side, 2)) return true
    for (let k = 0, j = r.length - 2; k < r.length; j = k, k += 2) { const ax = r[j]! * side, az = r[j + 1]! * side, dx = r[k]! * side - ax, dz = r[k + 1]! * side - az, t = Math.min(1, Math.max(0, ((u - ax) * dx + (v - az) * dz) / (dx * dx + dz * dz || 1))); if ((ax + dx * t - u) ** 2 + (az + dz * t - v) ** 2 < more * more) return true }
    return false
  }
  const broad = (x: number, z: number) => { for (let i = 0; i < wets; i++) { const o = wet[i]!; if (o.kind !== WATER.wetField && o.kind !== WATER.stream && (!o.line || o.half > 2.5) && wetAt(o, x, z) !== null) return true } return false }
  const house: Where['house'] = (x, z, more) => { let top = -Infinity; for (let i = 0; i < boxes; i++) { const o = i * HOUSE_; if (x > box[o]! - more && z > box[o + 1]! - more && x < box[o + 2]! + more && z < box[o + 3]! + more && box[o + 4]! > top && walls(i, x, z, more)) top = box[o + 4]! } return top }
  const over: Where['over'] = (x0, z0, x1, z1, more) => {
    const dx = x1 - x0, dz = z1 - z0, long = dx * dx + dz * dz || 1; let top = -Infinity
    for (const k of known.values()) for (let i = 0, h = k.houses; i < h.length; i += HOUSE_) {
      if (h[i + 4]! <= top) continue; const x = k.x + (h[i]! + h[i + 2]!) / 2, z = k.z + (h[i + 1]! + h[i + 3]!) / 2, far = more + Math.hypot(h[i + 2]! - h[i]!, h[i + 3]! - h[i + 1]!) / 2, t = Math.min(1, Math.max(0, ((x - x0) * dx + (z - z0) * dz) / long)); if ((x0 + dx * t - x) ** 2 + (z0 + dz * t - z) ** 2 < far * far) top = h[i + 4]!
    }
    return top
  }
  const road: Where['road'] = (x, z, more) => { for (let i = 0; i < ways; i++) { const o = i * WAY, ax = way[o]!, az = way[o + 1]!, dx = way[o + 2]! - ax, dz = way[o + 3]! - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); if ((ax + dx * t - x) ** 2 + (az + dz * t - z) ** 2 < (way[o + 4]! + more) ** 2) return true } return false }
  return {
    ready: () => whole, coast: () => sea, house, over, road, water,
    clear: () => { known.clear(); atX = Infinity; whole = false; boxes = ways = wets = 0 },
    look: (x, z) => {
      const moved = Math.abs(x - atX) + Math.abs(z - atZ) > 25; let news = false, missing = false
      for (const p of ground.pieces()) {
        if (x < p.x - KNOWN || z < p.z - KNOWN || x > p.x + side + KNOWN || z > p.z + side + KNOWN) continue
        const key = `${p.tile.x}/${p.tile.y}`, k = known.get(key); if (k && k.piece.version === p.version && k.x === p.x && k.z === p.z) continue
        if (news) { missing = true; continue } known.set(key, read(p)); news = true
      }
      whole = !missing && known.size > 0
      // one more square in a call: does it touch the sea?
      if (!news) for (const p of ground.pieces()) { const key = `${p.tile.x}/${p.tile.y}`; if (shores.has(key)) continue; if (shores.size > 60) { shores.clear(); sea = false } const is = p.pack.waters().some((w) => w.kind === WATER.sea); shores.set(key, is); sea ||= is; break }
      if (news || moved) { atX = x; atZ = z; collect(x, z); if (known.size > 16) for (const [key, k] of known) if (Math.abs(k.x + side / 2 - x) > side * 2 || Math.abs(k.z + side / 2 - z) > side * 2) known.delete(key) }
    },
    around: (x, z, out) => {
      out.houses = out.shops = 0; out.wall = out.water = out.sea = Infinity; out.cover = cover(x, z); out.rice = out.cover === COVER.rice
      for (let i = 0; i < boxes; i++) {
        const o = i * HOUSE_, dx = Math.max(box[o]! - x, 0, x - box[o + 2]!), dz = Math.max(box[o + 1]! - z, 0, z - box[o + 3]!), d = Math.hypot(dx, dz); if (d > 60) continue
        // a large house counts like several small ones
        const kind = box[o + 5]!; if (kind !== HOUSE.shed) out.houses += Math.min(12, Math.max(1, ((box[o + 2]! - box[o]!) * (box[o + 3]! - box[o + 1]!)) / 260)); if (kind === HOUSE.shop) out.shops++; out.wall = Math.min(out.wall, d)
      }
      for (let i = 0; i < wets; i++) {
        const o = wet[i]!; if (o.kind === WATER.wetField) { out.rice ||= wetAt(o, x, z) !== null; continue } if (x < o.x0 - 60 || x > o.x1 + 60 || z < o.z0 - 60 || z > o.z1 + 60) continue
        const d = wetAt(o, x, z) !== null ? 0 : Math.max(0, toLine(o.ring, o.x, o.z, x, z) - (o.line ? o.half : 0)); if (o.kind === WATER.sea) out.sea = Math.min(out.sea, d); else out.water = Math.min(out.water, d)
      }
      return out
    },
    // only where water is seen: the land under it is lower, it is no brook, and it does not run down a slope
    afloat: (x, z) => { const y = water(x, z), g = ground.height(x, z); return y !== null && steep < 0.02 && g !== null && g < y - 0.03 && broad(x, z) && house(x, z, 0.5) === -Infinity && !road(x, z, 0.5) },
    free: (x, z) => {
      const y = ground.height(x, z); if (y === null || !at(x, z)) return false
      const a = ground.height(x + 0.7, z), b = ground.height(x, z + 0.7); if (a === null || b === null || Math.hypot(a - y, b - y) > 0.33) return false
      if (cover(x, z) === COVER.water || house(x, z, 0.6) > -Infinity || road(x, z, 0.5) || water(x, z) !== null) return false
      return !(ground.trunks?.(x, z, 0.7).length)
    },
  }
}
