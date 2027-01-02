/**
 * The made animals that live: who of them is there, which page moves which one, and how they are drawn. Their minds are in creature.ts, how they walk in gait.ts, their skin in bones.ts.
 * The nearest 12 live, on a phone 6; the others stand still and world.ts draws them. An animal that another page moves is only followed here, a moment behind, so that everybody sees it at the same place.
 */
import { Group, Quaternion, Vector3, type Object3D, type PerspectiveCamera, type Scene } from 'three'
import type { Collider } from '@dimforge/rapier3d-compat'
import type { Animals, Vehicle } from '../animals/animals'
import { spots as darkSpots } from '../animals/coat'
import { HEALS, lifeFor, LOUD, partOf, slab, strike, type Part } from '../animals/hunt'
import { TOUCH, touches, type Physics } from '../person/physics'
import { createWhere } from '../sky/birds-where'
import { HANDHELD } from '../visit/device'
import type { Ground, Look } from '../world/parts'
import { shapeOf, wearShape, type Shape, type Worn } from './bones'
import { BACK, Creature, type Car, type Other, type Owner, type Person, type World } from './creature'
import { Gait } from './gait'
import type { AnimalLife, Row } from './life'

/** Who lives at the same time, by how good the picture is: a computer, a phone. */
export const MOST = [5, 8, 12], MOST_HANDHELD = [3, 4, 6]
/** Seconds: what is drawn of an animal of another page is so old, and after such a silence this page moves it. So many rows are sent. */
export const BEHIND = 0.3, SILENT = 3, ROWS = 12
/** Metres from the visitor: who lives, who is solid. And what is farther than this from where it should be does not go there, it is there. */
const REACH = 120, SOLID = 45, JUMP = 10
const TURN = 2 * Math.PI, wrap = (a: number) => a - TURN * Math.round(a / TURN), clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v), ease = (now: number, to: number, rate: number, dt: number) => now + (to - now) * (1 - Math.exp(-rate * dt)), rad = (degrees: number) => (degrees * Math.PI) / 180
/** The id of a thing or of a spot on the server. What has none is only on this page. */
const ID = /^[\w-]{16}$/

/** What another page told of one animal, as a smooth way. Places stay map tiles, so the zero point of the land does not matter. */
export class Trail {
  private list: { t: number; r: Row }[] = []; /** When something was heard last. */ at = -Infinity
  add(r: Row, now: number): void {
    const last = this.list.at(-1); let t = now; this.at = now
    // They come four times a second, a little sooner or later: that is the line and not the animal.
    if (last) { const due = last.t + 0.25, miss = now - due; t = Math.max(Math.abs(miss) < 0.3 ? due + miss * 0.3 : now, last.t + 0.05); if (now - last.t > 2) this.list.length = 0 }
    this.list.push({ t, r }); if (this.list.length > 8) this.list.shift()
  }
  forget(): void { this.list.length = 0; this.at = -Infinity }
  /** Where it was `BEHIND` seconds ago, in map tiles. `side`: metres of a tile. */
  where(now: number, side: number, out: Row): boolean {
    const l = this.list; if (!l.length) return false; const t = now - BEHIND; while (l.length > 2 && l[1].t <= t) l.shift()
    const a = l[0], b = l.length > 1 ? l[1] : null
    // Nothing newer yet: it goes on a little as before, and then it waits.
    if (!b || t <= a.t || t >= b.t) { const c = b && t >= b.t ? b : a, s = clamp(t - c.t, 0, 0.3) * (c.r.speed / side); Object.assign(out, c.r); if (c.r.does !== 'dead') { out.x += Math.sin(c.r.heading) * s; out.y -= Math.cos(c.r.heading) * s } return true }
    const long = b.t - a.t, k = (t - a.t) / long, p = a.r, q = b.r; Object.assign(out, k < 0.5 ? p : q); if (Math.hypot(p.x - q.x, p.y - q.y) * side > 4 + 3 * long * Math.max(p.speed, q.speed) || (p.does === 'dead') !== (q.does === 'dead')) return true
    const k2 = k * k, k3 = k2 * k, s = long / side, go = (x: number, v: number, y: number, u: number) => (2 * k3 - 3 * k2 + 1) * x + (k3 - 2 * k2 + k) * v * s + (3 * k2 - 2 * k3) * y + (k3 - k2) * u * s
    out.x = go(p.x, Math.sin(p.heading) * p.speed, q.x, Math.sin(q.heading) * q.speed); out.y = go(p.y, -Math.cos(p.heading) * p.speed, q.y, -Math.cos(q.heading) * q.speed); out.high = p.high + (q.high - p.high) * k; out.heading = p.heading + wrap(q.heading - p.heading) * k; out.speed = p.speed + (q.speed - p.speed) * k; return true
  }
}

