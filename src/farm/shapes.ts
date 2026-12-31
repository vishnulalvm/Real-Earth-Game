/** The shapes of the farm as plain arrays: earth with its walls, water, hills of rice, gate, board and sacks. Metres from the middle of the field, y from its mean height. No pictures here. */
import { seeded } from '../plants/random'
import type { Found, Plot } from './find'

export interface Mesh3 { position: Float32Array; normal: Float32Array; index: Uint32Array; more: Record<string, [Float32Array, number]> }
type Height = (x: number, z: number) => number
/** The walls: from outside to inside, metres from the edge, and how high. */
export const WALL = { high: 0.3, foot: 0.42, top: 0.86, inner: 1.12 }
/** So much above the land around, or the two would flicker. */
const LIFT = 0.05
const ramp = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
const wobble = (x: number, z: number) => Math.sin(x * 1.3 + Math.sin(z * 0.9) * 1.7) * 0.5 + Math.sin(z * 1.7 + x * 0.6) * 0.5

class Grid {
  p: number[] = []; i: number[] = []; more: Record<string, [number[], number]>
  constructor(more: Record<string, number>) { this.more = Object.fromEntries(Object.entries(more).map(([k, n]) => [k, [[], n]])) }
  /** A net over two rows of numbers. `at` gives the point and what else belongs to it. */
  net(us: number[], vs: number[], at: (u: number, v: number) => { p: [number, number, number]; more: number[][] }): void {
    const start = this.p.length / 3, w = us.length
    for (const v of vs) for (const u of us) { const r = at(u, v); this.p.push(...r.p); Object.values(this.more).forEach((m, k) => m[0].push(...r.more[k])) }
    for (let j = 0; j < vs.length - 1; j++) for (let i = 0; i < w - 1; i++) { const a = start + j * w + i; this.i.push(a, a + w, a + 1, a + 1, a + w, a + w + 1) }
  }
  done(): Mesh3 {
    const position = new Float32Array(this.p), index = new Uint32Array(this.i), normal = new Float32Array(position.length)
    for (let k = 0; k < index.length; k += 3) { const [a, b, c] = [index[k] * 3, index[k + 1] * 3, index[k + 2] * 3], [ux, uy, uz] = [0, 1, 2].map((q) => position[b + q] - position[a + q]), [vx, vy, vz] = [0, 1, 2].map((q) => position[c + q] - position[a + q]), n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; for (const o of [a, b, c]) for (let q = 0; q < 3; q++) normal[o + q] += n[q] }
    for (let k = 0; k < normal.length; k += 3) { const l = Math.hypot(normal[k], normal[k + 1], normal[k + 2]) || 1; for (let q = 0; q < 3; q++) normal[k + q] /= l }
    return { position, normal, index, more: Object.fromEntries(Object.entries(this.more).map(([k, [a, n]]) => [k, [new Float32Array(a), n]])) }
  }
}
const row = (from: number, to: number, step: number) => { const n = Math.max(1, Math.round((to - from) / step)); return Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n) }

/** The measures of the field in its own directions, u along it and v across. */
export function measures(f: Found) {
  const { field, yard, gate, board } = f, c = Math.cos(field.turn), s = Math.sin(field.turn), out = (u: number, v: number): [number, number] => [u * c - v * s, u * s + v * c]
  const own = (o: { x: number; z: number }) => ({ u: (o.x - field.x) * c + (o.z - field.z) * s, v: (o.z - field.z) * c - (o.x - field.x) * s })
  return { c, s, out, yard: own(yard), gate: { ...own(gate), long: Math.abs(gate.out.x * c + gate.out.z * s) < 0.5 }, board: own(board), hu: field.long / 2, hv: field.wide / 2, yardHalf: yard.long / 2 }
}
type Measures = ReturnType<typeof measures>
/** Height of the ground at a point of the field, from its middle. */
const groundOf = (f: Found, m: Measures, height: Height) => (u: number, v: number) => { const [x, z] = m.out(u, v); return height(f.field.x + x, f.field.z + z) - f.field.y }
/** How far a point is inside the edge, 0 at the edge; where the gate is the wall is open. */
const edgeOf = (m: Measures, u: number, v: number) => Math.min(m.hu - Math.abs(u), m.hv - Math.abs(v))
const openAt = (m: Measures, u: number, v: number) => { const along = m.gate.long ? Math.abs(u - m.gate.u) : Math.abs(v - m.gate.v), over = m.gate.long ? Math.abs(v - m.gate.v) : Math.abs(u - m.gate.u); return over < 2 ? 1 - ramp(0.28, 0.5, along) : 0 }
export function wallAt(m: Measures, u: number, v: number): number {
  const e = edgeOf(m, u, v), high = e < WALL.foot ? ramp(-0.05, WALL.foot, e) : e < WALL.top ? 1 : 1 - ramp(WALL.top, WALL.inner, e)
  return high * WALL.high * (0.9 + 0.16 * wobble(u * 0.8, v * 0.8)) * (1 - openAt(m, u, v))
}

