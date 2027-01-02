/**
 * What people put into the world for good, as it stands around the visitor. The server alone says what stands where (src/assets/around.ts asks it); here it is loaded by distance, drawn, made solid, and ridden.
 * All copies of a thing are drawn together and share one model. There is a limit for how much is drawn, so that a full street stays smooth on a phone.
 */
import { BufferAttribute, BufferGeometry, DoubleSide, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Quaternion, Vector3, type Object3D, type Scene } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Collider } from '@dimforge/rapier3d-compat'
import { feelOf, type BikeKind } from '../person/bike-feel'
import { TOUCH, touches, type Physics } from '../person/physics'
import { toMetres, toPlace, type Place } from '../world/geo'
import { moveBare, setBare, type Rect } from '../world/bare'
import type { Ground } from '../world/parts'
import { baseFor, footOf, inwards, outside, topAt, type Base, type Foot } from './base'
import { lifeOf, type AnimalLife, type Life } from './life'
import { Refused, type Card, type Near, type NearSpot, type NearThing, type Stand } from './mine'
import { fetchReader, readModel, type Model } from './model'
import { farFrom, getOn, rideOf } from './ride'
import type { Rider } from './shelf'

const NOBODY: ReadonlySet<string> = new Set()
/** How much may be drawn, by how much the picture can bear (see `level` in the visit). `calls`: pieces that are drawn one by one. */
export const BUDGET = [{ models: 24, triangles: 140e3, calls: 50 }, { models: 40, triangles: 250e3, calls: 80 }, { models: 60, triangles: 400e3, calls: 120 }] as const
/** Metres: a small thing is seen less far. Seconds: for growing in, for looking anew, for keeping a model that nobody sees, and until a broken file is asked for again. */
const NEAREST = 45, FARTHEST = 450, EACH = 42, GROW = 0.8, LOOK = 0.4, KEEP = 25, AGAIN = 30
/** Solid within these metres. More triangles than this are bumped into as one box. */
const HAND = 2.6, SOLID = 45, GONE = 70, NET = 20e3, READ = 12, BROAD = 65 * (Math.PI / 180)
export const reachOf = (t: { wide: number; high: number }, level: 0 | 1 | 2): number => Math.min(Math.max(Math.max(t.wide, t.high) * EACH, NEAREST), FARTHEST) * [0.55, 0.8, 1][level]
export interface Wish { id: string; thing: string; /** Metres away, and from how far one could see it. */ far: number; reach: number; triangles: number; calls: number }
/** The ones that are worth it: what fills most of the picture first, as long as there is room. */
export function choose(list: Wish[], b: { models: number; triangles: number; calls: number }): Set<string> {
  const out = new Set<string>(), models = new Set<string>(); let triangles = 0, calls = 0
  for (const w of list.filter((w) => w.far < w.reach).sort((a, c) => a.far / a.reach - c.far / c.reach)) { const fresh = !models.has(w.thing); if (triangles + w.triangles > b.triangles && out.size) continue; if (fresh && (models.size >= b.models || (calls + w.calls > b.calls && out.size))) continue; if (fresh) { models.add(w.thing); calls += w.calls } triangles += w.triangles; out.add(w.id) }
  return out
}
/** How far one is from a thing, from its walls and not from its middle, and how far one looks past it. Radians, 0 = north. */
export function before(size: [number, number, number], turn: number, dx: number, dz: number, heading: number): { far: number; past: number } {
  const p = inwards(dx, dz, turn), far = Math.hypot(Math.max(Math.abs(p.x) - size[0] / 2, 0), Math.max(Math.abs(p.z) - size[2] / 2, 0)), to = Math.atan2(-dx, dz) - heading; return { far, past: far < 2 ? 0 : Math.abs(Math.atan2(Math.sin(to), Math.cos(to))) }
}

