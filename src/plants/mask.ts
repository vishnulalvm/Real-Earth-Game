/**
 * Where nothing may grow: roads, houses and water, painted once into a field of small cells from their true lines. Asking it costs nothing afterwards,
 * so it serves thousands of trees and every tuft of grass. Paths are painted narrower: grass grows close to them.
 */
import { ROAD, WATER, type Pack } from '../data/pack'

/** What a cell holds, the highest that is near: nothing; too near for a wide tree; too near for any trunk; no grass either. */
export const FREE = 0, NARROW = 1, NO_TREE = 2, NOTHING = 3
/** Metres kept free: beside a road, at a wall and at the water for trunks, and beside a wall for wide crowns. */
export const KEEP = { road: 1, house: 1.5, water: 0.8, crown: 4 }

/** Adds a bit to all cells whose middle is nearer than `r` to a line. */
function mark(cells: Uint8Array, n: number, cell: number, ax: number, az: number, bx: number, bz: number, r: number, bit: number) {
  const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - r) / cell)), i1 = Math.min(n - 1, Math.floor((Math.max(ax, bx) + r) / cell)), j0 = Math.max(0, Math.floor((Math.min(az, bz) - r) / cell)), j1 = Math.min(n - 1, Math.floor((Math.max(az, bz) + r) / cell))
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1e-9, long = Math.sqrt(l2), rr = r * r
  for (let j = j0; j <= j1; j++) {
    const z = (j + 0.5) * cell - az; let from = i0, to = i1
    // on a slanting line only the cells beside it, not its whole box
    if (Math.abs(dz) > 1e-6) { const mid = ax + (z * dx) / dz, w = (r * long) / Math.abs(dz); from = Math.max(i0, Math.floor((mid - w) / cell) - 1); to = Math.min(i1, Math.ceil((mid + w) / cell) + 1) }
    for (let i = from; i <= to; i++) {
      const k = j * n + i; if (cells[k] & bit) continue
      const x = (i + 0.5) * cell - ax, t = Math.min(1, Math.max(0, (x * dx + z * dz) / l2)), ex = x - t * dx, ez = z - t * dz; if (ex * ex + ez * ez <= rr) cells[k] |= bit
    }
  }
}

/** What is close to a place, in cells of 4 m: people plant around their houses, along roads and along canals. */
export const BY_HOUSE = 1, BY_ROAD = 2, BY_WATER = 4
export function nearThings(pack: Pack, side: number): { n: number; cells: Uint8Array } {
  const n = Math.ceil(side / 4), cell = side / n, cells = new Uint8Array(n * n), line = (p: Float32Array, r: number, bit: number) => { for (let i = 0; i + 3 < p.length; i += 3) mark(cells, n, cell, p[i] * side, p[i + 2] * side, p[i + 3] * side, p[i + 5] * side, r, bit) }
  for (const r of pack.roads()) if (r.kind !== ROAD.rail && r.kind !== ROAD.path) line(r.points, r.width / 2 + 6, BY_ROAD)
  for (const w of pack.waters()) if (w.kind !== WATER.sea && w.kind !== WATER.wetField) for (const g of w.rings) line(w.line ? g : close(g, 3), w.width / 2 + 6, BY_WATER)
  for (const h of pack.houses()) { const g = h.rings[0]; for (let i = 0; i < g.length; i += 2) { const k = (i + 2) % g.length; mark(cells, n, cell, g[i] * side, g[i + 1] * side, g[k] * side, g[k + 1] * side, 14, BY_HOUSE) } }
  return { n, cells }
}

