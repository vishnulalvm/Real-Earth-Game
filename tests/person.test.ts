// The person on real land. Needs the server for the land (npm run dev, or node server/main.mjs), or squares that are in the store already.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeAll, expect, test } from 'vitest'
import { heightIn, readPack } from '../src/data/pack'
import { cornerOf, frameAt, squareAt, toMetres, type Place } from '../src/world/geo'
import type { Ground, Piece } from '../src/world/parts'
import { createPhysics, STEP, type Physics } from '../src/person/physics'
import { createWalker, type Walker, type Wish } from '../src/person/walker'
import { BufferGeometry, Vector3 } from 'three'
import { BAGS, BEARDS, BOTTOMS, GLASSES, HAIR, HATS, PATTERNS, PLAIN, READY, SHAPES, SHOES, SLEEVES, TOPS, readLook, type Look } from '../src/person/avatar'
import { fill, type Body } from '../src/person/body'
import { createFigure } from '../src/person/figure'
import { GESTURES } from '../src/person/gestures'
import { JOINTS, personShape } from '../src/person/shape'

const store = fileURLToPath(new URL('../store/squares/15/', import.meta.url)), server = process.env.EARTH ?? 'http://localhost:8787'
async function square(x: number, y: number): Promise<ArrayBuffer> {
  const dir = `${store}${x}/`, file = existsSync(dir) ? readdirSync(dir).filter((f) => f.startsWith(`${y}.`) && f.endsWith('.rew')).sort((a, b) => Number(b.split('.')[1]) - Number(a.split('.')[1]))[0] : undefined
  if (file) return new Uint8Array(readFileSync(dir + file)).buffer
  const r = await fetch(`${server}/api/square/15/${x}/${y}`); if (!r.ok) throw Error(`square ${x}/${y}: ${r.status}`); return r.arrayBuffer()
}
interface Land extends Ground { move: (x: number, z: number) => void; start: { x: number; z: number } }
async function land(place: Place): Promise<Land> {
  const frame = frameAt(place), shifts = new Set<(x: number, z: number) => void>(), side = frame.side
  const pieces: Piece[] = await Promise.all(Array.from({ length: 9 }, async (_, i) => { const tile = { x: frame.zero.x + (i % 3) - 1, y: frame.zero.y + Math.floor(i / 3) - 1 }, pack = readPack(await square(tile.x, tile.y)); return { tile, version: pack.version, pack, ...cornerOf(frame, tile) } }))
  return {
    frame, start: toMetres(frame, place), pieces: () => pieces, onPieces: () => () => {}, onShift: (c) => { shifts.add(c); return () => shifts.delete(c) },
    height: (x, z) => { const t = squareAt(frame, x, z), p = pieces.find((q) => q.tile.x === t.x && q.tile.y === t.y); return p ? heightIn(p.pack.heights(), p.pack.n, (x - p.x) / side, (z - p.z) / side) : null },
    move: (x, z) => { frame.zero = { x: frame.zero.x - Math.round(x / side), y: frame.zero.y - Math.round(z / side) }; for (const p of pieces) { p.x += x; p.z += z } for (const c of shifts) c(x, z) },
  }
}
const go = (deg: number, run = false): Wish => ({ x: Math.sin((deg * Math.PI) / 180), z: -Math.cos((deg * Math.PI) / 180), run, jump: false })
const start = async (place: Place) => { const ground = await land(place), physics = await createPhysics(ground), walker = createWalker(ground, physics); expect(walker.stand(ground.start.x, ground.start.z)).toBe(true); return { ground, physics, walker } }
/** Runs the steps, and calls back after each with what is under the feet. */
function run(physics: Physics, walker: Walker, wish: Wish, seconds: number, after?: (off: number) => void, dt = STEP) {
  for (let t = 0; t < seconds - 1e-9; t += dt) physics.step(dt, () => { walker.tick(wish); physics.around([walker.at]); after?.(walker.at.y - (physics.under(walker.at.x, walker.at.y + 0.45, walker.at.z)?.y ?? 1e9)) })
}

let fields: Awaited<ReturnType<typeof start>>
beforeAll(async () => { fields = await start({ lat: 10.77, lon: 76.74 }) }, 60_000)

