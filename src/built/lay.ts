/**
 * Lays all roads of a square as ONE surface. In the package each road is level from side to side at its own height, and at one place two roads may have quite different ones.
 * The larger road leads: it is laid first. Every other one is bent to the height of the road it runs into, and goes back to its own within some metres; what of it lies inside of the leading road is cut away (skin.ts),
 * and the corners at the cut have the very height of the leading road there. So there can be no step. Two legs of a hairpin that only lie beside each other keep their heights: there a bank stands at the cut.
 * Pure calculation: the picture (roads.build.ts) and the solid world (src/person/surface.ts) are made of the same triangles.
 */
import { ROAD, type Pack, type Road } from '../data/pack'
import { across, capFaces, facesOf, join, SEVEN, skinOf, type Face, type Skin } from './skin'
import { bend, FIRM } from './strip'

/** Metres above the height in the package, which the ground reaches with up to 3 cm; metres beyond the width, where the edge wears out. */
export const LIFT = 0.06, WORN = 0.22
/** Metres between the places that are looked at; a bridge that is so much higher or lower does not meet a road but passes over it. */
const STEP = 2.4, APART = 1.2
/** So many metres a road is still drawn under the edge of the one that leads it, which is worn and lets it be seen. */
export const UNDER = 0.3
/** Metres around a road in which others want to know of it. */
const NEAR = 4, CELL = 12
/** Metres above the ground at which a road lies at least, and at most: some of the package are humps of a metre and more over their ground. Near bridges they are banks and stay, up to `RAMP` metres away. */
const LEAST = 0.035, MOST = 0.14, RAMP = 60
/** An edge so high over the ground gets a slope of earth: so many metres outwards for one down, and never farther out than the last. Up a slope like that one can still walk. */
const EDGE = 0.3, SLOPE = 1.2, WIDEST = 1.6
/** Metres of height that a road is bent at most to one that leads it: where they only lie beside each other, and where they cross. */
const TOGETHER = 0.6, CROSSING = 3

/** A cut across a road. */
export interface Cut {
  x: number; z: number; /** To the left hand; longer than 1 in a bend, so that the edges stay parallel. */ sx: number; sz: number; /** The way it goes. */ gx: number; gz: number; along: number
  /** Height in the package, and of the finished surface at the left and the right edge. */
  y: number; l: number; r: number
  /** The two edges, left x, z and right x, z. */
  e: number[]
  /** Heights of the finished surface from the left to the right edge, at equal distances. Then for the same places: metres inside of a road that leads this one (less than 0: outside), and whether a smaller street opens there, 0 or 1. */
  h: number[]; inn: number[]; open: number[]; /** Is it bent to the leading road that is near there? */ held: number[]
  /** For both edges: the same. */
  inL: number; inR: number; openL: number; openR: number
  /** The most that any of these places lies inside of a leading road, also of rails and of what goes straight on. */
  close: number; /** From side to side it is as straight as from corner to corner. */ flat: boolean
  /** Does a slope of earth go down from its left and right edge? See `slopes`. */
  bank: [boolean, boolean]
}
/** The half disc at the end of a road: its rim from the left to the right edge of the last cut, seen from there outwards. */
export interface Cap { cut: Cut; x: number[]; z: number[]; h: number[]; inn: number[]; along: number[]; close: number }
export interface Laid { road: Road; /** Half its width, and half the width that is drawn. */ w: number; edge: number; order: number; cuts: Cut[]; /** It ends straight before another one of its kind, at the start and at the end. */ goesOn: [boolean, boolean]; skin: Skin }
interface Seen { inn: number; /** Height of the nearest leading road at the place of it that is nearest, and where that is. */ y: number; qx: number; qz: number; /** Metres inside of it, and metres from its middle line. */ deep: number; mid: number; of: number; open: boolean }
export interface Lay { roads: Laid[] }

/** As `heightIn`, and also in the row of cells around the square: a road there is as high over the ground as the neighbour makes it. */
export function landAt(heights: Float32Array, n: number, u: number, v: number): number {
  const m = n - 1, x = Math.min(Math.max(u * m, -1), n), y = Math.min(Math.max(v * m, -1), n), i = Math.min(Math.floor(x), m), j = Math.min(Math.floor(y), m), fu = x - i, fv = y - j, at = (j + 1) * (n + 2) + i + 1, a = heights[at], d = heights[at + 1], b = heights[at + n + 2], e = heights[at + n + 3]
  return fu + fv <= 1 ? a + (d - a) * fu + (b - a) * fv : e + (b - e) * (1 - fu) + (d - e) * (1 - fv)
}

const NO: number[] = [], NONE: Face[] = [], known = new WeakMap<Pack, { side: number; lay: Lay }>()
export function layRoads(pack: Pack, side: number): Lay { const k = known.get(pack); if (k?.side === side) return k.lay; const lay = make(pack, side); known.set(pack, { side, lay }); return lay }