export function soilShape(f: Found, height: Height): Mesh3 {
  const m = measures(f), y = groundOf(f, m, height), g = new Grid({ aIs: 3, aYard: 2 })
  const lines = (half: number, gate: number | null) => { const edge = [-half - 0.35, -half, -half + WALL.foot, -half + WALL.top, -half + WALL.inner], mid = row(-half + WALL.inner, half - WALL.inner, 1.6), all = [...edge, ...mid, ...edge.map((e) => -e)]; if (gate !== null) all.push(gate - 0.5, gate - 0.28, gate + 0.28, gate + 0.5); return [...new Set(all.map((v) => +v.toFixed(3)))].sort((a, b) => a - b) }
  g.net(lines(m.hu, m.gate.long ? m.gate.u : null), lines(m.hv, m.gate.long ? null : m.gate.v), (u, v) => {
    const e = edgeOf(m, u, v), wall = wallAt(m, u, v), on = e < WALL.inner + 0.01 && e > -0.2, bend = on && e < WALL.top + 0.01 ? wobble(u * 0.55 + 3, v * 0.55) * 0.07 : 0, [x, z] = m.out(u + bend * Math.sign(u) * +(m.hu - Math.abs(u) < 1.2), v + bend * Math.sign(v) * +(m.hv - Math.abs(v) < 1.2))
    // The skirt goes a little into the ground, so that no gap is seen under it.
    return { p: [x, y(u, v) + (e < -0.2 ? -0.12 : e < 0.01 ? 0.02 : LIFT) + wall, z], more: [[e >= WALL.inner - 0.01 ? 1 : 1 - Math.min(1, wall / (WALL.high * 0.8)), 0, u / (2 * m.hu) + 0.5], [0, 0]] }
  })
  const h = m.yardHalf + 0.7, step = row(-h, h, 1.05)
  g.net(step, step, (u, v) => { const [x, z] = m.out(m.yard.u + u, m.yard.v + v), rim = Math.max(Math.abs(u), Math.abs(v)) > h - 0.1; return { p: [x, y(m.yard.u + u, m.yard.v + v) + (rim ? -0.05 : LIFT + 0.05), z], more: [[1, 1, 0], [u, v]] } })
  return g.done()
}
/** The sheet of water reaches into the foot of the walls. The channel brings it to the gate. */
export function waterShape(f: Found, height: Height): Mesh3 {
  const m = measures(f), y = groundOf(f, m, height), g = new Grid({ aRuns: 3 }), hu = m.hu - WALL.top - 0.1, hv = m.hv - WALL.top - 0.1
  g.net(row(-hu, hu, 3.2), row(-hv, hv, 3.2), (u, v) => { const [x, z] = m.out(u, v); return { p: [x, y(u, v) + LIFT, z], more: [[0, u / (2 * m.hu) + 0.5, 0]] } })
  const long = m.gate.long, side = Math.sign(long ? m.gate.v : m.gate.u), w = [-0.26, 0.26], reach = row(-1.1, 3.4, 0.75)
  g.net(long ? w : reach, long ? reach : w, (a, b) => { const u = long ? m.gate.u + a : m.gate.u + side * a, v = long ? m.gate.v + side * b : m.gate.v + b, [x, z] = m.out(u, v); return { p: [x, y(u, v) + LIFT, z], more: [[1, 0.5, 0]] } })
  return g.done()
}

/* ---------- rice ---------- */

