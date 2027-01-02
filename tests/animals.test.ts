import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { PerspectiveCamera, Scene } from 'three'
import { describe, expect, it, vi } from 'vitest'

import { AWAY, createAnimals, type Animals, type Vehicle } from '../src/animals/animals'
import { Beast, WAYS, type Around } from '../src/animals/beast'
import { FAR_SIZE, NEAR_SIZE } from '../src/animals/bodies'
import { B, bodyOf, type Body } from '../src/animals/body'
import { NAMES, SPECS, type Name } from '../src/animals/kinds'
import { LOOKS } from '../src/animals/looks'
import { frameOf } from '../src/animals/pose'
import { animalsAt, CROP, Floor, REGIONS } from '../src/animals/where'
import { COVER, heightIn, readPack, SURFACE, type Pack } from '../src/data/pack'
import { createPhysics, STEP } from '../src/person/physics'
import { cornerOf, frameAt, squareAt, tileOf, toMetres, type Place } from '../src/world/geo'
import { setBare } from '../src/world/bare'
import { makeLook } from '../src/world/look'
import type { Ground, Piece } from '../src/world/parts'

// The bodies are made here without a worker, and other work may run on this computer.
vi.setConfig({ testTimeout: 60_000 })
const kindsAt = (lat: number, lon: number, high = 50, snow = false) => animalsAt(lat, lon, high, snow).rules.map((r) => r.kind)
const inTown = (lat: number, lon: number) => animalsAt(lat, lon, 50).rules.filter((r) => r.town !== 'never').map((r) => r.kind)

describe('which animals live where', () => {
  it('knows the places that were asked for', () => {
    expect(kindsAt(10.77, 76.65)).toEqual(expect.arrayContaining(['zebu', 'goat', 'dog', 'cat', 'buffalo'])); expect(kindsAt(10.77, 76.65)).not.toContain('elephant')
    expect(kindsAt(10.09, 77.06, 1500)).toContain('elephant'); expect(kindsAt(25.1, 55.6)).toContain('camel'); expect(kindsAt(27, 13)).toContain('camel')
    expect(kindsAt(46.6, 8.0, 1100)).toContain('cow'); expect(kindsAt(46.6, 8.0, 2300)).toContain('ibex'); expect(kindsAt(54.5, -3)).toContain('sheep'); expect(kindsAt(-44, 170)).toContain('sheep')
    expect(kindsAt(34.685, 135.843)).toEqual(['sika']); expect(kindsAt(35, 135.77)).toContain('sika'); expect(kindsAt(-32, 22)).toContain('springbok'); expect(kindsAt(-25, 31)).toContain('zebra'); expect(kindsAt(-16.5, -56.7)).toContain('capybara'); expect(kindsAt(45, -75)).toContain('deer'); expect(kindsAt(69, 24)).toEqual(['reindeer'])
  })
  it('puts nothing where it would be wrong', () => {
    for (const [lat, lon] of [[24.47, 39.61], [25.2, 55.3], [30.05, 31.25], [15.6, 32.5], [33.3, 44.4], [35.7, 51.4]]) expect(kindsAt(lat, lon), `${lat},${lon}`).not.toContain('dog')
    for (const [lat, lon] of [[48.86, 2.35], [51.5, -0.12], [40.7, -74], [-33.9, 18.4], [35.68, 139.7], [52.5, 13.4]]) for (const k of inTown(lat, lon)) expect(['cat', 'dog'], `${k} in the town at ${lat},${lon}`).toContain(k)
    // Snow in the mountains: only those that stay outside.
    for (const high of [800, 1500, 2300]) for (const k of kindsAt(46.6, 8, high, true)) expect(['ibex', 'deer']).toContain(k)
    for (let lat = -85; lat < 85; lat += 5) for (let lon = -180; lon < 180; lon += 5) for (const k of kindsAt(lat, lon, 300, true)) expect(['ibex', 'deer', 'reindeer', 'sika', 'sheep', 'horse', 'llama']).toContain(k)
    expect(kindsAt(-75, 0)).toEqual([])
  })
  it('has at most six kinds in a region, and a home for every kind', () => { for (const r of REGIONS) expect(r.rules.length, r.name).toBeLessThanOrEqual(6); const all = new Set(REGIONS.flatMap((r) => [...r.rules, ...(r.snow ?? [])].map((q) => q.kind))); for (const n of NAMES) expect(all.has(n), n).toBe(true) })
})