function make(pack: Pack, side: number): Lay {
  const heights = pack.heights(), ground = (x: number, z: number) => landAt(heights, pack.n, x / side, z / side), rim = (c: Cut) => c.x < 0.3 || c.z < 0.3 || c.x > side - 0.3 || c.z > side - 0.3
  const first = (r: Road) => r.kind === ROAD.rail ? -1 : r.kind
  // Rails lead all roads, for they cannot bend; then the larger class, bridges, and the wider one.
  const roads = pack.roads().filter((r) => r.points.length >= 6 && r.width > 0.2).map((road, i) => ({ road, i })).sort((a, b) => first(a.road) - first(b.road) || Number(b.road.bridge) - Number(a.road.bridge) || b.road.width - a.road.width || a.i - b.i)
    .flatMap(({ road }): Laid[] => { const w = road.width / 2, edge = road.bridge ? w : road.kind === ROAD.rail ? Math.max(w, 1.6) + 0.4 : w + WORN; return legs(line(road, w, edge, side), edge).map((cuts) => ({ road, w, edge, order: 0, cuts, goesOn: [false, false], skin: { corners: [], index: [], top: 0, banks: 0, solid: 0 } })) })
  roads.forEach((r, i) => { r.order = i })

  // --- what goes straight on in another piece of the same kind is one road
  const spot = (c: Cut) => Math.round(c.x * 10) * 65536 + Math.round(c.z * 10), ends = new Map<number, { r: Laid; back: number; gx: number; gz: number }[]>(), mates = new Map<Laid, Laid[]>(), mate = (a: Laid, b: Laid) => { const l = mates.get(a); if (l) l.push(b); else mates.set(a, [b]) }
  for (const r of roads) for (const back of [0, 1]) { const c = r.cuts[back ? r.cuts.length - 1 : 0], g = back ? 1 : -1, k = spot(c), e = { r, back, gx: c.gx * g, gz: c.gz * g }, list = ends.get(k); if (list) list.push(e); else ends.set(k, [e]) }
  for (const list of ends.values()) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { const a = list[i], b = list[j]; if (a.r !== b.r && a.r.road.kind === b.r.road.kind && a.gx * b.gx + a.gz * b.gz < -0.94) { mate(a.r, b.r); mate(b.r, a.r); if (list.length === 2 && Math.abs(a.r.w - b.r.w) < 0.1 && a.gx * b.gx + a.gz * b.gz < -0.998) a.r.goesOn[a.back] = b.r.goesOn[b.back] = true } }

  // --- a grid of all pieces, each in every cell that it comes near to
  const cells = new Map<number, number[]>(), lines: { r: Laid; a: Cut; b: Cut; start: boolean; end: boolean }[] = [], cell = (x: number, z: number) => (Math.floor(x / CELL) + 8) * 4096 + Math.floor(z / CELL) + 8
  for (const r of roads) for (let i = 1; i < r.cuts.length; i++) {
    const a = r.cuts[i - 1], b = r.cuts[i], k = lines.push({ r, a, b, start: i === 1, end: i === r.cuts.length - 1 }) - 1, far = r.edge + NEAR, dx = b.x - a.x, dz = b.z - a.z, ll = dx * dx + dz * dz || 1, reach = far + CELL * 0.71
    for (let cx = Math.floor((Math.min(a.x, b.x) - far) / CELL); cx * CELL <= Math.max(a.x, b.x) + far; cx++) for (let cz = Math.floor((Math.min(a.z, b.z) - far) / CELL); cz * CELL <= Math.max(a.z, b.z) + far; cz++) {
      const mx = (cx + 0.5) * CELL, mz = (cz + 0.5) * CELL, t = Math.min(1, Math.max(0, ((mx - a.x) * dx + (mz - a.z) * dz) / ll)); if ((a.x + dx * t - mx) ** 2 + (a.z + dz * t - mz) ** 2 > reach * reach) continue
      const c = (cx + 8) * 4096 + cz + 8, list = cells.get(c); if (list) list.push(k); else cells.set(c, [k])
    }
  }
  // --- of two of the same class the one that goes through leads the one that ends in it
  const groups = (r: Laid) => first(r.road) * 2 + (r.road.bridge ? 0 : 1), done = new Set<Laid>(), order: Laid[] = []
  const visit = (r: Laid) => {
    if (done.has(r)) return; done.add(r)
    for (const c of [r.cuts[0], r.cuts[r.cuts.length - 1]]) for (const k of cells.get(cell(c.x, c.z)) ?? []) {
      const { r: o, a, b, start, end } = lines[k]; if (o === r || done.has(o) || groups(o) !== groups(r)) continue
      const dx = b.x - a.x, dz = b.z - a.z, ll = dx * dx + dz * dz || 1, t = ((c.x - a.x) * dx + (c.z - a.z) * dz) / ll, far = Math.abs((c.x - a.x) * dz - (c.z - a.z) * dx) / Math.sqrt(ll), hem = 0.5 / Math.sqrt(ll)
      if (far < 0.5 && t > (start ? hem : -hem) && t < (end ? 1 - hem : 1 + hem)) visit(o)
    }
    order.push(r)
  }
  for (const r of roads) visit(r)
  order.forEach((r, i) => { roads[i] = r; r.order = i })

  // --- at the border of the square: both sides know the same ends there, and the same ground. So where ends overlap, the heights near the border follow a rule that asks for nothing else.
  interface End { r: Laid; back: number; c: Cut; y: number; /** How steep the ground is there, the way the road goes. */ up: number; /** Those that it overlaps and that lead it, the first of them most. */ leads: End[]; many: boolean; /** So many metres it follows the rule. */ long: number }
  const size = pack.n + 2, steep = (c: Cut): number => {
    const at_ = (v: number) => Math.min(pack.n, Math.max(1, (v / side) * (pack.n - 1) + 1)), u = at_(c.x), v = at_(c.z), i = Math.round(u), j = Math.round(v), cell_ = (2 * side) / (pack.n - 1), h = (a: number, b: number) => heights[b * size + a]
    // On the border itself, between two points of the ground that lie on it: one row further both squares still know.
    const x = c.x < 0.3 || c.x > side - 0.3, k = Math.min(pack.n - 1, Math.floor(x ? v : u)), t = (x ? v : u) - k, m = (f: (q: number) => number) => f(k) * (1 - t) + f(k + 1) * t, gx = x ? m((q) => h(i + 1, q) - h(i - 1, q)) : h(i + 1, j) - h(i - 1, j), gz = x ? h(i, j + 1) - h(i, j - 1) : m((q) => h(q, j + 1) - h(q, j - 1))
    return Math.min(0.25, Math.max(-0.25, (gx * c.gx + gz * c.gz) / cell_))
  }
  const edges = roads.flatMap((r) => [0, 1].map((back) => { const c = r.cuts[back ? r.cuts.length - 1 : 0]; return { r, back, c, y: c.y + LIFT, up: 0, leads: [], many: false, long: 0 } as End })).filter((e) => rim(e.c)).sort((a, b) => first(a.r.road) - first(b.r.road) || Number(b.r.road.bridge) - Number(a.r.road.bridge) || b.r.w - a.r.w || a.c.y - b.c.y || a.c.x + a.c.z - b.c.x - b.c.z), firm = new Map<Laid, End[]>()
  edges.forEach((e, i) => {
    const { c, r } = e, [sin, cos] = c.x < 0.3 || c.x > side - 0.3 ? [Math.abs(c.gx), Math.abs(c.gz)] : [Math.abs(c.gz), Math.abs(c.gx)]; e.long = Math.min(9, (r.edge * cos) / Math.max(sin, 0.1) + 3)
    for (let j = 0; j < i; j++) {
      // Two bands around their middle lines, as long to both sides of the border: do they overlap?
      const o = edges[j], dx = o.c.x - c.x, dz = o.c.z - c.z; if (Math.abs(dx) + Math.abs(dz) > 40 || Math.abs(o.c.y - c.y) > (o.r.road.bridge || r.road.bridge ? APART : 1.6)) continue
      const clear = [[c.gx, c.gz], [c.gz, -c.gx], [o.c.gx, o.c.gz], [o.c.gz, -o.c.gx]].some(([x, z]) => { const reach = (q: End) => Math.abs(q.c.gx * x + q.c.gz * z) * q.long + Math.abs(q.c.gz * x - q.c.gx * z) * q.r.edge; return Math.abs(dx * x + dz * z) > reach(e) + reach(o) }); if (clear) continue
      e.leads.unshift(o); e.many = o.many = true
    }
    e.up = steep(c); const f = firm.get(r); if (f) f.push(e); else firm.set(r, [e])
  })
  /** The height near such an end: that of a leading one in it, and going over to its own within 6 m beside it; nowhere under the ground. */
  const near_ = (e: End, x: number, z: number): number => {
    const { c } = e; let h = e.y + e.up * ((x - c.x) * c.gx + (z - c.z) * c.gz)
    for (const lead of e.leads) { const o = lead.c, d = Math.abs((x - o.x) * o.gz - (z - o.z) * o.gx) - lead.r.edge, t = Math.min(1, Math.max(0, d / 6)); if (t < 1) { const m = near_(lead, x, z); h = m + (h - m) * t * t * (3 - 2 * t) } }
    return e.r.road.bridge ? h : Math.max(h, ground(x, z) + LEAST)
  }
  /** Where bridges end: the roads up to them lie on banks. */
  const ramps = roads.filter((r) => r.road.bridge || r.road.kind === ROAD.rail).flatMap((r) => r.road.bridge ? [r.cuts[0], r.cuts[r.cuts.length - 1]] : [])

  /** Which roads have their heights already. */
  let ready = 0
  /** The finished height of a road, `along` metres from its start and `v` metres to the left. */
  const surface = (r: Laid, along: number, v: number): number => {
    const c = r.cuts; let lo = 0, hi = c.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c[m].along <= along) lo = m; else hi = m }
    const a = c[lo], b = c[hi], u = Math.min(1, Math.max(0, (along - a.along) / (b.along - a.along || 1))), t = (r.edge - v) / (2 * r.edge); return across(a, t) * (1 - u) + across(b, t) * u
  }
  // Of each piece: where it starts, its direction, its length and half its width. One flat list, for this is asked some ten thousand times.
  const flat = new Float64Array(lines.length * 6); lines.forEach(({ r, a, b }, k) => { const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1; flat.set([a.x, a.z, dx / l, dz / l, l, r.edge], k * 6) })
  const at = (x: number, z: number, own: Laid, y: number): Seen => {
    const out: Seen = { inn: -NEAR, y: NaN, qx: x, qz: z, deep: -NEAR, mid: 99, of: -1, open: false }, list = cells.get(cell(x, z)); if (!list) return out
    const same = mates.get(own)
    for (const k of list) {
      const j = k * 6, px = x - flat[j], pz = z - flat[j + 1], v = px * flat[j + 3] - pz * flat[j + 2], wide = flat[j + 5], beyond = (v < 0 ? -v : v) - wide; if (beyond >= NEAR) continue
      const s = px * flat[j + 2] + pz * flat[j + 3], long = flat[j + 4], over = s < 0 ? -s : s > long ? s - long : 0; if (over >= NEAR + wide) continue
      const { r, a, b, start, end } = lines[k]; if (r === own) continue
      // At its ends a road is cut straight, in its bends it is round.
      const cut = s < 0 ? start : end, off = Math.sqrt(over * over + v * v), deep = over < 0.01 ? -beyond : cut ? -Math.sqrt(over * over + (beyond > 0 ? beyond * beyond : 0)) : wide - off; if (deep <= -NEAR) continue
      const laid = r.order < ready, better = laid && deep > out.deep, passes = own.road.bridge || r.road.bridge
      if (better || passes) {
        const t = Math.min(long, Math.max(0, s)), ends = over < 0.01 || cut, k_ = off > wide ? wide / off : 1, qv = ends ? Math.min(wide, Math.max(-wide, v)) : v * k_, along = a.along + ((b.along - a.along) * t) / long, h = laid ? surface(r, along, qv) : a.y + ((b.y - a.y) * t) / long + LIFT
        if (passes && Math.abs(h - y) > APART) continue
        if (better) { const qs = ends ? t : t + (s - t) * k_; out.deep = deep; out.y = h; out.of = r.order; out.mid = off; out.qx = flat[j] + flat[j + 2] * qs + flat[j + 3] * qv; out.qz = flat[j + 1] + flat[j + 3] * qs - flat[j + 2] * qv }
      }
      if (r.road.kind === ROAD.rail || same?.includes(r)) continue
      if (r.order < own.order) { if (deep > out.inn) out.inn = deep } else if (deep > 0 && r.road.kind < ROAD.path && own.road.kind < ROAD.path) out.open = true
    }
    return out
  }
  /** Is there no other road near a place? */
  const single = new Map<number, Laid | null>(); for (const [k, list] of cells) { const r = lines[list[0]].r; single.set(k, list.every((l) => lines[l].r === r) ? r : null) }
  const alone = (x: number, z: number, own: Laid): boolean => { const r = single.get(cell(x, z)); return r === own || r === undefined }

  const faces = new Map<number, Face[]>(), near = (x0: number, z0: number, x1: number, z1: number): Face[] => {
    const out: Face[] = [], a = Math.floor(x0 / CELL), b = Math.floor(x1 / CELL), c = Math.floor(z0 / CELL), d = Math.floor(z1 / CELL), once = a === b && c === d
    for (let x = a; x <= b; x++) for (let z = c; z <= d; z++) for (const f of faces.get((x + 8) * 4096 + z + 8) ?? NONE) if (f.box[0] < x1 + 0.005 && f.box[1] > x0 - 0.005 && f.box[2] < z1 + 0.005 && f.box[3] > z0 - 0.005 && (once || !out.includes(f))) out.push(f)
    return out
  }
  const lead = (all: Face[]) => { for (const f of all) for (let x = Math.floor(f.box[0] / CELL); x <= Math.floor(f.box[1] / CELL); x++) for (let z = Math.floor(f.box[2] / CELL); z <= Math.floor(f.box[3] / CELL); z++) { const k = (x + 8) * 4096 + z + 8, list = faces.get(k); if (list) list.push(f); else faces.set(k, [f]) } }
  const skin = (r: Laid, caps: Cap[] | null) => skinOf(r, caps, near, (x, z, y) => at(x, z, r, y), UNDER)
  for (const r of roads) { r.cuts = settle(r); r.skin = skin(r, null); lead(facesOf(r)); ready = r.order + 1 }
  // The round ends come last: they only fill what all roads leave open.
  for (const r of roads) { const caps = [end(r, false), end(r, true)].filter((c) => c !== null); if (!caps.length) continue; join(r.skin, skin(r, caps)); lead(capFaces(r, caps)) }
  for (const r of roads) if (!r.road.bridge) slopes(r)
  return { roads }

  /** Where a road lies higher than its ground, earth goes down from its edges: else it would hang in the air, and one could walk in under the tar from the side. */
  function slopes(r: Laid): void {
    const { cuts, skin: { corners, index, solid } } = r, more: number[] = []
    /** Metres from a place to the nearest other road, or to another part of this one. */
    const away = (x: number, z: number, along: number): number => {
      let d = 99; for (const k of cells.get(cell(x, z)) ?? NO) {
        const j = k * 6, { r: o, a, b } = lines[k], own = o === r && a.along < along + 12 && b.along > along - 12
        // Its end is taken as round and as cut straight across, for it may be either.
        const px = x - flat[j], pz = z - flat[j + 1], s = px * flat[j + 2] + pz * flat[j + 3], over = Math.max(0, -s, s - flat[j + 4]), off = Math.abs(px * flat[j + 3] - pz * flat[j + 2]), wide = flat[j + 5], e = over ? Math.min(Math.hypot(off, over) - wide, Math.hypot(Math.max(0, off - wide), over)) : off - wide; if (!own || e < -0.2) d = Math.min(d, e)
      }
      return d
    }
    for (const g of [1, -1]) {
      const k = g > 0 ? 0 : 2, foot = cuts.map((c): [number, number, number, number] | null => {
        const x = c.e[k], z = c.e[k + 1], y = g > 0 ? c.l : c.r; if ((g > 0 ? c.inL : c.inR) > -0.05 || y - ground(x, z) < EDGE) return null
        const l = Math.hypot(c.sx, c.sz) || 1, nx = (c.sx / l) * g, nz = (c.sz / l) * g, drop = Math.max(y - ground(x, z), y - ground(x + nx, z + nz)); let far = Math.min(WIDEST, drop * SLOPE)
        for (let i = 0; i < 3; i++) { const free = away(x + nx * far, z + nz * far, c.along) - 0.1; if (free >= 0) break; far += free } if (far < 0.2 || away(x + nx * far, z + nz * far, c.along) < 0.05) return null
        c.bank[g > 0 ? 0 : 1] = true; const low = ground(x + nx * far, z + nz * far) - 0.1; return [x + nx * far, low, z + nz * far, (r.edge + Math.hypot(far, y - low)) * g]
      })
      for (let i = 1; i < cuts.length; i++) {
        const a = cuts[i - 1], b = cuts[i], p = foot[i - 1], q = foot[i]; if (!p && !q) continue
        const meets = (): boolean => { const n = Math.ceil(Math.max(Math.hypot(bx - ax, bz - az), Math.hypot(qx - px, qz - pz)) / 0.4); for (let j = 0; j <= n; j++) for (const v of [0, 0.35, 0.7, 1]) { const u = j / n, x = ax + (bx - ax) * u, z = az + (bz - az) * u; if (away(x + (px + (qx - px) * u - x) * v, z + (pz + (qz - pz) * u - z) * v, along) < 0.02) return true } return false }
        // Between the two cuts it may not lie on another road either: there the side hangs down instead.
        const ax = a.e[k], az = a.e[k + 1], bx = b.e[k], bz = b.e[k + 1], [px, , pz] = p ?? [ax, 0, az], [qx, , qz] = q ?? [bx, 0, bz], mx = (ax + bx + px + qx) / 4, mz = (az + bz + pz + qz) / 4, along = (a.along + b.along) / 2
        if (away(mx, mz, along) < Math.max(Math.hypot(px - mx, pz - mz), Math.hypot(qx - mx, qz - mz)) && meets()) { a.bank[g > 0 ? 0 : 1] = b.bank[g > 0 ? 0 : 1] = false; continue }
        const n = corners.length / SEVEN, edge = (c: Cut) => corners.push(c.e[k], g > 0 ? c.l : c.r, c.e[k + 1], r.edge * g, c.along, -NEAR, 0), low = (c: Cut, f: [number, number, number, number] | null) => { if (f) corners.push(...f, c.along, -NEAR, 0); else corners.push(c.e[k], Math.min(ground(c.e[k], c.e[k + 1]) - 0.1, (g > 0 ? c.l : c.r) - 0.1), c.e[k + 1], r.edge * g, c.along, -NEAR, 0) }
        edge(a); edge(b); low(b, q); low(a, p); if (g > 0) more.push(n, n + 1, n + 2, n, n + 2, n + 3); else more.push(n, n + 2, n + 1, n, n + 3, n + 2)
      }
    }
    if (more.length) { r.skin.index = [...index.slice(0, solid), ...more, ...index.slice(solid)]; r.skin.solid += more.length }
  }

  /** Gives a road its heights: from the roads that lead it, from the ground, and else its own. */
  function settle(r: Laid): Cut[] {
    // All numbers of the places lie one after another: `wide` for each cut, from the left to the right.
    const s: Cut[] = [], c = r.cuts, wide = r.w < (r.road.kind === ROAD.path ? 1.3 : 0.9) ? 2 : r.w < 2.2 ? 3 : r.w < 4 ? 4 : 5, last = wide - 1, X: number[] = [], Z: number[] = [], seen: (Seen | null)[] = [], close: number[] = [], bridge = r.road.bridge, free = bridge || r.road.kind === ROAD.rail
    const between = (a: Cut, b: Cut, t: number): Cut => { const m = (p: number, q: number) => p + (q - p) * t; return { x: m(a.x, b.x), z: m(a.z, b.z), sx: m(a.sx, b.sx), sz: m(a.sz, b.sz), gx: a.gx, gz: a.gz, along: m(a.along, b.along), y: m(a.y, b.y), l: 0, r: 0, e: [m(a.e[0], b.e[0]), m(a.e[1], b.e[1]), m(a.e[2], b.e[2]), m(a.e[3], b.e[3])], h: NO, inn: NO, open: NO, held: NO, inL: -NEAR, inR: -NEAR, openL: 0, openR: 0, close: -NEAR, flat: true, bank: [false, false] } }
    const add = (p: Cut) => {
      const e = p.e, none = alone(p.x, p.z, r) && alone(e[0], e[1], r) && alone(e[2], e[3], r); let most = -NEAR
      for (let j = 0; j < wide; j++) { const t = j / last, x = e[0] + (e[2] - e[0]) * t, z = e[1] + (e[3] - e[1]) * t; X.push(x); Z.push(z); if (none) { seen.push(null); continue } const q = at(x, z, r, p.y + LIFT); seen.push(q); if (q.deep > most) most = q.deep }
      s.push(p); close.push(most)
    }
    /** The next cut, and before it one at each place where an edge crosses the edge of a leading road. */
    const next = (p: Cut) => {
      const i = s.length, a = s[i - 1]; add(p); if (close[i] <= -NEAR && close[i - 1] <= -NEAR) return; const cross: number[] = []
      for (let j = 0; j < wide; j += last) { const m = seen[(i - 1) * wide + j]?.deep ?? -NEAR, n = seen[i * wide + j]?.deep ?? -NEAR; if (m > 0 !== n > 0 && m > -NEAR && n > -NEAR) { const t = m / (m - n); if (t > 0.03 && t < 0.97) cross.push(t) } }
      if (!cross.length) return
      s.length = close.length = i; X.length = Z.length = seen.length = i * wide; cross.sort((u, v) => u - v); for (const t of cross) if (t === cross[0] || t - cross[0] > 0.05) add(between(a, p, t)); add(p)
    }
    add(c[0])
    for (let i = 1; i < c.length; i++) {
      const a = c[i - 1], b = c[i], many = Math.max(1, Math.ceil((b.along - a.along) / STEP)), far = (k: number) => close[close.length - 1] <= -NEAR && alone(a.x + ((b.x - a.x) * k) / many, a.z + ((b.z - a.z) * k) / many, r)
      // Where no other road is near, every second place is enough.
      for (let k = 1; k <= many; k++) { if (k < many && far(k) && far(k + 1)) k++; next(k === many ? b : between(a, b, k / many)) }
    }

    // --- what each place would like: its own height, but near the ground
    const n = s.length, all = n * wide, long = new Float64Array(n), base = new Float64Array(n), own = new Float64Array(all), to = new Float64Array(all), pull = new Float64Array(all), low = new Float64Array(all), /** Lifted out of the ground. */ up = new Uint8Array(all), /** The most it may rise there: beside a leading road not as a wall. */ roof = new Float64Array(all).fill(1e9), /** Brought to the leading road. */ held = new Uint8Array(all), step = (2 * r.edge) / last
    for (let i = 0; i < n; i++) {
      const p = s[i], y = base[i] = p.y + LIFT; if (i) long[i] = p.along - s[i - 1].along
      let g = -1e9; for (let u = i * wide; u < (i + 1) * wide; u++) { const h = ground(X[u], Z[u]); low[u] = h + LEAST; if (h > g) g = h } if (bridge) continue
      let bank = 0; if (!free && g + MOST < y) for (const q of ramps) { const dx = q.x - p.x, dz = q.z - p.z, d = dx * dx + dz * dz; if (d < RAMP * RAMP) bank = Math.max(bank, Math.min(1, (RAMP - Math.sqrt(d)) / (RAMP / 2))) }
      const d = Math.max(g + LEAST - y, free ? 0 : Math.min(0, g + MOST - y) * (1 - bank)); if (d) own.fill(d, i * wide, (i + 1) * wide)
    }
    // --- the roads that lead it: along which cuts it lies in one of them, and where their middle lines meet
    const met = new Map<number, number[]>(), joints = new Map<number, number[]>(), core = new Float64Array(n).fill(-99), whose = new Int32Array(n).fill(-1), note = (m: Map<number, number[]>, k: number, ...v: number[]) => { const l = m.get(k); if (l) l.push(...v); else m.set(k, v) }
    for (let i = 0; i < n; i++) {
      if (close[i] <= -r.w - 1) continue; const p = s[i]; for (let u = i * wide; u < (i + 1) * wide; u++) { const q = seen[u]; if (q && q.deep > -0.02) note(met, q.of, p.along) }
      const m = wide & 1 ? seen[i * wide + (wide >> 1)] : at(p.x, p.z, r, base[i]); if (!m || m.of < 0) continue; core[i] = m.deep; whose[i] = m.of; if (m.mid > 1.3 || m.deep < -0.02) continue
      // Around a crossing both have one height. But two that meet with their ends and go the same way from there are the legs of a hairpin: soon each has its own.
      const o = roads[m.of]; let room = r.w + o.w + 4; if (o.road.kind === r.road.kind) for (const c of [o.cuts[0], o.cuts[o.cuts.length - 1]]) if ((c.x - p.x) ** 2 + (c.z - p.z) ** 2 < 2.5) for (const e of [s[0], s[n - 1]]) if (Math.abs(e.along - p.along) < 2 && (c.gx * p.gx + c.gz * p.gz) * (c === o.cuts[0] ? 1 : -1) * (e === s[0] ? 1 : -1) > 0.3) room = 2
      note(joints, m.of, p.along, room); note(met, m.of, p.along)
    }
    if (met.size) for (let i = 0; i < n; i++) if (close[i] > -NEAR) for (let j = 0; j < wide; j++) {
      const u = i * wide + j, q = seen[u], p = s[i]; if (!q || q.of < 0) continue; const deep = q.deep > -0.02; if (!deep) { let by = 1e9; for (const v of met.get(q.of) ?? NO) by = Math.min(by, Math.abs(v - p.along)); if (by > 5) continue }
      // Its own height at the nearest place of the leading road, and how much that one is higher.
      const o = s[Math.min(n - 1, i + 1)], m = s[Math.max(0, i - 1)], grade = (o.y - m.y) / (o.along - m.along || 1), d = q.y - (base[i] + ((q.qx - X[u]) * p.gx + (q.qz - Z[u]) * p.gz) * grade), miss = d - own[u]
      // So much it is bent there: more where they cross, and where its middle lies in the leading road. Beyond that a bank stays, and beyond twice that nothing is bent.
      let most = whose[i] === q.of ? TOGETHER + (CROSSING - TOGETHER) * Math.min(1, Math.max(0, 1 + core[i] / r.w)) : TOGETHER; const l = joints.get(q.of) ?? NO; for (let k = 0; k < l.length; k += 2) most = Math.max(most, CROSSING - Math.max(0, Math.abs(l[k] - p.along) - l[k + 1]) * 0.16)
      const rest = Math.min(Math.abs(miss), Math.max(0, 2 * (Math.abs(miss) - most))); if (rest >= Math.abs(miss)) continue
      to[u] = d - Math.sign(miss) * rest; pull[u] = deep ? FIRM : 3 / (q.deep * q.deep + 0.03); held[u] = rest < 0.05 ? 1 : 0; const top = base[i] + to[u] + (q.y - d - base[i]) + 0.03 + Math.max(0, -q.deep) * 0.7
      if (low[u] < top + 0.3) { roof[u] = top; if (low[u] > top) low[u] = top }
    }
    // Where it goes on from a road that is laid already, its first cut is the last one of that.
    for (const back of [0, 1]) {
      const i = back ? n - 1 : 0, p = s[i], o = ends.get(spot(p))?.find((e) => e.r.order < ready && mates.get(r)?.includes(e.r)); if (!o) continue; const q = o.r.cuts[o.back ? o.r.cuts.length - 1 : 0], dx = q.e[2] - q.e[0], dz = q.e[3] - q.e[1], ll = dx * dx + dz * dz || 1
      for (let u = i * wide; u < (i + 1) * wide; u++) { to[u] = across(q, ((X[u] - q.e[0]) * dx + (Z[u] - q.e[1]) * dz) / ll) - base[i]; pull[u] = FIRM; held[u] = 1 }
    }
    // A short one can reach the border with both ends: each of them rules as far as the middle.
    const both = (firm.get(r)?.length ?? 0) > 1
    for (const e of firm.get(r) ?? []) for (let k = 0; k < n; k++) {
      const i = e.back ? n - 1 - k : k, far = Math.abs(s[i].along - s[e.back ? n - 1 : 0].along); if (k && (!e.many || far > e.long || (both && far > (s[n - 1].along - s[0].along) / 2))) break
      for (let u = i * wide; u < (i + 1) * wide; u++) { to[u] = (e.many ? near_(e, X[u], Z[u]) : e.y) - base[i]; pull[u] = FIRM; up[u] = 0; held[u] = 1; low[u] = -1e9; roof[u] = 1e9 }
    }
    let d = bend(n, wide, long, step, own, to, pull)
    // --- the ground may still reach over it, at these places or between them
    const lift = (u: number, h: number) => { if (h > roof[u]) h = roof[u]; if ((pull[u] < FIRM || up[u]) && h > low[u]) low[u] = h }
    const mid = new Float64Array(all * 2).fill(NaN)
    for (let round = 0; round < 4; round++) {
      let bad = 0
      for (let i = 1; i < n; i++) for (let j = 0; j < wide; j++) {
        const u = i * wide + j, v = u - wide, a = base[i - 1] + d[v], b = base[i] + d[u], near = Math.min(a - low[v], b - low[u]), more = j < last
        if (near < 0.3) { let g = mid[u * 2]; if (g !== g) g = mid[u * 2] = ground((X[u] + X[v]) / 2, (Z[u] + Z[v]) / 2) + LEAST; const miss = g - (a + b) / 2; if (miss >= 0.01) { lift(v, a + miss); lift(u, b + miss) } }
        if (!more) continue; const e = base[i - 1] + d[v + 1], f = base[i] + d[u + 1]; if (Math.min(near, e - low[v + 1], f - low[u + 1]) > 0.3) continue
        let g = mid[u * 2 + 1]; if (g !== g) g = mid[u * 2 + 1] = ground((X[u] + X[v] + X[u + 1] + X[v + 1]) / 4, (Z[u] + Z[v] + Z[u + 1] + Z[v + 1]) / 4) + LEAST; const miss = g - (a + b + e + f) / 4; if (miss >= 0.01) { lift(v, a + miss); lift(u, b + miss); lift(v + 1, e + miss); lift(u + 1, f + miss) }
      }
      for (let i = 0, u = 0; i < n; i++) for (let j = 0; j < wide; j++, u++) { const miss = low[u] - base[i] - d[u]; if (miss <= 0 || (pull[u] >= FIRM && !up[u])) continue; if (miss > 0.004) bad++; to[u] = low[u] - base[i]; pull[u] = FIRM; up[u] = 1 }
      if (!bad) break; d = bend(n, wide, long, step, own, to, pull)
    }
    const H = new Float64Array(all); for (let i = 0, u = 0; i < n; i++) for (let j = 0; j < wide; j++, u++) H[u] = pull[u] >= FIRM ? base[i] + d[u] : Math.min(roof[u], Math.max(base[i] + d[u], low[u]))
    // Edges that wait in the corner of a bend have one height: that of a leading road, if one of them has it, else the mean.
    const bound = (u: number) => pull[u] >= FIRM && !up[u]
    for (const j of [0, last]) for (let i = 0, k = 1; i < n; i = k++) {
      const u = i * wide + j; let h = H[u], is = bound(u); while (k < n && Math.abs(X[k * wide + j] - X[u]) + Math.abs(Z[k * wide + j] - Z[u]) < 1e-6) { const v = k * wide + j, b = bound(v); if (k === n - 1 && b) h = H[v]; else if (!is) h = b ? H[v] : h + H[v]; is ||= b; k++ }
      if (!is) h = Math.max(h / (k - i), low[u]); for (let v = u; v < k * wide; v += wide) H[v] = h
    }

    // --- leave out what lies on a straight line anyway
    // A footpath may be a little less exact: a city has three hundred kilometres of them.
    const even = r.road.kind === ROAD.path ? 0.03 : 0.012, inn = (u: number) => seen[u]?.inn ?? -NEAR, open = (u: number) => seen[u]?.open ? 1 : 0, by = (p: number, q: number, v: number, t: number) => (v < -3.5 && p < -3.5 && q < -3.5) || Math.abs(p + (q - p) * t - v) < (Math.abs(v) < 1.5 ? 0.12 : 0.6)
    /** No leading road near, and no street that opens there. */
    const calm = s.map((_, i) => { if (close[i] > -NEAR) return false; for (let u = i * wide; u < (i + 1) * wide; u++) if (seen[u]?.open) return false; return true })
    const fits = (i: number, k: number): boolean => {
      const a = s[i], b = s[k], span = b.along - a.along, I = i * wide, K = k * wide, lone = calm[i] && calm[k]
      for (let q = i + 1; q < k; q++) {
        const m = s[q], t = (m.along - a.along) / span, Q = q * wide
        for (let j = 0; j < wide; j++) if (Math.abs(H[I + j] + (H[K + j] - H[I + j]) * t - H[Q + j]) >= even) return false
        for (let j = 0; j < 4; j++) if (Math.abs(a.e[j] + (b.e[j] - a.e[j]) * t - m.e[j]) >= 0.03) return false
        if (lone && calm[q]) continue
        if (!by(close[i], close[k], close[q], t)) return false
        for (let j = 0; j < wide; j++) if (Math.abs(open(I + j) + (open(K + j) - open(I + j)) * t - open(Q + j)) >= 0.3 || !by(inn(I + j), inn(K + j), inn(Q + j), t)) return false
        // Railings end where another road begins.
        if (bridge) for (let j = 0; j < wide; j += last) if (inn(Q + j) > 0 !== inn(Q + j - wide) > 0 || open(Q + j) !== open(Q + j - wide)) return false
      }
      return true
    }
    const keep: Cut[] = []; let i = 0
    for (;;) {
      const p = s[i], u = i * wide; p.h = []; p.inn = []; p.open = []; p.held = []; p.close = close[i]; for (let j = u; j < u + wide; j++) { p.h.push(H[j]); p.inn.push(inn(j)); p.open.push(open(j)); p.held.push(held[j]) }
      p.l = p.h[0]; p.r = p.h[last]; p.inL = p.inn[0]; p.inR = p.inn[last]; p.openL = p.open[0]; p.openR = p.open[last]; p.flat = p.close < -1.6 && p.h.every((h, j) => Math.abs(h - p.l - ((p.r - p.l) * j) / last) < 0.008); keep.push(p)
      if (i >= n - 1) return keep; let k = i + 1; for (const far of [24, 16, 11, 7, 5, 3, 2]) if (i + far < n && fits(i, i + far)) { k = i + far; break } else if (i + far >= n && n - 1 - i > 1 && n - 1 - i < far && fits(i, n - 1)) { k = n - 1; break }
      i = k
    }
  }

  /** Half a disc. It fills the corners where roads meet, and rounds off what ends in a field. */
  function end(r: Laid, back: boolean): Cap | null {
    const c = r.cuts[back ? r.cuts.length - 1 : 0]; if (r.goesOn[back ? 1 : 0] || r.road.bridge || r.road.kind === ROAD.rail || rim(c)) return null
    const g = back ? 1 : -1, l = Math.hypot(c.sx, c.sz), steps = r.w > 2 ? 6 : 4, o: Cap = { cut: c, x: [], z: [], h: [], inn: [], along: [], close: c.close }; let seen = false
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, u = Math.cos(t * Math.PI), v = Math.sin(t * Math.PI) * r.edge, only = i === 0 || i === steps, x = only ? c.e[i ? 2 : 0] : c.x + (c.sx / l) * u * r.edge + c.gx * g * v, z = only ? c.e[i ? 3 : 1] : c.z + (c.sz / l) * u * r.edge + c.gz * g * v, own = across(c, (1 - u) / 2), q = at(x, z, r, own)
      let h = only ? own : Math.max(own, ground(x, z) + LEAST, 2 * (ground((x + c.x) / 2, (z + c.z) / 2) + LEAST) - across(c, 0.5)); if (!only && q.of >= 0 && q.deep > -3 && Math.abs(q.y - own) < TOGETHER) { const k = Math.min(1, Math.max(0, -q.deep / 3)); h = q.y + (h - q.y) * k }
      o.x.push(x); o.z.push(z); o.h.push(h); o.inn.push(q.inn); o.along.push(c.along + v * g); o.close = Math.max(o.close, q.deep); if (q.inn <= UNDER) seen = true
    }
    return seen ? o : null
  }
}

