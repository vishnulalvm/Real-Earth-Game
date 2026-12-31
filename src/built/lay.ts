/**
 * Lays all roads of a square as ONE surface. In the package each road is level from side to side at its own height, so on a slope two that meet would make a step.
 * The larger road leads: it is laid first, only lifted where the ground reaches over it. Every other one takes the height of the road it runs into, and goes back to its own within `FADE` metres.
 * Pure calculation: the picture (roads.build.ts) and the solid world (`surfaceIn`) are made of the same cuts.
 */
import { heightIn, ROAD, type Pack, type Road } from '../data/pack'

/** Metres above the height in the package, which the ground reaches with up to 3 cm; metres beyond the width, where the edge wears out. */
export const LIFT = 0.06, WORN = 0.22
/** Metres within which a road goes back to its own height; metres between the places that are looked at; a bridge that is so much higher or lower does not meet a road but passes over it. */
const FADE = 25, STEP = 2.4, APART = 1.2
/** So many metres a road goes on under the edge of the one that leads it, which is worn and lets it be seen. */
export const UNDER = 0.3
/** Metres around a road in which others want to know of it. */
const NEAR = 4, CELL = 12

/** A cut across a road. */
export interface Cut {
  x: number; z: number; /** To the left hand; longer than 1 in a bend, so that the edges stay parallel. */ sx: number; sz: number; /** The way it goes. */ gx: number; gz: number; along: number
  /** Height in the package, and of the finished surface at the left and the right edge. */
  y: number; l: number; r: number
  /** The two edges, left x, z and right x, z. */
  e: number[]; /** ... and how far to the left of the middle they are: half the width, but less where the rest lies under another road. */ aL: number; aR: number
  /** For both edges: metres inside of a road that leads this one (less than 0: outside), and whether a smaller street opens there, 0 or 1. */
  inL: number; inR: number; openL: number; openR: number
}
export interface Laid { road: Road; /** Half its width, and half the width that is drawn. */ w: number; edge: number; order: number; cuts: Cut[]; /** It ends straight before another one of its kind, at the start and at the end. */ goesOn: [boolean, boolean] }
interface Seen { inn: number; y: number; deep: number; open: boolean; /** The piece whose height it is. */ line: number }
export interface Lay { roads: Laid[]; /** The height of any road but `but` at a place, NaN where none is, and how far inside of a leading road it lies. */ at: (x: number, z: number, own: Laid, y: number) => Seen }

const known = new WeakMap<Pack, { side: number; lay: Lay }>()
export function layRoads(pack: Pack, side: number): Lay { const k = known.get(pack); if (k?.side === side) return k.lay; const lay = make(pack, side); known.set(pack, { side, lay }); return lay }

