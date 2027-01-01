/** Shapes in plain arrays, for the workers: small packed meshes, outlines, roofs over any outline, and streets that can be asked for the nearest one. No DOM, no three.js but its triangulation. */
import { Earcut } from 'three/src/extras/Earcut.js'
import type { Pack, Road } from '../data/pack'

interface Mesh3 { shorts: Int16Array; bytes: Int8Array; index: Uint16Array | Uint32Array }
/** One mesh. Corners are whole numbers of `scale` metres around `at`: with 1 cm a block of 300 m fits into 16 bits, and neighbours that share a corner round it in the same way. */
export interface Part {
  at: [number, number, number]; scale: number
  shorts: Int16Array; bytes: Int8Array
  /** Triangles that are always drawn, and those that matter only from near. */
  index: Uint16Array | Uint32Array
  /** These have their own corners, for they are most of all, and only those near the camera go to the graphics card. */
  fine: Mesh3 | null
  /** Middle and radius in metres of the square. */
  ball: [number, number, number, number]
}
export const EMPTY = (): (Part | null)[] => Array.from({ length: 16 }, () => null)

class Numbers {
  list = new Uint32Array(3072); n = 0
  tri(a: number, b: number, c: number) {
    if (this.n + 3 > this.list.length) { const l = new Uint32Array(this.list.length * 2); l.set(this.list); this.list = l }
    this.list[this.n++] = a; this.list[this.n++] = b; this.list[this.n++] = c
  }
  done(corners: number) { return corners < 65536 ? Uint16Array.from(this.list.subarray(0, this.n)) : this.list.slice(0, this.n) }
}
/** Collects corners and triangles of one mesh. `wide` shorts and `thin` bytes a corner; the first three shorts are the place. */
export class Sheet {
  n = 0; main = new Numbers(); near = new Numbers(); to = this.main
  s: Int16Array; b: Int8Array
  private low = [1e9, 1e9, 1e9]; private high = [-1e9, -1e9, -1e9]
  constructor(readonly at: [number, number, number], readonly scale: number, readonly wide: number, readonly thin: number) { this.s = new Int16Array(1024 * wide); this.b = new Int8Array(1024 * thin) }
  /** Sets the place and gives the number of the corner. The rest is written by the caller, at n * wide and n * thin. */
  corner(x: number, y: number, z: number): number {
    const n = this.n++, i = n * this.wide
    if (i + this.wide > this.s.length) { const s = new Int16Array(this.s.length * 2); s.set(this.s); this.s = s; const b = new Int8Array(this.b.length * 2); b.set(this.b); this.b = b }
    const { low, high, at, scale, s } = this
    if (x < low[0]) low[0] = x; if (x > high[0]) high[0] = x; if (y < low[1]) low[1] = y; if (y > high[1]) high[1] = y; if (z < low[2]) low[2] = z; if (z > high[2]) high[2] = z
    s[i] = Math.round((x - at[0]) / scale); s[i + 1] = Math.round((y - at[1]) / scale); s[i + 2] = Math.round((z - at[2]) / scale)
    return n
  }
  tri(a: number, b: number, c: number) { this.to.tri(a, b, c) }
  /** Only the corners that these triangles use, in the order in which they were made. */
  private part(of: Numbers): Mesh3 {
    const { wide, thin } = this, to = new Int32Array(this.n).fill(-1), index = new Uint32Array(of.n); let n = 0
    if (of === this.main && !this.near.n) return { shorts: this.s.slice(0, this.n * wide), bytes: this.b.slice(0, this.n * thin), index: of.done(this.n) }
    for (let i = 0; i < of.n; i++) to[of.list[i]] = 0
    for (let c = 0; c < this.n; c++) if (!to[c]) to[c] = n++
    for (let i = 0; i < of.n; i++) index[i] = to[of.list[i]]
    const shorts = new Int16Array(n * wide), bytes = new Int8Array(n * thin)
    for (let c = 0; c < this.n; c++) { const k = to[c]; if (k < 0) continue; for (let i = 0; i < wide; i++) shorts[k * wide + i] = this.s[c * wide + i]; for (let i = 0; i < thin; i++) bytes[k * thin + i] = this.b[c * thin + i] }
    return { shorts, bytes, index: n < 65536 ? Uint16Array.from(index) : index }
  }
  done(): Part | null {
    if (!this.main.n && !this.near.n) return null
    const m = this.low.map((l, i) => (l + this.high[i]) / 2) as [number, number, number]
    return { at: this.at, scale: this.scale, ...this.part(this.main), fine: this.near.n ? this.part(this.near) : null, ball: [...m, Math.hypot(this.high[0] - m[0], this.high[1] - m[1], this.high[2] - m[2]) + 1] }
  }
}
/** A place for the middle of a mesh and a fineness, so that all of its corners fit into 16 bits. On whole centimetres, so that neighbours round alike. */
export function room(low: [number, number, number], high: [number, number, number]): { at: [number, number, number]; scale: number } {
  const at = low.map((l, i) => Math.round((l + high[i]) * 50) / 100) as [number, number, number]
  return { at, scale: 0.01 * Math.max(1, Math.ceil(Math.max(...high.map((h, i) => h - at[i])) / 325)) }
}
export const transfer = (parts: (Part | null)[]): Transferable[] => parts.flatMap((p) => p ? [p.shorts.buffer, p.bytes.buffer, p.index.buffer, ...(p.fine ? [p.fine.shorts.buffer, p.fine.bytes.buffer, p.fine.index.buffer] : [])] : []) as Transferable[]