/** The middle line with round corners, and how wide it is at each point. Heights are those of the package. */
function line(r: Road, w: number, edge: number, side: number): Cut[] {
  const q: number[][] = [], p = r.points, last = p.length - 3
  for (let i = 0; i <= last; i += 3) { const x = p[i] * side, z = p[i + 2] * side, l = q[q.length - 1]; if (l && Math.hypot(x - l[0], z - l[2]) < 0.4) { if (i === last && q.length > 1) q[q.length - 1] = [x, p[i + 1], z]; continue } q.push([x, p[i + 1], z]) }
  if (q.length < 2) return []
  const way = (a: number[], b: number[]) => { const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1; return [(b[0] - a[0]) / l, (b[2] - a[2]) / l, l] }, mix = (a: number[], b: number[], t: number) => a.map((v, k) => v + (b[k] - v) * t)
  const o: number[][] = [q[0]]
  for (let i = 1; i < q.length - 1; i++) {
    const b = q[i], f = way(o[o.length - 1], b), g = way(b, q[i + 1]), same = f[0] * g[0] + f[1] * g[1]
    // Points on a straight and even line say nothing.
    if (same > 0.99995 && Math.abs((b[1] - o[o.length - 1][1]) / f[2] - (q[i + 1][1] - b[1]) / g[2]) < 0.004) continue
    if (same > 0.94 || r.bridge) { o.push(b); continue }
    const far = Math.max(w * 1.6, 2) * (same < 0.3 ? 1.3 : 1), d = way(q[i - 1], b)[2], a = mix(b, q[i - 1], Math.min(far / d, 0.45)), c = mix(b, q[i + 1], Math.min(far / g[2], 0.45)), steps = same > 0.7 ? 2 : 4
    for (let t = 0; t <= steps; t++) { const u = t / steps; o.push(mix(mix(a, b, u), mix(b, c, u), u)) }
  }
  o.push(q[q.length - 1])
  const cuts: Cut[] = []; let along = 0
  o.forEach((c, i) => {
    const f = i ? way(o[i - 1], c) : null, g = i < o.length - 1 ? way(c, o[i + 1]) : null, a = f ?? g!, b = g ?? f!; let gx = a[0] + b[0], gz = a[1] + b[1]; const l = Math.hypot(gx, gz); if (l < 0.2) { gx = b[0]; gz = b[1] } else { gx /= l; gz /= l }
    if (f) along += f[2]
    const k = 1 / Math.max(gx * b[0] + gz * b[1], 0.55), y = c[1] + LIFT
    cuts.push({ x: c[0], y: c[1], z: c[2], sx: gz * k, sz: -gx * k, gx, gz, along, l: y, r: y, e: [c[0] + gz * k * edge, c[2] - gx * k * edge, c[0] - gz * k * edge, c[2] + gx * k * edge], h: [y, y], inn: [-NEAR, -NEAR], open: [0, 0], held: [0, 0], inL: -NEAR, inR: -NEAR, openL: 0, openR: 0, close: -NEAR, flat: true, bank: [false, false] })
    // In a tight bend the inner edge would run backwards and fold: it waits in its corner instead.
    if (i) { const m = cuts[i - 1], n = cuts[i]; for (const j of [0, 2]) if ((n.e[j] - m.e[j]) * a[0] + (n.e[j + 1] - m.e[j + 1]) * a[1] < 0.01) { n.e[j] = m.e[j]; n.e[j + 1] = m.e[j + 1] } }
  })
  return cuts
}