test('the ground of Rapier has the very triangles that are drawn', () => {
  const { ground, physics, walker } = fields, { R, world } = physics, p = walker.at; let worst = 0, most = 0
  for (let i = 0; i < 4000; i++) {
    const x = p.x + (Math.random() - 0.5) * 240, z = p.z + (Math.random() - 0.5) * 240, h = ground.height(x, z)!
    const hit = world.castRay(new R.Ray({ x, y: h + 50, z }, { x: 0, y: -1, z: 0 }), 100, true, undefined, ((0xffff << 16) | 1) >>> 0)
    expect(hit).not.toBeNull(); worst = Math.max(worst, Math.abs(h + 50 - hit!.timeOfImpact - h))
    // Had it been parted the other way, one would see it here.
    const s = ground.frame.side / 256, i0 = Math.floor(x / s) * s, j0 = Math.floor(z / s) * s, e = 1e-6, other = (ground.height(i0 + e, j0 + e)! + ground.height(i0 + s - e, j0 + s - e)! - ground.height(i0 + s - e, j0 + e)! - ground.height(i0 + e, j0 + s - e)!) / 2; most = Math.max(most, Math.abs(other))
  }
  expect(worst).toBeLessThan(0.002); expect(most).toBeGreaterThan(0.05)
})

test('20 seconds of walking are about 30 m, with the feet on the ground', () => {
  const { ground, physics, walker } = fields; walker.stand(ground.start.x, ground.start.z)
  const a = { ...walker.at }; let off = 0; run(physics, walker, go(0), 20, (o) => { off = Math.max(off, Math.abs(o)) })
  const far = Math.hypot(walker.at.x - a.x, walker.at.z - a.z); console.log('walked', far.toFixed(2), 'm, feet off by', off.toFixed(4)); expect(far).toBeGreaterThan(26); expect(far).toBeLessThan(31); expect(off).toBeLessThan(0.1)
})

test('the same speed at 30 and at 120 pictures a second', () => {
  const { ground, physics, walker } = fields, ways = [1 / 30, 1 / 120].map((dt) => { walker.stand(ground.start.x, ground.start.z); const a = { ...walker.at }; run(physics, walker, go(0, true), 6, undefined, dt); return Math.hypot(walker.at.x - a.x, walker.at.z - a.z) })
  console.log('ran in 6 s', ways.map((w) => w.toFixed(3))); expect(Math.abs(ways[0] - ways[1])).toBeLessThan(0.12); expect(ways[0]).toBeGreaterThan(24)
})

test('jumps half a metre and comes down again', () => {
  const { ground, physics, walker } = fields; walker.stand(ground.start.x, ground.start.z); const y = walker.at.y; let high = 0
  run(physics, walker, { x: 0, z: 0, run: false, jump: true }, STEP); run(physics, walker, { x: 0, z: 0, run: false, jump: false }, 1.2, () => { high = Math.max(high, walker.at.y - y) })
  expect(high).toBeGreaterThan(0.4); expect(high).toBeLessThan(0.6); expect(walker.grounded).toBe(true); expect(Math.abs(walker.at.y - y)).toBeLessThan(0.01)
})

test('who lies crawls slowly, also when told to run, and does not jump', () => {
  const { ground, physics, walker } = fields; walker.stand(ground.start.x, ground.start.z); walker.lies = true; const a = { ...walker.at }; let high = 0
  run(physics, walker, { ...go(0, true), jump: true }, 5, (off) => { high = Math.max(high, off) }); walker.lies = false
  const far = Math.hypot(walker.at.x - a.x, walker.at.z - a.z); expect(far).toBeGreaterThan(2); expect(far).toBeLessThan(3.3); expect(high).toBeLessThan(0.1)
})

test('when the zero point moves, everything moves with it', () => {
  const { ground, physics, walker } = fields, side = ground.frame.side; walker.stand(ground.start.x, ground.start.z)
  ground.move(-side, side); walker.at.x -= side; walker.at.z += side
  const r = physics.world.castRay(new physics.R.Ray({ x: walker.at.x + 3, y: walker.at.y + 20, z: walker.at.z }, { x: 0, y: -1, z: 0 }), 60, true, undefined, ((0xffff << 16) | 1) >>> 0)
  expect(r).not.toBeNull(); expect(Math.abs(walker.at.y + 20 - r!.timeOfImpact - ground.height(walker.at.x + 3, walker.at.z)!)).toBeLessThan(0.002)
  ground.move(side, -side)
})