/** A number from 0 to 1 that is always the same for the same seed. */
export function chance(seed: number, n: number): number { let h = Math.imul(seed ^ Math.imul(n + 1, 0x9e3779b1), 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 }

/** An outline in metres: x, z one after another. */
export type Ring = number[]
/** Twice the area; more than 0 when it runs clockwise on the map. */
export function turn(r: ArrayLike<number>): number { let a = 0; for (let i = 0, n = r.length; i < n; i += 2) { const j = (i + 2) % n; a += r[i] * r[j + 1] - r[j] * r[i + 1] } return a }
/** The outline without double points and without points on a straight line, clockwise for the outside and the other way for holes. */
export function tidy(r: ArrayLike<number>, side: number, hole = false): Ring {
  let p: Ring = []
  for (let i = 0; i < r.length; i += 2) { const x = r[i] * side, z = r[i + 1] * side, n = p.length; if (n && Math.abs(x - p[n - 2]) + Math.abs(z - p[n - 1]) < 0.08) continue; p.push(x, z) }
  while (p.length > 4 && Math.abs(p[0] - p[p.length - 2]) + Math.abs(p[1] - p[p.length - 1]) < 0.08) p.length -= 2
  for (let i = 0; i < p.length && p.length > 6;) {
    const n = p.length, a = (i + n - 2) % n, b = (i + 2) % n, ax = p[i] - p[a], az = p[i + 1] - p[a + 1], bx = p[b] - p[i], bz = p[b + 1] - p[i + 1]
    if (Math.abs(ax * bz - az * bx) < 0.02 * Math.hypot(ax, az) * Math.hypot(bx, bz)) p.splice(i, 2); else i += 2
  }
  if (p.length < 6) return []
  if (turn(p) > 0 === hole) { const q: Ring = []; for (let i = p.length - 2; i >= 0; i -= 2) q.push(p[i], p[i + 1]); p = q }
  return p
}
/** The outline moved to the outside by `far` metres (to the inside with less than 0), with straight corners. */
export function moved(r: Ring, far: number): Ring {
  const n = r.length, out: Ring = Array(n)
  for (let i = 0; i < n; i += 2) {
    const a = (i + n - 2) % n, b = (i + 2) % n
    let ax = r[i] - r[a], az = r[i + 1] - r[a + 1], bx = r[b] - r[i], bz = r[b + 1] - r[i + 1]
    const la = Math.hypot(ax, az) || 1, lb = Math.hypot(bx, bz) || 1; ax /= la; az /= la; bx /= lb; bz /= lb
    const c = Math.max(1 + ax * bx + az * bz, 0.35)
    out[i] = r[i] + ((az + bz) / c) * far; out[i + 1] = r[i + 1] - ((ax + bx) / c) * far
  }
  return out
}
export function inside(r: ArrayLike<number>, x: number, z: number): boolean {
  let is = false
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > z !== r[j + 1] > z && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) is = !is
  return is
}
/** Triangles of a level face with holes, as numbers of points over all rings, facing up. */
export function flat(rings: ArrayLike<number>[]): number[] {
  const all: number[] = [], holes: number[] = []
  rings.forEach((r, i) => { if (i) holes.push(all.length / 2); for (let k = 0; k < r.length; k++) all.push(r[k]) })
  const t = Earcut.triangulate(all, holes, 2)
  for (let i = 0; i < t.length; i += 3) {
    const [p, q, r] = [t[i] * 2, t[i + 1] * 2, t[i + 2] * 2]
    if ((all[q + 1] - all[p + 1]) * (all[r] - all[p]) - (all[q] - all[p]) * (all[r + 1] - all[p + 1]) < 0) { const k = t[i + 1]; t[i + 1] = t[i + 2]; t[i + 2] = k }
  }
  return t
}

