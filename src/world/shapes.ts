/** Land as plain arrays, for a worker: triangles of near, middle and far land, and small copies of pictures. Without three.js, so it can be tested in a moment. */
import { PackError } from '../data/pack'
import { FAR } from './stream'

/** A near square has 4 x 4 blocks of 64 cells, a middle one is a single block of 32, a piece of far land has 16 cells for each square. */
export const BLOCKS = 4, NEAR = 64, MIDDLE = 32, STEP = 8, FAR_CELLS = 128, PER = FAR_CELLS / FAR
export interface Shape { position: Float32Array; normal: Float32Array; low: number; high: number }
/** Metres that the skirts of far land hang down: it is drawn from other, coarser heights than its neighbour, so on mountains they can be far apart. */
const DEEP = 120

/** Points on the way round a block of `w` points a side, clockwise: north from west to east, east, south from east to west, west. So the outside of a skirt is seen from outside. */
const rim = (w: number, side: number, i: number): number => side === 0 ? i : side === 1 ? i * w + w - 1 : side === 2 ? w * w - 1 - i : (w - 1 - i) * w
/** Triangles of a block with its skirts. Each cell is parted from its north-east to its south-west corner, as the contract wants it. */
export function blockIndex(cells: number): Uint16Array {
  const w = cells + 1, out = new Uint16Array(cells * cells * 6 + 4 * cells * 6); let k = 0
  for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) { const a = j * w + i; out[k++] = a; out[k++] = a + w; out[k++] = a + 1; out[k++] = a + 1; out[k++] = a + w; out[k++] = a + w + 1 }
  for (let s = 0; s < 4; s++) for (let i = 0; i < cells; i++) { const a = rim(w, s, i), b = rim(w, s, i + 1), c = w * w + s * w + i; out[k++] = a; out[k++] = b; out[k++] = c; out[k++] = b; out[k++] = c + 1; out[k++] = c }
  return out
}
/** Shares of the square for the points of a block. */
export function blockUv(cells: number, col = 0, row = 0, of = 1): Float32Array {
  const w = cells + 1, out = new Float32Array((w * w + 4 * w) * 2)
  const put = (at: number, p: number) => { out[at * 2] = (col + (p % w) / cells) / of; out[at * 2 + 1] = (row + Math.floor(p / w) / cells) / of }
  for (let p = 0; p < w * w; p++) put(p, p)
  for (let s = 0; s < 4; s++) for (let i = 0; i < w; i++) put(w * w + s * w + i, rim(w, s, i))
  return out
}
function hang(position: Float32Array, normal: Float32Array, w: number, deep: number) {
  for (let s = 0; s < 4; s++) for (let i = 0; i < w; i++) {
    const from = rim(w, s, i) * 3, to = (w * w + s * w + i) * 3
    for (let c = 0; c < 3; c++) { position[to + c] = position[from + c] - (c === 1 ? deep : 0); normal[to + c] = normal[from + c] }
  }
}
/** How far apart an edge with all points and one with every 8th can lie, on any side of the square, and a little more. */
function gap(h: Float32Array, n: number): number {
  const wide = n + 2, at = [(i: number) => wide + 1 + i, (i: number) => n * wide + 1 + i, (i: number) => (i + 1) * wide + 1, (i: number) => (i + 1) * wide + n]
  let most = 0
  for (const p of at) for (let a = 0; a < n - 1; a += STEP) for (let i = 1; i < STEP; i++) most = Math.max(most, Math.abs(h[p(a + i)] - (h[p(a)] + (h[p(a + STEP)] - h[p(a)]) * i / STEP)))
  return most + 2
}
/** `every` points are left out; the block begins at point `i0`, `j0` of the square. */
function block(h: Float32Array, n: number, side: number, i0: number, j0: number, cells: number, every: number, deep: number, sea: number): Shape {
  const w = cells + 1, wide = n + 2, cell = side / (n - 1), last = n - 1, position = new Float32Array((w * w + 4 * w) * 3), normal = new Float32Array(position.length); let low = Infinity, high = -Infinity
  for (let b = 0; b < w; b++) for (let a = 0; a < w; a++) {
    const i = i0 + a * every, j = j0 + b * every, at = (j + 1) * wide + i + 1, k = (b * w + a) * 3, y = Math.max(h[at], sea)
    // The slope over what the triangle spans; on the edge over what both neighbours know, so that no line is seen there.
    const e = i === 0 || i === last ? 1 : every, s = j === 0 || j === last ? 1 : every
    const flat = h[at] < sea, dx = flat ? 0 : (h[at - e] - h[at + e]) / e, dz = flat ? 0 : (h[at - s * wide] - h[at + s * wide]) / s, long = 1 / Math.hypot(dx, 2 * cell, dz)
    position[k] = i * cell; position[k + 1] = y; position[k + 2] = j * cell; normal[k] = dx * long; normal[k + 1] = 2 * cell * long; normal[k + 2] = dz * long
    if (y < low) low = y; if (y > high) high = y
  }
  hang(position, normal, w, deep)
  return { position, normal, low: low - deep, high }
}
/** The 16 blocks of a near square, row by row from the north-west. */
export function nearShapes(h: Float32Array, n: number, side: number): Shape[] {
  if (n !== BLOCKS * NEAR + 1) throw new PackError('the heights have too few points for land nearby')
  const deep = gap(h, n)
  return Array.from({ length: BLOCKS * BLOCKS }, (_, k) => block(h, n, side, (k % BLOCKS) * NEAR, Math.floor(k / BLOCKS) * NEAR, NEAR, 1, deep, -Infinity))
}
/**
 * A near square as one single block of 64 cells, for when it is far from the camera. It lies nowhere above the real land, or it would cover the roads and the feet of the houses:
 * each cell sinks by as much as it would stand out.
 */
