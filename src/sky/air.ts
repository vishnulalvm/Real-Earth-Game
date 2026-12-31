/**
 * The colours of the air, worked out from how air, dust and ozone scatter the light of the sun: so noon, a low sun and the blue hour come out right by themselves.
 * The result is a small table, by height above the horizon and by the angle to the sun. The shader and the haze of the land both read from it, so they always agree.
 */
import { along, clamp01, degreesUp, mix, type SkyNumbers } from './numbers'

export type RGB = [number, number, number]
/** Columns: 0 towards the sun .. 1 away from it. Rows: 0 horizon .. 1 above us, closer together near the horizon. */
export const WIDE = 24, HIGH = 48
const R = 6360, TOP = 6440, RAY: RGB = [5.802e-3, 13.558e-3, 33.1e-3], MIE = 3.0e-3, MIE_LOSS = 3.4e-3, OZONE: RGB = [0.65e-3, 1.881e-3, 0.085e-3]
const STEPS = 18, HN = 24, MN = 256

/* light of the sun that comes through the air, by height and by the cosine of its angle: worked out once */
let through: Float32Array | null = null
function makeThrough(): Float32Array {
  const out = new Float32Array(HN * MN * 3)
  for (let i = 0; i < HN; i++) for (let j = 0; j < MN; j++) {
    const r = R + (TOP - R) * (i / (HN - 1)) ** 2 + 0.01, m = -0.2 + (1.2 * j) / (MN - 1), low = r * r * (1 - m * m), end = -r * m + Math.sqrt(Math.max(0, TOP * TOP - low)), near = m < 0 ? Math.sqrt(low) - R : 1
    let a = 0, b = 0, c = 0, before = 0
    for (let s = 1; s <= 24; s++) { const t = end * (s / 24) ** 1.6, mid = (t + before) / 2, dt = t - before, h = Math.max(0, Math.sqrt(r * r + mid * mid + 2 * r * m * mid) - R); before = t; a += Math.exp(-h / 8) * dt; b += Math.exp(-h / 1.2) * dt; c += Math.max(0, 1 - Math.abs(h - 25) / 15) * dt }
    // the Earth is in the way, with a soft edge
    const open = m < 0 ? clamp01((near + 8) / 16) : 1
    for (let k = 0; k < 3; k++) out[(i * MN + j) * 3 + k] = open * Math.exp(-(RAY[k]! * a + MIE_LOSS * b + OZONE[k]! * c))
  }
  return out
}
function sunlight(h: number, m: number, out: RGB): void {
  const t = (through ??= makeThrough()), y = Math.sqrt(clamp01(h / (TOP - R))) * (HN - 1), x = clamp01((m + 0.2) / 1.2) * (MN - 1), i = Math.min(HN - 2, y | 0), j = Math.min(MN - 2, x | 0), v = y - i, u = x - j, p = (i * MN + j) * 3, q = p + MN * 3
  for (let k = 0; k < 3; k++) out[k] = (t[p + k]! * (1 - u) + t[p + 3 + k]! * u) * (1 - v) + (t[q + k]! * (1 - u) + t[q + 3 + k]! * u) * v
}
/** The colour of the sun's light at a height in kilometres. */
export function sunColour(up: number, km = 0.3): RGB { const c: RGB = [0, 0, 0]; sunlight(km, up, c); return c }

/** How bright the middle of the sky shall be on the screen, by the height of the sun: like an eye that gets used to it. */
const BRIGHT = [[-16, 0.0], [-9, 0.03], [-5, 0.1], [-2, 0.2], [1, 0.34], [8, 0.5], [25, 0.6], [60, 0.6]] as const
/** The clear sky for one height of the sun. About one millisecond. */
export function clearAir(up: number, base = new Float32Array(WIDE * HIGH * 3)): Float32Array {
  const s: RGB = [0, 0, 0], r0 = R + 0.3, flat = Math.sqrt(Math.max(0, 1 - up * up)), T = new Float64Array(STEPS * 6); let sum = 0, weight = 0
  for (let j = 0; j < HIGH; j++) {
    const el = (j / (HIGH - 1)) ** 2 * (Math.PI / 2) + 0.004, sin = Math.sin(el), cos = Math.cos(el), end = -r0 * sin + Math.sqrt(r0 * r0 * sin * sin + TOP * TOP - r0 * r0)
    let a = 0, b = 0, c = 0, before = 0
    for (let i = 0; i < STEPS; i++) {
      const t = end * ((i + 1) / STEPS) ** 2, dt = t - before, mid = (t + before) / 2, r = Math.sqrt(r0 * r0 + mid * mid + 2 * r0 * mid * sin), h = r - R, ray = Math.exp(-h / 8) * dt, mie = Math.exp(-h / 1.2) * dt, oz = Math.max(0, 1 - Math.abs(h - 25) / 15) * dt
      before = t; T[i * 6] = mid; T[i * 6 + 1] = r; T[i * 6 + 2] = mie
      for (let k = 0; k < 3; k++) T[i * 6 + 3 + k] = Math.exp(-(RAY[k]! * (a + ray / 2) + MIE_LOSS * (b + mie / 2) + OZONE[k]! * (c + oz / 2)))
      a += ray; b += mie; c += oz
    }
    for (let i = 0; i < WIDE; i++) {
      const near = Math.cos((i / (WIDE - 1)) * Math.PI) * cos * flat + sin * up, PR = 0.0597 * (1 + near * near), g = 0.76, PM = (0.1194 * (1 - g * g) * (1 + near * near)) / ((2 + g * g) * (1 + g * g - 2 * g * near) ** 1.5), p = (j * WIDE + i) * 3
      let [x, y, z, was] = [0, 0, 0, 0]
      for (let q = 0; q < STEPS; q++) {
        const o = q * 6, mid = T[o]!, r = T[o + 1]!, mie = T[o + 2]!, m = (r0 * up + mid * near) / r, h = r - R, dt = end * ((q + 1) / STEPS) ** 2 - was, ray = Math.exp(-h / 8) * dt; was += dt; sunlight(h, m, s)
        // light that was scattered more than once comes from everywhere: here simply a part of what reaches this height
        const soft = 0.052 * clamp01((m + 0.12) / 0.3)
        x += T[o + 3]! * (s[0] * (RAY[0] * ray * PR + MIE * mie * PM) + soft * (0.45 + 0.55 * s[0]) * (RAY[0] * ray + MIE * mie))
        y += T[o + 4]! * (s[1] * (RAY[1] * ray * PR + MIE * mie * PM) + soft * (0.65 + 0.35 * s[1]) * (RAY[1] * ray + MIE * mie))
        z += T[o + 5]! * (s[2] * (RAY[2] * ray * PR + MIE * mie * PM) + soft * (RAY[2] * ray + MIE * mie))
      }
      base[p] = x; base[p + 1] = y; base[p + 2] = z; const w = cos * (j / HIGH); sum += (0.25 * x + 0.6 * y + 0.15 * z) * w; weight += w
    }
  }
  const gain = -Math.log(1 - along(BRIGHT, degreesUp(up)) * 0.8) / Math.max(sum / weight, 1e-7)
  for (let p = 0; p < base.length; p += 3) {
    const r = 1 - Math.exp(-base[p]! * gain), g = 1 - Math.exp(-base[p + 1]! * gain), b = 1 - Math.exp(-base[p + 2]! * gain), l = 0.25 * r + 0.6 * g + 0.15 * b
    // what is bright gets pale on the way to the screen: a part of its colour comes back here
    base[p] = Math.max(0, l + (r - l) * 1.3); base[p + 1] = Math.max(0, l + (g - l) * 1.3); base[p + 2] = Math.max(0, l + (b - l) * 1.3)
  }
  return base
}

