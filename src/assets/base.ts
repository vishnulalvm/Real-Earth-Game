/** What a building needs on land that is not level: a plain foundation down to the lowest ground under it, and a ramp to its front when its floor is high. Pure functions: metres in, points out. */

/** The part of a thing that stands on the ground, seen from above, in metres of the thing. Its front looks to -z. */
export interface Foot { x0: number; x1: number; z0: number; z1: number }
export interface Base { /** How high the floor of the building lies. */ y: number; /** Three corners for each triangle, in metres of the thing. null: the ground is level enough. */ points: Float32Array | null; /** Metres that the ramp reaches out before the front, and how high its lower end lies, seen from the floor. */ ramp: number; end: number; /** Another one has to be built when this is another text. */ key: string }

/** What is less than this from the lowest point of a thing stands on the ground: a roof that reaches out does not. */
const LOW = 0.35, LEVEL = 0.12, STEP = 0.3, FLAT = 0.38, LONGEST = 14, BROAD = 6
export function footOf(points: ArrayLike<number>): Foot {
  let low = Infinity; for (let i = 1; i < points.length; i += 3) low = Math.min(low, points[i]); const f = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity }
  for (let i = 0; i < points.length; i += 3) if (points[i + 1] < low + LOW) { f.x0 = Math.min(f.x0, points[i]); f.x1 = Math.max(f.x1, points[i]); f.z0 = Math.min(f.z0, points[i + 2]); f.z1 = Math.max(f.z1, points[i + 2]) } return f
}
/** A point of a thing in the world. `turn`: degrees, where its front looks, 0 = north, clockwise. */
export function outside(x: number, z: number, turn: number): { x: number; z: number } { const a = (turn * Math.PI) / 180, s = Math.sin(a), c = Math.cos(a); return { x: x * c - z * s, z: x * s + z * c } }
/** And a point of the world, seen from the thing. */
export const inwards = (x: number, z: number, turn: number): { x: number; z: number } => outside(x, z, -turn)

/** How high the foundation and its ramp lie at a point of the thing. null: it is beside them, by more than `more` metres. */
export function topAt(f: Foot, b: Pick<Base, 'y' | 'ramp' | 'end'>, x: number, z: number, more = 0): number | null {
  if (x < f.x0 - more || x > f.x1 + more || z > f.z1 + more) return null; if (z >= f.z0 - (b.ramp ? 0 : more)) return b.y
  return b.ramp && z >= f.z0 - b.ramp - more && Math.abs(x - (f.x0 + f.x1) / 2) <= Math.min(f.x1 - f.x0, BROAD) / 2 + more ? b.y + b.end * Math.min((f.z0 - z) / b.ramp, 1) : null
}

/** `high`: the ground at a point of the thing, over the sea. null: there is no land yet. */
export function baseFor(foot: Foot, lift: number, high: (x: number, z: number) => number | null): Base | null {
  let lo = Infinity, hi = -Infinity; const mix = (a: number, b: number, t: number) => a + (b - a) * t
  for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) { const h = high(mix(foot.x0, foot.x1, i / 4), mix(foot.z0, foot.z1, j / 4)); if (h === null) return null; lo = Math.min(lo, h); hi = Math.max(hi, h) }
  const y = hi + lift; if (y - lo < LEVEL) return { y, points: null, ramp: 0, end: 0, key: '' }
  const out: number[] = [], quad = (a: number[], b: number[], c: number[], d: number[]) => out.push(...a, ...b, ...c, ...a, ...c, ...d), down = lo - y - 0.3, { x0, x1, z0, z1 } = foot, top = 0.004
  quad([x0, top, z1], [x1, top, z1], [x1, top, z0], [x0, top, z0])
  for (const [ax, az, bx, bz] of [[x0, z1, x1, z1], [x1, z1, x1, z0], [x1, z0, x0, z0], [x0, z0, x0, z1]]) quad([ax, down, az], [bx, down, bz], [bx, top, bz], [ax, top, az])
  // ---- The way up to its front
  const mid = (x0 + x1) / 2, half = Math.min(x1 - x0, BROAD) / 2, before = high(mid, z0 - 0.4), rise = before === null ? 0 : y - before; let end = 0, ramp = 0
  if (rise > STEP) {
    // As short as it can be without being steep. Where the land falls away before the front it gets long, and there the flattest one is taken.
    let best = Infinity; for (let long = 1; long <= LONGEST; long += 0.5) { const h = high(mid, z0 - long); if (h === null) break; const steep = (y - h) / long; if (steep < best) { best = steep; ramp = long; end = h - y - 0.03 } if (steep <= FLAT) break }
  }
  if (ramp) {
    const zf = z0 - ramp, deep = Math.min(down, end - 0.3), [l, r] = [mid - half, mid + half]
    quad([l, top, z0], [r, top, z0], [r, end, zf], [l, end, zf]); quad([l, deep, z0], [l, top, z0], [l, end, zf], [l, deep, zf]); quad([r, deep, zf], [r, end, zf], [r, top, z0], [r, deep, z0]); quad([r, deep, zf], [l, deep, zf], [l, end, zf], [r, end, zf])
  }
  return { y, points: new Float32Array(out), ramp, end, key: `${y.toFixed(2)} ${lo.toFixed(2)} ${end.toFixed(2)}` }
}
