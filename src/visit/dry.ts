/** Where to stand when there is no road near: dry ground that is not too steep. Pure. */
import { COVER, type Pack } from '../data/pack'
import type { Piece } from '../world/parts'

/** Point in a ring of x, y, z (three numbers a point). */
function inside(r: Float32Array, x: number, z: number): boolean {
  let hit = false
  for (let i = 0, j = r.length - 3; i < r.length; j = i, i += 3) if (r[i + 2] > z !== r[j + 2] > z && x < ((r[j] - r[i]) * (z - r[i + 2])) / (r[j + 2] - r[i + 2]) + r[i]) hit = !hit
  return hit
}
const wet = (p: Pack, u: number, v: number) => p.waters().some((w) => !w.line && w.rings.length > 0 && inside(w.rings[0], u, v) && !w.rings.slice(1).some((h) => inside(h, u, v)))

/** The nearest dry place in the squares that are there, or null: only water. */
export function dryPlace(pieces: Piece[], side: number, x: number, z: number): { x: number; z: number } | null {
  let best: { x: number; z: number } | null = null, far = Infinity
  for (const p of pieces) {
    const c = p.pack.cover(), h = p.pack.heights(), n = 32, wide = p.pack.n + 2, step = (p.pack.n - 1) / n
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n, v = (j + 0.5) / n, at = { x: p.x + u * side, z: p.z + v * side }, d = Math.hypot(at.x - x, at.z - z)
      if (d >= far) continue
      const k = Math.round((j + 0.5) * step + 1) * wide + Math.round((i + 0.5) * step + 1), cell = side / (p.pack.n - 1)
      if (Math.hypot(h[k + 1] - h[k - 1], h[k + wide] - h[k - wide]) / (2 * cell) > 0.5) continue
      if (c?.cells[Math.floor(v * c.n) * c.n + Math.floor(u * c.n)] === COVER.water || wet(p.pack, u, v)) continue
      best = at; far = d
    }
  }
  return best
}
