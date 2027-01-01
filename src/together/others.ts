/** The people who are near, as one sees them in the world: they walk, drive the jeep or ride a bike, with a small name over them, and over that what they say. Nobody can push anybody: they are only pictures here. */
import { Euler, MathUtils, Sphere, Vector3, type Object3D, type PerspectiveCamera, type Scene } from 'three'
import { FIT, type BikeKind } from '../person/bike-feel'
import { createBikeLook } from '../person/bike-look'
import { createRider } from '../person/bike-rider'
import { bikeShapes } from '../person/bike-shape'
import { createFigure, type Figure } from '../person/figure'
import { createDriver } from '../person/jeep-driver'
import { createLook, type JeepShapes } from '../person/jeep-look'
import type { Physics } from '../person/physics'
import type { Ground, Look } from '../world/parts'
import { HANDHELD } from '../visit/device'
import { colourOf, createBodies } from './bodies'
import { createBubble, type Bubble } from './bubble'
import type { Seen, Track } from './follow'
import { clear, stack, stays, type Box } from './lines'
import { TAG, createTag } from './tag'
import type { Parked } from './talk'

/** Somebody who is near, or a friend wherever they are. `said`: the newest words, and when they came. */
export interface Friend { id: number; name: string; parked: Parked | null; colour: number; friend: boolean; track: Track; said: { text: string; at: number; end: boolean } | null }
/** The visitor: where the feet are, how high the head is over them, and what one says oneself. */
export interface Me { place: Vector3; up: number; words: string | null }
export interface Spot { id: number; x: number; y: number; z: number; heading: number; colour: string }
/** Metres: up to where bodies are drawn, throw shadows, and are moved with all care. The name is seen farther, and the one of a friend as far as the list goes. */
const DRAWN = 900, SHADOW = 60, CARE = 70, NAMED = 1200, FRIEND = 3300, /* a jeep that was left alone, when its driver is not near */ LEFT = 250
/** So many of them have a body, by the quality of the picture: the nearest ones. Of the others one sees the name. */
const MOST = HANDHELD ? [3, 5, 6] : [5, 9, 14]
/** So many can be read at the same time: the nearest ones. And points of the screen that belong to the map and the buttons, at the top and at both sides. */
const TALK = HANDHELD ? 4 : 7, TOP = { hint: 62, free: 10 }, AWAY = HANDHELD ? 118 : 8, LOW = 56
/** Seconds after which a body that nobody sees is taken out of the memory. */
const IDLE = 15
export const nameFor = (f: { name: string; friend: boolean }): string => f.name || (f.friend ? 'Friend' : 'Visitor')

/** Something that grows in and shrinks away. */
interface Part { thing: Object3D; size: number; ready: boolean; idle: number }
interface Body {
  place: Vector3; jumps: number; tag: ReturnType<typeof createTag>; bubble: Bubble | null; /** It is one of the nearest. */ full: boolean; far: number; /** How much of the name one sees: none of it when it would lie over a nearer one. */ name: number
  walk: (Part & { figure: Figure }) | null
  jeep: (Part & { look: ReturnType<typeof createLook>; driver: ReturnType<typeof createDriver>; wheel: number }) | null
  bike: (Part & { look: ReturnType<typeof createBikeLook>; rider: ReturnType<typeof createRider>; kind: BikeKind | null; foot: number }) | null
}