test('several km through the hills of Munnar, very fast, also over the edges of squares', async () => {
  const { ground, physics, walker } = await start({ lat: 10.089, lon: 77.06 }), squares = new Set<string>(); let way = 0, worst = 0, air = 0, last = { ...walker.at }, dir = 0; const from = { ...walker.at }
  walker.haste = 20
  const begin = performance.now()
  for (let main = 0; main < 360; main += 45) {
    walker.stand(from.x, from.z); last = { ...walker.at }; let side = 70
    for (let i = 0; i < 60; i++) {
      const before = way
      run(physics, walker, go(main + dir), 0.4, () => {
        const p = walker.at, h = ground.height(p.x, p.z)!; worst = Math.max(worst, h - p.y); air = Math.max(air, p.y - h); way += Math.hypot(p.x - last.x, p.z - last.z); last = { ...p }; const t = squareAt(ground.frame, p.x, p.z); squares.add(`${t.x}/${t.y}`)
      })
      // At a cliff, a wall or deep water: for a moment another way.
      if (way - before < 6) { side = -side * 1.2; dir = side } else dir *= 0.6
    }
  }
  console.log('Munnar', way.toFixed(0), 'm', squares.size, 'squares, below the land', worst.toFixed(4), 'highest above', air.toFixed(2), 'ms', (performance.now() - begin).toFixed(0), 'colliders', physics.world.colliders.len())
  expect(way).toBeGreaterThan(1000); expect(squares.size).toBeGreaterThan(3); expect(worst).toBeLessThan(0.001); physics.dispose()
}, 60_000)

test('nobody walks through a house in Palakkad', async () => {
  const { ground, physics, walker } = await start({ lat: 10.775, lon: 76.655 }); let stopped = 0, tried = 0, inside = 0
  expect(physics.inHouse(walker.at.x, walker.at.z)).toBe(false)
  const from = { ...walker.at }
  for (const haste of [1, 8]) for (let d = 0; d < 360; d += 15) {
    walker.stand(from.x, from.z); walker.haste = haste; const a = { ...walker.at }; tried++
    run(physics, walker, go(d, true), haste === 1 ? 14 : 2.5, () => { if (physics.inHouse(walker.at.x, walker.at.z)) inside++ })
    if (Math.hypot(walker.at.x - a.x, walker.at.z - a.z) < 45) stopped++
  }
  console.log('town: tried', tried, 'stopped by something', stopped, 'steps inside of a house', inside, 'houses', ground.pieces()[4].pack.houses().length); expect(inside).toBe(0); expect(stopped).toBeGreaterThan(4)
  // Even when one asks to stand in the middle of a house, one stands beside it.
  const s = ground.frame.side, p = ground.pieces()[4]; let n = 0
  for (const h of p.pack.houses().slice(0, 40)) { const r = h.rings[0]; let x = 0, z = 0; for (let i = 0; i < r.length; i += 2) { x += r[i]; z += r[i + 1] } if (walker.stand(p.x + (x * 2 * s) / r.length, p.z + (z * 2 * s) / r.length)) { n++; expect(physics.inHouse(walker.at.x, walker.at.z)).toBe(false) } }
  expect(n).toBeGreaterThan(20); physics.dispose()
}, 60_000)

test('wades, but not where the water is deeper than 1.2 m', () => {
  const { ground, physics, walker } = fields, s = ground.frame.side; let most = 0, wet = 0
  for (const p of ground.pieces()) for (const w of p.pack.waters().filter((q) => !q.line).slice(0, 6)) {
    const r = w.rings[0]; let x = 0, z = 0; for (let i = 0; i < r.length; i += 3) { x += r[i]; z += r[i + 2] } x = p.x + (x * 3 * s) / r.length; z = p.z + (z * 3 * s) / r.length
    if (!walker.stand(p.x + r[0] * s, p.z + r[2] * s)) continue
    const d = (Math.atan2(x - walker.at.x, -(z - walker.at.z)) * 180) / Math.PI; run(physics, walker, go(d), 12, () => { most = Math.max(most, walker.deep); if (walker.deep > 0.1) wet++ })
  }
  console.log('deepest', most.toFixed(2), 'steps in water', wet); expect(most).toBeLessThan(1.25); expect(wet).toBeGreaterThan(50)
}, 60_000)