/** One face of a roof: over edge `edge` of the outline, from a-b at `low` metres inside of it to c-d (over b and a) at `high` metres inside. */
export interface Slope { edge: number; a: [number, number]; b: [number, number]; c: [number, number]; d: [number, number]; low: number; high: number }
interface Vertex { x: number; z: number; /** The edges that come and go. */ i: number; o: number }
/**
 * The hips and ridges over any outline (its straight skeleton): all edges walk inwards at the same speed, and where they meet, a ridge is.
 * It begins `over` metres outside of the outline, and ends at `end` metres inside: what is left there comes back as level tops. Null when the outline is too wild.
 */
export function hips(ring: Ring, over: number, end = 1e9): { slopes: Slope[]; tops: Ring[]; deep: number } | null {
  const n = ring.length / 2, dx: number[] = [], dz: number[] = []
  if (n < 3 || n > 48) return null
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, x = ring[j * 2] - ring[i * 2], z = ring[j * 2 + 1] - ring[i * 2 + 1], l = Math.hypot(x, z); dx.push(x / l); dz.push(z / l) }
  // How a corner moves when both of its edges go one metre inwards, that is to (-dz, dx).
  const way = (v: Vertex): [number, number] | null => { const c = 1 + dx[v.i] * dx[v.o] + dz[v.i] * dz[v.o]; return c < 1e-3 ? null : [-(dz[v.i] + dz[v.o]) / c, (dx[v.i] + dx[v.o]) / c] }
  const first: Vertex[] = []
  for (let k = 0; k < n; k++) { const v = { x: ring[k * 2], z: ring[k * 2 + 1], i: (k + n - 1) % n, o: k }, w = way(v); if (!w || Math.hypot(...w) > 6) return null; v.x -= w[0] * over; v.z -= w[1] * over; first.push(v) }
  for (let k = 0; k < n; k++) { const a = first[k], b = first[(k + 1) % n]; if ((b.x - a.x) * dx[k] + (b.z - a.z) * dz[k] < 0.02) return over > 0 ? hips(ring, 0, end) : null }
  const slopes: Slope[] = [], tops: Ring[] = [], todo = [{ loop: first, t: -over }]; let guard = 0, deep = 0
  while (todo.length) {
    if (++guard > 160) return null
    const { loop, t } = todo.pop()!
    // Where two edges have met, they lie upon each other like the blades of scissors: cut that off.
    for (let k = 0; k < loop.length && loop.length > 2;) {
      const v = loop[k]; if (way(v)) { k++; continue }
      const p = loop[(k + loop.length - 1) % loop.length], q = loop[(k + 1) % loop.length]
      if (Math.hypot(p.x - v.x, p.z - v.z) > Math.hypot(q.x - v.x, q.z - v.z)) q.i = v.i; else p.o = v.o
      loop.splice(k, 1); k = 0
    }
    const m = loop.length; if (m < 3) continue
    const go = loop.map((v) => way(v)!)
    let step = end - t, split = -1, into = -1
    for (let k = 0; k < m; k++) { const a = loop[k], b = loop[(k + 1) % m], g = go[k], h = go[(k + 1) % m], long = (b.x - a.x) * dx[a.o] + (b.z - a.z) * dz[a.o], rate = (h[0] - g[0]) * dx[a.o] + (h[1] - g[1]) * dz[a.o]; if (rate < -1e-9) step = Math.min(step, Math.max(0, long / -rate)) }
    for (let k = 0; k < m; k++) {
      const v = loop[k]; if (dx[v.i] * dz[v.o] - dz[v.i] * dx[v.o] > -1e-6) continue
      for (let e = 0; e < m; e++) {
        const f = (e + 1) % m; if (e === k || f === k) continue
        const a = loop[e], b = loop[f], nx = -dz[a.o], nz = dx[a.o], far = (v.x - a.x) * nx + (v.z - a.z) * nz, rate = 1 - (go[k][0] * nx + go[k][1] * nz)
        if (rate < 1e-6 || far < -1e-4) continue
        const s = Math.max(0, far / rate); if (s >= step - 1e-6) continue
        const x = v.x + go[k][0] * s, z = v.z + go[k][1] * s, from = (x - a.x - go[e][0] * s) * dx[a.o] + (z - a.z - go[e][1] * s) * dz[a.o], left = (b.x + go[f][0] * s - x) * dx[a.o] + (b.z + go[f][1] * s - z) * dz[a.o]
        if (from > -1e-4 && left > -1e-4) { step = s; split = k; into = e }
      }
    }
    if (!Number.isFinite(step)) return null
    const next = loop.map((v, k) => ({ ...v, x: v.x + go[k][0] * step, z: v.z + go[k][1] * step }))
    if (step > 1e-4) for (let k = 0; k < m; k++) { const l = (k + 1) % m; slopes.push({ edge: loop[k].o, a: [loop[k].x, loop[k].z], b: [loop[l].x, loop[l].z], c: [next[l].x, next[l].z], d: [next[k].x, next[k].z], low: t, high: t + step }) }
    deep = Math.max(deep, t + step)
    if (t + step >= end - 1e-6) { tops.push(next.flatMap((v) => [v.x, v.z])); continue }
    if (split >= 0) {
      const v = next[split], one: Vertex[] = [{ x: v.x, z: v.z, i: v.i, o: next[into].o }], two: Vertex[] = [{ x: v.x, z: v.z, i: next[into].o, o: v.o }]
      for (let k = (into + 1) % m; k !== split; k = (k + 1) % m) one.push({ ...next[k] })
      for (let k = (split + 1) % m; ; k = (k + 1) % m) { two.push({ ...next[k] }); if (k === into) break }
      todo.push({ loop: one, t: t + step }, { loop: two, t: t + step }); continue
    }
    const left: Vertex[] = []
    for (const v of next) { const p = left[left.length - 1]; if (p && Math.hypot(p.x - v.x, p.z - v.z) < 2e-3) p.o = v.o; else left.push(v) }
    if (left.length > 1) { const p = left[left.length - 1], v = left[0]; if (Math.hypot(p.x - v.x, p.z - v.z) < 2e-3) { v.i = p.i; left.pop() } }
    if (left.length === m) return null
    todo.push({ loop: left, t: t + step })
  }
  // Seen from above, all faces together are as large as the outline, or something went wrong.
  let area = 0; for (const s of slopes) area += turn([...s.a, ...s.b, ...s.c, ...s.d]); for (const r of tops) area += turn(r)
  const want = turn(over ? moved(ring, over) : ring); return Math.abs(area - want) < 0.04 * want + 0.5 ? { slopes, tops, deep } : null
}

