/** Roads, houses and water as triangles, and where one stands. With real squares from the land server when it runs, and with small ones made here. */
import { describe, expect, it } from 'vitest'
import { buildHouses, OF as HOF, WIDE as HW } from '../src/built/houses.build'
import { middle } from '../src/built/middle'
import { layRoads, surfaceIn, UNDER } from '../src/built/lay'
import { buildRoads, STEP as RSTEP, WIDE as RW, THIN as RT, OF as ROF } from '../src/built/roads.build'
import { flat, hips, inside, moved, tidy, turn, type Part } from '../src/built/shape'
import { buildWater } from '../src/built/water.build'
import { drivesLeft, nameAt, standOnRoad } from '../src/built/where'
import { heightIn, readPack, type House, type Pack, type Road, type Water } from '../src/data/pack'
import { cornerOf, frameAt, toMetres } from '../src/world/geo'
import type { Piece } from '../src/world/parts'

const SIDE = 1200, KERALA = { x: 23370, y: 15398 }
function square(o: { roads?: Road[]; houses?: House[]; waters?: Water[]; x?: number; hill?: (x: number, z: number) => number } = {}): Pack {
  const n = 257, heights = new Float32Array((n + 2) ** 2); for (let j = 0; j < n + 2; j++) for (let i = 0; i < n + 2; i++) heights[j * (n + 2) + i] = o.hill?.(((i - 1) / 256) * SIDE, ((j - 1) / 256) * SIDE) ?? 0
  return { bytes: new ArrayBuffer(0), x: o.x ?? KERALA.x, y: KERALA.y, version: 1, quality: { height: 0, picture: 0, map: 0, all: 0 }, side: SIDE, n, heights: () => heights, picture: () => null, roads: () => o.roads ?? [], houses: () => o.houses ?? [], waters: () => o.waters ?? [], cover: () => null, names: () => [], sources: () => [] }
}
const shares = (l: number[], y?: number) => Float32Array.from(y === undefined ? l.map((v) => v / SIDE) : l.flatMap((v, i) => i % 2 ? [y, v / SIDE] : [v / SIDE]))
const aHouse = (rings: number[][], more: Partial<House> = {}): House => ({ kind: 0, floors: 1, roof: 1, colour: 3, floor: 0, height: 3, seed: 77, rings: rings.map((r) => shares(r)), ...more })
const box = (x: number, z: number, w: number, d: number) => [x, z, x + w, z, x + w, z + d, x, z + d], other = (r: number[]) => { const o: number[] = []; for (let i = r.length - 2; i >= 0; i -= 2) o.push(r[i], r[i + 1]); return o }
const aRoad = (points: number[], more: Partial<Road> = {}): Road => ({ kind: 4, surface: 0, bridge: false, width: 4, name: '', points: shares(points, 0), ...more })
type P3 = [number, number, number]
const place = (p: Part, wide: number, i: number): P3 => [0, 1, 2].map((k) => p.at[k] + p.shorts[i * wide + k] * p.scale) as P3
/** All triangles of the parts: corners, and the way they face. */
function* triangles(parts: (Part | null)[], wide: number, fine = true) {
  for (const p of parts) if (p) for (const index of [p.index, ...(fine && p.fine ? [p.fine] : [])]) for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => place(p, wide, index[i + k])), u = b.map((v, k) => v - a[k]), v = c.map((w, k) => w - a[k]); yield { a, b, c, way: [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], first: index[i], all: [index[i], index[i + 1], index[i + 2]], part: p }
  }
}
/** The share of corners whose own direction and that of their triangle disagree. */
function wrong(parts: (Part | null)[], wide: number, thin: number): { all: number; bad: number } {
  let all = 0, bad = 0
  for (const t of triangles(parts, wide)) { const l = Math.hypot(...t.way); if (l < 0.02) continue; const b = t.part.bytes, i = t.first * thin, dot = (t.way[0] * b[i] + t.way[1] * b[i + 1] + t.way[2] * b[i + 2]) / (l * 127); all++; if (dot < 0) bad++ }
  return { all, bad }
}
/** Six times the volume inside of all triangles: more than 0 when they face outwards. */
const volume = (parts: (Part | null)[], wide: number) => { let v = 0; for (const { a, way } of triangles(parts, wide, false)) v += a[0] * way[0] + a[1] * way[1] + a[2] * way[2]; return v }

