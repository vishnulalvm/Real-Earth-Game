/** Finds the land for the farm: a flat field, a yard beside it, a market on a larger road, and the way there. Pure: the same land always gives the same places. Metres near zero. */
import { COVER, ROAD, WATER, heightIn, type Pack } from '../data/pack'
import type { Piece } from '../world/parts'

export interface Spot { x: number; z: number }
/** A piece of land that is turned: `turn` is the angle of its long side, from east to south. `y` is the mean height, `up` how much it rises over a metre to the east and to the south. */
export interface Plot extends Spot { turn: number; long: number; wide: number; y: number; up: [number, number] }
export interface Found {
  field: Plot; yard: Plot
  /** On the wall of the field; `out` points away from the field. */
  gate: Spot & { out: Spot }
  /** Beside the way from the yard to the field, and where it looks to. */
  board: Spot & { to: Spot }
  /** The edge of the road at the market, and the direction away from the road. */
  market: Spot & { out: Spot }
  /** From the yard along the roads to the market, and its length. */
  way: Spot[]; metres: number
}
export const FIELD = { long: 50, wide: 40 }, YARD = 8
/** Metres kept free: between the field and a road, a house, water. The yard may be nearer. */
const KEEP = { road: 5, house: 7, water: 4 }, NEAR_YARD = 0.35
const REACH = 700, STEP = 10, CELL = 40

interface Line { ax: number; az: number; bx: number; bz: number; half: number; keep: number; road: number }
const inside = (r: Float32Array, u: number, v: number) => { let hit = false; for (let i = 0, j = r.length - 3; i < r.length; j = i, i += 3) if (r[i + 2] > v !== r[j + 2] > v && u < ((r[j] - r[i]) * (v - r[i + 2])) / (r[j + 2] - r[i + 2]) + r[i]) hit = !hit; return hit }
/** Things in cells, so that only what is near has to be asked. */
class Cells<T> {
  private cells = new Map<number, T[]>()
  constructor(private size: number) {}
  private key(i: number, j: number) { return (i + 32768) * 65536 + j + 32768 }
  add(it: T, x0: number, z0: number, x1: number, z1: number) { for (let j = Math.floor(z0 / this.size); j <= Math.floor(z1 / this.size); j++) for (let i = Math.floor(x0 / this.size); i <= Math.floor(x1 / this.size); i++) { const k = this.key(i, j), c = this.cells.get(k); if (c) c.push(it); else this.cells.set(k, [it]) } }
  near(x: number, z: number, r: number): Set<T> { const out = new Set<T>(); for (let j = Math.floor((z - r) / this.size); j <= Math.floor((z + r) / this.size); j++) for (let i = Math.floor((x - r) / this.size); i <= Math.floor((x + r) / this.size); i++) for (const t of this.cells.get(this.key(i, j)) ?? []) out.add(t); return out }
  /** All that was put into the cell of a point, also the same thing several times. */
  list(x: number, z: number): T[] { return this.cells.get(this.key(Math.floor(x / this.size), Math.floor(z / this.size))) ?? [] }
}

