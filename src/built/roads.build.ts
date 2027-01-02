/** Roads as plain arrays, in the worker: flat bands with round corners and ends, sides that hang down, bridges with a slab, rails and pillars, and railways. The surface is drawn by the shader. */
import { COVER, heightIn, ROAD, type Pack } from '../data/pack'
import { layRoads, LIFT, type Cut, type Laid } from './lay'
import { REGIONS, regionOf } from './regions'
import { EMPTY, room, Sheet, Streets, transfer, type Part } from './shape'
import { across, SEVEN } from './skin'
import { SOLID, solid } from './solid'

export const WIDE = 6, THIN = 8
/** Steps of the small numbers: metres across, metres along, and the length after which `along` starts again, a whole number of dashes. */
export const STEP = { across: 500, along: 20, again: 1296, inn: 20 } as const
export const OF = { surface: 0, bank: 1, slab: 2, railing: 3, steel: 4, kerb: 5 } as const
/** Which road lies on top where two cross. By class: paths lowest, then rails, tracks ... and large roads on top. */
export const RANK = [7, 6, 5, 4, 3, 2, 1, 0, 1]
export interface RoadData { parts: (Part | null)[]; region: number; /** Railings and pillars of bridges, for the physics: see solid.ts. */ solids: Float32Array }
/** Broad gauge of India and the one of most others, half of it. */
const GAUGE = [0.838, 0.7175]