/** Upright walls as they are drawn: which house, its three corners, and the way it faces. */
interface Wall { of: string; p: P3[]; nx: number; nz: number }
function walls(parts: (Part | null)[]): Wall[] {
  const out: Wall[] = []
  for (const t of triangles(parts, HW, false)) {
    const of = t.part.bytes[t.first * 8 + 3], i = t.first * HW, s = t.part.shorts, l = Math.hypot(t.way[0], t.way[2]); if ((of !== HOF.wall && of !== HOF.tower) || l < 0.02) continue
    out.push({ of: [s[i + 3], ...[0, 2, 1].map((k, n) => Math.round((s[i + 4 + n] * t.part.scale + t.part.at[k]) * 20))].join(), p: [t.a, t.b, t.c], nx: t.way[0] / l, nz: t.way[2] / l })
  }
  return out
}
/** Puts things on a grid of 8 m on the map. */
function onGrid<T>(all: T[], box: (t: T) => [number, number, number, number]): Map<number, T[]> { const m = new Map<number, T[]>(); for (const t of all) { const [x0, x1, z0, z1] = box(t).map((v) => Math.floor(v / 8)); for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { const k = (x + 99) * 4096 + z + 99, l = m.get(k); if (l) l.push(t); else m.set(k, [t]) } } return m }
const wallGrid = (all: Wall[]) => onGrid(all, ({ p }) => { const x = p.map((q) => q[0]), z = p.map((q) => q[2]); return [Math.min(...x) - 0.2, Math.max(...x) + 0.2, Math.min(...z) - 0.2, Math.max(...z) + 0.2] })
/** Walls of two houses that lie in one plane (within 2 cm), face the same way and cover each other on more than 4 cm: these flicker. */
function doubled(parts: (Part | null)[]): { pairs: number; metres: number } {
  const seen = new Set<string>(), numbers = new Map<Wall, number>(), pairs = new Set<string>(), all = walls(parts); let metres = 0; all.forEach((w, i) => numbers.set(w, i))
  for (const l of wallGrid(all).values()) for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
    const a = l[i], b = l[j]; if (a.of === b.of || a.nx * b.nx + a.nz * b.nz < 0.99) continue
    const key = `${numbers.get(a)},${numbers.get(b)}`; if (seen.has(key)) continue; seen.add(key)
    // Along the wall, up, and out of it, all from the first corner of a. Then b is cut by the three sides of a.
    const on = (q: P3): P3 => [(q[0] - a.p[0][0]) * a.nz - (q[2] - a.p[0][2]) * a.nx, q[1] - a.p[0][1], (q[0] - a.p[0][0]) * a.nx + (q[2] - a.p[0][2]) * a.nz], A = a.p.map(on), way = Math.sign((A[1][0] - A[0][0]) * (A[2][1] - A[0][1]) - (A[1][1] - A[0][1]) * (A[2][0] - A[0][0])); let P = b.p.map(on)
    for (let s = 0; s < 3 && P.length; s++) { const [p, q] = [A[s], A[(s + 1) % 3]], left = (v: P3) => way * ((q[0] - p[0]) * (v[1] - p[1]) - (q[1] - p[1]) * (v[0] - p[0])); P = P.flatMap((v, k) => { const w = P[(k + 1) % P.length], d = left(v), e = left(w), out: P3[] = d >= 0 ? [v] : []; if (d * e < 0) out.push(v.map((c, n) => c + ((w[n] - c) * d) / (d - e)) as P3); return out }) }
    if (P.length < 3) continue
    let area = 0, off = 0, long = 0; P.forEach((v, k) => { const w = P[(k + 1) % P.length]; area += Math.abs(v[0] * w[1] - w[0] * v[1]) * Math.sign(v[0] * w[1] - w[0] * v[1]) / 2; off += v[2] / P.length; for (const u of P) long = Math.max(long, Math.hypot(u[0] - v[0], u[1] - v[1])) })
    area = Math.abs(area); if (Math.abs(off) > 0.02 || area < 0.02 || area / long < 0.04) continue
    pairs.add([a.of, b.of].sort().join('|')); metres += area
  }
  return { pairs: pairs.size, metres }
}
const mean = (l: number[]) => l.reduce((a, b) => a + b) / l.length
/** A calculation that is always the same. Other programs slow it down as much as ours, so times are told by this measure. */
function measure(): number { const t = performance.now(), m = new Map<number, number>(), f = new Float32Array(4096); let s = 0; for (let i = 0; i < 6_000_000; i++) { const h = (Math.imul(i ^ (i >>> 3), 0x9e3779b1) ^ (i << 7)) >>> 0; f[h & 4095] += Math.sqrt(h & 1023); if (!(i & 15)) m.set(h & 65535, i) } for (const v of f) s += v; return s + m.size > 0 ? performance.now() - t : 0 }