export function plainShape(h: Float32Array, n: number, side: number): Shape {
  const every = (n - 1) / NEAR, w = NEAR + 1, wide = n + 2, down = new Float32Array(w * w), at = (i: number, j: number) => h[(j + 1) * wide + i + 1]; let most = 0
  for (let j = 0; j < NEAR; j++) for (let i = 0; i < NEAR; i++) {
    const x = i * every, y = j * every, a = at(x, y), b = at(x, y + every), d = at(x + every, y), e = at(x + every, y + every); let over = 0
    for (let q = 0; q <= every; q++) for (let p = 0; p <= every; p++) { const u = p / every, v = q / every; over = Math.max(over, (u + v <= 1 ? a + (d - a) * u + (b - a) * v : e + (b - e) * (1 - u) + (d - e) * (1 - v)) - at(x + p, y + q)) }
    for (const k of [j * w + i, j * w + i + 1, (j + 1) * w + i, (j + 1) * w + i + 1]) down[k] = Math.max(down[k], over); most = Math.max(most, over)
  }
  const s = block(h, n, side, 0, 0, NEAR, every, gap(h, n), -Infinity); for (let k = 0; k < w * w; k++) s.position[k * 3 + 1] -= down[k]
  for (let r = 0; r < 4; r++) for (let i = 0; i < w; i++) s.position[(w * w + r * w + i) * 3 + 1] -= down[rim(w, r, i)]
  return { ...s, low: s.low - most }
}
/** `sea`: the height of the sea, when this square has some: its floor is not drawn from far away. */
export function middleShape(h: Float32Array, n: number, side: number, sea = -Infinity): Shape {
  if (n !== MIDDLE * STEP + 1) throw new PackError('the heights have too few points')
  return block(h, n, side, 0, 0, MIDDLE, STEP, gap(h, n), sea)
}
/** The height on the triangles of a middle square, at a share of it. */
export function heightOnMiddle(position: Float32Array, u: number, v: number): number {
  const w = MIDDLE + 1, x = Math.min(Math.max(u, 0), 1) * MIDDLE, y = Math.min(Math.max(v, 0), 1) * MIDDLE, i = Math.min(Math.floor(x), MIDDLE - 1), j = Math.min(Math.floor(y), MIDDLE - 1), fu = x - i, fv = y - j
  const at = (a: number, b: number) => position[(b * w + a) * 3 + 1], b = at(i, j + 1), d = at(i + 1, j)
  if (fu + fv <= 1) { const a = at(i, j); return a + (d - a) * fu + (b - a) * fv }
  const e = at(i + 1, j + 1); return e + (b - e) * (1 - fu) + (d - e) * (1 - fv)
}