/** Where a road turns back so sharply that it would lie over itself, it is parted at the turn: then one leg leads the other, like two roads. */
function legs(c: Cut[], edge: number): Cut[][] {
  if (c.length < 2) return []
  /** The place of piece k, from corner k - 1 to k, that is nearest to a point: metres along, and how far that is. */
  const on = (k: number, x: number, z: number): [number, number, number] => { const a = c[k - 1], b = c[k], dx = b.x - a.x, dz = b.z - a.z, t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1))); return [a.along + (b.along - a.along) * t, Math.hypot(a.x + dx * t - x, a.z + dz * t - z), a.y + (b.y - a.y) * t] }
  for (let i = 1; i < c.length - 1; i++) for (let j = i + 1; j < c.length; j++) {
    const p = c[i - 1], q = c[i], a = c[j - 1], b = c[j]; let from = 0, to = 0, far = 1e9, rise = 0
    for (const [m, k, u] of [[p, j, 0], [q, j, 0], [a, i, 1], [b, i, 1]] as const) { const [s, d, y] = on(k, m.x, m.z), way = u ? m.along - s : s - m.along; if (way > 1.2 * edge && d < far) { far = d; from = u ? s : m.along; to = u ? m.along : s; rise = Math.abs(y - m.y) } }
    const way = to - from, back = (q.x - p.x) * (b.x - a.x) + (q.z - p.z) * (b.z - a.z) < -0.5 * Math.hypot(q.x - p.x, q.z - p.z) * Math.hypot(b.x - a.x, b.z - a.z)
    if (far > 2 * edge || (way < 1.8 * far + 2 * edge && !(back && far < 1.99 * edge && rise > 0.06))) { if (far < 1e9) while (j + 1 < c.length && c[j + 1].along - b.along < far - 2 * edge) j++; continue }
    const m = from + way / 2; let k = i; for (let n = i; n < j; n++) if (Math.abs(c[n].along - m) < Math.abs(c[k].along - m)) k = n
    return [c.slice(0, k + 1), ...legs(c.slice(k).map((q, n) => n ? q : { ...q, e: q.e.slice() }), edge)]
  }
  return [c]
}