describe('outlines', () => {
  it('gives a hip roof to a rectangle, an L and a T, as large as the outline', () => {
    for (const r of [box(0, 0, 12, 8), box(0, 0, 8, 8), [0, 0, 20, 0, 20, 8, 8, 8, 8, 20, 0, 20], [0, 0, 20, 0, 20, 6, 13, 6, 13, 16, 7, 16, 7, 6, 0, 6], [0, 0, 9, 1, 14, 8, 6, 13, -2, 7]]) {
      const h = hips(tidy(r, 1), 0.5)!; expect(h).not.toBeNull(); expect(h.tops).toHaveLength(0)
      expect(h.slopes.reduce((s, q) => s + turn([...q.a, ...q.b, ...q.c, ...q.d]), 0)).toBeCloseTo(turn(moved(tidy(r, 1), 0.5)), 0)
    }
    expect(hips(tidy(box(0, 0, 12, 8), 1), 0)!.deep).toBeCloseTo(4, 3)
  })
  it('stops at a level top when asked', () => { const h = hips(tidy(box(0, 0, 12, 8), 1), 0, 1.5)!; expect(h.tops).toHaveLength(1); expect(turn(h.tops[0]) / 2).toBeCloseTo(9 * 5, 3) })
  it('cuts holes out', () => { const r = [box(0, 0, 10, 10), other(box(3, 3, 4, 4))], t = flat(r), p = r.flat(); let area = 0; for (let i = 0; i < t.length; i += 3) area += Math.abs(turn([0, 1, 2].flatMap((k) => [p[t[i + k] * 2], p[t[i + k] * 2 + 1]]))) / 2; expect(area).toBeCloseTo(84, 4) })
})

describe('houses', () => {
  it('stands with walls around its hole, and nothing over it', () => {
    const { data } = buildHouses(square({ houses: [aHouse([box(100, 100, 20, 20), other(box(107, 107, 6, 6))], { roof: 0, height: 6, floors: 2 })] }), SIDE)
    expect(data.count).toBe(1)
    for (const { a, b, c, way } of triangles(data.parts, HW, false)) if (way[1] > 0.1) { const x = (a[0] + b[0] + c[0]) / 3, z = (a[2] + b[2] + c[2]) / 3; expect(x > 107.1 && x < 112.9 && z > 107.1 && z < 112.9).toBe(false) }
    expect(volume(data.parts, HW)).toBeGreaterThan(0); expect(wrong(data.parts, HW, 8).bad).toBe(0)
  })
  it('makes nothing out of an empty square', () => { for (const b of [buildHouses, buildRoads, buildWater]) { const { data, transfer } = b(square(), SIDE); expect(data.parts.every((p) => p === null)).toBe(true); expect(data.parts).toHaveLength(16); expect(transfer).toHaveLength(0) } expect(middle.build(square(), SIDE).data.parts[0]).toBeNull() })
  it('leaves out damaged outlines', () => { const { data } = buildHouses(square({ houses: [aHouse([[1, 1, 2, 2]]), aHouse([]), aHouse([[5, 5, 5, 5, 5, 5, 5, 5]]), aHouse([[0, 0, 10, 0, 20, 0]])] }), SIDE); expect(data.count).toBe(0) })
})