test('trunks of trees are solid, only near the person, and they go again', async () => {
  // A flat pretend land with a tree every 4 m.
  const side = 1200, n = 257, flat = new Float32Array((n + 2) ** 2).fill(5), shifts: ((x: number, z: number) => void)[] = []; let ox = 0, asks = 0, widest = 0
  const pack = { side, n, heights: () => flat, roads: () => [], houses: () => [], waters: () => [] } as unknown as Piece['pack'], piece: Piece = { tile: { x: 0, y: 0 }, version: 1, pack, x: 0, z: 0 }
  const ground: Ground = {
    frame: { zero: { x: 0, y: 0 }, side }, pieces: () => [piece], onPieces: () => () => {}, onShift: (c) => { shifts.push(c); return () => {} }, height: (x, z) => (x >= piece.x && z >= piece.z && x < piece.x + side && z < piece.z + side ? 5 : null),
    trunks: (x, z, r) => { if (r > 5) asks++; widest = Math.max(widest, r); const out = []; for (let i = Math.ceil((x - ox - r) / 4); i <= (x - ox + r) / 4; i++) for (let j = Math.ceil((z - r) / 4); j <= (z + r) / 4; j++) if (Math.hypot(i * 4 + ox - x, j * 4 - z) <= r) out.push({ x: i * 4 + ox, z: j * 4, radius: 0.2 }); return out },
  }
  const physics = await createPhysics(ground), walker = createWalker(ground, physics); expect(walker.stand(402, 402)).toBe(true)
  let near = 1e9; const gap = () => { const x = walker.at.x - ox, z = walker.at.z; near = Math.min(near, Math.hypot(x - Math.round(x / 4) * 4, z - Math.round(z / 4) * 4)) }
  // Straight at a trunk, and a little beside its middle.
  for (const off of [0, 0.1]) { walker.stand(400 + off, 402); const z = walker.at.z; run(physics, walker, go(0, true), 3, gap); console.log('trunk: offset', off, 'came', (z - walker.at.z).toFixed(1), 'm far'); if (off) expect(z - walker.at.z).toBeGreaterThan(6) }
  expect(near).toBeGreaterThan(0.44)
  const before = physics.world.colliders.len(); asks = 0; walker.stand(402, 700); walker.haste = 4; const from = walker.at.z; run(physics, walker, go(0, true), 25, gap); const way = from - walker.at.z
  console.log('walked', way.toFixed(0), 'm between trees, asked', asks, 'times, colliders', before, '->', physics.world.colliders.len(), 'nearest', near.toFixed(2)); expect(way).toBeGreaterThan(300); expect(near).toBeGreaterThan(0.44)
  expect(physics.world.colliders.len()).toBeLessThan(before + 25); expect(asks).toBeLessThan(way / 8 + 4); expect(widest).toBeLessThanOrEqual(30)
  // The zero point moves: the trunks are where the trees are.
  const many = physics.world.colliders.len(); piece.x = ox = -side; walker.at.x -= side; for (const c of shifts) c(-side, 0)
  expect(Math.abs(physics.world.colliders.len() - many)).toBeLessThan(12); walker.haste = 1; walker.stand(400 - side, 402); near = 1e9; run(physics, walker, go(0, true), 3, gap); expect(near).toBeGreaterThan(0.44); physics.dispose()
})

// ---- the figure
/** A body without the worker. The movement does not ask how fine it is. */
const bodyFor = (look: Look): Body => ({ look, colour: null, geometry: fill(new BufferGeometry(), personShape(3, look)), worn: [], ready: Promise.resolve(), dispose() {} })
const bodies = new Map<Look, Body>(), worn = (look: Look) => bodies.get(look) ?? bodies.set(look, bodyFor(look)).get(look)!
/** Somebody walks straight ahead on `floor`. Calls back for each picture. */
async function stroll(speed: number, seconds: number, each: (t: number) => void, { look = PLAIN, floor = () => 0, does = 0 }: { look?: Look; floor?: (x: number, z: number) => number; does?: number } = {}) {
  const f = createFigure(worn(look)); await f.ready; const place = new Vector3(0, floor(0, 0), 0), m = { place, heading: 0, vx: 0, vz: -speed, grounded: true, up: 0, look: 0, deep: 0, does, floor }; f.reset(m)
  return { f, go() { for (let t = 0; t < seconds; t += 1 / 60) { place.z -= speed / 60; place.y = floor(place.x, place.z); f.update(m, 1 / 60); f.group.updateMatrixWorld(true); each(t) } } }
}
const knee = (f: ReturnType<typeof createFigure>, side: string) => (2 * Math.acos(Math.min(Math.abs(f.bones[`shin${side}`].quaternion.w), 1)) * 180) / Math.PI