export interface Made { model: Object3D; life: AnimalLife; thing: string; rev: number; x: number; z: number; /** Degrees. */ turn: number; low: boolean; /** It belongs to the visitor and follows them. */ pet: boolean }
/** What they have to know of this moment. `owner`: the visitor. `people`: everybody else who is near. `cars`: what others drive. */
export interface Ask { camera: PerspectiveCamera; focus: { x: number; y: number; z: number }; night: number; owner: Owner | null; vehicle: (Vehicle & { /** Half of it, metres. */ wide?: number; long?: number }) | null; /** 0 little .. 2 everything. */ amount?: number; people?: readonly Person[]; cars?: readonly Car[] }
/** One that may call. Always the same list. */
export interface Caller { key: string; thing: string; name: string; life: AnimalLife; x: number; y: number; z: number; speed: number; flies: boolean; runs: boolean }
export interface Creatures {
  add: (key: string, c: Made) => void; remove: (key: string) => void
  /** It is drawn here, or it is somewhere else, or it has fallen: the still one is not drawn. */ moves: (key: string) => boolean
  update: (dt: number, now: Ask) => void; heard: (rows: readonly Row[]) => void; /** What the others have to know: 4 times a second. */ rows: () => Row[]
  moved: (x: number, z: number) => void; /** For the map. */ spots: () => { key: string; x: number; z: number; pet: boolean }[]
  /** For the sound: who is there and lives, and who opens its mouth for so many seconds. */ callers: () => readonly Caller[]; calls: (key: string, seconds: number) => void
  /** The animal that a ray hits first, of the map too. `dir` has the length 1. Walls are not asked: give as `far` how far it is free. */ aim: (from: { x: number; y: number; z: number }, dir: { x: number; y: number; z: number }, far: number) => { key: string; far: number; /** Which part of it. */ part: Part } | null
  /** It falls down. False: it is not here, or nobody may hurt it. */ hit: (key: string) => boolean
  /** A shot sounded there: who hears it runs, but not this one. */ bang: (x: number, z: number, but?: string | null) => void
  /** A shot took so many points of a made one. `left`: of its life, 0: it has to fall, say so with `hit`. null: it is not here, or nobody may hurt it. */ wound: (key: string, points: number, from: { x: number; z: number }) => { name: string; left: number; tall: number } | null
  /** A hunter that this page moves caught this one, which has fallen here already. */ onBite: (call: (key: string) => void) => () => void
  numbers: () => { creatures: number; mine: number; triangles: number }; dispose: () => void
}
interface One {
  key: string; made: Made; mind: Creature; /** By this its shape is found: the same for all copies. */ name: string; gait: Gait | null; worn: Worn | null; shape: Shape | null
  /** It is one of the nearest. */ live: boolean; since: number; /** It can be drawn. */ ready: boolean; /** 0..1, when it comes and goes. */ seen: number; /** It goes on from where it was, not from its home. */ on: boolean
  trail: Trail; /** Another page moves it now. */ theirs: boolean; /** It belongs to somebody who has it with them. */ guest: boolean; /** So far it is still beside the way of the other page. */ dx: number; dy: number; dz: number; dt: number; lastYaw: number; hitAt: number; /** Points that shots took, and when. */ hurt: number; hurtAt: number
  far: number; rest: number; turn: number; near: boolean; wall: Collider | null; other: Other; jumps: number
}

/** What it was called when it was made. It stands in the file, so every page knows it. */
const nameOf = (model: Object3D): string => (model.name || model.children[0]?.name || '').replaceAll('_', ' ')

