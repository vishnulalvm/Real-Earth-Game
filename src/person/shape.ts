/**
 * The figure of the person, made in code: an adult of 1.74 m in plain clothes with a small backpack. Each piece of clothing is a soft body (a distance to its surface),
 * and a net is laid over it. So everything is round, folds are real, and the edges of clothes are edges. It looks to the north (-z), x is its right side.
 */

/** A colour in linear light, 0..1. As small as that, so that the worker needs no three.js. */
class Tone {
  constructor(public r = 0, public g = 0, public b = 0) {}
  set(hex: string) { const part = (i: number) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }; this.r = part(1); this.g = part(3); this.b = part(5); return this }
  copy(c: Tone) { this.r = c.r; this.g = c.g; this.b = c.b; return this }
  lerp(c: Tone, t: number) { this.r += (c.r - this.r) * t; this.g += (c.g - this.g) * t; this.b += (c.b - this.b) * t; return this }
  multiplyScalar(k: number) { this.r *= k; this.g *= k; this.b *= k; return this }
}
const tone = (hex: string) => new Tone().set(hex)

/** The joints: name, parent, place in metres. The legs hang straight down, the arms stand off a little (`ARM`). */
export const ARM = 0.24, UPPER_ARM = 0.285, FORE_ARM = 0.25, THIGH = 0.42, SHIN = 0.405, ANKLE = 0.09, HIP = ANKLE + SHIN + THIGH
const SH = { x: 0.178, y: 1.418, z: 0.012 }, el = { x: SH.x + Math.sin(ARM) * UPPER_ARM, y: SH.y - Math.cos(ARM) * UPPER_ARM }, wr = { x: el.x + Math.sin(ARM) * FORE_ARM, y: el.y - Math.cos(ARM) * FORE_ARM }
export const HIP_X = 0.09
export const JOINTS: [string, string | null, number, number, number][] = [
  ['hips', null, 0, 0.95, 0], ['spine', 'hips', 0, 1.06, 0.005], ['chest', 'spine', 0, 1.22, 0.01], ['neck', 'chest', 0, 1.475, 0.018], ['head', 'neck', 0, 1.555, 0.005],
  ...([-1, 1] as const).flatMap((s): [string, string, number, number, number][] => { const e = s < 0 ? 'L' : 'R'; return [
    [`arm${e}`, 'chest', s * SH.x, SH.y, SH.z], [`fore${e}`, `arm${e}`, s * el.x, el.y, SH.z], [`hand${e}`, `fore${e}`, s * wr.x, wr.y, SH.z],
    [`thigh${e}`, 'hips', s * HIP_X, HIP, 0], [`shin${e}`, `thigh${e}`, s * HIP_X, ANKLE + SHIN, 0], [`foot${e}`, `shin${e}`, s * HIP_X, ANKLE, 0], [`toes${e}`, `foot${e}`, s * HIP_X, 0.03, -0.125],
  ] }),
]
const bone = (name: string) => JOINTS.findIndex((j) => j[0] === name)

