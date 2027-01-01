/**
 * The figure of a person, made in code out of a look (avatar.ts): an adult of 1.74 m, whom the page then draws smaller or larger. Body, hair and each piece of clothing is a soft body (a distance to its surface),
 * and a net is laid over it. So everything is round, folds are real, and the edges of clothes are edges. It looks to the north (-z), x is its right side.
 * What is finer than the net (eyes, lips, seams, buttons, patterns, strands of hair) is painted by stuff.ts from the same numbers. Roughly it is in the colours of the points too: the server draws its pictures from them alone.
 * The server reads this file as well: so there is no browser and no three.js in it, and only types that Node can leave out.
 */
import { PLAIN, type Look } from './avatar.ts'

/** A colour in linear light, 0..1. */
export type Tone = [number, number, number]
export const tone = (hex: string): Tone => [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }) as Tone

/** The joints: name, parent, place in metres. The legs hang straight down, the arms stand off a little (`ARM`). `grip`: the four fingers. */
export const ARM = 0.24, UPPER_ARM = 0.285, FORE_ARM = 0.25, PALM = 0.084, THIGH = 0.42, SHIN = 0.405, ANKLE = 0.09, HIP = ANKLE + SHIN + THIGH, TOES = 0.125
const SIN = Math.sin(ARM), COS = Math.cos(ARM), SH = { x: 0.163, y: 1.388, z: 0.012 }, WRIST = UPPER_ARM + FORE_ARM
export const HIP_X = 0.09
export const JOINTS: [string, string | null, number, number, number][] = [
  ['hips', null, 0, 0.95, 0], ['spine', 'hips', 0, 1.06, 0.005], ['chest', 'spine', 0, 1.22, 0.01], ['neck', 'chest', 0, 1.47, 0.02], ['head', 'neck', 0, 1.55, 0.008],
  ...([-1, 1] as const).flatMap((s): [string, string, number, number, number][] => { const e = s < 0 ? 'L' : 'R', down = (t: number): [number, number, number] => [s * (SH.x + SIN * t), SH.y - COS * t, SH.z]; return [
    [`arm${e}`, 'chest', ...down(0)], [`fore${e}`, `arm${e}`, ...down(UPPER_ARM)], [`hand${e}`, `fore${e}`, ...down(WRIST)], [`grip${e}`, `hand${e}`, ...down(WRIST + PALM)],
    [`thigh${e}`, 'hips', s * HIP_X, HIP, 0], [`shin${e}`, `thigh${e}`, s * HIP_X, ANKLE + SHIN, 0], [`foot${e}`, `shin${e}`, s * HIP_X, ANKLE, 0], [`toes${e}`, `foot${e}`, s * HIP_X, 0.03, -TOES],
  ] }),
]
const bone = (name: string) => JOINTS.findIndex((j) => j[0] === name)

/** What something is made of. stuff.ts paints each in its own way, and gives the first ten their colour. */
export const KIND = { skin: 0, eye: 1, hair: 2, top: 3, bottom: 4, shoe: 5, sole: 6, bag: 7, strap: 8, hat: 9, frame: 10, lens: 11, matte: 12, satin: 13, shiny: 14, metal: 15 } as const
/** Half of an eye: how wide and how high it is open. */
export const EYE = { wide: 0.0155, high: 0.0061 }
/** Everything of the face is measured for a smaller head, and drawn so much larger around the chin. */
export const FACE = { k: 1.07, y: 1.53 }
/** Where the clothes end: how high over the ground, and how far down the arm. 0: there is none. */
export const HEMS = { top: { tshirt: 0.872, shirt: 0.855, kurta: 0.56, hoodie: 0.895, jacket: 0.89, vest: 0.88, none: 1.24, sari: 1.165 }, sleeve: { none: 0, short: 0.175, long: WRIST - 0.004 }, bottom: { trousers: 0.05, shorts: 0.535, skirt: 0.5, long_skirt: 0.1, mundu: 0.085 } } as const
/** Under the top one sees the one who chose none: a bare chest, and a woman wears a short top in the colour. */
export const bares = (l: Look) => l.top.kind === 'none' && l.body.shape !== 'woman'
/** Without sleeves: how large the hole for the arm is. */
export const ARMHOLE = 0.062
/** The hole for the neck: a tilted cut, low in front and high behind, as wide as a tube around the neck. `y` and `slope`: the cut. `z`, `r`, `k`: the middle of the tube, its radius, and how much it is pressed from front to back. `round`: how softly the two go over into each other. */
export const NECK = { crew: { y: 1.452, slope: 0.34, z: 0.014, r: 0.076, k: 1, round: 0.02 }, scoop: { y: 1.398, slope: 0.5, z: 0.012, r: 0.096, k: 0.62, round: 0.07 } }
/** The line between the trunk and the arm, where the sleeve is sewn on: how far from the middle at this height. */
export const SEAM = { x: 0.137, y: 1.265, over: 0.16, under: -0.25 }
export const SHOULDER = SH
const seamAt = (y: number) => SEAM.x + (y - SEAM.y) * (y > SEAM.y ? SEAM.over : SEAM.under)