const made = new Map<string, Body>(), body = (n: Name, size: number) => { const k = n + size; let b = made.get(k); if (!b) made.set(k, (b = bodyOf(SPECS[n], size))); return b }
describe('their bodies', () => {
  it.each(NAMES)('%s stands on the ground, in its true size, with joints for every point', (n) => {
    const b = body(n, NEAR_SIZE), far = body(n, FAR_SIZE), h = SPECS[n].h; let low = 9, back = 0
    for (let i = 0; i < b.position.length; i += 3) { low = Math.min(low, b.position[i + 1]); if (Math.abs(b.position[i + 2] - SPECS[n].front.j[0][1] * h) < 0.06 * h && Math.abs(b.position[i]) < 0.05 * h) back = Math.max(back, b.position[i + 1]); if (!Number.isFinite(b.position[i])) low = NaN }
    expect(low).toBeGreaterThan(-0.02 * h); expect(low).toBeLessThan(0.02 * h); expect(back / h).toBeGreaterThan(0.85); expect(back / h).toBeLessThan(1.45)
    let odd = 0; for (let i = 0; i < b.weights.length; i += 4) if (b.weights[i] + b.weights[i + 1] + b.weights[i + 2] + b.weights[i + 3] !== 255) odd++; expect(odd).toBe(0)
    expect(b.index.length / 3).toBeLessThan(9500); expect(far.index.length / 3).toBeLessThan(2900); expect(LOOKS[n].length).toBeGreaterThan(0); expect(B.head).toBe(5)
  })
})

describe('how one moves', () => {
  const plain = (up = 0): Around => ({ time: 0, calm: false, night: 0, x: 1e4, y: 1.6, z: 0, height: (x) => x * up, free: () => true })
  it.each(NAMES)('the feet of a %s do not slide, on level ground and on a slope', (n) => {
    for (const up of [0, 0.2]) {
      const a = plain(up), b = new Beast(), was = new Float64Array(8); b.put(n, frameOf(SPECS[n]), 5, 0, 0, 0.7, 'stand', a); b.go(14, -9, 0); let way = 0, slid = 0, off = 0, steps = 0
      for (let i = 0; i < 60 * 9; i++) {
        const x = b.x, z = b.z, stood = [0, 1, 2, 3].map((k) => b.planted(k)); for (let k = 0; k < 4; k++) { was[k * 2] = b.feet[k * 6]; was[k * 2 + 1] = b.feet[k * 6 + 2] }
        a.time += 1 / 60; b.update(1 / 60, a); way += Math.hypot(b.x - x, b.z - z)
        for (let k = 0; k < 4; k++) if (b.planted(k)) { if (stood[k]) slid = Math.max(slid, Math.hypot(b.feet[k * 6] - was[k * 2], b.feet[k * 6 + 2] - was[k * 2 + 1])); else steps++; off = Math.max(off, Math.abs(b.feet[k * 6 + 1] - a.height(b.feet[k * 6], b.feet[k * 6 + 2])!)) }
      }
      expect(way).toBeGreaterThan(2); expect(steps).toBeGreaterThan(8); expect(slid).toBeLessThan(1e-9); expect(off).toBeLessThan(1e-6)
      for (const v of b.pose.feet) expect(Number.isFinite(v)).toBe(true)
    }
  })
  it('gets up and goes away when somebody comes close, and stops again', () => {
    for (const n of ['zebu', 'goat', 'dog', 'cat', 'sheep', 'camel'] as Name[]) {
      const a = plain(), b = new Beast(); b.put(n, frameOf(SPECS[n]), 9, 0, 0, 1, n === 'dog' ? 'side' : 'lie', a); a.x = WAYS[n].leave * 0.6; a.z = 0
      for (let i = 0; i < 60 * 14; i++) { a.time += 1 / 60; b.update(1 / 60, a) } const d = Math.hypot(b.x - a.x, b.z); expect(d, n).toBeGreaterThan(WAYS[n].leave); expect(d, n).toBeLessThan(WAYS[n].leave + 16); expect(Math.max(b.pose.lie, b.pose.side), n).toBeLessThan(1)
    }
  })
})

/* ---------- on land ---------- */

