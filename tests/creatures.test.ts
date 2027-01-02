import { Mesh, MeshBasicMaterial, PerspectiveCamera, Scene, ShaderChunk, ShaderLib, SphereGeometry, Vector3, type SkinnedMesh } from 'three'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { createAnimals, type Vehicle } from '../src/animals/animals'
import { bodyOf } from '../src/animals/body'
import { SPECS } from '../src/animals/kinds'
import { frameFrom, piecesOf, shapeOf, wearShape } from '../src/assets/bones'
import { BACK, LIES, type Owner } from '../src/assets/creature'
import { createCreatures, MOST, MOST_HANDHELD, type Ask, type Creatures } from '../src/assets/creatures'
import { Gait, walkOf, type Moves } from '../src/assets/gait'
import { readRow, writeRow, type AnimalLife, type Does, type Row } from '../src/assets/life'
import { createPhysics, type Physics } from '../src/person/physics'
import { toMetres } from '../src/world/geo'
import { makeLook } from '../src/world/look'
import { handMade, HOUSES, MEADOW, POND, pretendLand, type HandMade, type Land } from '../trial/creatures.land'

// Other work may run on this computer.
vi.setConfig({ testTimeout: 60_000 })
const STEP = 1 / 30, id = (n: number | string) => `spot${String(n).padStart(12, '0')}`, thing = (k: string) => `thing${k}`.padEnd(16, '0').slice(0, 16)
type Owns = Owner & { heading: number }

