// The jeep on real land, a longer run: EARTH_REAL=1 npx vitest run tests/jeep-real. Needs the server for the land.
import { expect, test } from 'vitest'
import { readPack, ROAD } from '../src/data/pack'
import { cornerOf, frameAt, type Place } from '../src/world/geo'
import type { Piece } from '../src/world/parts'
import { buildHouses } from '../src/built/houses.build'
import { buildRoads } from '../src/built/roads.build'
import { buildSurface, type RoadSurface } from '../src/person/surface'
import { follow, landOf, run, start, up, type Land } from './jeep.help'

const server = process.env.EARTH ?? 'http://localhost:8787', real = test.skipIf(!process.env.EARTH_REAL)
async function land(place: Place, around = 1): Promise<Land> {
  const frame = frameAt(place), wide = 2 * around + 1, pieces: Piece[] = []
  for (let i = 0; i < wide ** 2; i++) { const tile = { x: frame.zero.x + (i % wide) - around, y: frame.zero.y + Math.floor(i / wide) - around }, r = await fetch(`${server}/api/square/15/${tile.x}/${tile.y}`); if (!r.ok) throw Error(`square ${tile.x}/${tile.y}: ${r.status}`); const pack = readPack(await r.arrayBuffer()); pieces.push({ tile, version: pack.version, pack, ...cornerOf(frame, tile) }) }
  // With the finished roads, and with porches, railings and pillars, as in the page.
  const made = new Map<Piece, { roads: RoadSurface; solids: Float32Array[] }>(), of = (p: Piece) => { let m = made.get(p); if (!m) made.set(p, m = { roads: buildSurface(p.pack, frame.side).data, solids: [buildHouses(p.pack, frame.side).data.solids, buildRoads(p.pack, frame.side).data.solids] }); return m }
  return Object.assign(landOf(pieces, frame), { roads: (p: Piece) => of(p).roads, solids: (p: Piece) => of(p).solids })
}
/** The longest way that goes on as straight as it can at each crossing, no part twice. */
function route(l: Land, long: number): [number, number][] {
  const side = l.frame.side, points: [number, number][] = [], known = new Map<string, number>(), next: Set<number>[] = []
  const id = (x: number, z: number) => { const key = `${Math.round(x / 1.5)}/${Math.round(z / 1.5)}`; let i = known.get(key); if (i === undefined) { i = points.length; known.set(key, i); points.push([x, z]); next.push(new Set()) } return i }
  for (const p of l.pieces()) for (const r of p.pack.roads()) if (r.kind <= ROAD.small && r.width >= 3) { let last = -1; for (let i = 0; i < r.points.length; i += 3) { const n = id(p.x + r.points[i] * side, p.z + r.points[i + 2] * side); if (last >= 0 && n !== last) { next[last].add(n); next[n].add(last) } last = n } }
  let best: number[] = [], most = 0
  for (let s = 0; s < points.length; s += Math.ceil(points.length / 400)) {
    const way = [s], used = new Set<number>([s]); let far = 0, dir: number | null = null
    while (far < long) {
      const a = way[way.length - 1]; let to = -1, least = 1.1
      for (const n of next[a]) { if (used.has(n)) continue; const d = Math.atan2(points[n][0] - points[a][0], -(points[n][1] - points[a][1])), turn = dir === null ? 0 : Math.abs(Math.atan2(Math.sin(d - dir), Math.cos(d - dir))); if (turn < least) { least = turn; to = n } }
      if (to < 0) break; dir = Math.atan2(points[to][0] - points[a][0], -(points[to][1] - points[a][1])); far += Math.hypot(points[to][0] - points[a][0], points[to][1] - points[a][1]); used.add(to); way.push(to)
    }
    if (far > most) { most = far; best = way }
  }
  return best.map((i) => points[i])
}
async function drive(place: Place, long: number, most: number, laps = 1) {
  const l = await land(place), line = route(l, long); let way = 0, low = 9, high = -9, side = 0, fast = 0, t = 0, stuck = 0, air = 0, flown = 0, climb = [1e9, -1e9], where = ''
  const parts = laps > 1 ? [line, [...line].reverse(), line].slice(0, laps) : [line]; let ends = 0
  for (const part of parts) {
    const { physics, jeep } = await start(l, part[1][0], part[1][1], Math.atan2(part[2][0] - part[1][0], -(part[2][1] - part[1][1]))), pilot = follow(jeep, part, most), last = jeep.at.clone(); let slow = 0
    while (!pilot.done && slow < 15) {
      run(physics, jeep, () => pilot.want(), 1, () => { const h = l.height(jeep.at.x, jeep.at.z)!; if (jeep.at.y - h > high && jeep.at.y - h > 0.8) where = `${jeep.at.x.toFixed(0)}, ${jeep.at.z.toFixed(0)} at ${jeep.speed.toFixed(1)}`; flown = jeep.wheels.some((w) => w.touch) ? 0 : flown + 1 / 60; air = Math.max(air, flown); low = Math.min(low, jeep.at.y - h); high = Math.max(high, jeep.at.y - h); fast = Math.max(fast, jeep.speed); side = Math.max(side, 1 - up(jeep)); climb = [Math.min(climb[0], h), Math.max(climb[1], h)] }); t++
      const d = jeep.at.distanceTo(last); way += d; last.copy(jeep.at); slow = d < 0.5 ? slow + 1 : 0
    }
    if (pilot.done) ends++; else { stuck++; console.log('stuck at', jeep.at.toArray().map((v) => v.toFixed(0)), 'house', physics.inHouse(jeep.at.x, jeep.at.z, 2), 'speed', jeep.speed.toFixed(2), 'up', up(jeep).toFixed(2), 'wants', JSON.stringify(pilot.want()), 'waiting', jeep.waiting, 'gas', jeep.gas, 'asleep', jeep.asleep, 'wheels', JSON.stringify(jeep.wheels.map((w) => [w.touch, w.floor, w.up.toFixed(2)])), 'last', t, 'walls ahead', [0.5, 0.9, 1.2].map((y) => physics.free({ x: jeep.at.x, y: jeep.at.y + y, z: jeep.at.z }, { x: Math.sin(jeep.heading()), y: 0, z: -Math.cos(jeep.heading()) }, 9).toFixed(1)), 'ground', [-4, -2, 0, 2, 4].map((d) => { const x = jeep.at.x + Math.sin(jeep.heading()) * d, z = jeep.at.z - Math.cos(jeep.heading()) * d; return `${(l.height(x, z)! - jeep.at.y).toFixed(2)}/${((physics.under(x, jeep.at.y + 6, z)?.y ?? 0) - jeep.at.y).toFixed(2)}` })) }
  }
  console.log(`${place.lat},${place.lon}: ${(way / 1000).toFixed(1)} km in ${t} s, fastest ${(fast * 3.6).toFixed(0)} km/h, over the land ${low.toFixed(2)}..${high.toFixed(2)} m, heights ${climb.map((c) => c.toFixed(0)).join('..')} m, most tilted ${(Math.acos(1 - side) * 57.3).toFixed(0)} degrees, longest in the air ${air.toFixed(2)} s, stuck ${stuck}, highest at ${where}`)
  return { way, low, side, ends, stuck }
}
real('ten km on roads around Palakkad at up to 80 km/h', async () => { const d = await drive({ lat: 10.775, lon: 76.655 }, 6000, 22.2, 3); expect(d.stuck).toBe(0); expect(d.way).toBeGreaterThan(8000); expect(d.low).toBeGreaterThan(-0.6) }, 120_000)
real('a hill road near Munnar, up and down, on its wheels', async () => { const d = await drive({ lat: 10.089, lon: 77.06 }, 3000, 12, 2); expect(d.stuck).toBe(0); expect(d.low).toBeGreaterThan(-0.6); expect(d.side).toBeLessThan(0.3) }, 120_000)
