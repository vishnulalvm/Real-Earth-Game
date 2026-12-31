import { beforeAll, describe, expect, it } from 'vitest'
import { COVER, WATER, readPack } from '../src/data/pack'
import { cornerOf, frameAt, toMetres, type Place } from '../src/world/geo'
import { findFarm, type Found } from '../src/farm/find'
import type { Piece } from '../src/world/parts'

/** Real land from the server on this computer. Where it does not run, nothing is tested. */
const SERVER = process.env.EARTH ?? 'http://localhost:8787'
const there = await fetch(`${SERVER}/api/world`, { signal: AbortSignal.timeout(2000) }).then((r) => r.ok, () => false)
async function land(place: Place): Promise<{ pieces: Piece[]; side: number; x: number; z: number }> {
  const frame = frameAt(place), pieces = await Promise.all(Array.from({ length: 9 }, async (_, i) => { const tile = { x: frame.zero.x + (i % 3) - 1, y: frame.zero.y + Math.floor(i / 3) - 1 }, r = await fetch(`${SERVER}/api/square/15/${tile.x}/${tile.y}`); if (!r.ok) throw Error(await r.text()); const pack = readPack(await r.arrayBuffer()); return { tile, version: pack.version, pack, ...cornerOf(frame, tile) } }))
  return { pieces, side: frame.side, ...toMetres(frame, place) }
}
const to = (px: number, pz: number, ax: number, az: number, bx: number, bz: number) => { const dx = bx - ax, dz = bz - az, t = Math.min(1, Math.max(0, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(ax + dx * t - px, az + dz * t - pz) }

describe.skipIf(!there)('the land of the farm, on real packages', () => {
  for (const [name, place] of [['Palakkad', { lat: 10.77, lon: 76.74 }], ['near Alathur', { lat: 10.65, lon: 76.54 }]] as [string, Place][]) describe(name, () => {
    let l: Awaited<ReturnType<typeof land>>, f: Found, took = 0
    beforeAll(async () => { l = await land(place); const a = performance.now(); f = findFarm(l.pieces, l.side, l.x, l.z)!; took = performance.now() - a; expect(f).not.toBeNull(); console.log(name, `${took.toFixed(0)} ms; field ${Math.hypot(f.field.x - l.x, f.field.z - l.z).toFixed(0)} m away, slope ${(Math.hypot(...f.field.up) * 100).toFixed(2)} %; market ${Math.hypot(f.market.x - f.yard.x, f.market.z - f.yard.z).toFixed(0)} m away, ${f.metres} m by road, ${f.way.length} points`, JSON.stringify(f.field), JSON.stringify(f.yard)) }, 60_000)
    it('is farmland, and flat', () => {
      const c = Math.cos(f.field.turn), s = Math.sin(f.field.turn); expect(Math.hypot(...f.field.up)).toBeLessThan(0.05)
      for (let u = -24; u <= 24; u += 6) for (let v = -19; v <= 19; v += 6) { const x = f.field.x + u * c - v * s, z = f.field.z + u * s + v * c, p = l.pieces.find((q) => x >= q.x && z >= q.z && x < q.x + l.side && z < q.z + l.side)!, k = p.pack.cover()!; expect([COVER.farmland, COVER.rice, COVER.grass]).toContain(k.cells[Math.floor(((z - p.z) / l.side) * k.n) * k.n + Math.floor(((x - p.x) / l.side) * k.n)]) }
    })
    it('lies on no road, no house and no water', () => {
      for (const [plot, keep] of [[f.field, 4], [f.yard, 0.5]] as const) {
        const c = Math.cos(plot.turn), s = Math.sin(plot.turn)
        for (let u = -0.5; u <= 0.5; u += 0.1) for (let v = -0.5; v <= 0.5; v += 0.1) {
          const x = plot.x + u * plot.long * c - v * plot.wide * s, z = plot.z + u * plot.long * s + v * plot.wide * c
          for (const p of l.pieces) {
            const line = (g: Float32Array, each: number) => { let d = Infinity; for (let i = 0; i + each < g.length; i += each) d = Math.min(d, to(x, z, p.x + g[i] * l.side, p.z + g[i + each - 1] * l.side, p.x + g[i + each] * l.side, p.z + g[i + 2 * each - 1] * l.side)); return d }
            for (const r of p.pack.roads()) if (r.kind !== 7) expect(line(r.points, 3) - r.width / 2).toBeGreaterThan(keep)
            for (const h of p.pack.houses()) expect(line(h.rings[0], 2)).toBeGreaterThan(keep)
            for (const w of p.pack.waters()) if (w.kind !== WATER.wetField) for (const g of w.rings) expect(line(g, 3) - (w.line ? w.width / 2 : 0)).toBeGreaterThan(keep * 0.7)
          }
        }
      }
    }, 20_000)
    it('has the yard and the gate beside it, and a market with an unbroken way', () => {
      expect(Math.hypot(f.yard.x - f.field.x, f.yard.z - f.field.z)).toBeLessThan(42); expect(Math.hypot(f.gate.x - f.yard.x, f.gate.z - f.yard.z)).toBeLessThan(26)
      const d = Math.hypot(f.market.x - f.yard.x, f.market.z - f.yard.z); expect(d).toBeGreaterThan(500); expect(d).toBeLessThan(1600)
      const last = f.way.at(-1)!; expect(Math.hypot(last.x - f.market.x, last.z - f.market.z)).toBeLessThan(12); expect(f.metres).toBeGreaterThanOrEqual(d - 20)
      // No step of the way leaves the roads.
      for (let i = 2; i < f.way.length; i++) { const mx = (f.way[i].x + f.way[i - 1].x) / 2, mz = (f.way[i].z + f.way[i - 1].z) / 2; let near = Infinity; for (const p of l.pieces) for (const r of p.pack.roads()) for (let k = 0; k + 3 < r.points.length; k += 3) near = Math.min(near, to(mx, mz, p.x + r.points[k] * l.side, p.z + r.points[k + 2] * l.side, p.x + r.points[k + 3] * l.side, p.z + r.points[k + 5] * l.side)); expect(near).toBeLessThan(6) }
    })
    it('is the same every time', () => { expect(findFarm(l.pieces, l.side, l.x, l.z)).toEqual(f) })
  })
})
it('says so when there is no land', () => { expect(findFarm([], 1200, 0, 0)).toBeNull() })