export function createCreatures({ scene, look, ground, animals = null, physics, calm = false, prepare, handheld = HANDHELD }: {
  scene: Scene; look: Look; ground: Ground; /** Those of the map: prey, and a shot can hit them. */ animals?: Pick<Animals, 'targets' | 'fall' | 'fear'> | null; physics: () => Physics | null; /** "Less movement" is set. */ calm?: boolean
  /** Gets something ready for the graphics card before it is seen. */ prepare?: (thing: Object3D) => Promise<unknown>; handheld?: boolean
}): Creatures {
  const all = new Map<string, One>(), shapes = new Map<string, Shape>(), kept = new Map<string, { mind: Creature; trail: Trail; at: number; x: number; z: number }>(), felled = new Map<string, number>(), bites = new Set<(key: string) => void>(), order: One[] = []
  const root = new Group(), dark = darkSpots(MOST[2] + 2), where = createWhere(ground), frame_ = ground.frame, side = frame_.side; root.name = 'living things'; dark.mesh.name = 'living things on the ground'; scene.add(root, dark.mesh)
  const calling: Caller[] = [], rows_: Caller[] = [], people: Person[] = [], cars: Car[] = [], others: Other[] = [], pool: Other[] = [], hunters: Creature[] = [], own: Car = { x: 0, z: 0, heading: 0, speed: 0, wide: 1, long: 2.2 }, self: Person = { x: 0, y: 0, z: 0, speed: 0 }, q = new Quaternion(), flat = new Quaternion(Math.SQRT1_2, 0, 0, Math.SQRT1_2), UP = new Vector3(0, 1, 0), v = new Vector3(), ahead = new Vector3(), row: Row = { key: '', thing: '', rev: 1, x: 0, y: 0, high: 0, heading: 0, speed: 0, does: 'stands', pet: false }
  let time = 0, wait = 0, scare = 0, frame = 0, now: Ask | null = null, birds = false, gone = false

  // ---------- the world, as an animal sees it ----------

  const HARD = touches(0xffff, TOUCH.WALL | TOUCH.TRUNK | TOUCH.STOP), FLOOR = touches(0xffff, TOUCH.ROAD | TOUCH.WALL); let ray: InstanceType<Physics['R']['Ray']> | null = null
  const cast = (p: Physics, x: number, y: number, z: number, dx: number, dy: number, dz: number, far: number, whom: number, not?: Collider | null) => { ray ??= new p.R.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }); const o = ray.origin, d = ray.dir; o.x = x; o.y = y; o.z = z; d.x = dx; d.y = dy; d.z = dz; return p.world.castRay(ray, far, false, undefined, whom, not ?? undefined)?.timeOfImpact ?? far }
  const floor = (x: number, z: number, y: number): number | null => { const h = ground.height(x, z), p = physics(); if (h === null || !p) return h; const top = Math.min(y + 0.45, h + 400), long = top - h; if (long <= 0.01) return h; const t = cast(p, x, top, z, 0, -1, 0, long, FLOOR); return t >= long || t <= 0 ? h : top - t }
  const world: World = {
    time: 0, night: 0, calm, people, cars, others, owner: null, floor,
    open(x, z, r, y, high) {
      const p = physics(); if (!p || ground.height(x, z) === null || p.inHouse(x, z, r * 0.9) || p.atTrunk(x, z, r * 0.8)) return false; const w = p.water(x, z); if (w.deep > Math.max(0.04, 0.3 * high) && y < w.level + 0.4) return false
      for (const c of cars) { const s = Math.sin(c.heading), k = -Math.cos(c.heading), a = (x - c.x) * s + (z - c.z) * k, b = (z - c.z) * s - (x - c.x) * k; if (Math.abs(a) < c.long + r && Math.abs(b) < c.wide + r) return false } return true
    },
    clear(x, y, z, dx, dz, far, by) { const p = physics(); return p ? cast(p, x, y, z, dx, 0, dz, far, HARD, all.get(by.key)?.wall) : far },
    roof: (x0, z0, x1, z1, more) => where.over(x0, z0, x1, z1, more),
    seen(x, y, z) { const c = now?.camera; if (!c || v.set(x, y, z).distanceTo(c.position) > 90) return false; v.project(c); return v.z < 1 && Math.abs(v.x) < 1.08 && Math.abs(v.y) < 1.15 },
    bite(_by, key) { if (hit(key)) for (const call of bites) call(key) },
  }
  /** Everybody whom they may meet. */
  function gather(ask: Ask): void {
    people.length = cars.length = others.length = 0; world.owner = ask.owner; world.night = ask.night; world.time = time; const o = ask.owner
    if (!o) { self.x = ask.focus.x; self.y = ask.focus.y; self.z = ask.focus.z; people.push(self) } else if (!o.drives) people.push(o); if (ask.people) people.push(...ask.people)
    const c = ask.vehicle; if (c?.here) { own.x = c.place.x; own.z = c.place.z; own.heading = c.heading; own.speed = c.speed; own.wide = c.wide ?? 1; own.long = c.long ?? 2.2; cars.push(own) } if (ask.cars) cars.push(...ask.cars)
    let n = 0; if (animals) for (const t of animals.targets()) { const e = (pool[n++] ??= { key: '', x: 0, y: 0, z: 0, r: 0, high: 0, speed: 0, hunts: false, pet: false, flies: false, dead: false }); e.key = t.key; e.x = t.x; e.y = t.y; e.z = t.z; e.r = t.high * 0.45; e.high = t.high; e.speed = t.speed; e.dead = t.down; others.push(e) }
    for (const a of all.values()) if (a.ready) { const m = a.mind, e = a.other; e.x = m.x; e.y = m.y; e.z = m.z; e.speed = m.speed; e.flies = m.does === 'flies'; e.dead = m.fell >= 0; e.pet = a.made.pet || a.guest || a.made.life.pet; e.hunts = a.made.life.hunts; others.push(e) }
  }

  // ---------- who lives ----------

  const heardLately = (o: One) => !o.made.pet && time - o.trail.at < SILENT, goHome = (o: One) => o.mind.put(o.made.x, o.made.z, rad(o.made.turn), o.mind.y)
  /** Where it is in this picture: those far away are not asked in each. */
  const onX = (o: One) => o.mind.x + Math.sin(o.mind.yaw) * (o.mind.fell < 0 ? o.rest * o.mind.speed : 0), onZ = (o: One) => o.mind.z - Math.cos(o.mind.yaw) * (o.mind.fell < 0 ? o.rest * o.mind.speed : 0)
  /** The nearest ones. Who lives already stays until another one is clearly nearer. */
  function choose(ask: Ask): void {
    const most = (handheld ? MOST_HANDHELD : MOST)[clamp(Math.round(ask.amount ?? 2), 0, 2)], rank = (o: One) => (o.made.pet ? -1e6 : 0) + o.far - (o.live ? (time - o.since < 2 ? 40 : 12) : 0); order.length = 0; birds = false
    for (const o of all.values()) {
      const m = o.mind; if (!o.live && heardLately(o) && o.trail.where(time, side, row)) { m.x = (row.x - frame_.zero.x) * side; m.z = (row.y - frame_.zero.y) * side } o.far = Math.hypot(m.x - ask.focus.x, m.z - ask.focus.z); birds ||= o.made.life.way === 'flies'
      if (o.made.pet || (o.far < REACH + (o.live ? 15 : 0) && (m.fell < 0 || o.live || heardLately(o)))) order.push(o); else if (o.live) o.live = false
    }
    order.sort((a, b) => rank(a) - rank(b)); order.forEach((o, i) => { if (i >= most) o.live = false; else if (!o.live) wake(o) }); if (order.length > most) order.length = most
  }
  function wake(o: One): void {
    o.live = true; o.since = time; if (o.worn) return; const m = o.mind, c = o.made, h = ground.height(c.x, c.z) ?? 0, at = physics()!.level(c.x, c.z, c.low ? h : Infinity) ?? h; o.theirs = false
    if (heardLately(o)) { if (o.trail.where(time, side, row)) m.y = row.high } else if (!o.on) m.put(c.x, c.z, rad(c.turn), at); o.on = false
  }
  /** Its skin and its joints. Only one in a picture: a new animal has some thousands of corners. */
  function dress(o: One): void {
    let s = shapes.get(o.name); if (!s) shapes.set(o.name, (s = shapeOf(o.made.model, o.made.life, look))); o.shape = s; o.gait = new Gait(s.frame, (o.key.charCodeAt(0) * 7 + o.key.charCodeAt(o.key.length - 1)) % 97); o.seen = 1; const w = (o.worn = wearShape(s)); w.show(0)
    const done = () => { if (o.worn === w && !gone) { root.add(w.group); o.ready = true } }; if (!prepare) return done(); w.group.visible = true; void prepare(w.group).catch(() => {}).then(done)
  }
  function bare(o: One): void { o.worn?.free(); o.worn = null; if (o.shape) o.shape.idle = time; o.shape = o.gait = null; o.ready = false; if (o.wall) { physics()?.world.removeCollider(o.wall, false); o.wall = null } }
  function remove(key: string): void { const o = all.get(key); if (!o) return; if (o.ready || o.mind.fell >= 0) kept.set(key, { mind: o.mind, trail: o.trail, at: time, x: o.made.x, z: o.made.z }); o.live = false; bare(o); all.delete(key); const i = order.indexOf(o); if (i >= 0) order.splice(i, 1) }

  // ---------- an animal of another page ----------

  function follow(o: One, dt: number): void {
    const m = o.mind; if (!o.trail.where(time, side, row)) return; const x = (row.x - frame_.zero.x) * side, z = (row.y - frame_.zero.y) * side, here = () => { o.dx = o.dy = o.dz = o.dt = 0; m.jumps++ }; o.guest = row.pet
    if (!o.theirs) { o.theirs = true; o.dx = m.x - x; o.dy = m.y - row.high; o.dz = m.z - z; o.dt = wrap(m.yaw - row.heading); if (time - o.since < 1.5 || Math.hypot(o.dx, o.dz) > JUMP) here() }
    if (m.fell >= 0) { if (row.does === 'dead' || time - o.hitAt < SILENT) return m.age(dt, floor(m.x, m.z, m.y)); m.fell = -1; m.shown = 0; here() }
    const wasX = m.x, wasY = m.y, wasZ = m.z, k = Math.exp(-3.5 * dt); o.dx *= k; o.dy *= k; o.dz *= k; o.dt *= k; m.x = x + o.dx; m.z = z + o.dz; m.shown = Math.min(1, m.shown + dt / 0.5)
    // Somewhere else all at once: a pet that was lost.
    if (Math.hypot(m.x - wasX, m.z - wasZ) > 3 + row.speed * dt * 3) { m.jumps++; m.y = row.high; if (time - o.since > 1.5) m.shown = 0 } if (row.does === 'dead') return m.drop()
    m.yaw = wrap(row.heading + o.dt); m.speed = row.speed; m.does = row.does; const flies = row.does === 'flies', g = flies ? null : floor(m.x, m.z, row.high); m.y = g !== null && Math.abs(g - row.high) < 1.5 ? (Math.abs(g - m.y) > 1.5 ? g : ease(m.y, g, 12, dt)) : row.high + o.dy
    if (flies) m.leans(wrap(m.yaw - o.lastYaw) / Math.max(dt, 1e-3), (m.y - wasY) / Math.max(dt, 1e-3), dt); else m.bank = m.climb = m.flaps = 0; o.lastYaw = m.yaw
    let near: Person | null = null, far = 8; for (const p of people) { const d = Math.hypot(p.x - m.x, p.z - m.z); if (d < far) { far = d; near = p } } m.looks = near && !flies ? 1 : 0; if (near) { m.lookX = near.x; m.lookY = near.y + 1.55; m.lookZ = near.z } m.joy = ease(m.joy, row.pet && (row.does === 'sits' || row.does === 'stands') ? 0.7 : 0, 3, dt)
  }

  /** Large ones are solid, for the person and for what drives. */
  function wall(o: One): void {
    const p = physics(); if (!p) return; const m = o.mind, l = o.made.life, f = o.shape!.frame; if (!(o.live && (l.high > 0.6 || (f.top > 0.6 && l.wide > 0.3)) && !o.made.pet && !l.pet && !o.guest && m.fell < 0 && m.does !== 'flies' && o.far < SOLID)) { if (o.wall?.isEnabled()) o.wall.setEnabled(false); return }
    const r = clamp(l.wide * 0.85, 0.12, 3), half = Math.max(l.long * 0.34 - r, 0.02); if (!o.wall) { o.wall = p.world.createCollider(p.R.ColliderDesc.capsule(half, r).setCollisionGroups(touches(TOUCH.TRUNK | TOUCH.STOP))); o.wall.setEnabled(false) }
    // Not while somebody stands in it.
    if (!o.wall.isEnabled()) { const a = now!.focus, s = Math.sin(m.yaw), c = -Math.cos(m.yaw), x = a.x - m.x, z = a.z - m.z; if (Math.abs(x * s + z * c) < half + r + 0.45 && Math.abs(z * s - x * c) < r + 0.45) return; o.wall.setEnabled(true) }
    o.wall.setTranslation({ x: m.x, y: m.y + (m.does === 'lies' ? r : Math.max(f.mid, r)), z: m.z }); o.wall.setRotation(q.setFromAxisAngle(UP, -m.yaw).multiply(flat))
  }
  function hit(key: string): boolean {
    const o = all.get(key); if (!o) { if (!ID.test(key)) return animals?.fall(key) ?? false; if (felled.size < 60) felled.set(key, time); return false }
    if (o.made.pet || o.guest || !o.mind.fall()) return false; o.hitAt = time; o.hurt = 0; if (!o.ready) { o.mind.fell = 30; o.mind.shown = 0 } return true
  }

  return {
    add(key, c) {
      if (gone) return; remove(key); const mind = new Creature(key, c.life, c.pet); mind.put(c.x, c.z, rad(c.turn), ground.height(c.x, c.z) ?? 0)
      const o: One = { key, made: c, mind, name: `${c.thing || key}:${c.rev}`, gait: null, worn: null, shape: null, live: false, since: -9, ready: false, seen: 1, on: false, trail: new Trail(), theirs: false, guest: false, dx: 0, dy: 0, dz: 0, dt: 0, lastYaw: 0, hitAt: -99, hurt: 0, hurtAt: -99, far: 1e9, rest: 0, turn: all.size, near: false, wall: null, jumps: 0, other: { key, x: 0, y: 0, z: 0, r: mind.r, high: c.life.high, speed: 0, hunts: false, pet: false, flies: false, dead: false } }
      // A new version of it, or it was out of sight for a moment: it goes on from where it was.
      const k = kept.get(key); kept.delete(key); if (k) { o.trail = k.trail; if ((time - k.at < 30 || k.mind.fell >= 0) && Math.hypot(k.x - c.x, k.z - c.z) < 1) { mind.like(k.mind, time - k.at); o.on = true } }
      const f = felled.get(key); felled.delete(key); if (f !== undefined && time - f < BACK && !c.pet && !c.life.pet) { mind.fell = Math.max(time - f, 25); mind.shown = 0; o.hitAt = f } all.set(key, o); wait = 0
    },
    remove,
    moves(key) { const o = all.get(key); return !!o && (o.ready || o.mind.fell >= 0 || (heardLately(o) && Math.hypot(o.mind.x - o.made.x, o.mind.z - o.made.z) > 3)) },
    update(dt, ask) {
      if (gone) return; dt = clamp(dt, 0, 0.1); time += dt; now = ask; frame++; if (!all.size || !physics()) { dark.mesh.visible = false; return }
      if (birds) where.look(ask.focus.x, ask.focus.z); if ((wait -= dt) <= 0) { wait = 0.4; choose(ask); for (const [name, s] of shapes) if (!s.users && time - s.idle > 30) { s.free(); shapes.delete(name) } for (const [key, k] of kept) if (time - k.at > BACK) kept.delete(key) }
      gather(ask); const cam = ask.camera, shadows = handheld ? 2 : [2, 4, 6][clamp(Math.round(ask.amount ?? 2), 0, 2)]; cam.getWorldDirection(ahead); let made = false, n = 0, close = 0
      if ((scare -= dt) <= 0) { scare = 0.3; hunters.length = 0; for (const o of all.values()) if (o.ready && o.made.life.hunts && !o.made.life.pet && !o.made.pet && !o.guest && o.mind.fell < 0 && o.made.life.high > 0.25) hunters.push(o.mind); if (hunters.length) animals?.fear(hunters) }
      for (const o of all.values()) {
        const m = o.mind; if (!o.worn) { if (o.live && !made) { made = true; dress(o) } else if (!o.live && m.fell >= 0 && (m.fell += dt) >= BACK) { m.fell = -1; m.shown = 1; goHome(o) } continue } if (!o.ready) { if (!o.live) bare(o); continue }
        // Whom one hardly sees is not asked in each picture; in between it only goes on.
        o.far = Math.hypot(m.x - ask.focus.x, m.z - ask.focus.z); o.rest += dt; v.set(m.x - cam.position.x, m.y - cam.position.y, m.z - cam.position.z); const away = v.length(), behind = away > 14 + o.made.life.long && v.dot(ahead) < away * 0.35, each = behind ? 4 : away < 35 ? 1 : away < 70 ? 2 : 3, g = o.worn.group
        if ((frame + o.turn) % each === 0 || m.fell >= 0) {
          const step = o.rest; o.rest = 0; m.calls = Math.max(0, m.calls - step); if (heardLately(o)) follow(o, step); else { if (o.theirs) { o.theirs = o.guest = false; m.takeOver() } /* others may have it already, and say so in a moment */ if (o.made.pet || time - o.since > 0.7) m.update(step, world) }
          if (m.jumps !== o.jumps) { o.jumps = m.jumps; o.gait!.put(m, floor) } o.seen = clamp(o.seen + (o.live ? step : -step) / 0.5, 0, 1); if (!o.live && o.seen <= 0) { bare(o); if (m.fell < 0 && !heardLately(o)) goHome(o); continue }
          o.worn.show(Math.min(m.shown, o.seen)); if (g.visible) { o.gait!.update(step, m, floor, time, calm); o.gait!.write(o.worn.table); o.worn.changed() }
        }
        const s = Math.sin(m.yaw), c = Math.cos(m.yaw), x = onX(o), z = onZ(o), l = o.made.life, f = o.shape!.frame; g.position.set(x, m.y, z); g.rotation.y = -m.yaw; wall(o)
        const want = away < (o.near ? 30 : 26) * clamp(Math.sqrt(f.top), 0.6, 2) && close < shadows && m.shown > 0.5; if (want) close++; if (want !== o.near) { o.near = want; o.worn.shadow(want) }
        if (g.visible && away < 110 && m.does !== 'flies') { const i = n * 4, low = m.does === 'lies' || m.fell >= 0 ? 1 : 0, r = o.gait!; dark.place[i] = x; dark.place[i + 1] = m.y; dark.place[i + 2] = z; dark.place[i + 3] = Math.min(m.shown, o.seen) * (0.75 + 0.35 * low); dark.lie[i] = l.wide * (1.5 + 0.5 * low) + 0.03; dark.lie[i + 1] = l.long * 0.5; dark.lie[i + 2] = Math.tan(r.slopeS); dark.lie[i + 3] = -Math.tan(r.slopeF); dark.turn[n * 2] = c; dark.turn[n * 2 + 1] = -s; if (++n > MOST[2]) n = MOST[2] }
      }
      dark.mesh.visible = n > 0; dark.changed(n)
    },
    heard(rows) { for (const r of rows) { const o = all.get(r.key); if (!o || o.made.pet) continue; if (!heardLately(o)) o.trail.forget(); o.trail.add({ ...r }, time) } },
    rows() {
      const out: Row[] = []; for (const pets of [true, false]) for (const o of order) { const m = o.mind, c = o.made; if (out.length < ROWS && c.pet === pets && o.live && o.ready && !heardLately(o) && (pets || time - o.since > 0.9) && ID.test(o.key) && ID.test(c.thing)) out.push({ key: o.key, thing: c.thing, rev: c.rev, x: frame_.zero.x + onX(o) / side, y: frame_.zero.y + onZ(o) / side, high: m.y, heading: m.yaw, speed: Math.min(m.speed, 60), does: m.does, pet: pets }) } return out
    },
    moved(x, z) { for (const o of all.values()) { o.mind.moved(x, z); o.made = { ...o.made, x: o.made.x + x, z: o.made.z + z }; o.gait?.moved(x, z); if (o.worn) { o.worn.group.position.x += x; o.worn.group.position.z += z } } for (const k of kept.values()) { k.mind.moved(x, z); k.x += x; k.z += z } where.clear() },
    spots() { const out: { key: string; x: number; z: number; pet: boolean }[] = []; for (const o of all.values()) if (o.ready && o.mind.fell < 0) out.push({ key: o.key, x: onX(o), z: onZ(o), pet: o.made.pet }); return out },
    callers() {
      calling.length = 0; for (const o of all.values()) { const m = o.mind; if (!o.ready || m.fell >= 0 || m.shown < 0.5) continue; const c = (rows_[calling.length] ??= {} as Caller); c.key = o.key; c.thing = o.made.thing; c.name = nameOf(o.made.model); c.life = o.made.life; c.x = onX(o); c.y = m.y; c.z = onZ(o); c.speed = m.speed; c.flies = m.does === 'flies'; c.runs = m.does === 'runs' && !o.made.pet && !o.guest; calling.push(c) } return calling
    },
    calls(key, seconds) { const o = all.get(key); if (o) o.mind.calls = seconds },
    aim(from, dir, far) {
      let key: string | null = null, best = far, part: Part = 'body'; const box = (k: string, legs: number, x: number, y: number, z: number, yaw: number, wide: number, long: number, high: number) => { const s = Math.sin(yaw), c = -Math.cos(yaw), ox = from.x - x, oz = from.z - z, a = ox * s + oz * c, da = dir.x * s + dir.z * c, d = slab(a, from.y - y - high / 2, oz * s - ox * c, da, dir.y, dir.z * s - dir.x * c, long, high / 2, wide); if (d < best) { best = d; key = k; /* in its middle, as far as the shot goes on inside of it */ const mid = d + wide * Math.sqrt(Math.max(1 - da * da, 0)); part = partOf(0.5 - (a + da * mid) / (2 * long), (from.y + dir.y * d - y) / high, da, legs) } }
      for (const o of all.values()) { const m = o.mind, l = o.made.life; if (!o.ready || m.fell >= 0 || o.made.pet || o.guest || l.pet || m.shown < 0.5) continue; const top = o.shape!.frame.top; box(o.key, l.legs, m.x, m.y - 0.03, m.z, m.yaw, Math.max(l.wide * (m.does === 'flies' ? 1.8 : 1), 0.1) + 0.05, Math.max(l.long / 2, 0.12) + 0.05, Math.max(m.does === 'lies' ? top * 0.65 : top, 0.15) + 0.06) }
      if (animals) for (const t of animals.targets()) if (!t.down) { const s = strike(from, dir, best, t); if (s && s.far < best) { best = s.far; key = t.key; part = s.part } } return key === null ? null : { key, far: best, part }
    },
    bang(x, z, but) { for (const o of all.values()) { const m = o.mind, d = Math.hypot(m.x - x, m.z - z); if (o.key !== but && o.live && d < LOUD * 0.7 && !o.guest) m.scare(x, z, clamp(9 - d * 0.04, 2.5, 9)) } },
    wound(key, points, from) {
      const o = all.get(key); if (!o || o.made.pet || o.guest || o.made.life.pet || o.mind.fell >= 0) return null; if (time - o.hurtAt > HEALS) o.hurt = 0
      const tall = o.shape?.frame.top ?? o.made.life.high; o.hurt += points; o.hurtAt = time; o.mind.scare(from.x, from.z, 12); return { name: nameOf(o.made.model), left: Math.max(0, 1 - o.hurt / lifeFor(tall)), tall }
    },
    hit, onBite(call) { bites.add(call); return () => { bites.delete(call) } },
    numbers() { let creatures = 0, mine = 0, triangles = 0; for (const o of all.values()) if (o.ready) { creatures++; if (!heardLately(o)) mine++; if (o.worn!.group.visible) triangles += o.shape!.triangles } return { creatures, mine, triangles } },
    dispose() { gone = true; for (const o of all.values()) bare(o); all.clear(); for (const s of shapes.values()) s.free(); shapes.clear(); kept.clear(); bites.clear(); order.length = 0; root.removeFromParent(); dark.mesh.removeFromParent(); dark.dispose() },
  }
}