describe('houses that touch', () => {
  const flatHouse = (r: number[][], height: number, more: Partial<House> = {}) => aHouse(r, { roof: 0, height, floors: 2, seed: Math.round(height * 100), ...more }), made = (houses: House[]) => buildHouses(square({ houses }), SIDE).data.parts
  /** Metres of wall, seen from the front, that are drawn in the plane z = 100 and face to it. */
  const front = (parts: (Part | null)[], y: number, x: number) => walls(parts).filter((w) => w.nz < -0.9 && w.p.every((q) => Math.abs(q[2] - 100) < 0.15)).filter(({ p: [a, b, c] }) => within([a[0], a[2], a[1]], [b[0], b[2], b[1]], [c[0], c[2], c[1]], x, y) !== null).length
  it('have one wall at each place where they share a plane', () => {
    // The low one covers 8 m of the high one, and stands 6 m on its own.
    const parts = made([flatHouse([box(100, 100, 20, 10)], 12), flatHouse([box(112, 100, 14, 12)], 6)]); expect(doubled(parts).pairs).toBe(0)
    for (const [x, y] of [[104.1, 3.2], [115.3, 3.2], [115.3, 9.1], [123.7, 3.2]]) expect(front(parts, y, x)).toBe(1)
    expect(front(parts, 9.1, 123.7)).toBe(0)
  })
  it('keep a wall also when three of them stand a little before each other', () => { const parts = made([flatHouse([box(100, 100, 20, 10)], 12), flatHouse([box(100, 99.98, 20, 12)], 9), flatHouse([box(100, 99.96, 20, 14)], 6)]); expect(doubled(parts).pairs).toBe(0); for (const y of [2.1, 7.6, 10.7]) expect(front(parts, y, 109.3)).toBeGreaterThan(0) })
  it('leave out what stands unseen in another house, but not in its yard', () => {
    const big = flatHouse([box(100, 100, 30, 30), other(box(110, 110, 10, 10))], 9), count = (h: House[]) => new Set(walls(made(h)).map((w) => w.of)).size
    expect(count([big, flatHouse([box(102, 102, 5, 5)], 6)])).toBe(1); expect(count([big, flatHouse([box(112, 112, 5, 5)], 6)])).toBe(2); expect(count([big, flatHouse([box(102, 102, 5, 5)], 15)])).toBe(2); expect(count([big, { ...big }])).toBe(1)
  })
  it('stand as towers with whole storeys, also at 800 m', () => {
    for (const [height, floors] of [[40, 12], [828, 163]]) { const [p] = made([aHouse([box(100, 100, 40, 40)], { height, floors, kind: 1 })]).filter((q) => q !== null), v: number[] = []; for (let i = 0; i < p.shorts.length / HW; i++) if (p.bytes[i * 8 + 3] === HOF.tower) { const y = place(p, HW, i)[1]; v.push(p.shorts[i * HW + 8]); if (y > 1) expect(p.shorts[i * HW + 8] / 128).toBeGreaterThan(p.bytes[i * 8 + 6] * 2 - 0.1) } expect(v.length).toBe(16); expect(Math.max(...v) / 128).toBeGreaterThan(floors * 0.75) }
  })
})

