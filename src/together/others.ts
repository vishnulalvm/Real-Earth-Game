/** The people who are near, as one sees them in the world: they walk, drive the jeep or ride a bike, with a small name over them, or in its place what they say. Who rides along sits on the vehicle of the driver. Nobody can push anybody: they are only pictures here. */
import { Euler, MathUtils, Sphere, Vector3, type Material, type Mesh, type Object3D, type PerspectiveCamera, type Scene } from 'three'
import type { Dressed } from '../person/avatar'
import type { Car as Traffic, Person } from '../assets/creature'
import { flies, type DriveLife } from '../assets/life'
import { feelOf, fitOf, type BikeKind, type Fit } from '../person/bike-feel'
import { createBikeLook } from '../person/bike-look'
import { createRider } from '../person/bike-rider'
import { bikeShapes } from '../person/bike-shape'
import { createGuest, type Guest } from '../person/guest'
import { createFigure, type Body as Clothes, type Figure } from '../person/figure'
import { numberOf } from '../person/gestures'
import { createDriver } from '../person/jeep-driver'
import { createLook, type JeepShapes } from '../person/jeep-look'
import type { Car } from '../person/passenger'
import type { Physics } from '../person/physics'
import { NAME_UP, seatsOf, type Seat } from '../person/seats'
import { SEAT } from '../person/jeep-feel'
import type { Passing } from '../sound/sound'
import type { Ground, Look } from '../world/parts'
import { HANDHELD } from '../visit/device'
import { colourOf, createBodies } from './bodies'
import { createBubble, type Bubble } from './bubble'
import type { Seen, Track } from './follow'
import { clear, stack, stays, type Box } from './lines'
import type { Real } from './real'
import { TAG, createTag } from './tag'
import type { Parked, Ride } from './talk'
import type { Has } from './wire'

/** Somebody who is near, or a friend wherever they are. `said`: the newest words, and when they came. */
export interface Friend { id: number; name: string; parked: Parked | null; colour: number; friend: boolean; track: Track; said: { text: string; at: number; end: boolean } | null; /** The code of how they look, see avatar.ts. */ look?: string | null; /** They ride along with somebody. */ ride?: Ride | null; /** What they drive, and what they have in the hand. */ drives?: Has | null; holds?: Has | null }
/** The visitor: where the feet are, how high the head is over them, and what one says oneself. */
export interface Me { place: Vector3; up: number; words: string | null }
/** Somebody beside whom one stands drives something with a free seat. `far`: metres from its side. */
export interface Offer { id: number; name: string; bike: boolean; far: number }
export interface Spot { id: number; x: number; y: number; z: number; heading: number; colour: string }
/** Metres: up to where bodies are drawn, throw shadows, and are moved with all care. The name is seen farther, and the one of a friend as far as the list goes. */
const DRAWN = 900, SHADOW = 60, CARE = 70, NAMED = 1200, FRIEND = 3300, /* a jeep that was left alone, when its driver is not near */ LEFT = 250
/** So near one has to stand to get in, and slower than this it has to be, in metres a second. Into a boat one gets from the shore. `SKIN`: a little nearer than what stands there for everybody, so that the seat goes first. */
const BESIDE = 3, ASHORE = 6, SLOW = 2.5, SKIN = 0.25
/** Metres within which the real files are fetched, and seconds after which one does not wait for them any more. */
const REAL = 300, AIMED = 120, WAITS = 6
/** Milliseconds that a spot stays empty after somebody has put the thing away: until this page knows where it stands now. */
const LATER = 3000
/** They lean into a bend, and a foot is down when they stand. All else holds itself. */
const small = (k: BikeKind) => k === 'bicycle' || k === 'motorbike'
/** So many of them have a body, by the quality of the picture: the nearest ones. Of the others one sees the name. */
const MOST = HANDHELD ? [3, 5, 6] : [5, 9, 14]
/** So many can be read at the same time: the nearest ones. And points of the screen that belong to the map and the buttons, at the top and at both sides. */
const TALK = HANDHELD ? 4 : 7, TOP = { hint: 62, free: 10 }, AWAY = HANDHELD ? 118 : 8, LOW = 56
/** Seconds after which a body that nobody sees is taken out of the memory. */
const IDLE = 15
const SITS = numberOf('sit')
export const nameFor = (f: { name: string; friend: boolean }): string => f.name || (f.friend ? 'Friend' : 'Visitor')