export function createOthers({ scene, look, ground, physics, calm, people, level, shapes, prepare }: { scene: Scene; look: Look; ground: Ground; physics: Physics; calm: boolean; people: () => Friend[]; /** The quality of the picture, 0 .. 2. */ level: () => number; /** Of the visitor's own jeep. */ shapes: JeepShapes; /** Lets the graphics card get ready, so that nothing stops when somebody comes. */ prepare: (thing: Object3D) => Promise<unknown> }) {
  const bodies = createBodies(), all = new Map<number, Body>(), bikes = new Map<BikeKind, ReturnType<typeof bikeShapes>>(), e = new Euler(0, 0, 0, 'YXZ'), v = new Vector3(), at = new Vector3(), head = new Vector3(); let spots: Spot[] = [], own: Bubble | null = null, /* one point of the screen, as a share of the distance */ point = 1
  const shapesOf = (k: BikeKind) => { if (!bikes.has(k)) bikes.set(k, bikeShapes(k)); return bikes.get(k)! }
  /** Only what the camera can see is drawn. The bones never go farther than this from the middle. */
  const bound = (f: Figure) => { f.mesh.frustumCulled = true; f.mesh.boundingSphere = new Sphere(new Vector3(0, 0.95, 0), 1.7); return f }
  const part = <T extends object>(thing: Object3D, more: T, wait: Promise<unknown> = Promise.resolve()): Part & T => { const p = { thing, size: 0, ready: false, idle: 0, ...more }; thing.visible = false; void wait.then(() => prepare(thing)).catch(() => {}).then(() => { p.ready = true }); return p }
  const bodyOf = (f: Friend): Body => {
    let b = all.get(f.id); if (!b) { b = { place: new Vector3(), jumps: -1, tag: createTag(), bubble: null, full: false, far: Infinity, name: 1, walk: null, jeep: null, bike: null }; scene.add(b.tag.sprite); all.set(f.id, b) } return b
  }
  const walkOf = (colour: number, b: Body) => { if (!b.walk) { const body = bodies.of(colour), figure = bound(createFigure(body)); scene.add(figure.group); b.walk = part(figure.group, { figure }, body.ready); b.jumps = -1 } return b.walk }
  const jeepOf = (colour: number, b: Body) => { if (!b.jeep) { const l = createLook(scene, look, shapes), driver = createDriver(l.driver, bodies.of(colour)); bound(driver.figure); b.jeep = part(l.group, { look: l, driver, wheel: 0 }) } return b.jeep }
  const bikeOf = (colour: number, b: Body) => { if (!b.bike) { const l = createBikeLook(scene, look, shapesOf), rider = createRider(l.rider, bodies.of(colour)); bound(rider.figure); l.paint.set(colourOf(colour)); b.bike = part(l.group, { look: l, rider, kind: null as BikeKind | null, foot: 1 }) } return b.bike }
  function grow(p: Part | null, on: boolean, dt: number): boolean {
    if (!p) return false; on &&= p.ready; p.idle = on ? 0 : p.idle + dt; p.size = calm ? +on : Math.min(1, Math.max(0, p.size + (on ? dt / 0.35 : -dt / 0.2))); const k = p.size * p.size * (3 - 2 * p.size)
    p.thing.visible = p.size > 0.02; p.thing.scale.setScalar(Math.max(k, 0.02)); return p.thing.visible
  }
  const shade = (thing: Object3D, on: boolean) => { if (thing.userData.shade === on) return; thing.userData.shade = on; thing.traverse((o) => { o.castShadow = on }) }
  const freeWalk = (b: Body) => { b.walk?.figure.dispose(); b.walk = null }, freeJeep = (b: Body) => { b.jeep?.driver.dispose(); b.jeep?.look.dispose(); b.jeep = null }, freeBike = (b: Body) => { b.bike?.rider.dispose(); b.bike?.look.dispose(); b.bike = null }
  const old = (p: Part | null) => !!p && p.ready && p.idle > IDLE
  function free(b: Body): void { b.tag.dispose(); b.bubble?.dispose(); freeWalk(b); freeJeep(b); freeBike(b) }
  /** The nearest ones get a body. Who has one counts as a little nearer, so that two do not take turns. */
  function choose(list: Friend[]): void { const most = MOST[MathUtils.clamp(level(), 0, 2)], near = list.map((f) => all.get(f.id)!).filter((b) => b.far < DRAWN).sort((a, b) => a.far * (a.full ? 0.8 : 1) - b.far * (b.full ? 0.8 : 1)).slice(0, most); for (const b of all.values()) b.full = near.includes(b) }

  function one(f: Friend, b: Body, s: Seen | null, dt: number, camera: PerspectiveCamera): Spot | null {
    const { zero, side } = ground.frame, here = !!s && s.what !== 'nowhere', what = here ? s.what : 'nowhere', p = b.place
    if (here) p.set((s.x - zero.x) * side, s.high, (s.y - zero.y) * side)
    const far = here ? camera.position.distanceTo(p) : Infinity, near = b.full && far < DRAWN, care = far < CARE, forward = here ? s.vx * Math.sin(s.heading) - s.vz * Math.cos(s.heading) : 0, ease = (k: number) => 1 - Math.exp(-dt * k)

    b.far = far; if (what === 'walks' && near) {
      const w = walkOf(f.colour, b), floor = care ? (x: number, z: number) => { const y = physics.under(x, p.y + 0.6, z)?.y; return y !== undefined && Math.abs(y - p.y) < 0.8 ? y : p.y } : () => p.y
      // The land can be a little higher or lower here than there, when one of the two has a newer piece of it.
      if (care && s!.grounded) p.y = floor(p.x, p.z)
      const moves = { place: p, heading: s!.heading, vx: s!.vx, vz: s!.vz, grounded: s!.grounded, up: 0, look: s!.look, deep: s!.deep, lies: s!.lies, floor }
      if (b.jumps !== s!.jumps || !w.thing.visible) w.figure.reset(moves); w.figure.update(moves, dt); shade(w.thing, far < SHADOW)
    }
    if (here) b.jumps = s.jumps
    grow(b.walk, what === 'walks' && near, dt)

    // The jeep that somebody drives, or the place where they left it.
    const drives = what === 'jeep', left = drives ? null : f.parked
    if (drives || left) {
      if (left) v.set((left[0] - zero.x) * side, left[2], (left[1] - zero.y) * side); else v.copy(p)
      const away = camera.position.distanceTo(v), seen = away < DRAWN && (b.full || (!!left && away < LEFT)); if (seen) {
        const j = jeepOf(f.colour, b), l = j.look, night = look.night.value, bar = drives ? s!.bar : 0, roll = drives ? forward * dt : 0; l.group.position.copy(v); l.group.quaternion.setFromEuler(e.set(drives ? s!.pitch : 0, -(left ? left[3] : s!.heading), drives ? s!.roll : 0))
        j.wheel += (bar * 2.6 - j.wheel) * ease(14); l.wheels([{ turn: bar, up: 0 }, { turn: bar, up: 0 }, { turn: 0, up: 0 }, { turn: 0, up: 0 }], [roll, roll, roll, roll], j.wheel)
        const on = drives && s!.lights ? 1 : 0; l.lamps.x += (on - l.lamps.x) * ease(20); l.lamps.y += ((drives && s!.brakes ? 1 : on * 0.32) - l.lamps.y) * ease(24); l.lamps.w = on * night
        l.driver.visible = drives; if (drives && care) j.driver.update(j.wheel); shade(l.group, away < SHADOW * 1.5)
      }
      grow(b.jeep, seen, dt)
    } else grow(b.jeep, false, dt)

    const rides = what === 'bicycle' || what === 'motorbike'
    if (rides && near) {
      const k = bikeOf(f.colour, b), l = k.look, fit = FIT[what as BikeKind], fast = Math.abs(forward), on = s!.lights ? 1 : 0; if (k.kind !== what) { k.kind = what as BikeKind; l.wear(k.kind, null); k.rider.sit(fit) }
      k.foot += ((fast < 0.7 ? 1 : 0) - k.foot) * ease(7); l.group.position.copy(p); l.group.quaternion.setFromEuler(e.set(s!.pitch, -s!.heading, s!.roll + k.foot * 0.055)); l.move(forward * dt, s!.bar, what === 'bicycle' && fast > 0.7)
      l.lamps.x += (on - l.lamps.x) * ease(20); l.lamps.y += ((s!.brakes ? 1 : on * 0.32) - l.lamps.y) * ease(24); l.lamps.w = on * look.night.value; shade(l.group, far < SHADOW); if (care) k.rider.ride({ kind: k.kind, fit, bar: s!.bar, lean: -s!.roll, foot: k.foot, trod: l.trod, fast })
    }
    grow(b.bike, rides && near, dt)

    if (old(b.walk)) freeWalk(b); if (old(b.jeep)) freeJeep(b); if (old(b.bike)) freeBike(b)

    const t = b.tag.sprite; t.visible = here && far < (f.friend ? FRIEND : NAMED) && far > 1.2
    if (t.visible) { b.tag.write(`${nameFor(f)}${s!.away ? ' (away)' : ''}`, colourOf(f.colour)); t.position.set(p.x, p.y + (drives ? 2.15 : s!.lies ? 0.95 : 1.98), p.z); t.material.opacity = s!.away ? 0.5 : far < 40 ? 0.95 : 0.65; b.tag.size(TAG * (far < 60 ? 1 : 0.85) * point) }
    return here ? { id: f.id, x: p.x, y: p.y, z: p.z, heading: s.heading, colour: colourOf(f.colour) } : null
  }
  interface Said { bubble: Bubble; head: Vector3; /** Points between the head and the words: the name stands there. */ over: number; far: number }
  /** All that is being said, so that one can read each of it: the nearest stands where it belongs, and the others beside it. One's own words give way to those of the others. */
  function talk(list: Friend[], me: Me | null, camera: PerspectiveCamera, dt: number, now: number, top: number, wide: number, high: number): Box[] {
    const said: Said[] = []
    for (const f of list) {
      const b = all.get(f.id)!, on = !!f.said && b.far < DRAWN && now - f.said.at < stays(f.said.text) * 1000; if (on && !b.bubble) { b.bubble = createBubble(colourOf(f.colour)); scene.add(b.bubble.sprite) } if (!b.bubble) continue
      if (on) b.bubble.write(f.said!.text); if (!b.bubble.fade(on, dt, calm)) { b.bubble.dispose(); b.bubble = null; continue }
      said.push({ bubble: b.bubble, head: b.tag.sprite.position, over: TAG + 4, far: b.far })
    }
    // One's own words, so that one sees what the others read.
    if (me?.words) { if (!own) { own = createBubble(null); scene.add(own.sprite) } own.write(me.words) }
    if (own && !own.fade(!!me?.words, dt, calm)) { own.dispose(); own = null } if (own && !me) own.sprite.visible = false; if (own && me) said.push({ bubble: own, head: head.set(me.place.x, me.place.y + me.up, me.place.z), over: 4, far: DRAWN })
    const seen = said.filter((s) => { at.copy(s.head).project(camera); const on = at.z < 1 && Math.abs(at.x) < 1.15 && Math.abs(at.y) < 1.5; if (!on) s.bubble.sprite.visible = false; return on }).sort((a, b) => a.far - b.far).filter((s, i) => i < TALK || ((s.bubble.sprite.visible = false), false)), ease = calm ? 1 : 1 - Math.exp(-dt * 12)
    const boxes = seen.map((s) => { const k = s.far < 40 || s.bubble === own ? 1 : 0.85; at.copy(s.head).project(camera); return { x: (at.x * 0.5 + 0.5) * wide, y: (at.y * 0.5 + 0.5) * high + s.over, w: s.bubble.w * k, h: s.bubble.h * k, hidden: !s.bubble.free, ...(s.bubble.sprite.userData.placed && { was: s.bubble }) } }), stand: Box[] = []
    stack(boxes, { left: AWAY, right: wide - AWAY, low: 8, high: high - top }).forEach((place, i) => {
      // One's own words always stand somewhere, so that one sees what the others read: if not over the head, then below in the middle.
      const { bubble: b, over, far } = seen[i], { w, h, x, y } = boxes[i], m = place ?? (b === own ? { x: wide / 2 - x, y: LOW - y } : null), sp = b.sprite, k = sp.userData.placed ? ease : 1, soft = b.share > 0.02 ? k : 1; sp.userData.placed = !!m; b.free = !!place; if (m) { b.x += (m.x - b.x) * soft; b.y += (m.y - b.y) * soft; stand.push({ x: x + m.x, y: y + m.y, w, h }) }
      // With no place for it, it goes: words over each other can nobody read.
      b.share += (+!!m - b.share) * k; sp.material.opacity *= b.share; sp.visible = b.share > 0.02
      sp.position.copy(seen[i].head); sp.scale.set(w * b.grown * point, h * b.grown * point, 1); sp.center.set(0.5 - b.x / (w * b.grown), -(over + b.y) / (h * b.grown)); sp.renderOrder = 30 - Math.min(Math.max(far, 0), DRAWN) / 50
    }); return stand
  }
  /** In a crowd the names would lie over each other: then the one of who speaks stays, and the nearest ones. */
  function names(words: Box[], camera: PerspectiveCamera, dt: number, wide: number, high: number): void {
    const seen = [...all.values()].filter((b) => b.tag.sprite.visible && at.copy(b.tag.sprite.position).project(camera).z < 1).sort((a, b) => a.far * (a.bubble ? 0.01 : 1) - b.far * (b.bubble ? 0.01 : 1))
    const free = clear(seen.map((b) => { const t = b.tag.sprite; at.copy(t.position).project(camera); return { x: (at.x * 0.5 + 0.5) * wide, y: (at.y * 0.5 + 0.5) * high, w: t.scale.x / point, h: t.scale.y / point, hidden: b.name < 0.5 } }), words)
    seen.forEach((b, i) => { b.name += (+free[i] - b.name) * (calm ? 1 : 1 - Math.exp(-dt * 9)); b.tag.sprite.material.opacity *= b.name; if (b.name < 0.02) b.tag.sprite.visible = false })
  }
  // When zero moves, only the feet have to know: everything else is counted from the map anew in each frame.
  const off = ground.onShift((x, z) => { for (const b of all.values()) b.walk?.figure.shift(x, z) })
  return {
    /** In every frame. `now`: milliseconds, by the same clock as the tracks. `me`: null while one looks through the eyes, for then there is no head. `hint`: the page has a line at the top, where no words should stand. */
    update(camera: PerspectiveCamera, dt: number, now: number, me: Me | null, hint: boolean, wide = innerWidth, high = innerHeight) {
      const list = people(), there = new Set(list.map((f) => f.id)); spots = []; point = (2 * Math.tan(MathUtils.degToRad(camera.getEffectiveFOV()) / 2)) / high
      for (const [id, b] of all) if (!there.has(id)) { free(b); all.delete(id) }
      for (const f of list) bodyOf(f); choose(list)
      for (const f of list) { const s = one(f, bodyOf(f), f.track.at(now, ground.frame.side), dt, camera); if (s) spots.push(s) }
      names(talk(list, me, camera, dt, now, hint ? TOP.hint : TOP.free, wide, high), camera, dt, wide, high)
    },
    /** Where they are now, for the map and for going to them. */
    spots: () => spots,
    dispose() { off(); for (const b of all.values()) free(b); all.clear(); own?.dispose(); own = null; bodies.dispose(); for (const s of bikes.values()) for (const g of [s.body, s.front, s.wheel, s.crank]) g?.dispose() },
  }
}
export type Others = ReturnType<typeof createOthers>
