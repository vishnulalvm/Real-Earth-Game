/** Bends a road: finds small changes of height for all places of a strip so that it meets what is asked for and stays as smooth as it can. Pure calculation. */

/** Metres within which a road goes back to its own height, to about a third. */
const REACH = 12
/** Asked for exactly. */
export const FIRM = 1e9

/**
 * `rows` across the strip with `wide` places each, `long[i]` metres from row i - 1 to row i and `step` metres from place to place. Each place wants to be at `own` a little, at `to` with its `pull` (1: about as strong as its neighbours hold it), and level with its neighbours.
 * This is one equation for each place, in which only `wide` places before and after it occur: they are solved in one go.
 */
export function bend(rows: number, wide: number, long: ArrayLike<number>, step: number, own: ArrayLike<number>, to: ArrayLike<number>, pull: ArrayLike<number>): Float64Array {
  const n = rows * wide, band = wide + 1, a = new Float64Array(n * band), out = new Float64Array(n), k2 = REACH * REACH
  // a[u * band + d]: what place u has to do with the place d before it.
  for (let i = 0; i < rows; i++) {
    const before = i ? long[i] : 0, after = i < rows - 1 ? long[i + 1] : 0, room = Math.max((before + after) / 2, 0.02), mass = room * step, side = (k2 * room) / step
    for (let j = 0; j < wide; j++) {
      const u = i * wide + j; let hold = mass
      if (i) { const s = (k2 * step) / Math.max(before, 0.02); a[u * band + wide] -= s; hold += s } if (i < rows - 1) hold += (k2 * step) / Math.max(after, 0.02)
      if (j) { a[u * band + 1] -= side; hold += side } if (j < wide - 1) hold += side
      const p = pull[u] * hold; a[u * band] += hold + p; out[u] = mass * own[u] + p * to[u]
    }
  }
  for (let u = 0; u < n; u++) {
    const from = Math.max(0, u - wide)
    for (let v = from; v < u; v++) { let s = a[u * band + u - v]; for (let w = Math.max(from, v - wide); w < v; w++) s -= a[u * band + u - w] * a[v * band + v - w] * a[w * band]; a[u * band + u - v] = s / a[v * band] }
    let d = a[u * band], y = out[u]; for (let v = from; v < u; v++) { const l = a[u * band + u - v]; d -= l * l * a[v * band]; y -= l * out[v] } a[u * band] = d; out[u] = y
  }
  for (let u = n - 1; u >= 0; u--) { let y = out[u] / a[u * band]; for (let v = u + 1; v <= Math.min(n - 1, u + wide); v++) y -= a[v * band + v - u] * out[v]; out[u] = y }
  for (let u = 0; u < n; u++) if (pull[u] >= FIRM) out[u] = to[u]
  return out
}
