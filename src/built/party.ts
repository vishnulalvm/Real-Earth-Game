/** Houses that share a wall or stand inside another one, as maps have them for parts of buildings. Two walls in one plane flicker, so only one of them is kept at each place. Pure, for the workers. */
import { inside, turn, type Ring } from './shape'

/** A part of a wall that is not drawn: metres along its edge, and heights. */
export interface Gap { from: number; to: number; low: number; up: number }
export interface Body {
  rings: Ring[]
  /** Where the walls begin, where the roof is, where the walls end (with the low wall around a level roof), and the highest point. */
  y0: number; top: number; wall: number; peak: number; level: boolean
  /** Height of a level roof, also of the level top of a steep one. NaN without. */
  lid: number
  /** Filled here: stands unseen inside another house; how many steps its level roof lies lower, so that it is not in that of another one; gaps of each edge, by ring * 1000 + edge. */
  gone?: boolean; sunk?: number; gaps?: Map<number, Gap[]>
}
interface Edge { of: number; key: number; x: number; z: number; dx: number; dz: number; long: number }

/** Closer than this two walls count as one plane; closer than NEAR the one behind is not seen at all, but would flicker from afar. */
const PLANE = 0.03, NEAR = 0.16, CELL = 16

export function apart(all: Body[]): void {
  const box = all.map((b) => { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; const r = b.rings[0]; for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); z0 = Math.min(z0, r[i + 1]); z1 = Math.max(z1, r[i + 1]) } return [x0, x1, z0, z1] }), size = all.map((b) => b.rings.reduce((s, r) => s + turn(r), 0) / 2)
  // --- whole houses
  const near = new Map<number, number[]>()
  const cells = (x0: number, x1: number, z0: number, z1: number, cell: number, see: (key: number) => void) => { for (let x = Math.floor(x0 / cell); x <= Math.floor(x1 / cell); x++) for (let z = Math.floor(z0 / cell); z <= Math.floor(z1 / cell); z++) see((x + 512) * 4096 + z + 512) }
  const add = (map: Map<number, number[]>, key: number, v: number) => { const l = map.get(key); if (l) l.push(v); else map.set(key, [v]) }
  box.forEach(([x0, x1, z0, z1], i) => cells(x0, x1, z0, z1, 40, (k) => add(near, k, i)))
  const pairs = new Set<number>(), roofs = new Map<number, number[]>()
  for (const l of near.values()) for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
    const a = l[i], b = l[j], p = box[a], q = box[b]; if (p[1] < q[0] + 0.1 || q[1] < p[0] + 0.1 || p[3] < q[2] + 0.1 || q[3] < p[2] + 0.1) continue
    const key = a * 65536 + b; if (pairs.has(key)) continue; pairs.add(key)
    // The smaller one inside the larger one; of two alike the lower one goes, or the later.
    const [out, inn] = size[a] >= size[b] ? [a, b] : [b, a], A = all[out], B = all[inn]; if (A.gone || B.gone) continue
    if (holds(A.rings, B.rings[0])) {
      if (size[inn] > size[out] * 0.97) { (A.wall < B.wall || (A.wall === B.wall && out > inn) ? A : B).gone = true; continue }
      if (B.level ? B.top <= A.top + (A.level ? 0.6 : 0.05) : A.level ? B.peak <= A.top + 0.05 : B.top <= A.top + 0.05) { B.gone = true; continue }
    }
    if (Math.abs(A.lid - B.lid) < 0.04 && (meets(A.rings, B.rings[0]) || meets(B.rings, A.rings[0]))) { add(roofs, a, b); add(roofs, b, a) }
  }
  for (const [a, l] of roofs) if (!all[a].gone) { const used = l.filter((b) => !all[b].gone).map((b) => all[b].sunk); let k = 0; while (used.includes(k)) k++; all[a].sunk = k }
  // --- single walls
  const edges: Edge[] = [], grid = new Map<number, number[]>()
  all.forEach((b, of) => { if (b.gone) return; b.rings.forEach((r, ring) => { for (let i = 0; i < r.length; i += 2) {
    const j = (i + 2) % r.length, dx = r[j] - r[i], dz = r[j + 1] - r[i + 1], long = Math.hypot(dx, dz), e = edges.push({ of, key: ring * 1000 + i / 2, x: r[i], z: r[i + 1], dx: dx / long, dz: dz / long, long }) - 1
    cells(Math.min(r[i], r[j]) - NEAR, Math.max(r[i], r[j]) + NEAR, Math.min(r[i + 1], r[j + 1]) - NEAR, Math.max(r[i + 1], r[j + 1]) + NEAR, CELL, (k) => add(grid, k, e))
  } }) })
  const done = new Set<number>(), found: { e: Edge; g: Edge; s: Span; far: number }[] = []
  for (const l of grid.values()) for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
    const e = edges[l[i]], g = edges[l[j]]; if (e.of === g.of || e.dx * g.dx + e.dz * g.dz < 0.985) continue
    const off = (g.x - e.x) * e.dz - (g.z - e.z) * e.dx; if (Math.abs(off) > NEAR + g.long * 0.18) continue
    const key = Math.min(l[i], l[j]) * 262144 + Math.max(l[i], l[j]); if (done.has(key)) continue; done.add(key)
    for (const s of spans(e, g)) found.push({ e, g, s, far: Math.max(Math.abs(s.a), Math.abs(s.b)) })
  }
  // The closest first: they are the ones that flicker.
  found.sort((a, b) => a.far - b.far)
  for (const { e, g, s: { from, to, a: ha, b: hb }, far } of found) {
    const E = all[e.of], G = all[g.of]
    // In one plane the higher house keeps its wall. Else the one in front does, and the other one begins over it.
    const flat = far <= PLANE, first = flat ? E.wall > G.wall || (E.wall === G.wall && e.of < g.of) : ha + hb < 0, [keep, cut] = first ? [e, g] : [g, e], K = all[keep.of], C = all[cut.of]
    const at = cut === e ? [from, to] : [from, to].map((t) => (e.x + e.dx * t - g.x) * g.dx + (e.z + e.dz * t - g.z) * g.dz)
    // Only where the kept wall is really drawn, or all of them would be gone.
    for (const [a, b, low, high] of whole(K.gaps?.get(keep.key), keep, cut, at[0], at[1], K.y0, flat ? 1e9 : K.wall)) {
      const t0 = a < 0.05 ? 0 : a + (flat || a > at[0] ? 0.01 : Math.max(0.01, Math.abs(ha))), t1 = b > cut.long - 0.05 ? cut.long : b - (flat || b < at[1] ? 0.01 : Math.max(0.01, Math.abs(hb))); if (t1 - t0 < 0.04) continue
      const map = (C.gaps ??= new Map()), list = map.get(cut.key) ?? []; map.set(cut.key, list); list.push({ from: t0, to: t1, low, up: high })
    }
  }
}
/** Where g runs close along e: metres on e, and how far it is before e (more than 0: outside) at both ends. */
interface Span { from: number; to: number; a: number; b: number }
function spans(e: Edge, g: Edge): Span[] {
  const s0 = (g.x - e.x) * e.dx + (g.z - e.z) * e.dz, h0 = (g.x - e.x) * e.dz - (g.z - e.z) * e.dx, lean = (g.dx * e.dz - g.dz * e.dx) / (g.dx * e.dx + g.dz * e.dz), h = (t: number) => h0 + (t - s0) * lean, out: Span[] = []
  let from = Math.max(0, s0), to = Math.min(e.long, s0 + (g.dx * e.dx + g.dz * e.dz) * g.long); if (to - from < 0.05) return out
  // Walls that lean apart are close for a part of the way only.
  if (Math.abs(lean) > 1e-6) { const [p, q] = [(-NEAR - h0) / lean + s0, (NEAR - h0) / lean + s0]; from = Math.max(from, Math.min(p, q)); to = Math.min(to, Math.max(p, q)) } else if (Math.abs(h0) > NEAR) return out
  // Where they cross, the other one is in front.
  const flat = Math.max(Math.abs(h(from)), Math.abs(h(to))) <= PLANE, mid = !flat && h(from) * h(to) < 0 ? s0 - h0 / lean : to
  for (const [p, q] of [[from, mid], [mid, to]]) if (q - p > 0.05) out.push({ from: p, to: q, a: h(p), b: h(q) })
  return out
}
type Rect = [from: number, to: number, low: number, up: number]
/** What is left of rectangles when one is taken out of them. */
const less = (all: Rect[], [p, q, u, v]: Rect): Rect[] => all.flatMap(([a, b, c, d]): Rect[] => q <= a || p >= b || v <= c || u >= d ? [[a, b, c, d]] : ([[a, p, c, d], [q, b, c, d], [Math.max(a, p), Math.min(b, q), c, u], [Math.max(a, p), Math.min(b, q), v, d]] as Rect[]).filter(([e, f, g, h]) => f - e > 0.05 && h - g > 0.02))
/** The parts of a rectangle on the edge `cut` where the edge `keep` has no gap. */
function whole(gaps: Gap[] | undefined, keep: Edge, cut: Edge, ...all: Rect): Rect[] {
  const on = (t: number) => (keep.x + keep.dx * t - cut.x) * cut.dx + (keep.z + keep.dz * t - cut.z) * cut.dz
  return (gaps ?? []).reduce((left, g) => less(left, [on(g.from), on(g.to), g.low, g.up]), [all])
}
/** Metres from a place to an outline. */
function away(r: Ring, x: number, z: number): number {
  let least = 1e9
  for (let i = 0; i < r.length; i += 2) { const j = (i + 2) % r.length, dx = r[j] - r[i], dz = r[j + 1] - r[i + 1], t = Math.min(1, Math.max(0, ((x - r[i]) * dx + (z - r[i + 1]) * dz) / (dx * dx + dz * dz || 1))); least = Math.min(least, Math.hypot(r[i] + dx * t - x, r[i + 1] + dz * t - z)) }
  return least
}
/** Corners and middles of edges: enough to tell for houses whether one is in the other. */
function* points(r: Ring): Generator<[number, number]> { for (let i = 0; i < r.length; i += 2) { const j = (i + 2) % r.length; yield [r[i], r[i + 1]]; yield [(r[i] + r[j]) / 2, (r[i + 1] + r[j + 1]) / 2] } }
/** All of `r` lies in the house, not in its yards. */
function holds([out, ...holes]: Ring[], r: Ring): boolean {
  for (const [x, z] of points(r)) { if (!inside(out, x, z) && away(out, x, z) > 0.1) return false; for (const h of holes) if (inside(h, x, z) && away(h, x, z) > 0.1) return false }
  for (const h of holes) for (let i = 0; i < h.length; i += 2) if (inside(r, h[i], h[i + 1]) && away(r, h[i], h[i + 1]) > 0.1) return false
  return true
}
/** Some of `r` lies well inside the house. */
function meets([out, ...holes]: Ring[], r: Ring): boolean { for (const [x, z] of points(r)) if (inside(out, x, z) && away(out, x, z) > 0.1 && !holes.some((h) => inside(h, x, z))) return true; return false }
/** What is left of a wall: rectangles as metres along it and heights. What reaches less than 30 cm below the walls of the other house is in the ground. */
export const rest = (gaps: Gap[] | undefined, long: number, y0: number, y1: number): Rect[] => (gaps ?? []).reduce((left, g) => less(left, [g.from, g.to, g.low < y0 + 0.3 ? -1e9 : g.low, g.up]), [[0, long, y0, y1]] as Rect[])