export class Mask {
  readonly n: number
  readonly cells: Uint8Array
  /** Covers a part of the square: `w` metres from x0, z0. `cell`: about how wide a cell is. */
  constructor(pack: Pack, side: number, private x0 = 0, private z0 = 0, w = side, cell = 1) {
    this.n = Math.ceil(w / cell); this.cell = w / this.n; this.cells = new Uint8Array(this.n * this.n)
    const slack = this.cell * 0.71, line = (p: Float32Array, each: number, half: number, keep: number) => {
      for (let i = 0; i + each < p.length; i += each) { const a = p[i] * side, b = p[i + each - 1] * side, c = p[i + each] * side, d = p[i + 2 * each - 1] * side; this.stroke(a, b, c, d, 0, half + keep + slack, half + slack * 0.6) }
    }
    for (const r of pack.roads()) line(r.points, 3, r.width / 2, r.kind === ROAD.path ? 0.6 : KEEP.road)
    for (const w of pack.waters()) {
      if (w.line) { line(w.rings[0], 3, w.width / 2, KEEP.water); continue }
      if (w.kind === WATER.wetField) continue
      this.fill(w.rings, side, 3, NOTHING); for (const g of w.rings) line(close(g, 3), 3, 0, KEEP.water)
    }
    for (const h of pack.houses()) {
      const g = h.rings[0]; let [a, b, c, d] = [1e9, 1e9, -1e9, -1e9]; for (let i = 0; i < g.length; i += 2) { a = Math.min(a, g[i]); b = Math.min(b, g[i + 1]); c = Math.max(c, g[i]); d = Math.max(d, g[i + 1]) }
      if (c * side + 6 < x0 || d * side + 6 < z0 || a * side - 6 > x0 + w || b * side - 6 > z0 + w) continue
      const outline = close(g, 2)
      for (let i = 0; i + 2 < outline.length; i += 2) { const [p, q, r, s] = [outline[i] * side, outline[i + 1] * side, outline[i + 2] * side, outline[i + 3] * side]; this.stroke(p, q, r, s, KEEP.crown + slack, KEEP.house + slack, 0.2 + slack) }
      this.fill([g], side, 2, NOTHING)
    }
  }
  readonly cell: number
  at(x: number, z: number): number { const i = ((x - this.x0) / this.cell) | 0, j = ((z - this.z0) / this.cell) | 0; return i < 0 || j < 0 || i >= this.n || j >= this.n ? FREE : this.cells[j * this.n + i] }
  /** A line with up to three borders at once: nearer than `narrow` no wide tree, nearer than `tree` no trunk, nearer than `all` nothing. */
  private stroke(ax: number, az: number, bx: number, bz: number, narrow: number, tree: number, all: number) {
    const { n, cell, cells } = this, r = Math.max(narrow, tree); ax -= this.x0; bx -= this.x0; az -= this.z0; bz -= this.z0
    const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - r) / cell)), i1 = Math.min(n - 1, Math.floor((Math.max(ax, bx) + r) / cell)), j0 = Math.max(0, Math.floor((Math.min(az, bz) - r) / cell)), j1 = Math.min(n - 1, Math.floor((Math.max(az, bz) + r) / cell)); if (i1 < i0 || j1 < j0) return
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1e-9, wide = Math.abs(dz) > 1e-6 ? (r * Math.sqrt(l2)) / Math.abs(dz) : 1e9, n2 = narrow * narrow, t2 = tree * tree, a2 = all * all, tx = dx / l2, tz = dz / l2
    for (let j = j0; j <= j1; j++) {
      const z = (j + 0.5) * cell - az; let from = i0, to = i1
      // on a slanting line only the cells beside it, not its whole box
      if (wide < 1e9) { const mid = ax + (z * dx) / dz; from = Math.max(i0, Math.floor((mid - wide) / cell) - 1); to = Math.min(i1, Math.ceil((mid + wide) / cell) + 1) }
      for (let i = from, k = j * n + from; i <= to; i++, k++) {
        const had = cells[k]; if (had === NOTHING) continue
        const x = (i + 0.5) * cell - ax, q = x * tx + z * tz, t = q < 0 ? 0 : q > 1 ? 1 : q, ex = x - t * dx, ez = z - t * dz, d = ex * ex + ez * ez, v = d <= a2 ? NOTHING : d <= t2 ? NO_TREE : d <= n2 ? NARROW : FREE; if (v > had) cells[k] = v
      }
    }
  }
  /** The inside of an area with holes, row by row. */
  private fill(rings: Float32Array[], side: number, each: number, value: number) {
    const { n, cell, cells } = this; let lo = n, hi = -1
    for (const g of rings) for (let i = 0; i < g.length; i += each) { const j = (g[i + each - 1] * side - this.z0) / cell; lo = Math.min(lo, Math.floor(j)); hi = Math.max(hi, Math.ceil(j)) }
    lo = Math.max(0, lo); hi = Math.min(n - 1, hi); if (hi < lo) return
    const cuts: number[][] = Array.from({ length: hi - lo + 1 }, () => [])
    for (const g of rings) for (let i = 0; i < g.length; i += each) {
      const k = (i + each) % g.length, ax = (g[i] * side - this.x0) / cell, az = (g[i + each - 1] * side - this.z0) / cell, bx = (g[k] * side - this.x0) / cell, bz = (g[k + each - 1] * side - this.z0) / cell
      if (az === bz) continue
      for (let j = Math.max(lo, Math.ceil(Math.min(az, bz) - 0.5)); j <= Math.min(hi, Math.ceil(Math.max(az, bz) - 0.5) - 1); j++) cuts[j - lo].push(ax + ((j + 0.5 - az) / (bz - az)) * (bx - ax))
    }
    cuts.forEach((c, k) => { c.sort((a, b) => a - b); for (let q = 0; q + 1 < c.length; q += 2) { const a = Math.max(0, Math.ceil(c[q] - 0.5)), b = Math.min(n - 1, Math.floor(c[q + 1] - 0.5)); if (b >= a) cells.fill(value, (k + lo) * n + a, (k + lo) * n + b + 1) } })
  }
}
function close(g: Float32Array, each: number): Float32Array { const out = new Float32Array(g.length + each); out.set(g); out.set(g.subarray(0, each), g.length); return out }