describe('the body of a made animal', () => {
  const frame = (k: HandMade) => { const { model, life } = handMade(k); return frameFrom(piecesOf(model).groups, life).frame }
  it('gets knees, and more joints where it is long', () => {
    const dog = frame('dog'), dino = frame('dinosaur'), snake = frame('snake'), block = frame('block'), spider = frame('spider')
    expect(dog.legs.length).toBe(4); for (const l of dog.legs) { expect(l.joints.length).toBe(3); expect(l.a).toBeGreaterThan(0.1); expect(l.b).toBeGreaterThan(0.08) } expect(dog.leg).toBeCloseTo(0.44, 1); expect(dog.jaws.length).toBe(1)
    expect(dino.legs.length).toBe(2); expect(dino.tails[0].joints.length).toBe(3); expect(dino.heads[0].joints.length).toBeGreaterThan(1); expect(dino.arms.length).toBe(2); expect(snake.body.length).toBe(5); expect(block.joints.length).toBe(1); expect(spider.legs.length).toBe(8); expect(frame('bird').wings.length).toBe(2)
  })
  it('costs few draw calls, and copies share it', () => {
    const { model, life } = handMade('dog'), s = shapeOf(model, life, makeLook()); expect(s.parts.length).toBe(1); const a = wearShape(s), b = wearShape(s); expect((a.group.children[0] as SkinnedMesh).geometry).toBe((b.group.children[0] as SkinnedMesh).geometry); expect(s.users).toBe(2); a.free(); b.free(); expect(s.users).toBe(0)
    const g = s.parts[0].geometry, w = g.getAttribute('skinWeight'), p = g.getAttribute('position'); for (let i = 0; i < w.count; i++) { expect(w.getX(i) + w.getY(i)).toBeCloseTo(1, 2); expect(Number.isFinite(p.getX(i))).toBe(true) }
  })
  it('what shines by itself has a program that is whole, as the points of light in the eyes', () => {
    const { model, life } = handMade('dog'); model.add(new Mesh(new SphereGeometry(0.02), new MeshBasicMaterial())); const s = shapeOf(model, life, makeLook()); expect(s.parts.map((p) => p.material.type).sort()).toEqual(['MeshBasicMaterial', 'MeshStandardMaterial'])
    const whole = (text: string): string => text.replace(/^[ \t]*#include +<([\w.]+)>/gm, (_, name: string) => whole(ShaderChunk[name as keyof typeof ShaderChunk]))
    for (const { material } of s.parts) {
      const lib = material.type === 'MeshBasicMaterial' ? ShaderLib.basic : ShaderLib.standard, program = { uniforms: {}, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader }; material.onBeforeCompile(program as never, null as never)
      for (const [now, was] of [[program.vertexShader, lib.vertexShader], [program.fragmentShader, lib.fragmentShader]]) { const old = new Set(was.split('\n')), ours = now.split('\n').filter((l) => !old.has(l)).join('\n'), names = new Set(ours.match(/\bv[A-Z]\w*/g)); expect(names.size).toBeGreaterThan(0); for (const n of names) expect(whole(now), `${material.type} ${n}`).toMatch(new RegExp(`varying [^;]*\\b${n}\\b`)) }
    }
  })
  const moves = (o: Partial<Moves> = {}): Moves => ({ x: 0, y: 0, z: 0, yaw: 0.4, speed: 0, does: 'stands', bank: 0, climb: 0, flaps: 0, looks: 0, lookX: 0, lookY: 0, lookZ: 0, joy: 0, hand: 1, ...o })
  it('the mouth is open while it is heard, and closes again', () => {
    const f = frame('dog'), g = new Gait(f, 2), c = moves(), j = f.jaws[0]!, up = f.joints[j].up, angle = () => { let t = 0; for (let n = 0; n < 9; n++) t += g.R[j * 9 + n]! * g.R[up * 9 + n]!; return Math.acos(Math.min(1, (t - 1) / 2)) }, run = (seconds: number) => { for (let i = 0; i < seconds * 60; i++) g.update(1 / 60, c, () => 0, i / 60) }
    run(0.5); expect(angle()).toBeLessThan(0.05); c.calls = 1; run(0.5); expect(angle()).toBeGreaterThan(0.4); c.calls = 0; run(0.6); expect(angle()).toBeLessThan(0.05)
  })
  it('a standing foot does not slide, and no leg comes off, walking and running', () => {
    for (const k of ['dog', 'dinosaur', 'spider'] as const) for (const fast of [0.6, 1, 3]) {
      const f = frame(k), g = new Gait(f, 2), v = walkOf(f.life.high) * fast, c = moves({ speed: v, does: fast > 2 ? 'runs' : 'walks' }); let slid = 0, torn = 0, steps = 0; const was = new Float64Array(f.legs.length * 2)
      for (let i = 0; i < 400; i++) {
        const dt = 1 / 60; c.x += Math.sin(c.yaw) * v * dt; c.z -= Math.cos(c.yaw) * v * dt; c.yaw += 0.2 * dt; const stood = f.legs.map((_, n) => g.planted(n)); for (let n = 0; n < f.legs.length; n++) { was[n * 2] = g.feet[n * 6]; was[n * 2 + 1] = g.feet[n * 6 + 2] } g.update(dt, c, () => 0, i * dt)
        if (i > 1) for (let n = 0; n < f.legs.length; n++) { if (stood[n] && !g.planted(n)) steps++; if (stood[n] && g.planted(n)) slid = Math.max(slid, Math.hypot(g.feet[n * 6] - was[n * 2], g.feet[n * 6 + 2] - was[n * 2 + 1])) }
        // From the hip to the knee and from the knee to the ankle it is always as far as in the file.
        for (const l of f.legs) { const at = (j: number) => new Vector3(g.P[j * 3], g.P[j * 3 + 1], g.P[j * 3 + 2]), [h, s, e] = l.joints.map(at); torn = Math.max(torn, Math.abs(h.distanceTo(s) - l.a), Math.abs(s.distanceTo(e) - l.b)) }
      }
      expect(slid, `${k} ${fast}`).toBeLessThan(1e-6); expect(torn, `${k} ${fast}`).toBeLessThan(1e-6); expect(steps).toBeGreaterThan(5)
    }
  })
  it('stays on the ground and in one piece, whatever it does', () => {
    for (const k of ['dog', 'dinosaur', 'bird', 'snake', 'spider', 'block'] as const) {
      const { model, life } = handMade(k), s = shapeOf(model, life, makeLook()), worn = wearShape(s), mesh = worn.group.children[0] as SkinnedMesh, J = mesh.geometry.getAttribute('skinIndex'), W = mesh.geometry.getAttribute('skinWeight'), g = new Gait(s.frame, 1), p = new Vector3(), pos = mesh.geometry.getAttribute('position'), idx = mesh.geometry.index!, size = Math.max(life.long, s.frame.top); let time = 0
      // As the graphics card does it.
      const edge = (i: number, out: Vector3) => { const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), T = worn.table; out.set(0, 0, 0); for (const [j, w] of [[J.getX(i), W.getX(i)], [J.getY(i), W.getY(i)]]) { const o = j * 16; out.x += w * (T[o] * x + T[o + 4] * y + T[o + 8] * z + T[o + 12]); out.y += w * (T[o + 1] * x + T[o + 5] * y + T[o + 9] * z + T[o + 13]); out.z += w * (T[o + 2] * x + T[o + 6] * y + T[o + 10] * z + T[o + 14]) } return out }, a = new Vector3(), b = new Vector3(), long = (i: number, j: number) => a.fromBufferAttribute(pos, i).distanceTo(b.fromBufferAttribute(pos, j))
      for (const does of ['stands', 'walks', 'sits', 'lies', 'eats', 'bites', 'dead'] as Does[]) {
        const c = moves({ does, speed: does === 'walks' ? walkOf(life.high) : 0 }); for (let i = 0; i < 150; i++) { time += 1 / 60; c.z -= (Math.cos(c.yaw) * c.speed) / 60; c.x += (Math.sin(c.yaw) * c.speed) / 60; g.update(1 / 60, c, () => 0, time) } g.write(worn.table); worn.changed()
        let low = 9, top = -9, torn = 0; for (let i = 0; i < pos.count; i += 3) { edge(i, p); low = Math.min(low, p.y); top = Math.max(top, p.y) } for (let i = 0; i + 1 < idx.count; i += 7) { const q = idx.getX(i), r = idx.getX(i + 1); torn = Math.max(torn, edge(q, p).clone().distanceTo(edge(r, new Vector3())) - long(q, r)) }
        expect(low, `${k} ${does}`).toBeGreaterThan(-0.15 * size); expect(low, `${k} ${does}`).toBeLessThan(0.14 * size); expect(torn, `${k} ${does}`).toBeLessThan(0.17 * size); if (does === 'dead') expect(top, k).toBeLessThan(k === 'dog' || k === 'dinosaur' ? 0.9 * s.frame.top : size)
      }
      worn.free()
    }
  })
})

