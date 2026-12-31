// Feet and wheels stand on the road that one sees: on bridges, at their ends, and wherever a road lies higher over the land than a knee.
// With real squares: from the store, or from the server for the land.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vitest'
import { layRoads, UNDER } from '../src/built/lay'
import { buildRoads, OF, STEP as RSTEP, THIN, WIDE } from '../src/built/roads.build'
import { standOnRoad } from '../src/built/where'
import { heightIn, readPack, type Pack, type Road } from '../src/data/pack'
import { createRules } from '../src/person/jeep-rules'
import { createPhysics, STEP } from '../src/person/physics'
import { buildSurface, type RoadSurface } from '../src/person/surface'
import { createWalker } from '../src/person/walker'
import { frameAt, squareAt, toMetres, type Place } from '../src/world/geo'
import type { Ground, Piece } from '../src/world/parts'

const store = fileURLToPath(new URL('../store/squares/15/', import.meta.url)), server = process.env.EARTH ?? 'http://localhost:8787'
async function square(x: number, y: number): Promise<ArrayBuffer> {
  const dir = `${store}${x}/`, file = existsSync(dir) ? readdirSync(dir).filter((f) => f.startsWith(`${y}.`) && f.endsWith('.rew')).sort((a, b) => Number(b.split('.')[1]) - Number(a.split('.')[1]))[0] : undefined
  if (file) return new Uint8Array(readFileSync(dir + file)).buffer
  const r = await fetch(`${server}/api/square/15/${x}/${y}`); if (!r.ok) throw Error(`square ${x}/${y}: ${r.status}`); return r.arrayBuffer()
}
const groundOf = (pieces: Piece[], frame: Ground['frame'], roads: (p: Piece) => RoadSurface | null): Ground => ({
  frame, pieces: () => pieces, onPieces: () => () => {}, onShift: () => () => {}, roads,
  height: (x, z) => { const t = squareAt(frame, x, z), p = pieces.find((q) => q.tile.x === t.x && q.tile.y === t.y); return p ? heightIn(p.pack.heights(), p.pack.n, (x - p.x) / frame.side, (z - p.z) / frame.side) : null },
})
async function land(place: Place, around = 1) {
  const frame = frameAt(place), wide = 2 * around + 1, made = new Map<Piece, RoadSurface>()
  const pieces: Piece[] = await Promise.all(Array.from({ length: wide ** 2 }, async (_, i) => { const x = (i % wide) - around, y = Math.floor(i / wide) - around, tile = { x: frame.zero.x + x, y: frame.zero.y + y }, pack = readPack(await square(tile.x, tile.y)); return { tile, version: pack.version, pack, x: x * frame.side, z: y * frame.side } }))
  return groundOf(pieces, frame, (p) => { let s = made.get(p); if (!s) made.set(p, s = buildSurface(p.pack, frame.side).data); return s })
}
/** Heights of triangles over a place, found in cells of 4 m. */
function heights() {
  const all: number[] = [], grid = new Map<number, number[]>(), id = (x: number, z: number) => (Math.floor(x / 4) + 99) * 4096 + Math.floor(z / 4) + 99
  return {
    add(...t: number[]) { const n = all.length; all.push(...t); const x = [t[0], t[3], t[6]], z = [t[2], t[5], t[8]]; for (let a = Math.min(...x); a < Math.max(...x) + 4; a += 4) for (let b = Math.min(...z); b < Math.max(...z) + 4; b += 4) { const k = id(a, b), l = grid.get(k); if (l) l.push(n); else grid.set(k, [n]) } },
    at(x: number, z: number): number[] {
      const out: number[] = []
      for (const i of grid.get(id(x, z)) ?? []) {
        const [ax, ay, az, bx, by, bz, cx, cy, cz] = all.slice(i, i + 9), d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(d) < 1e-6) continue
        const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d; if (u >= -1e-4 && v >= -1e-4 && u + v <= 1.0001) out.push(ay * u + by * v + cy * (1 - u - v))
      }
      return out
    },
  }
}
/** The road as it is drawn: without what the picture leaves out under larger roads. */
function drawn(pack: Pack, side: number) {
  const h = heights()
  for (const p of buildRoads(pack, side).data.parts) if (p) for (let i = 0; i < p.index.length; i += 3) {
    const v = [p.index[i], p.index[i + 1], p.index[i + 2]]; if (p.bytes[v[0] * THIN + 6] !== OF.surface || Math.max(...v.map((c) => p.bytes[c * THIN + 5] / RSTEP.inn)) > UNDER) continue
    h.add(...v.flatMap((c) => [0, 1, 2].map((a) => p.at[a] + p.shorts[c * WIDE + a] * p.scale)))
  }
  return h
}
function feet(pack: Pack, side: number) { const h = heights(); for (const p of buildSurface(pack, side).data) for (const s of [p.hard, p.earth]) for (let i = 0; i < s.index.length; i += 3) h.add(...[0, 1, 2].flatMap((k) => [...s.points.subarray(s.index[i + k] * 3, s.index[i + k] * 3 + 3)])); return h }