type Field = (x: number, y: number, z: number) => number
const { abs, min, max, sin, cos, hypot, exp, sqrt } = Math
const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v), mix = (a: number, b: number, t: number) => a + (b - a) * t
const soft = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
/** Two bodies that melt into each other over `k` metres. */
const melt = (a: number, b: number, k: number) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25 }
const cut = (a: number, b: number, k: number) => -melt(-a, -b, k)
/** A limb: from a to b, with a thickness at each end. */
function limb(x: number, y: number, z: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, ra: number, rb: number): number {
  const dx = bx - ax, dy = by - ay, dz = bz - az, t = clamp(((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / (dx * dx + dy * dy + dz * dz))
  return sqrt((x - ax - dx * t) ** 2 + (y - ay - dy * t) ** 2 + (z - az - dz * t) ** 2) - (ra + (rb - ra) * t)
}
function egg(x: number, y: number, z: number, rx: number, ry: number, rz: number): number {
  const a = sqrt((x / rx) ** 2 + (y / ry) ** 2 + (z / rz) ** 2), b = sqrt((x / (rx * rx)) ** 2 + (y / (ry * ry)) ** 2 + (z / (rz * rz)) ** 2); return b < 1e-9 ? -min(rx, ry, rz) : (a * (a - 1)) / b
}
const ball = (x: number, y: number, z: number, r: number) => sqrt(x * x + y * y + z * z) - r
const box = (x: number, y: number, z: number, hx: number, hy: number, hz: number, r: number) => { const qx = abs(x) - hx + r, qy = abs(y) - hy + r, qz = abs(z) - hz + r; return hypot(max(qx, 0), max(qy, 0), max(qz, 0)) + min(max(qx, qy, qz), 0) - r }
/** A body of cross-sections: height, half width, half depth, middle of the depth. Between them it runs smoothly. */
type Section = [y: number, w: number, d: number, z: number]
function loft(list: Section[], x: number, y: number, z: number, power = 2.35): number {
  let i = 0; while (i < list.length - 2 && y > list[i + 1][0]) i++
  const p0 = list[i ? i - 1 : 0], p1 = list[i], p2 = list[i + 1], p3 = list[i + 2 < list.length ? i + 2 : i + 1], t = clamp((y - p1[0]) / (p2[0] - p1[0])), tt = t * t, ttt = tt * t
  const curve = (k: 1 | 2 | 3) => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * tt + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * ttt)
  const w = curve(1), d = curve(2), qx = abs(x) / w, qz = abs(z - curve(3)) / d, k = power === 2 ? sqrt(qx * qx + qz * qz) : (qx ** power + qz ** power) ** (1 / power), side = (k - 1) * mix(w, d, clamp(qz / (qx + qz + 1e-6)))
  return max(side, list[0][0] - y, y - list[list.length - 1][0])
}
/** A smooth curve through points, without a stop at each of them. */
const through = (v: number, p: [number, number][]) => { let i = 0; while (i < p.length - 2 && v > p[i + 1][0]) i++; const a = p[i ? i - 1 : 0], b = p[i], c = p[i + 1], d = p[i + 2 < p.length ? i + 2 : i + 1], h = c[0] - b[0], t = clamp((v - b[0]) / h), m0 = ((c[1] - a[1]) / (c[0] - a[0] || 1)) * h, m1 = ((d[1] - b[1]) / (d[0] - b[0] || 1)) * h, tt = t * t, ttt = tt * t; return (2 * ttt - 3 * tt + 1) * b[1] + (ttt - 2 * tt + t) * m0 + (3 * tt - 2 * ttt) * c[1] + (ttt - tt) * m1 }
/** A curve through points, soft at each of them. */
const along = (v: number, ...p: [number, number][]) => { let i = 0; while (i < p.length - 2 && v > p[i + 1][0]) i++; return mix(p[i][1], p[i + 1][1], soft(p[i][0], p[i + 1][0], v)) }
const folds = (x: number, y: number, z: number, a: number) => a * (sin(y * 62 + sin(x * 21 + z * 9) * 2.1 + z * 24) * 0.55 + sin(y * 33 - x * 38 + sin(y * 17) * 1.7) * 0.45)
/** Along the arm: how far down from the shoulder, how far to the outside. */
const armOf = (ax: number, y: number): [number, number] => { const dx = ax - SH.x, dy = y - SH.y; return [dx * SIN - dy * COS, dx * COS + dy * SIN] }

type Put = (bone: number, weight: number) => void
type Weigh = (x: number, y: number, z: number, put: Put) => void
const B = Object.fromEntries(JOINTS.map(([n], i) => [n, i])) as Record<string, number>, TWIN = JOINTS.map(([name]) => bone(name.replace(/R$/, 'L')))
const side = (x: number) => (x < 0 ? 'L' : 'R')
/** The trunk bends smoothly from the hips to the chest. What hangs over the thighs goes with them. */
const trunkWeigh = (x: number, y: number, put: Put, share = 1, blend = 0.035) => {
  const thigh = soft(0.985, 0.82, y) * share, chest = soft(1.1, 1.3, y) * share, spine = soft(0.97, 1.12, y) * share - chest
  const right = soft(-blend, blend, x); put(B.thighL, thigh * (1 - right)); put(B.thighR, thigh * right); put(B.chest, chest); put(B.spine, spine); put(B.hips, share - thigh - chest - spine)
}
const down = (x: number, t: number, a: number, put: Put) => { const s = side(x), f = soft(UPPER_ARM - 0.04, UPPER_ARM + 0.04, t), h = soft(WRIST - 0.02, WRIST + 0.025, t); put(B[`arm${s}`], a * (1 - f)); put(B[`fore${s}`], a * (f - h)); put(B[`hand${s}`], a * h) }
/** Over the shoulder the cloth and the skin go partly with the arm, below it there is a clear line. */
const topWeigh: Weigh = (x, y, _z, put) => { const ax = abs(x), wide = mix(0.004, 0.052, soft(1.2, 1.31, y)), a = soft(-wide, wide, ax - seamAt(y)); share(x, y, a, put) }
const share = (x: number, y: number, a: number, put: Put) => { if (a) down(x, armOf(abs(x), y)[0], a, put); if (a < 1) trunkWeigh(x, y, put, 1 - a, 0.05) }
/** Below the armpit the trunk is only trunk, and the arm is only arm, however near they are. */
const PIT = 1.25, apart = (y: number) => soft(1.19, 1.275, y), seamed = (x: number, y: number) => { const wide = mix(0.004, 0.052, soft(1.2, 1.31, y)); return soft(-wide, wide, abs(x) - seamAt(y)) }
const bodice: Weigh = (x, y, _z, put) => share(x, y, seamed(x, y) * apart(y), put), sleeved: Weigh = (x, y, _z, put) => share(x, y, 1 - (1 - seamed(x, y)) * apart(y), put)
const legWeigh: Weigh = (x, y, _z, put) => { if (y > 0.7) return trunkWeigh(x, y, put); const s = soft(0.56, 0.43, y); put(B[`shin${side(x)}`], s); put(B[`thigh${side(x)}`], 1 - s) }
/** What hangs around both legs: each half goes with its leg, and the middle is between them. */
const skirtWeigh: Weigh = (x, y, _z, put) => {
  const over = soft(1.0, 0.8, y) * 0.96, right = soft(-0.11, 0.11, x), s = soft(0.6, 0.3, y) * 0.62; put(B.thighR, over * right * (1 - s)); put(B.thighL, over * (1 - right) * (1 - s)); put(B.shinR, over * right * s); put(B.shinL, over * (1 - right) * s); put(B.hips, 1 - over)
}
const handWeigh: Weigh = (x, y, _z, put) => { const [t] = armOf(abs(x), y), g = soft(WRIST + PALM - 0.008, WRIST + PALM + 0.012, t); if (g > 0 && _z > -0.034) { put(B[`grip${side(x)}`], g); down(x, t, 1 - g, put) } else down(x, t, 1, put) }
const headWeigh: Weigh = (_x, y, _z, put) => { const h = soft(1.505, 1.57, y), c = soft(1.5, 1.43, y); put(B.head, h); put(B.chest, c); put(B.neck, 1 - h - c) }
const footWeigh: Weigh = (x, y, z, put) => { const t = soft(-0.1, -0.15, z), s = soft(0.1, 0.15, y); put(B[`toes${side(x)}`], t * (1 - s)); put(B[`foot${side(x)}`], (1 - t) * (1 - s)); put(B[`shin${side(x)}`], s) }
const on = (name: string): Weigh => (_x, _y, _z, put) => put(B[name], 1)

interface Part {
  field: Field; from: [number, number, number]; to: [number, number, number]; cell: number; /** A thin part breaks in a wide net: it never gets wider than this. */ most?: number
  kind: number; /** How much it has of the second colour. */ second?: number; /** Its own colour, for what has none in the look. */ colour?: Tone; weigh: Weigh; /** Only the right side is made, the left one is its mirror. */ twin?: boolean; /** What lies under something else is left out. */ keep?: (x: number, y: number, z: number) => boolean
  /** The cloth ends here, in the height of the net: an open edge, quite straight. */ hem?: number
  /** The net lies along the arm: `from` and `to` are then counted from the shoulder, to the outside and up the arm. So cuffs and fingers are straight. */ arm?: boolean
}
interface Out { pos: number[]; nor: number[]; col: number[]; stuff: number[]; bones: number[]; weights: number[]; index: number[] }
type Paint = (kind: number, x: number, y: number, z: number, second: number, own: Tone | undefined, out: Tone, arm?: boolean) => void

/** All the soft bodies of one look. */
function bodyOf(look: Look) {
  const { shape, build: f } = look.body, w = shape === 'woman' ? 1 : shape === 'neutral' ? 0.5 : 0, more = max(f, 0), less = min(f, 0)
  const top = look.top.kind, bottom = look.bottom.kind, sleeves = look.top.sleeves, hem = HEMS.top[top], sleeveEnd = top === 'none' ? 0 : HEMS.sleeve[sleeves], thick = top === 'hoodie' ? 0.007 : top === 'jacket' ? 0.01 : 0, bag = look.bag.kind === 'backpack'
  const girth = (y: number) => 1 + more * (0.17 + 0.24 * exp(-(((y - 1.07) / 0.14) ** 2))) + less * (0.07 + 0.05 * exp(-(((y - 1.1) / 0.14) ** 2)))
  const women = (y: number) => 1 + w * (0.05 * exp(-(((y - 0.91) / 0.085) ** 2)) - 0.1 * exp(-(((y - 1.11) / 0.085) ** 2)) - 0.075 * soft(1.2, 1.32, y))
  // The naked measures of the trunk.
  const TRUNK: Section[] = ([[0.84, 0.15, 0.1, 0.01], [0.9, 0.163, 0.112, 0.014], [0.97, 0.157, 0.106, 0.01], [1.04, 0.144, 0.097, 0.003], [1.1, 0.138, 0.094, 0], [1.18, 0.147, 0.102, 0.001], [1.27, 0.16, 0.113, 0.005], [1.34, 0.158, 0.107, 0.01], [1.4, 0.132, 0.086, 0.017], [1.447, 0.082, 0.064, 0.02], [1.49, 0.058, 0.054, 0.02]] as Section[])
    .map(([y, a, b, z]) => { const g = girth(y), m = women(y), belly = more * 0.36 * exp(-(((y - 1.06) / 0.1) ** 2)); return [y, a * g * m, b * (1 + (g - 1) * 1.15 + belly) * (1 + (m - 1) * 0.6), z - b * belly * 0.75] })
  const at = (y: number): Section => { let i = 0; while (i < TRUNK.length - 2 && y > TRUNK[i + 1][0]) i++; const a = TRUNK[i], b = TRUNK[i + 1], t = clamp((y - a[0]) / (b[0] - a[0])); return [y, mix(a[1], b[1], t), mix(a[2], b[2], t), mix(a[3], b[3], t)] }
  const limbs = (1 + 0.17 * more + 0.1 * less) * (1 - 0.12 * w), legs = (1 + 0.15 * more + 0.1 * less) * (1 - 0.02 * w), shoulders = 0.0485 * (1 - 0.1 * w) * (1 + 0.1 * more + 0.06 * less)
  const bust = (ax: number, y: number, z: number, d: number, loose: number) => (w ? melt(d, egg(ax - 0.062, y - 1.287, z + 0.07 * girth(1.28), 0.058, 0.056, 0.03 + 0.021 * w + loose), 0.06) : melt(d, egg(ax - 0.065, y - 1.318, z + 0.078 * girth(1.3), 0.066, 0.05, 0.024 + loose), 0.05))
  const over = (ax: number, y: number, z: number, d: number, loose: number) => melt(d, limb(ax, y, z, 0.035, 1.444, 0.024, SH.x - 0.006, SH.y + 0.001, SH.z, 0.038 + loose * 0.7, shoulders + loose), 0.03)
  const trunk: Field = (x, y, z) => { const a = abs(x); return over(a, y, z, bust(a, y, z, loft(TRUNK, x, y, z), 0), 0) }
  // The leg, naked and in cloth.
  const THIGHS: [number, number][] = [[0.085, 0.034], [0.15, 0.0385], [0.25, 0.049], [0.345, 0.0545], [0.43, 0.05], [0.5, 0.0515], [0.6, 0.0605], [0.75, 0.0765], [0.9, 0.086]], lean = (y: number) => 0.005 + 0.009 * exp(-(((y - 0.33) / 0.11) ** 2)) - 0.009 * exp(-(((y - 0.53) / 0.09) ** 2))
  const leg = (a: number, y: number, z: number) => hypot(a - HIP_X, (z - lean(y)) * (1 - 0.06 * soft(0.2, 0.1, y))) - through(y, THIGHS) * legs
  const seat = (a: number, y: number, z: number) => { let d = loft(TRUNK, a, y, z); if (y < 1.05) d = melt(d, egg(a - 0.072, y - 0.9, z - 0.046 * (1 + 0.3 * more), 0.082 * legs, 0.088, 0.072 * legs), 0.05); return y < 1 ? melt(d, limb(a, y, z, HIP_X, 0.92, 0.006, HIP_X, 0.73, 0.001, 0.087 * legs, 0.05), 0.04) : d }

  // ---- what is worn above: it hangs from the chest and the shoulders, and does not follow the waist.
  const ease = { tshirt: 0.012, shirt: 0.014, kurta: 0.013, hoodie: 0.022, jacket: 0.021, vest: 0.01, none: 0.0055, sari: 0.006 }[top], hang = { tshirt: 0.8, shirt: 0.8, kurta: 0.6, hoodie: 0.9, jacket: 0.75, vest: 0.6, none: 0, sari: 0 }[top] * (1 - 0.45 * w), rib = top === 'hoodie' || (top === 'jacket'), long = top === 'kurta'
  const CLOTH: Section[] = []; for (const y of [...(long ? [0.5, 0.56, 0.64, 0.72] : []), 0.8, 0.86, 0.91, 0.97, 1.04, 1.1, 1.18, 1.27, 1.34, 1.4, 1.447, 1.49, 1.54]) {
    const s = at(max(y, 0.86)), c = at(1.25), h = at(0.91), t = clamp((y - 0.91) / (1.25 - 0.91)), hw = mix(h[1], c[1], t), hd = mix(h[2], c[2], t), k = y > 1.25 ? 0 : hang, out = ease * soft(1.47, 1.36, y) + 0.004 + (y < 1.0 ? (rib ? -0.006 * soft(0.95, 0.9, y) : 0.006 * soft(1, 0.86, y)) : 0), flare = long ? soft(0.86, 0.54, y) : 0
    CLOTH.push([y, mix(s[1], max(s[1], hw), k) + out + flare * 0.022, mix(s[2], max(s[2], hd), k) + out + 0.006 * (y < 1 ? 1 : 0) + flare * 0.02, s[3]])
  }
  const r0 = shoulders + 0.004 + thick * 0.6, cuff = (rib || top === 'shirt' ? 0.0305 : 0.0365) * (0.5 + 0.5 * limbs) + thick * 0.35
  const SLEEVE: [number, number][] = sleeves === 'short' ? [[0, r0], [0.08, r0 * 1.03], [0.185, r0 * 1.06 + 0.001]] : [[0, r0], [0.1, r0 * 0.985], [0.285, 0.0455 * limbs + thick * 0.7], [0.4, 0.0435 * limbs + thick * 0.75], [WRIST - 0.05, mix(0.041 * limbs, cuff, 0.5) + thick * 0.6 + (rib ? 0.003 : 0)], [WRIST, cuff]]
  const sleeve = (a: number, y: number, z: number) => {
    const [t, o] = armOf(a, y), zz = z - SH.z; if (!sleeveEnd) return 1; const r = t < 0 ? 0 : through(t, SLEEVE), bunch = sleeves === 'short' ? 0.0011 : (0.0012 + 0.0026 * exp(-(((t - 0.29) / 0.06) ** 2)) + 0.002 * soft(0.43, 0.5, t)) * (thick ? 1.3 : 1)
    return (t < 0 ? hypot(o + 0.004, t, zz) - SLEEVE[0][1] : hypot(o + 0.004 * soft(0.2, 0, t) - 0.003 * soft(0.05, 0.12, t) * soft(0.3, 0.2, t), zz) - r) + folds(t, o + 0.4, z, bunch)
  }
  const worn = (x: number, y: number, z: number) => {
    const a = abs(x); let d = over(a, y, z, bust(a, y, z, loft(CLOTH, x, y, z, 2.3), ease * 0.6), ease * 0.55 + thick * 0.35) + folds(x, y, z, 0.0026 * soft(1.32, 1.08, y) + 0.0007)
    if (y < 1.0) d = min(d, seat(a, y, z) - 0.009 - thick * 0.4); return d
  }
  // The neck comes out of a round hole. A vest and a short top leave more of the skin free.
  const free = top === 'vest' || top === 'none' || top === 'sari', opening = NECK[free ? 'scoop' : 'crew'], hole = (x: number, y: number, z: number) => (top === 'hoodie' ? 0.073 - hypot(x, (y - 1.507) * 0.95, z + 0.01) : melt(y - opening.y - opening.slope * z, opening.r + (top === 'tshirt' || free ? 0 : /* the collar lies over it */ -0.008) + 0.068 * (girth(1.48) - 1) - hypot(x, (z - opening.z) * opening.k), opening.round))
  /** `part`: 0 the trunk, 1 the sleeve. Over the armpit both are one body. */
  const upper = (x: number, y: number, z: number, part = 0): number => {
    const a = abs(x), k = mix(0.004, 0.035, soft(1.2, 1.3, y)) * mix(1, 0.3, soft(1.33, 1.42, y)), one = y > PIT, s = sleeveEnd && a > 0.1 && (one || part) ? sleeve(a, y, z) : 1; if (part && !one) return s; let d = worn(x, y, z)
    if (top === 'hoodie') d = melt(d, hood(x, y, z), 0.03); d = melt(d, s, k); if (!sleeveEnd) d = max(d, ARMHOLE - hypot(a - 0.181, (y - 1.362) * 0.72))
    return max(d, hole(x, y, z))
  }
  const hood: Field = (x, y, z) => { const a = abs(x), ring = hypot(x, (z - 0.022) * 0.92), lie_ = 1.462 + 0.02 * soft(-0.05, 0.07, z) - 0.03 * soft(-0.03, -0.09, z); return max(melt(hypot(ring - 0.082, (y - lie_) * 0.85) - 0.02 - 0.008 * soft(-0.02, 0.08, z), egg(x, y - 1.405, z - 0.105, 0.082, 0.085, 0.034 + 0.008 * cos(a * 20)), 0.04), 0.06 - hypot(x, z - 0.012)) }
  // ---- and below
  const skirt = bottom === 'skirt' || bottom === 'long_skirt' || bottom === 'mundu', low = HEMS.bottom[bottom], wide = { skirt: 0.062, long_skirt: 0.1, mundu: 0.006 }[bottom as 'skirt'] ?? 0
  const SKIRT: Section[] = skirt ? [low - 0.05, low, mix(low, 0.84, 0.3), mix(low, 0.84, 0.65), 0.86, 0.92, 0.98, 1.03].map((y) => { const s = at(max(y, 0.9)), t = soft(0.9, low, y); return [y, (s[1] + 0.012) * (1 + more * 0.02) + wide * t, mix(s[2] + 0.018, 0.118 + wide * 0.9, t), mix(s[3], 0.004, t)] }) : []
  const flounce = (x: number, y: number, z: number) => { const t = soft(0.92, low, y), a = Math.atan2(x, z); return bottom === 'mundu' ? folds(x * 0.6, y * 0.5, z, 0.0022) + 0.004 * t * sin(a * 9 + y * 6) : t * (bottom === 'skirt' ? 0.007 : 0.011) * sin(a * (bottom === 'skirt' ? 14 : 16) + sin(y * 5) * 0.6) + folds(x, y * 0.4, z, 0.0012) }
  const short = bottom === 'shorts', LEGS: [number, number][] = short ? [[0.5, 0.0845 * legs], [0.7, 0.0865 * legs], [0.9, 0.0905 * legs]] : [[0.03, 0.0605 * (0.5 + 0.5 * legs)], [0.12, 0.0585 * (0.5 + 0.5 * legs)], [0.25, 0.0595 * (0.3 + 0.7 * legs)], [0.45, 0.061 * legs], [0.6, 0.0695 * legs], [0.75, 0.0815 * legs], [0.9, 0.0895 * legs]]
  /** What goes under the shirt stays under it. */
  const tucked = (d: number, x: number, y: number, z: number) => (top !== 'none' && y > hem - 0.03 ? max(d, worn(x, y, z) + 0.006 * soft(hem - 0.03, hem, y)) : d)
  const lower: Field = (x, y, z) => {
    const a = abs(x)
    if (skirt) {
      let d = loft(SKIRT, x, y, z, 2.1) + flounce(x, y, z)
      // The wrapped cloth ends in front, in one fold that lies over the rest.
      if (bottom === 'mundu') { const e_ = x - 0.045 - 0.03 * soft(0.9, 0.1, y); d -= 0.007 * soft(0.006, -0.004, e_) * soft(0.0, -0.04, z); d = min(d, limb(x, y, z, 0.01, 0.985, -0.115 * girth(0.98), 0.05, 0.96, -0.11 * girth(0.98), 0.012, 0.01)) }
      return tucked(d, x, y, z)
    }
    const knee = exp(-(((y - 0.5) / 0.07) ** 2)), wrinkle = folds(x, y, z, 0.0008 + (short ? 0.0014 : 0.0026 * soft(0.2, 0.09, y) + 0.0016 * knee * soft(0.03, -0.02, z)) + 0.0014 * soft(0.1, 0, abs(y - 0.82)))
    const tube = hypot(a - HIP_X, z - 0.6 * lean(y) - 0.002 - 0.008 * soft(0.2, 0.06, y)) - through(y, LEGS)
    let d = (y > 0.72 ? melt(seat(a, y, z) - 0.006, tube, 0.05) : tube) + wrinkle
    // Below the seat there are two legs, not one.
    if (y < 0.8) d = max(d, 0.0035 - a); d = max(d, y - 0.985); return tucked(d, x, y, z)
  }

  // ---- the head. All numbers are in the space of the face, see FACE.
  const jaw = 1 - 0.14 * w + 0.16 * more + 0.06 * less, K = FACE.k, up = (y: number) => FACE.y + (y - FACE.y) / K
  const skull = (x: number, y: number, z: number) => {
    const a = abs(x); let d = melt(egg(x, y - 1.655, z - 0.014, 0.0765, 0.0925, 0.0965), egg(x, y - 1.594, z + 0.03, 0.0525 * jaw, 0.066, 0.058), 0.05)
    d = melt(d, limb(a, y, z, 0.0455 * jaw, 1.58, -0.004, 0.013, 1.5375, -0.0715, 0.0125, 0.0125), 0.035); d = melt(d, limb(x, y, z, -0.009, 1.5365, -0.079, 0.009, 1.5365, -0.079, 0.0115, 0.0115), 0.022)
    return melt(d, limb(a, y, z, 0.038, 1.617, -0.0665, 0.058, 1.627, -0.036, 0.0125 + 0.005 * more, 0.0095), 0.04)
  }
  const face = (x: number, y: number, z: number) => {
    const a = abs(x); let d = skull(x, y, z); if (z < -0.03 && y > 1.53 && y < 1.69) {
      // The brow, the hollow of the eye with the ball in it, the nose, the lips.
      d = melt(d, limb(a, y, z, 0.01, 1.6605, -0.0815, 0.043, 1.6635, -0.064, 0.0075 - 0.0015 * w, 0.0075), 0.02); d = cut(d, 0.0155 - hypot(a - 0.0315, (y - 1.6395) * 1.25, z + 0.1025), 0.016); d = melt(d, hypot(a - 0.032, y - 1.6378, z + 0.0735) - 0.0132, 0.0055)
      d = melt(d, limb(x, y, z, 0, 1.655, -0.0835, 0, 1.6135, -0.1035, 0.0058, 0.0085 - 0.001 * w), 0.014); d = melt(d, min(ball(x, y - 1.6085, z + 0.1045, 0.0098 - 0.001 * w), ball(a - 0.0098, y - 1.6045, z + 0.0945, 0.0068 - 0.0008 * w)), 0.009)
      d = melt(d, limb(a, y, z, 0.0, 1.5755, -0.0885, 0.0205, 1.5715, -0.0785, 0.0046 + 0.0006 * w, 0.002), 0.012); d = melt(d, limb(a, y, z, 0.0, 1.5645, -0.0865, 0.0185, 1.5688, -0.0785, 0.0054 + 0.0008 * w, 0.002), 0.012); d += 0.0022 * exp(-(((y - 1.5705) / 0.0019) ** 2)) * soft(0.026, 0.016, a) * soft(-0.07, -0.08, z)
      d += 0.0016 * exp(-(((y - 1.5545) / 0.005) ** 2)) * soft(0.025, 0.005, a)
    }
    return d
  }
  const ear = (a: number, y: number, z: number) => { const t = (y - 1.625) * 0.97 + (z - 0.012) * 0.24, s = (z - 0.012) * 0.97 - (y - 1.625) * 0.24; return max(egg(a - 0.0805 - 0.18 * max(s, 0), t, s, 0.0085, 0.0315 - 0.06 * max(-t, 0), 0.0185), -(hypot((a - 0.0935) * 0.8, t - 0.003, (s + 0.002) * 1.15) - 0.0125)) }
  const neck = (1 - 0.17 * w) * (1 + 0.14 * more + 0.05 * less)
  /** Where the chest is bare too, neck and chest are one skin, in two nets that lie on each other. */
  const bared = free, throat = (x: number, y: number, z: number) => limb(x, y, z, 0, 1.4, 0.034, 0, 1.57, 0.014, 0.0595 * neck, 0.0535 * neck)
  const head: Field = (x, y, z) => { const a = abs(x), q = up(y); let d = y > 1.5 ? melt(face(x / K, q, z / K), ear(a / K, q, z / K), 0.007) * K : 1; d = melt(d, throat(x, y, z), 0.03); if (bared && y < 1.55) d = melt(d, trunk(x, y, z), 0.045); return w < 1 ? melt(d, ball(x, y - 1.497, z + 0.036 * neck, 0.0085 * (1 - w)), 0.02) : d }
  // ---- hair
  const style = look.hair.style, hat = look.hat.kind, tied = style === 'bun' || style === 'ponytail' || style === 'braid', HAIRLINE: [number, number][] = [[-0.1, 1.716], [-0.064, 1.707], [-0.047, 1.69], [-0.031, 1.648], [-0.014, 1.634], [0.0, 1.655], [0.03, 1.662], [0.046, 1.612], [0.08, tied ? 1.58 : 1.562], [0.12, tied ? 1.58 : 1.556]]
  const line = (x: number, z: number) => along(z, ...HAIRLINE) + 0.0022 * sin(x * 95) + (style === 'short' || style === 'curly' ? 0.0042 * sin(x * 148 + 0.9) * soft(-0.05, -0.085, z) + 0.007 * soft(0.018, 0.05, abs(x)) * soft(-0.055, -0.07, z) : 0) + (style === 'side' && z < -0.03 ? -0.008 * soft(0.05, -0.05, x) : 0)
  const full = { short: 0.0145, buzz: 0.003, side: 0.021, curly: 0.028, afro: 0.062, long: 0.0125, bun: 0.0075, ponytail: 0.0075, braid: 0.008, bald: 0 }[style]
  /** Under a hat the hair lies flat. */
  const capped = hat === 'none' ? 1 : hat === 'straw' ? 0.75 : 0.35
  const locks = (x: number, y: number, z: number) => {
    const t = Math.atan2(x, z - 0.03); if (style === 'curly') return 0.0062 * sin(x * 170 + sin(y * 120) * 1.3) * sin(y * 165 + sin(z * 130) * 1.3) * sin(z * 170 + sin(x * 110) * 1.3); if (style === 'afro') return 0.0045 * sin(x * 150 + sin(y * 90)) * sin(y * 140 + sin(z * 100)) * sin(z * 150)
    if (style === 'buzz') return 0; if (style === 'side') return 0.0024 * sin(z * 150 + sin(x * 40) * 1.8 + y * 30) * soft(1.68, 1.72, y) + 0.0014 * sin(t * 19 + y * 40)
    return tied ? 0.0009 * sin(t * 34 + sin(y * 55 + t * 3) * 1.1) : 0.0016 * (sin(t * 11 + sin(y * 70 + t * 5) * 1.4) + 0.7 * sin(t * 23 + y * 45 + sin(z * 80) * 1.2) + 0.6 * sin(y * 120 + t * 7))
  }
  const shell = (x: number, y: number, z: number) => {
    const rise = y - line(x, z); let much = full * capped, k = style === 'afro' ? soft(-0.005, 0.045, rise) : style === 'long' ? soft(-0.004, 0.02, rise) : soft(-0.004, 0.042, rise)
    if (style === 'short') much *= 0.45 + 0.55 * soft(1.675, 1.725, y) + 0.25 * soft(-0.03, -0.085, z); if (style === 'side') much *= (0.35 + 0.65 * soft(1.685, 1.735, y)) * (0.85 + 0.45 * soft(0.045, -0.04, x)) * (1 - 0.4 * exp(-(((x - 0.042) / 0.007) ** 2)) * soft(0.05, 0, z))
    if (style === 'long') much *= 0.9 + 0.5 * soft(1.66, 1.6, y); k = k * 0.94 + 0.06
    // Where it ends it dives under the skin: so the line is a soft one, and not a stair of the net.
    return skull(x, y, z) - much * k * soft(-0.003, 0.008, rise) + 0.007 * soft(0.005, -0.009, rise) - 0.0012 * soft(-0.002, 0.005, rise) + locks(x, y, z) * k * min(1, capped + 0.25)
  }
  const fall = bag ? 0 : 1
  const hair: Field = (x, yy, zz) => {
    const px = x / K, y = up(yy), z = zz / K; let d = shell(px, y, z); const a = abs(px)
    if (style === 'long') { const t = soft(1.64, 1.36, y), drape = egg(px, 0, z - 0.032 - 0.022 * t, 0.086 - 0.008 * t, 1, 0.064 - 0.024 * t); let l = max(drape, y - 1.66, 1.325 + 0.012 * cos(px * 60) - y); l = max(l, 0.006 + 0.03 * soft(1.6, 1.64, y) - (z + 0.012) - 0.25 * (a - 0.075)); d = melt(d, l + 0.0026 * sin(Math.atan2(px, z - 0.02) * 21 + sin(y * 30) * 0.7), 0.022) }
    if (style === 'bun') d = melt(d, melt(ball(px, y - 1.69, z - 0.118, 0.031) + 0.0022 * sin(Math.atan2(px, y - 1.69) * 5 + hypot(px, y - 1.69) * 260), limb(px, y, z, 0, 1.685, 0.095, 0, 1.69, 0.11, 0.018, 0.018), 0.01), 0.008)
    if (style === 'ponytail') { const t = Math.atan2(px, z - 0.14); d = melt(d, melt(limb(px, y, z, 0, 1.692, 0.105, 0, 1.672, 0.142, 0.015, 0.02), limb(px, y, z, 0, 1.672, 0.142, 0, 1.47, 0.132, 0.0235, 0.007), 0.02) + 0.0018 * sin(t * 9 + y * 40), 0.01) }
    if (style === 'braid') { const s = clamp((1.58 - y) / 0.36), bx = fall ? 0.004 * sin(y * 40) : mix(0.03, 0.082, soft(0, 0.3, s)), bz = fall ? mix(0.085, 0.118, soft(0, 0.3, s)) : mix(0.085, -0.098, soft(0.0, 0.42, s)), r = mix(0.021, 0.0105, s), v = y * 190; d = melt(d, max((hypot(px - bx - 0.0045 * sin(v * 0.5), (z - bz) * 1.15) - r - 0.0032 * abs(sin(v * 0.5))) * 0.8, 1.22 - y, y - 1.61), 0.012) }
    if (hat !== 'none') d = max(d, hatIn(px, y, z)); return d * K
  }
  // ---- beard: a second skin over the jaw
  const beard: Field = (x, yy, zz) => {
    const px = x / K, y = up(yy), z = zz / K, a = abs(px), kind = look.face.beard, d = skull(px, y, z)
    // The moustache follows the lip on both sides, and at its edge it dives under the skin.
    const mid = 1.5862 - 0.05 * a - 7.5 * a * a, high = 0.0066 * soft(0.037, 0.024, a) + 0.0008, moust = face(px, y, z) + 0.003 - 0.0082 * soft(1, 0.35, abs(y - mid) / high) * soft(-0.05, -0.062, z) * soft(0.037, 0.031, a) * (1 - 0.35 * soft(0.0035, 0, a)) + 0.0005 * sin(px * 900)
    if (kind === 'moustache') return moust * K
    const much = kind === 'full' ? 0.0105 : 0.0045, cheek = 1.5935 + 0.022 * soft(-0.075, -0.012, z) + 0.03 * soft(-0.02, -0.004, z); let s = d - much * soft(0.002, 0.02, cheek - y) - 0.0006 + 0.0011 * sin(Math.atan2(px, -z) * 34 + y * 60)
    if (kind === 'full') s = melt(s, egg(px, y - 1.527, z + 0.071, 0.034, 0.033, 0.026) + 0.0012 * sin(px * 260 + y * 30), 0.022)
    s = cut(s, y - cheek, 0.005); s = max(s, z + 0.002); s = cut(s, 0.0062 - hypot(a * 0.3, y - 1.5685), 0.003); s = cut(s, 1.522 - (kind === 'full' ? 0.034 : 0) - y + 0.35 * max(z + 0.055, 0), 0.006); return melt(s, moust, 0.004) * K
  }
  // ---- hats
  const crown = (x: number, y: number, z: number, out: number) => egg(x, y - 1.66, z - 0.014, 0.0765 + out, 0.0925 + out, 0.0965 + out)
  const hatIn = (x: number, y: number, z: number): number => hat === 'straw' ? (y > 1.69 ? crown(x, y, z, 0.006) : -1) : hat === 'helmet' ? crown(x, y, z, 0.01) : hat === 'turban' ? (y > 1.69 - 0.45 * z ? crown(x, y, z, 0.006) : -1) : hat === 'cap' ? (y > 1.69 - 0.18 * z ? crown(x, y, z, 0.0055) : -1) : y > 1.675 - 0.2 * z ? crown(x, y, z, 0.003) : -1
  const cover: Field = (x, yy, zz) => {
    const px = x / K, y = up(yy), z = zz / K, t = Math.atan2(px, z - 0.014); let d = 1
    if (hat === 'cap') {
      d = cut(crown(px, y, z, 0.0155 + 0.004 * soft(1.7, 1.75, y)) + 0.0012 * abs(sin(t * 3)), 1.688 - 0.18 * z - y, 0.004); d = min(d, ball(px, y - 1.7685, z - 0.014, 0.0065))
    } else if (hat === 'turban') {
      const rim = 1.7 - 0.42 * z, v = (y - rim) * 62 + px * 20 * soft(-0.02, -0.08, z) * 1.6; d = cut(crown(px, y - 0.004, z * 0.97, 0.03 + 0.007 * soft(0, 0.03, y - rim) - 0.02 * soft(1.74, 1.79, y)) + 0.0048 * (1 - abs(sin(v * 1.6))) , rim - 0.012 - y, 0.014); d = melt(d, egg(px, y - 1.765, z + 0.005, 0.07, 0.03, 0.075), 0.02)
    } else if (hat === 'helmet') {
      d = melt(crown(px, y - 0.004, z, 0.031), egg(px, y - 1.62, z - 0.022, 0.1, 0.085, 0.098), 0.03); d = cut(d, 1.572 + 0.03 * soft(0.03, -0.04, z) - y, 0.012)
      // Open in front.
      d = cut(d, -max(z + 0.022 + 0.35 * max(y - 1.67, 0), y - 1.692, -1), 0.01); d = max(d, -crown(px, y, z, 0.011)); d = max(d, -hypot(px, y - 1.56, z - 0.01) + 0.075)
    }
    return d * K
  }
  // ---- arms, hands, feet
  const armR = (t: number) => along(t, [0, shoulders], [0.13, 0.0445 * limbs], [0.27, 0.0355 * limbs], [0.345, 0.0375 * limbs], [0.45, 0.0305 * limbs], [0.535, 0.0245 * (0.6 + 0.4 * limbs)], [0.6, 0.02]), small = 1 - 0.1 * w
  const handOf = (o: number, t: number, z: number) => {
    // The palm looks to the leg, the fingers are a little bent and lie beside each other.
    const s = (t - WRIST) / small, oo = o / small, q = z / small; let d = box(oo + 0.001 - 0.0035 * soft(0.05, 0.09, s), s - 0.045, q + 0.001, 0.0122, 0.05, 0.0375 - 0.006 * soft(0.04, 0, s), 0.0118)
    for (let f_ = 0; f_ < 4; f_++) { const fz = -0.0282 + f_ * 0.0186, long_ = [0.066, 0.075, 0.07, 0.054][f_], rr = [0.0085, 0.0088, 0.0085, 0.0076][f_], k0 = 0.086 - 0.002 * abs(f_ - 1.4); d = melt(d, melt(limb(oo, s, q, 0.001, k0 - 0.01, fz, -0.006, k0 + long_ * 0.5, fz * 0.97, rr, rr * 0.95), limb(oo, s, q, -0.006, k0 + long_ * 0.5, fz * 0.97, -0.024, k0 + long_, fz * 0.92, rr * 0.95, rr * 0.8), 0.006), 0.0045) }
    return melt(d, melt(limb(oo, s, q, -0.004, 0.018, -0.026, -0.013, 0.056, -0.0485, 0.0142, 0.0112), limb(oo, s, q, -0.013, 0.056, -0.0485, -0.0165, 0.09, -0.05, 0.0108, 0.0082), 0.008), 0.014) * small
  }
  const bareArm = (a: number, y: number, pz: number) => { const [t, o] = armOf(a, y), z = pz - SH.z, r = armR(t), flat = 1 + 0.22 * soft(0.44, 0.535, t); let d = max(hypot(o * flat - 0.003 * soft(0, 0.2, t) * soft(0.28, 0.2, t), z + 0.004 * soft(0.3, 0.36, t)) - r, t - WRIST - 0.03); if (t < 0) d = hypot(o, t, z) - shoulders; return t > WRIST - 0.05 ? melt(d, handOf(o, t, z), 0.036) : d }
  const armStart = sleeveEnd ? sleeveEnd - 0.03 : -0.1
  const arm: Field = (x, y, z) => { const d = bareArm(abs(x), y, z); return armStart < 0 && y > PIT ? melt(d, trunk(x, y, z), mix(0.004, 0.04, soft(1.2, 1.3, y))) : d }
  const chest: Field = (x, y, z) => { let d = trunk(x, y, z); if (y > 1.36) d = melt(d, throat(x, y, z), 0.045); return armStart < 0 && y > PIT && abs(x) > 0.08 ? melt(d, bareArm(abs(x), y, z), mix(0.004, 0.04, soft(1.2, 1.3, y))) : d }
  const SHOE: [number, number, number][] = [[0.062, 0.03, 0.034], [0.0, 0.0325, 0.044], [-0.07, 0.039, 0.036], [-0.125, 0.0435, 0.0275], [-0.168, 0.0355, 0.022]]
  const last = (x: number, y: number, z: number, out: number) => { let d = 1; for (let i = 0; i < SHOE.length - 1; i++) { const [za, wa, ha] = SHOE[i], [zb, wb, hb] = SHOE[i + 1], t = clamp((z - za) / (zb - za)), ww = mix(wa, wb, t) + out, h = mix(ha, hb, t) + out, dz = z - mix(za, zb, t); d = melt(d, (hypot(x / ww, (y - 0.018 - h * 0.3) / (h * 1.12), dz / ww) - 1) * min(ww, h), 0.012) } return d }
  const bend = (z: number) => HIP_X + 0.005 * soft(0, -0.15, z), footwear = look.shoes.kind
  const shoe: Field = (px, y, z) => {
    const x = abs(px) - bend(z), boots = footwear === 'boots', d = melt(last(x, y, z, boots ? 0.003 : 0), limb(x, y, z, 0, 0.05, 0.02, 0, boots ? 0.19 : 0.1, boots ? 0.012 : 0.022, 0.0385, boots ? 0.0475 : 0.037), 0.03)
    const tongue = boots ? 1 : limb(x, y, z, 0, 0.07, -0.045, 0, 0.1, -0.02, 0.016, 0.012), lip = boots ? 0.0035 * exp(-(((y - 0.18) / 0.008) ** 2)) : 0.002 * exp(-(((y - 0.094) / 0.006) ** 2)) * soft(-0.02, 0.01, z)
    return max(melt(max(d - lip - 0.0015 * soft(-0.125, -0.13, z), y - (boots ? 0.188 : 0.1 + 0.12 * max(z - 0.03, 0))), tongue, 0.008), 0.016 - y)
  }
  const plate = (px: number, y: number, z: number, out: number, tall: number) => { const x = abs(px) - bend(z), t = clamp((0.068 - z) / 0.236), ww = 0.0355 + 0.0125 * soft(0.3, 0.75, t) - 0.003 * soft(0.75, 1, t) + out, dz = z - clamp(z, -0.17, 0.062); return cut(hypot(x, dz) - ww, abs(y - tall / 2) - tall / 2, 0.006) }
  const sole: Field = (x, y, z) => footwear === 'boots' ? cut(plate(x, y, z, 0.0045, 0.036 - 0.008 * soft(0.02, -0.03, z)), -max(0.008 - y, abs(z + 0.008) - 0.012), 0.004) : footwear === 'sandals' ? plate(x, y, z, 0.002, 0.02) : plate(x, y, z, 0.0015 + 0.0012 * soft(0.02, 0.006, y), 0.029)
  const ground = footwear === 'sandals' ? 0.017 : 0.002
  const foot: Field = (px, yy, z) => {
    const s = abs(px) - bend(z), x = s, y = yy - ground * soft(0.12, 0.04, yy); let d = last(x * 1.1, y + 0.003, z < -0.1 ? z - 0.1 + 0.1 : z, -0.0045); d = max(d, -(z + 0.155) + soft(0, 1, 0)); d = melt(d, limb(x, y, z, 0, 0.05, 0.02, 0, 0.13, 0.006, 0.035, 0.0345), 0.035); d = melt(d, ball(abs(x) - 0.03, y - 0.083, z - 0.006, 0.0115), 0.012)
    for (let i = 0; i < 5; i++) { const tx = -0.0275 + i * 0.0148 + (i ? 0.004 : 0), r = i ? 0.0082 - i * 0.0005 : 0.0125, tz = -0.178 + 0.0025 * i * i; d = melt(d, limb(x, y, z, tx * 0.9, r + 0.006, -0.135, tx, r, tz, r, r * 0.95), 0.005) } return max(d, 0.001 - y)
  }
  const thong: Field = (px, y, z) => { const x = abs(px) - bend(z), skin_ = abs(foot(px, y, z) - 0.0035) - 0.0028, a = abs(z + 0.108 - 0.25 * x) - 0.0135, b = abs(z - 0.005 - (y - 0.05) * 0.4) - 0.0105, c = max(abs(y - 0.062) - 0.009, 0.0 - z); return max(skin_, cut(min(a, b, c), 0.012 - y, 0.003)) }
  // ---- the backpack
  const pack: Field = (x, y, z) => {
    const zz = z + 0.014 - 0.012 * more - thick, bulge = 0.012 * cos(x * 9) * cos((y - 1.24) * 5), d = melt(melt(box(x, y - 1.225, zz - 0.19 - bulge, 0.132, 0.2, 0.062, 0.05), box(x, y - 1.15, zz - 0.257 - bulge, 0.105, 0.092, 0.028, 0.025), 0.01), box(abs(x) - 0.138, y - 1.13, zz - 0.19, 0.018, 0.065, 0.036, 0.016), 0.01)
    // A seam of the lid. The small loop on top is a wire.
    const seam = 0.0045 * exp(-(((y - 1.342 - 0.8 * x * x) / 0.006) ** 2)) + 0.003 * exp(-(((y - 1.222) / 0.004) ** 2)) * soft(0.25, 0.27, z); return d + seam + folds(x, y, z, 0.0012)
  }
  const under = (x: number, y: number, z: number) => { if (top === 'none' || (top === 'sari' && y < hem)) return trunk(x, y, z); const d = melt(worn(x, y, z), sleeve(abs(x), y, z), 0.05); return top === 'hoodie' ? melt(d, hood(x, y, z), 0.03) : d }
  /** Everything together, only roughly: for the shade in corners. */
  const whole: Field = (x, y, z) => {
    const a = abs(x); let d = 1; if (y > 0.76) d = loft(TRUNK, x, y, z) - 0.014; if (bag && y > 0.9 && y < 1.5) d = min(d, box(x, y - 1.225, z - 0.2, 0.132, 0.2, 0.08, 0.05)); if (y < 1.02) d = min(d, skirt ? loft(SKIRT, x, y, z, 2.1) : leg(a, y, z) - 0.006); if (y < 0.2) d = min(d, last(a - bend(z), y, z, 0)); if (y > 1.38) d = min(d, skull(x / K, up(y), z / K) * K, limb(x, y, z, 0, 1.4, 0.034, 0, 1.57, 0.014, 0.053, 0.05))
    if (y > 0.66 && y < 1.47) { const [t, o] = armOf(a, y); d = min(d, limb(o, t, z - SH.z, 0, 0, 0, 0, 0.62, 0, 0.055, 0.026)) } return d
  }
  /** What the long cloth of a sari lies on: everything but the arms. */
  const wrapped: Field = (x, y, z) => { const d = y > hem - 0.01 ? worn(x, y, z) : trunk(x, y, z); return y > 1.37 && sleeveEnd ? min(d, sleeve(abs(x), y, z)) : d }, draped: Field = (x, y, z) => (y < 1.045 ? min(wrapped(x, y, z), lower(x, y, z)) : wrapped(x, y, z))
  return { wrapped, draped, chest, upper, hole, worn, skull, face, lower, head, hair, beard, cover, arm, armStart, shoe, sole, foot, thong, pack, under, whole, leg, line, hem, sleeveEnd, skirt, low, hat, style, bag, w, K, up, armOf, girth }
}
type Made = ReturnType<typeof bodyOf>

/** Metres around and along: on the trunk, on a sleeve or on the leg of trousers. The same lines are in stuff.ts. */
function cloth(kind: number, skirt: boolean, x: number, y: number, z: number, arm = false): [u: number, v: number, sleeve: boolean] {
  const a = abs(x); if (kind === KIND.top && (y > SEAM.y ? a > seamAt(y) : arm)) { const [t, o] = armOf(a, y); return [Math.atan2(z - SH.z, o) * 0.052, t, true] }
  if (kind === KIND.bottom && !skirt && y < 0.82) return [Math.atan2(a - HIP_X, -z) * 0.07, y, false]; return [Math.atan2(x, 0.01 - z) * 0.16, y, false]
}
const round = (v: number) => v - Math.floor(v)
/** How much of the second colour a pattern has there, 0..1. */
function pattern(name: string, u: number, v: number, end: number): number {
  const a = cos((u / 0.044) * Math.PI * 2) > 0.35 ? 1 : 0, b = round(v / 0.066) < 0.38 ? 1 : 0
  if (name === 'stripes') return a; if (name === 'bands') return b; if (name === 'checks') return (a + b) / 2; if (name === 'dots') { const r = Math.floor(v / 0.034), du = round(u / 0.046 + (r % 2 ? 0.5 : 0)) - 0.5, dv = round(v / 0.034) - 0.5; return hypot(du * 0.046, dv * 0.034) < 0.0085 ? 1 : 0 }
  return name === 'border' && end < 0.06 && !(end > 0.044 && end < 0.05) ? 1 : 0
}
function painter(look: Look, m: Made): Paint {
  const t = { skin: tone(look.skin), hair: tone(look.hair.color), eye: tone(look.face.eyes) }, tints: Tone[] = [t.skin, t.eye, t.hair, tone(look.top.color), tone(look.bottom.color), tone(look.shoes.color), tone(look.shoes.sole), tone(look.bag.color), tone(look.bag.color), tone(look.hat.color)], seconds: Record<number, Tone> = { [KIND.top]: tone(look.top.second), [KIND.bottom]: tone(look.bottom.second) }
  const lerp = (c: Tone, to: Tone, k: number) => { for (let i = 0; i < 3; i++) c[i] += (to[i] - c[i]) * k }, times = (c: Tone, k: number) => { for (let i = 0; i < 3; i++) c[i] *= k }, lips: Tone = [t.skin[0] * 0.82, t.skin[1] * 0.5, t.skin[2] * 0.48], white: Tone = [0.72, 0.68, 0.64], beard = look.face.beard, style = look.hair.style
  return (kind, x, y, z, second, own, c, arm) => {
    const base = own ?? tints[kind] ?? t.skin; c[0] = base[0]; c[1] = base[1]; c[2] = base[2]; const q = m.up(y), px = x / m.K, pz = z / m.K, a = abs(px)
    if (kind === KIND.skin) {
      if (q > 1.5) {
        lerp(c, lips, 0.9 * soft(0.0105, 0.006, abs(q - 1.5698)) * soft(0.026, 0.019, a) * soft(-0.07, -0.078, pz)); lerp(c, t.hair, 0.85 * soft(0.0062, 0.003, abs(q - 1.6635 + (a - 0.036) ** 2 * 7)) * soft(0.0115, 0.016, a) * soft(0.055, 0.05, a) * soft(-0.045, -0.055, pz))
        if (style !== 'bald') lerp(c, t.hair, 0.92 * soft(-0.002, 0.008, q - m.line(px, pz)) * soft(0.086, 0.08, a)); if (beard !== 'none' && beard !== 'moustache' && pz < 0.002 && q < 1.61) lerp(c, t.hair, (beard === 'stubble' ? 0.42 : 0.8) * soft(0, 0.012, 1.594 + 0.03 * soft(-0.07, -0.01, pz) - q) * soft(1.5, 1.522, q) * soft(0.008, 0.012, hypot(a * 0.42, q - 1.5695)))
      }
    } else if (kind === KIND.eye) { const r = hypot(a - 0.032, q - 1.638); lerp(c, white, soft(0.0056, 0.0066, r)); times(c, r < 0.0028 ? 0.05 : 1) }
    else if (kind === KIND.hair) times(c, 1 + 0.18 * sin(Math.atan2(x, z - 0.03) * 60 + sin(y * 60) * 2))
    else if (kind === KIND.top || kind === KIND.bottom) {
      const s = seconds[kind], part = kind === KIND.top ? look.top : look.bottom, [u, v, sleeve] = cloth(kind, m.skirt, x, y, z, arm), end = sleeve ? m.sleeveEnd - v : v - (kind === KIND.top ? m.hem : m.low); lerp(c, s, max(second, pattern(part.pattern, u, v, end), kind === KIND.top && look.top.kind === 'sari' && end < 0.014 ? 1 : 0))
      if (kind === KIND.bottom && !m.skirt && y > 0.955) { c[0] = 0.03; c[1] = 0.018; c[2] = 0.01 }
    } else if (kind === KIND.bag) times(c, y > 1.345 ? 0.84 : 1); else if (kind === KIND.hat && m.hat === 'straw' && q > 1.708 && q < 1.727 && hypot(px, pz) < 0.11) { c[0] = 0.05; c[1] = 0.03; c[2] = 0.02 }
  }
}

/** Lays a net over a body: one point in each cell that the surface goes through, moved onto the surface. Cells far from it are skipped, eight by eight. */
function net(part: Part, rough: number, whole: Field, paint: Paint, out: Out): void {
  const { arm, hem } = part, from = hem === undefined ? part.from : [part.from[0], hem - 0.5 * part.cell * min(rough, part.most ?? rough), part.from[2]], wx = (x: number, y: number) => (arm ? SH.x + x * COS - y * SIN : x), wy = (x: number, y: number) => (arm ? SH.y + x * SIN + y * COS : y), wz = (z: number) => (arm ? z + SH.z : z), field: Field = arm ? (x, y, z) => part.field(wx(x, y), wy(x, y), z + SH.z) : part.field, keep = part.keep && (arm ? (x: number, y: number, z: number) => part.keep!(wx(x, y), wy(x, y), z + SH.z) : part.keep), cell = part.cell * min(rough, part.most ?? rough), n = from.map((f, i) => Math.ceil((part.to[i] - f) / cell) + 1), [nx, ny, nz] = n, at = (i: number, j: number, k: number) => (k * ny + j) * nx + i
  const values = new Float32Array(nx * ny * nz).fill(NaN), points = new Int32Array(nx * ny * nz).fill(-1), S = 5, cells: number[] = []
  const value = (i: number, j: number, k: number) => { const q = at(i, j, k); let v = values[q]; if (v !== v) values[q] = v = field(from[0] + i * cell, from[1] + j * cell, from[2] + k * cell); return v }
  const c: Tone = [0, 0, 0], e = cell * 0.3, second = part.second ?? 0, found: [number, number][] = []; let sx = 0, sy = 0, sz = 0, count = 0
  const put: Put = (b, v) => { if (v > 0.002) { const f = found.find((q) => q[0] === b); if (f) f[1] += v; else found.push([b, v]) } }
  const edge = (a: number, b: number, x: number, y: number, z: number, d: 0 | 1 | 2) => { if (a < 0 === b < 0) return; const t = a / (a - b); sx += x + (d === 0 ? t : 0); sy += y + (d === 1 ? t : 0); sz += z + (d === 2 ? t : 0); count++ }
  for (let k0 = 0; k0 < nz - 1; k0 += S) for (let j0 = 0; j0 < ny - 1; j0 += S) for (let i0 = 0; i0 < nx - 1; i0 += S) {
    if (abs(field(from[0] + (i0 + S / 2) * cell, from[1] + (j0 + S / 2) * cell, from[2] + (k0 + S / 2) * cell)) > S * cell * 1.3) continue
    for (let k = k0; k < min(k0 + S, nz - 1); k++) for (let j = j0; j < min(j0 + S, ny - 1); j++) for (let i = i0; i < min(i0 + S, nx - 1); i++) {
      if (keep && !keep(from[0] + (i + 0.5) * cell, from[1] + (j + 0.5) * cell, from[2] + (k + 0.5) * cell)) continue
      sx = sy = sz = count = 0
      const v0 = value(i, j, k), v1 = value(i + 1, j, k), v2 = value(i, j + 1, k), v3 = value(i + 1, j + 1, k), v4 = value(i, j, k + 1), v5 = value(i + 1, j, k + 1), v6 = value(i, j + 1, k + 1), v7 = value(i + 1, j + 1, k + 1)
      edge(v0, v1, 0, 0, 0, 0); edge(v2, v3, 0, 1, 0, 0); edge(v4, v5, 0, 0, 1, 0); edge(v6, v7, 0, 1, 1, 0); edge(v0, v2, 0, 0, 0, 1); edge(v1, v3, 1, 0, 0, 1); edge(v4, v6, 0, 0, 1, 1); edge(v5, v7, 1, 0, 1, 1); edge(v0, v4, 0, 0, 0, 2); edge(v1, v5, 1, 0, 0, 2); edge(v2, v6, 0, 1, 0, 2); edge(v3, v7, 1, 1, 0, 2)
      if (!count) continue
      let x = from[0] + (i + sx / count) * cell, y = from[1] + (j + sy / count) * cell, z = from[2] + (k + sz / count) * cell, gx = 0, gy = 0, gz = 0
      for (let r = 0; r < 2; r++) {
        gx = (field(x + e, y, z) - field(x - e, y, z)) / (2 * e); gy = (field(x, y + e, z) - field(x, y - e, z)) / (2 * e); gz = (field(x, y, z + e) - field(x, y, z - e)) / (2 * e)
        if (r === 0) { const g = gx * gx + gy * gy + gz * gz || 1, d = clamp(field(x, y, z) / g, -cell * 0.5, cell * 0.5); x -= gx * d; y -= gy * d; z -= gz * d }
      }
      if (hem !== undefined && j === 0) { y = hem; const g = gx * gx + gz * gz || 1, d = clamp(field(x, y, z) / g, -cell * 0.5, cell * 0.5); x -= gx * d; z -= gz * d }
      const l = hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l
      if (arm) { const px = x, qx = gx; x = wx(px, y); y = wy(px, y); z = wz(z); gx = qx * COS - gy * SIN; gy = qx * SIN + gy * COS }
      points[at(i, j, k)] = out.pos.length / 3; cells.push(i, j, k); out.pos.push(x, y, z); out.nor.push(gx, gy, gz)
      const near = clamp(whole(x + gx * 0.035, y + gy * 0.035, z + gz * 0.035) / 0.035), wide = clamp(whole(x + gx * 0.11, y + gy * 0.11, z + gz * 0.11) / 0.11), shade = (0.62 + 0.38 * near) * (0.6 + 0.4 * wide)
      paint(part.kind, x, y, z, second, part.colour, c, arm); out.col.push(c[0] * shade, c[1] * shade, c[2] * shade); out.stuff.push(part.kind, Math.round(shade * 255), Math.round(second * 255), arm ? 255 : 0)
      found.length = 0; part.weigh(x, y, z, put); weights(found, out)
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
/** The four strongest bones of a point, together 1. */
function weights(found: [number, number][], out: Out): void { found.sort((a, b) => b[1] - a[1]); const n = min(found.length, 4); let sum = 0; for (let i = 0; i < n; i++) sum += found[i][1]; for (let i = 0; i < 4; i++) { out.bones.push(i < n ? found[i][0] : 0); out.weights.push(i < n && sum ? found[i][1] / sum : 0) } }

/** Something thin along a line, as the rim of glasses or a lace: too thin for a net. */
function wire(out: Out, path: [number, number, number][], r: number, sides: number, closed: boolean, kind: number, colour: Tone, weigh: Weigh, shade = 0.8): void {
  const first = out.pos.length / 3, n = path.length, found: [number, number][] = []
  path.forEach((p, i) => {
    const a = path[closed ? (i + n - 1) % n : max(i - 1, 0)], b = path[closed ? (i + 1) % n : min(i + 1, n - 1)], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = hypot(d[0], d[1], d[2]) || 1; for (let q = 0; q < 3; q++) d[q] /= l
    // Any direction across the line, the same one all along it.
    const h = abs(d[1]) < 0.9 ? [0, 1, 0] : [0, 0, 1], u = [h[1] * d[2] - h[2] * d[1], h[2] * d[0] - h[0] * d[2], h[0] * d[1] - h[1] * d[0]], ul = hypot(u[0], u[1], u[2]) || 1; for (let q = 0; q < 3; q++) u[q] /= ul; const v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]]
    for (let s = 0; s < sides; s++) { const t = (s / sides) * Math.PI * 2, c = cos(t), k = sin(t), nx = u[0] * c + v[0] * k, ny = u[1] * c + v[1] * k, nz = u[2] * c + v[2] * k; out.pos.push(p[0] + nx * r, p[1] + ny * r, p[2] + nz * r); out.nor.push(nx, ny, nz); out.col.push(colour[0] * shade, colour[1] * shade, colour[2] * shade); out.stuff.push(kind, Math.round(shade * 255), 0, 0); found.length = 0; weigh(p[0], p[1], p[2], (b_, w) => { if (w > 0.002) found.push([b_, w]) }); weights(found, out) }
  })
  for (let i = 0; i < (closed ? n : n - 1); i++) for (let s = 0; s < sides; s++) { const a = first + i * sides + s, b = first + i * sides + ((s + 1) % sides), c = first + ((i + 1) % n) * sides + s, d = first + ((i + 1) % n) * sides + ((s + 1) % sides); out.index.push(a, b, c, b, d, c) }
}
type Point = [number, number, number]
/** A piece of cloth or straw that is known point for point: rows of points, each of them `round` or open. `out_`: which side is the outer one. */
function piece(out: Out, rows: Point[][], round_: boolean, kind: number, second: number | ((i: number, s: number) => number), colour: (i: number, s: number) => Tone, weigh: Weigh, out_: 1 | -1, shade: (i: number, s: number) => number = () => 0.95): void {
  const first = out.pos.length / 3, n = rows.length, m = rows[0].length, found: [number, number][] = [], at = (i: number, s: number) => rows[clamp(i, 0, n - 1)][round_ ? (s + m) % m : clamp(s, 0, m - 1)]
  for (let i = 0; i < n; i++) for (let s = 0; s < m; s++) {
    const p = at(i, s), a = at(i + 1, s), b = at(i - 1, s), c = at(i, s + 1), d = at(i, s - 1), ux = a[0] - b[0], uy = a[1] - b[1], uz = a[2] - b[2], vx = c[0] - d[0], vy = c[1] - d[1], vz = c[2] - d[2], nx = (uy * vz - uz * vy) * out_, ny = (uz * vx - ux * vz) * out_, nz = (ux * vy - uy * vx) * out_, l = hypot(nx, ny, nz) || 1, k = shade(i, s), col = colour(i, s)
    out.pos.push(p[0], p[1], p[2]); out.nor.push(nx / l, ny / l, nz / l); out.col.push(col[0] * k, col[1] * k, col[2] * k); out.stuff.push(kind, Math.round(k * 255), Math.round((typeof second === 'number' ? second : second(i, s)) * 255), 0); found.length = 0; weigh(p[0], p[1], p[2], (b_, w) => { if (w > 0.002) { const f = found.find((q) => q[0] === b_); if (f) f[1] += w; else found.push([b_, w]) } }); weights(found, out)
  }
  for (let i = 0; i < n - 1; i++) for (let s = 0; s < (round_ ? m : m - 1); s++) { const a = first + i * m + s, b = first + i * m + ((s + 1) % m), c = a + m, d = b + m; if (out_ > 0) out.index.push(a, c, b, b, c, d); else out.index.push(a, b, c, b, d, c) }
}
/** The straw hat: a line that is turned around the head, down at the front and the back, up at the sides. */
function straw(out: Out, look: Look, rough: number): void {
  const K = FACE.k, sides = Math.round(44 / rough), own = tone(look.hat.color), dark: Tone = [0.05, 0.03, 0.02], line: [number, number][] = [[0.001, 1.777], [0.03, 1.781], [0.06, 1.778], [0.078, 1.766], [0.087, 1.745], [0.0915, 1.72], [0.0945, 1.704], [0.104, 1.6985], [0.13, 1.697], [0.165, 1.6935], [0.196, 1.688], [0.2, 1.6855], [0.196, 1.6835], [0.165, 1.6885], [0.13, 1.6915], [0.104, 1.693], [0.09, 1.694]]
  piece(out, line.map(([r, y]) => Array.from({ length: sides }, (_, s): Point => { const t = (s / sides) * Math.PI * 2, c = sin(t), k = cos(t), brim = max(r - 0.1, 0) / 0.1, y_ = y - (y > 1.76 ? 0.011 * exp(-(((r * c) / 0.02) ** 2)) * soft(0.07, 0.02, r) : 0) + brim * brim * (0.021 * c * c - 0.011 * k * k); return [r * c * 0.95 * K, FACE.y + (y_ - FACE.y) * K, (0.012 + r * k * 1.06) * K] })), true, KIND.hat, 0, (i) => (line[i][1] > 1.708 && line[i][1] < 1.727 && i < 7 ? dark : own), on('head'), 1, (i) => (i > 10 ? 0.55 : i > 6 && i < 9 ? 0.85 : 1))
}
/** The stiff part of a cap over the eyes: a little bent down at both sides. */
function visor(out: Out, look: Look, rough: number): void {
  const K = FACE.k, n = Math.round(18 / rough), own = tone(look.hat.color); piece(out, [[0, 0.0022], [0.35, 0.0026], [0.7, 0.0024], [0.97, 0.0016], [1, 0], [0.97, -0.0016], [0.6, -0.002], [0, -0.002]].map(([u, h]) => Array.from({ length: n + 1 }, (_, s): Point => { const t = ((s / n) * 2 - 1) * 1.36, x = -sin(t) * mix(0.0845, 0.0835, u), z = mix(0.014 - cos(t) * 0.104, -0.066 - cos(t) * 0.118, u); return [x * K, FACE.y + (1.7085 + 0.12 * (z + 0.09) - 2.6 * x * x - 0.006 * u * u + h - FACE.y) * K, z * K] })), false, KIND.hat, 0, () => own, on('head'), 1, (i) => (i > 4 ? 0.55 : 1))
}
/** The knitted cap: its edge is turned up, and it stands a little over the head. */
function beanie(out: Out, look: Look, rough: number): void {
  const K = FACE.k, sides = Math.round(40 / rough), own = tone(look.hat.color), cuff: [number, number][] = [[0.006, 0.004], [0.0145, -0.002], [0.021, 0.003], [0.0235, 0.018], [0.0225, 0.034], [0.018, 0.0405], [0.0135, 0.0405]], dome = [0, 0.18, 0.36, 0.53, 0.69, 0.82, 0.92, 0.985, 0.9999]
  const spot = (t: number, off: number, high: number, up: number): Point => { const rx = 0.0765 + off, ry = 0.0925 + off, rz = 0.0965 + off; let z = 0.014 + cos(t) * rz, y = 0, s = 1; for (let k = 0; k < 4; k++) { const from = 1.678 - 0.2 * z + high; y = up < 0 ? from : mix(from, 1.66 + ry, up); s = sqrt(max(1 - ((y - 1.66) / ry) ** 2, 1e-5)); z = 0.014 + cos(t) * rz * s } return [sin(t) * rx * s * K, FACE.y + (y - FACE.y) * K, z * K] }
  piece(out, [...cuff.map(([off, high]) => [off, high, -1]), ...dome.map((u) => [0.0145 + 0.006 * sin(u * Math.PI * 0.8), 0.042, u])].map(([off, high, u]) => Array.from({ length: sides }, (_, s) => spot((s / sides) * Math.PI * 2, off, high, u))), true, KIND.hat, 0, () => own, on('head'), -1, (i) => (i < 1 ? 0.5 : i === 5 || i === 6 ? 0.7 : 1))
}
/** The dark shield over the brow of the helmet. */
function shield(out: Out, rough: number): void { const K = FACE.k, n = Math.round(18 / rough), dark: Tone = [0.02, 0.022, 0.026]; piece(out, [[1.682, 0.118, 0.131], [1.69, 0.1225, 0.136], [1.708, 0.121, 0.1345], [1.724, 0.1145, 0.1275]].map(([y, rx, rz]) => Array.from({ length: n + 1 }, (_, s): Point => { const t = ((s / n) * 2 - 1) * 1.42; return [-sin(t) * rx * K, FACE.y + (y - FACE.y - 0.006 * (1 - cos(t))) * K, (0.014 - cos(t) * rz) * K] })), false, KIND.lens, 0, () => dark, on('head'), 1, () => 1) }
/** Shirts have a collar that is folded over, kurtas and jackets one that stands: each is a line that goes around the neck, and is open in front. */
function collar(out: Out, look: Look, m: Made, rough: number): void {
  const top = look.top.kind, fat = 1 + 0.1 * max(look.body.build, 0), own = tone(top === 'kurta' ? look.top.second : look.top.color), n = Math.round(26 / rough)
  const line: [number, number][] = top === 'shirt' ? [[0.063, 1.455], [0.0625, 1.49], [0.065, 1.4985], [0.0695, 1.4965], [0.0765, 1.48], [0.085, 1.459], [0.0855, 1.455], [0.082, 1.455]] : top === 'kurta' ? [[0.0645, 1.45], [0.064, 1.486], [0.0665, 1.4905], [0.0705, 1.486], [0.0785, 1.456], [0.0845, 1.443]] : [[0.071, 1.45], [0.069, 1.503], [0.073, 1.5105], [0.079, 1.503], [0.085, 1.445]]
  const rows = line.map(([r, y], i) => {
    const row = Array.from({ length: n + 1 }, (_, s): Point => { const u = (s / n) * 2 - 1, gap = top === 'shirt' ? 0.1 + (i > 3 ? 0.1 * (i - 3) : 0) : 0.1, t = u * (Math.PI - gap), front = soft(-0.2, -1, cos(t)), tip = top === 'shirt' && i > 3 ? 0.02 * soft(0.72, 1, abs(u)) : 0; return [sin(t) * r * fat, y - front * (top === 'jacket' ? 0.014 : 0.022) - tip + 0.011 * sin(t) ** 2, 0.014 + cos(t) * r * 1.03 * fat - (top === 'shirt' ? 0 : 0.004) * front] })
    // A collar that stands begins on the cloth. One that is folded over goes into it, and only its two tips in front lie on it: what would touch it just so, goes in and out.
    if (i > 3) for (let k = 0; k < 3; k++) { const old = row.map((p) => p[1]); row.forEach((p, q) => { const tip = top === 'shirt' ? soft(0.74, 0.84, abs((q / n) * 2 - 1)) : 1; if (!k) { let y = 1.52; while (y > 1.35 && m.worn(p[0], y, p[2]) > 0) y -= 0.002; p[1] = mix(min(p[1], y - 0.007), max(p[1], y + (top === 'shirt' ? 0.005 : 0.002)), tip) } else p[1] = ((old[q - 1] ?? old[q]) + 2 * old[q] + (old[q + 1] ?? old[q])) / 4 }) }
    return row
  })
  piece(out, rows, false, KIND.top, top === 'kurta' ? 1 : 0, () => own, headless, 1, (i) => (i < 2 ? 0.55 : 0.95))
}
/** The edge of the hole for the neck: a soft band that follows the cloth. */
function rim(out: Out, look: Look, m: Made, rough: number): void {
  const n = Math.round(30 / rough), own = tone(look.top.second), bare = look.top.kind !== 'tshirt', r = bare ? 0.0042 : 0.0048
  const path = Array.from({ length: n }, (_, i): Point => { const t = (i / n) * Math.PI * 2; const out_ = (y: number, d: number) => { while (d < 0.2 && m.worn(sin(t) * d, y, 0.014 + cos(t) * d) < 0) d += 0.001; return d }, shut = (y: number, d: number) => m.hole(sin(t) * d, y, 0.014 + cos(t) * d) < 0; let y = 1.53, d = 0.03, d0 = d; for (; y > 1.3; y -= 0.004) { d0 = d; d = out_(y, d); if (shut(y, d)) break } for (let k = 0; k < 8; k++) { const y1 = y + 0.004 - k * 0.0005, d1 = out_(y1, d0); if (shut(y1, d1)) { y = y1; d = d1; break } } return [sin(t) * d, y, 0.014 + cos(t) * d] }), at = (i: number) => path[(i + n) % n]
  for (let k = 0; k < 3; k++) { const old = path.map((p) => [...p]); path.forEach((p, i) => { for (let q = 0; q < 3; q++) p[q] = (old[(i + n - 1) % n][q] + 2 * old[i][q] + old[(i + 1) % n][q]) / 4 }) }
  // Back onto the cloth.
  const e = 0.003; for (const p of path) for (let k = 0; k < 3; k++) { const d = m.worn(p[0], p[1], p[2]) - 0.0012, gx = m.worn(p[0] + e, p[1], p[2]) - m.worn(p[0] - e, p[1], p[2]), gy = m.worn(p[0], p[1] + e, p[2]) - m.worn(p[0], p[1] - e, p[2]), gz = m.worn(p[0], p[1], p[2] + e) - m.worn(p[0], p[1], p[2] - e), l = hypot(gx, gy, gz) || 1; p[0] -= (gx / l) * d; p[1] -= (gy / l) * d; p[2] -= (gz / l) * d }
  piece(out, Array.from({ length: n + 1 }, (_, i): Point[] => { const p = at(i % n), l = hypot(p[0], p[2] - 0.01), ox = p[0] / l, oz = (p[2] - 0.01) / l; return [[0.9, -3.4], [1.25, -1.4], [1.15, 0.2], [0.3, 1.1], [-0.8, 0.6], [-0.8, -1.4]].map(([a, b]) => [p[0] + ox * a * r, p[1] + b * r * 1.3, p[2] + oz * a * r]) }), true, KIND.top, 1, () => own, topWeigh, 1, () => 0.9)
}
/** The cloth of the sari in front: the height, and its two edges in degrees from the front, to the right side positive. */
const DRAPED: [number, number, number][] = [[1.0, 74, -128], [1.04, 69, -122], [1.1, 58, -114], [1.18, 45, -106], [1.26, 28, -91], [1.33, 4, -74], [1.385, -24, -65], [1.415, -42, -65]]
/** Well under that cloth nothing is made, so nothing can come through it. */
const veiled = (x: number, y: number, z: number, more: number) => { if (y < 1.03 || y > 1.37) return false; const phi = (Math.atan2(x, 0.012 - z) * 180) / Math.PI, edge = (k: 1 | 2) => along(y, ...DRAPED.map((row): [number, number] => [row[0], row[k]])); return phi < edge(1) - 9 - 5 * more && phi > edge(2) + 9 + 5 * more }
/**
 * The long cloth of a sari: in front from the right hip up over the left shoulder, and behind down to the knee. Each row is looked for from outside, until it lies on what is under it, with folds that run along the cloth.
 * It goes with the same bones as the blouse and the skirt below it, so that nothing comes through.
 */
function drape(out: Out, look: Look, m: Made, rough: number): void {
  const R = Math.PI / 180, edge = look.bottom.pattern === 'border', own = tone(look.bottom.color), other = tone(look.bottom.second), pleats = 5, n = Math.round(20 / rough), wide = 0.075, /* a wider net of the blouse stands out more between its points */ gap = 0.0065 + 0.0065 * (rough - 1)
  // Across: a narrow border at both edges, and the folds between them.
  const across = [0, wide, wide + 0.012, ...Array.from({ length: n - 1 }, (_, i) => mix(wide + 0.012, 1 - wide - 0.012, (i + 1) / n)), 1 - wide - 0.012, 1 - wide, 1], rows: Point[][] = []
  const fold = (s: number, u: number) => (0.5 + 0.5 * sin(s * Math.PI * 2 * pleats + 1.1 * sin(u * 5))) ** 1.5
  const on_ = (field: Field, phi: number, y: number, off: number, least = 0): [Point, number] => { const c = sin(phi), k = -cos(phi), z0 = 0.012; let q = 0.42; for (let i = 0; i < 26; i++) { const d = field(c * q, y, z0 + k * q) - off; if (d < 0.0006) break; q -= d * 0.92 } q = max(q, least); return [[c * q, y, z0 + k * q], q] }
  // In front it comes out of the waist of the skirt. Here are the height, and the two edges in degrees from the front, to the right side positive.
  const front = DRAPED, back = [[1.41, 220, 243], [1.34, 211, 243], [1.2, 200, 247], [1.05, 194, 249], [0.9, 192, 247], [0.72, 190, 243], [0.52, 188, 239]]
  const line = (list: number[][], count: number, each: (y: number, a: number, b: number, t: number) => void) => { for (let i = 0; i < count; i++) { const t = (i / (count - 1)) * (list.length - 1), p = [0, 1, 2].map((k) => through(t, list.map((row, q): [number, number] => [q, row[k]]))); each(p[0], p[1], p[2], i / (count - 1)) } }
  line(front, Math.round(15 / rough) + 2, (y, a, b, t) => rows.push(across.map((s) => on_(m.wrapped, mix(a, b, s) * R, y, mix(0.0065, gap, soft(1.08, 1.2, y)) + mix(0.001, 0.0085, soft(0, 0.5, t)) * fold(s, t))[0])))
  // Over the shoulder, from above.
  for (const z of rough > 1.5 ? [-0.03, 0.015, 0.06] : [-0.045, -0.02, 0.01, 0.04, 0.065]) rows.push(across.map((s): Point => { const x = -mix(0.078, 0.136, s), off = gap + 0.0085 * fold(s, 1); let y = 1.62; for (let i = 0; i < 26; i++) { const d = m.wrapped(x, y, z) - off; if (d < 0.0006) break; y -= d * 0.9 } return [x, y, z] }))
  const hangs = across.map(() => 0); line(back, Math.round(17 / rough) + 2, (y, a, b, t) => rows.push(across.map((s, i) => { const [p, q] = on_(m.draped, mix(a, b, s) * R, y, mix(0.0065, gap, soft(1.05, 1.15, y)) + 0.009 * fold(s, 1 + t), y < 1.02 ? hangs[i] - 0.0015 : 0); hangs[i] = q; return p })))
  // Cloth has no corners.
  for (let k = 0; k < 2; k++) { const old = rows.map((row) => row.map((p) => [...p])); for (let i = 1; i < rows.length - 1; i++) rows[i].forEach((p, s) => { for (let q = 0; q < 3; q++) p[q] = (old[i - 1][s][q] + 2 * old[i][s][q] + old[i + 1][s][q]) / 4 }) }
  const hem = (i: number, s: number) => (edge && (s < 2 || s > across.length - 3 || i > rows.length - 2 - 1 / rough) ? 1 : 0), weigh: Weigh = (x, y, z, put) => { const k = soft(1.09, 1.0, y); if (k) skirtWeigh(x, y, z, (b, w) => put(b, w * k)); if (k < 1) bodice(x, y, z, (b, w) => put(b, w * (1 - k))) }
  piece(out, rows, false, m.skirt ? KIND.bottom : KIND.matte, hem, (i, s) => (hem(i, s) ? other : own), weigh, -1, (_i, s) => 0.72 + 0.28 * fold(across[s], 1))
}
/** The edge of the hole for the arm, when there are no sleeves: over the shoulder, down in front, under the arm and up behind. */
function armhole(out: Out, look: Look, m: Made, rough: number): void {
  const n = Math.round(11 / rough), at = (i: number, way: 1 | -1): Point | null => { const t = ((i / n) * 2 - 1) * 1.45, x = 0.181 - cos(t) * (ARMHOLE + 0.001), y = 1.362 - (sin(t) * (ARMHOLE + 0.001)) / 0.72; let z = way * 0.24; while (z * way > -0.1 && m.worn(x, y, z) > 0) z -= way * 0.0025; return z * way > -0.1 ? [x, y, z] : null }
  const list = Array.from({ length: n + 1 }, (_, i) => i), path = [...list.map((i) => at(i, -1)), ...list.reverse().map((i) => at(i, 1))].filter((p) => !!p); if (path.length > 5) wire(out, path, 0.0054, 6, true, KIND.matte, tone(look.top.second), bodice, 0.85)
}
/** The straps of the bag: from the shoulder down the chest, and under the arm back to the bag, close to the clothes. */
function straps(out: Out, look: Look, m: Made, rough: number): void {
  const way: Point[] = [[0.068, 1.4, 0.125], [0.07, 1.46, 0.085], [0.073, 1.49, 0.03], [0.077, 1.455, -0.04], [0.083, 1.38, -0.1], [0.09, 1.31, -0.13], [0.105, 1.23, -0.13], [0.135, 1.16, -0.105], [0.168, 1.115, -0.04], [0.165, 1.095, 0.04], [0.13, 1.08, 0.13]], steps = rough > 1.5 ? 2 : 3, path: Point[] = [], /* beside the hood, not in it */ aside = look.top.kind === 'hoodie' ? 0.034 : 0, own = tone(look.bag.color).map((v) => v * 0.72) as Tone, e = 0.004
  for (const p of way.slice(0, 7)) p[0] += aside * soft(1.2, 1.38, p[1])
  const slope = (p: Point): Point => { const g: Point = [m.under(p[0] + e, p[1], p[2]) - m.under(p[0] - e, p[1], p[2]), m.under(p[0], p[1] + e, p[2]) - m.under(p[0], p[1] - e, p[2]), m.under(p[0], p[1], p[2] + e) - m.under(p[0], p[1], p[2] - e)], l = hypot(...g) || 1; return [g[0] / l, g[1] / l, g[2] / l] }
  for (let i = 0; i < way.length - 1; i++) for (let k = 0; k < steps; k++) { const t = k / steps, a = way[max(i - 1, 0)], b = way[i], c = way[i + 1], d = way[min(i + 2, way.length - 1)], p = b.map((v, q) => 0.5 * (2 * v + (c[q] - a[q]) * t + (2 * a[q] - 5 * v + 4 * c[q] - d[q]) * t * t + (3 * v - a[q] - 3 * c[q] + d[q]) * t * t * t)) as Point; for (let r = 0; r < 3; r++) { const g = slope(p), f = m.under(p[0], p[1], p[2]) - 0.003; for (let q = 0; q < 3; q++) p[q] -= g[q] * f } path.push(p) }
  const rows = path.map((p, i): Point[] => { const a = path[max(i - 1, 0)], b = path[min(i + 1, path.length - 1)], n = slope(p), t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [t[1] * n[2] - t[2] * n[1], t[2] * n[0] - t[0] * n[2], t[0] * n[1] - t[1] * n[0]], l = hypot(v[0], v[1], v[2]) || 1, u = i / steps, wide = mix(0.0235, 0.0105, soft(6.2, 7, u)), high = mix(0.0075, 0.003, soft(6.2, 7, u)); return [[-1, -0.6], [-1, 0.35], [-0.82, 1], [0.82, 1], [1, 0.35], [1, -0.6]].map(([x, y]) => p.map((c, q) => c + (v[q] / l) * x * wide + n[q] * y * high) as Point) })
  // They belong to the chest: an arm that goes up does not take them along.
  piece(out, rows, true, KIND.strap, 0, () => own, (x, y, _z, put) => trunkWeigh(x, y, put, 1, 0.05), 1, () => 0.9)
}
function glasses(out: Out, look: Look, m: Made): void {
  const kind = look.face.glasses; if (kind === 'none') return; const K = m.K, colour: Tone = kind === 'round' ? [0.16, 0.1, 0.04] : [0.012, 0.011, 0.012], put = (x: number, y: number, z: number): [number, number, number] => [x * K, FACE.y + (y - FACE.y) * K, z * K], n = 20, z0 = (x: number) => -0.1075 + 0.011 * max(abs(x) - 0.02, 0) / 0.03, head = on('head')
  for (const s of [-1, 1]) {
    const rim: [number, number, number][] = [], power = kind === 'round' ? 2 : 3.6, rx = kind === 'round' ? 0.0205 : 0.0245, ry = kind === 'round' ? 0.0195 : 0.0175
    for (let i = 0; i < n; i++) { const t = (i / n) * Math.PI * 2, c = cos(t), k = sin(t), l = (abs(c) ** power + abs(k) ** power) ** (-1 / power), x = s * (0.0335 + c * l * rx * s), y = 1.6355 + k * l * ry - (kind === 'round' ? 0 : 0.001); rim.push(put(x, y, z0(x))) }
    wire(out, rim, kind === 'sun' ? 0.0021 : 0.0016, 5, true, KIND.frame, colour, head); wire(out, [put(s * 0.0565, 1.64, -0.0945), put(s * 0.0735, 1.6415, -0.078), put(s * 0.082, 1.6415, 0.006), put(s * 0.083, 1.63, 0.026)], 0.0018, 5, false, KIND.frame, colour, head)
    if (kind === 'sun') { const first = out.pos.length / 3, mid = put(s * 0.0335, 1.6355, -0.1055); for (const p of [mid, ...rim]) { out.pos.push(p[0], p[1], p[2]); const nx = s * 0.25, l = hypot(nx, 1); out.nor.push(nx / l, 0, -1 / l); out.col.push(0.012, 0.014, 0.018); out.stuff.push(KIND.lens, 255, 0, 0); out.bones.push(B.head, 0, 0, 0); out.weights.push(1, 0, 0, 0) } for (let i = 0; i < n; i++) { const a = first + 1 + i, b = first + 1 + ((i + 1) % n); out.index.push(...(s > 0 ? [first, b, a] : [first, b, a])) } }
  }
  wire(out, [put(-0.0115, 1.641, -0.1078), put(0, 1.6435, -0.1105), put(0.0115, 1.641, -0.1078)], 0.0017, 5, false, KIND.frame, colour, head)
}

export interface Shape {
  position: Float32Array; normal: Float32Array; /** With the patterns, the shade in corners and folds, and all that can be seen so roughly. */ color: Float32Array; skinIndex: Uint16Array; skinWeight: Float32Array; index: Uint32Array
  /** For each point: what it is made of (KIND), its shade, how much it has of the second colour, and if it belongs to an arm. */
  stuff: Uint8Array
}
/** The whole person as one body: place, normal, colour and the joints that move each point. It takes a third of a second: shape.worker.ts does it aside. `rough`: with 1.5 the net is so much wider, for people whom one seldom sees from near. */
export function personShape(rough = 1, look: Look = PLAIN): Shape {
  const m = bodyOf(look), paint = painter(look, m), out: Out = { pos: [], nor: [], col: [], stuff: [], bones: [], weights: [], index: [] }, { K } = m, shoes = look.shoes.kind, top = look.top.kind, style = look.hair.style, beard = look.face.beard, hat = look.hat.kind, fat = 0.06 * max(look.body.build, 0), covered = m.hem + 0.05, thick = top === 'hoodie' ? 0.007 : top === 'jacket' ? 0.01 : 0, bare = top === 'vest' || top === 'none' || top === 'sari'
  const parts: Part[] = [], wide = 0.25 + fat, deep = 0.2 + fat * 1.3, lap = 0.026 * rough, face = (y: number) => FACE.y + (y - FACE.y) * K
  // In a wider net the cells reach deeper: there less is left out. What no one can see inside a hat is not made.
  const wider = min(rough, 1.65), top_ = { none: 9, straw: 1.725, cap: 1.727, helmet: 1.727, turban: 1.745, beanie: 1.73 }[hat], hidden = (y: number, z: number) => m.up(y) > top_ + 0.012 * (wider - 1) - (hat === 'cap' ? 0.18 : hat === 'turban' ? 0.42 : hat === 'beanie' ? 0.2 : 0) * z / K
  const trunkOnly = (x: number, y: number) => abs(x) < seamAt(y) + (y < PIT ? 1 : y < PIT + lap ? 0.045 + fat * 1.1 : lap)
  // The trunk, and the sleeves beside it: the same soft body, in two nets that meet where the sleeve is sewn on.
  if (!bares(look)) parts.push({ field: m.upper, hem: m.hem, from: [-wide, 0, -deep], to: [wide, 1.55, deep], cell: 0.0198, most: bare ? 1.25 : undefined, kind: KIND.top, weigh: top === 'kurta' ? trunkWeighs : bodice, keep: top === 'sari' ? (x, y, z) => trunkOnly(x, y) && !veiled(x, y, z, wider) : trunkOnly })
  if (m.sleeveEnd) parts.push({ field: (x, y, z) => m.upper(x, y, z, 1), twin: true, arm: true, hem: -m.sleeveEnd, from: [-0.1, 0, -0.14 - fat], to: [0.09, 0.08, 0.12 + fat], cell: 0.0182, kind: KIND.top, weigh: sleeved, keep: (x, y, z) => (y < PIT + lap || x > seamAt(y) - lap) && !(top === 'sari' && x < seamAt(y) - 0.012 && veiled(-x, y, z, wider)) })
  if (bare) parts.push({ field: m.chest, from: [-wide, top === 'vest' ? 1.2 : 0.94, -deep], to: [wide, 1.53, deep], cell: top === 'sari' ? 0.0215 : 0.0195, most: bares(look) ? undefined : 1.25, kind: KIND.skin, weigh: bodice, keep: (x, y, z) => trunkOnly(x, y) && hypot(x, z - 0.02) > 0.045 && !(top === 'sari' && veiled(x, y, z, wider)) && (bares(look) || y < m.hem + 0.02 || m.upper(x, y, z) > -0.012) })
  const under = (y: number) => top === 'none' || top === 'sari' || y < covered
  parts.push({ field: m.lower, hem: m.low, from: m.skirt ? [-0.33, 0, -0.27] : [-0.22 - fat, 0, -0.17 - fat], to: m.skirt ? [0.33, 1.03, 0.27] : [0.22 + fat, 1.0, 0.2 + fat], cell: m.skirt ? (m.low < 0.2 ? 0.0235 : 0.0205) : 0.0192, most: m.skirt ? 1.6 : undefined, kind: KIND.bottom, weigh: m.skirt ? skirtWeigh : legWeigh, keep: (_x, y) => under(y) })
  // Bare legs, as far as one can see them.
  if (m.low > 0.09) { const upTo = m.low + (m.skirt ? 0.14 : 0.06), from = shoes === 'boots' ? 0.15 : 0.085; parts.push({ field: (x, y, z) => m.leg(abs(x), y, z), twin: true, from: [0.0, from, -0.1], to: [0.19, upTo, 0.11], cell: 0.0155, kind: KIND.skin, weigh: legWeigh }) }
  parts.push({ field: m.head, from: [-0.105, 1.42, -0.125], to: [0.105, 1.775, 0.13], cell: 0.0091, most: 1.6, kind: KIND.skin, weigh: headWeigh, keep: style === 'bald' ? undefined : (x, y, z) => m.up(y) < m.line(x / K, z / K) + 0.018 + 0.012 * wider })
  // A fine net for the eyes, so that they are there even without the paint.
  parts.push({ field: (x, y, z) => { const a = abs(x) / K, q = m.up(y), dx = (a - 0.0322) / EYE.wide, d = m.head(x, y, z); return max(d - 0.0007, -d - 0.004, abs(q - 1.6378 - 0.0008 * dx) - EYE.high * (1 - dx * dx * 0.92), (abs(dx) - 1) * EYE.wide) }, twin: true, from: [0.013, face(1.6295), -0.105], to: [0.055, face(1.6465), -0.055], cell: 0.0034, most: 1.45, kind: KIND.eye, weigh: on('head'), keep: (x, y, z) => m.head(x, y, z) > -0.0032 })
  if (style !== 'bald') { const big = style === 'afro' ? 0.17 : 0.125, low = style === 'braid' ? 1.19 : style === 'long' ? 1.3 : style === 'ponytail' ? 1.45 : 1.53, falls: Weigh = (_x, y, _z, put) => { const c = soft(1.56, 1.42, y); put(B.head, 1 - c); put(B.chest, c) }; parts.push({ field: m.hair, from: [-big, face(low), -big - 0.01], to: [big, face(style === 'afro' ? 1.85 : 1.79), 0.19], cell: style === 'afro' ? 0.0155 : 0.0126, most: 1.65, kind: KIND.hair, weigh: low < 1.5 ? falls : on('head'), keep: (x, y, z) => !hidden(y, z) && m.skull(x / K, m.up(y), z / K) > -0.0075 * wider }) }
  if (beard !== 'none' && beard !== 'stubble') parts.push({ field: m.beard, from: [-0.09, face(1.48), -0.125], to: [0.09, face(1.65), 0.01], cell: beard === 'moustache' ? 0.0052 : 0.0085, most: 1.4, kind: KIND.hair, weigh: on('head'), keep: (x, y, z) => m.face(x / K, m.up(y), z / K) > -0.0035 * min(wider, 1.4) })
  if (hat !== 'none' && hat !== 'straw' && hat !== 'beanie') parts.push({ field: m.cover, from: [-0.14, face(hat === 'helmet' ? 1.55 : 1.64), -0.15], to: [0.14, face(1.81), 0.16], cell: hat === 'cap' ? 0.0106 : 0.0136, most: 1.3, kind: KIND.hat, weigh: on('head'), keep: (x, y, z) => m.skull(x / K, m.up(y), z / K) > 0.0045 })
  parts.push({ field: m.arm, twin: true, arm: true, from: [-0.1, -WRIST - 0.002, -0.08], to: [0.075, m.armStart < 0 ? 0.08 : -m.armStart, 0.08], cell: 0.0152, kind: KIND.skin, weigh: armed, keep: (x, y) => m.armStart > 0 || y < PIT + lap || x > seamAt(y) - lap })
  parts.push({ field: m.arm, twin: true, arm: true, from: [-0.06, -WRIST - 0.2, -0.07], to: [0.04, -WRIST + 0.014, 0.06], cell: 0.0083, most: 1.5, kind: KIND.skin, weigh: handWeigh })
  if (shoes === 'shoes' || shoes === 'boots') parts.push({ field: m.shoe, twin: true, from: [0.02, 0, -0.23], to: [0.16, shoes === 'boots' ? 0.2 : 0.14, 0.12], cell: 0.0136, kind: KIND.shoe, weigh: footWeigh, keep: (_x, y) => y > 0.018 && y < (m.low < 0.1 && !m.skirt ? 0.082 : 0.3) })
  else parts.push({ field: m.foot, twin: true, from: [0.025, -0.004, -0.21], to: [0.16, 0.13, 0.075], cell: 0.0102, most: 1.5, kind: KIND.skin, weigh: footWeigh, keep: (_x, y) => y < 0.115 })
  if (shoes === 'sandals') parts.push({ field: m.thong, twin: true, from: [0.025, 0.0, -0.15], to: [0.16, 0.1, 0.08], cell: 0.0088, most: 1.25, kind: KIND.shoe, weigh: footWeigh, keep: (x, y, z) => m.foot(x, y, z) > -0.002 })
  if (shoes !== 'barefoot') parts.push({ field: m.sole, twin: true, from: [0.02, -0.01, -0.24], to: [0.17, 0.05, 0.13], cell: 0.0148, most: 1.3, kind: KIND.sole, weigh: footWeigh, keep: (x, y, z) => m.sole(x, y, z) > -0.015 })
  if (m.bag) parts.push({ field: m.pack, from: [-0.18, 1, 0.09], to: [0.18, 1.48, 0.35], cell: 0.0215, kind: KIND.bag, weigh: on('chest'), keep: (x, y, z) => m.under(x, y, z) > -0.02 })
  for (const part of parts) { const p0 = out.pos.length / 3, i0 = out.index.length; net(part, rough, m.whole, paint, out); if (part.twin) mirror(out, p0, i0) }
  { const p0 = out.pos.length / 3, i0 = out.index.length
    if (shoes === 'shoes' || shoes === 'boots') { const white: Tone = shoes === 'boots' ? [0.1, 0.06, 0.035] : tone(look.shoes.sole); for (let i = 0; i < (shoes === 'boots' ? 6 : 4); i++) { const shaft = i > 3, z = shaft ? -0.03 - 0.002 * (i - 4) : -0.078 + i * 0.0145, y0 = shaft ? 0.122 + (i - 4) * 0.024 : 0.0, path: [number, number, number][] = []; for (let s = 0; s <= 6; s++) { const x = HIP_X + 0.005 + (s / 6 - 0.5) * 0.034; if (shaft) { let zz = -0.07; while (zz < 0 && m.shoe(x, y0, zz) > 0) zz += 0.002; path.push([x, y0, zz - 0.0005]) } else { let y = 0.13; while (y > 0.02 && m.shoe(x, y, z + (s / 6 - 0.5) * 0.006) > 0) y -= 0.002; path.push([x, y + 0.0012, z + (s / 6 - 0.5) * 0.006]) } } wire(out, path, 0.0021, 4, false, KIND.frame, white, footWeigh, 0.85) } mirror(out, p0, i0) }
    if (top === 'hoodie') for (const s of [-1, 1]) { const path: [number, number, number][] = []; for (let i = 0; i < 6; i++) { const y = 1.435 - i * 0.03, x = s * (0.03 + 0.003 * i); let z = -0.2; while (z < 0 && m.upper(x, y, z) > 0.001) z += 0.002; path.push([x, y, z]) } wire(out, path, 0.0027, 5, false, KIND.frame, tone(look.top.second), on('chest'), 0.85) }
    if (top === 'shirt' || top === 'kurta' || top === 'jacket') collar(out, look, m, min(rough, 2)); if (top === 'tshirt' || bare && !bares(look)) rim(out, look, m, min(rough, 2)); if (top === 'sari') drape(out, look, m, min(rough, 2)); if (bare && !bares(look) && !m.sleeveEnd) { const p2 = out.pos.length / 3, i2 = out.index.length; armhole(out, look, m, min(rough, 1.6)); mirror(out, p2, i2) } if (m.bag) { const p1 = out.pos.length / 3, i1 = out.index.length; straps(out, look, m, rough); mirror(out, p1, i1); wire(out, Array.from({ length: 7 }, (_, i): Point => { const t = (i / 6) * Math.PI, x = cos(t) * 0.032, z = 0.155 + thick; return [x, 1.418 + sin(t) * 0.03, z] }), 0.0052, 5, false, KIND.strap, tone(look.bag.color).map((v) => v * 0.72) as Tone, on('chest')) }
    if (hat === 'helmet') shield(out, min(rough, 2)); if (hat === 'cap') visor(out, look, min(rough, 2)); if (hat === 'straw') straw(out, look, min(rough, 1.8)); if (hat === 'beanie') beanie(out, look, min(rough, 2)); glasses(out, look, m) }
  return { position: new Float32Array(out.pos), normal: new Float32Array(out.nor), color: new Float32Array(out.col), skinIndex: new Uint16Array(out.bones), skinWeight: new Float32Array(out.weights), index: new Uint32Array(out.index), stuff: new Uint8Array(out.stuff) }
}
const armed: Weigh = (x, y, z, put) => (armOf(abs(x), y)[0] > 0.2 ? down(x, armOf(abs(x), y)[0], 1, put) : sleeved(x, y, z, put))
/** A long kurta goes over from the trunk to the two legs without an edge. */
const trunkWeighs: Weigh = (x, y, z, put) => { const k = soft(1.0, 0.86, y); if (!k) return bodice(x, y, z, put); skirtWeigh(x, y, z, (b, w) => put(b, w * k)); bodice(x, y, z, (b, w) => put(b, w * (1 - k))) }
const headless: Weigh = (_x, y, _z, put) => { const n = soft(1.44, 1.52, y) * 0.55; put(B.neck, n); put(B.chest, 1 - n) }
/** The left side out of the right one. */
function mirror(out: Out, p0: number, i0: number): void {
  const p1 = out.pos.length / 3, i1 = out.index.length
  for (let p = p0; p < p1; p++) { const a = p * 3, b = p * 4; out.pos.push(-out.pos[a], out.pos[a + 1], out.pos[a + 2]); out.nor.push(-out.nor[a], out.nor[a + 1], out.nor[a + 2]); out.col.push(out.col[a], out.col[a + 1], out.col[a + 2]); for (let q = 0; q < 4; q++) { out.bones.push(TWIN[out.bones[b + q]]); out.weights.push(out.weights[b + q]); out.stuff.push(out.stuff[b + q]) } }
  for (let i = i0; i < i1; i += 3) out.index.push(out.index[i] - p0 + p1, out.index[i + 2] - p0 + p1, out.index[i + 1] - p0 + p1)
}