/** A piece of far land: 129 x 129 points and then the skirts of each of its 64 squares, so that any square can be left out where nearer land lies. `height` gives metres at a point, also one beyond the edge. */
export function farShape(height: (i: number, j: number) => number, side: number): Shape {
  const w = FAR_CELLS + 1, cell = (side * FAR) / FAR_CELLS, h = new Float32Array((w + 2) * (w + 2)), points = w * w + FAR * FAR * 4 * (PER + 1), position = new Float32Array(points * 3), normal = new Float32Array(points * 3); let low = Infinity, high = -Infinity
  for (let j = 0; j < w + 2; j++) for (let i = 0; i < w + 2; i++) h[j * (w + 2) + i] = height(i - 1, j - 1)
  for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
    const at = (j + 1) * (w + 2) + i + 1, k = (j * w + i) * 3, dx = h[at - 1] - h[at + 1], dz = h[at - w - 2] - h[at + w + 2], long = 1 / Math.hypot(dx, 2 * cell, dz), y = h[at]
    position[k] = i * cell; position[k + 1] = y; position[k + 2] = j * cell; normal[k] = dx * long; normal[k + 1] = 2 * cell * long; normal[k + 2] = dz * long
    if (y < low) low = y; if (y > high) high = y
  }
  farSkirts((from, to) => { for (let c = 0; c < 3; c++) { position[to * 3 + c] = position[from * 3 + c] - (c === 1 ? DEEP : 0); normal[to * 3 + c] = normal[from * 3 + c] } })
  return { position, normal, low: low - DEEP, high }
}
const farPoint = (square: number, side: number, i: number): number => { const p = rim(PER + 1, side, i), w = FAR_CELLS + 1; return (Math.floor(square / FAR) * PER + Math.floor(p / (PER + 1))) * w + (square % FAR) * PER + (p % (PER + 1)) }
const farSkirt = (square: number, side: number, i: number): number => (FAR_CELLS + 1) ** 2 + (square * 4 + side) * (PER + 1) + i
function farSkirts(each: (from: number, to: number) => void) { for (let q = 0; q < FAR * FAR; q++) for (let s = 0; s < 4; s++) for (let i = 0; i <= PER; i++) each(farPoint(q, s, i), farSkirt(q, s, i)) }
export function farUv(): Float32Array {
  const w = FAR_CELLS + 1, out = new Float32Array((w * w + FAR * FAR * 4 * (PER + 1)) * 2)
  for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { out[(j * w + i) * 2] = i / FAR_CELLS; out[(j * w + i) * 2 + 1] = j / FAR_CELLS }
  farSkirts((from, to) => { out[to * 2] = out[from * 2]; out[to * 2 + 1] = out[from * 2 + 1] })
  return out
}
/** The triangles of each square of a piece of far land, and of each of its skirts: made once, then only copied. */
export function farParts(): { ground: Uint16Array[]; skirts: Uint16Array[] } {
  const w = FAR_CELLS + 1, ground: Uint16Array[] = [], skirts: Uint16Array[] = []
  for (let q = 0; q < FAR * FAR; q++) {
    const out = new Uint16Array(PER * PER * 6); let k = 0
    for (let j = 0; j < PER; j++) for (let i = 0; i < PER; i++) { const a = (Math.floor(q / FAR) * PER + j) * w + (q % FAR) * PER + i; out.set([a, a + w, a + 1, a + 1, a + w, a + w + 1], k); k += 6 }
    ground.push(out)
    for (let s = 0; s < 4; s++) { const o = new Uint16Array(PER * 6); for (let i = 0; i < PER; i++) { const a = farPoint(q, s, i), b = farPoint(q, s, i + 1), c = farSkirt(q, s, i); o.set([a, b, c, b, c + 1, c], i * 6) } skirts.push(o) }
  }
  return { ground, skirts }
}
/** Room for all triangles that a piece of far land can have. */
export const FAR_INDEX = FAR * FAR * (PER * PER * 6 + 4 * PER * 6)
/** Writes the triangles of a piece of far land without the squares that `covered` names, and says how many numbers that are. A skirt hangs where the next square is left out, and all round the piece. */
export function farIndex(parts: ReturnType<typeof farParts>, covered: (col: number, row: number) => boolean, out: Uint16Array): number {
  let at = 0; const put = (a: Uint16Array) => { out.set(a, at); at += a.length }, not = Array.from({ length: FAR * FAR }, (_, q) => covered(q % FAR, Math.floor(q / FAR)))
  for (let q = 0; q < FAR * FAR; q++) {
    if (not[q]) continue
    const c = q % FAR, r = Math.floor(q / FAR); put(parts.ground[q])
    if (r === 0 || not[q - FAR]) put(parts.skirts[q * 4]); if (c === FAR - 1 || not[q + 1]) put(parts.skirts[q * 4 + 1])
    if (r === FAR - 1 || not[q + FAR]) put(parts.skirts[q * 4 + 2]); if (c === 0 || not[q - 1]) put(parts.skirts[q * 4 + 3])
  }
  return at
}