class Land {
  lines = new Cells<Line>(CELL)
  constructor(private pieces: Piece[], readonly side: number) {
    const add = (piece: Piece, p: Float32Array, each: number, close: boolean, half: number, keep: number, road = -1) => {
      for (let i = 0; i + (close ? 0 : each) < p.length; i += each) { const k = (i + each) % p.length, l: Line = { ax: piece.x + p[i] * side, az: piece.z + p[i + each - 1] * side, bx: piece.x + p[k] * side, bz: piece.z + p[k + each - 1] * side, half, keep, road }; this.lines.add(l, Math.min(l.ax, l.bx), Math.min(l.az, l.bz), Math.max(l.ax, l.bx), Math.max(l.az, l.bz)) }
    }
    for (const p of pieces) {
      for (const r of p.pack.roads()) add(p, r.points, 3, false, r.width / 2, r.kind === ROAD.path ? 1.5 : KEEP.road, r.kind)
      for (const h of p.pack.houses()) add(p, h.rings[0], 2, true, 0, KEEP.house)
      for (const w of p.pack.waters()) if (w.kind !== WATER.wetField) for (const g of w.rings) add(p, g, 3, !w.line, w.line ? w.width / 2 : 0, KEEP.water)
    }
  }
  at(x: number, z: number): Piece | undefined { return this.pieces.find((p) => x >= p.x && z >= p.z && x < p.x + this.side && z < p.z + this.side) }
  height(x: number, z: number): number | null { const p = this.at(x, z); return p ? heightIn(p.pack.heights(), p.pack.n, (x - p.x) / this.side, (z - p.z) / this.side) : null }
  cover(x: number, z: number): number { const p = this.at(x, z), c = p?.pack.cover(); return p && c ? c.cells[Math.min(c.n - 1, Math.floor(((z - p.z) / this.side) * c.n)) * c.n + Math.min(c.n - 1, Math.floor(((x - p.x) / this.side) * c.n))] : COVER.unknown }
  /** Is no road, house or water nearer than allowed? `share` makes the distances smaller. */
  free(o: { x: number; z: number; turn: number; long: number; wide: number }, share = 1): boolean {
    const c = Math.cos(o.turn), s = Math.sin(o.turn), far = Math.hypot(o.long, o.wide) / 2 + 12
    for (const l of this.lines.near(o.x, o.z, far)) {
      // The line in the measures of the plot, cut at the plot made larger by the distance that is kept.
      const au = (l.ax - o.x) * c + (l.az - o.z) * s, av = (l.az - o.z) * c - (l.ax - o.x) * s, du = (l.bx - o.x) * c + (l.bz - o.z) * s - au, dv = (l.bz - o.z) * c - (l.bx - o.x) * s - av, r = l.half + l.keep * share
      let from = 0, to = 1
      for (const [a, d, half] of [[au, du, o.long / 2 + r], [av, dv, o.wide / 2 + r]]) { if (Math.abs(d) < 1e-9) { if (Math.abs(a) > half) from = 2; continue } const p = (-half - a) / d, q = (half - a) / d; from = Math.max(from, Math.min(p, q)); to = Math.min(to, Math.max(p, q)) }
      if (from <= to) return false
    }
    const p = this.at(o.x, o.z); if (!p) return false
    const u = (o.x - p.x) / this.side, v = (o.z - p.z) / this.side
    return !p.pack.waters().some((w) => !w.line && w.kind !== WATER.wetField && w.rings[0] && inside(w.rings[0], u, v))
  }
  /** How it lies: the plane through it, how steep that is, and how far the land leaves it. */
  lies(x: number, z: number, turn: number, long: number, wide: number): { y: number; up: [number, number]; steep: number; off: number } | null {
    const c = Math.cos(turn), s = Math.sin(turn), n = 6, h: number[] = []; let y = 0, a = 0, b = 0, m = 0
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const p = i / (n - 1) - 0.5, q = j / (n - 1) - 0.5, u = p * long, v = q * wide, k = this.height(x + u * c - v * s, z + u * s + v * c); if (k === null) return null; h.push(k); y += k; a += k * p; b += k * q; m += p * p }
    y /= n * n; a /= m; b /= m; let off = 0
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) off = Math.max(off, Math.abs(h[j * n + i] - y - a * (i / (n - 1) - 0.5) - b * (j / (n - 1) - 0.5)))
    const pu = a / long, pv = b / wide; return { y, up: [pu * c - pv * s, pu * s + pv * c], steep: Math.hypot(pu, pv), off }
  }
}
/** The direction in which roads and canals run around here; a quarter turn counts as the same. The plots of the wild rice are turned like that too. */
function direction(p: Pack): number {
  let x = 0, y = 0; const add = (g: Float32Array, k: number) => { for (let i = 0; i + 3 < g.length; i += 3) { const dx = g[i + 3] - g[i], dz = g[i + 5] - g[i + 2], a = Math.atan2(dz, dx) * 4, l = Math.hypot(dx, dz) * k; x += Math.cos(a) * l; y += Math.sin(a) * l } }
  for (const r of p.roads()) if (r.kind !== ROAD.path) add(r.points, 1)
  for (const w of p.waters()) if (w.line && w.rings[0]) add(w.rings[0], w.kind === WATER.canal ? 2 : 1)
  return Math.atan2(y, x) / 4
}
const DRIVES = (kind: number) => kind >= ROAD.primary && kind <= ROAD.track
const GOOD = [new Set<number>([COVER.farmland, COVER.rice]), new Set<number>([COVER.farmland, COVER.rice, COVER.grass, COVER.bare, COVER.scrub, COVER.unknown])]