function make(pack: Pack, side: number): Lay {
  const heights = pack.heights(), ground = (x: number, z: number) => heightIn(heights, pack.n, x / side, z / side), rim = (c: Cut) => c.x < 0.3 || c.z < 0.3 || c.x > side - 0.3 || c.z > side - 0.3
  const first = (r: Road) => r.kind === ROAD.rail ? -1 : r.kind
  // Rails lead all roads, for they cannot bend; then the larger class, bridges, and the wider one.
  const roads = pack.roads().filter((r) => r.points.length >= 6 && r.width > 0.2).map((road, i) => ({ road, i })).sort((a, b) => first(a.road) - first(b.road) || Number(b.road.bridge) - Number(a.road.bridge) || b.road.width - a.road.width || a.i - b.i)
    .map(({ road }): Laid => { const w = road.width / 2, edge = road.bridge ? w : road.kind === ROAD.rail ? Math.max(w, 1.6) + 0.4 : w + WORN; return { road, w, edge, order: 0, cuts: line(road, w, edge, side), goesOn: [false, false] } }).filter((r) => r.cuts.length > 1)
  roads.forEach((r, i) => { r.order = i })

  // --- what goes straight on in another piece of the same kind is one road
  const ends = new Map<number, { r: Laid; back: number; gx: number; gz: number }[]>(), mates = new Map<Laid, Laid[]>(), mate = (a: Laid, b: Laid) => { const l = mates.get(a); if (l) l.push(b); else mates.set(a, [b]) }
  for (const r of roads) for (const back of [0, 1]) { const c = r.cuts[back ? r.cuts.length - 1 : 0], g = back ? 1 : -1, k = Math.round(c.x * 10) * 65536 + Math.round(c.z * 10), e = { r, back, gx: c.gx * g, gz: c.gz * g }, list = ends.get(k); if (list) list.push(e); else ends.set(k, [e]) }
  for (const list of ends.values()) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { const a = list[i], b = list[j]; if (a.r !== b.r && a.r.road.kind === b.r.road.kind && a.gx * b.gx + a.gz * b.gz < -0.94) { mate(a.r, b.r); mate(b.r, a.r); if (list.length === 2 && Math.abs(a.r.w - b.r.w) < 0.1 && a.gx * b.gx + a.gz * b.gz < -0.998) a.r.goesOn[a.back] = b.r.goesOn[b.back] = true } }

  // --- a grid of all pieces, each in every cell that it comes near to
  const cells = new Map<number, number[]>(), lines: { r: Laid; a: Cut; b: Cut; start: boolean; end: boolean }[] = []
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
    for (const c of [r.cuts[0], r.cuts[r.cuts.length - 1]]) for (const k of cells.get((Math.floor(c.x / CELL) + 8) * 4096 + Math.floor(c.z / CELL) + 8) ?? []) {
      const { r: o, a, b, start, end } = lines[k]; if (o === r || done.has(o) || groups(o) !== groups(r)) continue
      const dx = b.x - a.x, dz = b.z - a.z, ll = dx * dx + dz * dz || 1, t = ((c.x - a.x) * dx + (c.z - a.z) * dz) / ll, far = Math.abs((c.x - a.x) * dz - (c.z - a.z) * dx) / Math.sqrt(ll), hem = 0.5 / Math.sqrt(ll)
      if (far < 0.5 && t > (start ? hem : -hem) && t < (end ? 1 - hem : 1 + hem)) visit(o)
    }
    order.push(r)
  }
  for (const r of roads) visit(r)
  order.forEach((r, i) => { roads[i] = r; r.order = i })
  /** Which roads have their heights already. */
  let ready = 0
  /** The finished height of a road, `along` metres from its start and `v` metres to the left: on the very triangles that are drawn. */
  const surface = (r: Laid, along: number, v: number): number => {
    const c = r.cuts; let lo = 0, hi = c.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c[m].along <= along) lo = m; else hi = m }
    const a = c[lo], b = c[hi], u = Math.min(1, Math.max(0, (along - a.along) / (b.along - a.along || 1))), aL = a.aL + (b.aL - a.aL) * u, aR = a.aR + (b.aR - a.aR) * u, q = Math.min(1, Math.max(0, (aL - v) / (aL - aR || 1)))
    return u + q <= 1 ? a.l + (b.l - a.l) * u + (a.r - a.l) * q : b.r + (a.r - b.r) * (1 - u) + (b.l - b.r) * (1 - q)
  }
  // Of each piece: where it starts, its direction, its length and half its width. One flat list, for this is asked some ten thousand times.
  const flat = new Float64Array(lines.length * 6); lines.forEach(({ r, a, b }, k) => { const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1; flat.set([a.x, a.z, dx / l, dz / l, l, r.road.kind === ROAD.rail ? r.w : r.edge], k * 6) })
  const at = (x: number, z: number, own: Laid, y: number): Seen => {
    const out: Seen = { inn: -NEAR, y: NaN, deep: -0.05, open: false, line: -1 }, list = cells.get((Math.floor(x / CELL) + 8) * 4096 + Math.floor(z / CELL) + 8); if (!list) return out
    const same = mates.get(own)
    for (const k of list) {
      const j = k * 6, px = x - flat[j], pz = z - flat[j + 1], v = px * flat[j + 3] - pz * flat[j + 2], wide = flat[j + 5], beyond = (v < 0 ? -v : v) - wide; if (beyond >= NEAR) continue
      const s = px * flat[j + 2] + pz * flat[j + 3], long = flat[j + 4], over = s < 0 ? -s : s > long ? s - long : 0; if (over >= NEAR + wide) continue
      const { r, a, b, start, end } = lines[k]; if (r === own) continue
      // At its ends a road is cut straight, in its bends it is round.
      const deep = over < 0.01 ? -beyond : (s < 0 ? start : end) ? -Math.sqrt(over * over + (beyond > 0 ? beyond * beyond : 0)) : wide - Math.sqrt(over * over + v * v); if (deep <= -NEAR) continue
      const laid = r.order < ready, better = laid && deep > out.deep, passes = own.road.bridge || r.road.bridge
      if (better || passes) { const t = Math.min(1, Math.max(0, s / long)), h = laid ? surface(r, a.along + (b.along - a.along) * t, v) : a.y + (b.y - a.y) * t + LIFT; if (passes && Math.abs(h - y) > APART) continue; if (better) { out.deep = deep; out.y = h; out.line = k } }
      if (r.road.kind === ROAD.rail || same?.includes(r)) continue
      if (r.order < own.order) { if (deep > out.inn) out.inn = deep } else if (deep > 0 && r.road.kind < ROAD.path && own.road.kind < ROAD.path) out.open = true
    }
    return out
  }
  /** The height of the road of a piece, led on in its plane to a place beside it. */
  const beside = (k: number, x: number, z: number): number => { const { r, a, b } = lines[k], dx = b.x - a.x, dz = b.z - a.z, long = Math.hypot(dx, dz) || 1, px = x - a.x, pz = z - a.z; return surface(r, a.along + ((px * dx + pz * dz) / (long * long)) * (b.along - a.along), (px * dz - pz * dx) / long) }

  for (const r of roads) { r.cuts = settle(r); ready = r.order + 1 }
  return { roads, at }

  /** Gives a road its heights: from the roads that lead it, from the ground, and else its own. */
  function settle(r: Laid): Cut[] {
    const s: Cut[] = [], left: Seen[] = [], right: Seen[] = [], c = r.cuts, mix = (a: number, b: number, t: number) => a + (b - a) * t
    const between = (a: Cut, b: Cut, t: number): Cut => ({ ...a, x: mix(a.x, b.x, t), z: mix(a.z, b.z, t), sx: mix(a.sx, b.sx, t), sz: mix(a.sz, b.sz, t), along: mix(a.along, b.along, t), y: mix(a.y, b.y, t), e: a.e.map((v, j) => mix(v, b.e[j], t)) })
    const add = (p: Cut) => { const y = p.y + LIFT, q = at(p.e[0], p.e[1], r, y), o = at(p.e[2], p.e[3], r, y); p.inL = q.inn; p.openL = q.open ? 1 : 0; p.inR = o.inn; p.openR = o.open ? 1 : 0; s.push(p); left.push(q); right.push(o) }
    /** The next cut, and before it one at each place where an edge crosses the edge of a leading road: exactly there both have the same height. */
    const next = (p: Cut) => {
      const a = s[s.length - 1], i = s.length; add(p); const cross: number[] = []
      for (const [m, n] of [[a.inL, p.inL], [a.inR, p.inR]]) if (m > 0 !== n > 0 && m > -NEAR && n > -NEAR) { const t = m / (m - n) + (m > 0 ? 0.03 : -0.03) / Math.abs(m - n); if (t > 0.02 && t < 0.98) cross.push(t) }
      if (!cross.length) return
      s.length = left.length = right.length = i; cross.sort((u, v) => u - v); for (const t of cross) if (t === cross[0] || t - cross[0] > 0.05) add(between(a, p, t)); add(p)
    }
    add(c[0])
    for (let i = 1; i < c.length; i++) { const a = c[i - 1], b = c[i], many = Math.max(1, Math.ceil((b.along - a.along) / STEP)); for (let k = 1; k <= many; k++) next(k === many ? b : between(a, b, k / many)) }
    const n = s.length, more = [new Float64Array(n), new Float64Array(n)], fixed = [new Uint8Array(n), new Uint8Array(n)]
    for (let i = 0; i < n; i++) {
      const p = s[i], y = p.y + LIFT; let q = left[i], o = right[i]; if (rim(p)) { fixed[0][i] = fixed[1][i] = 1; continue }
      // Where one side lies in another road, that corner goes back to the edge of that road: what would be under it is not made.
      if (p.inL > UNDER !== p.inR > UNDER && (p.inL > UNDER ? q : o).line >= 0) {
        const k = p.inL > UNDER ? 0 : 1, t = (UNDER - p.inL) / (p.inR - p.inL), v = mix(p.aL, p.aR, t), x = mix(p.e[0], p.e[2], t), z = mix(p.e[1], p.e[3], t), h = at(x, z, r, y)
        if (h.line >= 0) { p.e = p.e.slice(); p.e[k * 2] = x; p.e[k * 2 + 1] = z; if (k) { p.aR = v; p.inR = UNDER; right[i] = h } else { p.aL = v; p.inL = UNDER; left[i] = h } }
      }
      q = left[i]; o = right[i]
      if (q.line >= 0) { fixed[0][i] = 1; more[0][i] = q.y - y } if (o.line >= 0) { fixed[1][i] = 1; more[1][i] = o.y - y }
      // Where only one edge, or only the middle, lies in another road, the whole cut lies in the plane of that one: else it would tilt out of it.
      if (q.line < 0 || o.line < 0) { const m = q.line >= 0 ? q : o.line >= 0 ? o : at(p.x, p.z, r, y); if (m.line >= 0) for (const k of [0, 1]) if (!fixed[k][i]) { fixed[k][i] = 2; more[k][i] = beside(m.line, p.e[k * 2], p.e[k * 2 + 1]) - y } }
    }
    const fade = (t: number) => t >= 1 ? 0 : 1 - t * t * (3 - 2 * t)
    for (const k of [0, 1]) {
      const d = more[k], f = fixed[k]; let last = -1
      for (let i = 0; i <= n; i++) {
        if (i < n && !f[i]) continue
        const gap = last >= 0 && i < n ? Math.min(FADE, s[i].along - s[last].along) : FADE
        for (let j = last + 1; j < i; j++) d[j] = (last >= 0 ? d[last] * fade((s[j].along - s[last].along) / gap) : 0) + (i < n ? d[i] * fade((s[i].along - s[j].along) / gap) : 0)
        last = i
      }
      for (let i = 0; i < n; i++) if (k) s[i].r = s[i].y + LIFT + d[i]; else s[i].l = s[i].y + LIFT + d[i]
    }
    // The ground may reach over it in rare places (not over a bridge, which has none): lift the edge that is nearer, and lead gently up to there.
    const up = [new Float64Array(n), new Float64Array(n)], places = r.w > 2.6 ? [0, 0.25, 0.5, 0.75, 1] : r.w > 1 ? [0, 0.5, 1] : [0.5]
    for (let i = 0; i < n; i++) { const p = s[i]; if (rim(p) || r.road.bridge) continue; for (const q of places) {
      const miss = Math.min(ground(mix(p.e[0], p.e[2], q), mix(p.e[1], p.e[3], q)) + 0.035 - mix(p.l, p.r, q), 3); if (miss <= 0) continue
      const a = fixed[0][i] === 1 ? 0 : 1 - q, b = fixed[1][i] === 1 ? 0 : q, both = a * a + b * b; if (both < 0.05) continue
      up[0][i] = Math.max(up[0][i], Math.min(miss * 2, (miss * a) / both)); up[1][i] = Math.max(up[1][i], Math.min(miss * 2, (miss * b) / both))
    } }
    for (const k of [0, 1]) { const u = up[k], f = fixed[k]; for (let i = 1; i < n; i++) if (f[i] !== 1) u[i] = Math.max(u[i], u[i - 1] - (s[i].along - s[i - 1].along) * 0.05); for (let i = n - 2; i >= 0; i--) if (f[i] !== 1) u[i] = Math.max(u[i], u[i + 1] - (s[i + 1].along - s[i].along) * 0.05); 
      // ... but not as a wall right beside the road that leads: from there it may rise by 0.7 m in one metre.
      for (const back of [false, true]) { let far = 1e9; for (let j = 0; j < n; j++) { const i = back ? n - 1 - j : j; if (j) far += Math.abs(s[i].along - s[back ? i + 1 : i - 1].along); if (f[i] === 1) far = 0; u[i] = Math.min(u[i], far * 0.7) } }
      for (let i = 0; i < n; i++) if (k) s[i].r += u[i]; else s[i].l += u[i] }
    // Edges that wait in the corner of a bend have one height.
    for (const back of [false, true]) for (let j = 1; j < n; j++) { const i = back ? n - j : j, a = s[i - 1], b = s[i]; if (Math.abs(a.e[0] - b.e[0]) + Math.abs(a.e[1] - b.e[1]) < 1e-6) a.l = b.l = Math.max(a.l, b.l); if (Math.abs(a.e[2] - b.e[2]) + Math.abs(a.e[3] - b.e[3]) < 1e-6) a.r = b.r = Math.max(a.r, b.r) }

    // --- leave out what lies on a straight line anyway
    const keep: Cut[] = [s[0]]
    for (let i = 0; i < n - 1;) {
      let j = i + 1
      for (; j < n - 1 && j - i < 24; j++) {
        const a = s[i], b = s[j + 1], long = b.along - a.along; let fits = true
        for (let k = i + 1; k <= j && fits; k++) {
          const m = s[k], t = (m.along - a.along) / long, o = (p: number, q: number, v: number) => Math.abs(p + (q - p) * t - v), near = (p: number, q: number, v: number) => (v < -3.5 && p < -3.5 && q < -3.5) || o(p, q, v) < (Math.abs(v) < 1.5 ? 0.12 : 0.6)
          fits = o(a.aL, b.aL, m.aL) < 0.05 && o(a.aR, b.aR, m.aR) < 0.05 && o(a.l, b.l, m.l) < 0.012 && o(a.r, b.r, m.r) < 0.012 && o(a.e[0], b.e[0], m.e[0]) < 0.03 && o(a.e[1], b.e[1], m.e[1]) < 0.03 && o(a.e[2], b.e[2], m.e[2]) < 0.03 && o(a.e[3], b.e[3], m.e[3]) < 0.03 && o(a.openL, b.openL, m.openL) < 0.3 && o(a.openR, b.openR, m.openR) < 0.3 && near(a.inL, b.inL, m.inL) && near(a.inR, b.inR, m.inR)
          // Railings end where another road begins.
          if (r.road.bridge && (m.inL > 0 !== s[k - 1].inL > 0 || m.inR > 0 !== s[k - 1].inR > 0 || m.openL !== s[k - 1].openL || m.openR !== s[k - 1].openR)) fits = false
        }
        if (!fits) break
      }
      keep.push(s[j]); i = j
    }
    return keep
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
    cuts.push({ x: c[0], y: c[1], z: c[2], sx: gz * k, sz: -gx * k, gx, gz, along, l: y, r: y, e: [c[0] + gz * k * edge, c[2] - gx * k * edge, c[0] - gz * k * edge, c[2] + gx * k * edge], aL: edge, aR: -edge, inL: -NEAR, inR: -NEAR, openL: 0, openR: 0 })
    // In a tight bend the inner edge would run backwards and fold: it waits in its corner instead.
    if (i) { const m = cuts[i - 1], n = cuts[i]; for (const j of [0, 2]) if ((n.e[j] - m.e[j]) * a[0] + (n.e[j + 1] - m.e[j + 1]) * a[1] < 0.01) { n.e[j] = m.e[j]; n.e[j + 1] = m.e[j + 1] } }
  })
  return cuts
}

