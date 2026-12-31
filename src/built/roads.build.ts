/** Roads as plain arrays, in the worker: flat bands with round corners and ends, sides that hang down, bridges with a slab, rails and pillars, and railways. The surface is drawn by the shader. */
import { COVER, heightIn, ROAD, type Pack } from '../data/pack'
import { hidden, layRoads, LIFT, type Cut, type Laid } from './lay'
import { regionOf } from './regions'
import { EMPTY, room, Sheet, Streets, transfer, type Part } from './shape'

export const WIDE = 6, THIN = 8
/** Steps of the small numbers: metres across, metres along, and the length after which `along` starts again, a whole number of dashes. */
export const STEP = { across: 500, along: 20, again: 1296, inn: 20 } as const
export const OF = { surface: 0, bank: 1, slab: 2, railing: 3, steel: 4, kerb: 5 } as const
/** Which road lies on top where two cross. By class: paths lowest, then rails, tracks ... and large roads on top. */
export const RANK = [7, 6, 5, 4, 3, 2, 1, 0, 1]
export interface RoadData { parts: (Part | null)[]; region: number }
/** Broad gauge of India and the one of most others, half of it. */
const GAUGE = [0.838, 0.7175]

export function buildRoads(pack: Pack, side: number): { data: RoadData; transfer: Transferable[] } {
  const parts = EMPTY(), all = pack.roads(), region = regionOf(pack), heights = pack.heights(), cover = pack.cover(); if (!all.length) return { data: { parts, region }, transfer: [] }
  const ground = (x: number, z: number) => heightIn(heights, pack.n, x / side, z / side), streets = new Streets(pack, side, 40, (r) => r.kind < 7)
  const town = (x: number, z: number) => { if (!cover) return false; const k = cover.n, c = (v: number) => Math.min(k - 1, Math.max(0, Math.floor((v / side) * k))); return cover.cells[c(z) * k + c(x)] === COVER.built }
  // Four quarters of a square, for roads have few corners. The lowest class comes first, so that soft edges of the larger ones lie over it.
  const half = side / 2, bounds = Array.from({ length: 4 }, (_, i) => { const x = (i & 1) * half, z = (i >> 1) * half; return { low: [x, 1e9, z] as [number, number, number], high: [x + half, -1e9, z + half] as [number, number, number] } })
  const quarter = (ax: number, az: number, bx: number, bz: number) => ((az + bz) / 2 >= half ? 2 : 0) + ((ax + bx) / 2 >= half ? 1 : 0)
  for (const { points: p, width } of all) for (let i = 3; i < p.length; i += 3) {
    const [ax, az, bx, bz] = [p[i - 3] * side, p[i - 1] * side, p[i] * side, p[i + 2] * side], w = width + 2, own = quarter(ax, az, bx, bz), y0 = Math.min(p[i - 2], p[i + 1]) - 3, y1 = Math.max(p[i - 2], p[i + 1]) + 3
    // A piece belongs to the quarter of its middle; when its corner is made round, a bit of it may belong to the next.
    for (let q = 0; q < 4; q++) if (q === own || ((q & 1 ? Math.max(ax, bx) + w > half : Math.min(ax, bx) - w < half) && (q >> 1 ? Math.max(az, bz) + w > half : Math.min(az, bz) - w < half))) {
      const { low, high } = bounds[q]; low[1] = Math.min(low[1], y0); high[1] = Math.max(high[1], y1)
      if (q === own) { low[0] = Math.min(low[0], Math.min(ax, bx) - w); high[0] = Math.max(high[0], Math.max(ax, bx) + w); low[2] = Math.min(low[2], Math.min(az, bz) - w); high[2] = Math.max(high[2], Math.max(az, bz) + w) }
    }
  }
  const sheets = bounds.map((b) => { if (b.low[1] > b.high[1]) return null; const { at, scale } = room(b.low, b.high); return new Sheet(at, scale, WIDE, THIN) })
  const lay = layRoads(pack, side); for (const r of [...lay.roads].sort((a, b) => RANK[a.road.kind] - RANK[b.road.kind] || b.order - a.order)) road(r)
  sheets.forEach((s, i) => { if (s) parts[(i >> 1) * 8 + (i & 1) * 2] = s.done() })
  return { data: { parts, region }, transfer: transfer(parts) }

  function road(own: Laid) {
    const { road: r, w, edge, cuts } = own, rail = r.kind === ROAD.rail, path = r.kind === ROAD.path && !r.bridge, n = cuts.length
    /** How far inside of a leading road, and whether a street opens here: see Cut. */
    let s = null as Sheet | null, nx = 0, ny = 1, nz = 0, of: number = OF.surface, down = 0, inn = -4, open = 0
    /** Height of the surface `k` metres to the left. */
    const high = (c: Cut, k: number) => c.l + (c.r - c.l) * Math.min(1, Math.max(0, (c.aL - k) / (c.aL - c.aR || 1)))
    const put = (x: number, y: number, z: number, across: number, along: number) => {
      const c = s!.corner(x, y, z), i = c * WIDE, j = c * THIN, a = s!.s, b = s!.b
      a[i + 3] = across * STEP.across; a[i + 4] = along * STEP.along; a[i + 5] = w * STEP.across; b[j] = nx * 127; b[j + 1] = ny * 127; b[j + 2] = nz * 127; b[j + 3] = down * 100; b[j + 4] = r.kind + r.surface * 16; b[j + 5] = Math.max(-5, Math.min(6, inn)) * STEP.inn; b[j + 6] = of; b[j + 7] = open * 100; return c
    }
    const up = (a: Cut, b: Cut) => { const l = Math.hypot(b.x - a.x, b.z - a.z) || 1, k = (b.y - a.y) / l; nx = -((b.x - a.x) / l) * k; nz = -((b.z - a.z) / l) * k; ny = 1; const m = Math.hypot(nx, 1, nz); nx /= m; ny /= m; nz /= m }
    /** Faces that stand upright beside the road, looking away from it. */
    const level = (c: Cut, g: number) => { const l = Math.hypot(c.sx, c.sz) || 1; nx = (c.sx / l) * g; ny = 0; nz = (c.sz / l) * g }
    /** The corners of one cut: left and right edge, and below them where the sides end. */
    const row = (c: Cut) => {
      of = OF.surface; down = 0; const [mx, my, mz] = [nx, ny, nz]; inn = c.inL; open = c.openL; const a = put(c.e[0], c.l, c.e[1], c.aL, c.along); inn = c.inR; open = c.openR; put(c.e[2], c.r, c.e[3], c.aR, c.along)
      if (!path) for (const g of [1, -1]) {
        const deep = r.bridge ? 0.7 : 0.5; of = r.bridge ? OF.slab : OF.bank; nx = c.sx * g; ny = r.bridge ? 0.3 : 1.2; nz = c.sz * g; const m = Math.hypot(nx, ny, nz); nx /= m; ny /= m; nz /= m
        const x = c.e[g > 0 ? 0 : 2], z = c.e[g > 0 ? 1 : 3], y = g > 0 ? c.l : c.r; inn = g > 0 ? c.inL : c.inR; open = g > 0 ? c.openL : c.openR
        down = 0; put(x, y, z, edge * g, c.along); down = deep; put(x, y - deep, z, edge * g, c.along)
      }
      nx = mx; ny = my; nz = mz; inn = -4; open = 0; return a
    }
    let last = 0, less = 0
    for (let i = 1; i < n; i++) {
      const a = cuts[i - 1], b = cuts[i]; if (hidden(a) && hidden(b)) { s = null; continue }
      const to = sheets[quarter(a.x, a.z, b.x, b.z)] ?? sheets.find((q) => q)!
      const again = b.along - less > STEP.again
      if (to !== s || again) { if (again) less = Math.floor(a.along / 9) * 9; s = to; up(a, b); last = row({ ...a, along: a.along - less }) }
      up(a, b); const k = row({ ...b, along: b.along - less }), p = last
      s.tri(p + 1, k + 1, k); s.tri(p + 1, k, p)
      if (!path) { s.tri(p + 2, k + 2, k + 3); s.tri(p + 2, k + 3, p + 3); s.tri(p + 4, p + 5, k + 5); s.tri(p + 4, k + 5, k + 4) }
      last = k
    }
    if (rail) rails(cuts)
    if (r.bridge) bridge(cuts)
    else if (!rail) { for (const back of [false, true]) end(back); if (r.kind < 2) kerbs(cuts) }

    /** Half a disc. It fills the corners where roads meet, and rounds off what ends in a field. */
    function end(back: boolean) {
      const c = cuts[back ? n - 1 : 0], hem = 0.3; if (own.goesOn[back ? 1 : 0] || c.x < hem || c.z < hem || c.x > side - hem || c.z > side - hem) return
      const y = (c.l + c.r) / 2, mid = lay.at(c.x, c.z, own, y); if (mid.inn >= edge) return
      const g = back ? 1 : -1, gx = c.gx * g, gz = c.gz * g, e = cuts[back ? n - 2 : 1], l = Math.hypot(c.sx, c.sz), lx = (c.sx / l) * g, lz = (c.sz / l) * g, steps = w > 2 ? 5 : 3, along = c.along % STEP.again
      s = sheets[quarter(e.x, e.z, c.x, c.z)] ?? s; of = OF.surface; down = 0; nx = nz = 0; ny = 1; open = 1; inn = mid.inn; const m = put(c.x, y, c.z, 0, along)
      for (let i = 0; i <= steps; i++) {
        const t = (i / steps) * Math.PI, u = Math.cos(t) * edge, v = Math.sin(t) * edge, x = c.x + lx * u + gx * v, z = c.z + lz * u + gz * v, own_ = high(c, u * g), q = lay.at(x, z, own, own_)
        // On other roads it lies as they do; else as its own road, but nowhere below the ground, also not halfway to the middle.
        const h = Number.isNaN(q.y) ? Math.min(own_ + 0.6, Math.max(own_, ground(x, z) + 0.035, 2 * (ground((x + c.x) / 2, (z + c.z) / 2) + 0.03) - y)) : q.y
        inn = q.inn; put(x, h, z, edge, along + v * g)
        if (i) s!.tri(m, m + i + 1, m + i)
      }
      inn = -4; open = 0
    }
    /** A long bar along the road at `x` metres to the left: its two sides and its top. */
    function bar(a: Cut, b: Cut, x: number, wide: number, y0: number, y1: number, what: number, thin = false) {
      of = what; down = 0; const at = (c: Cut, k: number, y: number, v: number) => put(c.x + c.sx * k, high(c, k) - LIFT + y, c.z + c.sz * k, v, (a.along % STEP.again) + c.along - a.along), l = x + wide / 2, q = x - wide / 2
      if (!thin) for (const [k, g] of [[l, 1], [q, -1]]) { level(a, g); const p = at(a, k, y0, y0); at(b, k, y0, y0); at(b, k, y1, y1); at(a, k, y1, y1); if (g > 0) { s!.tri(p, p + 2, p + 1); s!.tri(p, p + 3, p + 2) } else { s!.tri(p, p + 1, p + 2); s!.tri(p, p + 2, p + 3) } }
      nx = nz = 0; ny = 1; const p = at(a, q, y1, y1); at(b, q, y1, y1); at(b, l, y1, y1); at(a, l, y1, y1); s!.tri(p, p + 1, p + 2); s!.tri(p, p + 2, p + 3)
    }
    function rails(c: Cut[]) { const g = GAUGE[region < 2 ? 0 : 1]; for (let i = 1; i < n; i++) { s = sheets[quarter(c[i - 1].x, c[i - 1].z, c[i].x, c[i].z)] ?? s; for (const x of [g, -g]) bar(c[i - 1], c[i], x, 0.07, LIFT, LIFT + 0.13, OF.steel) } }
    /** Black and yellow stones along large roads in towns, but not across the mouths of other streets. */
    function kerbs(c: Cut[]) {
      const self = streets.roads.indexOf(r)
      for (let i = 1; i < n; i++) {
        const a = c[i - 1], b = c[i], long = b.along - a.along, many = Math.max(1, Math.round(long / 4)); if (!town((a.x + b.x) / 2, (a.z + b.z) / 2)) continue
        const at = (t: number): Cut => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t, sx: a.sx + (b.sx - a.sx) * t, sz: a.sz + (b.sz - a.sz) * t, gx: a.gx, gz: a.gz, along: a.along + long * t, l: a.l + (b.l - a.l) * t, r: a.r + (b.r - a.r) * t, e: a.e, aL: a.aL, aR: a.aR, inL: 0, inR: 0, openL: 0, openR: 0 })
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
        }
      }
      const spans = Math.round(long / 15)
      for (let k = 1; k < spans; k++) {
        const t = (long * k) / spans; let i = 1; while (i < n - 1 && c[i].along < t) i++
        const a = c[i - 1], b = c[i], u = (t - a.along) / (b.along - a.along || 1), x = a.x + (b.x - a.x) * u, z = a.z + (b.z - a.z) * u, y = a.y + (b.y - a.y) * u - 0.64, low = ground(x, z) - 1.5; if (y - low < 3.2) continue
        s = sheets[quarter(a.x, a.z, b.x, b.z)] ?? s; of = OF.slab; down = 0.3; const lx = a.sx, lz = a.sz, hw = Math.max(w * 0.75, 0.5), hl = 0.4
        const p = [[hw, hl], [-hw, hl], [-hw, -hl], [hw, -hl]].map(([m, o]) => [x + lx * m + a.gx * o, z + lz * m + a.gz * o])
        for (let e = 0; e < 4; e++) { const [ax, az] = p[e], [bx, bz] = p[(e + 1) % 4], l = Math.hypot(bx - ax, bz - az); nx = (bz - az) / l; nz = -(bx - ax) / l; ny = 0; const q = put(ax, low, az, 0, 0); put(bx, low, bz, l, 0); put(bx, y, bz, l, 5); put(ax, y, az, 0, 5); s!.tri(q, q + 2, q + 1); s!.tri(q, q + 3, q + 2) }
      }
    }
  }
}