const store = fileURLToPath(new URL('../store/squares/15/', import.meta.url))
const stored = (x: number, y: number): Pack | null => { if (!existsSync(`${store}${x}`)) return null; const f = readdirSync(`${store}${x}`).filter((n) => n.startsWith(`${y}.`) && n.endsWith('.rew')).pop(); if (!f) return null; const b = readFileSync(`${store}${x}/${f}`); return readPack(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer) }
/** A square of meadows with a road, a house, a pond and a steep hill in the east. */
function madeUp(x: number, y: number): Pack {
  const n = 257, heights = new Float32Array((n + 2) ** 2), cells = new Uint8Array(64 * 64).fill(COVER.grass); for (let j = 0; j < n + 2; j++) for (let i = 0; i < n + 2; i++) heights[j * (n + 2) + i] = 50 + Math.max(0, i - 180) * 4
  return {
    bytes: new ArrayBuffer(0), x, y, version: 1, quality: { height: 0, picture: 0, map: 0, all: 0 }, side: 1200, n, heights: () => heights, picture: () => null, cover: () => ({ n: 64, cells }), names: () => [], sources: () => [],
    roads: () => [{ kind: 4, surface: 0, bridge: false, width: 5, name: '', points: new Float32Array([0, 50, 0.5, 1, 50, 0.52]) }],
    houses: () => [{ kind: 0, floors: 1, roof: 1, colour: 0, floor: 50, height: 3, seed: 1, rings: [new Float32Array([0.42, 0.44, 0.44, 0.44, 0.44, 0.46, 0.42, 0.46])] }],
    waters: () => [{ kind: 1, line: false, width: 0, level: 50, rings: [new Float32Array([0.55, 50, 0.53, 0.6, 50, 0.53, 0.6, 50, 0.58, 0.55, 50, 0.58])] }],
  }
}
interface Land extends Ground { move: (x: number, z: number) => void }
function landAt(place: Place, real: boolean): Land | null {
  const frame = frameAt(place), side = frame.side, calls = new Set<(x: number, z: number) => void>(), pieces: Piece[] = []
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const tile = { x: frame.zero.x + i, y: frame.zero.y + j }, pack = real ? stored(tile.x, tile.y) : madeUp(tile.x, tile.y); if (!pack) return null; pieces.push({ tile, version: 1, pack, ...cornerOf(frame, tile) }) }
  return {
    frame, pieces: () => pieces, onPieces: () => () => {}, onShift: (c) => { calls.add(c); return () => calls.delete(c) }, height: (x, z) => { const t = squareAt(frame, x, z), p = pieces.find((q) => q.tile.x === t.x && q.tile.y === t.y); return p ? heightIn(p.pack.heights(), p.pack.n, (x - p.x) / side, (z - p.z) / side) : null },
    move: (x, z) => { frame.zero = { x: frame.zero.x - Math.round(x / side), y: frame.zero.y - Math.round(z / side) }; for (const p of pieces) { p.x += x; p.z += z } for (const c of calls) c(x, z) },
  }
}
const camera = new PerspectiveCamera(), day = new Date('2026-12-31T10:00:00Z')
function visit(ground: Ground, place: Place, at: Date = day, look = makeLook()) {
  const scene = new Scene(), animals = createAnimals({ scene, look, ground, place, day: at, make: (n, s, done) => done(body(n, s)) }), p = toMetres(ground.frame, place), me = { x: p.x, y: ground.height(p.x, p.z) ?? 0, z: p.z }, times: number[] = []
  return { animals, me, look, scene, times, run: (seconds: number, now: { night?: number; jeep?: Vehicle | null } = {}) => { for (let t = 0; t < seconds; t += 1 / 60) { me.y = ground.height(me.x, me.z) ?? me.y; camera.position.set(me.x, me.y + 1.7, me.z); const a = performance.now(); animals.update(camera, me, 1 / 60, { night: now.night ?? 0, jeep: now.jeep }); times.push(performance.now() - a) } } }
}
const whom = (a: Animals) => a.beasts.filter((b) => b.on).map((b) => `${b.name} ${b.homeX.toFixed(2)} ${b.homeZ.toFixed(2)} ${b.scale.toFixed(3)}`).sort()
const toLine = (x: number, z: number, p: Float32Array, side: number, each: number, closed = false) => { let best = 1e9; const n = p.length; for (let i = 0; i < n; i += each) { const k = i + each >= n ? 0 : i + each; if (!k && !closed) break; const ax = p[i] * side, az = p[i + each - 1] * side, dx = p[k] * side - ax, dz = p[k + each - 1] * side - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1e-9))); best = Math.min(best, Math.hypot(x - ax - t * dx, z - az - t * dz)) } return best }
const inside = (x: number, z: number, g: Float32Array, side: number, each: number) => { let odd = false; for (let i = 0; i < g.length; i += each) { const k = (i + each) % g.length, ax = g[i] * side, az = g[i + each - 1] * side, bx = g[k] * side, bz = g[k + each - 1] * side; if (az > z !== bz > z && x < ax + ((z - az) / (bz - az)) * (bx - ax)) odd = !odd } return odd }
/** Everything that is wrong with where they stand, by the true lines and not by the painted cells. */
function wrong(g: Ground, a: Animals): string[] {
  const out: string[] = [], side = g.frame.side
  for (const b of a.beasts) if (b.on) for (const p of g.pieces()) {
    const x = b.x - p.x, z = b.z - p.z; if (x < 0 || z < 0 || x >= side || z >= side) continue
    for (const r of p.pack.roads()) if (!r.bridge && r.surface !== SURFACE.earth && r.kind < 6 && toLine(x, z, r.points, side, 3) < r.width / 2 + 0.2) out.push(`${b.name} on a road`)
    for (const h of p.pack.houses()) if (inside(x, z, h.rings[0], side, 2) || toLine(x, z, h.rings[0], side, 2, true) < 1.6) out.push(`${b.name} in a house`)
    for (const w of p.pack.waters()) if (w.line ? toLine(x, z, w.rings[0], side, 3) < w.width / 2 : inside(x, z, w.rings[0], side, 3)) out.push(`${b.name} in the water`)
    const s = Math.hypot(g.height(b.x + 1, b.z)! - g.height(b.x - 1, b.z)!, g.height(b.x, b.z + 1)! - g.height(b.x, b.z - 1)!) / 2; if (s > 1) out.push(`${b.name} on a slope of ${s.toFixed(2)}`)
  }
  return out
}

