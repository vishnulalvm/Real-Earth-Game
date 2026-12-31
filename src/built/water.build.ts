/** Water as plain arrays, in the worker: areas as they are, lines as bands, all in one mesh, and a small map that says how deep the ground lies under it, for the soft shore. */
import type { Pack } from '../data/pack'
import { EMPTY, flat, room, Sheet, tidy, transfer, type Part } from './shape'

export const WIDE = 4, THIN = 4
/** The map of depths: 0 is `LEAST` metres (dry), 255 is `MOST`. */
export const LEAST = -2, MOST = 6
export interface WaterData { parts: (Part | null)[]; side: number; depth: Uint8Array | null; n: number }

export function buildWater(pack: Pack, side: number): { data: WaterData; transfer: Transferable[] } {
  const parts = EMPTY(), all = pack.waters(), n = pack.n; if (!all.length) return { data: { parts, side, depth: null, n }, transfer: [] }
  const low: [number, number, number] = [0, 1e9, 0], high: [number, number, number] = [side, -1e9, side], heights = pack.heights()
  for (const w of all) for (const r of w.rings) for (let i = 0; i < r.length; i += 3) for (let k = 0; k < 3; k++) { const v = r[i + k] * (k === 1 ? 1 : side), m = k === 1 ? 0.5 : w.width / 2 + 1; low[k] = Math.min(low[k], v - m); high[k] = Math.max(high[k], v + m) }
  const { at, scale } = room(low, high), s = new Sheet(at, scale, WIDE, THIN), level = new Float32Array(n * n).fill(NaN), cell = side / (n - 1); let areas = false
  const put = (x: number, y: number, z: number, across: number, kind: number) => { const c = s.corner(x, y, z); s.s[c * WIDE + 3] = across * 1000; s.b[c * THIN + 1] = 127; s.b[c * THIN + 3] = kind; return c }
  for (const w of all) {
    if (w.line) {
      const r = w.rings[0], half = Math.max(w.width / 2, 0.4), p: number[][] = []; if (!r) continue
      for (let i = 0; i < r.length; i += 3) { const x = r[i] * side, z = r[i + 2] * side, l = p[p.length - 1]; if (!l || Math.hypot(x - l[0], z - l[2]) > 0.3) p.push([x, r[i + 1], z]) }
      if (p.length < 2) continue
      p.forEach(([x, y, z], i) => {
        const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], l0 = Math.hypot(x - a[0], z - a[2]) || 1, l1 = Math.hypot(b[0] - x, b[2] - z) || 1; let gx = (x - a[0]) / l0 + (b[0] - x) / l1, gz = (z - a[2]) / l0 + (b[2] - z) / l1; const l = Math.hypot(gx, gz) || 1; gx /= l; gz /= l
        const k = half / Math.max(i ? (gx * (x - a[0]) + gz * (z - a[2])) / l0 : 1, 0.6), c = put(x + gz * k, y, z - gx * k, 1, w.kind + 8); put(x - gz * k, y, z + gx * k, -1, w.kind + 8)
        if (i) { s.tri(c - 1, c + 1, c); s.tri(c - 1, c, c - 2) }
      }); continue
    }
    const rings = w.rings.map((r, i) => { const xz: number[] = []; for (let k = 0; k < r.length; k += 3) xz.push(r[k], r[k + 2]); return { r, flat: tidy(xz, side, i > 0) } }).filter((q) => q.flat.length); if (!rings.length || rings[0].r !== w.rings[0]) continue
    // Heights go with their places, for the outline lost some points above.
    const heightAt = (x: number, z: number) => { let best = 1e18, y = w.level; for (const { r } of rings) for (let k = 0; k < r.length; k += 3) { const d = (r[k] * side - x) ** 2 + (r[k + 2] * side - z) ** 2; if (d < best) { best = d; y = r[k + 1] } } return y }
    const t = flat(rings.map((q) => q.flat)), points = rings.flatMap((q) => q.flat), y: number[] = [], first = s.n
    for (let i = 0; i < points.length; i += 2) { y.push(heightAt(points[i], points[i + 1])); put(points[i], y[i / 2], points[i + 1], 0, w.kind) }
    areas = true
    for (let i = 0; i < t.length; i += 3) {
      s.tri(first + t[i], first + t[i + 1], first + t[i + 2])
      // Which points of the ground lie under this triangle, and how high the water is there.
      const [ax, az, bx, bz, cx, cz] = [t[i], t[i + 1], t[i + 2]].flatMap((k) => [points[k * 2] / cell, points[k * 2 + 1] / cell]), d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(d) < 1e-9) continue
      for (let j = Math.max(0, Math.ceil(Math.min(az, bz, cz))); j <= Math.min(n - 1, Math.max(az, bz, cz)); j++) {
        let from = 1e9, to = -1e9
        for (const [px, pz, qx, qz] of [[ax, az, bx, bz], [bx, bz, cx, cz], [cx, cz, ax, az]]) if (pz !== qz && j >= Math.min(pz, qz) && j <= Math.max(pz, qz)) { const x = px + ((qx - px) * (j - pz)) / (qz - pz); from = Math.min(from, x); to = Math.max(to, x) }
        for (let k = Math.max(0, Math.ceil(from)); k <= Math.min(n - 1, to); k++) { const u = ((bz - cz) * (k - cx) + (cx - bx) * (j - cz)) / d, v = ((cz - az) * (k - cx) + (ax - cx) * (j - cz)) / d; level[j * n + k] = y[t[i]] * u + y[t[i + 1]] * v + y[t[i + 2]] * (1 - u - v) }
      }
    }
  }
  parts[0] = s.done(); let depth: Uint8Array | null = null
  if (areas) {
    depth = new Uint8Array(n * n)
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      let l = level[j * n + i]
      // Just outside of the water the nearest level counts, so that the shore lies where the ground really cuts it.
      for (let q = 1; q <= 2 && Number.isNaN(l); q++) for (const [x, z] of [[q, 0], [-q, 0], [0, q], [0, -q], [q, q], [-q, -q], [q, -q], [-q, q]]) { const a = i + x, b = j + z; if (a >= 0 && b >= 0 && a < n && b < n && !Number.isNaN(level[b * n + a])) { l = level[b * n + a]; break } }
      depth[j * n + i] = Number.isNaN(l) ? 128 : Math.max(0, Math.min(255, Math.round(((l - heights[(j + 1) * (n + 2) + i + 1] - LEAST) / (MOST - LEAST)) * 255)))
    }
  }
  return { data: { parts, side, depth, n }, transfer: [...transfer(parts), ...(depth ? [depth.buffer as ArrayBuffer] : [])] }
}