/** Null: there is no flat open land here. */
export function findFarm(pieces: Piece[], side: number, x: number, z: number): Found | null {
  const land = new Land(pieces, side), home = land.at(x, z) ?? pieces[0]; if (!home) return null
  const turn = direction(home.pack), { long, wide } = FIELD; let least = Infinity, best = null as { field: Plot; yard: Plot; edge: Spot } | null
  const spots: [number, number, number][] = [], n = Math.ceil(REACH / STEP)
  for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const d = Math.hypot(i, j) * STEP; if (d <= REACH) spots.push([d, x + i * STEP, z + j * STEP]) }
  spots.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2])
  for (const good of GOOD) {
    for (const [d, cx, cz] of spots) {
      if (d >= least) break
      for (const t of [turn, turn + Math.PI / 2]) {
        const c = Math.cos(t), s = Math.sin(t), at = (u: number, v: number): Spot => ({ x: cx + u * c - v * s, z: cz + u * s + v * c })
        let ok = true; for (let j = -2; j <= 2 && ok; j++) for (let i = -2; i <= 2 && ok; i++) { const p = at((i / 4) * long, (j / 4) * wide); ok = good.has(land.cover(p.x, p.z)) }
        if (!ok) continue
        const lies = land.lies(cx, cz, t, long, wide); if (!lies || lies.steep > 0.05 || lies.off > 0.6) continue
        const cost = d + lies.steep * 6000 + lies.off * 250; if (cost >= least || !land.free({ x: cx, z: cz, turn: t, long, wide })) continue
        // The yard lies at one of the four sides, there where a road is near.
        for (const [du, dv] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) for (const k of [0, -0.5, 0.5]) {
          const off = 1.6 + YARD / 2, p = du ? at(du * (long / 2 + off), k * (wide - YARD)) : at(k * (long - YARD), dv * (wide / 2 + off)), y = land.lies(p.x, p.z, t, YARD, YARD); if (!y || y.steep > 0.07 || y.off > 0.25) continue
          const plot: Plot = { ...p, turn: t, long: YARD, wide: YARD, y: y.y, up: y.up }, cover = land.cover(p.x, p.z); if (cover === COVER.water || cover === COVER.road || !land.free(plot, NEAR_YARD)) continue
          let road = 220; for (const l of land.lines.near(p.x, p.z, 200)) if (DRIVES(l.road)) { const dx = l.bx - l.ax, dz = l.bz - l.az, q = Math.min(1, Math.max(0, ((p.x - l.ax) * dx + (p.z - l.az) * dz) / (dx * dx + dz * dz || 1))); road = Math.min(road, Math.hypot(l.ax + dx * q - p.x, l.az + dz * q - p.z)) }
          const all = cost + Math.max(0, road - 14) * 0.9 + y.steep * 400 + Math.abs(k) * 4; if (all >= least) continue
          least = all; best = { field: { x: cx, z: cz, turn: t, long, wide, y: lies.y, up: lies.up }, yard: plot, edge: du ? { x: du, z: k } : { x: k, z: dv } }
        }
      }
    }
    if (best) break
    least = Infinity
  }
  if (!best) return null
  const { field, yard, edge } = best, c = Math.cos(field.turn), s = Math.sin(field.turn), out = Math.abs(edge.x) === 1 ? { u: edge.x, v: 0 } : { u: 0, v: edge.z }, along = { u: Math.abs(out.v), v: Math.abs(out.u) }
  const world = (u: number, v: number): Spot => ({ x: field.x + u * c - v * s, z: field.z + u * s + v * c }), arrow = (u: number, v: number): Spot => ({ x: u * c - v * s, z: u * s + v * c })
  // The gate is in the same wall as the yard, some steps beside it; the board stands between the two.
  const from = (yard.x - field.x) * (along.u * c - along.v * s) + (yard.z - field.z) * (along.u * s + along.v * c), room = (along.u ? long : wide) / 2, way = from > 1 ? -1 : 1
  const gateAt = Math.min(room - 3, Math.max(3 - room, from + way * 14)), boardAt = from + way * 6.2, reach = (out.u ? long : wide) / 2
  const gate = { ...world(out.u * reach + along.u * gateAt, out.v * reach + along.v * gateAt), out: arrow(out.u, out.v) }, board = { ...world(out.u * (reach + 2.2) + along.u * boardAt, out.v * (reach + 2.2) + along.v * boardAt), to: arrow(out.u, out.v) }
  const town = findMarket(pieces, side, yard); if (!town) return null
  return { field, yard, gate, board, ...town }
}