/** How long and how wide a thing is for who stands beside it: of what flies only the cabin counts, for one walks under its wings. */
const sides = (t: NearThing): [long: number, wide: number] => { const b = t.life?.is === 'drive' && t.life.air ? t.life.box : null; return b ? [b.front + b.back, b.wide * 2] : [t.size[2], t.size[0]] }
interface Held { id: string; rev: number; model: Model | null; /** What the file says that it can do. */ life: Life | null; parts: { mesh: InstancedMesh; local: Matrix4; /** It was joined here, so it ends here too. */ own: boolean }[]; foot: Foot | null; box: { min: Vector3; max: Vector3 } | null; net: { points: Float32Array; index: Uint32Array } | null; calls: number; waits: boolean; bad: number; idle: number; dirty: boolean }
interface Standing { spot: NearSpot; thing: NearThing; /** It was given to what makes it live, as this version. 0: not. And it moves there now. */ lives: number; moves: boolean; /** Somebody near has it. */ away: boolean; x: number; z: number; y: number | null; born: number; /** Metres of the way up to it. */ ramp: number; shown: boolean; ridden: boolean; /** Of which version it is. */ solid: Collider | null; of: Held | null; base: { made: Base; foot: Foot; mesh: Mesh; solid: Collider | null } | null }
export interface Reading { spot: string; thing: string; card: Card; name: string; what: string; mine: boolean; far: number; lat: number; lon: number }
/** What makes an animal live: src/assets/creatures.ts. Here only what this file asks of it. */
export interface Living { add: (key: string, c: { model: Object3D; life: AnimalLife; thing: string; rev: number; x: number; z: number; turn: number; low: boolean; pet: boolean }) => void; remove: (key: string) => void; /** It is drawn there now, so the still one is not. */ moves: (key: string) => boolean }
/** What can be driven or ridden, and what is taken into the hand. */
export type Use = BikeKind | 'gun'
/** Something that the visitor took. `thing`, `rev`, `spot`: how others find the same one. null: it is private, so they see a plain one. */
export interface Taken { kind: Use; name: string; turn: number; x: number; z: number; paint: null; life: Life | null; thing: string | null; rev: number; spot: string | null; own: { thing: Object3D; seat: number; hands: Rider['hands']; feet: Rider['feet'] } }
export type Shared = ReturnType<typeof createShared>