/** Beside the road of the made-up square, in England: sheep. */
const FIELDS: Place = (() => { const t = tileOf({ lat: 54.5, lon: -2.5 }), n = 2 ** 15, y = Math.PI * (1 - (2 * (t.y + 0.5)) / n); return { lat: (Math.atan(Math.sinh(y)) * 180) / Math.PI, lon: ((t.x + 0.45) / n) * 360 - 180 } })()
describe('animals on the land', () => {
  it('are the same for everybody on the same day, however one walks, and others on the next day', () => {
    const g = landAt(FIELDS, false)!, a = visit(g, FIELDS), b = visit(g, FIELDS), c = visit(g, FIELDS, new Date('2027-01-01T10:00:00Z'))
    a.run(9); b.run(1); b.me.x += 9; b.run(1); b.me.x -= 9; b.run(9); c.run(5); expect(whom(a.animals).length).toBeGreaterThan(2)
    // Within 80 m the very same ones. Farther away the last of the twelve places may be given to another one, 15 m nearer or farther.
    const close = (v: typeof a) => v.animals.beasts.filter((q) => q.on && q.there && Math.hypot(q.homeX - v.me.x, q.homeZ - v.me.z) < 80).map((q) => `${q.name} ${q.homeX.toFixed(2)} ${q.homeZ.toFixed(2)} ${q.scale.toFixed(3)}`).sort(), mine = close(a); expect(mine.length).toBeGreaterThan(2); expect(close(b)).toEqual(close(a)); expect(whom(c.animals)).not.toEqual(whom(a.animals))
    // Away and back again: they are there as before.
    a.me.x += 420; a.run(6); a.me.x -= 420; a.run(9); expect(close(a)).toEqual(mine)
  })
  it('stand where they may, never close to the start, and few enough', () => {
    const g = landAt(FIELDS, false)!, a = visit(g, FIELDS); a.run(4); expect(wrong(g, a.animals)).toEqual([]); for (const b of a.animals.beasts) if (b.on) expect(Math.hypot(b.homeX - a.me.x, b.homeZ - a.me.z)).toBeGreaterThan(8)
    for (let i = 0; i < 12; i++) { a.me.x += 30; a.run(2); expect(wrong(g, a.animals)).toEqual([]); const n = a.animals.numbers(); expect(n.animals).toBeLessThanOrEqual(12); expect(n.triangles).toBeLessThan(60_000) }
    a.animals.amount(0); a.run(4); expect(a.animals.numbers().animals).toBe(0); expect(a.animals.near()).toEqual([])
  })
  it('stay out of what people built', () => {
    const g = landAt(FIELDS, false)!, look = makeLook(), p = toMetres(g.frame, FIELDS); setBare(look.bare.value, [{ x: p.x, z: p.z, c: 1, s: 0, a: 90, b: 60 }]); const a = visit(g, FIELDS, day, look); a.run(20); expect(a.animals.numbers().animals).toBeGreaterThan(0)
    for (const b of a.animals.beasts) if (b.on) expect(Math.abs(b.x - p.x) > 90 || Math.abs(b.z - p.z) > 60).toBe(true)
  })
  it('go with the zero point of the land', () => {
    const g = landAt(FIELDS, false)!, a = visit(g, FIELDS); a.run(4); a.animals.update(camera, a.me, 1e-6, { night: 0 }); const before = a.animals.near().map((n) => `${n.kind} ${n.far.toFixed(2)}`), side = g.frame.side; expect(before.length).toBeGreaterThan(0)
    g.move(side, -side); a.me.x += side; a.me.z -= side; a.animals.moved(side, -side); a.animals.update(camera, a.me, 1e-6, { night: 0 }); expect(a.animals.near().map((n) => `${n.kind} ${n.far.toFixed(2)}`)).toEqual(before); a.run(3); expect(wrong(g, a.animals)).toEqual([])
  })
  it('get out of the way of a jeep, or it is told to brake', () => {
    const g = landAt(FIELDS, false)!, a = visit(g, FIELDS); a.run(4); const b = a.animals.beasts.find((q) => q.on && q.f.h > 0.6)!, jeep: Vehicle = { place: { x: b.x - 34, z: b.z }, heading: Math.PI / 2, speed: 8, here: true, driving: true }; let least = 1e9, braked = false, ran = false
    for (let i = 0; i < 60 * 9; i++) { a.run(1 / 60, { jeep }); if (a.animals.brake) { braked = true; jeep.speed = Math.max(0, jeep.speed - 6 / 60) } else jeep.speed = Math.min(8, jeep.speed + 2 / 60); jeep.place.x += jeep.speed / 60; ran ||= b.fast; for (const q of a.animals.beasts) if (q.on && q.f.h > 0.6) least = Math.min(least, q.gap(jeep.place.x, jeep.place.z)) }
    expect(ran || braked).toBe(true); expect(least).toBeGreaterThan(1)
  })
  it('are solid when they are large and near, also after the zero point moved', async () => {
    const g = landAt(FIELDS, false)!, a = visit(g, FIELDS), physics = await createPhysics(g); a.animals.solid(physics); a.run(4); const b = a.animals.beasts.find((q) => q.on && q.f.h * q.scale > 0.62)!, side = g.frame.side; expect(b).toBeDefined()
    const hits = () => { a.me.x = b.x + 9; a.me.z = b.z; a.run(0.1); physics.around([a.me]); physics.step(STEP); const h = b.f.h * b.scale * (b.pose.lie > 0.5 ? 0.3 : 0.6), r = physics.world.castRay(new physics.R.Ray({ x: b.x, y: b.y + h, z: b.z - 3 }, { x: 0, y: 0, z: 1 }), 6, true); return r ? Math.abs(r.timeOfImpact - 3) : 9 }
    expect(hits()).toBeLessThan(b.f.h * 0.75); g.move(-side, side); a.animals.moved(-side, side); a.me.x -= side; a.me.z += side; expect(hits()).toBeLessThan(b.f.h * 0.75)
    const before = physics.world.colliders.len(); a.animals.dispose(); expect(physics.world.colliders.len()).toBeLessThan(before); physics.dispose()
  })
  it('run from the horn, hold still when less movement is wanted, and one can be put before the camera', () => {
    const g = landAt(FIELDS, false)!, a = visit(g, FIELDS); a.run(5); const b = a.animals.beasts.filter((q) => q.on && q.shown > 0.5).sort((p, q) => Math.hypot(p.x - a.me.x, p.z - a.me.z) - Math.hypot(q.x - a.me.x, q.z - a.me.z))[0], x = b.x, z = b.z; a.animals.horn(x + 8, z); a.run(5); expect(Math.hypot(b.x - x - 8, b.z - z)).toBeGreaterThan(10)
    const look = makeLook(), scene = new Scene(), quiet = createAnimals({ scene, look, ground: g, calm: true, place: FIELDS, day, make: (n, s, done) => done(body(n, s)) }); let walked = 0
    for (let i = 0; i < 60 * 20; i++) { const was = quiet.beasts.map((q) => [q.x, q.z, q.on, q.homeX]); quiet.update(camera, a.me, 1 / 60, { night: 0 }); quiet.beasts.forEach((q, k) => { if (q.on && was[k][2] && was[k][3] === q.homeX) walked = Math.max(walked, Math.hypot(q.x - (was[k][0] as number), q.z - (was[k][1] as number)) * 60) }) } expect(quiet.numbers().animals).toBeGreaterThan(0); expect(walked).toBeLessThan(1.2)
    a.animals.show('elephant', 9); a.run(1); const e = a.animals.beasts.find((q) => q.on && q.name === 'elephant'); expect(e).toBeDefined(); expect(Math.hypot(e!.x - a.me.x, e!.z - a.me.z)).toBeLessThan(12)
  })
  it('have keys that are the same on every page, also when one walks up from elsewhere', () => {
    const g = landAt(FIELDS, false)!, a = visit(g, FIELDS), b = visit(g, FIELDS); a.run(5); b.run(5); const keys = (v: typeof a) => v.animals.targets().map((t) => t.key).sort(); expect(keys(a).length).toBeGreaterThan(2); expect(keys(b)).toEqual(keys(a)); expect(new Set(keys(a)).size).toBe(keys(a).length); for (const k of keys(a)) expect(k).toMatch(/^w[0-9a-z/#:_.-]{1,60}$/)
    // Who came down 90 m further on meets the same ones of the land, with the same keys; only the first group is their own.
    const n = 2 ** 15, far: Place = { lat: FIELDS.lat, lon: FIELDS.lon + (90 / g.frame.side / n) * 360 }, c = visit(g, far); c.run(6); const of = (v: typeof a) => new Map(v.animals.targets().filter((t) => !t.key.startsWith('wf')).map((t) => [t.key, t.kind])), x = of(a), y = of(c); let both = 0; for (const [k, kind] of x) if (y.has(k)) { both++; expect(y.get(k)).toBe(kind) } expect(both).toBeGreaterThan(0)
  })
  it('fall when they are hit, lie still, fade, and come back only after some minutes', () => {
    const g = landAt(FIELDS, false)!, a = visit(g, FIELDS); a.run(4); const t = { ...a.animals.targets()[0] }, b = a.animals.beasts.find((q) => q.on && Math.hypot(q.x - t.x, q.z - t.z) < 0.01)!; expect(a.animals.fall('nobody')).toBe(false); expect(a.animals.fall('w1/2/3/4#0:1')).toBe(false); expect(a.animals.fall(t.key)).toBe(true); a.run(2); const x = b.x, z = b.z; expect(b.pose.side).toBe(1); expect(a.animals.targets().find((q) => q.key === t.key)!.down).toBe(true); expect(a.animals.near().some((n) => Math.hypot(n.x - b.x, n.z - b.z) < 0.01)).toBe(false)
    a.me.x = b.x + 1; a.me.z = b.z; a.animals.horn(b.x + 3, b.z); a.run(10); expect(Math.hypot(b.x - x, b.z - z)).toBe(0); expect(b.shown).toBe(1); a.run(12); const there = () => a.animals.targets().some((q) => q.key === t.key); expect(there()).toBe(false); a.run(AWAY - 30); expect(there()).toBe(false); a.run(20); a.me.x += 40; a.run(25); expect(there()).toBe(true)
  })
  it('open the mouth while they are heard, and stop eating for it', () => {
    const g = landAt(FIELDS, false)!, a = visit(g, FIELDS); a.run(4); const t = a.animals.targets()[0], key = t.key, b = a.animals.beasts.find((q) => q.on && Math.hypot(q.x - t.x, q.z - t.z) < 0.01)!; expect(t.tall).toBeCloseTo(b.f.h * b.scale); expect(t.runs).toBe(false)
    a.animals.calls('nobody', 2); a.run(0.3); expect(b.pose.jaw).toBeLessThan(0.2); a.animals.calls(key, 1.5); a.run(0.7); expect(b.pose.jaw).toBeGreaterThan(0.27); a.run(2); expect(b.pose.jaw).toBeLessThan(0.2)
  })
  it('run from a hunter that is near', () => {
    const g = landAt(FIELDS, false)!, a = visit(g, FIELDS); a.run(4); const t = a.animals.targets().filter((q) => !q.key.startsWith('wf')).at(-1) ?? a.animals.targets()[0], key = t.key, x = t.x + 7, z = t.z, far = () => { const q = a.animals.targets().find((o) => o.key === key)!; return Math.hypot(q.x - x, q.z - z) }; a.animals.fear([{ x, z, speed: 4 }]); a.run(4); expect(far()).toBeGreaterThan(10)
  })
  it('sleep at night, and cost little', () => {
    const g = landAt(FIELDS, false)!, a = visit(g, FIELDS); a.run(4, { night: 1 }); const on = a.animals.beasts.filter((b) => b.on); expect(on.length).toBeGreaterThan(0); expect(on.filter((b) => b.doing === 'lie' || b.doing === 'side').length / on.length).toBeGreaterThan(0.4)
    a.times.length = 0; a.run(10); expect(a.times.reduce((s, t) => s + t, 0) / a.times.length).toBeLessThan(0.5)
  })
  it('know of a house on the border that is written in the next square', () => {
    const at: Place = { lat: 54.5, lon: -2.5 }, t = tileOf(at), side = frameAt(at).side, here = madeUp(t.x, t.y), next = { ...madeUp(t.x + 1, t.y), houses: () => [{ kind: 0, floors: 1, roof: 1, colour: 0, floor: 50, height: 3, seed: 1, rings: [new Float32Array([-0.02, 0.1, 0.02, 0.1, 0.02, 0.12, -0.02, 0.12])] }] } as Pack
    const make = (beside: { pack: Pack; x: number; z: number }[]) => { const f = new Floor(here, side, side - 120, 0, 120, beside); while (!f.go(50)); return f }, x = side - 0.01 * side, z = side * 0.11
    expect(make([]).at(x, z) & 1).toBe(0); expect(make([{ pack: next, x: side, z: 0 }]).at(x, z) & 1).toBe(1)
  })
  it('keep out of rows of tea', () => {
    const at: Place = { lat: 54.5, lon: -2.5 }, t = tileOf(at), side = frameAt(at).side, pack = madeUp(t.x, t.y), c = pack.cover()!, tea = (x: number, z: number) => c.cells[Math.floor((z / side) * c.n) * c.n + Math.floor((x / side) * c.n)] === COVER.tea; for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) if ((i >> 2) % 2 && (j >> 2) % 2) c.cells[j * 64 + i] = COVER.tea
    const floor = new Floor(pack, side, 100, 100, 150); while (!floor.go(50)); let shut = 0; for (let z = 101; z < 249; z += 1.7) for (let x = 101; x < 249; x += 1.7) { const bits = floor.at(x, z), near = tea(x, z); if (near && !(bits & 1)) { expect(bits & CROP).toBeTruthy(); shut++ } } expect(shut).toBeGreaterThan(100)
  })
  for (const [name, place] of [['the start in Kerala', { lat: 10.77, lon: 76.74 }], ['Palakkad', { lat: 10.775, lon: 76.655 }], ['Munnar', { lat: 10.0889, lon: 77.0595 }], ['Paris', { lat: 48.8566, lon: 2.3522 }], ['the Alps', { lat: 46.62, lon: 8.04 }]] as [string, Place][]) {
    const g = landAt(place, true); it.skipIf(!g)(`stand well in ${name}`, () => { const a = visit(g!, place); a.run(8); expect(wrong(g!, a.animals)).toEqual([]); if (name === 'Paris') for (const b of a.animals.beasts) if (b.on) expect(['cat', 'dog']).toContain(b.name); a.run(60); expect(wrong(g!, a.animals)).toEqual([]) })
  }
})
