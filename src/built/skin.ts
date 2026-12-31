/** Makes triangles of a laid road, and cuts away what lies inside of the roads that lead it. The corners at the cut have the very height of the leading road there: no step, no gap. Pure calculation. */
import type { Cap, Cut, Laid } from './lay'

/** Numbers for each corner: x, y, z, metres to the left of the middle, metres along, metres inside of a leading road, and whether a street opens there. */
export const SEVEN = 7
/** The triangles: first the surface up to `top`, then the banks where it stands over or under a road beside it up to `banks`, the slopes down to the ground up to `solid`, and last what only the picture needs, under the worn edge of the leading road. */
export interface Skin { corners: number[]; index: number[]; top: number; banks: number; solid: number }
/** A piece of a leading road seen from above: corners, heights there, and for each side from corner k to the next the cut that lies on it, if any. */
export interface Face { x: number[]; z: number[]; h: number[]; rows: (Cut | null)[]; of: Laid; mid: number; /** For each side a, b, c: a * x + b * z + c is how far inside of it a place lies. */ side: Float64Array; /** Least and most x, least and most z. */ box: number[] }
/** What may lie under or over a place: see `at` in lay.ts. */
export type Look = (x: number, z: number, y: number) => { inn: number; y: number; deep: number }

/** Metres up to which a corner at the cut is simply brought to the leading road, and the same where the road is bent to it anyway; more than that is a bank. */
const SNAP = 0.12, HELP = 0.7, FINE = 0.002
/** Two roads so far above each other cross without touching. With a bridge it is less. */
const OVER = 8, OVER_BRIDGE = 1.2

/** Height of a cut at a share of its width from the left. */
export function across(c: Cut, t: number): number { const n = c.h.length - 1, f = Math.min(1, Math.max(0, t)) * n, i = Math.min(n - 1, Math.floor(f)); return c.h[i] + (c.h[i + 1] - c.h[i]) * (f - i) }

function face(of: Laid, x: number[], z: number[], h: number[], rows: (Cut | null)[], out: Face[]): void {
  // Edges that wait in a bend give two corners at one place: one is enough.
  for (let i = x.length - 1; i >= 0; i--) { const j = (i + 1) % x.length; if (x.length > 2 && Math.abs(x[i] - x[j]) + Math.abs(z[i] - z[j]) < 1e-4) { for (const l of [x, z, h, rows]) l.splice(i, 1) } }
  let way = 0, mid = 0; const n = x.length, side = new Float64Array(n * 3); if (n < 3) return; for (let i = 0; i < n; i++) { const j = (i + 1) % n; way += x[i] * z[j] - x[j] * z[i]; mid += h[i] / n } if (Math.abs(way) < 0.002) return
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, dx = x[j] - x[i], dz = z[j] - z[i], l = (Math.sqrt(dx * dx + dz * dz) || 1) * Math.sign(way); side[i * 3] = -dz / l; side[i * 3 + 1] = dx / l; side[i * 3 + 2] = (dz * x[i] - dx * z[i]) / l }
  out.push({ x, z, h, rows, of, mid, side, box: [Math.min(...x), Math.max(...x), Math.min(...z), Math.max(...z)] })
}
/** The pieces of a finished road, for those that it leads. */
export function facesOf(r: Laid): Face[] {
  const out: Face[] = []
  for (let i = 1; i < r.cuts.length; i++) {
    const a = r.cuts[i - 1], b = r.cuts[i], x = [a.e[0], b.e[0], b.e[2], a.e[2]], z = [a.e[1], b.e[1], b.e[3], a.e[3]], h = [a.l, b.l, b.r, a.r]; let more = 0, less = 0
    for (let k = 0; k < 4; k++) { const p = (k + 1) & 3, q = (k + 2) & 3, c = (x[p] - x[k]) * (z[q] - z[p]) - (z[p] - z[k]) * (x[q] - x[p]); if (c > 1e-4) more++; if (c < -1e-4) less++ }
    if (more && less) { face(r, [x[0], x[1], x[2]], [z[0], z[1], z[2]], [h[0], h[1], h[2]], [null, b, null], out); face(r, [x[0], x[2], x[3]], [z[0], z[2], z[3]], [h[0], h[2], h[3]], [null, null, a], out) } else face(r, x, z, h, [null, b, null, a], out)
  }
  return out
}
export function capFaces(r: Laid, caps: Cap[]): Face[] { const out: Face[] = []; for (const c of caps) face(r, c.x, c.z, c.h, c.x.map((_, i) => i === c.x.length - 1 ? c.cut : null), out); return out }
/** Puts the second into the first. */
export function join(a: Skin, b: Skin): void {
  const n = a.corners.length / SEVEN, i = b.index.map((v) => v + n), { index: o, top, solid } = a; for (const v of b.corners) a.corners.push(v)
  a.index = [...o.slice(0, top), ...i.slice(0, b.top), ...o.slice(top, solid), ...i.slice(b.top, b.solid), ...o.slice(solid), ...i.slice(b.solid)]; a.top += b.top; a.banks = a.solid += b.solid
}

