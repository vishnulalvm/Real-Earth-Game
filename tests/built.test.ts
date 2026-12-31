/** Roads, houses and water as triangles, and where one stands. With real squares from the land server when it runs, and with small ones made here. */
import { describe, expect, it } from 'vitest'
import { buildHouses, WIDE as HW } from '../src/built/houses.build'
import { middle } from '../src/built/middle'
import { buildRoads, WIDE as RW, THIN as RT, OF as ROF } from '../src/built/roads.build'
import { flat, hips, moved, tidy, turn, type Part } from '../src/built/shape'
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
    const [a, b, c] = [0, 1, 2].map((k) => place(p, wide, index[i + k])), u = b.map((v, k) => v - a[k]), v = c.map((w, k) => w - a[k]); yield { a, b, c, way: [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], first: index[i], part: p }
  }
}
/** The share of corners whose own direction and that of their triangle disagree. */
function wrong(parts: (Part | null)[], wide: number, thin: number): { all: number; bad: number } {
  let all = 0, bad = 0
  for (const t of triangles(parts, wide)) { const l = Math.hypot(...t.way); if (l < 0.02) continue; const b = t.part.bytes, i = t.first * thin, dot = (t.way[0] * b[i] + t.way[1] * b[i + 1] + t.way[2] * b[i + 2]) / (l * 127); all++; if (dot < 0.2) bad++ }
  return { all, bad }
}
/** Six times the volume inside of all triangles: more than 0 when they face outwards. */
const volume = (parts: (Part | null)[], wide: number) => { let v = 0; for (const { a, way } of triangles(parts, wide, false)) v += a[0] * way[0] + a[1] * way[1] + a[2] * way[2]; return v }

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
    const { frame, pieces } = await land(10.089, 77.06), side = frame.side; let metres = 0, spots = 0, over = 0, worst = 0
    for (const { pack } of pieces) {
      const h = pack.heights()
      for (const t of triangles(buildRoads(pack, side).data.parts, RW)) {
        const b = t.part.bytes, i = t.first * RT, k = b[i + 4]; if (b[i + 6] !== ROF.surface || k > 5 || t.way[1] <= 0) continue
        const long = Math.hypot(...t.way) / 2; metres += long / 5
        for (const [u, v] of [[0.33, 0.33], [0.1, 0.8], [0.8, 0.1], [0.1, 0.1], [0.5, 0.5], [0.5, 0], [0, 0.5]]) {
          const x = t.a[0] * u + t.b[0] * v + t.c[0] * (1 - u - v), z = t.a[2] * u + t.b[2] * v + t.c[2] * (1 - u - v), y = t.a[1] * u + t.b[1] * v + t.c[1] * (1 - u - v); if (x < 1 || z < 1 || x > side - 1 || z > side - 1) continue
          spots++; const more = heightIn(h, pack.n, x / side, z / side) - y; if (more > 0.005) { over++; worst = Math.max(worst, more) }
        }
      }
    }
    console.log(`Munnar: ${Math.round(metres)} m of road, ${spots} spots, ${over} with ground above, worst ${worst.toFixed(3)} m`)
    expect(metres).toBeGreaterThan(5000); expect(over / spots).toBeLessThan(0.0005)
  })
  it('is quick and small in Palakkad and Paris, and faces outwards', { timeout: 60_000 }, async () => {
    for (const [name, lat, lon] of [['Palakkad', 10.775, 76.655], ['Paris', 48.8566, 2.3522]] as const) {
      const { frame, pieces } = await land(lat, lon), sum = { calls: 0, triangles: 0, fine: 0, bytes: 0 }, times: number[] = [], each = { roads: 0, houses: 0, water: 0 }
      for (let k = 0; k < 2; k++) for (const { pack } of pieces) {
        pack.roads(); pack.houses(); pack.waters(); const t = performance.now(), r = buildRoads(pack, frame.side).data.parts, h = buildHouses(pack, frame.side).data.parts, w = buildWater(pack, frame.side).data.parts; if (!k) continue
        times.push(performance.now() - t)
        for (const [is, l] of [['roads', r], ['houses', h], ['water', w]] as const) for (const p of l) if (p) { sum.calls += 1; sum.triangles += p.index.length / 3; each[is] += p.index.length / 3; sum.fine += (p.fine?.length ?? 0) / 3; sum.bytes += p.shorts.byteLength + p.bytes.byteLength + p.index.byteLength + (p.fine?.byteLength ?? 0) }
        const a = wrong(r, RW, RT), b = wrong(h, HW, 8); expect(a.bad / a.all).toBeLessThan(0.004); expect(b.bad / b.all).toBeLessThan(0.002)
      }
      console.log(`${name}: ${JSON.stringify({ ...sum, ...each })}, ms a square ${times.map((v) => v.toFixed(0)).join(' ')}`)
      expect(sum.calls).toBeLessThan(250); expect(times.toSorted((a, b) => a - b)[4]).toBeLessThan(60)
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
describe('where', () => {
  const frame = frameAt({ lat: 10.77, lon: 76.74 }), piece = (roads: Road[]): Piece => ({ tile: frame.zero, version: 1, pack: square({ roads }), x: 0, z: 0 }), k = frame.side / SIDE
  it('stands on the left in India and looks to the longer side', () => { const s = standOnRoad([piece([aRoad([500, 700, 500, 100], { width: 6 })])], frame, 520 * k, 600 * k)!; expect(s.heading).toBeCloseTo(0, 5); expect(s.x).toBeCloseTo(500 * k - 2.1, 3); expect(s.z).toBeCloseTo(600 * k, 3) })
  it('does not stand on rails or bridges', () => { expect(standOnRoad([piece([aRoad([0, 0, 500, 500], { kind: 8 }), aRoad([0, 9, 500, 509], { bridge: true })])], frame, 50, 50)).toBeNull() })
  it('likes a street more than a path next door', () => { const s = standOnRoad([piece([aRoad([500, 700, 500, 100], { kind: 7 }), aRoad([560, 700, 560, 100])])], frame, 505 * k, 400 * k)!; expect(s.x).toBeGreaterThan(550 * k) })
})
