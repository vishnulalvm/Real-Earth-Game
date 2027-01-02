/**
 * One maker for all four-legged bodies. A kind is a list of measures (kinds.ts), in shares of its height at the shoulders; from them come the joints, and the soft body around them.
 * It looks to the north (-z), x is its right side, the ground is at 0. Pure: the joints are asked for on the main thread, the body is made in a worker.
 */
import { clamp, cut, egg, melt, mix, net, smooth, soft, tube, type Box, type Field, type String3, type Tube } from './net'

export type P2 = [y: number, z: number]
export interface LegSpec {
  /** Shoulder or hip, elbow or knee, wrist or heel, fetlock. */
  j: [P2, P2, P2, P2]
  /** Half the width between the legs: at the top and at the foot. */
  x: [number, number]
  /** The flesh from the back down to the second joint. */
  flesh: Tube
  /** Thickness: just under the second joint, at the third, in the middle of the shank, at the fetlock. */
  r: [number, number, number, number]
}
export interface HeadSpec {
  long: number; /** Radians below level. */ tilt: number
  /** Along the head, 0 at the neck .. 1 at the nose: share, half width, half height, above the middle line. In shares of its length. */
  s: [u: number, w: number, h: number, v: number][]; power?: number
  eye: [u: number, v: number, x: number, r: number]
  /** More flesh on the head, a beard for example: along, above, aside, then the three radii, and how soft. In shares of its length. */
  eggs?: [number, number, number, number, number, number, number][]
}
export interface EarSpec { at: [u: number, v: number, x: number]; long: number; wide: number; /** To the side, up, to the front. */ dir: [number, number, number]; thick?: number; cup?: number; /** Where the open side looks. */ open?: [number, number, number]; /** Broad to its tip (0.4) or pointed (1.4); the tip bent to the open side. */ round?: number; fold?: number; /** Widest at its root, as with a cat. */ wedge?: boolean }
export interface Spec {
  /** Height at the shoulders in metres. */
  h: number
  trunk: [z: number, y: number, w: number, h: number][]; power?: number
  front: LegSpec; hind: LegSpec
  foot: 'hoof' | 'paw' | 'pad' | 'column'; footSize: number
  /** From inside the chest to the back of the head. */
  neck: Tube; head: HeadSpec; ears: EarSpec
  /** Points from the back of the head: to the side, up, back; and the thickness. */
  horns?: String3[]
  tail: [y: number, z: number, r: number][]
  /** More flesh: eggs [x, y, z, rx, ry, rz, how soft], and sheets. */
  eggs?: [number, number, number, number, number, number, number][]; sheets?: Tube[]
  /** The trunk of an elephant, from the face down. */
  hose?: [y: number, z: number, r: number][]
  /** Length of wool or shaggy hair, and where it ends when only the front has it: a mane. */
  wool?: number; woolTo?: number; /** How fine the net of a woolly body is, against a smooth one. */ weave?: number
  paint: (p: Spot) => Paint
  /** Points along a line in which stripes run across. */
  fine?: number
}
/** A point of the body in shares of the height. `u`, `v`: along and above the middle line of the head, or along a part from its root (0) to its tip (1). */
export interface Spot { part: 'body' | 'head' | 'ear' | 'horn' | 'tail' | 'eye' | 'hose'; x: number; y: number; z: number; u: number; v: number; nx: number; ny: number; nz: number; /** 0 trunk .. 1 on the lower leg, and which one. */ leg: number; front: boolean }
/** A colour, or how light the own colour of the animal is there; and how much of it is coat (1), bare skin (0.5) or wet and smooth (0). */
export type Paint = [colour: string | number, coat: number]

export const BONES = ['hips', 'spine', 'chest', 'neck1', 'neck2', 'head', 'jaw', 'earL', 'earR', 'tail1', 'tail2', 'tail3', 'fl1', 'fl2', 'fl3', 'fl4', 'fr1', 'fr2', 'fr3', 'fr4', 'hl1', 'hl2', 'hl3', 'hl4', 'hr1', 'hr2', 'hr3', 'hr4', 'hose1', 'hose2', 'hose3', 'hose4'] as const
export const B = Object.fromEntries(BONES.map((b, i) => [b, i])) as Record<(typeof BONES)[number], number>
/** What the movement has to know: each joint in metres. */
export interface Rig { h: number; joints: Float32Array; /** Lengths of the four parts of a leg, and their angles in the resting body (0 down, positive to the front): front, hind. */ legs: { long: [number, number, number, number]; angle: [number, number, number, number]; x: [number, number]; top: P2 }[]; headLong: number; tilt: number; /** The slope of the neck in the resting body. */ neck: [number, number] }

const headAt = (s: Spec): P2 => { const n = s.neck[s.neck.length - 1]; return [n[0], n[1]] }
/** A place in the head: along it, above its middle line. */
const inHead = (s: Spec, u: number, v: number): P2 => { const [y, z] = headAt(s), l = s.head.long, c = Math.cos(s.head.tilt), n = Math.sin(s.head.tilt); return [y - u * l * n + v * l * c, z - u * l * c - v * l * n] }
const half = (t: Tube): P2 => { const i = (t.length - 1) / 2, a = t[Math.floor(i)], b = t[Math.ceil(i)]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }

const half5 = (t: Tube): number => (t[Math.floor((t.length - 1) / 2)][4] + t[Math.ceil((t.length - 1) / 2)][4]) / 2

export function rigOf(s: Spec): Rig {
  const J = new Float32Array(BONES.length * 3), put = (b: number, x: number, y: number, z: number) => { J[b * 3] = x * s.h; J[b * 3 + 1] = y * s.h; J[b * 3 + 2] = z * s.h }
  const [n0] = s.neck, nm = half(s.neck), hd = headAt(s), hip = s.hind.j[0], sh = s.front.j[0], back = (hip[0] + sh[0]) / 2 + 0.06
  put(B.hips, 0, hip[0] + 0.02, hip[1]); put(B.spine, 0, back, mix(hip[1], sh[1], 0.45)); put(B.chest, 0, sh[0] + 0.08, sh[1] + 0.12)
  put(B.neck1, 0, n0[0], n0[1]); put(B.neck2, 0, ...nm); put(B.head, 0, ...hd); put(B.jaw, 0, ...inHead(s, 0.22, -0.1))
  for (const e of [-1, 1]) { const [y, z] = inHead(s, s.ears.at[0], s.ears.at[1]); put(e < 0 ? B.earL : B.earR, e * s.ears.at[2] * s.head.long, y, z) }
  const t = s.tail, ta = t[0], tb = t[Math.floor(t.length / 3)], tc = t[Math.floor((t.length * 2) / 3)]; put(B.tail1, 0, ta[0], ta[1]); put(B.tail2, 0, tb[0], tb[1]); put(B.tail3, 0, tc[0], tc[1])
  const hose = s.hose ?? []; for (let i = 0; i < 4; i++) { const p = hose[Math.min(Math.floor((i * hose.length) / 4), hose.length - 1)]; if (p) put(B.hose1 + i, 0, p[0], p[1]); else put(B.hose1 + i, 0, ...hd) }
  const legs = [s.front, s.hind].map((l, k) => {
    for (const e of [0, 1]) for (let i = 0; i < 4; i++) put((k ? B.hl1 : B.fl1) + e * 4 + i, (e ? 1 : -1) * mix(l.x[0], l.x[1], (l.j[0][0] - l.j[i][0]) / l.j[0][0]), ...l.j[i])
    const ends = [...l.j, [0, l.j[3][1] - (s.foot === 'hoof' ? 0.035 : 0.01)] as P2], long = [0, 1, 2, 3].map((i) => Math.hypot(ends[i + 1][0] - ends[i][0], ends[i + 1][1] - ends[i][1]) * s.h), angle = [0, 1, 2, 3].map((i) => Math.atan2(-(ends[i + 1][1] - ends[i][1]), -(ends[i + 1][0] - ends[i][0])))
    return { long, angle, x: [l.x[0] * s.h, l.x[1] * s.h], top: [l.j[0][0] * s.h, l.j[0][1] * s.h] } as Rig['legs'][number]
  })
  return { h: s.h, joints: J, legs, headLong: s.head.long * s.h, tilt: s.head.tilt, neck: [Math.atan2(nm[0] - n0[0], -(nm[1] - n0[1])), Math.atan2(hd[0] - nm[0], -(hd[1] - nm[1]))] }
}

const noise = (x: number, y: number, z: number) => Math.sin(x * 1.3 + Math.sin(y * 1.7 + z * 0.9) * 1.4) * Math.sin(y * 1.1 + Math.sin(z * 1.5 - x * 0.7) * 1.3) * Math.sin(z * 1.2 + Math.sin(x * 1.6 + y * 0.8) * 1.2)