// ---------- on the land ----------

interface Page { c: Creatures; ask: Ask; me: Owns; scene: Scene; bites: string[]; run: (seconds: number, each?: (t: number) => void) => void; put: (key: string, kind: HandMade, dx: number, dz: number, o?: { life?: Partial<AnimalLife>; pet?: boolean; rev?: number }) => void; at: (key: string) => { x: number; z: number; y: number } | null }
let land: Land, physics: Physics, start: { x: number; z: number }
beforeAll(async () => { land = pretendLand(); physics = await createPhysics(land); start = toMetres(land.frame, MEADOW); physics.around([start], true); physics.around([start], true) }, 60_000)
function page(o: { handheld?: boolean; calm?: boolean; animals?: Parameters<typeof createCreatures>[0]['animals']; me?: { x: number; z: number } } = {}): Page {
  const scene = new Scene(), look = makeLook(), camera = new PerspectiveCamera(60, 1.6, 0.1, 1000), at = o.me ?? start, me: Owns = { x: at.x, y: land.height(at.x, at.z)!, z: at.z, speed: 0, heading: 0, drives: false }, c = createCreatures({ scene, look, ground: land, physics: () => physics, handheld: o.handheld ?? false, calm: o.calm, animals: o.animals }), ask: Ask = { camera, focus: me, night: 0, owner: me, vehicle: null }, bites: string[] = []; c.onBite((k) => bites.push(k))
  return {
    c, ask, me, scene, bites, at: (key) => { const s = c.spots().find((q) => q.key === key); if (!s) return null; const r = scene.getObjectByName('living things')!.children.find((g) => Math.hypot(g.position.x - s.x, g.position.z - s.z) < 0.6); return { x: s.x, z: s.z, y: r?.position.y ?? NaN } },
    put: (key, kind, dx, dz, q = {}) => { const m = handMade(kind, q.life); c.add(key, { ...m, thing: thing(kind), rev: q.rev ?? 1, x: start.x + dx, z: start.z + dz, turn: 30, low: false, pet: q.pet ?? false }) },
    run: (seconds, each) => { for (let t = 0; t < seconds - 1e-9; t += STEP) { each?.(t); me.x += Math.sin(me.heading) * me.speed * STEP; me.z -= Math.cos(me.heading) * me.speed * STEP; camera.position.set(me.x - Math.sin(me.heading) * 4, me.y + 2.5, me.z + Math.cos(me.heading) * 4); camera.lookAt(me.x, me.y + 1.5, me.z); camera.updateMatrixWorld(); physics.around([me]); physics.step(STEP); c.update(STEP, ask) } },
  }
}
const share = (v: number, from: number) => (v - from) / land.frame.side, inBox = (x: number, z: number, [a, b, c, d]: readonly number[], more = 0) => { const p = land.pieces()[4], m = more / land.frame.side, u = share(x, p.x), v = share(z, p.z); return u > a - m && v > b - m && u < c + m && v < d + m }