/** This cut lies under another road from side to side. */
export const hidden = (c: Cut): boolean => c.inL > UNDER + 0.01 && c.inR > UNDER + 0.01

/**
 * The surface of the roads as it is drawn, for feet and wheels: triangles of all roads that `wanted` lets through and whose pieces have their middle inside of a box, in metres of the square.
 * The same package is laid only once in each thread.
 */
export function surfaceIn(pack: Pack, side: number, x0: number, z0: number, x1: number, z1: number, wanted: (r: Road) => boolean = () => true): { points: Float32Array; index: Uint32Array } {
  const points: number[] = [], index: number[] = []
  for (const { road, cuts } of layRoads(pack, side).roads) {
    if (!wanted(road)) continue
    for (let i = 1; i < cuts.length; i++) {
      const a = cuts[i - 1], b = cuts[i], x = (a.x + b.x) / 2, z = (a.z + b.z) / 2; if (hidden(a) && hidden(b)) continue; if (x < x0 || x >= x1 || z < z0 || z >= z1) continue
      // Inside of the road that leads it there is only that one, in the picture as well.
      const q = [[a.e[0], a.l, a.e[1], a.inL], [a.e[2], a.r, a.e[3], a.inR], [b.e[0], b.l, b.e[1], b.inL], [b.e[2], b.r, b.e[3], b.inR]]
      for (const t of [[1, 3, 2], [1, 2, 0]]) {
        const p = t.map((v) => q[v]), out: number[][] = []
        for (let k = 0; k < 3; k++) { const m = p[k], o = p[(k + 1) % 3]; if (m[3] <= UNDER) out.push(m); if (m[3] <= UNDER !== o[3] <= UNDER) { const u = (UNDER - m[3]) / (o[3] - m[3]); out.push(m.map((v, j) => v + (o[j] - v) * u)) } }
        if (out.length < 3) continue
        const k = points.length / 3; for (const m of out) points.push(m[0], m[1], m[2]); for (let j = 2; j < out.length; j++) index.push(k, k + j - 1, k + j)
      }
    }
  }
  return { points: Float32Array.from(points), index: Uint32Array.from(index) }
}