/* ---------- the roads to the market ---------- */

interface Edge { to: number; cost: number; metres: number }
/** The roads as one net. In the map they do not always share a point where they meet, so ends are joined to what is close, and crossings are cut. */
function net(pieces: Piece[], side: number) {
  const x: number[] = [], z: number[] = [], kinds: number[] = [], halves: number[] = [], edges: Edge[][] = [], known = new Map<string, number>()
  const node = (px: number, pz: number, kind: number, half: number): number => { const key = `${Math.round(px * 2)},${Math.round(pz * 2)}`; let k = known.get(key); if (k === undefined) { known.set(key, (k = x.length)); x.push(px); z.push(pz); kinds.push(kind); halves.push(half); edges.push([]) } else if (kind < kinds[k]) { kinds[k] = kind; halves[k] = half } return k }
  interface Part { a: number; b: number; kind: number; half: number; bridge: boolean; road: number; cuts: [number, number][] }
  const parts: Part[] = [], cells = new Cells<Part>(30), ends: [number, number][] = []; let road = 0
  for (const p of pieces) for (const r of p.pack.roads()) {
    if (!DRIVES(r.kind) && r.kind !== ROAD.trunk) continue
    road++; let before = -1
    for (let i = 0; i < r.points.length; i += 3) {
      const k = node(p.x + r.points[i] * side, p.z + r.points[i + 2] * side, r.kind, r.width / 2); if (i === 0 || i + 3 >= r.points.length) ends.push([k, road])
      if (before >= 0 && before !== k) { const part: Part = { a: before, b: k, kind: r.kind, half: r.width / 2, bridge: r.bridge, road, cuts: [] }; parts.push(part); cells.add(part, Math.min(x[before], x[k]), Math.min(z[before], z[k]), Math.max(x[before], x[k]), Math.max(z[before], z[k])) }
      before = k
    }
  }
  for (const [k, own] of ends) {
    let least = 5, to: Part | null = null, at = 0
    for (const q of cells.near(x[k], z[k], 5)) { if (q.road === own || q.a === k || q.b === k) continue; const dx = x[q.b] - x[q.a], dz = z[q.b] - z[q.a], t = Math.min(1, Math.max(0, ((x[k] - x[q.a]) * dx + (z[k] - z[q.a]) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(x[q.a] + dx * t - x[k], z[q.a] + dz * t - z[k]); if (d < least) { least = d; to = q; at = t } }
    if (to) to.cuts.push([at, k])
  }
  for (const p of parts) for (const q of cells.near((x[p.a] + x[p.b]) / 2, (z[p.a] + z[p.b]) / 2, Math.hypot(x[p.a] - x[p.b], z[p.a] - z[p.b]) / 2)) {
    if (q.road <= p.road || p.bridge !== q.bridge || q.a === p.a || q.b === p.b || q.a === p.b || q.b === p.a) continue
    const px = x[p.b] - x[p.a], pz = z[p.b] - z[p.a], qx = x[q.b] - x[q.a], qz = z[q.b] - z[q.a], w = px * qz - pz * qx; if (Math.abs(w) < 1e-6) continue
    const ex = x[q.a] - x[p.a], ez = z[q.a] - z[p.a], t = (ex * qz - ez * qx) / w, u = (ex * pz - ez * px) / w; if (t < 0 || t > 1 || u < 0 || u > 1) continue
    const k = node(x[p.a] + px * t, z[p.a] + pz * t, Math.min(p.kind, q.kind), Math.max(p.half, q.half)); p.cuts.push([t, k]); q.cuts.push([u, k])
  }
  for (const p of parts) {
    const row = [p.a, ...p.cuts.sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((c) => c[1]), p.b], slow = p.kind === ROAD.track ? 1.6 : p.kind === ROAD.service ? 1.3 : p.kind === ROAD.small ? 1.15 : 1
    for (let i = 0; i + 1 < row.length; i++) { const [a, b] = [row[i], row[i + 1]]; if (a === b) continue; const metres = Math.hypot(x[a] - x[b], z[a] - z[b]); edges[a].push({ to: b, metres, cost: metres * slow }); edges[b].push({ to: a, metres, cost: metres * slow }) }
  }
  return { x, z, kinds, halves, edges }
}
function findMarket(pieces: Piece[], side: number, yard: Spot): Pick<Found, 'market' | 'way' | 'metres'> | null {
  const { x, z, kinds, halves, edges } = net(pieces, side), n = x.length; let start = -1, near = Infinity
  for (let i = 0; i < n; i++) if (edges[i].length) for (const e of edges[i]) { const dx = x[e.to] - x[i], dz = z[e.to] - z[i], t = Math.min(1, Math.max(0, ((yard.x - x[i]) * dx + (yard.z - z[i]) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(x[i] + dx * t - yard.x, z[i] + dz * t - yard.z); if (d < near - 1e-6) { near = d; start = t < 0.5 ? i : e.to } }
  if (start < 0) return null
  // The shortest ways from there to everywhere.
  const cost = new Float64Array(n).fill(Infinity), metres = new Float64Array(n), before = new Int32Array(n).fill(-1), heap: [number, number][] = [[0, start]]; cost[start] = 0
  while (heap.length) {
    const top = heap[0], last = heap.pop()!; if (heap.length) { let i = 0; for (;;) { let k = i * 2 + 1; if (k >= heap.length) break; if (k + 1 < heap.length && heap[k + 1][0] < heap[k][0]) k++; if (heap[k][0] >= last[0]) break; heap[i] = heap[k]; i = k } heap[i] = last }
    const [c, k] = top; if (c > cost[k]) continue
    for (const e of edges[k]) { const to = c + e.cost; if (to >= cost[e.to]) continue; cost[e.to] = to; metres[e.to] = metres[k] + e.metres; before[e.to] = k; let i = heap.length; heap.push([to, e.to]); while (i) { const up = (i - 1) >> 1; if (heap[up][0] <= to) break; heap[i] = heap[up]; i = up } heap[i] = [to, e.to] }
  }
  // Where many houses and shops stand, there is the town.
  const busy = new Cells<number>(50); for (const p of pieces) for (const h of p.pack.houses()) { const g = h.rings[0], px = p.x + g[0] * side, pz = p.z + g[1] * side; busy.add(h.kind === 1 ? 4 : 1, px, pz, px, pz) }
  const count = (px: number, pz: number) => { let s = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const v of busy.list(px + i * 50, pz + j * 50)) s += v; return Math.min(s, 40) }
  let best = -1, most = -Infinity
  for (const largest of [ROAD.tertiary, ROAD.small, ROAD.track]) {
    for (let i = 0; i < n; i++) {
      if (cost[i] === Infinity || kinds[i] > largest || kinds[i] === ROAD.trunk) continue
      const d = Math.hypot(x[i] - yard.x, z[i] - yard.z), fits = d >= 600 && d <= 1500, good = (fits ? 1000 : d < 600 ? d : 1500 - d / 2) + (fits ? count(x[i], z[i]) * 12 - Math.abs(d - 1000) * 0.3 - metres[i] * 0.05 - kinds[i] * 20 : 0)
      if (good > most) { most = good; best = i }
    }
    if (best >= 0 && most > 300) break
  }
  if (best < 0) return null
  const way: Spot[] = []; for (let k = best; k >= 0; k = before[k]) way.push({ x: x[k], z: z[k] })
  way.reverse(); const long = metres[best]
  // At the side of the road, where there is more room: away from the nearest house.
  const e = edges[best][0].to, dx = x[e] - x[best], dz = z[e] - z[best], l = Math.hypot(dx, dz) || 1, sides = [1, -1].map((k) => ({ x: (-dz / l) * k, z: (dx / l) * k })), land = new Land(pieces, side)
  const out = sides.find((o) => land.free({ x: x[best] + o.x * (halves[best] + 5), z: z[best] + o.z * (halves[best] + 5), turn: Math.atan2(dz, dx), long: 5, wide: 5 }, 0.3)) ?? sides[0]
  return { market: { x: x[best] + out.x * (halves[best] + 1), z: z[best] + out.z * (halves[best] + 1), out }, way: [{ x: yard.x, z: yard.z }, ...way], metres: Math.round(long + near) }
}
