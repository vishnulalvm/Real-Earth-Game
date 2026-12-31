/** Soft bodies from sums of simple forms, and the net that is laid over them. The same idea as in person/shape.ts, with cells that may be longer in one direction, so that thin legs cost little. Pure, runs in a worker. */
export type Field = (x: number, y: number, z: number) => number
export const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v), mix = (a: number, b: number, t: number) => a + (b - a) * t
export const soft = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
/** Two bodies that melt into each other over `k`. */
export const melt = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25 }
/** Takes b away from the outside of a, with a round edge. */
export const cut = (a: number, b: number, k: number) => -melt(-a, -b, k)
export function egg(x: number, y: number, z: number, rx: number, ry: number, rz: number): number {
  const a = Math.hypot(x / rx, y / ry, z / rz), b = Math.hypot(x / (rx * rx), y / (ry * ry), z / (rz * rz)); return b < 1e-9 ? -Math.min(rx, ry, rz) : (a * (a - 1)) / b
}

/** A round string through points in space: x, y, z, radius. */
export type String3 = [number, number, number, number][]
export function string3(s: String3, x: number, y: number, z: number): number {
  let d = 1e9
  for (let i = 0; i < s.length - 1; i++) { const a = s[i], b = s[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], t = clamp(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz || 1)); d = Math.min(d, Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t) - mix(a[3], b[3], t)) }
  return d
}
/** A tube whose middle line lies in the plane of the body: height, place along the body, distance from the middle plane, half its width, half its height in the plane. */
export type Tube = [y: number, z: number, x: number, w: number, h: number][]
export function tube(s: Tube, x: number, y: number, z: number, power = 2): number {
  let best = 1e9
  for (let i = 0; i < s.length - 1; i++) {
    const a = s[i], b = s[i + 1], dy = b[0] - a[0], dz = b[1] - a[1], t = clamp(((y - a[0]) * dy + (z - a[1]) * dz) / (dy * dy + dz * dz || 1)), e = Math.hypot(y - a[0] - dy * t, z - a[1] - dz * t), w = mix(a[3], b[3], t), h = mix(a[4], b[4], t), qx = Math.abs(x - mix(a[2], b[2], t)) / w, qe = e / h
    const k = power === 2 ? Math.hypot(qx, qe) : (qx ** power + qe ** power) ** (1 / power), d = (k - 1) * mix(w, h, clamp(qe / (qx + qe + 1e-6))); if (d < best) best = d
  }
  return best
}
/** Smooth points between the given ones (Catmull and Rom). The first number is not special: all run the same way. */
export function smooth<T extends number[]>(list: T[], parts: number): T[] {
  const out: T[] = []
  for (let i = 0; i < list.length - 1; i++) {
    const p0 = list[Math.max(i - 1, 0)], p1 = list[i], p2 = list[i + 1], p3 = list[Math.min(i + 2, list.length - 1)]
    for (let k = 0; k < parts; k++) { const t = k / parts; out.push(p1.map((_, c) => 0.5 * (2 * p1[c] + (p2[c] - p0[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t * t + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * t * t * t)) as T) }
  }
  out.push(list[list.length - 1]); return out
}

export interface Box { from: [number, number, number]; to: [number, number, number]; cell: [number, number, number] }
/** One point in each cell that the surface goes through, moved onto the surface. `put` gets its place and its direction and says its number. */
export function net(field: Field, { from, to, cell }: Box, put: (x: number, y: number, z: number, nx: number, ny: number, nz: number) => number, index: number[]): void {
  const n = from.map((f, i) => Math.max(Math.ceil((to[i] - f) / cell[i]) + 1, 2)), [nx, ny, nz] = n, at = (i: number, j: number, k: number) => (k * ny + j) * nx + i, S = 4, [cx, cy, cz] = cell, wide = Math.hypot(cx, cy, cz) * S * 0.5 * 1.35
  const values = new Float32Array(nx * ny * nz).fill(NaN), points = new Int32Array(nx * ny * nz).fill(-1), cells: number[] = [], e = Math.min(cx, cy, cz) * 0.35
  const value = (i: number, j: number, k: number) => { const q = at(i, j, k); let v = values[q]; if (v !== v) values[q] = v = field(from[0] + i * cx, from[1] + j * cy, from[2] + k * cz); return v }
  let sx = 0, sy = 0, sz = 0, count = 0
  const edge = (a: number, b: number, x: number, y: number, z: number, d: 0 | 1 | 2) => { if (a < 0 === b < 0) return; const t = a / (a - b); sx += x + (d === 0 ? t : 0); sy += y + (d === 1 ? t : 0); sz += z + (d === 2 ? t : 0); count++ }
  for (let k0 = 0; k0 < nz - 1; k0 += S) for (let j0 = 0; j0 < ny - 1; j0 += S) for (let i0 = 0; i0 < nx - 1; i0 += S) {
    if (Math.abs(field(from[0] + (i0 + S / 2) * cx, from[1] + (j0 + S / 2) * cy, from[2] + (k0 + S / 2) * cz)) > wide) continue
    for (let k = k0; k < Math.min(k0 + S, nz - 1); k++) for (let j = j0; j < Math.min(j0 + S, ny - 1); j++) for (let i = i0; i < Math.min(i0 + S, nx - 1); i++) {
      sx = sy = sz = count = 0
      const v0 = value(i, j, k), v1 = value(i + 1, j, k), v2 = value(i, j + 1, k), v3 = value(i + 1, j + 1, k), v4 = value(i, j, k + 1), v5 = value(i + 1, j, k + 1), v6 = value(i, j + 1, k + 1), v7 = value(i + 1, j + 1, k + 1)
      edge(v0, v1, 0, 0, 0, 0); edge(v2, v3, 0, 1, 0, 0); edge(v4, v5, 0, 0, 1, 0); edge(v6, v7, 0, 1, 1, 0); edge(v0, v2, 0, 0, 0, 1); edge(v1, v3, 1, 0, 0, 1); edge(v4, v6, 0, 0, 1, 1); edge(v5, v7, 1, 0, 1, 1); edge(v0, v4, 0, 0, 0, 2); edge(v1, v5, 1, 0, 0, 2); edge(v2, v6, 0, 1, 0, 2); edge(v3, v7, 1, 1, 0, 2)
      if (!count) continue
      let x = from[0] + (i + sx / count) * cx, y = from[1] + (j + sy / count) * cy, z = from[2] + (k + sz / count) * cz, gx = 0, gy = 0, gz = 0
      for (let r = 0; r < 3; r++) {
        gx = (field(x + e, y, z) - field(x - e, y, z)) / (2 * e); gy = (field(x, y + e, z) - field(x, y - e, z)) / (2 * e); gz = (field(x, y, z + e) - field(x, y, z - e)) / (2 * e)
        if (r < 2) { const g = gx * gx + gy * gy + gz * gz || 1, d = field(x, y, z) / g; x -= clamp(gx * d, -cx * 0.5, cx * 0.5); y -= clamp(gy * d, -cy * 0.5, cy * 0.5); z -= clamp(gz * d, -cz * 0.5, cz * 0.5) }
      }
      const l = Math.hypot(gx, gy, gz) || 1; points[at(i, j, k)] = put(x, y, z, gx / l, gy / l, gz / l); cells.push(i, j, k)
    }
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) index.push(a, c, b, a, d, c); else index.push(a, b, c, a, c, d) }
  for (let q = 0; q < cells.length; q += 3) {
    const i = cells[q], j = cells[q + 1], k = cells[q + 2], v = value(i, j, k), p = (a: number, b: number, c: number) => points[at(i - a, j - b, k - c)]
    if (j && k && v < 0 !== value(i + 1, j, k) < 0) quad(p(0, 0, 0), p(0, 1, 0), p(0, 1, 1), p(0, 0, 1), v >= 0)
    if (i && k && v < 0 !== value(i, j + 1, k) < 0) quad(p(0, 0, 0), p(0, 0, 1), p(1, 0, 1), p(1, 0, 0), v >= 0)
    if (i && j && v < 0 !== value(i, j, k + 1) < 0) quad(p(0, 0, 0), p(1, 0, 0), p(1, 1, 0), p(0, 1, 0), v >= 0)
  }
}