/** x, z, y, left, along, inn, open, whether it is bent to the leading road, and the height of that one and its order where the corner lies on its edge, else NaN. */
type Corner = number[]
const HELD = 7, LEAD = 8, BY = 9
/** On the edges of two of them the one that leads the other counts. */
const led = (c: Corner, h: number, f: Face): void => { if (!(c[BY] < f.of.order)) { c[LEAD] = h; c[BY] = f.of.order } }
const mix = (a: Corner, b: Corner, t: number): Corner => { const o = [0, 0, 0, 0, 0, 0, 0, 0, NaN, NaN]; for (let k = 0; k < LEAD; k++) o[k] = a[k] + (b[k] - a[k]) * t; return o }
/** Height of a face on its side k, `t` from corner k to the next. */
const rim = (f: Face, k: number, t: number): number => { const c = f.rows[k], j = (k + 1) % f.x.length; if (!c || c.flat) return f.h[k] + (f.h[j] - f.h[k]) * t; const back = Math.abs(f.x[k] - c.e[0]) + Math.abs(f.z[k] - c.e[1]) > 1e-6; return across(c, back ? 1 - t : t) }
/** Metres that a place lies inside of the line through side k of a face. */
const inner = (f: Face, k: number, x: number, z: number): number => f.side[k * 3] * x + f.side[k * 3 + 1] * z + f.side[k * 3 + 2]

/** Do they lie apart? Then there is a side of one of them with all of the other beyond it. */
function apart(p: Corner[], f: Face): boolean {
  const m = f.x.length, n = p.length; for (let k = 0; k < m; k++) { let i = 0; while (i < n && inner(f, k, p[i][0], p[i][1]) <= FINE) i++; if (i === n) return true }
  let way = 0; for (let i = 0; i < n; i++) { const a = p[i], b = p[i + 1 < n ? i + 1 : 0]; way += a[0] * b[1] - b[0] * a[1] }
  for (let i = 0; i < n; i++) { const a = p[i], b = p[i + 1 < n ? i + 1 : 0], dx = b[0] - a[0], dz = b[1] - a[1], hem = FINE * Math.sqrt(dx * dx + dz * dz), g = way < 0 ? -1 : 1; let k = 0; while (k < m && g * (dx * (f.z[k] - a[1]) - dz * (f.x[k] - a[0])) <= hem) k++; if (k === m) return true }
  return false
}
/** Height of a face at a place on its rim, else NaN. */
function touch(f: Face, x: number, z: number): number { let k = -1; for (let i = 0; i < f.x.length; i++) { const v = inner(f, i, x, z); if (v < -0.003) return NaN; if (v < 0.003) k = i } if (k < 0) return NaN; const j = (k + 1) % f.x.length, l = Math.hypot(f.x[j] - f.x[k], f.z[j] - f.z[k]) || 1; return rim(f, k, Math.min(1, Math.hypot(x - f.x[k], z - f.z[k]) / l)) }
/** Height of a face at a place inside of it, else NaN. */
function tall(f: Face, x: number, z: number): number {
  const n = f.x.length, d = (k: number) => Math.max(0, inner(f, k, x, z)); if (n > 4) return NaN
  if (n === 3) { let y = 0; for (let k = 0; k < 3; k++) y += (f.h[(k + 2) % 3] * d(k)) / (inner(f, k, f.x[(k + 2) % 3], f.z[(k + 2) % 3]) || 1); return y }
  // Its corners: left and left of the next cut, right of that and right.
  const l = d(0), b = d(1), r = d(2), a = d(3), s = l / (l + r || 1), t = a / (a + b || 1), p = f.rows[3], q = f.rows[1]; return (p ? across(p, s) : f.h[0] + (f.h[3] - f.h[0]) * s) * (1 - t) + (q ? across(q, s) : f.h[1] + (f.h[2] - f.h[1]) * s) * t
}
/** Does all of it lie inside? */
const within = (p: Corner[], f: Face): boolean => { for (let k = 0; k < f.x.length; k++) for (const c of p) if (inner(f, k, c[0], c[1]) < -FINE) return false; return true }
/** Parts a piece along side k of a face: what lies beyond it, and what lies inside. */
function part(p: Corner[], f: Face, k: number): [Corner[] | null, Corner[] | null] {
  const s: number[] = []; let most = -1e9, least = 1e9; for (const c of p) { const v = inner(f, k, c[0], c[1]); s.push(v); if (v > most) most = v; if (v < least) least = v }
  if (least > -FINE) return [null, p]
  const j = (k + 1) % f.x.length, dx = f.x[j] - f.x[k], dz = f.z[j] - f.z[k], ll = dx * dx + dz * dz || 1, hem = 0.003 / Math.sqrt(ll)
  /** A corner on the line, and on the side itself, knows how high the leading road is there. */
  const on = (c: Corner): Corner => { const t = ((c[0] - f.x[k]) * dx + (c[1] - f.z[k]) * dz) / ll; if (t > -hem && t < 1 + hem) { c = c.slice(); led(c, rim(f, k, Math.min(1, Math.max(0, t))), f) } return c }
  if (most <= FINE) return [p.map((c, i) => s[i] > -FINE ? on(c) : c), null]
  const out: Corner[] = [], inn: Corner[] = []
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], u = s[i], v = s[(i + 1) % p.length]
    if (Math.abs(u) <= FINE) { const c = on(a); out.push(c); inn.push(c) } else if (u > 0) inn.push(a); else out.push(a)
    if ((u > FINE && v < -FINE) || (u < -FINE && v > FINE)) { const c = on(mix(a, b, u / (u - v))); out.push(c); inn.push(c) }
  }
  return [out.length > 2 ? out : null, inn.length > 2 ? inn : null]
}
const size = (p: Corner[]): number => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1] } return Math.abs(s) / 2 }