export function buildRoads(pack: Pack, side: number): { data: RoadData; transfer: Transferable[] } {
  const parts = EMPTY(), all = pack.roads(), region = regionOf(pack), heights = pack.heights(), cover = pack.cover(); if (!all.length) return { data: { parts, region, solids: new Float32Array(0) }, transfer: [] }
  const hard: number[] = []
  const ground = (x: number, z: number) => heightIn(heights, pack.n, x / side, z / side), streets = new Streets(pack, side, 40, (r) => r.kind < 7)
  const town = (x: number, z: number) => { if (!cover) return false; const k = cover.n, c = (v: number) => Math.min(k - 1, Math.max(0, Math.floor((v / side) * k))); return cover.cells[c(z) * k + c(x)] === COVER.built }
  // Four quarters of a square, for roads have few corners. The lowest class comes first, so that soft edges of the larger ones lie over it.
  const half = side / 2, bounds = Array.from({ length: 4 }, (_, i) => { const x = (i & 1) * half, z = (i >> 1) * half; return { low: [x, 1e9, z] as [number, number, number], high: [x + half, -1e9, z + half] as [number, number, number] } })
  const quarter = (ax: number, az: number, bx: number, bz: number) => ((az + bz) / 2 >= half ? 2 : 0) + ((ax + bx) / 2 >= half ? 1 : 0)
  const lay = layRoads(pack, side), take = (q: number, x: number, y: number, z: number) => { const { low, high } = bounds[q]; if (x < low[0]) low[0] = x; if (x > high[0]) high[0] = x; if (y < low[1]) low[1] = y; if (y > high[1]) high[1] = y; if (z < low[2]) low[2] = z; if (z > high[2]) high[2] = z }
  // A long piece reaches far out of the quarter that it belongs to: what does not fit into its 16 bits would come out at the other end of the square.
  for (const { cuts, skin: { corners: c, index }, edge } of lay.roads) {
    for (let i = 1; i < cuts.length; i++) { const a = cuts[i - 1], b = cuts[i], q = quarter(a.x, a.z, b.x, b.z), y = Math.min(a.l, a.r, b.l, b.r), far = edge * 2 + 1; take(q, Math.min(a.x, b.x) - far, Math.min(y - 12, ground(a.x, a.z) - 3, ground(b.x, b.z) - 3), Math.min(a.z, b.z) - far); take(q, Math.max(a.x, b.x) + far, y + 5, Math.max(a.z, b.z) + far) }
    for (let i = 0; i < index.length; i += 3) { const a = index[i] * SEVEN, b = index[i + 1] * SEVEN, d = index[i + 2] * SEVEN, q = quarter((c[a] + c[b]) / 2, (c[a + 2] + c[b + 2]) / 2, c[d], c[d + 2]); take(q, c[a], c[a + 1], c[a + 2]); take(q, c[b], c[b + 1], c[b + 2]); take(q, c[d], c[d + 1], c[d + 2]) }
  }
  const sheets = bounds.map((b) => { if (b.low[1] > b.high[1]) return null; const { at, scale } = room(b.low, b.high); return new Sheet(at, scale, WIDE, THIN) })
  for (const r of [...lay.roads].sort((a, b) => RANK[a.road.kind] - RANK[b.road.kind] || b.order - a.order)) road(r)
  sheets.forEach((s, i) => { if (s) parts[(i >> 1) * 8 + (i & 1) * 2] = s.done() })
  const solids = Float32Array.from(hard)
  return { data: { parts, region, solids }, transfer: solids.length ? [...transfer(parts), solids.buffer as ArrayBuffer] : transfer(parts) }

  function road(own: Laid) {
    const { road: r, w, edge, cuts } = own, rail = r.kind === ROAD.rail, path = r.kind === ROAD.path && !r.bridge, n = cuts.length
    /** How far inside of a leading road, and whether a street opens here: see Cut. */
    let s = null as Sheet | null, nx = 0, ny = 1, nz = 0, of: number = OF.surface, down = 0, inn = -4, open = 0
    /** Height of the surface `k` metres to the left. */
    const high = (c: Cut, k: number) => across(c, (edge - k) / (2 * edge))
    const put = (x: number, y: number, z: number, left: number, along: number) => {
      const c = s!.corner(x, y, z), i = c * WIDE, j = c * THIN, a = s!.s, b = s!.b
      a[i + 3] = left * STEP.across; a[i + 4] = along * STEP.along; a[i + 5] = w * STEP.across; b[j] = nx * 127; b[j + 1] = ny * 127; b[j + 2] = nz * 127; b[j + 3] = down * 100; b[j + 4] = r.kind + r.surface * 16; b[j + 5] = Math.max(-5, Math.min(6, inn)) * STEP.inn; b[j + 6] = of; b[j + 7] = open * 100; return c
    }
    /** Faces that stand upright beside the road, looking away from it. */
    const level = (c: Cut, g: number) => { const l = Math.hypot(c.sx, c.sz) || 1; nx = (c.sx / l) * g; ny = 0; nz = (c.sz / l) * g }
    skin()
    for (const g of [1, -1]) side_(g)
    if (rail) rails(cuts)
    if (r.bridge) bridge(cuts)
    else if (!rail && r.kind < 2) kerbs(cuts)

    /** The surface, and banks to roads beside it that lie higher or lower: the triangles that lay.ts has made. */
    function skin() {
      const { corners: c, index, top, banks, solid } = own.skin, m = c.length / SEVEN, way = new Float32Array(m * 3), place = new Int32Array(m), where = new Int32Array(m).fill(-1), three = [0, 0, 0]
      for (let i = 0; i < index.length; i += 3) { const a = index[i] * SEVEN, b = index[i + 1] * SEVEN, d = index[i + 2] * SEVEN, ux = c[b] - c[a], uy = c[b + 1] - c[a + 1], uz = c[b + 2] - c[a + 2], vx = c[d] - c[a], vy = c[d + 1] - c[a + 1], vz = c[d + 2] - c[a + 2]; for (let k = 0; k < 3; k++) { const o = index[i + k] * 3; way[o] += uy * vz - uz * vy; way[o + 1] += uz * vx - ux * vz; way[o + 2] += ux * vy - uy * vx } }
      for (let i = 0; i < index.length; i += 3) {
        const a = index[i] * SEVEN, b = index[i + 1] * SEVEN, d = index[i + 2] * SEVEN, q = quarter((c[a] + c[b]) / 2, (c[a + 2] + c[b + 2]) / 2, c[d], c[d + 2]), to = sheets[q] ? q : sheets.findIndex((o) => o), again = Math.max(0, Math.floor(Math.min(c[a + 4], c[b + 4], c[d + 4]) / STEP.again)), key = again * 4 + to; s = sheets[to]!
        of = i >= top && i < solid ? OF.bank : OF.surface; const slope = i >= banks && i < solid
        // A corner is written once for each quarter of the square, the last one is remembered.
        for (let j = 0; j < 3; j++) { const k = index[i + j]; if (where[k] !== key) { const e = k * SEVEN, x = way[k * 3], y = way[k * 3 + 1], z = way[k * 3 + 2], l = Math.sqrt(x * x + y * y + z * z) || 1; nx = x / l; ny = y / l; nz = z / l; inn = c[e + 5]; open = c[e + 6]; down = !of ? 0 : slope && Math.abs(c[e + 3]) > edge + 0.01 ? 0.05 : 0.5; /* a slope wears out at its foot */ where[k] = key; place[k] = put(c[e], c[e + 1], c[e + 2], c[e + 3], c[e + 4] - again * STEP.again) } three[j] = place[k] }
        s.tri(three[0], three[1], three[2])
      }
      inn = -4; open = down = 0
    }
    /** The side that hangs down from its left (1) or right (-1) edge, to the ground where that is not far below. */
    function side_(g: number) {
      let last = -1, less = 0, bare = false; s = null
      const row = (c: Cut) => {
        const k = g > 0 ? 0 : 2, x = c.e[k], z = c.e[k + 1], y = g > 0 ? c.l : c.r, deep = r.bridge ? 0.7 : 0.5, foot = r.bridge || c.bank[g > 0 ? 0 : 1] ? deep : Math.max(deep, Math.min(9, y - ground(x, z) + 0.2)); of = r.bridge ? OF.slab : OF.bank; inn = g > 0 ? c.inL : c.inR; open = g > 0 ? c.openL : c.openR
        nx = c.sx * g; ny = r.bridge ? 0.3 : 1.2; nz = c.sz * g; const m = Math.hypot(nx, ny, nz); nx /= m; ny /= m; nz /= m
        down = 0; const n = put(x, y, z, edge * g, c.along - less); down = deep; put(x, y - deep, z, edge * g, c.along - less); put(x, y - foot, z, edge * g, c.along - less); return { n, more: foot > deep + 0.01, bare: path && foot < 0.55 }
      }
      let tall = false
      for (let i = 1; i < n; i++) {
        const a = cuts[i - 1], b = cuts[i]; if (g > 0 ? a.inL > 0 && b.inL > 0 : a.inR > 0 && b.inR > 0) { s = null; continue }
        const to = sheets[quarter(a.x, a.z, b.x, b.z)] ?? sheets.find((q) => q)!, again = b.along - less > STEP.again
        if (to !== s || again) { if (again) less = Math.floor(a.along / 9) * 9; s = to; const p = row(a); last = p.n; tall = p.more; bare = p.bare }
        const q = row(b), k = q.n, more = q.more, p = last, none = bare && q.bare; last = k; bare = q.bare; if (none) { tall = more; continue }
        if (g > 0) { s.tri(p, k, k + 1); s.tri(p, k + 1, p + 1) } else { s.tri(p, p + 1, k + 1); s.tri(p, k + 1, k) }
        if (tall || more) { if (g > 0) { s.tri(p + 1, k + 1, k + 2); s.tri(p + 1, k + 2, p + 2) } else { s.tri(p + 1, p + 2, k + 2); s.tri(p + 1, k + 2, k + 1) } }
        tall = more
      }
      inn = -4; open = down = 0
    }
    /** A long bar along the road at `x` metres to the left: its two sides and its top. */
    function bar(a: Cut, b: Cut, x: number, wide: number, y0: number, y1: number, what: number, thin = false) {
      of = what; down = 0; const at = (c: Cut, k: number, y: number, v: number) => put(c.x + c.sx * k, high(c, k) - LIFT + y, c.z + c.sz * k, v, (a.along % STEP.again) + c.along - a.along), l = x + wide / 2, q = x - wide / 2
      if (!thin) for (const [k, g] of [[l, 1], [q, -1]]) { level(a, g); const p = at(a, k, y0, y0); at(b, k, y0, y0); at(b, k, y1, y1); at(a, k, y1, y1); if (g > 0) { s!.tri(p, p + 2, p + 1); s!.tri(p, p + 3, p + 2) } else { s!.tri(p, p + 1, p + 2); s!.tri(p, p + 2, p + 3) } }
      nx = nz = 0; ny = 1; const p = at(a, q, y1, y1); at(b, q, y1, y1); at(b, l, y1, y1); at(a, l, y1, y1); s!.tri(p, p + 1, p + 2); s!.tri(p, p + 2, p + 3)
    }
    function rails(c: Cut[]) { const g = GAUGE[REGIONS[region].broad ? 0 : 1]; for (let i = 1; i < n; i++) { s = sheets[quarter(c[i - 1].x, c[i - 1].z, c[i].x, c[i].z)] ?? s; for (const x of [g, -g]) bar(c[i - 1], c[i], x, 0.07, LIFT, LIFT + 0.13, OF.steel) } }
    /** Black and yellow stones along large roads in towns, but not across the mouths of other streets. */
    function kerbs(c: Cut[]) {
      const self = streets.roads.indexOf(r)
      for (let i = 1; i < n; i++) {
        const a = c[i - 1], b = c[i], long = b.along - a.along, many = Math.max(1, Math.round(long / 4)); if (!town((a.x + b.x) / 2, (a.z + b.z) / 2)) continue
        const at = (t: number): Cut => ({ ...a, x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t, sx: a.sx + (b.sx - a.sx) * t, sz: a.sz + (b.sz - a.sz) * t, along: a.along + long * t, h: [0, 0.25, 0.5, 0.75, 1].map((q) => across(a, q) + (across(b, q) - across(a, q)) * t) })
        for (const g of [1, -1]) { let from = -1; for (let k = 0; k <= many; k++) {
          const m = at((k + 0.5) / many), free = k < many && !streets.nearest(m.x + m.sx * g * w, m.z + m.sz * g * w, 1.6, self); if (free && from < 0) from = k
          if (!free && from >= 0) { s = sheets[quarter(a.x, a.z, b.x, b.z)] ?? s; bar(at(from / many), at(k / many), g * (w + 0.09), 0.2, -0.1, LIFT + 0.13, OF.kerb); from = -1 }
        } }
      }
    }
    function bridge(c: Cut[]) {
      const long = c[n - 1].along, tall = r.kind === ROAD.path ? 0.95 : 1.02
      for (let i = 1; i < n; i++) {
        const a = c[i - 1], b = c[i]; s = sheets[quarter(a.x, a.z, b.x, b.z)] ?? s
        // From below.
        of = OF.slab; down = 0.7; nx = nz = 0; ny = -1; const at = (q: Cut, k: number) => put(q.x + q.sx * k, high(q, k) - 0.7, q.z + q.sz * k, k, (a.along % STEP.again) + q.along - a.along), p = at(a, w); at(b, w); at(b, -w); at(a, -w); s!.tri(p, p + 1, p + 2); s!.tri(p, p + 2, p + 3)
        if (!rail) for (const g of [1, -1]) {
          // One thin face, out of which the shader cuts posts and bars, and a hand rail on it.
          if (g > 0 ? Math.max(a.inL, b.inL) > 0.05 || (a.openL && b.openL) : Math.max(a.inR, b.inR) > 0.05 || (a.openR && b.openR)) continue
          const x = g * (w - 0.12); of = OF.railing; level(a, g); const q = (e: Cut, y: number) => put(e.x + e.sx * x, high(e, x) + y, e.z + e.sz * x, y, (a.along % STEP.again) + e.along - a.along), k = q(a, 0); q(b, 0); q(b, tall); q(a, tall); if (g > 0) { s!.tri(k, k + 2, k + 1); s!.tri(k, k + 3, k + 2) } else { s!.tri(k, k + 1, k + 2); s!.tri(k, k + 2, k + 3) }
          bar(a, b, x, 0.14, LIFT + tall - 0.08, LIFT + tall, OF.slab)
          solid(hard, SOLID.rail, [a.x + a.sx * x, high(a, x), a.z + a.sz * x], [b.x + b.sx * x, high(b, x), b.z + b.sz * x], 0.07, tall)
        }
      }
      const spans = Math.round(long / 15)
      for (let k = 1; k < spans; k++) {
        const t = (long * k) / spans; let i = 1; while (i < n - 1 && c[i].along < t) i++
        const a = c[i - 1], b = c[i], u = (t - a.along) / (b.along - a.along || 1), x = a.x + (b.x - a.x) * u, z = a.z + (b.z - a.z) * u, y = a.y + (b.y - a.y) * u - 0.64, low = ground(x, z) - 1.5; if (y - low < 3.2) continue
        s = sheets[quarter(a.x, a.z, b.x, b.z)] ?? s; of = OF.slab; down = 0.3; const lx = a.sx, lz = a.sz, hw = Math.max(w * 0.75, 0.5), hl = 0.4
        solid(hard, SOLID.pillar, [x - lx * hw, low, z - lz * hw], [x + lx * hw, low, z + lz * hw], hl, y - low)
        const p = [[hw, hl], [-hw, hl], [-hw, -hl], [hw, -hl]].map(([m, o]) => [x + lx * m + a.gx * o, z + lz * m + a.gz * o])
        for (let e = 0; e < 4; e++) { const [ax, az] = p[e], [bx, bz] = p[(e + 1) % 4], l = Math.hypot(bx - ax, bz - az); nx = (bz - az) / l; nz = -(bx - ax) / l; ny = 0; const q = put(ax, low, az, 0, 0); put(bx, low, bz, l, 0); put(bx, y, bz, l, 5); put(ax, y, az, 0, 5); s!.tri(q, q + 2, q + 1); s!.tri(q, q + 3, q + 2) }
      }
    }
  }
}