export function createShared({ scene, ground, bare, physics, calm, level, file, prepare, moved, living = null, out = () => NOBODY, floats = () => null }: {
  scene: Scene; ground: Ground; /** Where nothing may grow, see bare.ts. */ bare: { value: number[] }; physics: () => Physics | null; calm: boolean; /** How high the road or the land is there. `low`: under the bridge. */ level: (x: number, z: number, low?: boolean) => number | null
  file: (thing: string, rev: number) => Promise<ArrayBuffer>; /** The card learns how to draw it before anybody sees it. */ prepare: (thing: Object3D) => Promise<unknown>; /** One's own bike was left somewhere else. */ moved: (spot: string, at: Stand) => void
  living?: Living | null; /** Spots whose thing is away: somebody near drives it or holds it. */ out?: () => ReadonlySet<string>; /** How high a boat lies there on the water. null: there is none. */ floats?: (x: number, z: number, draft: number) => number | null
}) {
  // Now, and not when the first thing comes near: if the game is made anew before that, the server has it under another name, and this page would never show a thing of anybody.
  void fetchReader().catch(() => {})
  const all = new Map<string, Standing>(), held = new Map<string, Held>(), stone = new MeshStandardMaterial({ color: '#8f8c85', roughness: 0.96, metalness: 0, side: DoubleSide }); let gone = false, time = 0, next = 0, loading = 0, much: 0 | 1 | 2 = 2, build: Standing[] = []
  const m = new Matrix4(), q = new Quaternion(), up = new Vector3(0, 1, 0), at = new Vector3(), one = new Vector3(), none = new Matrix4().makeScale(0, 0, 0)
  const offShift = ground.onShift((x, z) => { for (const s of all.values()) { s.x += x; s.z += z; if (s.base) { s.base.mesh.position.x += x; s.base.mesh.position.z += z } } for (const h of held.values()) h.dirty = true; moveBare(bare.value, x, z) })
  const turned = (s: Standing) => q.setFromAxisAngle(up, (-s.spot.turn * Math.PI) / 180), rides = (t: NearThing): BikeKind | null => (t.life?.is === 'drive' ? t.life.kind : t.rider ? rideOf(t.what, '') : null), use = (t: NearThing): Use | null => (t.life?.is === 'gun' ? 'gun' : rides(t))
  const building = (s: Standing) => s.thing.inside || s.thing.what === 'house' || s.thing.what === 'shop'

  // ---- Files
  const fresh = (id: string, rev: number): Held => ({ id, rev, model: null, life: null, parts: [], foot: null, box: null, net: null, calls: 4, waits: false, bad: 0, idle: 0, dirty: true })
  function clear(h: Held): void { for (const p of h.parts) { p.mesh.removeFromParent(); p.mesh.dispose(); if (p.own) p.mesh.geometry.dispose() } h.parts = [] }
  function drop(h: Held): void { clear(h); h.model?.free(); h.model = null }
  function load(id: string, t: NearThing): void {
    const old = held.get(id) ?? null, h = fresh(id, t.rev); h.waits = true; loading++; if (!old) held.set(id, h)
    void file(id, t.rev).then((b) => readModel(b, { wide: null, rider: t.rider, inside: t.inside })).then(async (model) => {
      if (gone) return model.free(); h.model = model; h.life = lifeOf(model.thing); measure(h, t); const show = pieces(h, 1); await prepare(show).catch(() => {}); if (gone || held.get(id) !== (old ?? h)) return drop(h)
      // The old one stood there until now.
      for (const p of h.parts) scene.add(p.mesh); if (old) { for (const s of all.values()) if (s.of === old) unsolid(s); drop(old); held.set(id, h) } h.waits = false
    }).catch((e: unknown) => { if (!(e instanceof Refused)) console.warn('This thing cannot be shown.', id, e); h.bad = time + AGAIN; h.waits = false; if (old) { old.bad = h.bad; old.waits = false } }).finally(() => { loading-- })
    if (old) old.waits = true
  }
  /** What the physics and the ground want to know of it. */
  function measure(h: Held, t: NearThing): void {
    const thing = h.model!.thing, points: number[] = [], index: number[] = [], v = new Vector3(), net = t.inside || t.triangles <= NET; thing.updateMatrixWorld(true)
    const min = new Vector3(Infinity, Infinity, Infinity), max = new Vector3(-Infinity, -Infinity, -Infinity)
    thing.traverse((o) => { const mesh = o as Mesh, p = mesh.isMesh ? mesh.geometry.getAttribute('position') : null; if (!p) return; const from = points.length / 3; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld); min.min(v); max.max(v); points.push(v.x, v.y, v.z) } if (!net) return; const g = mesh.geometry.index; for (let i = 0; i < (g ? g.count : p.count); i++) index.push(from + (g ? g.getX(i) : i)) })
    h.box = { min, max }; h.foot = footOf(points); if (net) h.net = { points: new Float32Array(points), index: new Uint32Array(index) }
  }
  /** One mesh for each kind of surface, for all copies together. What can move on a vehicle stands still here, so it is joined with the rest: that is half of the pieces to draw. */
  function pieces(h: Held, many: number): Group {
    clear(h); const g = new Group(), same = new Map<unknown, Mesh[]>(), add = (k: Mesh, geometry: BufferGeometry, local: Matrix4, own: boolean) => { const mesh = new InstancedMesh(geometry, k.material, many); mesh.castShadow = k.castShadow; mesh.receiveShadow = true; mesh.count = 1; mesh.setMatrixAt(0, none); h.parts.push({ mesh, local, own }); g.add(mesh) }
    h.model!.thing.traverse((o) => { const k = o as Mesh; if (!k.isMesh) return; const key = h.life?.is === 'drive' && !Array.isArray(k.material) ? k.material : k, l = same.get(key); if (l) l.push(k); else same.set(key, [k]) })
    for (const l of same.values()) { const copies = l.length > 1 ? l.map((k) => k.geometry.clone().applyMatrix4(k.matrixWorld)) : [], all = copies.length ? mergeGeometries(copies) : null; for (const c of copies) c.dispose(); if (all) add(l[0], all, new Matrix4(), true); else for (const k of l) add(k, k.geometry, k.matrixWorld.clone(), false) }
    h.calls = h.parts.length; h.dirty = true; return g
  }
  function place(h: Held): void {
    const list = [...all.values()].filter((s) => s.shown && !s.ridden && !s.away && !s.moves && s.spot.thing === h.id && s.y !== null); if (h.parts.length && list.length > h.parts[0].mesh.instanceMatrix.count) { pieces(h, Math.ceil(list.length * 1.5)); for (const p of h.parts) scene.add(p.mesh) }
    h.dirty = false; for (const { mesh, local } of h.parts) { mesh.visible = list.length > 0; mesh.count = list.length; list.forEach((s, i) => { one.setScalar(Math.max(0.001, 1 - (1 - s.born) ** 3)); mesh.setMatrixAt(i, m.compose(at.set(s.x, s.y!, s.z), turned(s), one).multiply(local)) }); mesh.instanceMatrix.needsUpdate = true; if (list.length) mesh.computeBoundingSphere() }
  }

  // ---- Solid
  function unsolid(s: Standing): void { const p = physics(); if (s.solid && p) p.world.removeCollider(s.solid, false); s.solid = null; s.of = null }
  function unbase(s: Standing): void { if (!s.base) return; const p = physics(); if (s.base.solid && p) p.world.removeCollider(s.base.solid, false); s.base.mesh.removeFromParent(); s.base.mesh.geometry.dispose(); s.base = null }
  /** A tree or an animal only stops who walks or drives into it. Walls stop the camera too, and one can stand on them. */
  const /* Walls of a car are thin and bent. A box holds from all sides. Into a bus one can walk. */ boxed = (h: Held) => h.life?.is === 'drive' && h.life.kind !== 'bus', /* one walks under wings and rotors */ walls = (h: Held) => { const b = h.life?.is === 'drive' && h.life.air ? h.life.box : null; return b ? { min: { x: -b.wide, y: 0, z: -b.front }, max: { x: b.wide, y: b.high, z: b.back } } : h.box! }, kind = (s: Standing): number => (['tree', 'animal', 'dog', 'cow', 'bird', 'bicycle', 'motorbike'].includes(s.thing.what) || Math.max(s.thing.wide, s.thing.high) < 1.2 ? TOUCH.TRUNK | TOUCH.STOP : TOUCH.WALL)
  function solid(s: Standing, h: Held): void {
    const p = physics(); if (!p || s.y === null) return; const { R } = p; if (!s.solid) {
      const box = walls(h), desc = h.net?.index.length && !boxed(h) ? R.ColliderDesc.trimesh(h.net.points, h.net.index, R.TriMeshFlags.FIX_INTERNAL_EDGES) : R.ColliderDesc.cuboid((box.max.x - box.min.x) / 2, (box.max.y - box.min.y) / 2, (box.max.z - box.min.z) / 2)
      s.solid = p.world.createCollider(desc.setCollisionGroups(touches(kind(s))).setFriction(1)); s.solid.setEnabled(false); s.of = h
    }
    const mid = h.net?.index.length && !boxed(h) ? { x: 0, y: 0, z: 0 } : { x: (walls(h).min.x + walls(h).max.x) / 2, y: (walls(h).min.y + walls(h).max.y) / 2, z: (walls(h).min.z + walls(h).max.z) / 2 }, o = outside(mid.x, mid.z, s.spot.turn); s.solid.setTranslation({ x: s.x + o.x, y: s.y + mid.y, z: s.z + o.z }); s.solid.setRotation(turned(s))
  }
  /** Nobody is caught inside of something that has just come: it gets solid when they have stepped out. */
  function free(s: Standing, focus: { x: number; y: number; z: number }, big: boolean): void {
    const b = s.base; if (b?.solid && !b.solid.isEnabled()) { const o = inwards(focus.x - s.x, focus.z - s.z, s.spot.turn), top = topAt(b.foot, b.made, o.x, o.z, big ? 2 : 0.4); if (top === null || focus.y > top - 0.3) b.solid.setEnabled(true) }
    const p = physics(); if (!p || !s.solid || s.solid.isEnabled()) return; const shape = big ? new p.R.Ball(1.9) : new p.R.Capsule(0.45, 0.28); if (!s.solid.intersectsShape(shape, { x: focus.x, y: focus.y + 1, z: focus.z }, { x: 0, y: 0, z: 0, w: 1 })) s.solid.setEnabled(true)
  }
  function ground2(s: Standing, h: Held): void {
    const { low, lift, turn } = s.spot; if (low || !building(s) || !h.foot) { unbase(s); const y = (h.life?.is === 'drive' && h.life.draft !== undefined ? floats(s.x, s.z, feelOf('boat', h.life).draft ?? h.life.draft) : null) ?? level(s.x, s.z, low); s.ramp = 0; s.y = y === null ? null : y + lift; return }
    const b = baseFor(h.foot, lift, (x, z) => { const o = outside(x, z, turn); return ground.height(s.x + o.x, s.z + o.z) }); if (!b) { s.y = null; return } s.y = b.y; s.ramp = b.ramp; if ((s.base?.made.key ?? '') === b.key) return; unbase(s); if (!b.points) return
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(b.points, 3)); g.computeVertexNormals(); const mesh = new Mesh(g, stone); mesh.receiveShadow = true; mesh.position.set(s.x, b.y, s.z); mesh.quaternion.copy(turned(s)); scene.add(mesh)
    const p = physics(), c = p?.world.createCollider(p.R.ColliderDesc.trimesh(b.points, Uint32Array.from({ length: b.points.length / 3 }, (_, i) => i), p.R.TriMeshFlags.FIX_INTERNAL_EDGES).setCollisionGroups(touches(TOUCH.WALL)).setFriction(1)) ?? null; c?.setTranslation({ x: s.x, y: b.y, z: s.z }); c?.setRotation(turned(s)); c?.setEnabled(false); s.base = { made: b, foot: h.foot, mesh, solid: c }
  }
  /** An animal goes to what makes it live, as soon as it stands there, and comes back when it is not seen any more. A pet of the visitor is there already, wherever they are (wander.ts). */
  function alive(s: Standing, h: Held | undefined): void {
    const life = s.shown && s.y !== null && !s.ridden && h?.model && h.life?.is === 'animal' ? h.life : null; if (living && s.lives && (!life || s.lives !== h!.rev)) { lifeless(s); if (h) h.dirty = true }
    if (living && life && !s.lives) { s.lives = h!.rev; if (!(life.pet && s.spot.mine)) living.add(s.spot.id, { model: h!.model!.thing, life, /* without an id nobody else is told of it */ thing: s.spot.private ? '' : s.spot.thing, rev: h!.rev, x: s.x, z: s.z, turn: s.spot.turn, low: s.spot.low, pet: false }) }
  }
  function lifeless(s: Standing): void { const life = held.get(s.spot.thing)?.life; if (s.lives && !(s.spot.mine && life?.is === 'animal' && life.pet)) living?.remove(s.spot.id); s.lives = 0; s.moves = false }
  function remove(s: Standing): void { lifeless(s); unsolid(s); unbase(s); all.delete(s.spot.id); const h = held.get(s.spot.thing); if (h) h.dirty = true }

  /** What is worth drawing now, and what is solid. */
  function look(focus: { x: number; y: number; z: number }, big: boolean): void {
    const list: Wish[] = [], far = new Map<string, number>()
    for (const s of all.values()) { const p = toMetres(ground.frame, s.spot), d = Math.hypot(p.x - focus.x, p.z - focus.z); if (Math.abs(p.x - s.x) + Math.abs(p.z - s.z) > 0.01) { s.x = p.x; s.z = p.z; s.born = Math.min(s.born, 0.4); unbase(s); if (s.solid) unsolid(s); const h = held.get(s.spot.thing); if (h) h.dirty = true } far.set(s.spot.id, d); list.push({ id: s.spot.id, thing: s.spot.thing, far: d, reach: reachOf(s.thing, much) * (s.shown ? 1.12 : 1), triangles: s.thing.triangles, calls: /* a living one is drawn in one piece, see creatures.ts */ living && s.thing.life?.is === 'animal' ? 1 : held.get(s.spot.thing)?.calls ?? 4 }) }
    const want = choose(list, BUDGET[much]), used = new Set<string>(), floors: Rect[] = [], away_ = out(); build = []
    for (const s of [...all.values()].sort((a, b) => far.get(a.spot.id)! - far.get(b.spot.id)!)) {
      const id = s.spot.thing, wanted = want.has(s.spot.id); let h = held.get(id); if (wanted || s.ridden) used.add(id)
      if (wanted && loading < 2 && (!h || ((h.rev !== s.thing.rev || !h.model) && !h.waits && h.bad < time))) { load(id, s.thing); h = held.get(id) }
      const was = s.shown, y = s.y; s.shown = wanted && !!h?.model; if (s.shown) ground2(s, h!); else { if (s.base) unbase(s); s.y = null; s.born = 0 } if (h && (was !== s.shown || y !== s.y)) { h.dirty = true; if (s.solid && y !== s.y) solid(s, h) }
      // Nothing grows in a building, and no tree stands before a board.
      const [w, , d] = s.thing.size, f = building(s) ? h?.foot : s.thing.what === 'billboard' ? { x0: -w / 2, x1: w / 2, z0: -d / 2, z1: d / 2 } : null; if (s.shown && f && s.y !== null && !s.spot.low && s.spot.lift < 2) { const a = (s.spot.turn * Math.PI) / 180, z0 = f.z0 - s.ramp, o = outside((f.x0 + f.x1) / 2, (z0 + f.z1) / 2, s.spot.turn); floors.push({ x: s.x + o.x, z: s.z + o.z, c: Math.cos(a), s: Math.sin(a), a: (f.x1 - f.x0) / 2, b: (f.z1 - z0) / 2 }) }
      const away = far.get(s.spot.id)! - Math.max(s.thing.size[0], s.thing.size[2]) / 2, ride = rides(s.thing), taken = away_.has(s.spot.id); if (taken !== s.away) { s.away = taken; if (h) h.dirty = true } alive(s, h)
      const /* one walks around a car, not through it */ can = s.shown && !s.ridden && !s.away && !s.moves && s.thing.life?.is !== 'gun' && ride !== 'bicycle' && ride !== 'motorbike'; if (s.solid && (!can || away > GONE || s.of !== h)) unsolid(s); if (can && away < SOLID && !s.solid) build.push(s); free(s, focus, big)
    }
    setBare(bare.value, floors); for (const h of held.values()) { h.idle = used.has(h.id) ? 0 : h.idle + LOOK; if (h.idle > KEEP && !h.waits) { drop(h); held.delete(h.id) } }
  }

  return {
    /** All that the server says stands around here. `keep`: what the visitor wants to see. */
    show(near: Near | null, keep: (s: NearSpot) => boolean = () => true): void {
      const want = new Map((near?.spots ?? []).filter(keep).map((s) => [s.id, s])); for (const s of all.values()) if (!want.has(s.spot.id) && !s.ridden) remove(s)
      for (const spot of want.values()) { const thing = near!.things.get(spot.thing)!, old = all.get(spot.id); if (old) { if (!old.ridden) { if (old.spot.turn !== spot.turn || old.spot.lift !== spot.lift || old.spot.low !== spot.low) { unbase(old); unsolid(old); const h = held.get(spot.thing); if (h) h.dirty = true; old.y = null } if (old.spot.private !== spot.private) lifeless(old); old.spot = spot } old.thing = thing } else all.set(spot.id, { spot, thing, ...toMetres(ground.frame, spot), y: null, born: 0, ramp: 0, shown: false, ridden: false, solid: null, of: null, base: null, lives: 0, moves: false, away: false }) } next = 0
    },
    /** `night`: 0 day .. 1 night. `big`: one drives. */
    update(focus: { x: number; y: number; z: number }, dt: number, { night, amount, big }: { night: number; amount: 0 | 1 | 2; big: boolean }): void {
      if (gone) return; time += dt; much = amount; if (!all.size && !held.size) return; if (time >= next) { next = time + LOOK; look(focus, big) }
      // A wall with a door takes the physics a moment, so only one in each frame.
      const s = build.shift(), h = s && held.get(s.spot.thing); if (s && h?.net !== undefined && h?.model && all.has(s.spot.id) && s.shown && !s.ridden && !s.solid) { solid(s, h); free(s, focus, big) }
      for (const o of all.values()) if (o.shown && o.born < 1) { o.born = calm ? 1 : Math.min(1, o.born + dt / GROW); held.get(o.spot.thing)!.dirty = true }
      if (living) for (const o of all.values()) if (o.lives && o.moves !== living.moves(o.spot.id)) { o.moves = !o.moves; if (o.moves) unsolid(o); else /* the still one comes softly */ o.born = 0; const k = held.get(o.spot.thing); if (k) k.dirty = true }
      for (const o of held.values()) if (o.model) { o.model.night(night); if (o.dirty && o.parts.length && !o.waits) place(o) }
    },
    /** The nearest thing that can be ridden, driven or held, within some steps. `full`: something is in the hand already. */
    near(x: number, z: number, full = false): { id: string; far: number; kind: Use } | null { let best: { id: string; far: number; kind: Use } | null = null; for (const s of all.values()) { const kind = use(s.thing); if (!s.shown || s.ridden || s.away || !kind || (full && kind === 'gun')) continue; const far = kind === 'gun' ? Math.hypot(x - s.x, z - s.z) : farFrom(kind, x - s.x, z - s.z, s.spot.turn, ...sides(s.thing)); if (far < (kind === 'gun' ? HAND : getOn(kind)) && far < (best?.far ?? 1e9)) best = { id: s.spot.id, far, kind } } return best },
    /** Somebody gets on, or takes it into the hand: it does not stand there any more. */
    take(id: string): Taken | null {
      const s = all.get(id), h = s && held.get(s.spot.thing), kind = s && use(s.thing); if (!s || !h?.model || !kind || !s.shown || s.ridden || s.away) return null; s.ridden = true; h.dirty = true; unsolid(s); const { rider, name } = s.thing; return { kind, name, turn: s.spot.turn, x: s.x, z: s.z, paint: null, life: h.life ?? s.thing.life, thing: s.spot.private ? null : s.spot.thing, rev: h.rev, spot: s.spot.private ? null : s.spot.id, own: { thing: new Group().add(h.model.thing.clone(true)), seat: rider?.seat ?? 0.8, hands: rider?.hands ?? null, feet: rider?.feet ?? null } }
    },
    /** It is given to what makes it live from here. */
    lives: (id: string): boolean => !!all.get(id)?.lives,
    /** Nobody got on after all. */
    leave(id: string): void { const s = all.get(id), h = s && held.get(s.spot.thing); if (s) s.ridden = false; if (h) h.dirty = true },
    /** Somebody got off. One's own stays there, for everybody. Another one's goes back to its place: then it says so. */
    back(id: string, x: number, z: number, heading: number, low: boolean): 'stays' | 'goes' {
      const s = all.get(id); if (!s) return 'goes'; s.ridden = false; const h = held.get(s.spot.thing); if (h) h.dirty = true; next = 0; if (!s.spot.mine) { s.born = 0; return 'goes' }
      s.spot = { ...s.spot, ...toPlace(ground.frame, x, z), turn: Math.round(((((heading * 180) / Math.PI) % 360) + 360) % 360), lift: 0, low }; s.x = x; s.z = z; s.y = null; s.born = 1; const { lat, lon, turn, lift, hides } = s.spot; moved(id, { lat, lon, turn, lift, low, hides }); return 'stays'
    },
    /** The card that one can read from here. `heading`: where one looks, radians. `last`: the one that was read just now stays a little longer. */
    reading(x: number, z: number, heading: number, last: string | null): Reading | null {
      let best: Reading | null = null; for (const s of all.values()) { const { card, size, name, what } = s.thing; if (!card || !s.shown || s.ridden) continue; const same = s.spot.id === last, { far, past } = before(size, s.spot.turn, x - s.x, z - s.z, heading), score = far - (same ? 2 : 0); if (far > READ + (same ? 1.5 : 0) || past > BROAD * (same ? 1.5 : 1) || score >= (best ? best.far : 1e9)) continue; best = { spot: s.spot.id, thing: s.spot.thing, card, name, what, mine: s.spot.mine, far: score, lat: s.spot.lat, lon: s.spot.lon } } return best
    },
    /** Metres from the middle of what stands at this place to a free spot before its front: on land that is not level a ramp may lie between. null: nothing is known there. */
    front(p: Place): number | null {
      for (const s of all.values()) if (s.spot.lat === p.lat && s.spot.lon === p.lon) { const [w, , d] = s.thing.size, f = held.get(s.spot.thing)?.foot ?? { x0: -w / 2, x1: w / 2, z0: -d / 2, z1: d / 2 }, b = building(s) && !s.spot.low ? baseFor(f, s.spot.lift, (x, z) => { const o = outside(x, z, s.spot.turn); return ground.height(s.x + o.x, s.z + o.z) }) : null; return (b?.ramp ?? 0) - Math.min(f.z0, -d / 2) } return null
    },
    /** Where they stand, for the map. Shops and what has a card have their name there. */
    spots: () => [...all.values()].filter((s) => !s.ridden && !s.away && !s.moves).map((s) => ({ x: s.x, z: s.z, ...((s.thing.card || s.thing.what === 'shop') && { name: s.thing.card?.title || s.thing.name }) })),
    numbers: () => ({ 'things here': `${[...all.values()].filter((s) => s.shown).length} of ${all.size}`, 'solid things': [...all.values()].filter((s) => s.solid?.isEnabled()).length }),
    dispose(): void { gone = true; offShift(); setBare(bare.value, []); for (const s of all.values()) remove(s); for (const h of held.values()) drop(h); held.clear(); stone.dispose() },
  }
}