const TOWNS: Record<string, Place> = { Munnar: { lat: 10.089, lon: 77.06 }, Palakkad: { lat: 10.775, lon: 76.655 }, Paris: { lat: 48.8566, lon: 2.3522 } }

test('the drawn road and the road for the feet are one, on bridges, at their ends, and everywhere else', async () => {
  for (const [name, place] of Object.entries(TOWNS)) {
    const ground = await land(place), side = ground.frame.side; let bridges = 0; const seen = { bridge: 0, end: 0, road: 0 }, off = { bridge: 0, end: 0, road: 0 }; let worst = 0, where = ''
    for (const [k, { pack }] of ground.pieces().entries()) {
      const a = drawn(pack, side), b = feet(pack, side), roads = layRoads(pack, side).roads, ends: [number, number][] = []
      for (const r of roads) if (r.road.bridge) { bridges++; for (const c of [r.cuts[0], r.cuts[r.cuts.length - 1]]) ends.push([c.x, c.z]) }
      for (const r of roads) r.cuts.forEach((c, i) => {
        const next = r.cuts[i + 1]; if (!next) return
        const near = ends.some(([x, z]) => Math.hypot(x - c.x, z - c.z) < 12), is = r.road.bridge ? 'bridge' : near ? 'end' : 'road'; if (is === 'road' && i % 5) return
        for (const s of [0.12, 0.37, 0.51, 0.83]) {
          const on = (q: typeof c, k: number) => q.e[k] + (q.e[k + 2] - q.e[k]) * s, x = on(c, 0) * 0.55 + on(next, 0) * 0.45, z = on(c, 1) * 0.55 + on(next, 1) * 0.45, ys = a.at(x, z); if (!ys.length) continue
          // The highest is what one sees from above, and what a ray for the feet finds. At the very edge of a road a centimetre to the side decides.
          const about = (h: typeof a) => [0, 1, 2, 3, 4].flatMap((q) => h.at(x + [0, 0.03, -0.03, 0, 0][q], z + [0, 0, 0, 0.03, -0.03][q])), far = (y: number, l: number[]) => l.reduce((m, v) => Math.min(m, Math.abs(v - y)), 99)
          const d = Math.max(far(Math.max(...ys), about(b)), far(Math.max(-1e9, ...b.at(x, z)), about(a)) % 99); seen[is]++; if (d > 0.03) { off[is]++; if (d > worst) { worst = d; where = `square ${k}, ${x.toFixed(1)} ${z.toFixed(1)}` } }
        }
      })
    }
    console.log(`${name}: ${bridges} bridges; places ${JSON.stringify(seen)}, picture and feet more than 3 cm apart ${JSON.stringify(off)}, worst ${worst.toFixed(2)} ${where}`)
    // On steep stairs in Paris the whole centimetres of the picture make a little more than that.
    expect(seen.bridge).toBeGreaterThan(20); expect(seen.end).toBeGreaterThan(20); expect(worst).toBeLessThan(0.08); expect(off.bridge + off.end + off.road).toBeLessThan(name === 'Paris' ? 10 : 1)
  }
}, 240_000)