const NIGHT_TOP: RGB = [0.0035, 0.0062, 0.0155], NIGHT_LOW: RGB = [0.0115, 0.0175, 0.031]
export interface Dressed { /** Red, green, blue of the table, as they go to the screen (linear). */ table: Float32Array; /** The mean colour of the sky: the colour of its light. */ mean: RGB }
/** Puts the weather over the clear sky: grey under clouds, pale in mist, night when the sun is gone. `moon` 0..1 brightens the night. `space` 0..1: seen from above the air. */
export function dress(base: Float32Array, up: number, n: SkyNumbers, moon: number, space: number, out: Dressed): void {
  const deg = degreesUp(up), day = along([[-14, 0.013 + 0.02 * moon], [-8, 0.03 + 0.012 * moon], [-4, 0.1], [0, 0.24], [6, 0.4], [25, 0.56], [60, 0.6]], deg), night = 1 + 1.3 * moon, mean: RGB = [0, 0, 0]; let weight = 0
  const pale = Math.max(n.mist * 0.92, n.hot * 0.35), cloudy = n.grey * 0.97, dim = 1 - n.dark, warm = clamp01(1 - Math.abs(deg - 1) / 9) * (1 - 0.7 * n.grey)
  for (let j = 0; j < HIGH; j++) {
    const h = j / (HIGH - 1), low = (1 - h) ** 2.2, see = 1 - space * mix(0.55, 0.985, Math.min(1, h * 3))
    for (let i = 0; i < WIDE; i++) {
      const p = (j * WIDE + i) * 3, side = i / (WIDE - 1)
      for (let k = 0; k < 3; k++) {
        const dark = mix(NIGHT_TOP[k]!, NIGHT_LOW[k]!, low) * night, cool = k === 0 ? 0.93 : k === 1 ? 0.985 : 1.06, dusty = k === 0 ? 1.1 : k === 1 ? 0.98 : 0.8
        let c = base[p + k]! + dark
        // under a closed layer the sky is a little brighter above us than at its edge
        c = mix(c, day * dim * cool * (0.86 + 0.2 * h), cloudy)
        // in mist the light comes from everywhere, a bit more from where the sun stands
        c = mix(c, day * dim * 1.12 * (n.hot > n.mist ? dusty : mix(1.02 - 0.02 * k, k === 0 ? 1.18 : k === 1 ? 1 : 0.86, warm * (1 - 0.6 * side))) * (1.04 - 0.1 * side), pale * mix(1, 0.72, h))
        c = out.table[p + k] = c * see; mean[k] += c * (0.3 + h)
      }
      weight += 0.3 + h
    }
  }
  out.mean = [mean[0] / weight, mean[1] / weight, mean[2] / weight]
}
/** The colour of the sky in a direction. `side`: 0 towards the sun .. 1 away from it, `h`: height above the horizon in radians. */
export function readAir(table: Float32Array, side: number, h: number, out: RGB = [0, 0, 0]): RGB {
  const x = clamp01(side) * (WIDE - 1), y = Math.sqrt(clamp01(h / (Math.PI / 2))) * (HIGH - 1), i = Math.min(WIDE - 2, x | 0), j = Math.min(HIGH - 2, y | 0), u = x - i, v = y - j, p = (j * WIDE + i) * 3, q = p + WIDE * 3
  for (let k = 0; k < 3; k++) out[k] = (table[p + k]! * (1 - u) + table[p + 3 + k]! * u) * (1 - v) + (table[q + k]! * (1 - u) + table[q + 3 + k]! * u) * v
  return out
}