/** Something that grows in and shrinks away. */
interface Part { thing: Object3D; size: number; ready: boolean; idle: number }
interface Body {
  place: Vector3; jumps: number; tag: ReturnType<typeof createTag>; bubble: Bubble | null; /** It is one of the nearest. */ full: boolean; far: number; /** How much of the name one sees: none of it when it would lie over a nearer one. */ name: number
  /** What they wear, and the code it has. */
  clothes: Clothes | null; code: string | null
  walk: (Part & { figure: Figure; /** What is in the hand: which one it is, and the file. */ held: string; gun: Real | null }) | null
  jeep: (Part & { look: ReturnType<typeof createLook>; driver: ReturnType<typeof createDriver>; wheel: number }) | null
  /** What is ridden or driven, but for the jeep. `key`: which one. `real`: its file, when it is there. `waits`: it is on its way, for so many seconds. */
  bike: (Part & { look: ReturnType<typeof createBikeLook>; rider: ReturnType<typeof createRider>; kind: BikeKind; drive: DriveLife | null; fit: Fit; rise: number; foot: number; key: string; asked: boolean; real: Real | null; waits: number }) | null
  /** On a seat of somebody. */
  sits: (Part & { guest: Guest }) | null
  /** They drive something. And what it is, as long as one sees it. */
  drives: boolean; car: Car | null
}