describe('how they live', () => {
  it('they walk, rest and stay near their home, never in a wall, water, a tree or each other', () => {
    const p = page(); p.me.x += 60; const kinds: HandMade[] = ['dog', 'dog', 'spider', 'snake', 'block', 'dog', 'dog', 'dog']; kinds.forEach((k, i) => p.put(id(i), k, -14 + i * 8, -14 - (i % 3) * 5)); p.put(id('pond'), 'dog', 20, -14); const homes = new Map(p.c.spots().map((s) => [s.key, s])), did = new Map<string, number>(), far = new Map<string, number>(), ways = new Map<string, number>(), was = new Map<string, { x: number; z: number }>(); p.run(2); for (const s of p.c.spots()) homes.set(s.key, { ...s }); expect(homes.size).toBe(9)
    const wrong = new Set<string>(); let n = 0; p.run(150, () => {
      const all = p.c.spots(); for (const s of all) { const w = was.get(s.key), h = homes.get(s.key)!; if (w) { const d = Math.hypot(s.x - w.x, s.z - w.z); ways.set(s.key, (ways.get(s.key) ?? 0) + d); if (d > 0.5) wrong.add(`${s.key} jumps`) } was.set(s.key, { x: s.x, z: s.z }); far.set(s.key, Math.max(far.get(s.key) ?? 0, Math.hypot(s.x - h.x, s.z - h.z))) } if (n++ % 5) return
      for (const s of all) { if (HOUSES.some((b) => inBox(s.x, s.z, b, 0.02))) wrong.add(`${s.key} in a house`); if (inBox(s.x, s.z, POND, -0.7)) wrong.add(`${s.key} in the water`); if (land.trees.some((t) => Math.hypot(t.x - s.x, t.z - s.z) < t.radius)) wrong.add(`${s.key} in a tree`); if (all.some((o) => o !== s && Math.hypot(o.x - s.x, o.z - s.z) < 0.1)) wrong.add(`${s.key} in another one`) }
      for (const r of p.c.rows()) did.set(r.does, (did.get(r.does) ?? 0) + 1)
    }); expect([...wrong]).toEqual([])
    for (const [k, d] of far) expect(d, k).toBeLessThan(40); expect([...ways.values()].filter((d) => d > 5).length).toBeGreaterThan(6); for (const d of ['stands', 'walks', 'eats']) expect(did.get(d) ?? 0, d).toBeGreaterThan(10); p.c.dispose()
  })
  it('steps aside for who comes close, and jumps out of the way of a vehicle', () => {
    const p = page(); p.put(id('a'), 'dog', 0, -6); p.run(1.5); const a = p.c.spots()[0]; p.me.heading = Math.atan2(a.x - p.me.x, p.me.z - a.z); p.me.speed = 1.2; let least = 9; p.run(9, () => { const s = p.c.spots()[0]; least = Math.min(least, Math.hypot(s.x - p.me.x, s.z - p.me.z)) }); expect(least).toBeGreaterThan(0.35); p.c.dispose()
    for (const speed of [6, 14]) { const q = page(); q.me.x += 40; q.put(id('b'), 'dog', 0, -12); q.put(id('c'), 'dinosaur', 8, -12, { life: { hunts: false } }); q.run(1.5); const car: Vehicle = { place: { x: start.x - 50, z: start.z - 12 }, heading: Math.PI / 2, speed, here: true, driving: true }; q.ask.vehicle = car; let gap = 9; q.run(90 / speed, () => { car.place.x += speed * STEP; for (const s of q.c.spots()) { const dx = Math.abs(s.x - car.place.x), dz = Math.abs(s.z - car.place.z); gap = Math.min(gap, Math.max(dx - 2.2, dz - 1)) } }); expect(gap, `at ${speed} m/s`).toBeGreaterThan(0); q.c.dispose() }
  })
  it('holds still when less movement is wanted, and lies at night', () => {
    const p = page({ calm: true }); p.me.x += 30; for (let i = 0; i < 4; i++) p.put(id(i), 'dog', i * 4, -10); p.run(2); const a = p.c.spots(); p.run(40); p.c.spots().forEach((s, i) => expect(Math.hypot(s.x - a[i].x, s.z - a[i].z)).toBeLessThan(0.1)); p.c.dispose()
    const n = page(); n.me.x += 40; n.ask.night = 1; for (let i = 0; i < 6; i++) n.put(id(i), 'dog', i * 5, -10); n.run(60); expect(n.c.rows().filter((r) => r.does === 'lies').length).toBeGreaterThan(2); n.c.dispose()
  })
})

