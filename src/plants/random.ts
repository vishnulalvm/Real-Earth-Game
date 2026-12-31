/** Random numbers that are always the same for the same place: made from whole numbers (tile, cell), never from metres. */
export function hash(a: number, b: number, c = 0, d = 0): number {
  let h = Math.imul(a, 0x9e3779b1) ^ Math.imul(b + 0x51ed27, 0x85ebca77) ^ Math.imul(c + 0x3c6ef3, 0xc2b2ae3d) ^ Math.imul(d + 0x1b873, 0x27d4eb2f)
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39)
  return (h ^ (h >>> 15)) >>> 0
}
/** A row of numbers 0..1. */
export function seeded(seed: number): () => number {
  let s = seed >>> 0
  return () => { s = (s + 0x6d2b79f5) | 0; let n = Math.imul(s ^ (s >>> 15), 1 | s); n = (n + Math.imul(n ^ (n >>> 7), 61 | n)) ^ n; return ((n ^ (n >>> 14)) >>> 0) / 4294967296 }
}
export const clamp = (v: number, lo = 0, hi = 1): number => (v < lo ? lo : v > hi ? hi : v)
export const smooth = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
/** Soft patches, 0..1, from whole cells of a grid: `x` and `z` are counted in cells. */
export function patches(x: number, z: number, seed: number): number {
  const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), at = (p: number, q: number) => hash(p, q, seed) / 4294967296
  return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b
}