/** Between two rows of places, from the left to the right: triangles that use every place. */
function* between(a: Corner[], b: Corner[]): Generator<[Corner, Corner, Corner]> {
  let i = 0, j = 0; const n = a.length - 1, m = b.length - 1
  while (i < n || j < m) if (j >= m || (i < n && (i + 1) * m <= (j + 1) * n)) { yield [a[i], a[i + 1], b[j]]; i++ } else { yield [a[i], b[j + 1], b[j]]; j++ }
}

/** The skin of a road, or of its round ends. `near` gives the pieces of leading roads in a box. `under`: how far inside of one a road is still drawn. */
export function skinOf(r: Laid, caps: Cap[] | null, near: (x0: number, z0: number, x1: number, z1: number) => Face[], look: Look, under: number): Skin {
  const corners: number[] = [], index: number[] = [], banks: number[] = [], below: number[] = [], places = new Map<number, number>()
  const put = (c: Corner): number => {
    const key = Math.round(c[0] * 500 + 2e4) * 2097152 + Math.round(c[1] * 500 + 2e4), k = places.get(key)
    if (k !== undefined) { const i = k * SEVEN; if (Math.abs(corners[i + 1] - c[2]) < 0.002 && Math.abs(corners[i + 3] - c[3]) < 0.05 && Math.abs(corners[i + 4] - c[4]) < 0.5 && Math.abs(corners[i + 5] - c[5]) < 0.05) return k }
    const n = corners.length / SEVEN; corners.push(c[0], c[2], c[1], c[3], c[4], c[5], c[6]); places.set(key, n); return n
  }
  /** Faces up. */
  const tri = (to: number[], a: Corner, b: Corner, c: Corner) => { const w = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (Math.abs(w) < 1e-6) return; const i = put(a), j = put(b), k = put(c); if (i === j || j === k || k === i) return; if (w > 0) to.push(i, k, j); else to.push(i, j, k) }
  const fan = (to: number[], p: Corner[], full: boolean) => {
    if (p.length === 3) { tri(to, p[0], p[1], p[2]); return }
    if (!full) { for (let i = 2; i < p.length; i++) tri(to, p[0], p[i - 1], p[i]); return }
    const m = p.reduce((s, c) => s.map((v, k) => v + c[k] / p.length), [0, 0, 0, 0, 0, 0, 0, 0, NaN, NaN]); for (let i = 0; i < p.length; i++) tri(to, m, p[i], p[(i + 1) % p.length])
  }
  const row = (c: Cut): Corner[] => { const n = c.h.length - 1, out: Corner[] = []; for (let i = 0; i <= n; i += c.flat ? n : 1) { const t = i / n; out.push([c.e[0] + (c.e[2] - c.e[0]) * t, c.e[1] + (c.e[3] - c.e[1]) * t, c.h[i], r.edge * (1 - 2 * t), c.along, c.inn[i], c.open[i], c.held[i], NaN, NaN]) } return out }

  /** Brings the corners at the cut to the leading road, and makes the triangles. */
  function finish(o: Corner[], more: boolean, faces: Face[]): void {
    const gap: number[] = []; for (let i = 0; i < o.length; i++) {
      // A corner that only touches a leading road takes its height as well, for the piece beside this one may be cut there.
      const c = o[i] = o[i].slice(); for (const f of faces) { const h = touch(f, c[0], c[1]); if (h === h) led(c, h, f) } const d = c[LEAD] - c[2]; c[5] = Math.min(0, c[5]); gap.push(0); if (Number.isNaN(d)) continue; if (Math.abs(d) <= (c[HELD] > 0.2 ? HELP : SNAP)) c[2] = c[LEAD]; else gap[i] = d }
    fan(index, o, more)
    // A bank from its edge to the leading road.
    for (let i = 0; i < o.length; i++) {
      const j = (i + 1) % o.length, a = o[i], b = o[j]; if ((!gap[i] && !gap[j]) || Number.isNaN(a[LEAD]) || Number.isNaN(b[LEAD]) || Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.02) continue
      if (!faces.some((f) => f.x.some((_, k) => { const m = (k + 1) % f.x.length, dx = f.x[m] - f.x[k], dz = f.z[m] - f.z[k], ll = dx * dx + dz * dz || 1, t = ((a[0] + b[0]) / 2 - f.x[k]) * dx + ((a[1] + b[1]) / 2 - f.z[k]) * dz; return t > 0 && t < ll && Math.abs(inner(f, k, a[0], a[1])) < 0.005 && Math.abs(inner(f, k, b[0], b[1])) < 0.005 }))) continue
      const n = corners.length / SEVEN; for (const c of [a, b]) corners.push(c[0], c[2], c[1], c[3], c[4], -4, 0, c[0], c[LEAD], c[1], c[3], c[4], -4, 0)
      // It looks away from the higher one of the two.
      const s = (b[0] - a[0]) * (o.reduce((v, c) => v + c[1], 0) / o.length - a[1]) - (b[1] - a[1]) * (o.reduce((v, c) => v + c[0], 0) / o.length - a[0]); if (s > 0) banks.push(n, n + 2, n + 1, n + 1, n + 2, n + 3); else banks.push(n, n + 1, n + 2, n + 1, n + 3, n + 2)
    }
  }
  function piece(p: Corner[]): void {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y = 0; for (const c of p) { if (c[0] < x0) x0 = c[0]; if (c[0] > x1) x1 = c[0]; if (c[1] < z0) z0 = c[1]; if (c[1] > z1) z1 = c[1]; y += c[2] / p.length }
    const around = near(x0, z0, x1, z1).filter((f) => Math.abs(f.mid - y) < (f.of.road.bridge || r.road.bridge ? OVER_BRIDGE : OVER)), faces = around.filter((f) => !apart(p, f))
    if (!faces.length) { finish(p, false, around); return }
    let all = [p]; const inside: [Corner[], Face][] = []
    for (const f of faces) {
      const next: Corner[][] = []
      for (const q of all) {
        if (all.length > 1 && apart(q, f)) { next.push(q); continue } if (within(q, f)) { inside.push([q, f]); continue }
        let rest: Corner[] | null = q; for (let k = 0; k < f.x.length && rest; k++) { const [o, i]: [Corner[] | null, Corner[] | null] = part(rest, f, k); if (o) next.push(o); rest = i }
        if (rest) inside.push([rest, f])
      }
      all = next
    }
    for (const q of all) {
      if (size(q) < 3e-4) continue
      // Corners of the leading roads that lie on a side of the piece belong to it.
      const o: Corner[] = []; let more = false
      for (let i = 0; i < q.length; i++) {
        const a = q[i], b = q[(i + 1) % q.length], dx = b[0] - a[0], dz = b[1] - a[1], ll = dx * dx + dz * dz, on: [number, number, Face][] = []; o.push(a); if (ll < 1e-4) continue
        for (const f of faces) for (let k = 0; k < f.x.length; k++) { const px = f.x[k] - a[0], pz = f.z[k] - a[1], t = (px * dx + pz * dz) / ll; if (t > 0 && t < 1 && t * t * ll > 2e-5 && (1 - t) * (1 - t) * ll > 2e-5 && (px * dz - pz * dx) ** 2 < 6e-6 * ll && !on.some((v) => { if (Math.abs(v[0] - t) * Math.sqrt(ll) > 0.004) return false; if (f.of.order < v[2].of.order) { v[1] = f.h[k]; v[2] = f } return true })) on.push([t, f.h[k], f]) }
        for (const [t, h, f] of on.sort((u, v) => u[0] - v[0])) { const c = mix(a, b, t); led(c, h, f); o.push(c); more = true }
      }
      finish(o, more, around)
    }
    for (const [q, f] of inside) {
      if (size(q) < 0.01) continue
      // With only one leading road here the piece itself tells how far inside of it a corner lies. Most lie deeper than what is drawn.
      const rail = f.of.road.kind === 8, one = !rail && f.x.length === 4 && faces.every((g) => g.of === f.of), deep = (c: Corner) => Math.min(inner(f, 0, c[0], c[1]), inner(f, 2, c[0], c[1])); if (one && q.every((c) => deep(c) >= under)) continue
      let least = 1e9; const o = q.map((c) => { const h = tall(f, c[0], c[1]), v = one ? Math.max(0, deep(c)) : 0, s = one ? { inn: v, deep: v, y: h } : look(c[0], c[1], c[2]), d = Math.max(0, s.deep), e = c.slice(), y = Number.isNaN(s.y) ? h : h < s.y && !rail ? h : s.y; if (!Number.isNaN(y)) e[2] = rail ? y + Math.min(0.012, d * 0.1) : y - Math.min(0.03, d * 0.1); e[5] = s.inn; least = Math.min(least, s.inn); return e })
      // What is hidden, but not by the road that is seen there first, is not needed: it would be drawn at its own height.
      if (rail || (least < under && least > -0.1)) fan(below, o, false)
    }
  }

  if (!caps) {
    const c = r.cuts, free = (i: number) => i > 0 && i < c.length && c[i - 1].close < -1.6 && c[i].close < -1.6; let last: number[] | null = null
    for (let i = 1; i < c.length; i++) {
      const a = c[i - 1], b = c[i]
      if (!free(i)) { last = null; let least = 1e9; for (const q of [a, b]) for (const v of q.inn) least = Math.min(least, v); if (least > under + 0.01) continue; for (const t of between(row(a), row(b))) piece(t); continue }
      // Far from all others, which is most of it: straight from cut to cut.
      const line = (q: Cut, known: boolean) => row(q).map((v) => { if (known) return put(v); corners.push(v[0], v[2], v[1], v[3], v[4], v[5], v[6]); return corners.length / SEVEN - 1 }), p = last ?? line(a, i > 1), q = line(b, i + 1 < c.length && !free(i + 1)); let k = 0, m = 0; const n = p.length - 1, o = q.length - 1
      while (k < n || m < o) if (m >= o || (k < n && (k + 1) * o <= (m + 1) * n)) { index.push(p[k + 1], q[m], p[k]); k++ } else { index.push(p[k], q[m + 1], q[m]); m++ }
      last = q
    }
  }
  else for (const c of caps) cap(c)
  const top = index.length; index.push(...banks); const solid = index.length; index.push(...below)
  return { corners, index, top, banks: solid, solid }

  function cap(c: Cap): void {
    // The middle of the last cut must be a corner here, for the look of the road is counted from there.
    const inside = row(c.cut).map((q) => { q[3] = Math.abs(q[3]); q[4] = c.along[0]; return q }); if (!inside.some((q) => q[3] < 0.01)) { const m = inside.length >> 1; inside.splice(m, 0, mix(inside[m - 1], inside[m], 0.5)); inside[m][3] = 0; if (inside.length === 3) inside[m][2] = across(c.cut, 0.5) }
    const out = c.x.map((x, i): Corner => [x, c.z[i], c.h[i], r.edge, c.along[i], c.inn[i], 1, 1, NaN, NaN]); for (const t of between(inside, out)) if (size(t) > 1e-4) { if (c.close < -1.6) fan(index, t, false); else piece(t) }
  }
}