/** This cut lies under another road from side to side. */
export const hidden = (c: Cut): boolean => c.inL > UNDER + 0.01 && c.inR > UNDER + 0.01

/**
 * The surface of the roads for feet and wheels: triangles of all roads that `wanted` lets through and that have their middle inside of a box, in metres of the square.
 * The same package is laid only once in each thread.
 */
export function surfaceIn(pack: Pack, side: number, x0: number, z0: number, x1: number, z1: number, wanted: (r: Road) => boolean = () => true): { points: Float32Array; index: Uint32Array } {
  const points: number[] = [], index: number[] = []
  for (const { road, skin } of layRoads(pack, side).roads) {
    if (!wanted(road)) continue
    const { corners: c, index: from } = skin, to = new Map<number, number>()
    for (let i = 0; i < skin.solid; i += 3) {
      const [a, b, d] = [from[i] * SEVEN, from[i + 1] * SEVEN, from[i + 2] * SEVEN], x = (c[a] + c[b] + c[d]) / 3, z = (c[a + 2] + c[b + 2] + c[d + 2]) / 3; if (x < x0 || x >= x1 || z < z0 || z >= z1) continue
      for (const k of [a, b, d]) { let n = to.get(k); if (n === undefined) { to.set(k, n = points.length / 3); points.push(c[k], c[k + 1], c[k + 2]) } index.push(n) }
    }
  }
  return { points: Float32Array.from(points), index: Uint32Array.from(index) }
}