/** Pieces of streets on a grid, so that the nearest one is found at once. */
export class Streets {
  private cells = new Map<number, number[]>(); private lines: number[] = []; readonly roads: Road[] = []
  constructor(pack: Pack, side: number, private cell = 40, wanted: (r: Road) => boolean = () => true) {
    for (const r of pack.roads()) {
      if (!wanted(r)) continue
      const own = this.roads.push(r) - 1
      for (let i = 3; i < r.points.length; i += 3) {
        const ax = r.points[i - 3] * side, az = r.points[i - 1] * side, bx = r.points[i] * side, bz = r.points[i + 2] * side, k = this.lines.length
        this.lines.push(ax, r.points[i - 2], az, bx, r.points[i + 1], bz, own)
        const [x0, x1, z0, z1] = [Math.min(ax, bx), Math.max(ax, bx), Math.min(az, bz), Math.max(az, bz)].map((v) => Math.floor(v / cell))
        for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { const c = x * 4096 + z, l = this.cells.get(c); if (l) l.push(k); else this.cells.set(c, [k]) }
      }
    }
  }
  /** The nearest point of a street that is not farther than `far` from its edge: place, height, metres to the edge, and which one. */
  nearest(x: number, z: number, far: number, but = -1): { x: number; y: number; z: number; far: number; road: number } | null {
    const c = this.cell, reach = Math.min(Math.ceil((far + 6) / c), 3), cx = Math.floor(x / c), cz = Math.floor(z / c), l = this.lines; let best = null, least = far
    for (let i = cx - reach; i <= cx + reach; i++) for (let j = cz - reach; j <= cz + reach; j++) for (const k of this.cells.get(i * 4096 + j) ?? []) {
      if (l[k + 6] === but) continue
      const dx = l[k + 3] - l[k], dz = l[k + 5] - l[k + 2], t = Math.min(1, Math.max(0, ((x - l[k]) * dx + (z - l[k + 2]) * dz) / (dx * dx + dz * dz || 1))), px = l[k] + dx * t, pz = l[k + 2] + dz * t
      const d = Math.hypot(px - x, pz - z) - this.roads[l[k + 6]].width / 2
      if (d < least) { least = d; best = { x: px, y: l[k + 1] + (l[k + 4] - l[k + 1]) * t, z: pz, far: d, road: l[k + 6] } }
    }
    return best
  }
}