export interface Body { position: Float32Array; normal: Int8Array; paint: Uint8Array; /** The line for stripes, and how light the own colour of the animal is there. */ grain: Int16Array; bones: Uint8Array; weights: Uint8Array; index: Uint16Array; high: number }
/** Made once for each kind. `size`: how large the cells are, 1 for near. */
export function bodyOf(s: Spec, size = 1): Body {
  const pos: number[] = [], nor: number[] = [], paint: number[] = [], grain: number[] = [], bones: number[] = [], weights: number[] = [], index: number[] = []
  // ---- the fields, all in shares of the height ----
  const trunkT = smooth(s.trunk, 4), power = s.power ?? 2.3
  /** The trunk is a row of cross-sections along z. */
  const trunk: Field = (x, y, z) => {
    let i = 0; const n = trunkT.length; while (i < n - 2 && z > trunkT[i + 1][0]) i++
    const a = trunkT[i], b = trunkT[i + 1], t = clamp((z - a[0]) / (b[0] - a[0])), w = mix(a[2], b[2], t), h = mix(a[3], b[3], t), qx = Math.abs(x) / w, qy = Math.abs(y - mix(a[1], b[1], t)) / h, k = (qx ** power + qy ** power) ** (1 / power), d = (k - 1) * mix(w, h, clamp(qy / (qx + qy + 1e-6)))
    return cut(d, Math.max(trunkT[0][0] - z, z - trunkT[n - 1][0]), 0.06)
  }
  const flesh = [s.front, s.hind].map((l) => smooth(l.flesh, 3)), low = [s.front, s.hind].map((l) => lower(l))
  function lower(l: LegSpec): Tube {
    const [, b, c, d] = l.j, x = (y: number) => mix(l.x[0], l.x[1], (l.j[0][0] - y) / l.j[0][0]), [r0, r1, r2, r3] = l.r, hind = l === s.hind, soften = s.foot === 'column' ? 1 : 0
    // The heel of a hind leg stands out to the back, the wrist of a front leg to the front.
    const m1: P2 = [mix(b[0], c[0], 0.4), mix(b[1], c[1], 0.4)], m2: P2 = [mix(c[0], d[0], 0.45), mix(c[1], d[1], 0.45)]
    return [[b[0], b[1], x(b[0]), r0 * 0.9, r0 * 1.12], [m1[0], m1[1], x(m1[0]), mix(r0, r1, 0.45) * 0.88, mix(r0, r1, 0.4) * 1.08], [c[0] + 0.02, c[1] + (hind ? 0.006 : -0.002), x(c[0]), r1 * 0.88, r1 * (hind ? 1.25 : 1.06)], [c[0] - 0.02, c[1], x(c[0]), r1 * 0.86, r1 * 1.05], [m2[0], m2[1], x(m2[0]), r2 * 0.86, r2 * mix(1.16, 1, soften)], [d[0], d[1], x(d[0]), r3 * 0.95, r3 * 1.1]]
  }
  const F = s.footSize
  const foot = (l: LegSpec, x: number, y: number, z: number): number => {
    const [fy, fz] = l.j[3], fx = l.x[1], r = l.r[3]
    if (s.foot === 'hoof') { const d = tube([[fy, fz, fx, r * 0.95, r * 1.1], [F * 1.05, fz - 0.022, fx, r * 0.98, r], [F * 0.75, fz - 0.03, fx, F * 0.62, F * 0.72], [0, fz - 0.042, fx, F * 0.74, F * 0.98]], x, y, z); return cut(d - 0.004 * soft(F * 0.95, F * 0.85, y), -y, 0.006) }
    if (s.foot === 'paw') {
      let d = tube([[fy, fz, fx, r, r * 1.05], [F * 0.75, fz - 0.012, fx, F * 0.72, F * 0.72]], x, y, z); d = melt(d, egg(x - fx, y - F * 0.5, z - fz + F * 0.95, F * 0.92, F * 0.62, F * 1.35), 0.03)
      for (const [tx, tz] of [[-0.62, 1.75], [-0.22, 2.05], [0.22, 2.05], [0.62, 1.75]]) d = melt(d, egg(x - fx - tx * F, y - F * 0.36, z - fz + tz * F, F * 0.3, F * 0.4, F * 0.5), 0.012)
      return cut(d, -y, 0.01)
    }
    if (s.foot === 'pad') { const d = tube([[fy, fz, fx, r, r * 1.1], [F * 0.6, fz - 0.02, fx, F * 0.8, F * 0.85]], x, y, z); return cut(melt(d, egg(x - fx, y - F * 0.2, z - fz + 0.028, F * 1.05, F * 0.5, F * 1.3), 0.03), -y, 0.008) }
    return cut(tube([[fy, fz, fx, r, r], [0.0, fz - 0.012, fx, F, F * 1.08]], x, y, z), -y, 0.012)
  }
  const oneLeg = (k: number, x: number, y: number, z: number) => { const l = k ? s.hind : s.front, a = Math.abs(x); let d = y > l.j[1][0] - 0.16 ? tube(flesh[k], a, y, z, 2.2) : 1; if (y < l.j[1][0] + 0.1) d = melt(d, tube(low[k], a, y, z), 0.045); if (y < l.j[3][0] + 0.06) d = melt(d, foot(l, a, y, z), 0.018); return d }
  /** It ends inside of the head, so that nothing of it comes out when the head turns against it. */
  const neckT = smooth(s.neck.map((q, i, l): Tube[number] => (i === l.length - 1 ? [q[0], q[1], q[2], q[3] * 0.88, q[4] * 0.76] : q)), 3), hornsT = (s.horns ?? []).map((h) => smooth(h, 4)), hd = headAt(s), tilt = s.head.tilt, L = s.head.long, ct = Math.cos(tilt), st = Math.sin(tilt), headT = smooth(s.head.s, 4), hp = s.head.power ?? 2.3
  /** The trunk of an elephant grows out of its face. */
  const faceT: Tube | null = s.hose ? s.hose.slice(0, 3).map(([y, z, r]) => [y, z, 0, r, r]) : null
  const uv = (y: number, z: number): [number, number] => { const dy = y - hd[0], dz = z - hd[1]; return [(-dy * st - dz * ct) / L, (dy * ct - dz * st) / L] }
  const skull: Field = (x, y, z) => {
    const [u, v] = uv(y, z); let i = 0; const n = headT.length; while (i < n - 2 && u > headT[i + 1][0]) i++
    const a = headT[i], b = headT[i + 1], t = clamp((u - a[0]) / (b[0] - a[0])), w = mix(a[1], b[1], t), h = mix(a[2], b[2], t), qx = Math.abs(x) / L / w, qy = Math.abs(v - mix(a[3], b[3], t)) / h, k = (qx ** hp + qy ** hp) ** (1 / hp)
    let d = cut((k - 1) * mix(w, h, clamp(qy / (qx + qy + 1e-6))), Math.max(headT[0][0] - u, u - headT[n - 1][0]), 0.13) * L
    for (const q of s.head.eggs ?? []) d = melt(d, egg((u - q[0]) * L, (v - q[1]) * L, (Math.abs(x) / L - q[2]) * L, q[3] * L, q[4] * L, q[5] * L), q[6] * L)
    if (faceT && y < faceT[0][0] + 0.2) d = melt(d, tube(faceT, x, y, z), 0.07)
    const [eu, ev, ex, er] = s.head.eye, rim = Math.hypot((u - eu + er * 0.3) * L, (v - ev - er * 0.55) * L, Math.abs(x) - (ex - er * 0.9) * L) - er * 1.25 * L; d = melt(d, rim, er * L * 1.3)
    return cut(d, -(Math.hypot((u - eu) * L, (v - ev) * L, Math.abs(x) - (ex + er * 0.35) * L) - er * 1.15 * L), er * L * 0.7)
  }
  const wool = s.wool ?? 0, hoseT = s.hose ? smooth(s.hose.map(([y, z, r]) => [0, y, z, r] as [number, number, number, number]), 3) : null
  const solid: Field = (x, y, z) => {
    const a = Math.abs(x); let d = y > 0.2 ? trunk(x, y, z) : 1
    for (const e of s.eggs ?? []) d = melt(d, egg(a - e[0], y - e[1], z - e[2], e[3], e[4], e[5]), e[6]); for (const t of s.sheets ?? []) d = melt(d, tube(t, x, y, z), 0.03)
    d = melt(d, tube(neckT, x, y, z, 2.1), 0.07)
    if (wool) { const w = soft(0.02, 0.12, y - s.front.j[2][0] - 0.06) * (s.woolTo === undefined ? soft(-0.1, -0.02, z - hd[1] - 0.12) : soft(s.woolTo, s.woolTo - 0.12, z)); d -= wool * w * (0.86 + 0.28 * noise(x * 26, y * 26, z * 26)) }
    return d
  }
  const body: Field = (x, y, z) => { let d = solid(x, y, z); if (y < 1) d = melt(d, Math.min(oneLeg(0, x, y, z), oneLeg(1, x, y, z)), y > 0.3 ? 0.05 : 0.01); return d }
  const whole: Field = (x, y, z) => Math.min(body(x, y, z), z < hd[1] + 0.12 ? skull(x, y, z) : 1)

  // ---- which joints move a point ----
  const chain = (l: LegSpec, y: number, z: number, a: number): { s: number; d: number; long: number[] } => {
    const ends = [...l.j, [0, l.j[3][1] - 0.03] as P2]; let best = 1e9, at = 0, sum = 0; const long: number[] = []
    for (let i = 0; i < 4; i++) { const p = ends[i], q = ends[i + 1], dy = q[0] - p[0], dz = q[1] - p[1], len = Math.hypot(dy, dz), raw = ((y - p[0]) * dy + (z - p[1]) * dz) / (len * len), t = clamp(raw, i ? 0 : -1, 1), d = Math.hypot(y - p[0] - dy * clamp(raw), z - p[1] - dz * clamp(raw), a - mix(l.x[0], l.x[1], (l.j[0][0] - y) / l.j[0][0])); long.push(len); if (d < best) { best = d; at = sum + t * len } sum += len }
    return { s: at, d: best, long }
  }
  /** How much a point of the neck goes with the head: the same for both nets that meet there. */
  const headShare = (x: number, y: number, z: number): number => (Math.hypot(y - hd[0], z - hd[1]) > 1.4 * L ? 0 : soft(0.06, 0.004, skull(x, y, z)) * soft(-0.22, 0.02, uv(y, z)[0]))
  let legShare = 0, legFront = false
  const weigh = (x: number, y: number, z: number): [number, number][] => {
    const out: [number, number][] = [], a = Math.abs(x); let left = 1; legShare = 0
    for (const k of [0, 1]) {
      const l = k ? s.hind : s.front; if (y > l.j[0][0] + 0.12) continue
      const c = chain(l, y, z, a), first = c.long[0], reach = l.r[0], over = soft(-0.12 * first, 0.85 * first, c.s) * soft(reach * 4.2, reach * 1.5, c.d) * soft(0.012, 0.045, a * (y > l.j[2][0] ? 1 : 9)); if (over < 0.01) continue
      const b = (k ? B.hl1 : B.fl1) + (x > 0 ? 4 : 0), j1 = c.long[0], j2 = j1 + c.long[1], j3 = j2 + c.long[2], r = 0.035, w2 = soft(j1 - r * 1.7, j1 + r * 1.7, c.s), w3 = soft(j2 - r, j2 + r, c.s), w4 = soft(j3 - r * 0.6, j3 + r * 0.6, c.s), take = over * left
      out.push([b, take * (1 - w2)], [b + 1, take * (w2 - w3)], [b + 2, take * (w3 - w4)], [b + 3, take * w4]); left -= take; if (over > legShare) { legShare = soft(j1 * 0.9, j1 + 0.04, c.s) * over; legFront = !k }
    }
    const n0 = s.neck[0], n1 = half(s.neck), along = (p: P2, q: P2) => ((y - p[0]) * (q[0] - p[0]) + (z - p[1]) * (q[1] - p[1])) / Math.hypot(q[0] - p[0], q[1] - p[1]), l1 = Math.hypot(n1[0] - n0[0], n1[1] - n0[1]), l2 = Math.hypot(hd[0] - n1[0], hd[1] - n1[1])
    // A hump stays with the shoulders when the neck goes down.
    const over = ((y - n0[0]) * (n0[1] - n1[1]) - (n0[1] - z) * (n1[0] - n0[0])) / l1, thick = mix(n0[4], half5(s.neck), clamp(along([n0[0], n0[1]], n1) / l1)), hump = s.eggs?.some((e) => e[0] === 0 && e[1] > 0.9 && e[2] < 0) ? soft(1.5, 1.12, over / thick) : 1
    const neck = hump * soft(-0.06, l1 * 0.75, along([n0[0], n0[1]], n1)) * soft(s.front.j[0][1] + 0.12, s.front.j[0][1] - 0.02, z), up = soft(-l1 * 0.75, l2 * 0.7, along(n1, hd)), top = headShare(x, y, z)
    const n = left * neck; out.push([B.head, n * top], [B.neck2, n * up * (1 - top)], [B.neck1, n * (1 - up) * (1 - top)]); left -= n
    const zh = s.hind.j[0][1], zf = s.front.j[0][1] + 0.12, mid = mix(zh, zf, 0.45), hips = soft(mid, zh - 0.02, z), chest = soft(mid, zf, z); out.push([B.hips, left * hips], [B.chest, left * chest], [B.spine, left * (1 - hips - chest)])
    return out
  }
  // ---- laying the nets ----
  const spot: Spot = { part: 'body', x: 0, y: 0, z: 0, u: 0, v: 0, nx: 0, ny: 0, nz: 0, leg: 0, front: false }
  const tone = (hex: string, i: number) => { const v = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }
  const add = (part: Spot['part'], x: number, y: number, z: number, nx: number, ny: number, nz: number, w: [number, number][], u: number, v: number, line: number, flip = 1): number => {
    Object.assign(spot, { part, x: x * flip, y, z, u, v, nx, ny, nz, leg: part === 'body' ? legShare : 0, front: legFront })
    const [c, coat] = s.paint(spot), k = part === 'eye' ? 1 : part === 'ear' ? 0.92 : (0.55 + 0.45 * clamp(whole(x + nx * 0.05, y + ny * 0.05, z + nz * 0.05) / 0.045)) * (0.62 + 0.38 * clamp(whole(x + nx * 0.16, y + ny * 0.16, z + nz * 0.16) / 0.14)), n = pos.length / 3
    pos.push(x * flip * s.h, y * s.h, z * s.h); nor.push(nx * flip * 127, ny * 127, nz * 127, 0); for (let i = 0; i < 3; i++) paint.push(typeof c === 'number' ? 0 : clamp(Math.sqrt(tone(c, i) * k)) * 255); paint.push(coat * 255); grain.push(clamp(line / 4, -1, 1) * 32767, typeof c === 'number' ? Math.sqrt(clamp(c * k * 0.5)) * 32767 : 0)
    w = w.filter((q) => q[1] > 0.02).sort((a, b) => b[1] - a[1]).slice(0, 4); const sum = w.reduce((q, r) => q + r[1], 0) || 1; let rest = 255
    for (let i = 0; i < 4; i++) { const q = w[i], b = q ? Math.round((q[1] / sum) * 255) : 0, m = i === 3 || i === w.length - 1 ? rest : Math.min(b, rest); bones.push(q ? (flip < 0 ? other(q[0]) : q[0]) : 0); weights.push(q ? m : 0); if (q) rest -= m }
    return n
  }
  const other = (b: number) => (b >= B.fl1 && b <= B.hr4 ? ((b - B.fl1) ^ 4) + B.fl1 : b === B.earR ? B.earL : b === B.earL ? B.earR : b)
  /** A part on the right side, and its mirror on the left. */
  const twin = (field: Field, box: Box, true_: Field | null, w: (x: number, y: number, z: number) => [number, number][], part: Spot['part'], at: (x: number, y: number, z: number) => [number, number, number], only = false) => {
    for (const flip of only ? [1] : [1, -1]) { const own: number[] = []; net(field, box, (x, y, z, nx, ny, nz) => { const q = w(x, y, z), [u, v, line] = at(x, y, z); if (true_) { const e = 0.004, a = true_(x + e, y, z) - true_(x - e, y, z), b = true_(x, y + e, z) - true_(x, y - e, z), c = true_(x, y, z + e) - true_(x, y, z - e), l = Math.hypot(a, b, c) || 1; nx = a / l; ny = b / l; nz = c / l } return add(part, x, y, z, nx, ny, nz, q, u, v, line, flip) }, own); for (let i = 0; i < own.length; i += 3) if (flip > 0) index.push(own[i], own[i + 1], own[i + 2]); else index.push(own[i], own[i + 2], own[i + 1]) }
  }
  const neckLine = (y: number, z: number) => { const n0 = s.neck[0]; return Math.hypot(y - n0[0], z - n0[1]) }
  /** The line that stripes cross: along the trunk, down the legs, up the neck. */
  const lineAt = (y: number, z: number) => { const zf = s.front.j[0][1], up = soft(zf + 0.1, zf - 0.14, z) * soft(-0.02, 0.1, y - s.front.j[0][0]), base = mix(z, zf - neckLine(y, z) * 0.95, up), k = legFront ? 1 : 0.86; return mix(base, y * k * 1.1 + (legFront ? -0.9 : 0.1), legFront ? soft(0.55, 0.42, y) : soft(-0.02, 0.24, z - s.hind.j[0][1] + 0.24) * soft(0.95, 0.62, y)) }
  const c = 0.042 * size, cutF = s.front.j[1][0] - 0.1, cutH = s.hind.j[1][0] - 0.12, ends = s.trunk, zMin = Math.min(hd[1] - 0.02, ends[0][0]) - 0.1, zMax = ends[ends.length - 1][0] + 0.08, wide = Math.max(...s.trunk.map((t) => t[2]), ...s.front.flesh.map((t) => t[2] + t[3]), ...s.hind.flesh.map((t) => t[2] + t[3])) + 0.05 + wool, low0 = Math.min(cutF, cutH), high = Math.max(...s.trunk.map((t) => t[1] + t[3]), ...s.neck.map((t) => t[0] + t[4]), ...(s.eggs ?? []).map((e) => e[1] + e[4])) + 0.05
  // The neck ends inside of the head, and legs begin inside of the flesh: both lie on the same surface there.
  const trunkF: Field = (x, y, z) => Math.max(body(x, y, z), (z < (s.front.j[0][1] + s.hind.j[0][1]) / 2 ? cutF : cutH) - 0.035 - y, z < hd[1] + 0.2 ? Math.min(-skull(x, y, z) - L * 0.05, (uv(y, z)[0] - 0.05) * L) : -1)
  const woolly = wool ? s.weave ?? 0.72 : 1
  twin(trunkF, { from: [-wide, low0 - 0.06, zMin], to: [wide, high, zMax], cell: [c * woolly, c * woolly, c * 1.25 * woolly] }, body, weigh, 'body', (_x, y, z) => [0, 0, lineAt(y, z)], true)
  for (const k of [0, 1]) {
    const l = k ? s.hind : s.front, zs = l.j.map((p) => p[1]), top = (k ? cutH : cutF) + 0.0, r = Math.max(l.r[0], s.footSize * 1.4) * 1.5, legF: Field = (x, y, z) => Math.max(oneLeg(k, x, y, z), y - top), t = Math.max(Math.min(l.r[2] * 0.95, 0.03), 0.02) * size
    twin(legF, { from: [Math.min(l.x[0], l.x[1]) - r, -0.02, Math.min(...zs) - r - 0.05], to: [Math.max(l.x[0], l.x[1]) + r, top + 0.02, Math.max(...zs) + r], cell: [t, 0.042 * size, t] }, (x, y, z) => (y > l.j[2][0] ? body(x, y, z) : oneLeg(k, x, y, z)), (x, y, z) => weigh(x, y, z), 'body', (_x, y, z) => [0, 0, lineAt(y, z)])
  }
  const hc = L * 0.062 * size, hw = Math.max(...s.head.s.map((q) => q[1])) * L + 0.02, vs = [...s.head.s.flatMap((q) => [q[3] - q[2], q[3] + q[2]]), ...(s.head.eggs ?? []).flatMap((q) => [q[1] - q[4], q[1] + q[4]])], v0 = Math.min(...vs) - 0.08, v1 = Math.max(...vs) + 0.08, corners = [[-0.3, v0], [-0.3, v1], [1.06, v0], [1.06, v1]].map(([u, v]) => inHead(s, u, v)); for (const q of s.hose?.slice(0, 3) ?? []) corners.push([q[0] - q[2] - 0.02, q[1] - q[2] - 0.03])
  const headF: Field = (x, y, z) => Math.max(melt(skull(x, y, z), tube(neckT, x, y, z, 2.1), 0.05), -uv(y, z)[0] * L - L * 0.16, skull(x, y, z) - 0.06)
  const headW = (x: number, y: number, z: number): [number, number][] => { const [u, v] = uv(y, z), n = 1 - headShare(x, y, z), jaw = soft(0.2, 0.42, u) * soft(-0.02, -0.12, v - (s.head.s.length ? headT[Math.min(Math.floor(clamp(u) * (headT.length - 1)), headT.length - 1)][3] : 0)); return [[B.neck2, n], [B.jaw, jaw * (1 - n)], [B.head, (1 - n) * (1 - jaw)]] }
  twin(headF, { from: [-hw, Math.min(...corners.map((q) => q[0])), Math.min(...corners.map((q) => q[1]))], to: [hw, Math.max(...corners.map((q) => q[0])), Math.max(...corners.map((q) => q[1]))], cell: [hc, hc, hc] }, (x, y, z) => melt(skull(x, y, z), tube(neckT, x, y, z, 2.1), 0.05), headW, 'head', (_x, y, z) => { const [u, v] = uv(y, z); return [u, v, s.front.j[0][1] - neckLine(hd[0], hd[1]) * 0.95 - u * L] }, true)
  { const [eu, ev, ex, er] = s.head.eye, [y, z] = inHead(s, eu, ev), r = er * L; twin((px, py, pz) => Math.hypot(px - ex * L, py - y, pz - z) - r, { from: [ex * L - r * 1.4, y - r * 1.4, z - r * 1.4], to: [ex * L + r * 1.4, y + r * 1.4, z + r * 1.4], cell: [r * 0.62, r * 0.62, r * 0.62] }, null, () => [[B.head, 1]], 'eye', (_x, py, pz) => [0, (py - y) / r, (pz - z) / r]) }
  {
    // An ear is a leaf that is a little hollow: a front and a back that meet at the rim.
    const e = s.ears, [y0, z0] = inHead(s, e.at[0], e.at[1]), x0 = e.at[2] * L, len = Math.hypot(...e.dir), a = [e.dir[0] / len, e.dir[1] / len, -e.dir[2] / len], o = e.open ?? [0.5, 0, 1], on = [o[0], o[1], -o[2]], d = on[0] * a[0] + on[1] * a[1] + on[2] * a[2], n = on.map((v, i) => v - a[i] * d), nl = Math.hypot(...n), f = n.map((v) => v / nl), b = [a[1] * f[2] - a[2] * f[1], a[2] * f[0] - a[0] * f[2], a[0] * f[1] - a[1] * f[0]], th = e.thick ?? 0.012
    const U = size > 1.5 ? 5 : 9, V = size > 1.5 ? 4 : 8, at = (i: number, j: number, front: number): number[] => {
      const u = i / U, q = (j / V) * 2 - 1, w = e.wide * 0.5 * (i === U ? 0.05 : e.wedge ? (1 - u) ** 0.8 * (1 - 0.12 * (1 - u) ** 6) : Math.max(Math.sin(Math.PI * Math.min(0.14 + u * 0.86, 1)) ** (e.round ?? 0.8), 0.3 * (1 - u * 3))), k = q * w, h = (e.cup ?? 2.4) * k * k * (1 - 0.4 * u) / Math.max(e.wide, 0.05) * 0.12 * 8 + front * th * (1 - q * q) * (1 - 0.7 * u) + (e.fold ?? 0) * u * u * e.long, t = u * e.long
      return [0, 1, 2].map((c) => [x0, y0, z0][c] + a[c] * t + b[c] * k + f[c] * h)
    }
    for (const flip of [1, -1]) for (const front of [1, -1]) {
      const own: number[] = []
      for (let i = 0; i <= U; i++) for (let j = 0; j <= V; j++) {
        const p = at(i, j, front), q = at(Math.min(i + 1, U), j, front), q2 = at(Math.max(i - 1, 0), j, front), r = at(i, Math.min(j + 1, V), front), r2 = at(i, Math.max(j - 1, 0), front), g = [0, 1, 2].map((c) => q[c] - q2[c]), m = [0, 1, 2].map((c) => r[c] - r2[c]), c = [g[1] * m[2] - g[2] * m[1], g[2] * m[0] - g[0] * m[2], g[0] * m[1] - g[1] * m[0]], cl = Math.hypot(...c) || 1, sign = (c[0] * f[0] + c[1] * f[1] + c[2] * f[2] > 0 ? 1 : -1) * front / cl
        own.push(add('ear', p[0], p[1], p[2], c[0] * sign, c[1] * sign, c[2] * sign, [[B.earR, 1]], i / U, front > 0 ? 1 - Math.abs((j / V) * 2 - 1) * 0.55 : 0, 0, flip))
      }
      // b x f = a or -a decides which way round a face looks.
      const right = (b[1] * f[2] - b[2] * f[1]) * a[0] + (b[2] * f[0] - b[0] * f[2]) * a[1] + (b[0] * f[1] - b[1] * f[0]) * a[2] > 0 ? 1 : -1
      for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) { const k = i * (V + 1) + j, q = [own[k], own[k + V + 1], own[k + 1], own[k + 1], own[k + V + 1], own[k + V + 2]]; if (right * front * flip > 0) index.push(...q); else index.push(q[0], q[2], q[1], q[3], q[5], q[4]) }
    }
  }
  /** Rings along a line of points: horns, a tail, the trunk of an elephant. */
  const sweep = (list: [number, number, number, number][], around: number, part: Spot['part'], w: (t: number) => [number, number][], flips: number[]) => {
    const long = [0]; for (let i = 1; i < list.length; i++) long.push(long[i - 1] + Math.hypot(list[i][0] - list[i - 1][0], list[i][1] - list[i - 1][1], list[i][2] - list[i - 1][2])); const full = long[long.length - 1], n = list.length
    for (const flip of flips) {
      const own: number[] = []; let ax = [1, 0, 0]
      for (let i = 0; i < n; i++) {
        const p = list[i], q = list[Math.min(i + 1, n - 1)], o = list[Math.max(i - 1, 0)], d = [0, 1, 2].map((c) => q[c] - o[c]), dl = Math.hypot(...d) || 1, t = d.map((v) => v / dl), k = ax[0] * t[0] + ax[1] * t[1] + ax[2] * t[2], u = ax.map((v, c) => v - t[c] * k), ul = Math.hypot(...u) || 1; ax = u.map((v) => v / ul)
        const ay = [t[1] * ax[2] - t[2] * ax[1], t[2] * ax[0] - t[0] * ax[2], t[0] * ax[1] - t[1] * ax[0]], slope = (o[3] - q[3]) / dl, part_ = long[i] / full
        for (let j = 0; j < around; j++) { const g = (j / around) * 2 * Math.PI, c = Math.cos(g), e = Math.sin(g), nx = ax[0] * c + ay[0] * e, ny = ax[1] * c + ay[1] * e, nz = ax[2] * c + ay[2] * e, l = Math.hypot(1, slope); own.push(add(part, p[0] + nx * p[3], p[1] + ny * p[3], p[2] + nz * p[3], (nx + t[0] * slope) / l, (ny + t[1] * slope) / l, (nz + t[2] * slope) / l, w(part_), part_, 0, part_ * full, flip)) }
      }
      const e = list[n - 1], o = list[n - 2], d = [0, 1, 2].map((c) => e[c] - o[c]), dl = Math.hypot(...d) || 1, tip = add(part, e[0] + (d[0] / dl) * e[3] * 0.8, e[1] + (d[1] / dl) * e[3] * 0.8, e[2] + (d[2] / dl) * e[3] * 0.8, d[0] / dl, d[1] / dl, d[2] / dl, w(1), 1, 0, full, flip), face = (a: number, b: number, c: number) => { if (flip > 0) index.push(a, b, c); else index.push(a, c, b) }
      for (let i = 0; i < n - 1; i++) for (let j = 0; j < around; j++) { const k = (j + 1) % around, a = own[i * around + j], b = own[i * around + k], c = own[(i + 1) * around + j], q = own[(i + 1) * around + k]; face(a, b, c); face(b, q, c) }
      for (let j = 0; j < around; j++) face(own[(n - 1) * around + j], own[(n - 1) * around + ((j + 1) % around)], tip)
    }
  }
  const joints = (first: number, count: number, root?: number) => (t: number): [number, number][] => { const g = t * count, i = Math.min(Math.floor(g), count - 1), f = g - i, w = soft(0.65, 1, f) * 0.5, v = soft(0.35, 0, f) * 0.5, out: [number, number][] = [[first + i, 1 - (i < count - 1 ? w : 0) - (i ? v : 0)]]; if (i < count - 1) out.push([first + i + 1, w]); if (i) out.push([first + i - 1, v]); else if (root !== undefined) out.push([root, soft(0.3, 0, f)]); return out }
  const less = <T,>(l: T[], by: number) => (size > 1.5 ? l.filter((_, i) => i % by === 0 || i === l.length - 1) : l)
  for (const h of hornsT) sweep(less(h, 3).map(([x, y, z, r]) => [x, hd[0] + y, hd[1] + z, r]), size > 1.5 ? 5 : 8, 'horn', () => [[B.head, 1]], [1, -1])
  sweep(less(smooth(s.tail.map(([y, z, r]) => [0, y, z, r] as [number, number, number, number]), 3), 2), size > 1.5 ? 5 : 8, 'tail', joints(B.tail1, 3), [1])
  if (hoseT) sweep(less(hoseT, 2), size > 1.5 ? 8 : 14, 'hose', joints(B.hose1, 4, B.head), [1])
  let top = 0; for (let i = 1; i < pos.length; i += 3) top = Math.max(top, pos[i])
  return { position: new Float32Array(pos), normal: new Int8Array(nor), paint: new Uint8Array(paint), grain: new Int16Array(grain), bones: new Uint8Array(bones), weights: new Uint8Array(weights), index: new Uint16Array(index), high: top }
}
