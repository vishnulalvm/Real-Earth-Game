/** One visit to a place: the land there, its sky, the making of it in front of the visitor, and the person who walks. It is loaded only when a place is chosen. */
import * as THREE from 'three'
import { createLand } from '../world/land'
import { createCommons } from '../commons/live'
import { createMaking } from '../world/making'
import { setMakingBase } from '../ground/material'
import { makingPlain } from '../ground/plain'
import { createSharp, type Sharp } from '../ground/sharp'
import { makeLook } from '../world/look'
import { LAYERS, MADE } from '../world/parts'
import { frameAt, toMetres, toPlace, type Place } from '../world/geo'
import { createSky } from '../sky/sky'
import { createLife } from '../sky/life'
import { createAnimals, type Target } from '../animals/animals'
import type { Name } from '../animals/kinds'
import { sunFrom } from '../sky/sun'
import { createWeather, snowShare } from '../data/weather'
import { createPhysics, physicsProgram } from '../person/physics'
import { createPerson } from '../person/person'
import { PLAIN, type Dressed } from '../person/avatar'
import { createBody, type Body } from '../person/body'
import { numberOf, type Gesture } from '../person/gestures'
import { createJeep, type Jeep } from '../person/jeep'
import { jeepShapes } from '../person/jeep-shape'
import { createPassenger, type Car, type Passenger } from '../person/passenger'
import { NAME_UP, seatsOf } from '../person/seats'
import { SEAT } from '../person/jeep-feel'
import { createBike, type Bike, type BikeKind } from '../person/bike'
import { feelOf } from '../person/bike-feel'
import { createGun, type GunInHand } from '../person/gun'
import { floatsAt } from '../person/bike-rules'
import { createGrass } from '../plants/grass'
import { plantAmount } from '../plants/amount'
import { nameAt, standOnRoad } from '../built/where'
import { drawMap } from '../built/map'
import { dryPlace } from './dry'
import { createHour } from './hour'
import { AMOUNTS, HANDHELD } from './device'
import { byDay, say, ui } from '../ui/store'
import { createAlive } from './alive'
import { createHunting } from './hunting'
import { NONE, type Deed, type Trophies } from '../saving/trophies'
import { createHearing, morningAt } from './hearing'
import { createAssets } from '../assets/assets'
import { flies } from '../assets/life'
import type { Asset, Spot } from '../assets/shelf'
import { createShared } from '../assets/world'
import type { Near, NearSpot, Stand } from '../assets/mine'
import type { Pet } from '../assets/wander'
import { freeSpots } from '../together/beside'
import { createOthers, nameFor, type Others } from '../together/others'
import { createReals } from '../together/real'
import type { Together } from '../together/together'
import type { Has } from '../together/wire'
import { hasHorn, type Ground as Under, type Sound } from '../sound/sound'
import type { Part } from '../sound/shots'

const HIGH = 620, WIDE = 760, FALL = 2600
const ease = (t: number) => t * t * (3 - 2 * t)
/** Ridden, not driven: it is turned to where one looks. */
const small = (kind: BikeKind | 'jeep') => kind === 'bicycle' || kind === 'motorbike'

export type Ending = 'landed' | 'water' | 'nothing'

export interface Visit {
  scene: THREE.Scene; camera: THREE.PerspectiveCamera
  /** Starts the making. It ends when the person stands there, or when there is nothing to stand on. */
  begin: () => Promise<Ending>
  skip: () => void
  update: (dt: number) => void
  resize: (w: number, h: number) => void
  heading: () => number
  north: () => void
  nextView: () => void
  /** The phone was turned: radians to the right and down, in `dt` seconds. */
  tilt: (x: number, y: number, dt: number) => void
  zoom: (by: number) => void
  /** The left thumb, -1 .. 1 to the right and forward. */
  stick: (x: number, y: number, run: boolean) => void
  /** The large buttons for the right thumb: what Space, H, L and R do. `lift`: a jeep that lies on its side stands again. */
  /** What others shall see: waving and so on. The same one again ends it. Only on foot. */
  gesture: (name: Gesture) => void
  /** How the visitor looks, on foot, in the jeep and on a bike. The old look stays until the new one is ready. May be called at any time. */
  wear: (d: Dressed) => void
  jump: () => void; /** Lies down or gets up. Without a word: the other one of both. */ lie: (on?: boolean) => void; brake: (on: boolean) => void; horn: () => void; lamps: () => void; lift: () => void
  map: (canvas: HTMLCanvasElement, big: boolean) => void
  /** Puts the sign for a free seat over that seat. */
  seat: (sign: HTMLElement) => void
  /** A tap on the large map, -0.5 .. 0.5 from its middle. */
  correct: (x: number, y: number) => void
  /** Calls the jeep, gets in or out. */
  jeep: () => void
  /** Gets on what stands beside, or off again: the jeep, a bike of the visitor, or a free seat of somebody else. And takes what is made for the hand, or puts it down. */
  ride: () => void
  /** With what one holds in the hand. */
  shoot: () => void; putDown: () => void; /** The scope to the eye or away, and the gun into the bag or out of it. */ scope: () => void; pack: () => void; /** Up or down with what flies. */ rise: (to: number) => void
  /** The one of the visitor's things on which one sits. */
  rides: () => string | null
  /** The visitor's own things: those that have a place stand there. */
  assets: (list: Asset[]) => void
  /** What people put into the world around here, and which of it the visitor wants to see. */
  world: (near: Near | null, keep: (s: NearSpot) => boolean) => void
  /** The pets of the visitor: they come along. */
  pets: (list: Pet[]) => void
  /** A spot before the visitor for something so many metres wide, a little to the side so that one does not stand in front of it. It looks back at the visitor. null: there is no room. */
  ahead: (wide: number) => Spot | null
  /** Goes to something that stands in the world: before its front, looking at it. `deep`: metres from its front to its back. False: the land there is not here. */
  before: (p: Place & { turn: number }, deep: number) => boolean
  /** Goes to somebody who is not far away. False: the land there is not here. */
  beside: (id: number) => boolean
  /** How much is drawn: 2 everything .. 0 the least. May be called in each frame. */
  level: (l: 0 | 1 | 2) => void
  /** 0..1: how much of the picture is still covered, when somebody wants less movement. */
  veil: () => number
  /** One stands still, and nobody else is near: fewer pictures are enough. */
  still: () => boolean
  /** Where the visitor is now. */
  here: () => Place
  numbers: () => Record<string, string | number>
  /** Puts an animal of the map before the camera. Only for trying and for the tests. */
  show: (kind: Name, far?: number) => void; targets: () => readonly Target[]
  dispose: () => void
}

/** Fetches what the land needs besides, before anybody has said that they really go. */
export const fetchAhead = () => physicsProgram()

