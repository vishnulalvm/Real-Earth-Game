/** The shapes of all plants, made in code: plain arrays in metres, foot of the plant at 0,0,0. No pictures and no three.js here, so it can be tested. */
import { seeded, clamp, smooth } from './random.ts'

/** Parts of the leaf picture (leaves.ts draws them): left, top, width, height, as shares. */
export const CELL = {
  frond: [0, 0, 0.5, 0.25], banana: [0.5, 0, 0.5, 0.25],
  mango: [0, 0.25, 0.25, 0.25], rain: [0.25, 0.25, 0.25, 0.25], oak: [0.5, 0.25, 0.25, 0.25], birch: [0.75, 0.25, 0.25, 0.25],
  fir: [0, 0.5, 0.25, 0.25], acacia: [0.25, 0.5, 0.25, 0.25], bush: [0.5, 0.5, 0.25, 0.25], flower: [0.75, 0.5, 0.25, 0.25],
  tea: [0, 0.75, 0.25, 0.25], twig: [0.25, 0.75, 0.25, 0.25], bark: [0.5, 0.75, 0.125, 0.25], rings: [0.625, 0.75, 0.125, 0.25],
  // nearly white, so that they can have any colour: red blossoms, purple leaves, the grey of an olive tree
  white: [0.75, 0.75, 0.125, 0.125], blossom: [0.875, 0.75, 0.125, 0.125], pale: [0.75, 0.875, 0.125, 0.125], blade: [0.875, 0.875, 0.125, 0.125],
} as const satisfies Record<string, readonly [number, number, number, number]>
export type Cell = keyof typeof CELL

export interface Shape {
  position: Float32Array; normal: Float32Array; uv: Float32Array
  /** red, green, blue: what the picture is multiplied with. The fourth: how much the point flutters, 0 = wood. */
  tone: Uint8Array
  index: Uint16Array
}
type V = [number, number, number]
export type Tone = readonly [number, number, number]
const add = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k]
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: V): V => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const shade = (t: Tone, k: number): Tone => [t[0] * k, t[1] * k, t[2] * k]
const blend = (a: Tone, b: Tone, t: number): Tone => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]