describe('a hunter', () => {
  it('catches prey, eats and rests, and never picks a person, a pet or another hunter', () => {
    const p = page(); p.me.x += 45; p.put(id('rex'), 'dinosaur', 0, -14); p.put(id('prey'), 'dog', 16, -16); p.put(id('pet'), 'dog', 6, -14, { life: { pet: true } }); p.put(id('rex2'), 'dinosaur', -25, -14); const by = new Map([[id('rex'), [] as string[]], [id('rex2'), []]]); let first = 0
    p.run(110, (t) => { for (const r of p.c.rows()) { const did = by.get(r.key); if (did && did.at(-1) !== r.does) did.push(r.does) } if (p.bites.length && !first) first = t }); expect(p.bites).toContain(id('prey')); expect(new Set(p.bites)).toEqual(new Set([id('prey')])); expect(p.bites.length).toBe(1)
    const did = [...by.values()].find((d) => d.includes('bites'))!; expect(did.join(' ')).toMatch(/runs.*bites (walks )?eats/); const rest = did.slice(did.indexOf('eats') + 1); expect(rest.length ? rest[0] : 'lies').not.toBe('runs'); expect(first).toBeGreaterThan(3); p.c.dispose()
  })
  it('leaves a visitor alone who stands beside it, whatever happens', () => {
    const p = page(); p.put(id('rex'), 'dinosaur', 0, -12); let least = 99; p.run(90, () => { const s = p.c.spots()[0]; if (s) least = Math.min(least, Math.hypot(s.x - p.me.x, s.z - p.me.z)) }); expect(p.bites).toEqual([]); expect(least).toBeGreaterThan(2); p.c.dispose()
  })
  it('hunts animals of the map, they run from it, and the one that is caught falls and stays away', () => {
    const scene = new Scene(), look = makeLook(), animals = createAnimals({ scene, look, ground: land, place: MEADOW, day: new Date('2026-12-31T10:00:00Z'), make: (n, s, done) => done(bodyOf(SPECS[n], s)) }), camera = new PerspectiveCamera(), p = page({ animals }); const turn = () => animals.update(camera, p.me, STEP, { night: 0 })
    p.run(5, turn); const near = animals.targets()[0]; expect(near).toBeDefined(); p.put(id('rex'), 'dinosaur', near.x - start.x - 20, near.z - start.z); p.me.x = near.x + 30; p.me.z = near.z; let ran = false; p.run(120, () => { turn(); if (!p.bites.length) ran ||= animals.targets().some((t) => t.speed > 1.5) }); expect(p.bites.length).toBeGreaterThan(0); expect(p.bites[0]).toMatch(/^w[0-9a-z/#:_.-]{1,60}$/); expect(ran).toBe(true); expect(animals.targets().some((t) => t.key === p.bites[0] && !t.down)).toBe(false); p.c.dispose(); animals.dispose()
  })
})

describe('a bird', () => {
  it('flies in circles over the roofs, comes down now and then, and flies up when somebody comes', () => {
    const p = page(); p.me.x += 50; p.put(id('bird'), 'bird', 12, -22); let flew = 0, stood = 0, high = 0, in_ = 0, far = 0; const home = { x: start.x + 12, z: start.z - 22 }
    p.run(240, () => { const r = p.c.rows()[0]; if (!r) return; const x = (r.x - land.frame.zero.x) * land.frame.side, z = (r.y - land.frame.zero.y) * land.frame.side; if (r.does === 'flies') { flew++; high = Math.max(high, r.high - 50); far = Math.max(far, Math.hypot(x - home.x, z - home.z)) } else stood++; for (const b of HOUSES) if (inBox(x, z, b, 0) && r.high < 50 + b[4]) in_++ })
    expect(flew).toBeGreaterThan(500); expect(stood).toBeGreaterThan(300); expect(high).toBeGreaterThan(7); expect(high).toBeLessThan(32); expect(in_).toBe(0); expect(far).toBeLessThan(60)
    for (let i = 0; i < 400 && p.c.rows()[0].does === 'flies'; i++) p.run(0.5); expect(p.c.rows()[0].does).not.toBe('flies'); p.run(2); const s = p.c.spots()[0]; p.me.x = s.x + 2.5; p.me.z = s.z; p.run(1); expect(p.c.rows()[0].does).toBe('flies'); p.c.dispose()
  })
})

describe('a pet', () => {
  const near = (p: Page) => { const s = p.c.spots().find((q) => q.pet)!; return Math.hypot(s.x - p.me.x, s.z - p.me.z) }
  it('follows a walking and a running owner, and sits when they stop', () => {
    const p = page(); p.put(id('pet'), 'dog', 1.6, 1.2, { life: { pet: true }, pet: true }); p.run(1); for (const [speed, seconds] of [[1.4, 12], [4.5, 7], [6, 4]]) { p.me.heading = -Math.PI / 2; p.me.speed = speed; let most = 0, least = 9; p.run(seconds, (t) => { if (t > 3) { most = Math.max(most, near(p)); least = Math.min(least, near(p)) } }); expect(most, `at ${speed}`).toBeLessThan(5); expect(least, `at ${speed}`).toBeGreaterThan(0.6) }
    p.me.speed = 0; p.run(9); expect(near(p)).toBeLessThan(3.2); expect(near(p)).toBeGreaterThan(0.6); expect(p.c.rows()[0]).toMatchObject({ key: id('pet'), does: 'sits', pet: true }); p.c.dispose()
  })
  it('is back beside them when it is lost, and when a wall is between', () => {
    const p = page(); p.put(id('pet'), 'dog', 1.6, 1.2, { life: { pet: true }, pet: true }); p.run(2); p.me.x -= 70; p.run(6); expect(near(p)).toBeLessThan(4)
    // Into the middle of a house: no spot is free there, so it waits outside, and is there again when they come out.
    const b = HOUSES[1], q = land.pieces()[4], side = land.frame.side; p.me.x = q.x + ((b[0] + b[2]) / 2) * side; p.me.z = q.z + b[1] * side - 1.5; p.run(3); p.me.z = q.z + b[3] * side + 1.5; p.run(12); expect(near(p)).toBeLessThan(5); for (const h of HOUSES) { const s = p.c.spots()[0]; expect(inBox(s.x, s.z, h, 0)).toBe(false) } p.c.dispose()
  })
  it('runs along with a car, and is beside them when they get out', () => {
    const p = page(); p.put(id('pet'), 'dog', 1.6, 1.2, { life: { pet: true }, pet: true }); p.run(2); p.me.z = start.z + 8; p.run(4); p.me.drives = true; p.me.heading = -Math.PI / 2; p.me.speed = 15; p.run(6); expect(near(p)).toBeGreaterThan(15); p.me.speed = 0; p.me.drives = false; p.run(7); expect(near(p)).toBeLessThan(5); p.c.dispose()
  })
  it('that flies goes after them through the air', () => {
    const p = page(); p.put(id('pet'), 'bird', 1.6, 1.2, { life: { pet: true }, pet: true }); p.run(1); p.me.heading = -Math.PI / 2; p.me.speed = 2; let air = 0; p.run(10, () => { if (p.c.rows()[0]?.does === 'flies') air++ }); expect(air).toBeGreaterThan(100); expect(near(p)).toBeLessThan(5); p.me.speed = 0; p.run(14); expect(p.c.rows()[0].does).not.toBe('flies'); expect(near(p)).toBeLessThan(5); p.c.dispose()
  })
  it('cannot be hurt', () => { const p = page(); p.put(id('pet'), 'dog', 1.6, 1.2, { life: { pet: true }, pet: true }); p.put(id('guest'), 'dog', 6, -6, { life: { pet: true } }); p.run(1); expect(p.c.hit(id('pet'))).toBe(false); expect(p.c.hit(id('guest'))).toBe(false); const s = p.c.spots().find((q) => !q.pet)!, d = new Vector3(s.x - p.me.x, 0.3 - 1.5, s.z - p.me.z).normalize(); expect(p.c.aim({ x: p.me.x, y: p.me.y + 1.5, z: p.me.z }, d, 50)).toBeNull(); p.c.dispose() })
})

describe('on several pages', () => {
  const wire = (rows: Row[]) => rows.map((r) => readRow(JSON.parse(JSON.stringify(writeRow(r))))!)
  it('the same animal is at the same place, also when the keeper leaves', () => {
    const a = page(), b = page({ me: { x: start.x + 20, z: start.z + 6 } }), c = page({ me: { x: start.x - 12, z: start.z - 3 } }), pages = [a, b, c]; for (const p of pages) for (const [i, k] of (['dog', 'dog', 'dinosaur', 'bird'] as const).entries()) p.put(id(i), k, -8 + i * 9, -16, { life: { hunts: false } })
    let next = 0, worst = 0, seen = 0; const turn = (t: number, from: Page, to: Page[]) => { if (t >= next) { next = t + 0.25; const rows = wire(from.c.rows()); for (const p of to) p.c.heard(rows) } }
    for (let t = 0; t < 60; t += STEP) { turn(t, a, [b, c]); for (const p of pages) p.run(STEP); if (t > 3) for (const s of b.c.spots()) { const q = c.c.spots().find((o) => o.key === s.key), k = a.c.spots().find((o) => o.key === s.key)!; if (q) { seen++; worst = Math.max(worst, Math.hypot(s.x - q.x, s.z - q.z)); expect(Math.hypot(s.x - k.x, s.z - k.z)).toBeLessThan(6) } } } expect(seen).toBeGreaterThan(3000); expect(worst).toBeLessThan(0.5); expect(b.c.rows()).toEqual([])
    // Nobody tells any more: after three seconds each goes on from where it was.
    const before = b.c.spots(); let jump = 0, last = before; for (let t = 0; t < 8; t += STEP) { b.run(STEP); const now = b.c.spots(); for (const s of now) { const o = last.find((q) => q.key === s.key)!; jump = Math.max(jump, Math.hypot(s.x - o.x, s.z - o.z)) } last = now } expect(jump).toBeLessThan(0.6); expect(b.c.rows().length).toBe(4); for (const p of pages) p.c.dispose()
  })
  it('a pet of somebody else goes with them, and the one at its place is not drawn', () => {
    const a = page(), b = page(); a.put(id('p'), 'dog', 1.6, 1.2, { life: { pet: true }, pet: true }); b.put(id('p'), 'dog', 30, -20, { life: { pet: true } }); let t = 0; const go = (seconds: number) => { for (const end = t + seconds; t < end; t += STEP) { if (Math.round(t / STEP) % 8 === 0) b.c.heard(wire(a.c.rows())); a.run(STEP); b.run(STEP) } }
    go(4); const s = a.c.spots()[0], q = b.c.spots()[0]; expect(Math.hypot(s.x - q.x, s.z - q.z)).toBeLessThan(0.5); a.me.x += 400; go(12); expect(b.c.moves(id('p'))).toBe(true); expect(b.c.spots()).toEqual([]); a.c.dispose(); b.c.dispose()
  })
  it('sends the own pets first, and only what has an id', () => { const p = page(); for (let i = 0; i < 11; i++) p.put(id(i), 'snake', i * 2 - 8, -9); p.put(id('pet'), 'dog', 2, 2, { life: { pet: true }, pet: true }); p.c.add('here', { ...handMade('dog'), thing: '', rev: 1, x: start.x + 3, z: start.z - 3, turn: 0, low: false, pet: false }); p.run(3); const r = p.c.rows(); expect(r.length).toBeLessThanOrEqual(12); expect(r[0].key).toBe(id('pet')); expect(r.some((q) => q.key === 'here')).toBe(false); expect(r.every((q) => readRow(writeRow(q)))).toBe(true); p.c.dispose() })
})

describe('how many, and what falls', () => {
  it('at most 12 live, on a phone 6, the nearest ones, without going to and fro', () => {
    for (const handheld of [false, true]) {
      const p = page({ handheld }), most = (handheld ? MOST_HANDHELD : MOST)[2]; for (let i = 0; i < 20; i++) p.put(id(i), 'snake', -40 + i * 4, -14); p.run(3); const on = () => Array.from({ length: 20 }, (_, i) => id(i)).filter((k) => p.c.moves(k)); expect(on().length).toBe(most); let changes = 0, was = on().join(); p.run(20, () => { const now = on().join(); if (now !== was) changes++; was = now; expect(p.c.numbers().creatures).toBeLessThanOrEqual(most + 2) }); expect(changes).toBeLessThan(8)
      p.me.x -= 40; p.run(4); const first = on(); expect(first).toContain(id(1)); expect(first).not.toContain(id(18)); p.ask.amount = 0; p.run(4); expect(on().length).toBe((handheld ? MOST_HANDHELD : MOST)[0]); p.c.dispose()
    }
  })
  it('falls, lies there, fades, and is back at its home after two minutes', () => {
    const p = page(); p.put(id('a'), 'dog', 0, -9); p.run(20); const s = p.c.spots()[0], eye = { x: p.me.x, y: p.me.y + 1.6, z: p.me.z }, d = new Vector3(s.x - eye.x, p.me.y + 0.45 - eye.y, s.z - eye.z), far = d.length(), hit = p.c.aim(eye, d.normalize(), 60); expect(hit?.key).toBe(id('a')); expect(Math.abs(hit!.far - far)).toBeLessThan(1); expect(p.c.aim(eye, d, far - 2)).toBeNull(); expect(p.c.aim(eye, d.clone().negate(), 60)).toBeNull()
    expect(p.c.hit(id('a'))).toBe(true); expect(p.c.hit(id('a'))).toBe(false); p.run(5); expect(p.c.rows()[0].does).toBe('dead'); expect(p.c.numbers().triangles).toBeGreaterThan(0); expect(p.c.aim(eye, d, 60)).toBeNull(); p.run(LIES); expect(p.c.numbers().triangles).toBe(0); expect(p.c.moves(id('a'))).toBe(true); p.me.x += 300; p.run(20); expect(p.c.moves(id('a'))).toBe(true); p.me.x -= 300; p.run(BACK - LIES - 24); p.run(4); const back = p.c.spots()[0]; expect(back).toBeDefined(); expect(Math.hypot(back.x - start.x, back.z - (start.z - 9))).toBeLessThan(4); expect(p.c.numbers().triangles).toBeGreaterThan(0); p.c.dispose()
  })
  it('goes on from where it is when a new version of it comes, and with the zero point of the land', () => {
    const p = page(); p.me.x += 20; p.put(id('a'), 'dog', 0, -9); p.run(60); const s = p.c.spots()[0]; p.put(id('a'), 'dog', 0, -9, { rev: 2 }); p.run(0.5); const n = p.c.spots()[0]; expect(Math.hypot(s.x - n.x, s.z - n.z)).toBeLessThan(1.5)
    const side = land.frame.side, row = p.c.rows()[0] ?? (p.run(1), p.c.rows()[0]), at = { ...p.c.spots()[0] }; land.move(side, -side); p.c.moved(side, -side); p.me.x += side; p.me.z -= side; start.x += side; start.z -= side; const m = p.c.spots()[0]; expect(m.x - at.x).toBeCloseTo(side, 3); expect(m.z - at.z).toBeCloseTo(-side, 3); p.run(1); const r = p.c.rows()[0]; expect(Math.abs(r.x - row.x) * side).toBeLessThan(2.5); expect(Math.abs(r.y - row.y) * side).toBeLessThan(2.5); p.c.dispose(); land.move(-side, side); start.x -= side; start.z += side; physics.around([start], true)
  })
  it('large ones are solid, small ones and pets are not', () => {
    const p = page(); p.put(id('big'), 'dinosaur', 0, -14, { life: { hunts: false } }); p.put(id('small'), 'dog', 26, -16); p.run(2); const solid = (x: number, y: number, z: number) => { const r = physics.world.castRay(new physics.R.Ray({ x, y, z: z + 4 }, { x: 0, y: 0, z: -1 }), 8, true); return !!r && Math.abs(r.timeOfImpact - 4) < 2.5 }; physics.step(STEP); const [a, b] = p.c.spots(), y = p.me.y; expect(solid(a.x, y + 1.75, a.z)).toBe(true); expect(solid(b.x, y + 0.4, b.z)).toBe(false); const many = physics.world.colliders.len(); p.c.dispose(); expect(physics.world.colliders.len()).toBe(many - 1)
  })
  it('costs little', () => { const p = page(); for (let i = 0; i < 12; i++) p.put(id(i), i % 3 ? 'dog' : 'dinosaur', -20 + i * 4, -12 - (i % 2) * 5, { life: { hunts: false } }); p.run(4); // The quickest of several rows: other work runs on this computer.
    let each = 1e9; for (let k = 0; k < 12; k++) { const a = performance.now(); for (let i = 0; i < 40; i++) p.c.update(1 / 60, p.ask); each = Math.min(each, (performance.now() - a) / 40) } console.log(`12 creatures: ${each.toFixed(2)} ms a picture`); expect(each).toBeLessThan(2); p.c.dispose() })
})
