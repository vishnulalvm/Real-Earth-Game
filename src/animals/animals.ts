/**
 * A few animals that belong to the place: where they stand comes from the square and the day, so they are the same for everybody who comes there; how they answer to a visitor is their own.
 * Two draw calls for all of them (their bodies, and soft dark spots on the ground) and one for their shadows. Nothing is made anew while they live.
 */
import { Color, Matrix4, Quaternion, Vector3, type PerspectiveCamera, type Scene } from 'three'
import type { Collider } from '@dimforge/rapier3d-compat'
import { TOUCH, touches, type Physics } from '../person/physics'
import { standOnRoad } from '../built/where'
import { hash, smooth } from '../plants/random'
import { cornerOf, squareAt, toMetres, toPlace, type Place as Spot } from '../world/geo'
import { inBare } from '../world/bare'
import type { Ground, Look, Piece } from '../world/parts'
import { Beast, choose, type Around, type Doing } from './beast'
import { HEALS, LOUD, PREY, RUNS, type Ball } from './hunt'
import { createBodies } from './bodies'
import { B, type Body } from './body'
import { OWN, PATTERN, ROW, spots } from './coat'
import { SPECS, type Name } from './kinds'
import { LOOKS } from './looks'
import { frameOf, hold, type Frame } from './pose'
import { animalsAt, CROP, dayOf, Finder, Floor, HARD, SHUT, size, type Beside, type Land, type Place } from './where'

export interface Near { kind: Name; /** Metres from the visitor. */ far: number; x: number; z: number; /** It walks or runs. */ moves: boolean }
/** What of the jeep they have to know: the jeep itself fits. */
export interface Vehicle { place: { x: number; z: number }; heading: number; speed: number; here: boolean; driving: boolean }
/** One of them as hunters and shots see it. `key`: the same for everybody who sees this one. `yaw`: radians, `high`: of its back, `long` and `wide`: half of it, from its middle. `down`: it has fallen. */
export interface Target { key: string; kind: Name; x: number; y: number; z: number; yaw: number; speed: number; high: number; long: number; wide: number; down: boolean; /** Its height when it stands. */ tall: number; /** It runs away from something. */ runs: boolean; /** Where its head and its heart are now. */ head: Ball; heart: Ball; /** How much of its life is left, 0..1. */ left: number; /** It attacks the visitor. */ angry: boolean }
/** What a shot did. `left`: of its life, 0 .. 1; 0: it has to fall, say so with `fall`. `fights`: it comes after the visitor now. */
export interface Wound { kind: Name; left: number; fights: boolean; tall: number }
export interface Animals {
  /** In each frame, once the visitor stands on the land. */
  update: (camera: PerspectiveCamera, focus: { x: number; y: number; z: number }, dt: number, now: { night: number; jeep?: Vehicle | null; /** The visitor is on foot and awake, and wants to be attacked. */ prey?: boolean }) => void
  /** The zero point of the land moved: the same metres as for everything else. */
  moved: (x: number, z: number) => void
  /** 0 none .. 1 all: from the quality of the picture. */
  amount: (a: number) => void
  /** The visitor comes down here: the first group is looked for again if it was looked for from another spot. */
  begin: (x: number, z: number, heading: number) => void
  /** Those within 60 m, the nearest first. The same list each time. */
  near: () => readonly Near[]
  /** One hears it call for so many seconds: then its mouth is open. */
  calls: (key: string, seconds: number) => void
  /** The horn sounded there. */
  horn: (x: number, z: number) => void
  /** All that are there. The same list each time. */
  targets: () => readonly Target[]
  /** It falls, lies there for a while, and comes back only after some minutes. Also one that is not there now: others saw it fall. False: it is not here. */
  fall: (key: string) => boolean
  /** A shot sounded there: who hears it runs. `but`: this one not. */
  bang: (x: number, z: number, but?: string | null) => void
  /** A shot hit it. `from`: where the shot came from; `mine`: of this visitor, so a dangerous one comes after them. null: it is not here, or lies already. */
  wound: (key: string, points: number, from: { x: number; z: number }, mine?: boolean, leg?: boolean) => Wound | null
  /** All of them leave the visitor alone. */
  calm: () => void
  /** Nobody looks now: those that fight and are near there are somewhere else when one looks again. */
  away: (x: number, z: number) => void
  /** These hunt: who is near them runs. */
  fear: (from: readonly { x: number; z: number; speed: number }[]) => void
  /** A large animal stands in the way of the jeep, and it will not be gone in time: brake. */
  readonly brake: boolean
  /** Makes the large ones solid, for the person and the jeep. */
  solid: (physics: Physics) => void
  /** Puts one of this kind before the camera. Only for trying. */
  show: (kind: Name, far?: number, doing?: Doing, coat?: number) => void
  /** All places for them, whether one is there (`on`) or not. */
  readonly beasts: readonly Beast[]
  numbers: () => { animals: number; kinds: string; triangles: number; region: string }
  dispose: () => void
}
/** Seconds until one that fell is at its place again. */
export const AWAY = 180
const SLOTS = 12, REACH = 150, FAR_REACH = 400, PIECE = 150, YOUNG = new Set<Name>(['goat', 'sheep', 'zebu', 'cow', 'elephant', 'buffalo', 'capybara'])
/** A capsule stands upright; an animal does not. */
const FLAT = new Quaternion(Math.SQRT1_2, 0, 0, Math.SQRT1_2)
interface Cell { key: string; /** The beginning of the keys of its animals. */ name: string; piece: Piece; version: number; x: number; z: number; w: number; floor: Floor | null; /** When it was wanted. */ since: number; beside: Beside[]; finder: Finder | null; places: Place[]; out: boolean[]; snow: boolean; far: boolean; first: boolean }
interface Slot { b: Beast; key: string; cell: Cell | null; n: number; forced: boolean; far: number; wall: Collider | null; near: boolean }