class Maker {
  p: number[] = []; n: number[] = []; t: number[] = []; c: number[] = []; i: number[] = []
  /** `u`, `v`: 0..1 within the cell. Tones go up to 2, so that a leaf can also be lighter than its picture. */
  point(at: V, normal: V, cell: Cell, u: number, v: number, tone: Tone, flutter: number): number {
    const r = CELL[cell], e = 0.004
    this.p.push(at[0], at[1], at[2]); this.n.push(normal[0], normal[1], normal[2]); this.t.push(r[0] + e + u * (r[2] - 2 * e), r[1] + e + v * (r[3] - 2 * e))
    this.c.push(clamp(tone[0] / 2) * 255, clamp(tone[1] / 2) * 255, clamp(tone[2] / 2) * 255, clamp(flutter) * 255)
    return this.p.length / 3 - 1
  }
  quad(a: number, b: number, c: number, d: number) { this.i.push(a, b, c, c, b, d) }
  /** A round stem along `path`. The picture of the bark goes up and down again, so that it needs no repeating. */
  tube(path: V[], radii: number[], sides: number, cell: Cell, tone: (k: number) => Tone, every = 1) {
    // the picture goes around forth and back: an odd number of sides would smear it where it turns
    sides += sides & 1; let before = -1
    path.forEach((at, k) => {
      const dir = unit(add(path[Math.min(k + 1, path.length - 1)], path[Math.max(k - 1, 0)], -1)), side = unit(cross(dir, Math.abs(dir[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), other = cross(side, dir), start = this.p.length / 3
      const m = (k / every) % 2, v = m > 1 ? 2 - m : m
      for (let s = 0; s <= sides; s++) {
        const a = (s / sides) * Math.PI * 2, out = add(mul(side, Math.cos(a)), other, Math.sin(a)), w = (s / sides) * 2
        this.point(add(at, out, radii[k]), out, cell, w > 1 ? 2 - w : w, v, tone(k), 0)
      }
      if (before >= 0) for (let s = 0; s < sides; s++) this.quad(before + s, before + s + 1, start + s, start + s + 1)
      before = start
    })
  }
  /** A card with leaves, a little folded in the middle, so that it is never seen as a flat sheet of paper. */
  card(at: V, right: V, up: V, light: V, cell: Cell, tone: Tone, flutter: number, fold = 0.18) {
    const out = unit(cross(right, up)), size = Math.hypot(right[0], right[1], right[2]) * fold, q = (a: number, b: number, k: number): V => add(add(add(at, right, a), up, b), out, k * size)
    const bend = (k: V): V => unit(add(light, unit(add(k, at, -1)), 0.35))
    const [a, b, c, d] = [q(-1, -1, -1), q(1, -1, 1), q(-1, 1, 1), q(1, 1, -1)]
    this.quad(this.point(a, bend(a), cell, 0, 1, tone, flutter), this.point(b, bend(b), cell, 1, 1, tone, flutter), this.point(c, bend(c), cell, 0, 0, tone, flutter), this.point(d, bend(d), cell, 1, 0, tone, flutter))
  }
  done(): Shape { return { position: new Float32Array(this.p), normal: new Float32Array(this.n), uv: new Float32Array(this.t), tone: new Uint8Array(this.c), index: new Uint16Array(this.i) } }
}

const BARK: Tone = [0.95, 0.9, 0.84]

/* ---------- palms ---------- */

/** `old`: brown leaves that hang down along the trunk. `nut`: colour, size (radius) and how long a fruit is for its width. */
export interface PalmForm { seed: number; high: number; lean: number; fronds: number; long: number; thick: number; nuts: number; wide?: number; green?: Tone; old?: number; bark?: Tone; barkCell?: Cell; nut?: Tone; nutSize?: number; nutLong?: number; /** Young and old leaves take after `green` too. */ tinted?: boolean }
/** Where the middle of a bent trunk is, `t` from 0 at the foot to 1 at the top. */
const bend = (f: PalmForm, t: number): [number, number, number] => { const turn = seeded(f.seed)() * 6.28, b = f.lean * (1 - (1 - t) ** 2.1); return [Math.cos(turn) * b, t * f.high, Math.sin(turn) * b] }
/** A coconut palm: a bent trunk with rings, and leaves that stand up when they are young and hang down when they are old. */
function palm(f: PalmForm, fine: boolean): Shape {
  const m = new Maker(), r = seeded(f.seed), rings = fine ? 22 : 7, turn = r() * 6.28, lx = Math.cos(turn), lz = Math.sin(turn)
  // it starts slanting and then turns up to the light
  const trunk = Array.from({ length: rings + 1 }, (_, k): V => { const t = k / rings, b = f.lean * (1 - (1 - t) ** 2.1); return [lx * b, t * f.high - (k ? 0 : 0.5), lz * b] })
  m.tube(trunk, trunk.map((_, k) => { const t = k / rings; return f.thick * (0.62 + 0.75 * Math.exp(-t * 14) + 0.12 * (1 - t) + (fine ? (k % 2) * 0.035 : 0)) }), fine ? 8 : 5, f.barkCell ?? 'rings', (k) => shade(f.bark ?? [1.05, 1, 0.93], 0.8 + 0.25 * (k / rings) - (k === rings ? 0.35 : 0)), fine ? 1 : 0.5)
  const top = trunk[rings], heart: V = [top[0], top[1] + 0.1, top[2]], ripe: Tone = f.green ?? [0.95, 1, 0.9], own = (r: number, g: number, b: number): Tone => (f.green && f.tinted ? [(r * ripe[0]) / 0.95, g * ripe[1], (b * ripe[2]) / 0.9] : [r, g, b]), young = own(1.35, 1.3, 0.85), old = own(1.15, 0.98, 0.62), dead: Tone = [1.45, 0.95, 0.6]
  const steps = fine ? 7 : 4
  const many = f.fronds + (f.old ?? 0)
  for (let k = 0; k < many; k++) {
    const gone = k >= f.fronds, age = gone ? 1 : (k + r() * 0.6) / f.fronds, a = k * 2.39996 + r() * 0.35, out: V = [Math.cos(a), 0, Math.sin(a)], side: V = [-out[2], 0, out[0]], long = f.long * (0.78 + 0.3 * Math.sin(Math.min(age * 1.5 + 0.25, 1.57))) * (0.93 + r() * 0.14)
    const start = gone ? -1.15 - r() * 0.25 : mix(1.42, -0.42, age ** 0.85), bow = mix(0.75, 1.35, age) * (0.85 + r() * 0.3), twist = (r() - 0.5) * 0.7
    const tone: Tone = gone ? [2, 0.68, 1.3] : age > 0.93 && r() < 0.6 ? dead : age < 0.25 ? blend(young, ripe, age * 4) : blend(ripe, old, smooth(0.6, 1, age) * 0.8), wide = (f.wide ?? 0.66) * (0.9 + r() * 0.2)
    let at = add(heart, out, 0.12), last: number[] = []
    for (let s = 0; s <= steps; s++) {
      const t = s / steps, pitch = Math.max(start - bow * t ** 1.4 * 1.25, -1.5), dir: V = [out[0] * Math.cos(pitch), Math.sin(pitch), out[2] * Math.cos(pitch)], up = cross(side, dir)
      if (s) at = add(at, dir, long / steps)
      // the small leaves hang from the middle rib like a roof, and more so towards the tip
      const w = wide * (0.2 + 0.95 * smooth(0.02, 0.28, t) - 1.02 * smooth(0.5, 1.02, t)), hang = mix(0.25, 1.1, t * 0.45 + age * 0.55), cs = Math.cos(hang), sn = Math.sin(hang), roll = twist * t
      // each wing is bent once more in its middle: the tips of the small leaves hang straight down
      const flat = add(mul(side, Math.cos(roll)), up, Math.sin(roll)), over = up[1] >= 0 ? up : mul(up, -1), more = Math.min(hang + 0.55 + age * 0.35, 1.55)
      const half = (k: number): V => add(add(at, flat, k * w * 0.5 * cs), over, -w * 0.5 * sn), wing = (k: number): V => add(add(half(k), flat, k * w * 0.5 * Math.cos(more)), over, -w * 0.5 * Math.sin(more))
      const n: V = unit(add(add(over, out, 0.35), [0, 1, 0], 0.35)), dark = 0.55 + 0.5 * smooth(0, 0.35, t), tint = shade(tone, dark), fl = 0.15 + 0.85 * t * t, tilt = (k: number) => unit(add(n, side, k))
      const now = fine ? [m.point(wing(-1), tilt(-1.1), 'frond', t, 0, tint, fl), m.point(half(-1), tilt(-0.4), 'frond', t, 0.25, tint, fl), m.point(at, n, 'frond', t, 0.5, tint, fl * 0.8), m.point(half(1), tilt(0.4), 'frond', t, 0.75, tint, fl), m.point(wing(1), tilt(1.1), 'frond', t, 1, tint, fl)]
        : [m.point(wing(-1), tilt(-0.8), 'frond', t, 0, tint, fl), m.point(at, n, 'frond', t, 0.5, tint, fl * 0.8), m.point(wing(1), tilt(0.8), 'frond', t, 1, tint, fl)]
      if (s) for (let q = 0; q < now.length - 1; q++) m.quad(last[q], last[q + 1], now[q], now[q + 1])
      last = now
    }
  }
  // many or large ones need more room around the heart
  const size_ = f.nutSize ?? 0.14, room = 0.1 + size_ / 1.4 + Math.max(0, f.nuts - 12) * size_ * 0.012
  for (let k = 0; k < (fine ? f.nuts : Math.min(f.nuts, 3)); k++) {
    const a = k * 2.4 + r(), d = room + r() * 0.16, at: V = [heart[0] + Math.cos(a) * d, heart[1] - 0.3 - r() * 0.35, heart[2] + Math.sin(a) * d], ripened = r() < 0.65, tone: Tone = f.nut ? shade(f.nut, ripened ? 1 : 0.82) : ripened ? [0.62, 0.72, 0.22] : [0.85, 0.55, 0.18], size = 0.125 + r() * 0.03
    ball(m, at, f.nutSize ? f.nutSize * (size / 0.14) : size, fine ? 6 : 4, tone, f.nutLong)
  }
  return m.done()
}
function ball(m: Maker, at: V, size: number, sides: number, tone: Tone, long = 1.2) {
  const rows = sides > 4 ? 4 : 2; let before = -1
  for (let j = 0; j <= rows; j++) {
    const b = (j / rows) * Math.PI, start = m.p.length / 3
    for (let s = 0; s <= sides; s++) { const a = (s / sides) * 6.2832, n: V = [Math.cos(a) * Math.sin(b), Math.cos(b), Math.sin(a) * Math.sin(b)]; m.point(add(at, [n[0], n[1] * long, n[2]], size), n, 'white', 0.5, 0.5, shade(tone, 0.7 + 0.3 * n[1]), 0.02) }
    if (before >= 0) for (let s = 0; s < sides; s++) m.quad(before + s, before + s + 1, start + s, start + s + 1)
    before = start
  }
}

/** Banana: a clump of soft stems with a few very large leaves, torn by the wind. */
export interface BananaForm { seed: number; stems: number; /** Height of the tallest stem. */ high?: number; leaves?: number; long?: number; wide?: number; thick?: number; green?: Tone; bark?: Tone }
function banana(f: BananaForm, fine: boolean): Shape {
  const m = new Maker(), { seed, stems } = f, r = seeded(seed), steps = fine ? 6 : 3, up_ = (f.high ?? 2.3) / 2.3, far = (f.long ?? 2.2) / 2.2, broad = (f.wide ?? 0.34) / 0.34, fat = (f.thick ?? 0.15) / 0.15, tint_ = (t: Tone): Tone => (f.green ? [(t[0] * f.green[0]) / 0.92, t[1] * f.green[1], (t[2] * f.green[2]) / 0.8] : t)
  for (let q = 0; q < stems; q++) {
    const a0 = q * 2.3 + r(), away = q ? 0.55 + r() * 0.3 : 0, high = (q ? 1.5 : 2.3) * (0.85 + r() * 0.3) * up_, foot: V = [Math.cos(a0) * away, -0.2, Math.sin(a0) * away], top: V = [foot[0] * 1.25, high, foot[2] * 1.25]
    m.tube([foot, [foot[0] * 1.1, high * 0.5, foot[2] * 1.1], top], [0.15 * fat, 0.12 * fat, 0.08 * fat], fine ? 7 : 4, 'white', (k) => (f.bark ? shade(f.bark, 0.85 + k * 0.15) : [0.26 + k * 0.05, 0.27 + k * 0.13, 0.1 + k * 0.04]), 1)
    const leaves = fine ? f.leaves ?? 9 : Math.min(f.leaves ?? 7, 7)
    for (let k = 0; k < leaves; k++) {
      const age = k / leaves, a = k * 2.4 + a0, out: V = [Math.cos(a), 0, Math.sin(a)], side: V = [-out[2], 0, out[0]], long = (q ? 1.6 : 2.2) * (0.85 + r() * 0.3) * far, start = mix(1.4, 0.35, age), bow = mix(0.7, 2, age) * (0.8 + 0.4 * r()), wide = (q ? 0.26 : 0.34) * (0.9 + r() * 0.2) * broad
      const tone: Tone = blend(tint_([1.15, 1.2, 0.85]), age > 0.8 && r() < 0.5 ? [1.7, 1.25, 0.6] : tint_([0.92, 1, 0.8]), age)
      let at: V = top, last: number[] = []
      for (let s = 0; s <= steps; s++) {
        const t = s / steps, pitch = Math.max(start - bow * t ** 1.3, -1.45), dir: V = [out[0] * Math.cos(pitch), Math.sin(pitch), out[2] * Math.cos(pitch)], up = cross(side, dir)
        if (s) at = add(at, dir, long / steps)
        const w = wide * (0.12 + smooth(0, 0.3, t) * 0.9), n = unit(add(up, [0, 1, 0], 0.5)), tint = shade(tone, 0.72 + 0.35 * t), v = up[1] < 0 ? mul(up, -1) : up
        const now = [m.point(add(add(at, side, -w), v, w * (0.35 - 0.8 * age)), unit(add(n, side, -0.4)), 'banana', t, 0, tint, t), m.point(at, n, 'banana', t, 0.5, tint, t * 0.7), m.point(add(add(at, side, w), v, w * (0.35 - 0.8 * age)), unit(add(n, side, 0.4)), 'banana', t, 1, tint, t)]
        if (s) { m.quad(last[0], last[1], now[0], now[1]); m.quad(last[1], last[2], now[1], now[2]) }
        last = now
      }
    }
  }
  return m.done()
}

/* ---------- trees with branches ---------- */

export interface TreeForm {
  seed: number
  /** Height of the whole tree, height where the first branches leave, radius of the trunk at the foot, all in metres. */
  high: number; fork: number; thick: number
  /** Half the width of the crown, and half its height. */
  wide: number; deep: number
  /** Clouds of leaves, cards in each of them, and half the size of a card in metres. */
  clouds: number; cards: number; card: number
  cell: Cell; tone: Tone; bark?: Tone; barkCell?: Cell
  /** 0: leaves everywhere in the crown. 1: only a thin roof on top, as an acacia has it. */
  roof?: number
  /** Share of cards with flowers, and which ones: red ones with leaves around them, or pale ones in any colour. */
  flowers?: number; flowerCell?: Cell; flowerTone?: Tone
  /** How many fruits, their radius in metres, how long they are for their width, their colour, and whether they grow out of the trunk. */
  fruits?: number; fruit?: number; fruitLong?: number; fruitTone?: Tone; fruitOnTrunk?: boolean
  /** Size of a cloud as a share of `wide`. */
  cloud?: number
}
/**
 * The crown is made of clouds of leaves, each at the end of a branch. The light falls on a card as it would on the round crown, so that it is
 * bright on the side of the sun and dark below. The cards look more to the outside than to the sky, which hides that they are flat.
 */
function tree(f: TreeForm, fine: boolean): Shape {
  const m = new Maker(), r = seeded(f.seed), roof = f.roof ?? 0, bark = f.bark ?? BARK, skin = f.barkCell ?? 'bark'
  const middle: V = [(r() - 0.5) * f.wide * 0.2, f.high - f.deep, (r() - 0.5) * f.wide * 0.2], fork: V = [middle[0] * 0.5, f.fork, middle[2] * 0.5]
  if (f.fork > 0.4) {
    const rows = fine ? 5 : 2
    m.tube(Array.from({ length: rows + 2 }, (_, k): V => { const t = Math.min(k / rows, 1); return [fork[0] * t + Math.sin(t * 3.14) * f.thick * 0.7, mix(-0.6, f.fork, t) + (k > rows ? f.thick * 0.7 : 0), fork[2] * t + Math.sin(t * 6.28) * f.thick * 0.35] }),
      Array.from({ length: rows + 2 }, (_, k) => (k > rows ? 0.06 : f.thick * (0.7 + 0.6 * Math.exp(-(k / rows) * 6)))), fine ? 9 : 5, skin, (k) => shade(bark, 0.75 + (0.2 * k) / rows), 1)
  }
  const cloud = f.wide * (f.cloud ?? 0.46), clouds: { at: V; size: number }[] = []
  for (let k = 0; k < f.clouds; k++) {
    // even over the dome: the first at the top, the last at the lower edge
    const t = (k + 0.35) / f.clouds, a = k * 2.39996 + f.seed + (r() - 0.5) * 0.5, y = mix(0.92, roof ? 0.45 : -0.5, t), flat = Math.sqrt(Math.max(1 - y * y, 0.02)), d = (f.wide - cloud * 0.75) * (0.82 + r() * 0.3)
    clouds.push({ at: [middle[0] + Math.cos(a) * flat * d, middle[1] + y * (f.deep - cloud * 0.5) * (0.9 + r() * 0.2), middle[2] + Math.sin(a) * flat * d], size: cloud * (0.8 + r() * 0.4) })
  }
  if (!roof && f.fork > 0.4) clouds.push({ at: [middle[0], middle[1] + f.deep * 0.1, middle[2]], size: cloud * 1.15 })
  if (f.fork > 0.4) {
    // a few strong arms leave the trunk at different heights, and each of them parts into the branches of the clouds near it
    const arms = Math.min(clouds.length, f.wide > 6 ? 6 : f.wide > 3 ? 5 : 3), groups: { at: V; size: number }[][] = Array.from({ length: arms }, () => []), straight = f.high - f.fork > f.wide * 2.4
    clouds.forEach((c, k) => groups[straight ? Math.floor(((c.at[1] - f.fork) / (f.high - f.fork)) * arms * 0.999) : Math.floor(((Math.atan2(c.at[2] - fork[2], c.at[0] - fork[0]) / 6.2832 + 1) * arms + 0.3) % arms)]?.push(c) ?? groups[k % arms].push(c))
    const bent = (from: V, to: V, sag: number, w0: number, w1: number, rows: number) => { const mid: V = [mix(from[0], to[0], 0.55) + (r() - 0.5) * 0.5, mix(from[1], to[1], sag), mix(from[2], to[2], 0.55) + (r() - 0.5) * 0.5]; m.tube(Array.from({ length: rows + 1 }, (_, s): V => { const t = s / rows, q = 1 - t; return [0, 1, 2].map((i) => q * q * from[i] + 2 * q * t * mid[i] + t * t * to[i]) as V }), Array.from({ length: rows + 1 }, (_, s) => mix(w0, w1, s / rows)), fine ? 6 : 3, skin, () => shade(bark, 0.8)) }
    // a slim tree has one stem up to the top
    if (straight) bent(fork, [middle[0], f.high - f.deep * 0.35, middle[2]], 0.5, f.thick * 0.7, f.thick * 0.2, fine ? 4 : 2)
    groups.forEach((g, k) => {
      if (!g.length) return
      const mean = mul(g.reduce<V>((sum, c) => add(sum, c.at), [0, 0, 0]), 1 / g.length), start: V = straight ? [fork[0], Math.max(f.fork, mean[1] - f.wide * 0.8), fork[2]] : [fork[0] * (1 - 0.05 * k), f.fork * (1 - 0.055 * (k % 4)), fork[2] * (1 - 0.05 * k)], end: V = [mix(start[0], mean[0], 0.55), mix(start[1], mean[1], roof ? 0.6 : 0.5), mix(start[2], mean[2], 0.55)], w = f.thick * (straight ? 0.24 : 0.5)
      bent(start, end, 0.36, w, w * 0.62, fine ? 3 : 2)
      if (fine) for (const c of g) bent(end, add(c.at, [0, -1, 0], c.size * 0.15), 0.45, w * 0.55, w * 0.14, 3)
    })
  }
  const cards = Math.max(3, Math.round(f.cards * (fine ? 1 : 0.3))), grow = fine ? 1 : 1.62
  for (const c of clouds) for (let k = 0; k < cards; k++) {
    const y = roof ? mix(-0.25, 1, r()) : mix(-0.75, 1, (k + r()) / cards), a = k * 2.39996 + r() * 1.2, flat = Math.sqrt(Math.max(1 - y * y, 0)), dir: V = [Math.cos(a) * flat, y, Math.sin(a) * flat], d = c.size * (0.55 + 0.42 * r())
    const at: V = add(c.at, [dir[0], dir[1] * (roof ? 0.42 : 0.8), dir[2]], d), look = unit([dir[0] + (r() - 0.5) * 1.3, dir[1] * 0.8 + (r() - 0.35) * 1.1, dir[2] + (r() - 0.5) * 1.3])
    const right = unit(cross(look, Math.abs(look[1]) > 0.85 ? [Math.cos(a), 0, Math.sin(a)] : [0, 1, 0])), up = cross(right, look), roll = (r() - 0.5) * 1.6, size = f.card * grow * (0.78 + r() * 0.45), cs = Math.cos(roll) * size, sn = Math.sin(roll) * size
    const crown: V = unit([(at[0] - middle[0]) / f.wide, (at[1] - middle[1]) / f.deep + 0.12, (at[2] - middle[2]) / f.wide]), light = unit(add(add(mul(dir, 0.75), crown, 0.8), [0, 1, 0], 0.2))
    // darker inside the crown, between the clouds and underneath
    const outer = Math.hypot((at[0] - middle[0]) / f.wide, (at[1] - middle[1]) / f.deep, (at[2] - middle[2]) / f.wide), deep = (0.58 + 0.44 * smooth(0.35, 1, outer)) * (0.74 + 0.28 * smooth(-0.8, 0.5, dir[1])) * (0.84 + 0.22 * smooth(-0.6, 0.7, crown[1])), warm = r()
    const flower = f.flowers && r() < f.flowers && outer > 0.6, tone: Tone = [f.tone[0] * (0.92 + warm * 0.26), f.tone[1] * (0.95 + warm * 0.14), f.tone[2] * (1.02 - warm * 0.12)]
    m.card(at, add(mul(right, cs), up, sn), add(mul(up, cs), right, -sn), light, flower ? f.flowerCell ?? 'flower' : f.cell, shade(flower && f.flowerTone ? f.flowerTone : tone, deep * 1.12), 0.5 + 0.5 * r())
  }
  if (f.fruits) fruits(m, f, fork, middle, clouds, fine)
  return m.done()
}

/** They hang from the lower edge of the clouds, or grow out of the trunk and its fork as those of a jackfruit tree do. */
function fruits(m: Maker, f: TreeForm, fork: V, middle: V, clouds: { at: V; size: number }[], fine: boolean) {
  const r = seeded(f.seed + 977), size = f.fruit ?? 0.06, long = f.fruitLong ?? 1.2, tone = f.fruitTone ?? [0.5, 0.4, 0.1], all = f.fruits!
  // far away only large fruits are seen
  for (let k = 0; k < (fine ? all : size > 0.09 ? Math.min(all, 6) : 0); k++) {
    const a = k * 2.39996 + r() * 0.8, s = size * (0.8 + r() * 0.4), t = r()
    const at: V = f.fruitOnTrunk && f.fork > 0.4 ? (() => { const y = mix(f.fork * 0.35, f.fork * 1.02, t), u = Math.min(y / f.fork, 1); return [fork[0] * u + Math.cos(a) * (f.thick * 0.8 + s * 0.8), y, fork[2] * u + Math.sin(a) * (f.thick * 0.8 + s * 0.8)] as V })()
      : (() => { const c = clouds[Math.floor(r() * clouds.length)], d = c.size * (0.35 + 0.6 * t); return [c.at[0] + Math.cos(a) * d, Math.max(c.at[1] - c.size * (0.35 + r() * 0.4), middle[1] - f.deep - s), c.at[2] + Math.sin(a) * d] as V })()
    ball(m, at, s, fine ? (size > 0.12 ? 8 : 5) : 4, shade(tone, 0.85 + r() * 0.3), long)
  }
}

/** Leaves at any place: an egg of `size` (half its width, height and depth) filled with cards. Of these an AI makes what no grower here can: bamboo, a climbing plant, a cut hedge. */
export interface Cluster { at: V; size: V; cell: Cell; tone: Tone; cards: number; card: number; flutter: number }
function cluster(m: Maker, c: Cluster, seed: number, fine: boolean) {
  const r = seeded(seed), cards = Math.max(2, Math.round(c.cards * (fine ? 1 : 0.3))), grow = fine ? 1 : 1.62
  for (let k = 0; k < cards; k++) {
    const y = mix(-0.95, 1, (k + r()) / cards), a = k * 2.39996 + r() * 1.2, flat = Math.sqrt(Math.max(1 - y * y, 0)), dir: V = [Math.cos(a) * flat, y, Math.sin(a) * flat], d = 0.5 + 0.47 * r(), at: V = [c.at[0] + dir[0] * c.size[0] * d, c.at[1] + dir[1] * c.size[1] * d, c.at[2] + dir[2] * c.size[2] * d]
    const look = unit([dir[0] + (r() - 0.5) * 1.3, dir[1] * 0.8 + (r() - 0.35) * 1.1, dir[2] + (r() - 0.5) * 1.3]), right = unit(cross(look, Math.abs(look[1]) > 0.85 ? [Math.cos(a), 0, Math.sin(a)] : [0, 1, 0])), up = cross(right, look), roll = (r() - 0.5) * 1.6, size = c.card * grow * (0.78 + r() * 0.45), cs = Math.cos(roll) * size, sn = Math.sin(roll) * size, warm = r()
    m.card(at, add(mul(right, cs), up, sn), add(mul(up, cs), right, -sn), unit(add(dir, [0, 1, 0], 0.25)), c.cell, shade([c.tone[0] * (0.92 + warm * 0.26), c.tone[1] * (0.95 + warm * 0.14), c.tone[2] * (1.02 - warm * 0.12)], (0.62 + 0.4 * d) * (0.78 + 0.26 * smooth(-0.8, 0.5, dir[1]))), c.flutter * (0.5 + 0.5 * r()))
  }
}

export interface FirForm { seed: number; high: number; wide: number; /** What stops a person. */ thick?: number; tone?: Tone; bark?: Tone }
/** A fir: rows of hanging branches, shorter and shorter to the top. */
function fir({ seed, high, wide, tone = [1, 1.02, 0.98], bark = [0.7, 0.6, 0.52] }: FirForm, fine: boolean): Shape {
  const m = new Maker(), r = seeded(seed), rows = fine ? 19 : 14
  m.tube([[0, -0.5, 0], [0, high * 0.5, 0], [0, high * 0.97, 0]], [high * 0.019, high * 0.011, 0.02], fine ? 7 : 4, 'bark', () => bark)
  for (let j = 0; j < rows; j++) {
    const t = (j + 0.2) / rows, y = high * mix(0.1, 0.98, t ** 0.92), long = wide * (1 - t) ** 0.85 * (0.9 + r() * 0.2) + 0.22, many = Math.max(4, Math.round((fine ? 9 : 6) * (1 - t * 0.45)))
    for (let k = 0; k < many; k++) {
      const a = (k / many) * 6.2832 + j * 1.1 + r() * 0.4, out: V = [Math.cos(a), 0, Math.sin(a)], side: V = [-out[2], 0, out[0]], l = long * (0.8 + r() * 0.35), drop = mix(0.62, -0.15, t) + r() * 0.16, w = l * (fine ? 0.42 : 0.52) + 0.12, b = 0.55 + r() * 0.3
      const p = (s: number, k: number): V => add([out[0] * l * s, y - drop * l * s * s * 0.9 + 0.12 * l * s - Math.abs(k) * w * 0.45 + (s ? 0 : 0.05), out[2] * l * s], side, k * w * (s ? 1 : 0.6))
      const light = (at: V): V => unit([at[0] / wide + out[0] * 0.5, 0.62, at[2] / wide + out[2] * 0.5]), q = (s: number, k: number, u: number, v: number) => { const at = p(s, k); return m.point(at, light(at), 'fir', u, v, shade(tone, (0.34 + 0.72 * s) * b * 1.35), s * 0.5 + 0.05) }
      if (!fine) { const [a0, a1, a2, c0, c1, c2] = [q(0, -1, 0, 0), q(0, 0, 0, 0.5), q(0, 1, 0, 1), q(1, -1, 1, 0), q(1, 0, 1, 0.5), q(1, 1, 1, 1)]; m.quad(a0, a1, c0, c1); m.quad(a1, a2, c1, c2); continue }
      const [a0, a1, a2, b0, b1, b2, c0, c1, c2] = [q(0, -1, 0, 0), q(0, 0, 0, 0.5), q(0, 1, 0, 1), q(0.55, -1, 0.55, 0), q(0.55, 0, 0.55, 0.5), q(0.55, 1, 0.55, 1), q(1, -1, 1, 0), q(1, 0, 1, 0.5), q(1, 1, 1, 1)]
      m.quad(a0, a1, b0, b1); m.quad(a1, a2, b1, b2); m.quad(b0, b1, c0, c1); m.quad(b1, b2, c1, c2)
    }
  }
  return m.done()
}

/* ---------- tea and rice ---------- */

export const TEA = { long: 6, wide: 1.3, high: 0.95 }
/** A piece of a row of tea, along x: cut flat on top, as the pickers keep it. `fine` 2: leaves; 1: a few; 0: only the body. */
function tea(seed: number, fine: 0 | 1 | 2): Shape {
  const m = new Maker(), r = seeded(seed), cols = fine === 2 ? 10 : fine === 1 ? 5 : 1, ring: [number, number, number][] = fine ? [[-1, 0, 0.35], [-1.02, 0.55, 0.75], [-0.7, 0.96, 1], [0, 1.03, 1.12], [0.7, 0.96, 1], [1.02, 0.55, 0.75], [1, 0, 0.35]] : [[-1, 0, 0.45], [-0.75, 1, 1.05], [0.75, 1, 1.05], [1, 0, 0.45]]
  let before = -1
  for (let i = 0; i <= cols; i++) {
    const x = (i / cols - 0.5) * TEA.long, start = m.p.length / 3, bump = fine ? 0.9 + 0.14 * Math.sin(i * 2.1 + seed) + r() * 0.06 : 1
    ring.forEach(([z, y, light], k) => { const n: V = unit([0, 0.25 + y * y, z * 0.8]); m.point([x, y * TEA.high * (0.94 + 0.06 * bump) - (y ? 0 : 0.3), z * TEA.wide * 0.5 * bump], n, 'tea', i % 2 ? 1 : 0, fine ? k % 2 : k / (ring.length - 1), shade([1, 1.02, 0.9], light), y * 0.15) })
    if (before >= 0) for (let k = 0; k < ring.length - 1; k++) m.quad(before + k, before + k + 1, start + k, start + k + 1)
    before = start
  }
  for (let k = 0; k < (fine === 2 ? 84 : fine === 1 ? 14 : 0); k++) {
    const x = (r() - 0.5) * TEA.long, z = (r() - 0.5) * 2, edge = Math.abs(z) > 0.78, y = edge ? 0.35 + r() * 0.55 : 0.98, size = (fine === 2 ? 0.17 : 0.34) * (0.8 + r() * 0.5), a = r() * 6.28, up: V = edge ? unit([Math.cos(a) * 0.4, 0.8, Math.sign(z) * 0.5]) : unit([Math.cos(a), 0.55, Math.sin(a)]), right = unit(cross(up, [Math.sin(a), 0.2, Math.cos(a)]))
    m.card([x, y * TEA.high, z * TEA.wide * 0.5], mul(right, size), mul(up, size), unit([0, 1, z * 0.6]), 'bush', shade([1.05, 1.18, 0.75], edge ? 0.8 : 1.12), 0.5)
  }
  return m.done()
}

export const RICE = ['seedling', 'green', 'golden', 'cut'] as const
export type RiceAge = 0 | 1 | 2 | 3
/** What each age looks like: height in metres, colour of the plants, colour of the field between them, and how much water stands there. */
export const RICE_LOOK: { high: number; leaf: Tone; field: Tone; wet: number }[] = [
  { high: 0.24, leaf: [0.3, 0.5, 0.09], field: [0.12, 0.13, 0.07], wet: 1 }, { high: 0.72, leaf: [0.18, 0.33, 0.06], field: [0.165, 0.275, 0.07], wet: 0.06 },
  { high: 0.84, leaf: [0.5, 0.41, 0.11], field: [0.47, 0.38, 0.12], wet: 0 }, { high: 0.13, leaf: [0.5, 0.4, 0.2], field: [0.34, 0.27, 0.15], wet: 0 },
]
/** One clump of rice, 1 metre high: only for the sheet. In the fields grass.ts draws the blades. */
function rice(age: RiceAge): Shape {
  const m = new Maker(), r = seeded(40 + age), look = RICE_LOOK[age], blades = [9, 16, 16, 9][age]
  for (let k = 0; k < blades; k++) {
    const a = r() * 6.28, out: V = [Math.cos(a), 0, Math.sin(a)], side: V = [-out[2], 0, out[0]], h = look.high * (0.75 + r() * 0.4), far = h * (0.2 + r() * 0.35), w = 0.008 + r() * 0.004, droop = age === 2 ? 0.8 : age === 3 ? 1 : 0.95, tone = shade(look.leaf, 1.5 + r() * 0.7), n: V = unit([out[0] * 0.4, 1, out[2] * 0.4])
    const p = (s: number, y: number, k: number, light: number, t = tone) => m.point(add([out[0] * far * s + out[0] * 0.03, y * h, out[2] * far * s + out[2] * 0.03], side, k), n, 'white', 0.5, 0.5, shade(t, light), s)
    const a0 = p(0, 0, -w, 0.45), a1 = p(0, 0, w, 0.45), b0 = p(0.4, 0.68, -w, 0.95), b1 = p(0.4, 0.68, w, 0.95), c = p(1, droop, 0, 1.15); m.quad(a0, a1, b0, b1); m.i.push(b0, b1, c)
    if (age === 2 && k % 2) { const d0 = p(0.5, 0.9, -0.016, 1.2, [1.2, 0.9, 0.35]), d1 = p(0.5, 0.9, 0.016, 1.2, [1.2, 0.9, 0.35]), e = p(1.25, 0.62, 0, 1.1, [1.2, 0.9, 0.35]); m.i.push(d0, d1, e) }
  }
  return m.done()
}

/* ---------- the list ---------- */

export type Kind = 'coconut' | 'areca' | 'banana' | 'broad' | 'slim' | 'bush' | 'hedge' | 'leafy' | 'fir' | 'birch' | 'acacia' | 'scrub' | 'tea' | 'rice' | /* added by people */ 'added'
/** `snow`: 1 needles carry it, 2 the leaves have fallen, 0 they stay. `low`: lower than a person, or not much higher. */
export interface Form { kind: Kind; make: (fine: boolean) => Shape; /** Radius of the trunk that stops a person, 0: one walks through. */ trunk: number; /** How far leaves reach from the trunk. */ wide: number; low: boolean; snow: 0 | 1 | 2 }
/** How one plant grows, as the code here takes it. recipe.ts makes this from the words of an AI. */
export type Grown = { grows: 'palm'; f: PalmForm } | { grows: 'banana'; f: BananaForm } | { grows: 'tree'; f: TreeForm } | { grows: 'fir'; f: FirForm } | { grows: 'free'; f: { seed: number; high: number; thick: number; wide: number } }
export const grow = (g: Grown, fine: boolean): Shape => (g.grows === 'palm' ? palm(g.f, fine) : g.grows === 'banana' ? banana(g.f, fine) : g.grows === 'tree' ? tree(g.f, fine) : g.grows === 'fir' ? fir(g.f, fine) : new Maker().done())
/** Where the middle of the stem is at the share `t` of its height. */
export const stemAt = (g: Grown, t: number): [number, number, number] => (g.grows === 'palm' ? bend(g.f, t) : [0, t * (g.f.high ?? 2.3), 0])
export const leavesAt = (list: Cluster[], fine: boolean): Shape => { const m = new Maker(); list.forEach((c, k) => cluster(m, c, 500 + k * 13, fine)); return m.done() }
/** Several shapes as one. */
export function joined(list: Shape[]): Shape {
  const all = list.filter((s) => s.index.length); if (all.length === 1) return all[0]
  const sum = (k: 'position' | 'normal' | 'uv' | 'tone' | 'index') => all.reduce((n, s) => n + s[k].length, 0), out: Shape = { position: new Float32Array(sum('position')), normal: new Float32Array(sum('normal')), uv: new Float32Array(sum('uv')), tone: new Uint8Array(sum('tone')), index: new Uint16Array(sum('index')) }; let p = 0, i = 0
  for (const s of all) { out.position.set(s.position, p * 3); out.normal.set(s.normal, p * 3); out.uv.set(s.uv, p * 2); out.tone.set(s.tone, p * 4); for (let k = 0; k < s.index.length; k++) out.index[i + k] = s.index[k] + p; p += s.position.length / 3; i += s.index.length }
  return out
}
const MANGO: TreeForm = { seed: 3, high: 11, fork: 2.6, thick: 0.34, wide: 5, deep: 4.1, clouds: 11, cards: 62, card: 0.78, cell: 'mango', tone: [0.92, 0.98, 0.9] }
const RAIN: TreeForm = { seed: 8, high: 14, fork: 3.6, thick: 0.46, wide: 8.4, deep: 4.2, clouds: 15, cards: 56, card: 1.05, cell: 'rain', tone: [1, 1.03, 0.92], cloud: 0.36 }
const JACK: TreeForm = { seed: 14, high: 15, fork: 4.4, thick: 0.32, wide: 4.4, deep: 5.4, clouds: 12, cards: 58, card: 0.82, cell: 'mango', tone: [0.82, 0.95, 0.78], bark: [0.85, 0.75, 0.66] }
const OAK: TreeForm = { seed: 21, high: 13, fork: 3.2, thick: 0.4, wide: 5.8, deep: 5, clouds: 13, cards: 58, card: 0.86, cell: 'oak', tone: [1, 1, 0.9], bark: [0.78, 0.74, 0.68] }
const LIME: TreeForm = { seed: 25, high: 12, fork: 3.4, thick: 0.26, wide: 4, deep: 4.5, clouds: 11, cards: 54, card: 0.76, cell: 'oak', tone: [1.1, 1.06, 0.82], bark: [0.8, 0.77, 0.7] }
const BIRCH: TreeForm = { seed: 31, high: 11.5, fork: 3.2, thick: 0.15, wide: 2.5, deep: 4.4, clouds: 12, cards: 34, card: 0.6, cell: 'birch', tone: [1.12, 1.08, 0.85], bark: [1.75, 1.75, 1.7], barkCell: 'rings', cloud: 0.44 }
const ACACIA: TreeForm = { seed: 41, high: 7, fork: 2.3, thick: 0.2, wide: 4.6, deep: 1.7, clouds: 10, cards: 46, card: 0.62, cell: 'acacia', tone: [1.02, 0.98, 0.8], roof: 1, cloud: 0.4, bark: [0.75, 0.66, 0.56] }
const BUSH: TreeForm = { seed: 51, high: 1.7, fork: 0, thick: 0, wide: 1.2, deep: 0.95, clouds: 6, cards: 34, card: 0.32, cell: 'bush', tone: [0.98, 1, 0.85], cloud: 0.62 }
const HEDGE: TreeForm = { seed: 55, high: 1.8, fork: 0, thick: 0, wide: 1.25, deep: 1, clouds: 7, cards: 36, card: 0.32, cell: 'bush', tone: [0.8, 0.95, 0.72], flowers: 0.22, cloud: 0.6 }
const SCRUB: TreeForm = { seed: 61, high: 0.95, fork: 0, thick: 0, wide: 0.8, deep: 0.55, clouds: 4, cards: 26, card: 0.32, cell: 'twig', tone: [1.1, 1.02, 0.85], cloud: 0.62 }
const SLIM: TreeForm = { seed: 71, high: 16, fork: 5, thick: 0.2, wide: 2.6, deep: 5.8, clouds: 13, cards: 34, card: 0.68, cell: 'acacia', tone: [0.95, 1.08, 1], bark: [0.95, 0.92, 0.86], cloud: 0.42 }
const COCO: PalmForm = { seed: 2, high: 12.5, lean: 1.5, fronds: 23, long: 5.3, thick: 0.17, nuts: 9 }
const t = (f: TreeForm): Grown => ({ grows: 'tree', f }), p = (f: PalmForm): Grown => ({ grows: 'palm', f })
/** The plants that the game has from the beginning. People make them better on the server, by these ids: see THE THINGS OF THE GAME ITSELF in contract.txt. The order gives the numbers of the forms. */
export const BUILT: { id: string; name: string; region: string; kind: Kind; snow: 0 | 1 | 2; grown: Grown[] }[] = [
  { id: 'coconut-palm', name: 'Coconut palm', region: 'Kerala, warm coasts, oases', kind: 'coconut', snow: 0, grown: [p(COCO), p({ ...COCO, seed: 5, high: 14.5, lean: 2.8, fronds: 21 }), p({ ...COCO, seed: 9, high: 9, lean: 0.7, fronds: 24, long: 5.5 })] },
  { id: 'areca-palm', name: 'Areca palm', region: 'Kerala', kind: 'areca', snow: 0, grown: [p({ seed: 12, high: 11.5, lean: 0.25, fronds: 11, long: 2.1, thick: 0.075, nuts: 4, wide: 0.42, green: [0.88, 1, 0.85] })] },
  { id: 'banana', name: 'Banana', region: 'Kerala, warm lands', kind: 'banana', snow: 0, grown: [{ grows: 'banana', f: { seed: 4, stems: 3 } }, { grows: 'banana', f: { seed: 17, stems: 2 } }] },
  { id: 'mango-tree', name: 'Mango tree', region: 'Kerala, warm lands', kind: 'broad', snow: 2, grown: [t(MANGO)] },
  { id: 'rain-tree', name: 'Rain tree', region: 'Kerala, warm lands', kind: 'broad', snow: 2, grown: [t(RAIN)] },
  { id: 'jackfruit-tree', name: 'Jackfruit tree', region: 'Kerala, warm lands', kind: 'broad', snow: 2, grown: [t(JACK)] },
  { id: 'silver-oak', name: 'Silver oak', region: 'The Western Ghats, warm forests', kind: 'slim', snow: 2, grown: [t(SLIM)] },
  { id: 'bush', name: 'Bush', region: 'Nearly everywhere', kind: 'bush', snow: 2, grown: [t(BUSH), t({ ...BUSH, seed: 57, high: 1.25, wide: 1.35, deep: 0.75, tone: [1.12, 1.06, 0.8] })] },
  { id: 'hibiscus-hedge', name: 'Hibiscus hedge', region: 'Kerala', kind: 'hedge', snow: 2, grown: [t(HEDGE)] },
  { id: 'oak', name: 'Oak', region: 'Mild lands: Europe, North America, East Asia', kind: 'leafy', snow: 2, grown: [t(OAK)] },
  { id: 'lime-tree', name: 'Lime tree', region: 'Mild lands: Europe, North America, East Asia', kind: 'leafy', snow: 2, grown: [t(LIME)] },
  { id: 'fir', name: 'Fir', region: 'Mild and cold lands', kind: 'fir', snow: 1, grown: [{ grows: 'fir', f: { seed: 6, high: 15, wide: 2.9, thick: 0.24 } }, { grows: 'fir', f: { seed: 16, high: 11, wide: 2.5, thick: 0.2 } }] },
  { id: 'birch', name: 'Birch', region: 'Mild and cold lands', kind: 'birch', snow: 2, grown: [t(BIRCH), t({ ...BIRCH, seed: 36, high: 9, wide: 2.2, deep: 3.4, clouds: 10 })] },
  { id: 'acacia', name: 'Acacia', region: 'Dry lands, savanna', kind: 'acacia', snow: 2, grown: [t(ACACIA), t({ ...ACACIA, seed: 47, high: 5.2, wide: 3.4, clouds: 7, fork: 1.6 })] },
  { id: 'dry-scrub', name: 'Dry scrub', region: 'Dry and cold lands', kind: 'scrub', snow: 0, grown: [t(SCRUB), t({ ...SCRUB, seed: 66, high: 0.7, wide: 1, clouds: 5, tone: [1.3, 1.1, 0.8] })] },
]
const LOW = new Set<Kind>(['bush', 'hedge', 'scrub', 'banana'])
/** What the rest of the game has to know about a plant that grows like this. `more`: what is put on it, near and far. */
export function formOf(g: Grown, kind: Kind, snow: 0 | 1 | 2, more?: (fine: boolean) => Shape[]): Form {
  const [trunk, wide] = g.grows === 'palm' ? [g.f.thick, g.f.long * 0.8] : g.grows === 'banana' ? [0, 1.9 * ((g.f.long ?? 2.2) / 2.2)] : g.grows === 'tree' ? [g.f.fork > 0.4 ? g.f.thick : 0, g.f.wide] : g.grows === 'fir' ? [g.f.thick ?? g.f.high * 0.017, g.f.wide - 0.1] : [g.f.thick, g.f.wide]
  return { kind, trunk, wide, snow, low: kind === 'added' ? (g.f.high ?? 2.3) < 3 : LOW.has(kind), make: more ? (fine) => joined([grow(g, fine), ...more(fine)]) : (fine) => grow(g, fine) }
}
/** All forms that are drawn now, by their number. The first ones are those of BUILT; taken.ts puts better ones in their place, and the added ones behind them. */
export const FORMS: Form[] = BUILT.flatMap((b) => b.grown.map((g) => formOf(g, b.kind, b.snow)))
/** Numbers of the forms of a kind. */
export const formsOf = (kind: Kind): number[] => FORMS.flatMap((f, i) => (f.kind === kind ? [i] : []))
export const teaShape = (fine: 0 | 1 | 2): Shape => tea(7, fine)
export const riceShape = rice