/** `parked`: one of the visitor's things was ridden to another place, and should be found there again. */
/** `file`: the 3D file of something that stands in the world. `moved`: one's own bike out of the world was left somewhere else. */
export function openVisit({ renderer, dom, place, sound, parked, file, moved, together, dressed, tally = () => NONE }: { renderer: THREE.WebGLRenderer; dom: HTMLElement; place: Place; sound: Sound; parked: (id: string, at: Spot) => void; file: (thing: string, rev: number) => Promise<ArrayBuffer>; moved: (spot: string, at: Stand) => void; together: Together; /** What belongs to the code of somebody's look. null: it cannot be had, and they look plain. */ dressed?: (code: string) => Promise<Dressed | null>; /** Keeps what was hunted, and gives back all of it. */ tally?: (d: Deed) => Trophies }): Visit {
  const calm = ui.get().calm, scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.15, 40_000), look = makeLook()
  const frame = frameAt(place), at = toMetres(frame, place), home = new THREE.Vector3(at.x, 0, at.z)
  look.from.value.set(at.x, at.z); for (const l of LAYERS) look.made[l].value = 0
  const seatAt = new THREE.Vector3()
  let roof = false, jeep: Jeep | null = null, bike: Bike | null = null, others: Others | null = null, sits: Passenger | null = null, /* who drives, as long as the visitor rides along */ driver = '', unseen = 0, rides: string | null = null, theirs = false, readAgain = 0, thumb = false, remember = 0, mine: Asset[] = [], heard: Part | null = null, look2 = 0, gun: GunInHand | null = null, /* what is in the hand, and whether it stands in the world for everybody */ armed: { id: string; theirs: boolean; has: Has; seen: boolean } | null = null, told3 = false, around: Near | null = null; const air = { wind: 0, rain: 0, night: 0, trees: 0, warm: 0, water: 0, morning: 0, homes: 0 }
  let standsAt = (): Place => place; const commons = createCommons({ here: () => standsAt() })
  const land = createLand({ scene, look, place, commons }), sky = createSky({ scene, renderer, look, calm, height: land.height, covered: () => roof, thunder: (m) => sound.thunder(m) }), weather = createWeather({}), making = createMaking({ calm })
  const hour = createHour(byDay()), life = createLife({ scene, look, calm, height: land.height, region: () => ({ lat: place.lat, lon: place.lon, green: 0.35 + 0.65 * air.trees }), ground: land }), grass = createGrass({ scene, look, ground: land }), animals = createAnimals({ scene, look, ground: land, calm, place, bites: (t) => hunting.bite(t) })
  let person: Awaited<ReturnType<typeof createPerson>> | null = null, physics: Awaited<ReturnType<typeof createPhysics>> | null = null, gone = false
  let phase: 'waiting' | 'making' | 'landing' | 'walking' = 'waiting', turn = -0.6, since = 0, waited = 0, high = FALL, /* so long something has been in the way of what should go down */ caught = 0, ended: ((e: Ending) => void) | null = null, heightKnown = false, named = '', nameAgain = 0, unknown = false, free = 0
  // One body for the person, the driver and the rider. It is made when the land is opened, and what was asked before is then already known.
  let dress: Dressed = { look: PLAIN, worn: null }, body: Body | null = null; const before: Body[] = []
  const worn = () => (body ??= createBody(dress, AMOUNTS.net))
  async function wear(d: Dressed): Promise<void> { dress = d; if (!body || gone) return; before.push(body); const b = (body = createBody(d, AMOUNTS.net)); await Promise.all([person?.wear(b), jeep?.wear(b), bike?.wear(b), sits?.wear(b)]); if (body === b) for (const old of before.splice(0)) old.dispose() }
  // Lines of light before any land is there. Each real square takes the place of one.
  const w = land.frame.side, plain = makingPlain(look, w, Math.floor(at.x / w) * w, Math.floor(at.z / w) * w); scene.add(plain.group); let made = false, told2 = false, veil = 0, level = -1
  const listen = [land.onPieces(() => { if (!made) for (const p of land.pieces()) plain.take(p.x, p.z) }), land.onShift((x, z) => { home.x += x; home.z += z; at.x += x; at.z += z; sky.moved(x, z); life.moved(x, z); animals.moved(x, z) })]
  const breath = () => new Promise<void>((f) => setTimeout(f, 20))
  void createPhysics(land).then(async (p) => { if (gone) return p.dispose(); physics = p; animals.solid(p); person = createPerson({ scene, camera, ground: land, look, dom, calm, physics: p, body: worn() }); person.visible = false; person.enabled = false
    gun = createGun({ scene, camera, ground: land, physics: p, person, dom, calm, aim: alive.aim, asks: shootNow, scopes: scopeNow, packs: packNow }); void renderer.compileAsync(gun.ready(), camera, scene).catch(() => {}).then(() => gun?.hush()); void renderer.compileAsync(hunting.ready(), camera, scene).catch(() => {}).then(() => hunting.hush())
    // The jeep waits out of sight, so that nothing has to be prepared when it is called.
    // It is built piece by piece, and the picture goes on in between.
    const shapes = await jeepShapes(breath); if (gone) return
    jeep = createJeep({ scene, camera, ground: land, look, dom, calm, physics: p, shapes }); void jeep.wear(worn()); jeep.onHorn((on) => { if (on) honk() }); if (jeep.bed.parent) renderer.compileAsync(jeep.bed.parent, camera, scene).catch(() => {})
    await breath(); if (gone) return
    bike = createBike({ scene, camera, ground: land, look, dom, calm, physics: p, lamp: jeep }); void bike.wear(worn()); bike.onHorn(honk); warm()
    sits = createPassenger({ camera, ground: land, look, physics: p, dom, calm, lamp: jeep }); void sits.wear(worn())
    others = createOthers({ scene, look, ground: land, physics: p, calm, people: together.people, level: () => level, shapes: jeep.shapes, mine: vehicle, model: reals.of, prepare, dressed }) })
  const prepare = (thing: THREE.Object3D) => renderer.compileAsync(thing, camera, scene), reals = createReals({ file, rider: (thing) => around?.things.get(thing)?.rider })
  function honk(): void { const on = jeep?.driving ? jeep : bike?.driving ? bike : null, kind = on && on === bike ? bike.kind : 'jeep'; if (!on || !hasHorn(kind)) return; sound.horn(kind); /* Nobody is afraid of a bell. */ if (kind !== 'bicycle') animals.horn(on.place.x, on.place.z) }
  /** Who moves through the world now. */
  const goes = () => (jeep?.driving ? jeep : bike?.driving ? bike : sits?.on ? sits : person)
  /** What the visitor drives, for the seats beside them. */
  const vehicle = (): Car | null => (jeep?.driving && jeep.driver.parent ? { kind: 'jeep', drive: null, group: jeep.driver.parent, rise: 0, heading: jeep.heading, speed: jeep.speed, lights: jeep.lights } : bike?.driving ? { kind: bike.kind, drive: bike.drive, group: bike.group, rise: bike.rise, heading: bike.heading, speed: bike.speed, lights: bike.lit } : null)
  /** What one sees everything from, and around what the land is there. */
  const middle = () => (jeep?.driving ? jeep.place : bike?.driving ? bike.place : sits?.on ? sits.place : person?.visible ? person.place : home); standsAt = () => { const p = middle(); return toPlace(land.frame, p.x, p.z) }
  /** Under a bridge, or in a gallery: what is put down there does not belong on top of it. */
  const under = (p: { x: number; y: number; z: number }) => { const top = physics?.level(p.x, p.z); return !!top && top - p.y > 1.6 }
  const lies = new THREE.Euler(0, 0, 0, 'YXZ'), wheel = new THREE.Vector3()
  /** For the people who are near: where one is and how one moves. */
  function tellOthers(): void {
    const g = goes(), now = performance.now(); if (phase !== 'walking' || !g || !person) return
    const { zero, side } = land.frame, h = g.heading, base = { x: zero.x + g.place.x / side, y: zero.y + g.place.z / side, high: g.place.y, heading: h, look: h, vx: Math.sin(h) * g.speed, vz: -Math.cos(h) * g.speed, pitch: 0, roll: 0, bar: 0, deep: 0, grounded: true, lights: false, brakes: false, lies: false }
    if (jeep?.driving) { lies.setFromQuaternion(jeep.rules.q); together.here({ ...base, what: 'jeep', pitch: lies.x, roll: lies.z, bar: jeep.rules.wheels[0].turn, lights: jeep.lights, brakes: jeep.rules.braking }, now) }
    else if (bike?.driving) together.here({ ...base, what: bike.kind === 'bicycle' || bike.kind === 'motorbike' || (bike.kind === 'bus' && !bike.drive) ? bike.kind : 'drives', pitch: bike.rules.pitch, roll: -bike.rules.lean, bar: bike.rules.bar, lights: bike.lit, brakes: bike.rules.braking }, now)
    else if (sits?.on) together.here({ ...base, what: 'rides', heading: sits.faces, look: sits.look }, now)
    else { const w = person.walker; together.here({ ...base, what: 'walks', look: person.look, vx: w.vx, vz: w.vz, deep: w.deep, grounded: w.grounded, lies: w.lies, does: numberOf(person.does), aims: person.aims }, now) }
  }
  /** What one says stands over one's own head too. Through the eyes there is no head: then the page shows it as a line. */
  const myself = () => { const g = goes(); return phase !== 'walking' || !g || g.view === 'eyes' || g.view === 'driver' ? null : g === sits ? { place: sits.head, up: NAME_UP, words: ui.get().heard } : g === jeep ? { place: wheel.set(SEAT.x, SEAT.y, SEAT.z).applyQuaternion(jeep.driver.parent!.quaternion).add(g.place), up: NAME_UP, words: ui.get().heard } : { place: g.place, up: g === person && person?.lies ? 0.95 : g === person && person?.does === 'sit' ? 1.25 : 0.24 + (g === person ? dress.look.body.height : 1.74), words: ui.get().heard } }
  /** The jeep stays where one left it, for the others too. */
  const leftJeep = () => { if (jeep?.here && !jeep.driving) together.parked([land.frame.zero.x + jeep.place.x / land.frame.side, land.frame.zero.y + jeep.place.z / land.frame.side, jeep.place.y, jeep.heading]); else together.parked(null) }
  /** The bikes that the visitor has are prepared before somebody gets on, so that nothing stops then. */
  const warmed = new Set<string>()
  function warm(): void { for (const a of mine) if (bike && a.ride && a.at && a.kind === 'photo' && !warmed.has(a.ride)) { warmed.add(a.ride); renderer.compileAsync(bike.ready(a.ride), camera, scene).catch(() => {}) } }

  /** Live pictures on the ground, for who wants them. They are asked for as soon as the place is known, so that they are there when one lands. */
  let sharp: Sharp | null = null
  function sharply(x: number, z: number, dt: number): void {
    const { sharp: on, mapbox, quality } = ui.get(); if (on && mapbox && !sharp) sharp = createSharp({ renderer, frame: land.frame, token: mapbox.token, many: HANDHELD || quality === 'low' ? 4 : 6 })
    sharp?.update(x, z, dt, on); const wrong = phase === 'walking' ? sharp?.trouble() : null; if (wrong) { sharp!.dispose(); sharp = null; ui.set({ sharp: false }); say(wrong, { stays: 8 }) }
  }

  const finish = (e: Ending) => { const f = ended; ended = null; f?.(e) }
  async function goDown(): Promise<void> {
    phase = 'landing'
    // The land can be there a moment before the physics program is.
    while (!person && !gone) await new Promise((f) => setTimeout(f, 30))
    if (gone || !person) return
    const road = standOnRoad(land.pieces(), land.frame, at.x, at.z), spot = road ?? (() => { const d = dryPlace(land.pieces(), land.frame.side, at.x, at.z); return d ? { ...d, heading: 0 } : null })()
    if (!spot) return finish(land.pieces().length ? 'water' : 'nothing')
    // From here on the people who are near see one. Who comes down where somebody is already stands beside them, along the road.
    const { zero, side } = land.frame, onMap = (p: { x: number; z: number }) => ({ x: zero.x + p.x / side, y: zero.y + p.z / side, high: land.height(p.x, p.z) ?? 0 }); await together.arrive(onMap(spot)); if (gone) return
    const there = together.people().flatMap((f) => { const w = f.track.last; return w ? [{ x: (w.x - zero.x) * side, z: (w.y - zero.y) * side, coming: w.what === 'nowhere' }] : [] })
    if (!freeSpots(spot, spot.heading, there).some((s) => person!.stand(s.x, s.z, spot.heading))) person.stand(spot.x, spot.z, spot.heading); together.down(onMap(person.place)); person.visible = true; animals.begin(spot.x, spot.z, spot.heading)
    await person.land(camera.position.clone(), calm ? 0.01 : 1.6)
    if (gone) return
    person.enabled = true; phase = 'walking'; sound.landed(); listenAround(person.place.x, person.place.y, person.place.z); finish('landed')
  }
  /** What there is to hear around the person. Looked at twice a second. */
  function listenAround(x: number, y: number, z: number): void {
    air.trees = Math.min(1, (land.trunks?.(x, z, 28).length ?? 0) / 14); let wet = 0
    if (physics) { roof = physics.free({ x, y: y + 1.9, z }, { x: 0, y: 1, z: 0 }, 14) < 13.5; for (let i = 0; i < 16; i++) { const r = i < 8 ? 14 : 38, a = (i / 8) * Math.PI * 2; if (physics.water(x + Math.sin(a) * r, z + Math.cos(a) * r).deep > 0.05) wet += i < 8 ? 0.16 : 0.07 } }
    air.water = Math.min(1, wet)
  }
  function jeepNow(): void {
    if (hunting.busy || phase !== 'walking' || !person || !physics || !jeep) return
    if (bike?.driving) getOff(); if (sits?.on && !stepOut()) return; if (jeep.driving) { const p = jeep.leave(); person.stand(p.x, p.z, p.heading, p.y); person.visible = true; person.enabled = true; leftJeep(); return ui.set({ kmh: null }) }
    if (!jeep.near(person.place.x, person.place.z)) {
      const road = standOnRoad(land.pieces(), land.frame, person.place.x, person.place.z), near = road && Math.hypot(road.x - person.place.x, road.z - person.place.z) < 45, h = near ? road.heading : person.heading, x = near ? road.x : person.place.x, z = near ? road.z : person.place.z
      if (![5, 9, 0, -6, 14].some((d) => jeep!.park(x + Math.sin(h) * d, z - Math.cos(h) * d, h, person!.place.y))) return say('There is no room for the jeep here. Walk to a road first.', { stays: 5 })
    }
    person.enabled = false; person.visible = false; jeep.take(); leftJeep(); ui.set({ kmh: 0, beside: false, offer: null, lies: false })
    if (!localStorage.getItem('drove')) { say(matchMedia('(pointer: coarse)').matches ? 'Left thumb: forward and back. Right thumb: left and right.' : 'W A S D to drive, E to get out, H for the horn', { stays: 6 }); try { localStorage.setItem('drove', '1') } catch { /* fine */ } }
  }
  function getOff(save = true): void {
    if (!bike?.driving || !person || !rides) return
    const p = bike.leave(), id = rides, { x, z } = bike.place, low = under(bike.place); rides = null; together.drives(null); if (theirs) { if (shared.back(id, x, z, bike.heading, low) === 'goes') say('It goes back to its place.', { stays: 4 }) } else { const at = own.back(id, x, z, bike.heading, low); if (save) parked(id, at) }
    person.stand(p.x, p.z, p.heading, p.y); person.visible = true; person.enabled = true; ui.set({ kmh: null })
  }
  /** The server has given a seat: now one sits there. */
  function sitDown(r: { with: number; seat: number }, car: Car | null): void {
    if (!car || !sits || !person || goes() !== person || phase !== 'walking' || !sits.take(car, r.seat)) return together.getOut()
    driver = nameOf(r.with); unseen = 0; person.enabled = false; person.visible = false; ui.set({ kmh: 0, beside: false, offer: null, bike: small(car.kind), guest: driver, lies: false }); say(`You ride with ${driver}.`, { stays: 4 })
  }
  /** Out of the vehicle of somebody. `why`: words for when the ride ended by itself. False: there is no land to stand on yet, so one stays. */
  function stepOut(why?: string): boolean {
    if (!sits?.on || !person) return true; const p = sits.beside(); if (!person.stand(p.x, p.z, p.heading, p.y)) return false
    sits.leave(); together.getOut(); person.visible = true; person.enabled = true; ui.set({ kmh: null, guest: null }); if (why) say(why, { stays: 5 }); return true
  }
  const nameOf = (id: number) => { const f = together.people().find((o) => o.id === id); return f ? nameFor(f) : driver }
  /** In each picture, as soon as the vehicle has its place. */
  function along(car: Car | null, dt: number): void {
    const r = together.ride; if (!sits?.on) { if (r) sitDown(r, car); return }
    // A moment without the vehicle is nothing: a message may be late.
    unseen = car ? 0 : unseen + dt; if (r && unseen < 1.5) return sits.update(car, dt)
    stepOut(together.state === 'in' ? `The ride with ${driver} is over.` : undefined)
  }
  function rideNow(): void {
    if (hunting.busy || phase !== 'walking' || !person) return
    if (jeep?.driving) return jeepNow(); if (bike?.driving) return bike.lands() ? getOff() : say(bike.high === null ? 'Go nearer to the shore to get out.' : bike.high > 0.4 ? 'Land first, then get out.' : 'Land on the ground to get out.', { stays: 4 }); if (sits?.on) return sits.lands() ? void stepOut() : say('Wait until it has landed.', { stays: 4 })
    const free = ui.get().offer; if (free) return together.sit(free.id, () => say(`There is no free seat with ${free.name} any more.`, { stays: 4 }))
    const { x, z } = person.place, near = nearest(x, z), car = !!jeep?.near(x, z); if (!near || !bike || (car && Math.hypot(jeep!.place.x - x, jeep!.place.z - z) < near.far)) { if (car) jeepNow(); else if (armed && !gun?.packed) putDown(); return }
    const o = (near.theirs ? shared : own).take(near.id); if (!o) return
    // A bike is turned to where one looks. A bus stays as it stands.
    if (o.kind === 'gun') return grasp(near, o); const big = !small(o.kind), heading = big ? (o.turn * Math.PI) / 180 : person.look, drive = o.life?.is === 'drive' ? o.life : null; if (!bike.take({ ...o, kind: o.kind, near: person.place.y, heading, drive })) { if (o.kind === 'boat') say('A boat needs deeper water. Put it on a lake or a river.', { stays: 5 }); if (near.theirs) shared.leave(near.id); else own.back(near.id, o.x, o.z, heading, false); return }
    // So the others see it with them, and no longer at its spot: else it stands there too, and is nearer than the free seat.
    together.drives({ thing: o.thing, rev: o.rev, spot: o.spot, kind: bike.kind, seats: seatsOf(bike.kind, bike.drive).length }); rides = near.id; theirs = near.theirs; remember = since + 10; person.enabled = false; person.visible = false; ui.set({ kmh: 0, beside: false, bike: !big, lies: false })
    teach(bike.kind)
  }
  /** How it is driven. Said once for each kind. */
  function teach(kind: BikeKind): void {
    const touch = matchMedia('(pointer: coarse)').matches, long = kind === 'bus' || kind === 'truck', boat = kind === 'boat', sky = flies(kind), name = sky ? `flew-${kind}` : small(kind) ? 'rode' : long ? 'drove-bus' : boat ? 'drove-boat' : 'drove'; if (localStorage.getItem(name)) return
    if (sky) { say(`${touch ? 'The blue arrows go up and down.' : 'Space to go up, Shift to go down, W A S D to fly.'} ${kind === 'glider' ? (touch ? 'Drive fast to take off.' : 'Drive fast on open ground, then it takes off. Let go of the gas to land.') : 'Land to get out.'}`, { stays: 9 }); try { localStorage.setItem(name, '1') } catch { /* fine */ } return }
    const keys = touch ? 'Left thumb: forward and back. Right thumb: left and right.' : small(kind) ? `W A S D to ride, Space to brake, E to get off, H for the ${kind === 'motorbike' ? 'horn' : 'bell'}` : `W A S D to ${boat ? 'steer' : 'drive'}, ${boat ? '' : 'Space to brake, '}E to get out, H for the horn`
    say(`${keys}${keys.endsWith('.') ? '' : '.'}${long ? ' It is long, so take wide bends.' : boat ? ' Get out near the shore.' : ''}`, { stays: long || boat ? 7 : 6 }); try { localStorage.setItem(name, '1') } catch { /* fine */ }
  }

  // ---- What one holds in the hand
  type Took = NonNullable<ReturnType<typeof own.take> | ReturnType<typeof shared.take>>
  function grasp(near: { id: string; theirs: boolean }, o: Took): void {
    if (!gun || !o.own || o.life?.is !== 'gun') { if (near.theirs) shared.leave(near.id); else own.back(near.id, o.x, o.z, (o.turn * Math.PI) / 180, false); return }
    /* The bag holds one: what was in it lies here now. */ const old = gun.held?.name; if (armed) putDown(true, false); if (old) say(`The ${old} from your bag lies here now.`, { stays: 4 })
    gun.take({ thing: o.own.thing, life: o.life, name: o.name }); sound.does('take'); armed = { ...near, has: { thing: o.thing, rev: o.rev, spot: o.spot, kind: 'gun', seats: 0 }, seen: !!o.spot }; together.holds(armed.has); ui.set({ gun: true, bag: null, beside: false, take: false })
    if (!localStorage.getItem('shot')) { say(`${matchMedia('(pointer: coarse)').matches ? 'The red button fires, the one beside it is the scope, and the bag keeps the gun.' : 'Click or F to shoot, right click or Z for the scope, B for the bag, E to put it down.'} People and pets are never hit.`, { stays: 9 }); try { localStorage.setItem('shot', '1') } catch { /* fine */ } }
  }
  /** `words`: say who can take it now. */
  function putDown(save = true, words = true): void {
    if (!gun?.held || !armed || !person) return; const { id, theirs: everybody, seen } = armed, h = person.heading, { x, z } = person.place, free = physics?.free({ x, y: person.place.y + 0.5, z }, { x: Math.sin(h), y: 0, z: -Math.cos(h) }, 1) ?? 0, far = Math.max(Math.min(free - 0.3, 0.7), 0), to = { x: x + Math.sin(h) * far, z: z - Math.cos(h) * far }, low = under(person.place)
    gun.drop(); sound.does('put'); armed = null; together.holds(null); ui.set({ gun: false, bag: null, scope: 0 }); let goesBack = false; if (!everybody) { const at = own.back(id, to.x, to.z, h, low); if (save) parked(id, at) } else goesBack = shared.back(id, to.x, to.z, h, low) === 'goes'
    if (!words || !save) return; if (goesBack) say('It goes back to its place.', { stays: 4 }); else if (!told3) { told3 = true; say(seen ? 'It lies here now. Others can take it.' : 'It lies here now. Only you see it. In "My assets" you can make it public, then others can take it.', { stays: seen ? 4 : 7 }) }
  }
  const onFoot = () => phase === 'walking' && !!person && goes() === person && !hunting.busy
  function scopeNow(): void { if (onFoot()) gun?.scope() }
  function packNow(): void { if (!gun?.held || !armed || !onFoot()) return; gun.pack(); sound.does('bag'); together.holds(gun.packed ? { ...armed.has, bag: true } : armed.has); ui.set({ gun: !gun.packed, bag: gun.packed ? gun.held.name : null, scope: 0 }) }
  function shootNow(): void {
    const s = phase === 'walking' && !hunting.busy ? gun?.shoot() : null; if (!s) return; sound.gun(0); hunting.shot(s); /* The slow motion shows the bullet itself. */ if (hunting.busy) gun?.clear()
  }
  /** After an animal was stronger one wakes up at the road where one came down, or at the nearest one when that is far away. */
  function wakeUp(): void {
    if (!person) return; const { x, z } = person.place, near = Math.hypot(home.x - x, home.z - z) < 500 ? [home, { x, z }] : [{ x, z }]; for (const p of near) { const r = standOnRoad(land.pieces(), land.frame, p.x, p.z); if (r && person.stand(r.x, r.z, r.heading)) return }
    person.stand(x, z)
  }
  const nobody: ReadonlySet<string> = new Set(), onGround = (x: number, z: number, low?: boolean) => { const h = land.height(x, z); return h === null ? null : physics?.level(x, z, low ? h : undefined) ?? h }
  const floats = (x: number, z: number, draft: number) => (physics ? floatsAt(physics, x, z, draft) : null)
  const alive = createAlive({ scene, camera, look, ground: land, animals, physics: () => physics, calm, file, prepare, together, here: middle, known: (key) => shared.lives(key), shots(who, from, to) { gun?.flash(from, to); others?.shot(who); sound.gun(camera.position.distanceTo(from as THREE.Vector3), from) } })
  const hunting = createHunting({ scene, camera, ground: land, animals, alive, together, sound, physics: () => physics, person: () => person, calm, tile: (v) => { const { zero, side } = land.frame; return [zero.x + v.x / side, zero.y + v.z / side, v.y] }, tally, wake: wakeUp })
  const hearing = createHearing({ sound, camera, ground: land, animals, made: alive })
  const own = createAssets({ living: alive.living, floats, scene, ground: land, calm, level: onGround, say: (text) => say(text, { stays: 6 }) }), shared = createShared({ living: alive.living, floats, scene, ground: land, bare: look.bare, physics: () => physics, calm, level: onGround, file, moved, out: () => others?.out() ?? nobody, prepare })
  /** What can be ridden or taken here, of one's own or out of the world. Who has something in the hand takes nothing else. */
  const nearest = (x: number, z: number) => { const full = !!armed && !gun?.packed, a = own.near(x, z, full), b = shared.near(x, z, full); return b && (!a || b.far < a.far) ? { ...b, theirs: true } : a && { ...a, theirs: false } }
  /** What the visitor drives, or the jeep that waits, as animals see it. */
  const drives = { place: home as { x: number; z: number }, heading: 0, speed: 0, here: false, driving: false, wide: 1, long: 2.2 }
  function driven(): typeof drives | null {
    const on = bike?.driving ? bike : jeep; if (!on) return null; const box = on === bike ? feelOf(bike.kind, bike.drive).box : undefined; return Object.assign(drives, { place: on.place, heading: on.heading, speed: on.speed, here: on.here, driving: on.driving, wide: box ? box.wide : on === bike ? 0.4 : 1, long: box ? (box.front + box.back) / 2 : on === bike ? 1 : 2.2 })
  }
  const key = (e: KeyboardEvent) => { if (e.code !== 'KeyE' || e.repeat || e.metaKey || e.ctrlKey || e.altKey || (e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))) return; rideNow() }
  addEventListener('keydown', key); listen.push(() => removeEventListener('keydown', key))
  function circle(dt: number, k: number): void {
    const y = land.height(at.x, at.z); if (y !== null) { home.y = heightKnown ? THREE.MathUtils.damp(home.y, y, 3, dt) : y; heightKnown = true; setMakingBase(home.y) }
    high = THREE.MathUtils.damp(high, HIGH - 260 * ease(k), 2.2, dt); if (!calm) turn += dt * 0.13
    const wide = WIDE * Math.min(1, high / HIGH) * (0.55 + 0.45 * Math.min(1, HIGH / high))
    camera.position.set(home.x + Math.sin(turn) * wide, home.y + high, home.z + Math.cos(turn) * wide); camera.lookAt(home.x, home.y, home.z)
  }

  return {
    scene, camera,
    begin: () => new Promise((f) => { ended = f; phase = 'making' }),
    skip: () => { making.skip(); hunting.skip() },
    update(dt) {
      const slow = dt * hunting.pace; look.time.value += slow; since += dt; hunting.before()
      const walks = phase === 'walking' && person, focus = middle(), goer = goes()
      land.update({ x: focus.x, z: focus.z, dirX: walks ? Math.sin(goer!.heading) : 0, dirZ: walks ? -Math.cos(goer!.heading) : -1, speed: walks ? Math.abs(goer!.speed) : 0 }, dt, camera.position)
      sharply(focus.x, focus.z, dt)
      if (phase === 'waiting') circle(dt, 0)
      if (phase !== 'waiting' && !made) {
        const p = land.progress(), near = land.nearReady(); waited += dt
        const m = making.update(dt, { heights: land.ready(), picture: near, roads: p.counts.roads, houses: p.counts.houses, waters: p.counts.waters, plants: p.counts.plants ?? 0, all: near, failed: p.failed >= p.of || (near && p.failed > 0), waited })
        for (const l of LAYERS) look.made[l].value = m.made[l]
        // The far land still comes out of the mist while the camera goes down.
        veil = m.veil; if (m.over) { made = true; veil = 0; plain.dispose(); for (const l of LAYERS) look.made[l].value = MADE }
        if (phase === 'making') { circle(dt, m.camera); ui.set({ making: m.text }) }
        const part = LAYERS.filter((l) => m.made[l] > 0 && m.made[l] < MADE).at(-1) ?? null; if (part && part !== heard) { heard = part; sound.part(part) }
        if (m.slow && !told2) { told2 = true; say('This takes longer than usual.', { action: { label: 'Back to the Earth', run: () => finish('nothing') } }) }
        if (m.done && phase === 'making') void goDown()
      }
      physics?.around(jeep?.here && !jeep.driving ? [focus, jeep.place] : [focus]); person?.update(dt); gun?.update(dt); hunting.update(dt, onFoot()); jeep?.update(dt); bike?.update(dt); tellOthers(); others?.update(camera, dt, performance.now(), myself(), !!ui.get().hint, together.ride ? { with: together.ride.with, done: (car) => along(car, dt) } : null); if (sits?.on && !together.ride) along(null, dt)
      if (walks) {
        const on = jeep?.driving ? jeep : bike?.driving ? bike : null; hearing.lamps(on, on === jeep ? !!jeep?.lights : !!bike?.lit)
        if (on) ui.set({ fly: on === bike && bike.high !== null, high: on === bike && bike.high !== null ? Math.round(bike.high) : null, kmh: Math.round(on.kmh), bike: on === bike && small(bike.kind), view: on.view === 'driver' ? 'eyes' : 'behind', horn: on === jeep || hasHorn(bike!.kind), lamps: on === jeep ? jeep.lights : bike!.lit, tipped: on === jeep && jeep.tipped }); else if (sits?.on) ui.set({ fly: false, high: null, kmh: Math.round(sits.kmh), bike: small(sits.kind), view: sits.view === 'driver' ? 'eyes' : 'behind', horn: false, lamps: false, tipped: false }); else { const car = !!jeep?.near(focus.x, focus.z), near = nearest(focus.x, focus.z), seat = others?.offer(focus.x, focus.z) ?? null, old = ui.get().offer, /* what is one's own goes first when it is nearer */ ownFar = Math.min(near?.far ?? Infinity, car ? Math.max(Math.hypot(jeep!.place.x - focus.x, jeep!.place.z - focus.z) - 1, 0) : Infinity), offer = !seat || ownFar < seat.far ? null : old?.id === seat.id && old.name === seat.name && old.bike === seat.bike ? old : { id: seat.id, name: seat.name, bike: seat.bike }; const first = near && !(car && Math.hypot(jeep!.place.x - focus.x, jeep!.place.z - focus.z) < near.far) ? near.kind : null; ui.set({ offer, fly: flies(first), high: null, beside: car || !!near, take: first === 'gun', bike: !!first && first !== 'gun' && small(first), view: person!.view, lies: person!.lies, scope: Math.round(person!.power * 10) / 10 }) }
        const was = caught; caught = bike?.caught ? caught + dt : 0; if (was < 0.8 && caught >= 0.8) say('A tree or a house is below you. Fly to a free place to land.', { stays: 5 })
        // Where it is now, in case the page is closed while somebody rides.
        if (rides && !theirs && since > remember) { remember = since + 10; parked(rides, own.at(rides, focus.x, focus.z, bike!.heading, under(focus))) }
        const step: Under = person!.walker.deep > 0.05 ? 'water' : person!.walker.on === 'hard' ? 'tar' : air.trees > 0.3 ? 'grass' : 'earth'; hearing.moves(goer === person ? person!.walker : null, step)
        for (const f of person!.feet) if (f.hit && person!.visible) sound.step(step, Math.min(1, 0.25 + person!.speed / 6))
        if (bike?.driving) sound.jeep({ on: true, speed: Math.min(1, Math.abs(bike.speed) / 27), gas: bike.load, ground: bike.on, kind: bike.kind, brakes: bike.rules.braking, slip: bike.rules.braking ? 0.42 : 0 })
        else if (sits?.on) sound.jeep({ on: true, speed: Math.min(1, Math.abs(sits.speed) / 27), gas: sits.load, ground: 'tar', kind: sits.kind })
        else if (jeep) sound.jeep({ on: jeep.driving, speed: Math.min(1, Math.abs(jeep.speed) / 27), gas: jeep.driving ? jeep.load : 0, ground: jeep.on === 'tar' ? 'tar' : 'earth', brakes: jeep.rules.braking, slip: jeep.driving ? jeep.slip : 0 })
        if (since > look2) { look2 = since + 0.5; listenAround(focus.x, focus.y, focus.z) }
      }
      const here = toPlace(land.frame, focus.x, focus.z); weather.update(here, dt, walks ? focus.y : undefined)
      const w = weather.now(); own.update(camera, focus, dt, look.night.value); shared.update(focus, dt, { night: look.night.value, amount: level < 0 ? 1 : (level as 0 | 1 | 2), big: !!jeep?.driving })
      // One reads on foot, or when one rolls slowly by.
      if (walks && since > readAgain) { readAgain = since + 0.25; const old = ui.get().reading, d = camera.getWorldDirection(new THREE.Vector3()), now = (ui.get().kmh ?? 0) > 12 ? null : shared.reading(focus.x, focus.z, Math.atan2(d.x, -d.z), old?.spot ?? null); if (now?.spot !== old?.spot || now?.card !== old?.card) ui.set({ reading: now }) }
      sky.set(w.weather, since < 4 ? 0 : 6); const light = hour.at(here, Date.now(), byDay(), dt, ui.get().calm); const seen = hunting.at ?? focus; sky.update({ camera, focus: seen, place: here, at: light, dt })
      if (walks) life.update(camera, focus, dt, sky.now, sunFrom(here, light).y)
      // Already while the land is made, so that the bodies are there when the visitor is.
      animals.update(camera, focus, slow, { night: look.night.value, jeep: bike?.driving ? bike : jeep, prey: !!walks && goer === person && hunting.prey }); hunting.growls(); const near_ = others?.around(); alive.update(slow, { focus, night: look.night.value, amount: level < 0 ? 1 : level, owner: walks ? { x: focus.x, y: focus.y, z: focus.z, speed: Math.abs(goer!.speed), heading: goer!.heading, drives: goer !== person } : null, vehicle: driven(), people: near_?.people, cars: near_?.cars }, !!walks); if (jeep) jeep.input.brake = (animals.brake || thumb) && jeep.driving; if (bike) bike.input.brake = (animals.brake || thumb) && bike.driving
      if (walks) { air.wind = Math.min(1, sky.wind() / 55); air.rain = Math.min(1, Math.sqrt(w.weather.rain / 18)) * (roof ? 0.6 : 1) * (1 - snowShare(w.weather)); air.night = look.night.value; air.warm = Math.min(1, Math.max(0, (w.weather.temperature - 6) / 20)); air.morning = morningAt(here, +light); air.homes = hearing.homes(focus.x, focus.z, since); hearing.update(others?.motors() ?? [], person!.walker.on === 'hard'); sound.air(air) }
      look.hazeTo.value *= 0.35 + 0.65 * ui.get().sees; look.hazeFrom.value *= 0.35 + 0.65 * ui.get().sees
      grass.update(camera, seen, dt)
      ui.set({ weather: ((o) => { const a = ui.get().weather; return a && a.symbol === o.symbol && a.words === o.words && a.missing === o.missing && a.failed === o.failed && a.zone === o.zone && Math.abs(a.age - o.age) < 60 ? a : o })({ symbol: byDay() ? (w.symbol === 'moon' ? 'sun' : w.symbol === 'moonCloud' ? 'sunCloud' : w.symbol) : w.symbol, words: w.words, temperature: w.weather.temperature, wind: w.weather.wind, rain: w.weather.rain, humidity: w.weather.humidity, age: w.age, missing: w.missing, failed: w.failed, zone: w.weather.zone, gusts: w.weather.gusts, sight: w.weather.sight }) })
      // A made-up day must not pass for the real one. Said once, and not over something that waits for an answer.
      free = walks && !ui.get().hint ? free + dt : 0; if (w.failed !== unknown && (!w.failed || free > 3)) { unknown = w.failed; if (unknown) say('The real weather is not known just now. It is asked for again soon.', { stays: 7 }) }
      if (walks && since > nameAgain) { nameAgain = since + 1; const n = nameAt(land.pieces(), land.frame, focus.x, focus.z); if (n && n !== named) { named = n; ui.set({ name: n }) } }
      const m = land.message(); if (phase === 'walking' && m !== told) { told = m; say(m) }
    },
    resize(w, h) { camera.aspect = w / h; camera.updateProjectionMatrix() },
    heading: () => { const d = camera.getWorldDirection(new THREE.Vector3()); return (Math.atan2(d.x, -d.z) * 180) / Math.PI },
    north: () => goes()?.face(0),
    nextView: () => goes()?.nextView(),
    tilt: (x, y, dt) => { if (phase === 'walking') goes()?.tilt(x, y, dt) },
    zoom: (by) => goes()?.zoom(by),
    stick(x, y, run) { const on = goes(); if (person) Object.assign(person.input, on !== person ? { x: 0, y: 0, run: false } : { x, y, run }); for (const c of [jeep, bike]) if (c) Object.assign(c.input, on === c ? { gas: y, steer: x } : { gas: 0, steer: 0 }) },
    wear: (d) => void wear(d), gesture(name) { if (person && goes() === person) person.does = person.does === name ? null : name },
    jump() { if (person && goes() === person) person.input.jump = true }, lie(on) { if (person && goes() === person) person.lies = on ?? !person.lies }, brake(on) { thumb = on }, rise(to) { if (bike) bike.input.rise = to }, horn: honk,
    lamps() { if (jeep?.driving) jeep.lights = !jeep.lights; else if (bike?.driving) bike.light(!bike.lit) }, lift() { if (jeep?.driving) jeep.upright() },
    level(l) { if (l === level) return; level = l; plantAmount.value = [0.3, 0.6, 1][l]; life.amount([0.4, 0.7, 1][l]); animals.amount([0.25, 0.4, 0.55][l]); sky.quality([{ shadow: 1024, reach: 45, clouds: 96 }, { shadow: 1024, reach: 60, clouds: 64 }, { shadow: 2048, reach: 80, clouds: 48 }][l]) },
    jeep: jeepNow, ride: rideNow, shoot: shootNow, scope: scopeNow, pack: packNow, putDown: () => { if (!hunting.busy) putDown() }, rides: () => rides, veil: () => veil, still: () => phase === 'walking' && !person?.does && !hunting.lively && Math.abs(goes()?.speed ?? 0) < 0.05 && !others?.spots().length,
    world(near, keep) { around = near; shared.show(near, keep) }, pets: alive.pets,
    assets(list) { mine = list; if (rides && !theirs && !list.some((a) => a.id === rides && a.at)) getOff(false); if (armed && !armed.theirs && !list.some((a) => a.id === armed!.id && a.at)) putDown(false); own.show(list); warm() },
    ahead(wide) {
      const p = goes(), c = camera.getWorldDirection(new THREE.Vector3()), to = p ? Math.atan2(c.x, -c.z) : 0, far = 2.2 + wide * 0.6 + (jeep?.driving || sits?.on ? 3 : bike?.driving ? 1.5 : 0), a = p?.place ?? at, room = Math.min(wide / 2, 4) + 0.15
      // Not in a wall, not in a tree, and not behind a wall: to the right, to the left, and then farther around.
      for (const turn of [0.42, -0.42, 0, 0.9, -0.9, 1.5, -1.5, 2.2, -2.2, Math.PI]) {
        const s = Math.sin(to + turn), k = -Math.cos(to + turn), x = a.x + s * far, z = a.z + k * far, y = p?.place.y ?? land.height(a.x, a.z); if (y === null || land.height(x, z) === null) continue
        if (!physics || (!physics.inHouse(x, z, room) && !physics.atTrunk(x, z, room) && physics.free({ x: a.x, y: y + 1, z: a.z }, { x: s, y: 0, z: k }, far) >= far)) return { ...toPlace(land.frame, x, z), turn: Math.round(((to + turn) * 180) / Math.PI + 180), ...(p && under({ x, y: p.place.y, z }) && { low: true }) }
      }
      return null
    },
    here: () => { const p = middle(); return toPlace(land.frame, p.x, p.z) },
    seat(sign) {
      const o = ui.get().offer; if (!o || !others?.seat(o.id, seatAt)) return
      // What is behind the eyes, or far out of the picture, is shown at that side. style.css keeps the sign in the picture.
      const p = seatAt.applyMatrix4(camera.matrixWorldInverse), side = Math.sign(p.x) || 1, behind = p.z > -0.3; if (!behind) p.applyMatrix4(camera.projectionMatrix)
      const x = behind ? side * 2 : Math.min(2, Math.max(-2, p.x)), y = behind ? 0 : Math.min(2, Math.max(-2, p.y)); sign.style.setProperty('--x', `${(((x + 1) / 2) * innerWidth).toFixed(1)}px`); sign.style.setProperty('--y', `${(((1 - y) / 2) * innerHeight).toFixed(1)}px`)
    },
    map(canvas, big) { const p = goes(); if (p) drawMap(canvas, land.pieces(), land.frame, p.place.x, p.place.z, p.heading, big ? 1200 : 260, big, null, [...own.spots(), ...shared.spots(), ...alive.spots()], others?.spots()) },
    beside(id) {
      if (hunting.busy) return false
      const s = others?.spots().find((o) => o.id === id); if (!s || !person || phase !== 'walking' || land.height(s.x, s.z) === null || Math.hypot(s.x - goes()!.place.x, s.z - goes()!.place.z) > 1500) return false
      if (jeep?.driving) jeepNow(); getOff(); if (!stepOut()) return false; return person.stand(s.x + Math.cos(s.heading) * 1.4, s.z + Math.sin(s.heading) * 1.4, s.heading, s.y)
    },
    before(p, deep) {
      if (hunting.busy) return false
      const m = toMetres(land.frame, p), a = (p.turn * Math.PI) / 180, d = (shared.front(p) ?? deep / 2) + 3.4; if (!person || phase !== 'walking' || land.height(m.x, m.z) === null || Math.hypot(m.x - goes()!.place.x, m.z - goes()!.place.z) > 1500) return false
      if (jeep?.driving) jeepNow(); getOff(); if (!stepOut()) return false; return person.stand(m.x + Math.sin(a) * d, m.z - Math.cos(a) * d, a + Math.PI)
    },
    correct(x, y) { if (!person || hunting.busy) return; if (jeep?.driving) jeepNow(); getOff(); if (!stepOut()) return; const to = { x: person.place.x + x * 1200, z: person.place.z + y * 1200 }, road = standOnRoad(land.pieces(), land.frame, to.x, to.z); if (road && Math.hypot(road.x - to.x, road.z - to.z) < 60) person.stand(road.x, road.z, road.heading); else person.stand(to.x, to.z, person.heading); ui.set({ bigMap: false }) },
    numbers: () => ({ ...land.numbers(), ...sharp?.numbers(), ...shared.numbers(), 'living things': ((n) => `${n.creatures}, ${n.mine} moved here, ${n.triangles} triangles`)(alive.numbers()), snow: Math.round(look.snow.value), animals: animals.beasts.filter((b) => b.on && b.shown > 0.05).map((b) => ({ kind: b.name, x: b.x, z: b.z, far: Math.hypot(b.x - (goes()?.place ?? home).x, b.z - (goes()?.place ?? home).z) })).sort((a, b) => a.far - b.far).map((a) => { const p = goes()?.place ?? home; return `${a.kind} ${a.far.toFixed(0)} m ${Math.round((Math.atan2(a.x - p.x, p.z - a.z) * 180) / Math.PI)}`; }).join(', '), birds: life.who().join(', '), 'called last': hearing.called, ...(person ? { 'person at': `${person.place.x.toFixed(0)}, ${person.place.y.toFixed(1)}, ${person.place.z.toFixed(0)}` } : {}) }),
    show: (kind, far) => animals.show(kind, far), targets: animals.targets,
    dispose() { gone = true; hunting.dispose(); sharp?.dispose(); together.parked(null); together.leave(); gun?.dispose(); others?.dispose(); reals.dispose(); alive.dispose(); if (rides && bike) { const { x, z } = bike.place, low = under(bike.place); if (theirs) shared.back(rides, x, z, bike.heading, low); else parked(rides, own.at(rides, x, z, bike.heading, low)) } bike?.dispose(); sits?.dispose(); own.dispose(); shared.dispose(); for (const end of listen) end(); sound.jeep({ on: false, speed: 0, gas: 0, ground: 'tar' }); ui.set({ kmh: null, beside: false, offer: null, guest: null, bike: false, horn: false, lamps: false, tipped: false, lies: false, gun: false, bag: null, scope: 0, fly: false, high: null, take: false, reading: null }); animals.dispose(); jeep?.dispose(); person?.dispose(); for (const b of before.splice(0)) b.dispose(); body?.dispose(); physics?.dispose(); plain.dispose(); grass.dispose(); life.dispose(); sky.dispose(); weather.dispose(); land.dispose(); scene.clear() },
  }
}
let told: string | null = null
