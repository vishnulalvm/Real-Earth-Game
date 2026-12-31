/** Rice fields: plots of about 20 x 40 m with low earth walls, all turned like the longest roads and canals of the square. The carpet and the single blades both ask here. */
import { COVER, ROAD, WATER, heightIn, type Cover, type Pack } from '../data/pack'
import { BLOCKS, type PlantData } from './data'
import { NOTHING, type Mask } from './mask'
import { hash, patches } from './random'
import { RICE_LOOK, type RiceAge } from './shapes'

const LONG = 40, WIDE = 20
/** Earth walls: half their width, and their height. */
export const WALL = { half: 0.55, high: 0.24 }
const EARTH = [0.2, 0.2, 0.085]

export const coverAt = (c: Cover, u: number, v: number): number => c.cells[Math.min(c.n - 1, Math.max(0, (v * c.n) | 0)) * c.n + Math.min(c.n - 1, Math.max(0, (u * c.n) | 0))]

export class Fields {
  private c: number; private s: number; private known = new Map<number, number>(); private fit = new Map<number, boolean>(); private heights: Float32Array; private cover: Cover | null
  /** `farmland`: flat farmland is rice, too, as in Kerala. */
  constructor(private pack: Pack, private side: number, private farmland: boolean) {
    this.heights = pack.heights(); this.cover = pack.cover()
    // the mean direction, with a quarter turn counted as the same
    let x = 0, y = 0
    const add = (p: Float32Array, k: number) => { for (let i = 0; i + 3 < p.length; i += 3) { const dx = p[i + 3] - p[i], dz = p[i + 5] - p[i + 2], a = Math.atan2(dz, dx) * 4, l = Math.hypot(dx, dz) * k; x += Math.cos(a) * l; y += Math.sin(a) * l } }
    for (const r of pack.roads()) if (r.kind !== ROAD.path) add(r.points, 1)
    for (const w of pack.waters()) if (w.line) add(w.rings[0], w.kind === WATER.canal ? 2 : 1)
    const a = Math.atan2(y, x) / 4; this.c = Math.cos(a); this.s = Math.sin(a)
  }
  /** Rows of plots are pushed against each other, as nobody ever drew them with a ruler. */
  private shift(row: number): number { return (hash(this.pack.x, this.pack.y, row, 5) % 1000) * 0.001 * LONG }
  private world(u: number, v: number): [number, number] { return [u * this.c - v * this.s, u * this.s + v * this.c] }
  private isRice(x: number, z: number): boolean {
    const { side } = this; if (!this.cover || x < 0 || z < 0 || x >= side || z >= side) return false
    const c = coverAt(this.cover, x / side, z / side); if (c === COVER.rice) return true
    if (c !== COVER.farmland || !this.farmland) return false
    const h = (p: number, q: number) => heightIn(this.heights, this.pack.n, p / side, q / side), y = h(x, z)
    return y < 900 && Math.hypot(h(x + 12, z) - h(x - 12, z), h(x, z + 12) - h(x, z - 12)) < 1
  }
  /** Is there rice under nearly all of the plot? */
  private fits(col: number, row: number): boolean {
    const key = (row + 512) * 1024 + col + 512; let f = this.fit.get(key); if (f !== undefined) return f
    let hits = 0; for (const [p, q] of [[0.5, 0.5], [0.15, 0.2], [0.85, 0.2], [0.15, 0.8], [0.85, 0.8]]) { const [x, z] = this.world((col + p) * LONG - this.shift(row), (row + q) * WIDE); if (this.isRice(x, z)) hits++ }
    f = hits >= 4; this.fit.set(key, f); return f
  }
  /** A plot is never alone between trees: at least three others lie beside it, or beyond the edge of the square, where nobody knows. */
  private beside(col: number, row: number): boolean {
    let n = 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1]]) { const [x, z] = this.world((col + a + 0.5) * LONG - this.shift(row + b), (row + b + 0.5) * WIDE); if (x < 0 || z < 0 || x > this.side || z > this.side || this.fits(col + a, row + b)) n++ }
    return n >= 3
  }
  /** Age of the plot, or -1 where there is none. */
  private age(col: number, row: number): number {
    const key = (row + 512) * 1024 + col + 512; let a = this.known.get(key); if (a !== undefined) return a
    const r = (hash(this.pack.x, this.pack.y, col, row) % 1000) / 1000, t = patches(col * 0.23 + 0.1, row * 0.17, hash(this.pack.x, this.pack.y, 9)) * 0.62 + r * 0.38
    a = !this.fits(col, row) || !this.beside(col, row) ? -1 : t < 0.33 ? 0 : t < 0.58 ? 1 : t < 0.72 ? 2 : r < 0.5 ? 3 : 1; this.known.set(key, a); return a
  }
  /** The plot at a point: its age, and the metres to its edge. */
  at(x: number, z: number): { age: RiceAge; edge: number } | null {
    const u = x * this.c + z * this.s, v = -x * this.s + z * this.c, row = Math.floor(v / WIDE), a = u + this.shift(row), col = Math.floor(a / LONG), age = this.age(col, row); if (age < 0) return null
    const p = a - col * LONG, q = v - row * WIDE; return { age: age as RiceAge, edge: Math.min(p, LONG - p, q, WIDE - q) }
  }
  /** One carpet for each block. It lies a hand above the ground and follows it. */
  carpets(mask: Mask): PlantData['fields'] {
    const { side } = this, w = side / BLOCKS, out = Array.from({ length: BLOCKS * BLOCKS }, () => ({ p: [] as number[], f: [] as number[], l: [] as number[], n: [] as number[], i: [] as number[] }))
    const across = [0, WALL.half, WALL.half + 0.3, 6.7, 13.3, WIDE - WALL.half - 0.3, WIDE - WALL.half, WIDE], along = [0, WALL.half, WALL.half + 0.3, 7.6, 13.8, 20, 26.2, 32.4, LONG - WALL.half - 0.3, LONG - WALL.half, LONG], nu = along.length
    const reach = Math.ceil((side * 1.45) / WIDE), at = new Int32Array(nu * across.length)
    for (let row = -reach; row <= reach; row++) for (let col = -reach >> 1; col <= reach; col++) {
      const shift = this.shift(row), [mx, mz] = this.world((col + 0.5) * LONG - shift, (row + 0.5) * WIDE); if (mx < -10 || mz < -10 || mx > side + 10 || mz > side + 10) continue
      const age = this.age(col, row); if (age < 0) continue
      const o = out[Math.min(BLOCKS - 1, Math.max(0, Math.floor(mz / w))) * BLOCKS + Math.min(BLOCKS - 1, Math.max(0, Math.floor(mx / w)))], look = RICE_LOOK[age], light = 0.88 + (hash(this.pack.x, col, row, 3) % 100) * 0.0026, tone = look.field.map((t) => t * light * 255)
      across.forEach((v, j) => along.forEach((u, i) => {
        const [x, z] = this.world(col * LONG + u - shift, row * WIDE + v), edge = Math.min(u, LONG - u, v, WIDE - v), k = j * nu + i
        if (x < 0 || z < 0 || x > side || z > side || mask.at(x, z) === NOTHING) { at[k] = -1; return }
        at[k] = o.p.length / 3; const wall = edge < 0.1, inner = edge > WALL.half + 0.1
        o.p.push(x, heightIn(this.heights, this.pack.n, x / side, z / side) + (wall ? WALL.high : 0.05), z); o.n.push(0, 127, 0, 0)
        if (inner) o.f.push(tone[0], tone[1], tone[2], look.wet * 255); else o.f.push(EARTH[0] * (wall ? 280 : 170), EARTH[1] * (wall ? 280 : 170), EARTH[2] * (wall ? 260 : 170), 0)
        o.l.push(inner ? look.high * 0.8 * 127 : 0, 0, 0, 0)
      }))
      for (let j = 0; j < across.length - 1; j++) for (let i = 0; i < nu - 1; i++) { const [a, b, c, d] = [at[j * nu + i], at[j * nu + i + 1], at[(j + 1) * nu + i], at[(j + 1) * nu + i + 1]]; if (a >= 0 && b >= 0 && c >= 0 && d >= 0) o.i.push(a, c, b, b, c, d) }
    }
    return out.map((o) => (o.i.length ? { position: new Float32Array(o.p), normal: new Int8Array(o.n), field: new Uint8Array(o.f), lift: new Uint8Array(o.l), index: new Uint32Array(o.i) } : null))
  }
}