/** Hills in one cell of about 2.4 x 2.4 m, and in one cell of the walls. They are drawn from the first on, so many as the distance needs. */
export const EACH = 80
export interface Hills { /** x, y, z, rank with a number of its own behind the comma. */ hill: Float32Array; more: Uint8Array; /** x, y, z, radius of each cell. */ cells: Float32Array }
/** An order in which any first part of the hills is spread evenly: each next one is that which is farthest from all before. */
function order(cols: number, rows: number, du: number, dv: number): number[] {
  const n = cols * rows, far = new Float64Array(n).fill(1e9), out: number[] = [0]
  const near = (a: number, b: number) => { let u = Math.abs((a % cols) - (b % cols)), v = Math.abs(Math.floor(a / cols) - Math.floor(b / cols)); u = Math.min(u, cols - u) * du; v = Math.min(v, rows - v) * dv; return u * u + v * v }
  for (let last = 0; out.length < n; ) { far[last] = -1; let best = -1; for (let i = 0; i < n; i++) { if (far[i] < 0) continue; far[i] = Math.min(far[i], near(i, last)); if (best < 0 || far[i] > far[best] + 1e-9) best = i } out.push(best); last = best }
  return out
}
export function hillsOf(f: Found, height: Height): Hills {
  const m = measures(f), y = groundOf(f, m, height), iu = m.hu - WALL.inner - 0.05, iv = m.hv - WALL.inner - 0.05, nu = Math.round((iu * 2) / 2.4), nv = Math.round((iv * 2) / 2.4), cu = (iu * 2) / nu, cv = (iv * 2) / nv, cols = 10, rows = EACH / cols, rank = order(cols, rows, cu / cols, cv / rows), r = seeded(41)
  const hill: number[] = [], more: number[] = [], cells: number[] = [], put = (u: number, v: number, k: number, grass: boolean) => { const [x, z] = m.out(u, v); hill.push(x, y(u, v) + LIFT + (grass ? wallAt(m, u, v) - 0.02 : 0), z, k + 0.02 + r() * 0.96); more.push(grass ? 255 : 0, Math.min(255, Math.max(0, (u / (2 * m.hu) + 0.5) * 255)), r() * 255, r() * 255) }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = Math.floor(r() * cols), b = Math.floor(r() * rows), u0 = -iu + i * cu, v0 = -iv + j * cv, [x, z] = m.out(u0 + cu / 2, v0 + cv / 2)
    // Planted by hand along a string: straight rows, and a little loose in them.
    rank.forEach((q, k) => put(u0 + (((q + a) % cols) + 0.5 + (r() - 0.5) * 0.42) * (cu / cols), v0 + (((Math.floor(q / cols) + b) % rows) + 0.5 + (r() - 0.5) * 0.24) * (cv / rows), k, false))
    cells.push(x, y(u0 + cu / 2, v0 + cv / 2) + 0.4, z, Math.hypot(cu, cv) / 2 + 0.7)
  }
  for (const long of [true, false]) for (const side of [-1, 1]) {
    const half = long ? m.hu : m.hv, n = Math.round((half * 2) / 4)
    for (let i = 0; i < n; i++) {
      const from = -half + (i * half * 2) / n, w = (half * 2) / n, turn = Math.floor(r() * EACH), across = (long ? m.hv : m.hu) * side
      for (let k = 0; k < EACH; k++) { const along = from + ((((k * 0.61803) % 1) + turn / EACH) % 1) * w, over = across - side * (0.12 + r() * 0.92), u = long ? along : over, v = long ? over : along; put(u, v, openAt(m, u, v) > 0.1 || (!long && Math.abs(v) > m.hv - 1) ? 200 : k, true) }
      const u = long ? from + w / 2 : across, v = long ? across : from + w / 2, [x, z] = m.out(u, v); cells.push(x, y(u, v) + 0.3, z, w / 2 + 0.8)
    }
  }
  return { hill: new Float32Array(hill), more: new Uint8Array(more), cells: new Float32Array(cells) }
}
/** One hill: leaves of two pieces, stalks with an ear of three, and behind them two small sheets on which more leaves are drawn. */
export const LEAVES = 3, EARS = 2, SHEETS = 2
/** position: side of the leaf, then what it is: 0 leaf, 1 stalk with an ear, 2 sheet. blade: where it leans to, how far along it, its number. */
export function hillShape(): { position: Float32Array; blade: Float32Array; index: Uint16Array } {
  const p: number[] = [], b: number[] = [], index: number[] = [], n = LEAVES + EARS + SHEETS
  for (let k = 0; k < n; k++) {
    const kind = k < LEAVES ? 0 : k < LEAVES + EARS ? 1 : 2, a = kind === 2 ? (k - LEAVES - EARS) * 1.5 + 0.4 : k * 2.39996 + 0.3, ts = [[0, 0.52, 1], [0, 0.5, 0.78, 1], [0, 1]][kind], start = p.length / 3
    ts.forEach((t, i) => { for (const e of i === ts.length - 1 && kind !== 2 ? [0] : [-1, 1]) { p.push(e, kind, 0); b.push(Math.cos(a), Math.sin(a), t, k / n) } })
    for (let i = 0; i < ts.length - 1; i++) { const o = start + i * 2; if (i === ts.length - 2 && kind !== 2) index.push(o, o + 1, o + 2); else index.push(o, o + 1, o + 2, o + 2, o + 1, o + 3) }
  }
  return { position: new Float32Array(p), blade: new Float32Array(b), index: new Uint16Array(index) }
}