describe('roads', () => {
  it('goes on in the next square without a gap', () => {
    const a = buildRoads(square({ roads: [aRoad([900, 600, SIDE, 640])] }), SIDE).data, b = buildRoads(square({ x: KERALA.x + 1, roads: [aRoad([0, 640, 300, 680])] }), SIDE).data
    const edge = (d: typeof a, x: number) => { const out: string[] = []; for (const p of d.parts) if (p) for (let i = 0; i < p.shorts.length / RW; i++) { const q = place(p, RW, i); if (p.bytes[i * RT + 6] === ROF.surface && Math.abs(q[0] - x) < 0.6) out.push(`${q[1].toFixed(1)},${q[2].toFixed(1)}`) } return [...new Set(out)].sort() }
    expect(edge(a, SIDE)).toHaveLength(2); expect(edge(a, SIDE)).toEqual(edge(b, 0))
  })
  it('has no gap in a bend, and faces up', () => {
    const { data } = buildRoads(square({ roads: [aRoad([100, 100, 200, 100, 200, 200, 120, 160])] }), SIDE), w = wrong(data.parts, RW, RT); expect(w.all).toBeGreaterThan(20); expect(w.bad).toBe(0)
    for (const [x, z] of [[150, 100], [198, 101.5], [200, 150]]) expect([...triangles(data.parts, RW)].some(({ a, b, c, way }) => way[1] > 0 && within(a, b, c, x, z) !== null)).toBe(true)
  })
})
/** The height of a triangle over a place, or null. */
function within(a: P3, b: P3, c: P3, x: number, z: number): number | null { const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]); if (Math.abs(d) < 1e-9) return null; const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d, v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d; return u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6 ? null : a[1] * u + b[1] * v + c[1] * (1 - u - v) }