type Field = (x: number, y: number, z: number) => number
const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v), mix = (a: number, b: number, t: number) => a + (b - a) * t
const soft = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
/** Two bodies that melt into each other over `k` metres. */
const melt = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25 }
const cut = (a: number, b: number, k: number) => -melt(-a, -b, k)
/** A limb: from a to b, with a thickness at each end. */
function limb(x: number, y: number, z: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, ra: number, rb: number): number {
  const dx = bx - ax, dy = by - ay, dz = bz - az, t = clamp(((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / (dx * dx + dy * dy + dz * dz))
  return Math.hypot(x - ax - dx * t, y - ay - dy * t, z - az - dz * t) - mix(ra, rb, t)
}
function egg(x: number, y: number, z: number, rx: number, ry: number, rz: number): number {
  const a = Math.hypot(x / rx, y / ry, z / rz), b = Math.hypot(x / (rx * rx), y / (ry * ry), z / (rz * rz)); return b < 1e-9 ? -Math.min(rx, ry, rz) : (a * (a - 1)) / b
}
const box = (x: number, y: number, z: number, hx: number, hy: number, hz: number, r: number) => { const qx = Math.abs(x) - hx + r, qy = Math.abs(y) - hy + r, qz = Math.abs(z) - hz + r; return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r }
/** A body of cross-sections: height, half width, half depth, middle of the depth. Between them it runs smoothly. */
type Section = [y: number, w: number, d: number, z: number]
function loft(list: Section[], x: number, y: number, z: number, power = 2.35): number {
  let i = 0; while (i < list.length - 2 && y > list[i + 1][0]) i++
  const p0 = list[Math.max(i - 1, 0)], p1 = list[i], p2 = list[i + 1], p3 = list[Math.min(i + 2, list.length - 1)], t = clamp((y - p1[0]) / (p2[0] - p1[0]))
  const curve = (k: 1 | 2 | 3) => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t * t * t)
  const w = curve(1), d = curve(2), qx = Math.abs(x) / w, qz = Math.abs(z - curve(3)) / d, k = (qx ** power + qz ** power) ** (1 / power), side = (k - 1) * mix(w, d, clamp(qz / (qx + qz + 1e-6)))
  return Math.max(side, list[0][0] - y, y - list[list.length - 1][0])
}

// The naked measures of the trunk, and what is worn over them.
const TRUNK: Section[] = [[0.84, 0.15, 0.108, 0.012], [0.93, 0.166, 0.116, 0.014], [1.0, 0.158, 0.106, 0.006], [1.08, 0.146, 0.097, 0], [1.17, 0.152, 0.103, 0.002], [1.28, 0.168, 0.114, 0.008], [1.36, 0.17, 0.11, 0.014], [1.425, 0.14, 0.088, 0.018], [1.47, 0.082, 0.066, 0.02], [1.5, 0.06, 0.056, 0.018]]
const folds = (x: number, y: number, z: number, a: number) => a * (Math.sin(y * 62 + Math.sin(x * 21 + z * 9) * 2.1 + z * 24) * 0.55 + Math.sin(y * 33 - x * 38 + Math.sin(y * 17) * 1.7) * 0.45)
const trunk: Field = (x, y, z) => melt(loft(TRUNK, x, y, z), limb(Math.abs(x), y, z, 0.06, 1.436, 0.02, 0.165, 1.41, 0.013, 0.05, 0.062), 0.06)
/** The hips in their trousers. The shirt hangs over them. */
const seat = (a: number, y: number, z: number) => { let d = loft(TRUNK, a, y, z) - 0.003; if (y < 1.05) d = melt(d, egg(a - 0.07, y - 0.905, z - 0.043, 0.084, 0.09, 0.074), 0.05); if (y < 1) d = melt(d, limb(a, y, z, HIP_X, 0.92, 0.006, HIP_X, 0.73, 0.001, 0.09, 0.05), 0.04); return d }
const shirt: Field = (x, y, z) => {
  const a = Math.abs(x), cx = SH.x + Math.sin(ARM) * 0.185, cy = SH.y - Math.cos(ARM) * 0.185
  const wide = 0.013 + 0.012 * soft(1.12, 0.9, y) + folds(x, y, z, 0.0032 * soft(1.36, 1.1, y) + 0.0008)
  const body = cut(Math.min(trunk(x, y, z) - wide, y < 1.06 ? seat(a, y, z) - 0.011 - wide * 0.35 : 1), 0.862 + 0.01 * Math.cos(x * 14) - y, 0.014)
  const sleeve = cut(limb(a, y, z, SH.x - 0.02, SH.y - 0.002, SH.z, cx, cy, SH.z, 0.064, 0.06) + folds(y, a, z, 0.0018), (a - cx) * Math.sin(ARM) - (y - cy) * Math.cos(ARM), 0.014)
  // The neck comes out of a round hole.
  return Math.max(melt(body, sleeve, 0.045), 0.074 - Math.hypot(x, (y - 1.505) * 0.95, z + 0.012))
}
const leg = (x: number, y: number, z: number): number => {
  const d = melt(limb(x, y, z, HIP_X, 0.9, 0.006, HIP_X, 0.5, -0.004, 0.09, 0.066), limb(x, y, z, HIP_X, 0.5, 0.0, HIP_X, 0.33, 0.012, 0.065, 0.0625), 0.05)
  return melt(d, limb(x, y, z, HIP_X, 0.33, 0.012, HIP_X, 0.05, 0.006, 0.0625, 0.0585), 0.05)
}
const trousers: Field = (x, y, z) => {
  const a = Math.abs(x), wrinkle = folds(x, y, z, 0.0009 + 0.0034 * soft(0.2, 0.09, y) + 0.002 * soft(0.09, 0, Math.abs(y - 0.51)) * soft(-0.02, 0.05, z) + 0.0016 * soft(0.08, 0, Math.abs(y - 0.83)))
  let d = y > 0.72 ? melt(seat(a, y, z), leg(a, y, z) - 0.003, 0.028) : leg(a, y, z) - 0.003; d += wrinkle
  // Below the seat there are two legs, not one.
  if (y < 0.8) d = Math.max(d, 0.0035 - a)
  return cut(Math.max(d, y - 0.96), 0.064 - 0.15 * Math.max(z, 0) - y, 0.012)
}
const skull: Field = (x, y, z) => {
  let d = melt(egg(x, y - 1.648, z - 0.012, 0.0765, 0.0935, 0.0965), egg(x, y - 1.588, z + 0.03, 0.054, 0.068, 0.06), 0.05)
  d = melt(d, limb(x, y, z, 0, 1.636, -0.086, 0, 1.604, -0.103, 0.0075, 0.0125), 0.02)
  d = melt(d, limb(Math.abs(x), y, z, 0.012, 1.655, -0.083, 0.04, 1.654, -0.069, 0.0075, 0.008), 0.022)
  d = melt(d, limb(Math.abs(x), y, z, 0, 1.572, -0.087, 0.014, 1.572, -0.082, 0.007, 0.004), 0.012)
  return cut(d, -(Math.hypot(Math.abs(x) - 0.031, y - 1.638, z + 0.092) - 0.0145), 0.016)
}
const head: Field = (x, y, z) => {
  const a = Math.abs(x), ear = Math.max(egg(a - 0.079, y - 1.622, z - 0.016, 0.0095, 0.031, 0.019), -(Math.hypot(a - 0.092, y - 1.626, z - 0.01) - 0.011))
  return melt(melt(skull(x, y, z), ear, 0.008), limb(x, y, z, 0, 1.42, 0.026, 0, 1.57, 0.012, 0.06, 0.054), 0.035)
}
const eyes: Field = (x, y, z) => Math.max(Math.hypot(Math.abs(x) - 0.031, y - 1.638, z + 0.0735) - 0.0115, Math.abs(y - 1.6375) - 0.0052)
const hair: Field = (x, y, z) => {
  const low = 1.708 - soft(-0.1, 0.0, z) * 0.062 - soft(0.0, 0.09, z) * 0.085, strands = Math.sin(x * 210 + Math.sin(y * 60 + z * 40) * 2.2) * 0.0007 + Math.sin(z * 90 + x * 70 + y * 30) * 0.0016
  return cut(skull(x, y, z) - 0.0125 - 0.009 * soft(1.66, 1.74, y) + strands, low + Math.sin(x * 130) * 0.002 - y, 0.012)
}
/** Along the arm: how far down from the shoulder, how far to the outside. */
const along = (x: number, y: number): [number, number] => { const dx = x - SH.x, dy = y - SH.y; return [dx * Math.sin(ARM) - dy * Math.cos(ARM), dx * Math.cos(ARM) + dy * Math.sin(ARM)] }
const arm: Field = (px, y, pz) => {
  const [t, o] = along(Math.abs(px), y), z = pz - SH.z, e = UPPER_ARM, w = UPPER_ARM + FORE_ARM
  let d = melt(limb(o, t, z, 0, 0.09, 0, 0, e, 0.002, 0.047, 0.038), melt(limb(o, t, z, 0.001, e, 0.002, 0.003, e + 0.08, -0.001, 0.038, 0.0385), limb(o, t, z, 0.003, e + 0.08, -0.001, 0, w, 0, 0.0385, 0.0265), 0.05), 0.05)
  // The palm looks to the leg, the fingers are a little bent.
  d = melt(d, box(o + 0.001, t - w - 0.048, z + 0.002, 0.0145, 0.05, 0.04, 0.0135), 0.024)
  for (let f = 0; f < 4; f++) { const fz = -0.031 + f * 0.0205, long = [0.066, 0.076, 0.071, 0.056][f]; d = melt(d, melt(limb(o, t, z, 0, w + 0.088, fz, -0.005, w + 0.088 + long * 0.55, fz * 0.97, 0.0098, 0.009), limb(o, t, z, -0.005, w + 0.088 + long * 0.55, fz * 0.97, -0.022, w + 0.088 + long, fz * 0.94, 0.009, 0.0078), 0.006), 0.0065) }
  return Math.max(melt(d, melt(limb(o, t, z, -0.002, w + 0.02, -0.03, -0.012, w + 0.06, -0.056, 0.0135, 0.0115), limb(o, t, z, -0.012, w + 0.06, -0.056, -0.018, w + 0.092, -0.06, 0.0112, 0.0085), 0.008), 0.014), 0.1 - t)
}
const SHOE: [number, number, number][] = [[0.062, 0.031, 0.033], [0.0, 0.034, 0.043], [-0.07, 0.04, 0.034], [-0.125, 0.0445, 0.027], [-0.168, 0.037, 0.022]]
const shoe: Field = (px, y, z) => {
  const x = Math.abs(px) - HIP_X - 0.004 * soft(0, -0.15, z); let d = 1
  for (let i = 0; i < SHOE.length - 1; i++) { const [za, wa, ha] = SHOE[i], [zb, wb, hb] = SHOE[i + 1], t = clamp((z - za) / (zb - za)), w = mix(wa, wb, t), h = mix(ha, hb, t), dz = z - mix(za, zb, t); d = melt(d, (Math.hypot(x / w, (y - 0.018 - h * 0.3) / (h * 1.12), dz / w) - 1) * Math.min(w, h), 0.012) }
  d = melt(d, limb(x, y, z, 0, 0.05, 0.022, 0, 0.098, 0.022, 0.038, 0.037), 0.03)
  return Math.max(d, 0.016 - y, y - 0.104)
}
const sole: Field = (px, y, z) => {
  const x = Math.abs(px) - HIP_X - 0.004 * soft(0, -0.15, z), t = clamp((0.068 - z) / 0.236), w = 0.036 + 0.0125 * soft(0.3, 0.75, t) - 0.003 * soft(0.75, 1, t), dz = z - clamp(z, -0.17, 0.062)
  return cut(Math.hypot(x, dz) - w, Math.abs(y - 0.0135) - 0.0135, 0.008)
}
const pack: Field = (x, y, z) => {
  const bulge = 0.012 * Math.cos(x * 9) * Math.cos((y - 1.24) * 5), d = melt(box(x, y - 1.235, z - 0.196 - bulge, 0.138, 0.205, 0.066, 0.052), box(x, y - 1.16, z - 0.268 - bulge, 0.112, 0.098, 0.028, 0.026), 0.012)
  // A seam of the lid, and a small loop on top.
  const seam = 0.0045 * Math.exp(-(((y - 1.355 - 0.04 * x * x * 20) / 0.006) ** 2)) + 0.003 * Math.exp(-(((y - 1.232) / 0.004) ** 2)) * soft(0.25, 0.27, z)
  return Math.min(d + seam + folds(x, y, z, 0.0012), Math.max(Math.hypot(Math.hypot(x, y - 1.44) - 0.026, z - 0.15) - 0.0065, 1.43 - y))
}
const straps: Field = (x, y, z) => {
  const a = Math.abs(x), mid = 0.088 + 0.05 * soft(1.3, 1.08, y) - 0.008 * soft(1.36, 1.46, y)
  return cut(Math.max(Math.abs(shirt(x, y, z) + 0.008) - 0.017, 1.1 - y, z - 0.13), Math.abs(a - mid) - 0.0235, 0.008)
}

type Weigh = (x: number, y: number, z: number, put: (bone: number, weight: number) => void) => void
const B = { hips: bone('hips'), spine: bone('spine'), chest: bone('chest'), neck: bone('neck'), head: bone('head') }
const side = (x: number) => (x < 0 ? 'L' : 'R')
/** The trunk bends smoothly from the hips to the chest. What hangs over the thighs goes with them. */
const trunkWeigh = (x: number, y: number, put: (b: number, w: number) => void, share = 1) => {
  const thigh = soft(0.985, 0.82, y) * share, chest = soft(1.1, 1.3, y) * share, spine = soft(0.97, 1.12, y) * share - chest
  const right = soft(-0.035, 0.035, x); put(bone('thighL'), thigh * (1 - right)); put(bone('thighR'), thigh * right); put(B.chest, chest); put(B.spine, spine); put(B.hips, share - thigh - chest - spine)
}
const shirtWeigh: Weigh = (x, y, _z, put) => { const [t, o] = along(Math.abs(x), y), a = y > 1.2 ? soft(-0.045, 0.06, t * 0.75 + (Math.abs(x) - SH.x) * 0.9) * soft(-0.085, -0.03, o) : 0; put(bone(`arm${side(x)}`), a); trunkWeigh(x, y, put, 1 - a) }
const legWeigh: Weigh = (x, y, _z, put) => { const s = soft(0.56, 0.43, y); if (y > 0.7) return trunkWeigh(x, y, put); put(bone(`shin${side(x)}`), s); put(bone(`thigh${side(x)}`), 1 - s) }
const armWeigh: Weigh = (x, y, _z, put) => { const [t] = along(Math.abs(x), y), f = soft(UPPER_ARM - 0.035, UPPER_ARM + 0.035, t), h = soft(UPPER_ARM + FORE_ARM - 0.02, UPPER_ARM + FORE_ARM + 0.025, t); put(bone(`arm${side(x)}`), 1 - f); put(bone(`fore${side(x)}`), f - h); put(bone(`hand${side(x)}`), h) }
const headWeigh: Weigh = (_x, y, _z, put) => { const h = soft(1.51, 1.575, y), c = soft(1.5, 1.44, y); put(B.head, h); put(B.chest, c); put(B.neck, 1 - h - c) }
const footWeigh: Weigh = (x, _y, z, put) => { const t = soft(-0.1, -0.15, z); put(bone(`toes${side(x)}`), t); put(bone(`foot${side(x)}`), 1 - t) }

interface Part { field: Field; from: [number, number, number]; to: [number, number, number]; cell: number; /** A thin part breaks in a wide net: it never gets wider than this. */ most?: number; colour: (x: number, y: number, z: number, c: Tone) => void; weigh: Weigh; /** Only the right side is made, the left one is its mirror. */ twin?: boolean }
const plain = (hex: string, uneven = 0.05) => { const base = tone(hex); return (x: number, y: number, z: number, c: Tone) => { c.copy(base).multiplyScalar(1 + uneven * Math.sin(x * 47 + y * 31) * Math.sin(z * 41 - y * 23)) } }
const skin = tone('#9a6a4b'), rosy = tone('#8d4f3e'), packColour = plain('#80462a'), dark = tone('#3b2a20')
const PARTS: Part[] = [
  { field: shirt, from: [-0.33, 0.84, -0.17], to: [0.33, 1.5, 0.18], cell: 0.0145, colour: plain('#6b7043'), weigh: shirtWeigh },
  { field: trousers, from: [-0.21, 0.05, -0.16], to: [0.21, 1.04, 0.18], cell: 0.0145, colour: plain('#2d323b', 0.08), weigh: legWeigh },
  { field: head, from: [-0.1, 1.4, -0.125], to: [0.1, 1.76, 0.12], cell: 0.0085, most: 2, colour: (x, y, z, c) => { c.copy(skin).lerp(rosy, 0.75 * soft(0.011, 0.004, Math.abs(y - 1.573)) * soft(0.026, 0.016, Math.abs(x)) * soft(-0.07, -0.08, z)); c.lerp(dark, 0.85 * soft(0.0065, 0.002, Math.abs(y - 1.6625 + (Math.abs(x) - 0.03) ** 2 * 6)) * soft(0.0, 0.006, 0.022 - Math.abs(Math.abs(x) - 0.033)) * soft(-0.055, -0.065, z)) }, weigh: headWeigh },
  { field: eyes, from: [-0.05, 1.62, -0.09], to: [0.05, 1.655, -0.055], cell: 0.0045, most: 1.4, colour: (x, y, z, c) => { c.set(Math.hypot(Math.abs(x) - 0.031, y - 1.638) < 0.0068 ? '#17100c' : '#a99c8f'); if (z > -0.075) c.multiplyScalar(0.7) }, weigh: (_x, _y, _z, put) => put(B.head, 1) },
  { field: hair, from: [-0.12, 1.53, -0.13], to: [0.12, 1.785, 0.15], cell: 0.0085, colour: (x, y, z, c) => { c.set('#1d1613').multiplyScalar(1 + 0.16 * Math.sin(x * 210 + Math.sin(y * 60 + z * 40) * 2.2)) }, weigh: (_x, _y, _z, put) => put(B.head, 1) },
  { field: arm, from: [0.17, 0.69, -0.07], to: [0.38, 1.34, 0.08], cell: 0.008, colour: (_x, _y, _z, c) => { c.copy(skin) }, weigh: armWeigh, twin: true },
  { field: shoe, twin: true, from: [0.02, 0.0, -0.23], to: [0.16, 0.115, 0.12], cell: 0.0095, colour: (x, y, z, c) => { c.set('#b9b2a4'); const lace = soft(0.015, 0.012, Math.abs(Math.abs(x) - HIP_X)) * soft(0.045, 0.06, y) * soft(-0.02, -0.03, z); c.multiplyScalar(1 + 0.25 * lace * Math.sign(Math.sin(z * 330))) }, weigh: footWeigh },
  { field: sole, twin: true, from: [0.02, -0.01, -0.24], to: [0.16, 0.035, 0.12], cell: 0.0095, colour: plain('#d9d5cb', 0.02), weigh: footWeigh },
  { field: pack, from: [-0.16, 1.0, 0.09], to: [0.16, 1.49, 0.33], cell: 0.0125, colour: (x, y, z, c) => { packColour(x, y, z, c); if (y > 1.36) c.multiplyScalar(0.86); if (Math.hypot(x, y - 1.44) < 0.04 && z < 0.17 && y > 1.445) c.set('#33291f') }, weigh: (_x, _y, _z, put) => put(B.chest, 1) },
  { field: straps, from: [-0.18, 1.08, -0.18], to: [0.18, 1.52, 0.15], cell: 0.0115, most: 1.7, colour: plain('#4a3524'), weigh: shirtWeigh },
]
/** Everything together, only roughly: for the shade in corners. */
const whole: Field = (x, y, z) => { let d = y > 0.78 ? Math.min(trunk(x, y, z) - 0.02, pack(x, y, z)) : 1; if (y < 1.1) d = Math.min(d, leg(Math.abs(x), y, z)); if (y < 0.2) d = Math.min(d, shoe(x, y, z)); if (y > 1.4) d = Math.min(d, head(x, y, z)); if (y > 0.66 && y < 1.45) { const [t, o] = along(Math.abs(x), y); d = Math.min(d, limb(o, t, z - SH.z, 0, 0, 0, 0, 0.62, 0, 0.058, 0.026)) } return d }

/** Lays a net over a body: one point in each cell that the surface goes through, moved onto the surface. Cells far from it are skipped, eight by eight. */
function net(part: Part, rough: number, out: { pos: number[]; nor: number[]; col: number[]; bones: number[]; weights: number[]; index: number[] }): void {
  const { field, from } = part, cell = part.cell * Math.min(rough, part.most ?? rough), n = from.map((f, i) => Math.ceil((part.to[i] - f) / cell) + 1), [nx, ny, nz] = n, at = (i: number, j: number, k: number) => (k * ny + j) * nx + i
  const values = new Float32Array(nx * ny * nz).fill(NaN), points = new Int32Array(nx * ny * nz).fill(-1), S = 6, cells: number[] = []
  const value = (i: number, j: number, k: number) => { const q = at(i, j, k); let v = values[q]; if (v !== v) values[q] = v = field(from[0] + i * cell, from[1] + j * cell, from[2] + k * cell); return v }
  const c = new Tone(), e = cell * 0.3
  for (let k0 = 0; k0 < nz - 1; k0 += S) for (let j0 = 0; j0 < ny - 1; j0 += S) for (let i0 = 0; i0 < nx - 1; i0 += S) {
    if (Math.abs(field(from[0] + (i0 + S / 2) * cell, from[1] + (j0 + S / 2) * cell, from[2] + (k0 + S / 2) * cell)) > S * cell * 1.35) continue
    for (let k = k0; k < Math.min(k0 + S, nz - 1); k++) for (let j = j0; j < Math.min(j0 + S, ny - 1); j++) for (let i = i0; i < Math.min(i0 + S, nx - 1); i++) {
      let sx = 0, sy = 0, sz = 0, count = 0
      const edge = (a: number, b: number, x: number, y: number, z: number, d: 0 | 1 | 2) => { if (a < 0 === b < 0) return; const t = a / (a - b); sx += x + (d === 0 ? t : 0); sy += y + (d === 1 ? t : 0); sz += z + (d === 2 ? t : 0); count++ }
      const v0 = value(i, j, k), v1 = value(i + 1, j, k), v2 = value(i, j + 1, k), v3 = value(i + 1, j + 1, k), v4 = value(i, j, k + 1), v5 = value(i + 1, j, k + 1), v6 = value(i, j + 1, k + 1), v7 = value(i + 1, j + 1, k + 1)
      edge(v0, v1, 0, 0, 0, 0); edge(v2, v3, 0, 1, 0, 0); edge(v4, v5, 0, 0, 1, 0); edge(v6, v7, 0, 1, 1, 0); edge(v0, v2, 0, 0, 0, 1); edge(v1, v3, 1, 0, 0, 1); edge(v4, v6, 0, 0, 1, 1); edge(v5, v7, 1, 0, 1, 1); edge(v0, v4, 0, 0, 0, 2); edge(v1, v5, 1, 0, 0, 2); edge(v2, v6, 0, 1, 0, 2); edge(v3, v7, 1, 1, 0, 2)
      if (!count) continue
      let x = from[0] + (i + sx / count) * cell, y = from[1] + (j + sy / count) * cell, z = from[2] + (k + sz / count) * cell, gx = 0, gy = 0, gz = 0
      for (let r = 0; r < 2; r++) {
        gx = (field(x + e, y, z) - field(x - e, y, z)) / (2 * e); gy = (field(x, y + e, z) - field(x, y - e, z)) / (2 * e); gz = (field(x, y, z + e) - field(x, y, z - e)) / (2 * e)
        if (r === 0) { const g = gx * gx + gy * gy + gz * gz || 1, d = clamp(field(x, y, z) / g, -cell * 0.5, cell * 0.5); x -= gx * d; y -= gy * d; z -= gz * d }
      }
      const l = Math.hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l
      points[at(i, j, k)] = out.pos.length / 3; cells.push(i, j, k); out.pos.push(x, y, z); out.nor.push(gx, gy, gz)
      const near = clamp(whole(x + gx * 0.035, y + gy * 0.035, z + gz * 0.035) / 0.035), wide = clamp(whole(x + gx * 0.11, y + gy * 0.11, z + gz * 0.11) / 0.11), shade = (0.62 + 0.38 * near) * (0.6 + 0.4 * wide)
      part.colour(x, y, z, c); out.col.push(c.r * shade, c.g * shade, c.b * shade)
      const w: [number, number][] = []; part.weigh(x, y, z, (b, v) => { if (v > 0.002) w.push([b, v]) }); w.sort((a, b) => b[1] - a[1]); w.length = Math.min(w.length, 4); const sum = w.reduce((s, q) => s + q[1], 0) || 1
      for (let q = 0; q < 4; q++) { out.bones.push(w[q]?.[0] ?? 0); out.weights.push((w[q]?.[1] ?? 0) / sum) }
    }
  }
  const quad = (a: number, b: number, c2: number, d: number, flip: boolean) => { if (a < 0 || b < 0 || c2 < 0 || d < 0) return; if (flip) out.index.push(a, c2, b, a, d, c2); else out.index.push(a, b, c2, a, c2, d) }
  for (let q = 0; q < cells.length; q += 3) {
    const i = cells[q], j = cells[q + 1], k = cells[q + 2], v = value(i, j, k), p = (a: number, b: number, c2: number) => points[at(i - a, j - b, k - c2)]
    if (j && k && v < 0 !== value(i + 1, j, k) < 0) quad(p(0, 0, 0), p(0, 1, 0), p(0, 1, 1), p(0, 0, 1), v >= 0)
    if (i && k && v < 0 !== value(i, j + 1, k) < 0) quad(p(0, 0, 0), p(0, 0, 1), p(1, 0, 1), p(1, 0, 0), v >= 0)
    if (i && j && v < 0 !== value(i, j, k + 1) < 0) quad(p(0, 0, 0), p(1, 0, 0), p(1, 1, 0), p(0, 1, 0), v >= 0)
  }
}

export interface Shape { position: Float32Array; normal: Float32Array; color: Float32Array; skinIndex: Uint16Array; skinWeight: Float32Array; index: Uint32Array; /** So many of the first points belong to the shirt, which can get another colour. */ shirt: number }
/** The colour of the shirt, before the shade in its folds. */
export const SHIRT = '#6b7043'
/** The whole person as one body: place, normal, colour and the joints that move each point. It takes a third of a second: shape.worker.ts does it aside. `rough`: with 1.5 the net is so much wider, for people whom one seldom sees from near. */
export function personShape(rough = 1): Shape {
  const out = { pos: [], nor: [], col: [], bones: [], weights: [], index: [] } as Parameters<typeof net>[2]
  let shirt = 0
  for (const part of PARTS) {
    const p0 = out.pos.length / 3, i0 = out.index.length; net(part, rough, out); if (part === PARTS[0]) shirt = out.pos.length / 3; if (!part.twin) continue
    const p1 = out.pos.length / 3, i1 = out.index.length, w: number[] = JOINTS.map(([name]) => JOINTS.findIndex((j) => j[0] === name.replace(/R$/, 'L')))
    for (let p = p0; p < p1; p++) { const a = p * 3, b = p * 4; out.pos.push(-out.pos[a], out.pos[a + 1], out.pos[a + 2]); out.nor.push(-out.nor[a], out.nor[a + 1], out.nor[a + 2]); out.col.push(out.col[a], out.col[a + 1], out.col[a + 2]); for (let q = 0; q < 4; q++) { out.bones.push(w[out.bones[b + q]]); out.weights.push(out.weights[b + q]) } }
    for (let i = i0; i < i1; i += 3) out.index.push(out.index[i] - p0 + p1, out.index[i + 2] - p0 + p1, out.index[i + 1] - p0 + p1)
  }
  return { position: new Float32Array(out.pos), normal: new Float32Array(out.nor), color: new Float32Array(out.col), skinIndex: new Uint16Array(out.bones), skinWeight: new Float32Array(out.weights), index: new Uint32Array(out.index), shirt }
}