/* ---------- gate, board, sacks ---------- */

type RGB = [number, number, number]
const WOOD: RGB = [0.21, 0.135, 0.075], OLD: RGB = [0.27, 0.2, 0.13], STONE: RGB = [0.3, 0.27, 0.225], JUTE: RGB = [0.5, 0.385, 0.225]
/** Things made of boxes and sacks, all in one list. The white corner of the picture is at uv 0.99, 0.99. */
class Things {
  p: number[] = []; n: number[] = []; uv: number[] = []; c: number[] = []; part: number[] = []; i: number[] = []
  /** A box around a middle, turned by `turn`, with the writing on its front (+z) when `sign`. */
  box(at: [number, number, number], size: [number, number, number], turn: number, colour: RGB, part = 0, sign = false, lean = 0) {
    const co = Math.cos(turn), si = Math.sin(turn), cl = Math.cos(lean), sl = Math.sin(lean)
    for (const [axis, dir] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) {
      const a = (axis + 1) % 3, b = (axis + 2) % 3, start = this.p.length / 3
      for (const [q, w] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const v = [0, 0, 0], n = [0, 0, 0]; v[axis] = (dir * size[axis]) / 2; v[a] = (q * size[a]) / 2; v[b] = (w * size[b]) / 2; n[axis] = dir
        const y = v[1] * cl - v[2] * sl, z = v[1] * sl + v[2] * cl, ny = n[1] * cl - n[2] * sl, nz = n[1] * sl + n[2] * cl
        this.p.push(at[0] + v[0] * co + z * si, at[1] + y, at[2] - v[0] * si + z * co); this.n.push(n[0] * co + nz * si, ny, -n[0] * si + nz * co); this.c.push(...(sign && axis === 2 && dir > 0 ? [1, 1, 1] : colour)); this.part.push(...at, part)
        if (sign && axis === 2 && dir > 0) this.uv.push(0.004 + (v[0] / size[0] + 0.5) * 0.96, 0.004 + (v[1] / size[1] + 0.5) * 0.93); else this.uv.push(0.992, 0.992)
      }
      if (dir > 0) this.i.push(start, start + 1, start + 2, start, start + 2, start + 3); else this.i.push(start, start + 2, start + 1, start, start + 3, start + 2)
    }
  }
  /** A filled sack: full in the middle, a seam at one end, and tied at the other, where the cloth opens again. It lies, or `stands` on its seam. */
  sack(at: [number, number, number], turn: number, part: number, r: () => number, stands = false) {
    const rings: [number, number][] = [[-1, 0.12], [-0.97, 0.62], [-0.78, 0.94], [-0.3, 1.02], [0.25, 1], [0.6, 0.86], [0.76, 0.34], [0.92, 0.56], [0.9, 0.05]], around = 8, start = this.p.length / 3, co = Math.cos(turn), si = Math.sin(turn), [L, H, W] = stands ? [0.46, 0.21, 0.23] : [0.47, 0.155, 0.27], tone = 0.84 + r() * 0.3, sag = r() * 6, pw = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e
    rings.forEach(([x, wide], j) => { for (let i = 0; i <= around; i++) {
      const a = (i / around) * Math.PI * 2, cy = Math.sin(a), cz = Math.cos(a), fold = 1 + 0.045 * Math.sin(a * 3 + sag + x * 4), before = rings[Math.max(0, j - 1)], after = rings[Math.min(rings.length - 1, j + 1)], lean = j < 7 ? -(after[1] - before[1]) / Math.max(0.1, after[0] - before[0]) * 0.45 : 0.6
      let y = pw(cy, 0.72) * H * wide * fold; if (!stands && y < 0) y *= 0.94; const z = pw(cz, 0.72) * W * (wide * 0.94 + 0.06) * fold, l = Math.hypot(lean, 1), n = [lean / l, (cy * W) / Math.hypot(cy * W, cz * H) / l, (cz * H) / Math.hypot(cy * W, cz * H) / l]
      // Standing: what was along is now up.
      const [px, py, pz, nx, ny, nz] = stands ? [-y, x * L, z, -n[1], n[0], n[2]] : [x * L, y - 0.03 * x * x, z, n[0], n[1], n[2]], light = (j === 6 ? 0.55 : 0.82) + 0.18 * (ny * 0.5 + 0.5)
      this.p.push(at[0] + px * co + pz * si, at[1] + py, at[2] - px * si + pz * co); this.n.push(nx * co + nz * si, ny, -nx * si + nz * co); this.uv.push(0.992, 0.992); this.c.push(...JUTE.map((v) => v * tone * light)); this.part.push(...at, part)
      if (i < around && j < rings.length - 1) { const k = start + j * (around + 1) + i, q = k + around + 1; this.i.push(k, q, k + 1, k + 1, q, q + 1) }
    } })
  }
  done(): Mesh3 { return { position: new Float32Array(this.p), normal: new Float32Array(this.n), index: new Uint32Array(this.i), more: { uv: [new Float32Array(this.uv), 2], color: [new Float32Array(this.c), 3], aPart: [new Float32Array(this.part), 4] } } }
}
export const MOST_SACKS = 20
export function thingsShape(f: Found, height: Height): Mesh3 {
  const m = measures(f), y = groundOf(f, m, height), t = new Things(), turn = -f.field.turn, r = seeded(7)
  // The gate: two stone posts with a groove, a board between them, and a beam to pull it by.
  { const { u, v, long } = m.gate, a = turn + (long ? 0 : Math.PI / 2), at = (along: number, up: number): [number, number, number] => { const e = long ? 0.62 : 0.62, side = Math.sign(long ? v : u), [x, z] = m.out(long ? u + along : u - side * e, long ? v - side * e : v + along); return [x, y(u, v) + up, z] }
    for (const k of [-0.37, 0.37]) t.box(at(k, 0.24), [0.17, 0.72, 0.3], a, STONE)
    t.box(at(0, -0.02), [0.6, 0.12, 0.3], a, STONE); t.box(at(0, 0.63), [0.98, 0.09, 0.13], a, WOOD); t.box(at(0, 0.2), [0.6, 0.38, 0.045], a, OLD, 1); t.box(at(0, 0.58), [0.055, 0.5, 0.05], a, OLD, 1) }
  // The board with the weather of the next days.
  { const { u, v } = m.board, [x, z] = m.out(u, v), h = y(u, v), a = Math.atan2(f.board.to.x, f.board.to.z), c = Math.cos(a), s = Math.sin(a); for (const k of [-0.52, 0.52]) t.box([x + k * c - s * 0.05, h + 0.68, z - k * s - c * 0.05], [0.075, 1.5, 0.075], a, WOOD); t.box([x + s * 0.01, h + 1.12, z + c * 0.01], [1.24, 0.66, 0.035], a, WOOD, 0, true); t.box([x, h + 1.48, z], [1.36, 0.05, 0.16], a, WOOD) }
  // Sacks at the side of the yard, laid one on another like bricks: ten below, eight on them, two on top.
  { const h = m.yardHalf, away = Math.abs(m.yard.v) > m.hv ? { u: 0, v: Math.sign(m.yard.v) } : { u: Math.sign(m.yard.u), v: 0 }, spots: [number, number, number][] = []; for (const [level, cols, rows] of [[0, 5, 2], [1, 4, 2], [2, 2, 1]]) for (let b = 0; b < rows; b++) for (let a = 0; a < cols; a++) spots.push([(a - (cols - 1) / 2) * 0.93, level, (b - (rows - 1) / 2) * 0.58])
    spots.slice(0, MOST_SACKS).forEach(([a, level, b], k) => { const over = h - 0.75, u = m.yard.u + (away.u ? away.u * over + b : a), v = m.yard.v + (away.v ? away.v * over + b : a), [x, z] = m.out(u + (r() - 0.5) * 0.05, v + (r() - 0.5) * 0.05); t.sack([x, y(u, v) + 0.24 + level * 0.285, z], turn + (away.u ? Math.PI / 2 : 0) + (r() - 0.5) * 0.16, 2 + k, r) }) }
  return t.done()
}
/** Sacks on the open back of the jeep: metres from its middle, on its floor. */
export function cargoShape(count: number): Mesh3 {
  const t = new Things(), r = seeded(23)
  // Across the floor between the boxes of the wheels, two and two; from the third row on they lean a little more.
  for (let k = 0; k < Math.max(1, Math.min(7, Math.ceil(count / 2.4))); k++) { const level = k >> 1; t.sack([(r() - 0.5) * (0.03 + level * 0.03), 0.15 + level * 0.268, k === 6 ? 0.1 : ((k & 1) - 0.5) * 0.53 + (r() - 0.5) * 0.03], (r() - 0.5) * (0.06 + level * 0.06) + (r() < 0.5 ? 0 : Math.PI), 0, r) }
  return t.done()
}
/** The market: a roof of cloth on four posts at the side of the road, a table with scales, and sacks of others. Metres from its middle; it looks towards the road. */
export function stallShape(yaw: number, fall: (x: number, z: number) => number): Mesh3 {
  const t = new Things(), r = seeded(19), c = Math.cos(yaw), s = Math.sin(yaw), at = (x: number, y: number, z: number): [number, number, number] => { const px = x * c + z * s, pz = -x * s + z * c; return [px, y + fall(px, pz), pz] }, CLOTH: RGB = [0.08, 0.16, 0.24]
  for (const [x, z, h] of [[-1.7, -1.1, 2.1], [1.7, -1.1, 2.1], [-1.7, 1.1, 2.45], [1.7, 1.1, 2.45]]) t.box(at(x, h / 2 - 0.1, z), [0.08, h + 0.2, 0.08], yaw, WOOD)
  t.box(at(0, 2.32, 0), [3.9, 0.03, 2.75], yaw, CLOTH, 0, false, -0.155); t.box(at(0, 0.72, 0.55), [1.9, 0.06, 0.8], yaw, OLD); for (const [x, z] of [[-0.85, 0.25], [0.85, 0.25], [-0.85, 0.85], [0.85, 0.85]]) t.box(at(x, 0.34, z), [0.06, 0.72, 0.06], yaw, WOOD)
  t.box(at(0.45, 0.82, 0.55), [0.34, 0.14, 0.3], yaw, [0.33, 0.35, 0.36]); t.box(at(0.45, 0.92, 0.55), [0.42, 0.03, 0.38], yaw, [0.42, 0.43, 0.43])
  for (let k = 0; k < 9; k++) t.sack(at(-1.3 + (k % 5) * 0.62, 0.16 + (k > 4 ? 0.29 : 0) + 0.02, -0.75 + (k > 4 ? 0.04 : 0)), yaw + Math.PI / 2 + (r() - 0.5) * 0.2, 0, r); for (const x of [-1.25, 1.35]) t.sack(at(x, 0.42, 0.7), yaw + r(), 0, r, true)
  return t.done()
}
/** A plot as a rectangle: is this point nearer than `more` metres to it? */
export function within(p: Plot, x: number, z: number, more = 0): boolean { const c = Math.cos(p.turn), s = Math.sin(p.turn), dx = x - p.x, dz = z - p.z; return Math.abs(dx * c + dz * s) < p.long / 2 + more && Math.abs(dz * c - dx * s) < p.wide / 2 + more }