export function createOthers({ scene, look, ground, physics, calm, people, level, shapes, prepare, model = () => Promise.resolve(null), mine = () => null, dressed = () => Promise.resolve(null) }: { scene: Scene; look: Look; ground: Ground; physics: Physics; calm: boolean; people: () => Friend[]; /** The quality of the picture, 0 .. 2. */ level: () => number; /** Of the visitor's own jeep. */ shapes: JeepShapes; /** Lets the graphics card get ready, so that nothing stops when somebody comes. */ prepare: (thing: Object3D) => Promise<unknown>; /** The real file of what somebody drives or holds, one copy to draw: see real.ts. null: it cannot be had, then one sees something like it. */ model?: (thing: string, rev: number) => Promise<Real | null>; /** What the visitor drives, for who rides with them. */ mine?: () => Car | null; /** What belongs to the code of a look. null: it cannot be had, then one sees a plain person. */ dressed?: (code: string) => Promise<Dressed | null> }) {
  /** Where the next one would sit: the server gives out the first free seat, and knows how many there are from the card. */
  const nextSeat = (f: Friend, car: Car): Seat | null => { const taken = people().map((o) => (o.ride?.with === f.id ? o.ride.seat : 0)), all = seatsOf(car.kind, car.drive), i = all.findIndex((_, n) => !taken.includes(n + 1)); return i < 0 || (f.track.last?.what === 'drives' && i >= (f.drives?.seats ?? 0)) ? null : all[i] }
  const bodies = createBodies(dressed), all = new Map<number, Body>(), bikes = new Map<BikeKind, ReturnType<typeof bikeShapes>>(), e = new Euler(0, 0, 0, 'YXZ'), v = new Vector3(), at = new Vector3(), head = new Vector3(); const lately = new Map<string, number>(); let clock = 0, spots: Spot[] = [], own: Bubble | null = null, /* one point of the screen, as a share of the distance */ point = 1
  /** For the animals: who walks and what drives here. The same objects in each picture, so that nothing is thrown away. */
  const busy = { people: [] as Person[], cars: [] as Traffic[] }, walkers: Person[] = [], traffic: Traffic[] = []; let walking = 0, driving = 0
  const walker = (p: Vector3, speed: number) => { const o = (busy.people[walking] = walkers[walking] ??= { x: 0, y: 0, z: 0, speed: 0 }); walking++; o.x = p.x; o.y = p.y; o.z = p.z; o.speed = speed }
  /** What others drive now, for the ears. Always the same objects. */
  const heard: Passing[] = [], motors: Passing[] = []; let runs = 0, /* with whom the visitor rides: that one is under them */ inside: number | null = null
  const motor = (key: number, kind: Passing['kind'], p: Vector3, speed: number) => { const o = (heard[runs] = motors[runs] ??= { key: 0, kind: 'jeep', x: 0, y: 0, z: 0, speed: 0 }); runs++; o.key = key; o.kind = kind; o.x = p.x; o.y = p.y; o.z = p.z; o.speed = speed }
  /** `ahead`: so far the middle of it lies before its place. */
  const drover = (p: Vector3, heading: number, speed: number, wide: number, long: number, ahead = 0) => { const o = (busy.cars[driving] = traffic[driving] ??= { x: 0, z: 0, heading: 0, speed: 0, wide: 1, long: 1 }); driving++; o.x = p.x + Math.sin(heading) * ahead; o.z = p.z - Math.cos(heading) * ahead; o.heading = heading; o.speed = speed; o.wide = wide; o.long = long }
  const shapesOf = (k: BikeKind) => { if (!bikes.has(k)) bikes.set(k, bikeShapes(k)); return bikes.get(k)! }
  /** Only what the camera can see is drawn. The bones never go farther than this from the middle. */
  const bound = (f: Figure) => { f.mesh.frustumCulled = true; f.mesh.boundingSphere = new Sphere(new Vector3(0, 0.95, 0), 1.7); return f }
  const part = <T extends object>(thing: Object3D, more: T, wait: Promise<unknown> = Promise.resolve()): Part & T => { const p = { thing, size: 0, ready: false, idle: 0, ...more }; thing.visible = false; void wait.then(() => prepare(thing)).catch(() => {}).then(() => { p.ready = true }); return p }
  const bodyOf = (f: Friend): Body => {
    let b = all.get(f.id); if (!b) { b = { place: new Vector3(), jumps: -1, tag: createTag(), bubble: null, full: false, far: Infinity, name: 1, clothes: null, code: null, walk: null, jeep: null, bike: null, sits: null, drives: false, car: null }; scene.add(b.tag.sprite); all.set(f.id, b) } return b
  }
  /** The clothes of somebody. When they put on others while they are here, the old ones stay until the new ones are there. */
  const clothesOf = (f: Friend, b: Body): Clothes => {
    const code = f.look ?? null, old = b.clothes; if (old && b.code === code) return old
    const fresh = (b.clothes = bodies.of(code, f.colour)); b.code = code; if (old) void Promise.all([b.walk?.figure, b.jeep?.driver.figure, b.bike?.rider.figure, b.sits?.guest.figure].map((g) => g?.wear(fresh))).then(() => old.dispose()); return fresh
  }
  const walkOf = (f: Friend, b: Body) => { const c = clothesOf(f, b); if (!b.walk) { const figure = bound(createFigure(c)); scene.add(figure.group); b.walk = part(figure.group, { figure, held: '', gun: null as Real | null }, c.ready); b.jumps = -1 } return b.walk }
  const jeepOf = (f: Friend, b: Body) => { const c = clothesOf(f, b); if (!b.jeep) { const l = createLook(scene, look, shapes), driver = createDriver(l.driver, c); bound(driver.figure); b.jeep = part(l.group, { look: l, driver, wheel: 0 }) } return b.jeep }
  const bikeOf = (f: Friend, b: Body) => { const c = clothesOf(f, b); if (!b.bike) { const l = createBikeLook(scene, look, shapesOf), rider = createRider(l.rider, c); bound(rider.figure); l.paint.set(colourOf(f.colour)); b.bike = part(l.group, { look: l, rider, kind: 'motorbike' as BikeKind, drive: null as DriveLife | null, fit: fitOf('motorbike', null), rise: 0, foot: 1, key: '', asked: false, real: null as Real | null, waits: 0 }) } return b.bike }
  /** Shows the real file, or something like it in its place. One sits there as the driver does on their own page, see bike.ts. */
  function put(k: NonNullable<Body['bike']>, kind: BikeKind, real: Real | null): void {
    k.real?.thing.removeFromParent(); k.real?.free?.(); k.real = real; k.drive = real?.life?.is === 'drive' ? real.life : null; k.kind = k.drive?.kind ?? kind; const base = fitOf(k.kind, k.drive), on = k.drive ? null : real?.rider; let fit = base; k.rise = 0
    if (on && (small(k.kind) || on.hands)) { const by = (k.rise = on.seat + 0.095 - base.hips[1]); fit = { ...base, hips: [base.hips[0], base.hips[1] + by, base.hips[2]], hand: on.hands ? [on.hands[0], on.hands[1], on.hands[2] + 0.015] : [base.hand[0], base.hand[1] + by, base.hand[2]], foot: on.feet ? [on.feet[0], on.feet[1] + 0.095, on.feet[2]] : [base.foot[0], Math.max(base.foot[1] + by, 0.2), base.foot[2]] } }
    k.fit = fit; k.look.wear(k.kind, real?.thing ?? null, k.drive); k.rider.sit(fit); k.look.group.userData.shade = undefined
  }
  function vehicle(k: NonNullable<Body['bike']>, kind: BikeKind, has: Has | null, far: number, dt: number): void {
    const key = has ? `${kind} ${has.thing} ${has.rev}` : kind; if (k.key !== key) { k.key = key; k.asked = false; k.waits = 0; put(k, kind, null) } if (k.waits) k.waits += dt
    if (k.asked || !has?.thing || far > REAL) return; k.asked = true; k.waits = 0.001
    void model(has.thing, has.rev).then(async (m) => { if (m) await prepare(m.thing).catch(() => {}); if (k.key !== key) return m?.free?.(); k.waits = 0; if (m) put(k, kind, m) }).catch(() => { if (k.key === key) k.waits = 0 })
  }
  /** What they have in the hand. */
  function arm(w: NonNullable<Body['walk']>, has: Has | null, far: number): void {
    const key = has?.thing && !has.bag ? `${has.thing} ${has.rev}` : ''; if (key === w.held || (key && far > AIMED)) return; w.held = key; w.figure.hold(null); w.gun?.free?.(); w.gun = null; if (!key) return
    void model(has!.thing!, has!.rev).then(async (m) => { if (m) await prepare(m.thing).catch(() => {}); if (!m || w.held !== key || m.life?.is !== 'gun') return m?.free?.(); w.gun = m; w.figure.hold({ thing: m.thing, life: m.life }); w.thing.userData.shade = undefined }).catch(() => {})
  }
  const guestOf = (f: Friend, b: Body) => { const c = clothesOf(f, b); if (!b.sits) { const guest = createGuest(c); bound(guest.figure); b.sits = part(guest.slot, { guest }, c.ready) } return b.sits }
  function grow(p: Part | null, on: boolean, dt: number): boolean {
    if (!p) return false; on &&= p.ready; p.idle = on ? 0 : p.idle + dt; p.size = calm ? +on : Math.min(1, Math.max(0, p.size + (on ? dt / 0.35 : -dt / 0.2))); const k = p.size * p.size * (3 - 2 * p.size)
    p.thing.visible = p.size > 0.02; p.thing.scale.setScalar(Math.max(k, 0.02)); return p.thing.visible
  }
  const shade = (thing: Object3D, on: boolean) => { if (thing.userData.shade === on) return; thing.userData.shade = on; thing.traverse((o) => { const m = (o as Mesh).material as Material | undefined; /* glass lets the sun through */ o.castShadow = on && !(m && !Array.isArray(m) && m.transparent) }) }
  const freeWalk = (b: Body) => { if (b.walk) { b.walk.held = ' '; b.walk.figure.hold(null); b.walk.gun?.free?.() } b.walk?.figure.dispose(); b.walk = null }, freeJeep = (b: Body) => { b.jeep?.driver.dispose(); b.jeep?.look.dispose(); b.jeep = null }, freeBike = (b: Body) => { if (b.bike) { b.bike.key = ' '; b.bike.real?.thing.removeFromParent(); b.bike.real?.free?.() } b.bike?.rider.dispose(); b.bike?.look.dispose(); b.bike = null }, freeSits = (b: Body) => { b.sits?.guest.dispose(); b.sits = null }
  const old = (p: Part | null) => !!p && p.ready && p.idle > IDLE
  function free(b: Body): void { b.tag.dispose(); b.bubble?.dispose(); freeWalk(b); freeJeep(b); freeBike(b); freeSits(b); b.clothes?.dispose(); b.clothes = null }
  /** The nearest ones get a body. Who has one counts as a little nearer, so that two do not take turns. So does who drives, for a jeep is large and others may want to get in. And the one with whom the visitor rides comes first. */
  function choose(list: Friend[], driver: number | null): void { const most = MOST[MathUtils.clamp(level(), 0, 2)], first = driver === null ? undefined : all.get(driver), count = (b: Body) => (b === first ? -1 : b.far * (b.full ? 0.8 : 1) * (b.car || b.drives ? 0.6 : 1)), near = list.map((f) => all.get(f.id)!).filter((b) => b.far < DRAWN).sort((a, b) => count(a) - count(b)).slice(0, most); for (const b of all.values()) b.full = near.includes(b) }

  function one(f: Friend, b: Body, s: Seen | null, dt: number, camera: PerspectiveCamera): Spot | null {
    const { zero, side } = ground.frame, here = !!s && s.what !== 'nowhere', what = !here ? 'nowhere' : f.ride ? 'rides' : s.what, p = b.place
    if (here) p.set((s.x - zero.x) * side, s.high, (s.y - zero.y) * side)
    // Who rides along is where the seat is. Who drives was looked at before them, in each picture.
    const car = what !== 'rides' || !f.ride ? null : f.ride.with === 'you' ? mine() : f.ride.with === null ? null : all.get(f.ride.with)?.car ?? null, seat = car ? seatsOf(car.kind, car.drive)[f.ride!.seat - 1] : undefined
    if (car && seat) { car.group.updateWorldMatrix(true, false); p.set(seat.at[0], seat.at[1] + car.rise, seat.at[2]).applyMatrix4(car.group.matrixWorld) }
    const far = here ? camera.position.distanceTo(p) : Infinity, near = b.full && far < DRAWN, care = far < CARE, forward = here ? s.vx * Math.sin(s.heading) - s.vz * Math.cos(s.heading) : 0, ease = (k: number) => 1 - Math.exp(-dt * k)

    b.far = far; if (what === 'walks' && far < DRAWN) walker(p, Math.hypot(s!.vx, s!.vz)); if (what === 'walks' && near) {
      const w = walkOf(f, b), floor = care ? (x: number, z: number) => { const y = physics.under(x, p.y + 0.6, z)?.y; return y !== undefined && Math.abs(y - p.y) < 0.8 ? y : p.y } : () => p.y
      // The land can be a little higher or lower here than there, when one of the two has a newer piece of it.
      if (care && s!.grounded) p.y = floor(p.x, p.z)
      const moves = { place: p, heading: s!.heading, vx: s!.vx, vz: s!.vz, grounded: s!.grounded, up: 0, look: s!.look, deep: s!.deep, lies: s!.lies, does: s!.does, /* between two places it is the number that is mixed */ aims: s!.aims === undefined ? undefined : s!.pitch, floor }; arm(w, f.holds ?? null, far)
      if (b.jumps !== s!.jumps || !w.thing.visible) w.figure.reset(moves); w.figure.update(moves, dt); shade(w.thing, far < SHADOW)
    }
    if (here) b.jumps = s.jumps
    grow(b.walk, what === 'walks' && near, dt)

    // The jeep that somebody drives, or the place where they left it.
    const drives = what === 'jeep', left = drives ? null : f.parked
    if (drives || left) {
      if (left) v.set((left[0] - zero.x) * side, left[2], (left[1] - zero.y) * side); else v.copy(p)
      const away = camera.position.distanceTo(v), seen = away < DRAWN && (b.full || (!!left && away < LEFT)); if (away < DRAWN) drover(v, left ? left[3] : s!.heading, drives ? forward : 0, 1, 2.2); if (seen) {
        const j = jeepOf(f, b), l = j.look, night = look.night.value, bar = drives ? s!.bar : 0, roll = drives ? forward * dt : 0; l.group.position.copy(v); l.group.quaternion.setFromEuler(e.set(drives ? s!.pitch : 0, -(left ? left[3] : s!.heading), drives ? s!.roll : 0))
        j.wheel += (bar * 2.6 - j.wheel) * ease(14); l.wheels([{ turn: bar, up: 0 }, { turn: bar, up: 0 }, { turn: 0, up: 0 }, { turn: 0, up: 0 }], [roll, roll, roll, roll], j.wheel)
        const on = drives && s!.lights ? 1 : 0; l.lamps.x += (on - l.lamps.x) * ease(20); l.lamps.y += ((drives && s!.brakes ? 1 : on * 0.32) - l.lamps.y) * ease(24); l.lamps.w = on * night
        l.driver.visible = drives; if (drives && care) j.driver.update(j.wheel); shade(l.group, away < SHADOW * 1.5)
      }
      grow(b.jeep, seen, dt)
    } else grow(b.jeep, false, dt)

    // The card says more about it. One that says something else is from before, or from a moment later.
    const plain = what === 'bicycle' || what === 'motorbike' || what === 'bus' ? what : null, has = f.drives && f.drives.kind !== 'gun' && (what === 'drives' || f.drives.kind === plain) ? f.drives : null, kind = plain ?? (what === 'drives' && has ? (has.kind as BikeKind) : null), rides = !!kind
    if (rides && near) {
      const k = bikeOf(f, b), l = k.look, fast = Math.abs(forward), on = s!.lights ? 1 : 0; vehicle(k, kind, has, far, dt); const two = small(k.kind)
      k.foot += ((fast < 0.7 ? 1 : 0) - k.foot) * ease(7); l.group.position.copy(p); l.group.quaternion.setFromEuler(e.set(s!.pitch, -s!.heading, s!.roll + (two ? k.foot * 0.055 : 0))); l.move(forward * dt, s!.bar, k.kind === 'bicycle' && fast > 0.7); l.spin(dt)
      l.lamps.x += (on - l.lamps.x) * ease(20); l.lamps.y += ((s!.brakes ? 1 : on * 0.32) - l.lamps.y) * ease(24); l.lamps.w = on * look.night.value; k.real?.night?.(look.night.value); shade(l.group, far < SHADOW); if (care) k.rider.ride({ kind: k.kind, drive: k.drive, fit: k.fit, bar: s!.bar, lean: -s!.roll, foot: k.foot, trod: l.trod, fast })
    }
    grow(b.bike, rides && near, dt)
    b.drives = drives || rides; b.car = drives && b.jeep?.thing.visible ? { kind: 'jeep', drive: null, group: b.jeep.look.group, rise: 0, heading: s!.heading, speed: forward, lights: s!.lights } : rides && near && b.bike?.thing.visible ? { kind: b.bike.kind, drive: b.bike.drive, group: b.bike.look.group, rise: b.bike.rise, heading: s!.heading, speed: forward, lights: s!.lights } : null
    if ((drives || rides || what === 'drives') && far < DRAWN && !s!.away && f.id !== inside) motor(f.id, kind ?? 'jeep', p, forward)
    // Also when one sees only the name, or the card is not here yet. Then it counts like the jeep.
    if ((rides || what === 'drives') && far < DRAWN && !(flies(kind) && p.y - (ground.height(p.x, p.z) ?? p.y) > 4)) { const c = rides ? b.car : null, k = c && c.kind !== 'jeep' ? c.kind : kind, box = k ? feelOf(k, c?.drive ?? null).box : undefined; if (box) drover(p, s!.heading, forward, box.wide, (box.front + box.back) / 2, (box.front - box.back) / 2); else drover(p, s!.heading, forward, k ? 0.4 : 1, k ? 1 : 2.2) }

    const sits = !!car && !!seat && far < DRAWN; if (sits) { const g = guestOf(f, b); g.guest.sit(car!.group, seat, car!.rise); shade(g.thing, far < SHADOW); if (care) g.guest.update(s!.look - car!.heading - seat!.turn, dt) } else if (b.sits && !grow(b.sits, false, dt)) b.sits.guest.sit(null)
    if (sits) grow(b.sits, true, dt)

    if (old(b.walk)) freeWalk(b); if (old(b.jeep)) freeJeep(b); if (old(b.bike)) freeBike(b); if (old(b.sits)) freeSits(b); if (b.clothes && !b.walk && !b.jeep && !b.bike && !b.sits) { b.clothes.dispose(); b.clothes = null }

    const t = b.tag.sprite; t.visible = here && far < (f.friend ? FRIEND : NAMED) && far > 1.2
    if (t.visible) { b.tag.write(`${nameFor(f)}${s!.away ? ' (away)' : ''}`, colourOf(f.colour)); t.position.set(p.x, p.y + (seat ? NAME_UP : s!.lies ? 0.95 : s!.does === SITS ? 1.25 : rides ? 1.98 : 1.98 + ((b.walk?.figure.size ?? 1) - 1) * 1.74), p.z); t.material.opacity = s!.away ? 0.5 : far < 40 ? 0.95 : 0.65; /* over the one who drives, for somebody else may sit beside them */ if (drives && b.car) t.position.set(SEAT.x, SEAT.y + NAME_UP, SEAT.z).applyQuaternion(b.car.group.quaternion).add(p); /* so it is in a car or a bus */ if (rides && b.car && !small(b.bike!.kind)) { const [x, y, z] = b.bike!.fit.hips; t.position.set(x, y + NAME_UP, z).applyQuaternion(b.car.group.quaternion).add(p) } b.tag.size(TAG * (far < 60 ? 1 : 0.85) * point) }
    return here ? { id: f.id, x: p.x, y: p.y, z: p.z, heading: s.heading, colour: colourOf(f.colour) } : null
  }
  interface Said { bubble: Bubble; head: Vector3; /** Points between the head and the tail. */ over: number; far: number }
  /** All that is being said, so that one can read each of it: the nearest stands where it belongs, and the others beside it. One's own words give way to those of the others. */
  function talk(list: Friend[], me: Me | null, camera: PerspectiveCamera, dt: number, now: number, top: number, wide: number, high: number): Box[] {
    const said: Said[] = []
    for (const f of list) {
      const b = all.get(f.id)!, on = !!f.said && b.far < DRAWN && now - f.said.at < stays(f.said.text) * 1000; if (on && !b.bubble) { b.bubble = createBubble(false); scene.add(b.bubble.sprite) } if (!b.bubble) continue
      if (on) b.bubble.write(f.said!.text, nameFor(f), colourOf(f.colour)); if (!b.bubble.fade(on, dt, calm)) { b.bubble.dispose(); b.bubble = null; continue }
      said.push({ bubble: b.bubble, head: b.tag.sprite.position, over: 2, far: b.far })
    }
    // One's own words, so that one sees what the others read.
    if (me?.words) { if (!own) { own = createBubble(true); scene.add(own.sprite) } own.write(me.words) }
    if (own && !own.fade(!!me?.words, dt, calm)) { own.dispose(); own = null } if (own && !me) own.sprite.visible = false; if (own && me) said.push({ bubble: own, head: head.set(me.place.x, me.place.y + me.up, me.place.z), over: 4, far: DRAWN })
    const seen = said.filter((s) => { at.copy(s.head).project(camera); const on = at.z < 1 && Math.abs(at.x) < 1.15 && Math.abs(at.y) < 1.5; if (!on) s.bubble.sprite.visible = false; return on }).sort((a, b) => a.far - b.far).filter((s, i) => i < TALK || ((s.bubble.sprite.visible = false), false)), ease = calm ? 1 : 1 - Math.exp(-dt * 12)
    const boxes = seen.map((s) => { const k = s.far < 40 || s.bubble === own ? 1 : 0.85; at.copy(s.head).project(camera); return { x: (at.x * 0.5 + 0.5) * wide, y: (at.y * 0.5 + 0.5) * high + s.over, w: s.bubble.w * k, h: s.bubble.h * k, hidden: !s.bubble.free, ...(s.bubble.sprite.userData.placed && { was: s.bubble }) } }), stand: Box[] = []
    stack(boxes, { left: AWAY, right: wide - AWAY, low: 8, high: high - top }).forEach((place, i) => {
      // One's own words always stand somewhere, so that one sees what the others read: if not over the head, then below in the middle.
      const { bubble: b, over, far } = seen[i], { w, h, x, y } = boxes[i], m = place ?? (b === own ? { x: wide / 2 - x, y: LOW - y } : null), sp = b.sprite, k = sp.userData.placed ? ease : 1, soft = b.share > 0.02 ? k : 1; sp.userData.placed = !!m; b.free = !!place; if (m) { b.x += (m.x - b.x) * soft; b.y += (m.y - b.y) * soft; stand.push({ x: x + m.x, y: y + m.y, w, h }) }
      // With no place for it, it goes: words over each other can nobody read.
      b.point(); b.share += (+!!m - b.share) * k; sp.material.opacity *= b.share; sp.visible = b.share > 0.02
      sp.position.copy(seen[i].head); sp.scale.set(w * b.grown * point, h * b.grown * point, 1); sp.center.set(0.5 - b.x / (w * b.grown), -(over + b.y) / (h * b.grown)); sp.renderOrder = 30 - Math.min(Math.max(far, 0), DRAWN) / 50
    }); return stand
  }
  /** In a crowd the names would lie over each other: then the nearest ones stay. Who speaks has the name in the bubble. */
  function names(words: Box[], camera: PerspectiveCamera, dt: number, wide: number, high: number): void {
    const seen = [...all.values()].filter((b) => b.tag.sprite.visible && at.copy(b.tag.sprite.position).project(camera).z < 1).sort((a, b) => a.far - b.far), speaks = (b: Body) => !!b.bubble && b.bubble.free && b.bubble.sprite.visible
    const quiet = seen.filter((b) => !speaks(b)), free = clear(quiet.map((b) => { const t = b.tag.sprite; at.copy(t.position).project(camera); return { x: (at.x * 0.5 + 0.5) * wide, y: (at.y * 0.5 + 0.5) * high, w: t.scale.x / point, h: t.scale.y / point, hidden: b.name < 0.5 } }), words)
    seen.forEach((b) => { b.name += (+(free[quiet.indexOf(b)] ?? false) - b.name) * (calm ? 1 : 1 - Math.exp(-dt * 9)); b.tag.sprite.material.opacity *= b.name; if (b.name < 0.02) b.tag.sprite.visible = false })
  }
  // When zero moves, only the feet have to know: everything else is counted from the map anew in each frame.
  const off = ground.onShift((x, z) => { for (const b of all.values()) b.walk?.figure.shift(x, z); for (const o of busy.people) { o.x += x; o.z += z } for (const o of busy.cars) { o.x += x; o.z += z } })
  return {
    /** In every frame. `now`: milliseconds, by the same clock as the tracks. `me`: null while one looks through the eyes, for then there is no head. `hint`: the page has a line at the top, where no words should stand. */
    update(camera: PerspectiveCamera, dt: number, now: number, me: Me | null, hint: boolean, /** With whom the visitor rides, and what is done as soon as that vehicle has its place: the eyes go with it. */ ride: { with: number; done: (car: Car | null) => void } | null = null, wide = innerWidth, high = innerHeight) {
      clock = now; const list = people(), there = new Set(list.map((f) => f.id)); spots = []; walking = driving = runs = 0; inside = ride?.with ?? null; point = (2 * Math.tan(MathUtils.degToRad(camera.getEffectiveFOV()) / 2)) / high
      for (const [id, b] of all) if (!there.has(id)) { free(b); all.delete(id) }
      for (const f of list) bodyOf(f); choose(list, ride?.with ?? null)
      for (const f of [...list.filter((f) => !f.ride), ...list.filter((f) => f.ride)]) { const s = one(f, bodyOf(f), f.track.at(now, ground.frame.side), dt, camera); if (s) spots.push(s) }
      busy.people.length = walking; busy.cars.length = driving; heard.length = runs
      ride?.done(all.get(ride.with)?.car ?? null)
      names(talk(list, me, camera, dt, now, hint ? TOP.hint : TOP.free, wide, high), camera, dt, wide, high)
    },
    /** The nearest vehicle beside which one stands, if it is slow and has a seat left. */
    offer(x: number, z: number): Offer | null {
      let best: Offer | null = null
      for (const f of people()) {
        // Where the seats are is known with the real file. So one waits for it a little, and is not put onto another seat afterwards.
        const b = all.get(f.id), car = b?.car; if (!car || Math.abs(car.speed) > SLOW || (car.kind !== 'jeep' && b.bike && b.bike.waits > 0 && b.bike.waits < WAITS)) continue
        /* nobody jumps up into the air */ if (flies(car.kind) && car.group.position.y - (ground.height(x, z) ?? -1e9) > 1.5) continue
        const dx = x - car.group.position.x, dz = z - car.group.position.z, s = Math.sin(car.heading), c = Math.cos(car.heading), along = s * dx - c * dz, side = Math.abs(c * dx + s * dz), box = car.kind === 'jeep' ? undefined : feelOf(car.kind, car.drive).box
        // From its sides and ends: a bus is long.
        const far = box ? Math.hypot(Math.max(along - box.front - SKIN, -along - box.back - SKIN, 0), Math.max(side - box.wide - SKIN, 0)) : Math.hypot(Math.max(Math.abs(along) - (car.kind === 'jeep' ? 1.2 : 0.4), 0), side)
        if (far < (car.kind === 'boat' ? ASHORE : BESIDE) && far < (best?.far ?? Infinity) && nextSeat(f, car)) best = { id: f.id, name: nameFor(f), bike: car.kind === 'bicycle' || car.kind === 'motorbike', far }
      }
      return best
    },
    /** Where the next one would sit there, at the height of the chest. */
    seat(id: number, to: Vector3): boolean {
      const f = people().find((o) => o.id === id), car = all.get(id)?.car, free = f && car && nextSeat(f, car); if (!free) return false
      const [x, y, z] = free.at; to.set(x, y + car.rise + 0.4, z).applyQuaternion(car.group.quaternion).add(car.group.position); return true
    },
    /** Spots in the world whose thing is away: somebody near drives it or has it in the hand. So it does not stand there as well, and nobody else can take it. */
    out(): Set<string> { for (const f of people()) for (const h of [f.drives, f.holds]) if (h?.spot) lately.set(h.spot, clock); for (const [spot, t] of lately) if (clock - t > LATER) lately.delete(spot); return new Set(lately.keys()) },
    /** Who walks here and what drives here, as it was drawn last, up to where bodies are drawn. A jeep that was left counts too. `x` and `z` of a vehicle are the middle of it. Always the same lists. */
    around: (): { people: Person[]; cars: Traffic[] } => busy,
    /** What the others drive, with its kind, for the ears. The one in which the visitor sits is left out. */
    motors: (): readonly Passing[] => heard,
    /** Somebody has shot: one sees it in their hands. */
    shot(id: number): void { all.get(id)?.walk?.figure.jolt() },
    /** Where they are now, for the map and for going to them. */
    spots: () => spots,
    dispose() { off(); for (const b of all.values()) free(b); all.clear(); own?.dispose(); own = null; bodies.dispose(); for (const s of bikes.values()) for (const g of [s.body, s.front, s.wheel, s.crank]) g?.dispose() },
  }
}
export type Others = ReturnType<typeof createOthers>