test('whoever is put on a road stands on it, not in it: Munnar, Palakkad and all bridges near', async () => {
  for (const [name, lat, lon] of [['Munnar', 10.0889, 77.0595], ['Palakkad', 10.7745, 76.6545]] as const) {
    const ground = await land({ lat, lon }), side = ground.frame.side, physics = await createPhysics(ground), walker = createWalker(ground, physics), jeep = createRules(ground, physics), here = toMetres(ground.frame, { lat, lon }), looks = ground.pieces().map((p) => drawn(p.pack, side)); let most = 0, high = 0, n = 0
    const seen = (x: number, z: number) => { const i = ground.pieces().findIndex((p) => x >= p.x && z >= p.z && x < p.x + side && z < p.z + side), p = ground.pieces()[i]; return Math.max(-1e9, ...looks[i].at(x - p.x, z - p.z)) }
    const check = (x: number, z: number) => { expect(walker.stand(x, z)).toBe(true); const p = walker.at, y = seen(p.x, p.z); if (y < -1e8) return; n++; most = Math.max(most, Math.abs(p.y - y)); high = Math.max(high, y - ground.height(p.x, p.z)!); for (let i = 0; i < 20; i++) physics.step(STEP, () => walker.tick({ x: 0, z: 0, run: false, jump: false })); expect(Math.abs(p.y - y)).toBeLessThan(0.05) }
    const s = standOnRoad(ground.pieces(), ground.frame, here.x, here.z)!; check(s.x, s.z); expect(n).toBe(1)
    const own = ground.pieces()[4]
    for (const r of layRoads(own.pack, side).roads) if (r.road.bridge && r.road.kind <= 7) for (const [i, g] of [[0, 1], [r.cuts.length >> 1, 1], [r.cuts.length - 1, -1]]) { const c = r.cuts[i]; check(own.x + c.x + c.gx * g * 0.3, own.z + c.z + c.gz * g * 0.3) }
    expect(jeep.put(s.x, s.z, s.heading)).toBe(true); expect(Math.abs(jeep.at.y - seen(jeep.at.x, jeep.at.z))).toBeLessThan(0.15)
    console.log(`${name}: put at ${n} places, feet and drawn road at most ${most.toFixed(3)} m apart, the road up to ${high.toFixed(2)} m over the land`); expect(most).toBeLessThan(0.03); physics.dispose()
  }
}, 240_000)