/** A picture and its smaller copies, RGBA, each half as wide as the one before. `edges`: for each copy its first and last row and column as they were, north, east, south, west. */
export interface Levels { width: number[]; data: Uint8Array[]; edges: Uint8Array[][] }
export function levelsOf(rgba: Uint8Array, width: number): Levels {
  const out: Levels = { width: [width], data: [rgba], edges: [] }
  for (let w = width, from = rgba; w % 2 === 0 && w > 4;) {
    const h = w / 2, to = new Uint8Array(h * h * 4)
    for (let j = 0; j < h; j++) for (let i = 0; i < h; i++) for (let c = 0; c < 4; c++) { const a = (j * 2 * w + i * 2) * 4 + c; to[(j * h + i) * 4 + c] = (from[a] + from[a + 4] + from[a + w * 4] + from[a + w * 4 + 4] + 2) >> 2 }
    out.width.push(h); out.data.push(to); from = to; w = h
  }
  out.edges = out.data.map((d, k) => { const w = out.width[k]; return [0, 1, 2, 3].map((s) => { const e = new Uint8Array(w * 4); for (let i = 0; i < w; i++) e.set(d.subarray(spot(w, s, i) * 4, spot(w, s, i) * 4 + 4), i * 4); return e }) })
  return out
}
/** Point `i` of an edge: the northern and southern one from west to east, the others from north to south. */
const spot = (w: number, side: number, i: number): number => side === 0 ? i : side === 1 ? i * w + w - 1 : side === 2 ? (w - 1) * w + i : i * w
const NEXT = [[0, -1], [1, 0], [0, 1], [-1, 0]]
/**
 * Gives the edge of a picture the mean of its own colours and those of its neighbours. Both sides do it, so exactly on the edge both have the same colour, in every copy, and no line is seen.
 * It always begins with the colours as they were, so it can be done again when a neighbour comes.
 */
export function seam(own: Levels, neighbour: (dx: number, dy: number) => Levels | null) {
  const colour = (l: Levels | null, w: number, side: number, i: number): Uint8Array | null => {
    if (!l) return null
    const k = Math.max(0, l.width.findIndex((x) => x <= w)), n = l.width[k], at = Math.floor((i * n) / w) * 4; return l.edges[k][side].subarray(at, at + 4)
  }
  own.data.forEach((d, k) => {
    const w = own.width[k]
    for (let s = 0; s < 4; s++) {
      const [dx, dy] = NEXT[s], next = neighbour(dx, dy), across = (s + 2) % 4
      for (let i = 0; i < w; i++) {
        const all = [own.edges[k][s].subarray(i * 4, i * 4 + 4), colour(next, w, across, i)]
        // Four pictures meet in a corner.
        if (i === 0 || i === w - 1) {
          const along = s % 2 ? (i ? 2 : 0) : (i ? 1 : 3), [ex, ey] = NEXT[along], far = i ? 0 : w - 1
          all.push(colour(neighbour(ex, ey), w, s, far), colour(neighbour(dx + ex, dy + ey), w, across, far))
        }
        const at = spot(w, s, i) * 4
        for (let c = 0; c < 3; c++) { let sum = 0, n = 0; for (const a of all) if (a) { sum += a[c]; n++ } d[at + c] = Math.round(sum / n) }
      }
    }
  })
}