// The land server of this computer. Without it these are skipped.
const server = process.env.EARTH ?? 'http://localhost:8787', there = await fetch(`${server}/api/world`).then((r) => r.ok, () => false)
async function land(lat: number, lon: number, around = 1) {
  const frame = frameAt({ lat, lon }), pieces: Piece[] = []
  for (let dy = -around; dy <= around; dy++) for (let dx = -around; dx <= around; dx++) { const tile = { x: frame.zero.x + dx, y: frame.zero.y + dy }, r = await fetch(`${server}/api/square/15/${tile.x}/${tile.y}`); const pack = readPack(await r.arrayBuffer()); pieces.push({ tile, version: pack.version, pack, ...cornerOf(frame, tile) }) }
  return { frame, pieces, at: toMetres(frame, { lat, lon }) }
}
describe.runIf(there)('real land', () => {
  it('shows no ground above a road, on 5 km of road in Munnar', { timeout: 60_000 }, async () => {
    const { frame, pieces } = await land(10.089, 77.06), side = frame.side; let metres = 0, spots = 0, over = 0, worst = 0, open = 0, bad = 0
    for (const { pack } of pieces) {
      const h = pack.heights()
      for (const t of triangles(buildRoads(pack, side).data.parts, RW)) {
        const b = t.part.bytes, i = t.first * RT, k = b[i + 4] & 15, inn = t.all.map((c) => b[c * RT + 5] / RSTEP.inn); if (b[i + 6] !== ROF.surface || k > 5 || t.way[1] <= 0) continue
        const long = Math.hypot(...t.way) / 2; metres += long / 5
        for (const [u, v] of [[0.33, 0.33], [0.1, 0.8], [0.8, 0.1], [0.1, 0.1], [0.5, 0.5], [0.5, 0], [0, 0.5]]) {
          const x = t.a[0] * u + t.b[0] * v + t.c[0] * (1 - u - v), z = t.a[2] * u + t.b[2] * v + t.c[2] * (1 - u - v), y = t.a[1] * u + t.b[1] * v + t.c[1] * (1 - u - v); if (x < 1 || z < 1 || x > side - 1 || z > side - 1) continue
          // What lies under a larger road is not drawn.
          if (inn[0] * u + inn[1] * v + inn[2] * (1 - u - v) > UNDER) continue
          spots++; const more = heightIn(h, pack.n, x / side, z / side) - y; if (inn.every((v) => v < -3.4)) { open++; if (more > 0.02) bad++ } if (more > 0.005) { over++; worst = Math.max(worst, more) }
        }
      }
    }
    console.log(`Munnar: ${Math.round(metres)} m of road, ${spots} spots, ${over} with ground above, worst ${worst.toFixed(3)} m. Away from larger roads: ${open} spots, ${bad} with ground above`)
    expect(metres).toBeGreaterThan(5000); expect(bad / open).toBeLessThan(0.0006); expect(over / spots).toBeLessThan(0.0016)
  })
  it('lays all roads as one surface: where two overlap they have the same height', { timeout: 60_000 }, async () => {
    for (const [name, lat, lon, most] of [['Palakkad', 10.775, 76.655, 0.015], ['Munnar', 10.089, 77.06, 0.12]] as const) {
      const { frame, pieces } = await land(lat, lon), side = frame.side; let spots = 0, over = 0, raw = 0, high = 0, worst = 0
      for (const { pack } of pieces) {
        const seen = new Map<number, { road: Road; bridge: boolean; y: number; own: number }[]>()
        for (const { road, cuts } of layRoads(pack, side).roads) for (let i = 1; i < cuts.length; i++) {
          const a = cuts[i - 1], b = cuts[i], L = (c: typeof a): [P3, number, number] => [[c.e[0], c.l, c.e[1]], c.inL, c.y], R = (c: typeof a): [P3, number, number] => [[c.e[2], c.r, c.e[3]], c.inR, c.y]
          for (const [p, q, r] of [[R(a), R(b), L(b)], [R(a), L(b), L(a)]]) {
            const xs = [p[0][0], q[0][0], r[0][0]], zs = [p[0][2], q[0][2], r[0][2]], of = (k: 1 | 2, x: number, z: number) => within([p[0][0], p[k], p[0][2]], [q[0][0], q[k], q[0][2]], [r[0][0], r[k], r[0][2]], x, z)!
            for (let x = Math.ceil(Math.min(...xs)); x <= Math.max(...xs); x++) for (let z = Math.ceil(Math.min(...zs)); z <= Math.max(...zs); z++) {
              const y = within(p[0], q[0], r[0], x, z); if (y === null || of(1, x, z) > UNDER) continue
              const own = of(2, x, z), k = (x + 99) * 4096 + z + 99, list = seen.get(k) ?? []; seen.set(k, list)
              for (const o of list) { const d = Math.abs(o.y - y); if (o.road === road || Math.abs(o.own - own) > (o.bridge || road.bridge ? 1 : 6)) continue; spots++; if (Math.abs(o.own - own) > 0.05) raw++; if (d > 0.05) over++; if (d > 0.1) high++; worst = Math.max(worst, d) }
              list.push({ road, bridge: road.bridge, y, own })
            }
          }
        }
      }
      console.log(`${name}: ${spots} spots where two roads overlap, more than 5 cm apart ${((over / spots) * 100).toFixed(1)}% (in the package ${((raw / spots) * 100).toFixed(0)}%), more than 10 cm ${((high / spots) * 100).toFixed(1)}%, worst ${worst.toFixed(2)} m`)
      expect(spots).toBeGreaterThan(500); expect(over / spots).toBeLessThan(most)
    }
  })
  it('has no two walls in one plane in Paris, and no hole where one was left out', { timeout: 60_000 }, async () => {
    for (const [name, lat, lon] of [['Paris', 48.8556, 2.3492], ['Paris, Eiffel Tower', 48.8584, 2.2945]] as const) {
      const { frame, pieces } = await land(lat, lon), side = frame.side; let pairs = 0, metres = 0, spots = 0, holes = 0
      for (const { pack } of pieces) {
        const { parts } = buildHouses(pack, side).data, d = doubled(parts), grid = wallGrid(walls(parts)); pairs += d.pairs; metres += d.metres
        const all = pack.houses().map((h) => ({ h, r: tidy(h.rings[0], side) })).filter(({ h, r }) => r.length && turn(r) >= 4 && h.height > 0.5), towns = onGrid(all, ({ r }) => { const x = r.filter((_, i) => !(i & 1)), z = r.filter((_, i) => i & 1); return [Math.min(...x), Math.max(...x), Math.min(...z), Math.max(...z)] })
        for (const own of all) for (let i = 0; i < own.r.length; i += 2) for (const up of [0.4, 0.9]) {
          // In the middle of every wall of the package there is a wall, or it lies inside of another house.
          const { h, r } = own, j = (i + 2) % r.length, x = (r[i] + r[j]) / 2, z = (r[i + 1] + r[j + 1]) / 2, y = h.floor + h.height * up, l = Math.hypot(r[j] - r[i], r[j + 1] - r[i + 1]), dx = (r[j] - r[i]) / l, dz = (r[j + 1] - r[i + 1]) / l, k = (Math.floor(x / 8) + 99) * 4096 + Math.floor(z / 8) + 99; spots++
          const wall = grid.get(k)?.some((w) => { if (Math.abs((x - w.p[0][0]) * w.nx + (z - w.p[0][2]) * w.nz) > 0.2) return false; const on = (q: P3): P3 => [(q[0] - x) * dx + (q[2] - z) * dz, 0, q[1]], [a, b, c] = w.p.map(on); return within(a, b, c, 0, y) !== null })
          if (!wall && !towns.get(k)?.some((o) => o !== own && o.h.floor + o.h.height > y - 0.1 && inside(o.r, x - dz * 0.12, z + dx * 0.12))) holes++
        }
      }
      console.log(`${name}: ${pairs} pairs of walls in one plane (${metres.toFixed(1)} m2), ${holes} holes at ${spots} spots`)
      expect(pairs).toBe(0); expect(holes / spots).toBeLessThan(0.0005)
    }
  })
  it('is quick and small in Palakkad and Paris, and faces outwards', { timeout: 60_000 }, async () => {
    // The measure takes 18 ms on a quiet M2: Palakkad stays under 60 ms, Paris with three times as many roads and paths under 100 ms.
    for (const [name, lat, lon, most] of [['Palakkad', 10.775, 76.655, 3.3], ['Paris', 48.8566, 2.3522, 5.5]] as const) {
      const { frame, pieces } = await land(lat, lon), sum = { calls: 0, triangles: 0, fine: 0, bytes: 0 }, times: number[] = [], units: number[] = [], each = { roads: 0, houses: 0, water: 0 }
      for (const { pack } of pieces) {
        // The best of four: what the others took longer, other programs took. The roads are kept for each pack, so a new one is made each time.
        const own: number[] = [], unit: number[] = [], make = () => { const p = readPack(pack.bytes); p.roads(); p.houses(); p.waters(); unit.push(measure()); const t = performance.now(), out = [buildRoads(p, frame.side).data.parts, buildHouses(p, frame.side).data.parts, buildWater(p, frame.side).data.parts]; own.push(performance.now() - t); return out }
        make(); make(); make(); const [r, h, w] = make(); times.push(Math.min(...own)); units.push(Math.min(...unit))
        for (const [is, l] of [['roads', r], ['houses', h], ['water', w]] as const) for (const p of l) if (p) { sum.calls += 1; sum.triangles += p.index.length / 3; each[is] += p.index.length / 3; sum.fine += (p.fine?.length ?? 0) / 3; sum.bytes += p.shorts.byteLength + p.bytes.byteLength + p.index.byteLength + (p.fine?.byteLength ?? 0) }
        const a = wrong(r, RW, RT), b = wrong(h, HW, 8); expect(a.bad / a.all).toBeLessThan(0.004); expect(b.bad / b.all).toBeLessThan(0.002)
      }
      console.log(`${name}: ${JSON.stringify({ ...sum, ...each })}, ms a square ${times.map((v) => v.toFixed(0)).join(' ')} (mean ${mean(times).toFixed(1)}), the measure took ${mean(units).toFixed(1)} ms`)
      expect(sum.calls).toBeLessThan(250); expect(mean(times) / mean(units)).toBeLessThan(most)
    }
  })
  it('stands at the side of a street', { timeout: 60_000 }, async () => {
    for (const [lat, lon, left] of [[10.775, 76.655, true], [48.8566, 2.3522, false]] as const) {
      const { frame, pieces, at } = await land(lat, lon), s = standOnRoad(pieces, frame, at.x, at.z)!; expect(s).not.toBeNull(); expect(Math.hypot(s.x - at.x, s.z - at.z)).toBeLessThan(160); expect(drivesLeft(lat, lon)).toBe(left)
      // Its middle line lies to the right hand in India, to the left in France.
      const [rx, rz] = [Math.cos(s.heading), Math.sin(s.heading)], near = (k: number) => standOnRoad(pieces, frame, s.x + rx * k, s.z + rz * k); expect(near(0)).not.toBeNull(); console.log(lat, s, nameAt(pieces, frame, s.x, s.z))
    }
  })
})
describe('one surface', () => {
  // A side street climbs to a large road that runs up a slope of 10%.
  const large = aRoad([600, 200, 600, 1000], { kind: 1, width: 8 }), small = aRoad([600, 600, 700, 640], { kind: 4, width: 5 }), slope = (z: number) => 50 + (z - 600) * 0.1; for (const r of [large, small]) for (let i = 0; i < r.points.length; i += 3) r.points[i + 1] = r === large ? slope(r.points[i + 2] * SIDE) : 50 + i * 0.5
  const pack = square({ roads: [small, large], hill: (_, z) => slope(z) - 3 }), laid = layRoads(pack, SIDE).roads, side_ = laid.find((r) => r.road === small)!, lead = laid.find((r) => r.road === large)!
  it('lets the larger road lead, and brings the smaller one to its height', () => {
    for (const c of lead.cuts) { expect(c.l).toBeCloseTo(slope(c.z) + 0.06, 1); expect(c.r).toBeCloseTo(slope(c.z) + 0.06, 1) }
    const seam = side_.cuts.filter((c) => Math.abs(c.inL) < 0.1); expect(seam.length).toBeGreaterThan(0); for (const c of seam) expect(Math.abs(c.l - slope(c.e[1]) - 0.06)).toBeLessThan(0.05)
    expect(side_.cuts.at(-1)!.l).toBeCloseTo(side_.cuts.at(-1)!.y + 0.06, 3)
  })
  it('marks the mouth of the side street, and only on its own side', () => { expect(lead.cuts.some((c) => c.openL + c.openR === 1)).toBe(true); expect(lead.cuts.some((c) => c.openL + c.openR === 2)).toBe(false); expect(lead.cuts[0].openL + lead.cuts[0].openR).toBe(0) })
  it('gives the solid world the same surface, once at each place', () => {
    const s = surfaceIn(pack, SIDE, 0, 0, SIDE, SIDE), at = (x: number, z: number) => { const out: number[] = []; for (let i = 0; i < s.index.length; i += 3) { const [a, b, c] = [0, 1, 2].map((k) => [...s.points.subarray(s.index[i + k] * 3, s.index[i + k] * 3 + 3)] as P3), y = within(a, b, c, x, z); if (y !== null) out.push(y) } return out }
    expect(at(601, 600.7).length).toBeLessThanOrEqual(2); for (const y of at(602.2, 601.1)) expect(y).toBeCloseTo(slope(601.1) + 0.06, 1); expect(at(650, 620).length).toBeGreaterThan(0); expect(at(700, 300)).toHaveLength(0)
  })
})
describe('where', () => {
  const frame = frameAt({ lat: 10.77, lon: 76.74 }), piece = (roads: Road[]): Piece => ({ tile: frame.zero, version: 1, pack: square({ roads }), x: 0, z: 0 }), k = frame.side / SIDE
  it('stands on the left in India and looks to the longer side', () => { const s = standOnRoad([piece([aRoad([500, 700, 500, 100], { width: 6 })])], frame, 520 * k, 600 * k)!; expect(s.heading).toBeCloseTo(0, 5); expect(s.x).toBeCloseTo(500 * k - 2.1, 3); expect(s.z).toBeCloseTo(600 * k, 3) })
  it('does not stand on rails or bridges', () => { expect(standOnRoad([piece([aRoad([0, 0, 500, 500], { kind: 8 }), aRoad([0, 9, 500, 509], { bridge: true })])], frame, 50, 50)).toBeNull() })
  it('likes a street more than a path next door', () => { const s = standOnRoad([piece([aRoad([500, 700, 500, 100], { kind: 7 }), aRoad([560, 700, 560, 100])])], frame, 505 * k, 400 * k)!; expect(s.x).toBeGreaterThan(550 * k) })
})
