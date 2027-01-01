/** One small picture of chance, made once, that repeats without a seam. Reading it is much cheaper than calculating noise for every point, and its smaller copies fade fine grain far away by themselves. */
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat } from 'three'
import { given } from '../visit/given'

export const NOISE_SIZE = 512
/** The same numbers in every visit: the ground of a place must not change. */
const chance = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }

/** Adds soft noise with `cells` cells along the side. */
function add(out: Float32Array, n: number, cells: number, part: number, next: () => number): void {
  const grid = Float32Array.from({ length: cells * cells }, next), step = cells / n
  for (let y = 0; y < n; y++) {
    const v = y * step, j = Math.floor(v), fy = v - j, sy = fy * fy * (3 - 2 * fy), a = j * cells, b = ((j + 1) % cells) * cells
    for (let x = 0; x < n; x++) {
      const u = x * step, i = Math.floor(u), k = i + 1 === cells ? 0 : i + 1, fx = u - i, sx = fx * fx * (3 - 2 * fx)
      const p = grid[a + i] + (grid[a + k] - grid[a + i]) * sx, q = grid[b + i] + (grid[b + k] - grid[b + i]) * sx
      out[y * n + x] += part * (p + (q - p) * sy)
    }
  }
}
/** Blades of grass seen from above: thousands of short bent strokes, dark at the root and light at the tip, the later ones over the earlier. */
function blades(n: number, next: () => number): Float32Array {
  const out = new Float32Array(n * n); add(out, n, 32, 0.16, next)
  for (let k = 0; k < (n * n) / 40; k++) {
    let x = next() * n, y = next() * n, turn = next() * 6.283; const long = 12 + next() * 24, bend = (next() - 0.5) * 0.09, light = 0.4 + 0.6 * next()
    for (let s = 0; s < long; s++) {
      const up = s / long, v = light * (0.45 + 0.55 * up); x += Math.cos(turn); y += Math.sin(turn); turn += bend
      const i = ((x | 0) + n) % n, j = ((y | 0) + n) % n; out[j * n + i] = v
      if (up < 0.6) out[j * n + ((i + 1) % n)] = v * 0.86
    }
  }
  return out
}
/** Distance to the nearest and to the second nearest of points strewn over cells. */
function stones(n: number, cells: number, next: () => number): { near: Float32Array; edge: Float32Array; which: Float32Array } {
  const px = Float32Array.from({ length: cells * cells }, next), py = Float32Array.from({ length: cells * cells }, next), id = Float32Array.from({ length: cells * cells }, next)
  const near = new Float32Array(n * n), edge = new Float32Array(n * n), which = new Float32Array(n * n), step = cells / n
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x * step, v = y * step, i = Math.floor(u), j = Math.floor(v); let a = 9, b = 9, who = 0
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const c = ((j + dj + cells) % cells) * cells + ((i + di + cells) % cells), dx = i + di + px[c] - u, dy = j + dj + py[c] - v, d = dx * dx + dy * dy
      if (d < a) { b = a; a = d; who = id[c] } else if (d < b) b = d
    }
    const k = y * n + x; near[k] = Math.sqrt(a); edge[k] = Math.sqrt(b) - near[k]; which[k] = who
  }
  return { near, edge, which }
}
/** Brings a layer to the middle 0.5, so that its smallest copy changes no colour, with an even strength. */
function even(a: Float32Array, spread: number): Float32Array {
  let sum = 0, square = 0; for (const v of a) { sum += v; square += v * v }
  const mean = sum / a.length, k = spread / Math.sqrt(square / a.length - mean * mean)
  for (let i = 0; i < a.length; i++) a[i] = 0.5 + (a[i] - mean) * k
  return a
}

/** Red: soft clouds. Green: blades of grass. Blue: earth with crumbs and small stones. Alpha: rock with cracks. */
export function noiseBytes(n = NOISE_SIZE): Uint8Array {
  const next = chance(20261231), soft = new Float32Array(n * n), earth = new Float32Array(n * n), rock = new Float32Array(n * n)
  for (let c = 4, p = 0.5; c <= 128; c *= 2, p *= 0.55) add(soft, n, c, p, next)
  for (let c = 8, p = 0.3; c <= n / 2; c *= 2, p *= 0.86) add(earth, n, c, p, next)
  for (let c = 4, p = 0.5; c <= n / 2; c *= 2, p *= 0.62) add(rock, n, c, p, next)
  const small = stones(n, 26, next), big = stones(n, 7, next), grass = blades(n, next)
  for (let i = 0; i < n * n; i++) {
    if (small.which[i] > 0.66) earth[i] += Math.max(0, 0.34 - small.near[i]) * 2.2 * (small.which[i] - 0.3)
    rock[i] = rock[i] * 0.9 + (big.which[i] - 0.5) * 0.3 - 0.45 * Math.max(0, 1 - big.edge[i] / 0.07)
  }
  even(soft, 0.17); even(earth, 0.13); even(rock, 0.17); even(grass, 0.2)
  const out = new Uint8Array(n * n * 4), byte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)))
  for (let i = 0; i < n * n; i++) { out[i * 4] = byte(soft[i]); out[i * 4 + 1] = byte(grass[i]); out[i * 4 + 2] = byte(earth[i]); out[i * 4 + 3] = byte(rock[i]) }
  return out
}

let made: DataTexture | null = null
/** The one noise texture for all squares. A worker has mostly made its numbers before (see visit/ahead.ts), else they take some 50 ms, and a quarter of a second on a phone. */
export function groundNoise(): DataTexture {
  if (made) return made
  made = new DataTexture((given.noise ?? noiseBytes()) as Uint8Array<ArrayBuffer>, NOISE_SIZE, NOISE_SIZE, RGBAFormat)
  made.wrapS = made.wrapT = RepeatWrapping; made.magFilter = LinearFilter; made.minFilter = LinearMipmapLinearFilter; made.generateMipmaps = true; made.anisotropy = 4; made.needsUpdate = true
  return made
}