export function createAnimals({ scene, look, ground, calm = false, place, day = new Date(), make, bites = () => {} }: {
  scene: Scene; look: Look; ground: Ground; /** "Less movement" is set. */ calm?: boolean; /** Where the visitor comes down. */ place: Spot; day?: Date
  /** One of them bites the visitor. */ bites?: (t: { kind: Name; x: number; y: number; z: number; tall: number }) => void
  /** For tests without a worker. */ make?: (name: Name, size: number, done: (b: Body) => void) => void
}): Animals {
  const bodies = createBodies(look, SLOTS, make), dark = spots(SLOTS), data = bodies.table.image.data as Float32Array, frames = new Map<Name, Frame>(), today = dayOf(day), cells = new Map<string, Cell>(); scene.add(bodies.mesh, dark.mesh); dark.mesh.name = 'animals on the ground'
  const slots: Slot[] = Array.from({ length: SLOTS }, () => ({ b: new Beast(), key: '', cell: null, n: 0, forced: false, far: 0, wall: null, near: false })), fallen = new Map<string, number>(), marks_: Target[] = [], marked: Target[] = Array.from({ length: SLOTS }, () => ({ key: '', kind: 'dog', x: 0, y: 0, z: 0, yaw: 0, speed: 0, high: 0, long: 0, wide: 0, down: false, tall: 0, runs: false, head: { x: 0, y: 0, z: 0, r: 0 }, heart: { x: 0, y: 0, z: 0, r: 0 }, left: 1, angry: false })), list: Near[] = [], spare: Near[] = Array.from({ length: SLOTS }, () => ({ kind: 'dog', far: 0, x: 0, z: 0, moves: false })), m = new Matrix4(), q = new Quaternion(), at = new Vector3(), one = new Vector3(), UP = new Vector3(0, 1, 0), tone = new Color()
  let most = SLOTS, close = 5, wait = 0, region = '', start: { x: number; z: number; heading: number } | null = null, job: Cell | null = null, brake = false, physics: Physics | null = null, jeep: Vehicle | null = null, gone = false, eye: PerspectiveCamera | null = null, fresh = true, age = 0, lastX = 1e9, lastZ = 0
  const ends = [ground.onPieces(() => { fresh = true })], around: Around = { time: 0, calm, night: 0, x: 0, y: 0, z: 0, height: ground.height, free }
  const frameFor = (n: Name) => { let f = frames.get(n); if (!f) frames.set(n, (f = frameOf(SPECS[n]))); return f }

  /** May this animal be there? Not in houses, on tar, in water, in a tree, on steep land, in the farm, in another animal or in the visitor. */
  function free(x: number, z: number, b: Beast, rough = false): boolean {
    const t = squareAt(ground.frame, x, z), side = ground.frame.side, c = cornerOf(ground.frame, t), k = parts(side), w = side / k, u = x - c.x, v = z - c.z, cell = cells.get(keyOf(t.x, t.y, Math.min(k - 1, Math.floor(u / w)), Math.min(k - 1, Math.floor(v / w)))); if (!cell?.floor?.done || cell.floor.at(u, v) & (rough ? HARD : SHUT | CROP)) return false
    if (!rough && farm(x, z)) return false
    const y = ground.height(x, z); if (y === null || Math.abs(y - b.y) > (b.way.steep ?? 0.4) * (rough ? 1.5 : 1) * Math.max(Math.hypot(x - b.x, z - b.z), 0.5) + 0.12) return false
    const r = b.wide; if (!b.angry && (x - around.x) ** 2 + (z - around.z) ** 2 < (r + 0.5) ** 2) return false
    if (jeep?.here && (x - jeep.place.x) ** 2 + (z - jeep.place.z) ** 2 < (r + 2.4) ** 2) return false
    for (const s of slots) if (s.b.on && s.b !== b && (s.b.x - x) ** 2 + (s.b.z - z) ** 2 < ((s.b.wide + r) * 0.8) ** 2 && (s.b.x - x) ** 2 + (s.b.z - z) ** 2 < (s.b.x - b.x) ** 2 + (s.b.z - b.z) ** 2) return false
    return !ground.trunks?.(x, z, rough ? 0.45 : r * 0.6 + 0.2).length
  }
  const farm = (x: number, z: number): boolean => inBare(look.bare.value, x, z, 3)
  const parts = (side: number) => Math.max(1, Math.round(side / PIECE)), keyOf = (x: number, y: number, i: number, j: number) => `${x}/${y}/${i}/${j}`
  const snowAt = (y: number) => y > look.snow.value - 50

  /** Which pieces of land are near enough to have animals on them. */
  function survey(focus: { x: number; z: number }): void {
    const side = ground.frame.side, k = parts(side), w = side / k, here = toPlace(ground.frame, focus.x, focus.z), wide = animalsAt(here.lat, here.lon, ground.height(focus.x, focus.z) ?? 0).rules.some((r) => r.at[0] === 'far') ? FAR_REACH : REACH, stay = new Set<string>()
    if (!start) { const p = toMetres(ground.frame, place), s = standOnRoad(ground.pieces(), ground.frame, p.x, p.z); start = s && Math.hypot(s.x - focus.x, s.z - focus.z) < 60 ? s : { x: focus.x, z: focus.z, heading: 0 } }
    // The first group is looked for on the square that lies before the visitor.
    const fx = start.x + Math.sin(start.heading) * 26, fz = start.z - Math.cos(start.heading) * 26
    for (const piece of ground.pieces()) {
      if (ground.roads && ground.roads(piece) === null) continue
      const mark = (key: string, x: number, z: number, wide_: number, first: boolean) => {
        stay.add(key); const old = cells.get(key), y = ground.height(piece.x + x + wide_ / 2, piece.z + z + wide_ / 2) ?? 0, snow = snowAt(y); if (old && old.piece === piece && old.version === piece.version && old.snow === snow) return
        if (old) drop(old); cells.set(key, { key, name: first ? `wf${piece.tile.x}/${piece.tile.y}:${Math.round(start!.x - piece.x)}/${Math.round(start!.z - piece.z)}:${Math.round(start!.heading * 20)}` : `w${key}`, piece, version: piece.version, x, z, w: wide_, floor: null, since: around.time, beside: [], finder: null, places: [], out: [], snow, far: false, first })
      }
      if (fx >= piece.x && fz >= piece.z && fx < piece.x + side && fz < piece.z + side && Math.hypot(start.x - focus.x, start.z - focus.z) < 260) mark('first', start.x - piece.x - 60, start.z - piece.z - 60, 120, true)
      for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { const x = piece.x + i * w, z = piece.z + j * w; if (Math.hypot(Math.max(x - focus.x, 0, focus.x - x - w), Math.max(z - focus.z, 0, focus.z - z - w)) < wide) mark(keyOf(piece.tile.x, piece.tile.y, i, j), i * w, j * w, w, false) }
    }
    for (const [key, c] of cells) if (!stay.has(key) && !slots.some((s) => s.cell === c)) { cells.delete(key); if (job === c) job = null }
  }
  function drop(c: Cell): void { for (const s of slots) if (s.cell === c) { s.cell = null; s.b.there = false } if (job === c) job = null; cells.delete(c.key) }
  const besideOf = (c: Cell): Beside[] => { const out: Beside[] = []; for (const p of ground.pieces()) if (p !== c.piece && Math.abs(p.tile.x - c.piece.tile.x) < 2 && Math.abs(p.tile.y - c.piece.tile.y) < 2) out.push({ pack: p.pack, x: p.x - c.piece.x, z: p.z - c.piece.z }); return out }
  /** At the border of a square one has to know the next one: a house there is written in only one of the two. At the end of all land nobody waits longer than 12 s. */
  function waits(c: Cell): boolean {
    if (around.time - c.since > 12) return false
    const s = ground.frame.side, w = c.x < 12 ? -1 : 0, e = c.x + c.w > s - 12 ? 1 : 0, n = c.z < 12 ? -1 : 0, o = c.z + c.w > s - 12 ? 1 : 0, t = c.piece.tile; let missing = 0
    for (let j = n; j <= o; j++) for (let i = w; i <= e; i++) if (i || j) { missing++; for (const p of ground.pieces()) if (p.tile.x === t.x + i && p.tile.y === t.y + j) { missing--; break } } return missing > 0
  }
  /** A little of the work that waits: painting a piece of land, or a few tries to find a spot. */
  function work(focus: { x: number; z: number }): void {
    if (!job) { let best = Infinity; for (const c of cells.values()) { if (c.finder?.done || (!c.floor && waits(c))) continue; const d = c.first ? -1 : Math.hypot(c.piece.x + c.x + c.w / 2 - focus.x, c.piece.z + c.z + c.w / 2 - focus.z); if (d < best) { best = d; job = c } } }
    const c = job; if (!c || !start) return
    c.floor ??= new Floor(c.piece.pack, ground.frame.side, c.x, c.z, c.w, (c.beside = besideOf(c))); if (!c.floor.go(0.2)) return
    if (!c.finder) {
      const p = c.piece, here = toPlace(ground.frame, p.x + c.x + c.w / 2, p.z + c.z + c.w / 2), y = ground.height(p.x + c.x + c.w / 2, p.z + c.z + c.w / 2) ?? 0, found = animalsAt(here.lat, here.lon, y, c.snow), side = ground.frame.side
      const land: Land = { pack: p.pack, side, floor: c.floor, height: (x, z) => ground.height(p.x + x, p.z + z), trunk: (x, z, r) => !!ground.trunks?.(p.x + x, p.z + z, r).length, farm: (x, z) => farm(p.x + x, p.z + z), start: { x: start.x - p.x, z: start.z - p.z }, beside: c.beside }
      region = found.name; c.finder = new Finder(land, found.rules, hash(p.tile.x, p.tile.y, c.first ? 9999 : Math.round(c.z / c.w) * 64 + Math.round(c.x / c.w), today), c.first ? 1 : 2, c.first ? { x: start.x - p.x, z: start.z - p.z, from: 11, to: 44, yaw: start.heading } : undefined)
    }
    for (let i = 0; i < 3; i++) if (c.finder.step()) { c.places = c.finder.places; c.out = c.places.map(() => false); c.far = c.places.some((p) => p.kind === 'elephant'); job = null; for (const p of c.places) bodies.want(p.kind); return }
  }
  const nameOf = (c: Cell, n: number) => `${c.name}#${n}:${today}`
  const lotOf = (seed: number, n: number) => hash(seed & 0xffff, seed >>> 16, n) / 4294967296
  function dress(i: number, kind: Name, seed: number, pick?: number): void {
    const all = LOOKS[kind]; let l = lotOf(seed, 1) * all.reduce((s, c) => s + (c.often ?? 1), 0), c = all[0]; for (const o of all) { c = o; l -= o.often ?? 1; if (l < 0) break } if (pick !== undefined) c = all[pick % all.length]
    const o = (i * ROW + OWN) * 4, k = 0.9 + 0.2 * lotOf(seed, 2); tone.set(c.tone); data[o] = tone.r * k; data[o + 1] = tone.g * k; data[o + 2] = tone.b * k; data[o + 3] = lotOf(seed, 3); tone.set(c.second ?? c.tone); data[o + 4] = tone.r; data[o + 5] = tone.g; data[o + 6] = tone.b; data[o + 7] = PATTERN[c.pattern ?? 'plain']
    data[o + 8] = 0; data[o + 9] = c.horns === false ? 0 : 1; data[o + 10] = SPECS[kind].h; data[o + 11] = c.much ?? 0.5
  }
  function take(s: Slot, i: number, kind: Name, seed: number, x: number, z: number, yaw: number, doing: Doing): void {
    const young = YOUNG.has(kind) && lotOf(seed, 5) < 0.16; s.b.scale = young ? (kind === 'elephant' ? 0.55 : 0.66) : 0.93 + 0.12 * lotOf(seed, 6); s.b.put(kind, frameFor(kind), seed, x, z, yaw, doing, around); dress(i, kind, seed); if (young) data[(i * ROW + OWN) * 4 + 9] = 0; s.near = false
  }
  /** So many metres sooner than others: elephants are seen from far, and the first group is for him who just came down. */
  const early = (k: Name, c: Cell) => (k === 'elephant' ? 260 : 0) + (c.first ? 40 : 0)
  /** Who is near enough comes, who is too far goes. */
  function gather(focus: { x: number; z: number }): void {
    for (const [key, until] of fallen) if (around.time > until) fallen.delete(key)
    for (const s of slots) if (s.b.on && !s.forced && (s.far > (s.b.name === 'elephant' ? FAR_REACH : REACH) + 30 || !s.cell)) s.b.there = false
    let used = 0; for (const s of slots) if (s.b.on) { used++; if (!s.b.there && (s.b.shown <= 0 || s.far > REACH + 20 && s.b.name !== 'elephant')) { if (s.cell) s.cell.out[s.n] = false; s.cell = null; s.b.on = s.forced = false; used-- } }
    // All places taken: the farthest makes room for one that is much nearer, so that everybody sees the same ones, whichever way he came.
    let last: Slot | null = null, limit = REACH - 4; if (used >= most) { let far = 0; for (const s of slots) { if (!s.b.on || !s.cell || s.forced) continue; if (!s.b.there) return; const d = s.far - early(s.b.name, s.cell); if (d > far) { far = d; last = s } } if (!last || last.far < 60) return; limit = Math.min(limit, far - 15) }
    while (used < most || last) {
      let best = Infinity, cell: Cell | null = null, n = 0
      for (const c of cells.values()) for (let i = 0; i < c.places.length; i++) { if (c.out[i] || (fallen.size && fallen.has(nameOf(c, i)))) continue; const p = c.places[i], d = Math.hypot(c.piece.x + p.x - focus.x, c.piece.z + p.z - focus.z) - early(p.kind, c); if (d < best && d < limit && !(around.night > 0.55 && lotOf(p.seed, 7) < 0.45) && bodies.want(p.kind)) { best = d; cell = c; n = i } }
      if (!cell) return
      if (last) { last.b.there = false; return }
      const p = cell.places[n], i = slots.findIndex((s) => !s.b.on), s = slots[i], x = cell.piece.x + p.x, z = cell.piece.z + p.z; if (i < 0) return
      cell.out[n] = true; if (slots.some((o) => o.b.on && Math.hypot(o.b.x - x, o.b.z - z) < o.b.wide + size(p.kind))) continue
      s.cell = cell; s.n = n; s.key = nameOf(cell, n); s.far = Math.hypot(x - focus.x, z - focus.z); take(s, i, p.kind, p.seed, x, z, p.yaw, choose(p.kind, around.night, lotOf(p.seed, 4))); used++
    }
  }
  /** Out of the way of the jeep, in time. And whether it has to brake. */
  function dodge(): void {
    brake = false; if (!jeep?.driving) return
    const v = jeep.speed, way = Math.sign(v || 1), dx = Math.sin(jeep.heading) * way, dz = -Math.cos(jeep.heading) * way, fast = Math.abs(v), ahead = 7 + fast * 3.2
    for (const { b } of slots) {
      if (!b.on || b.shown < 0.3 || b.fell >= 0) continue
      const x = b.x - jeep.place.x, z = b.z - jeep.place.z, a = x * dx + z * dz, side = z * dx - x * dz, off = Math.abs(side); if (a < -3 || a > ahead + b.wide || off > 2.6 + b.wide) continue
      if (fast > 0.6 && !b.fast && !b.angry) { const s = side >= 0 ? 1 : -1, far = 3.6 + b.wide * 1.3 + (2 - Math.min(off, 2)); if (!b.leave(b.x + dz * s, b.z - dx * s, far, 1, around)) b.leave(b.x - dz * s, b.z + dx * s, far + 2, 1, around); b.startle(4) }
      if (b.f.h * b.scale < 0.4 || off > 1.15 + b.wide * 0.75 || a < 0) continue
      const room = Math.max(a - 2.6 - b.wide * 0.8, 0.05); if ((fast * fast) / (2 * room) > 3.2 || room < 0.8) brake = true
    }
  }
  function walls(focus: { x: number; z: number }): void {
    if (!physics) return
    for (const s of slots) {
      const b = s.b, h = b.on ? b.f.h * b.scale : 0, wanted = b.on && b.fell < 0 && !b.angry && b.shown > 0.5 && h > 0.6 && s.far < 45
      if (!wanted) { if (s.wall?.isEnabled()) s.wall.setEnabled(false); continue }
      if (!s.wall) { const R = physics.R; s.wall = physics.world.createCollider(R.ColliderDesc.capsule(0.3, 0.3).setCollisionGroups(touches(TOUCH.TRUNK))); s.wall.setEnabled(false) }
      if (!s.wall.isEnabled()) { if (b.gap(focus.x, focus.z) < 0.5) continue; s.wall.setHalfHeight(h * 0.42); s.wall.setRadius(h * 0.24); s.wall.setEnabled(true) }
      s.wall.setTranslation({ x: b.x, y: b.y + h * (0.62 - 0.34 * b.pose.lie), z: b.z }); q.setFromAxisAngle(UP, -b.yaw).multiply(FLAT); s.wall.setRotation(q)
    }
  }

  /** A point of its resting body, in shares of its height, where it is now: the joint `bone` carries it. */
  function carried(i: number, b: Beast, bone: number, y: number, z: number, out: Ball): void {
    const o = i * ROW * 4 + bone * 12, px = data[o + 1] * y + data[o + 2] * z + data[o + 3], py = data[o + 5] * y + data[o + 6] * z + data[o + 7], pz = data[o + 9] * y + data[o + 10] * z + data[o + 11], c = Math.cos(b.yaw), s = Math.sin(b.yaw)
    out.x = b.x + (px * c - pz * s) * b.scale; out.y = b.y + py * b.scale; out.z = b.z + (px * s + pz * c) * b.scale
  }

  return {
    beasts: slots.map((s) => s.b),
    get brake() { return brake },
    update(camera, focus, dt, now) {
      if (gone) return
      dt = Math.min(dt, 0.1); around.time += dt; around.night = now.night; around.x = focus.x; around.y = focus.y + 1.6; around.z = focus.z; jeep = now.jeep ?? null; eye = camera; around.prey = !!now.prey
      if ((wait -= dt) <= 0) { wait = 0.3; age += 0.3; if (most > 0 && (fresh || age > 6 || Math.hypot(focus.x - lastX, focus.z - lastZ) > 8)) { fresh = false; age = 0; lastX = focus.x; lastZ = focus.z; survey(focus) } gather(focus) }
      if (most > 0) work(focus)
      let any = false, n = 0, near = 0; const cx = camera.position.x, cz = camera.position.z; dodge()
      for (let i = 0; i < SLOTS; i++) {
        const s = slots[i], b = s.b; if (!b.on) { bodies.set(i, null); continue }
        s.far = Math.hypot(b.x - focus.x, b.z - focus.z); const seen = Math.hypot(b.x - cx, b.z - cz), reach = b.name === 'elephant' ? FAR_REACH : REACH
        b.update(dt, around); if (b.bites) { b.bites = false; if (around.prey) bites({ kind: b.name, x: b.x, y: b.y, z: b.z, tall: b.f.h * b.scale }) } if (b.hurt > 0 && !b.angry && around.time > b.hurtAt + HEALS) { b.hurt = 0; b.lame = -1 }
        const show = s.forced ? 1 : b.shown * (1 - smooth(reach - 28, reach, s.far)); if (show <= 0) { bodies.set(i, null); continue }
        any = true; hold(b.f, b.pose, data, i * ROW * 4); data[(i * ROW + OWN) * 4 + 8] = show
        const want = seen < (s.near ? 27 : 23) * Math.max(0.7, Math.sqrt(b.f.h)) && near < close; if (want) near++; s.near = want; bodies.set(i, b.name, want)
        m.compose(at.set(b.x, b.y, b.z), q.setFromAxisAngle(UP, -b.yaw), one.setScalar(b.scale)); bodies.place(i, m)
        if (seen < 120) { const h = b.f.h * b.scale, low = Math.max(b.pose.lie, b.pose.side, b.pose.sit * 0.6), o = n * 4, c = Math.cos(b.yaw), t = Math.sin(b.yaw); dark.place[o] = b.x; dark.place[o + 1] = b.y; dark.place[o + 2] = b.z; dark.place[o + 3] = show * (0.8 + 0.35 * low); dark.lie[o] = h * (0.4 + 0.12 * low + 0.35 * b.pose.side); dark.lie[o + 1] = h * 0.92; dark.lie[o + 2] = b.slopeSide; dark.lie[o + 3] = -b.slopeAlong; dark.turn[n * 2] = c; dark.turn[n * 2 + 1] = -t; n++ }
      }
      if (any) bodies.table.needsUpdate = true; dark.changed(n); walls(focus)
    },
    moved(x, z) { for (const s of slots) if (s.b.on) s.b.moved(x, z); if (start) { start = { ...start, x: start.x + x, z: start.z + z } } around.x += x; around.z += z; lastX += x; lastZ += z },
    amount(a) { most = Math.round(SLOTS * Math.min(1, Math.max(0, a)) ** 0.8); close = Math.round(1 + 4 * a); let n = 0; for (const s of slots) if (s.b.on && ++n > most) s.b.there = false },
    begin(x, z, heading) {
      const old = start; start = { x, z, heading }; if (old && Math.hypot(old.x - x, old.z - z) < 2 && Math.abs(Math.sin((old.heading - heading) / 2)) < 0.05) return
      for (const c of cells.values()) drop(c); fresh = true; wait = 0
    },
    near() { list.length = 0; for (let i = 0; i < SLOTS; i++) { const s = slots[i]; if (!s.b.on || s.far > 60 || s.b.shown < 0.3 || s.b.fell >= 0) continue; const o = spare[i]; o.kind = s.b.name; o.far = s.far; o.x = s.b.x; o.z = s.b.z; o.moves = s.b.speed > 0.1; let k = list.length; list.push(o); while (k && list[k - 1].far > o.far) { list[k] = list[k - 1]; k-- } list[k] = o } return list },
    horn(x, z) { for (const { b } of slots) { if (!b.on || b.fell >= 0) continue; const d = Math.hypot(b.x - x, b.z - z); if (d > 55) continue; if (d < 26) b.leave(x, z, 7 + 6 * lotOf(b.homeX | 0, 3), 1, around); b.startle(5) } },
    calls(key, seconds) { slots.find((s) => s.b.on && s.key === key)?.b.call(seconds) },
    targets() {
      marks_.length = 0; for (let i = 0; i < SLOTS; i++) { const { b, key } = slots[i]; if (!b.on || b.shown < 0.3) continue; const o = marked[i], h = b.f.h * b.scale; o.key = key; o.kind = b.name; o.x = b.x; o.y = b.y; o.z = b.z; o.yaw = b.yaw; o.speed = b.speed; o.down = b.fell >= 0; o.tall = h; o.runs = b.fast; o.high = h * (o.down ? 0.5 : 1.12 - 0.6 * Math.max(b.pose.lie, b.pose.side)); o.long = h * 0.85; o.wide = h * (o.down ? 0.55 : 0.28); o.left = Math.max(0, 1 - b.hurt / PREY[b.name].life); o.angry = b.angry
        const rig = b.f.rig, J = rig.joints, L = rig.headLong; carried(i, b, B.head, J[B.head * 3 + 1] - 0.45 * L * Math.sin(rig.tilt), J[B.head * 3 + 2] - 0.45 * L * Math.cos(rig.tilt), o.head); o.head.r = (0.46 * L + 0.02) * b.scale; carried(i, b, B.chest, 0.63 * b.f.h, b.f.spec.front.j[0][1] * b.f.h + 0.1 * b.f.h, o.heart); o.heart.r = 0.17 * h; marks_.push(o) } return marks_
    },
    fall(key) { if (!/^w[0-9a-z/#:_.-]{1,60}$/.test(key) || fallen.size > 200) return false; fallen.set(key, around.time + AWAY); const s = slots.find((q) => q.b.on && q.key === key); s?.b.fall(); return !!s },
    bang(x, z, but) {
      for (const { b, key } of slots) {
        if (!b.on || b.fell >= 0 || b.shown < 0.3 || b.angry || (but && key === but)) continue; const d = Math.hypot(b.x - x, b.z - z), wild = !!b.way.wild || !!b.fights || b.way.aware > 20; if (d > (wild ? LOUD : LOUD * 0.55)) continue
        // Far ones only start and go a little; a near one runs until it is away.
        const lot = lotOf(b.homeX | 0, 3); b.flee(x, z, d + (wild ? RUNS.wild : RUNS.tame) * (0.7 + 0.6 * lot) * (d > 120 ? 0.5 : 1), 0.08 + 0.7 * lot * Math.min(d / 60, 1))
      }
    },
    wound(key, points, from, mine = false, leg = false) {
      const s = slots.find((q) => q.b.on && q.key === key), b = s?.b; if (!b || b.fell >= 0) return null
      const { life } = PREY[b.name]; b.hurt += points; b.hurtAt = around.time; const left = Math.max(0, 1 - b.hurt / life), fights = left > 0 && mine && !!b.fights && !!around.prey; b.flinch(leg)
      if (left > 0) { if (fights) { b.attack(30, 0.7); if (b.fights!.pack) for (const { b: o } of slots) if (o !== b && o.on && o.name === b.name && Math.hypot(o.x - b.x, o.z - b.z) < 30) o.attack(24, 1.1) } else if (!b.angry) b.flee(from.x, from.z, Math.hypot(b.x - from.x, b.z - from.z) + 60, 0.05) }
      return { kind: b.name, left, fights, tall: b.f.h * b.scale }
    },
    calm() { for (const { b } of slots) if (b.on) b.calm(around) },
    away(x, z) { for (const s of slots) { const { b } = s; if (b.on && b.fights && b.fell < 0 && Math.hypot(b.x - x, b.z - z) < 50) { b.there = s.forced = false; b.shown = 0 } } wait = 0 },
    fear(from) { for (const { b } of slots) { if (!b.on || b.fell >= 0 || b.fast || b.angry || b.shown < 0.3) continue; for (const h of from) { const d = Math.hypot(b.x - h.x, b.z - h.z); if (d > (h.speed > 1.5 ? 16 : 8)) continue; b.leave(h.x, h.z, 12 + 4 * lotOf(b.homeX | 0, 3), 1, around); b.startle(4); break } } },
    solid(p) { physics = p },
    show(kind, far = 6, doing = 'stand', coat) {
      const go = () => { if (gone) return; if (!bodies.want(kind)) return void setTimeout(go, 30); let i = slots.findIndex((s) => s.forced); if (i < 0) i = Math.max(slots.findIndex((s) => !s.b.on), 0); const s = slots[i]; if (s.cell) { s.cell.out[s.n] = false; s.cell = null } const d = eye ? eye.getWorldDirection(at) : at.set(0, 0, -1); d.setY(0).normalize(); s.forced = true; s.far = far; s.key = `wtry#${i}`; take(s, i, kind, 12345, around.x + d.x * far, around.z + d.z * far, 1.2, doing); s.b.scale = 1; if (coat !== undefined) dress(i, kind, 12345, coat); s.b.shown = 1 }; go()
    },
    numbers: () => ({ animals: slots.filter((s) => s.b.on).length, kinds: [...new Set(slots.filter((s) => s.b.on).map((s) => s.b.name))].join(' '), triangles: bodies.triangles(), region }),
    dispose() { gone = true; for (const end of ends) end(); for (const s of slots) if (s.wall && physics) { physics.world.removeCollider(s.wall, false); s.wall = null } cells.clear(); bodies.dispose(); dark.mesh.removeFromParent(); dark.dispose() },
  }
}