/** Flat land with a bridge from west to east over the middle: 0.8 m over the land at its west end, 5 m at the other. */
function withBridge() {
  const side = 1200, n = 257, flat = new Float32Array((n + 2) ** 2).fill(5), road: Road = { kind: 3, surface: 0, bridge: true, width: 6, name: '', points: Float32Array.from([500 / side, 5.8, 0.5, 620 / side, 10, 0.5]) }
  const pack = { side, n, heights: () => flat, roads: () => [road], houses: () => [], waters: () => [], cover: () => null } as unknown as Pack, piece: Piece = { tile: { x: 0, y: 0 }, version: 1, pack, x: 0, z: 0 }; let ready = true
  const ground = groundOf([piece], { zero: { x: 0, y: 0 }, side }, () => (ready ? buildSurface(pack, side).data : null)); return { ground, road, late: () => { ready = false; return () => { ready = true } } }
}
test('on a bridge or under it, as one asks', async () => {
  const { ground } = withBridge(), physics = await createPhysics(ground), walker = createWalker(ground, physics), jeep = createRules(ground, physics)
  for (const x of [503, 540, 612]) { walker.stand(x, 600); expect(walker.at.y).toBeCloseTo(5.8 + ((x - 500) / 120) * 4.2 + 0.06, 1) }
  walker.stand(612, 600, 5); expect(walker.at.y).toBeCloseTo(5, 3); walker.stand(612, 600, 9); expect(walker.at.y).toBeGreaterThan(9)
  // So low nobody is under a bridge.
  walker.stand(503, 600, 5); expect(walker.at.y).toBeGreaterThan(5.8); expect(physics.level(300, 300)).toBe(5)
  jeep.put(560, 600, Math.PI / 2); expect(jeep.at.y).toBeGreaterThan(7.8); jeep.put(612, 600, 0, 5); expect(jeep.at.y).toBeLessThan(5.2); physics.dispose()
})
test('is lifted onto the finished road when that comes later and lies higher', async () => {
  const { ground, road, late } = withBridge(), come = late(), physics = await createPhysics(ground), walker = createWalker(ground, physics), jeep = createRules(ground, physics)
  walker.stand(540, 600); jeep.put(520, 600, Math.PI / 2); const [a, b] = [walker.at.y, jeep.at.y]; road.points[1] += 0.9; road.points[4] += 0.9; come(); physics.around([walker.at], true)
  for (let i = 0; i < 30; i++) physics.step(STEP, () => { walker.tick({ x: 0, z: 0, run: false, jump: false }); jeep.tick({ gas: 0, steer: 0, brake: true }, 0) })
  expect(walker.at.y - a).toBeCloseTo(0.9, 1); expect(walker.grounded).toBe(true); expect(jeep.at.y - b).toBeGreaterThan(0.75); physics.dispose()
})

test('from the side one walks up to a road that lies high, and never in under its tar', async () => {
  const ground = await land({ lat: 10.0889, lon: 77.0595 }), side = ground.frame.side, physics = await createPhysics(ground), walker = createWalker(ground, physics), own = ground.pieces()[4]; let tried = 0, up = 0, under = 0, where = ''
  for (const r of layRoads(own.pack, side).roads) if (!r.road.bridge && r.road.kind < 8) for (let i = 3; i < r.cuts.length - 3; i += 5) for (const g of [1, -1]) {
    const c = r.cuts[i], k = g > 0 ? 0 : 2, x = own.x + c.e[k], z = own.z + c.e[k + 1], drop = (g > 0 ? c.l : c.r) - ground.height(x, z)!, l = Math.hypot(c.sx, c.sz), nx = (c.sx / l) * g, nz = (c.sz / l) * g; if (drop < 0.5 || drop > 1.6 || (g > 0 ? c.inL : c.inR) > -1) continue
    const sx = x + nx * 3.5, sz = z + nz * 3.5; walker.stand(sx, sz); if (Math.hypot(walker.at.x - sx, walker.at.z - sz) > 0.8 || physics.level(sx, sz)! - ground.height(sx, sz)! > 0.05) continue
    tried++; let in_ = 0; for (let t = 0; t < 420 && Math.hypot(walker.at.x - own.x - c.x, walker.at.z - own.z - c.z) > 0.4; t++) physics.step(STEP, () => { walker.tick({ x: -nx, z: -nz, run: false, jump: false }); if (physics.over(walker.at.x, walker.at.y, walker.at.z) > 0.03) in_++ })
    if (in_ > 5) { under++; where ||= `${(x - own.x).toFixed(1)} ${(z - own.z).toFixed(1)}, ${drop.toFixed(2)} m` } if (Math.abs(walker.at.y - physics.level(own.x + c.x, own.z + c.z)!) < 0.25) up++
  }
  console.log(`Munnar: walked to ${tried} edges that lie 0.5 to 1.6 m over the land, came up ${up}, got in under the tar ${under} ${where}`); expect(tried).toBeGreaterThan(30); expect(under / tried).toBeLessThan(0.05); expect(up / tried).toBeGreaterThan(0.8); physics.dispose()
}, 240_000)