test('a foot that stands does not slide, slow or fast, uphill too, small or tall', async () => {
  const small = readLook({ body: { height: 1.3 } }), tall = readLook({ body: { height: 2.05 } })
  for (const [speed, slope, look] of [[0.3, 0, PLAIN], [0.8, 0, PLAIN], [1.5, 0, PLAIN], [3, 0, PLAIN], [5, 0, PLAIN], [1.5, 0.25, PLAIN], [1.5, -0.25, PLAIN], [1.5, 0, small], [1.5, 0, tall], [5, 0, small]] as const) {
    let slid = 0, ball = 0, steps = 0; const p = new Vector3(), heel = new Vector3(), was = [new Vector3(), new Vector3()], before = [{ x: 0, z: 0, down: false }, { x: 0, z: 0, down: false }], size = look.body.height / 1.74
    const { f, go } = await stroll(speed, 6, (t) => f.feet.forEach((q, i) => {
      const b = before[i]; f.bones[i ? 'toesR' : 'toesL'].getWorldPosition(p); f.bones[i ? 'footR' : 'footL'].getWorldPosition(heel); if (q.down && !b.down) steps++
      // The ball of the foot itself: from when the sole is flat until one goes over the tips of the toes. On a slope the sole is tilted, and its heights say nothing.
      if (t > 1.5 && q.down && b.down) { slid = Math.max(slid, Math.hypot(q.x - b.x, q.z - b.z)); if (!slope && p.y < 0.032 * size && heel.y < 0.118 * size) ball = Math.max(ball, Math.hypot(p.x - was[i].x, p.z - was[i].z)) }
      was[i].copy(p); Object.assign(b, { x: q.x, z: q.z, down: q.down })
    }), { look, floor: (_x, z) => -z * slope })
    go(); console.log('speed', speed, 'slope', slope, 'height', look.body.height, 'steps', steps, 'slid', slid.toFixed(5), 'ball', ball.toFixed(4)); expect(slid).toBeLessThan(1e-6); expect(ball).toBeLessThan(Math.max((speed / 60) * 0.13, 0.0035)); expect(steps).toBeGreaterThan(speed < 0.5 ? 3 : 6); f.dispose()
  }
})
test('the knee is nearly straight when the heel comes down and in the middle of the step, and bends in the air', async () => {
  for (const speed of [1.2, 1.5]) {
    const strike: number[] = [], middle: number[] = []; let most = 0; const down = [false, false], a = new Vector3(), h = new Vector3()
    const { f, go } = await stroll(speed, 8, (t) => f.feet.forEach((q, i) => {
      const s = i ? 'R' : 'L', k = knee(f, s); if (t > 2) { if (q.down && !down[i]) strike.push(k); f.bones[`foot${s}`].getWorldPosition(a); f.bones[`thigh${s}`].getWorldPosition(h); if (q.down && Math.abs(a.z - h.z) < 0.02) middle.push(k); most = Math.max(most, k) } down[i] = q.down
    })); go(); console.log('speed', speed, 'knee at the heel', Math.max(...strike).toFixed(1), 'in the middle', Math.max(...middle).toFixed(1), 'in the air', most.toFixed(1))
    expect(strike.length).toBeGreaterThan(6); expect(Math.max(...strike)).toBeLessThan(14); expect(Math.max(...middle)).toBeLessThan(20); expect(most).toBeGreaterThan(50); expect(most).toBeLessThan(75); f.dispose()
  }
})
test('gestures come and go without a jerk, and an unknown one is none', async () => {
  const skirt = READY.find((r) => r.look.bottom.kind === 'long_skirt')!.look
  for (const look of [PLAIN, skirt]) for (let does = 0; does <= GESTURES.length + 1; does++) {
    const f = createFigure(worn(look)); await f.ready; const m = { place: new Vector3(), heading: 0, vx: 0, vz: 0, grounded: true, up: 0, look: 0, deep: 0, does: 0, floor: () => 0 }; f.reset(m); const was = new Map<string, Vector3>(), p = new Vector3(); let far = 0, moved = 0
    for (let i = 0; i < 300; i++) { m.does = i > 30 && i < 200 ? does : 0; f.update(m, 1 / 60); f.group.updateMatrixWorld(true); for (const n of ['handL', 'handR', 'head', 'hips', 'footL', 'footR']) { f.bones[n].getWorldPosition(p); expect(Number.isFinite(p.x + p.y + p.z)).toBe(true); const w = was.get(n); if (w) { far = Math.max(far, w.distanceTo(p)); moved += w.distanceTo(p) } was.set(n, p.clone()) } }
    expect(far).toBeLessThan(0.11); if (does && does <= GESTURES.length) expect(moved).toBeGreaterThan(1); f.dispose()
  }
})
/** Everything there, and nothing that cannot be drawn. */
function whole(look: Look, rough: number): number {
  const s = personShape(rough, look), n = s.position.length / 3; for (const list of [s.position, s.normal, s.color]) { expect(list.length).toBe(n * 3); expect(list.every(Number.isFinite)).toBe(true) }
  expect([s.skinIndex.length, s.skinWeight.length, s.stuff.length]).toEqual([n * 4, n * 4, n * 4]); let worst = 0, flat = 0, low = Infinity, high = -Infinity
  for (let i = 0; i < n; i++) { const w = s.skinWeight.subarray(i * 4, i * 4 + 4); worst = Math.max(worst, Math.abs(w[0] + w[1] + w[2] + w[3] - 1)); if (Math.abs(Math.hypot(s.normal[i * 3], s.normal[i * 3 + 1], s.normal[i * 3 + 2]) - 1) > 0.01) flat++; low = Math.min(low, s.position[i * 3 + 1]); high = Math.max(high, s.position[i * 3 + 1]) }
  expect(worst).toBeLessThan(0.001); expect(flat).toBe(0); expect(low).toBeGreaterThan(-0.02); expect(low).toBeLessThan(0.02); expect(high).toBeGreaterThan(1.72); expect(high).toBeLessThan(1.95)
  expect(s.index.length % 3).toBe(0); expect(s.index.every((i) => i < n)).toBe(true); expect(s.skinIndex.every((b) => b < JOINTS.length)).toBe(true); return s.index.length / 3
}
test('every ready look is a whole body, and not too heavy', () => {
  for (const { code, look } of READY) { const t = [1, 1.7, 3].map((r) => whole(look, r)); console.log(code, t.join(' / '), 'triangles'); expect(t[0]).toBeLessThan(32_000); expect(t[1]).toBeLessThan(14_500); expect(t[2]).toBeLessThan(13_500) }
}, 60_000)
test('every single choice of a look makes a whole body', () => {
  const all: unknown[] = [...SHAPES.flatMap((shape) => [-1, 0, 1].map((build) => ({ body: { shape, build } }))), ...BEARDS.map((beard) => ({ face: { beard } })), ...GLASSES.map((glasses) => ({ face: { glasses } })), ...HAIR.flatMap((style) => HATS.map((kind) => ({ hair: { style }, hat: { kind } }))), ...TOPS.flatMap((kind) => SLEEVES.map((sleeves) => ({ top: { kind, sleeves } }))), ...TOPS.map((kind) => ({ top: { kind }, body: { shape: 'woman', build: 1 } })), ...PATTERNS.map((pattern) => ({ top: { pattern }, bottom: { pattern } })), ...BOTTOMS.flatMap((kind) => SHOES.map((shoes) => ({ bottom: { kind }, shoes: { kind: shoes } }))), ...BAGS.map((kind) => ({ bag: { kind } }))]; let most = 0
  for (const raw of all) { const wrong: string[] = [], look = readLook(raw, { wrong: (w) => wrong.push(w) }); expect(wrong).toEqual([]); const t = whole(look, 3); expect(t, JSON.stringify(raw)).toBeLessThan(15_000); most = Math.max(most, t) }
  console.log(all.length, 'choices, at most', most, 'triangles')
}, 60_000)
