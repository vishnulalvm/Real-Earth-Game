/** One visit to a place: the land there, its sky, the making of it in front of the visitor, and the person who walks. It is loaded only when a place is chosen. */
import * as THREE from 'three'
import { createLand } from '../world/land'
import { createMaking } from '../world/making'
import { setMakingBase } from '../ground/material'
import { makingPlain } from '../ground/plain'
import { createSharp, type Sharp } from '../ground/sharp'
import { makeLook } from '../world/look'
import { LAYERS, MADE } from '../world/parts'
import { frameAt, toMetres, toPlace, type Place } from '../world/geo'
import { createSky } from '../sky/sky'
import { createLife } from '../sky/life'
import { createAnimals } from '../animals/animals'
import { sunFrom } from '../sky/sun'
import { createWeather, snowShare } from '../data/weather'
import { createPhysics, physicsProgram } from '../person/physics'
import { createPerson } from '../person/person'
import { createJeep, type Jeep } from '../person/jeep'
import { jeepShapes } from '../person/jeep-shape'
import { createBike, type Bike } from '../person/bike'
import { createGrass } from '../plants/grass'
import { plantAmount } from '../plants/amount'
import { nameAt, standOnRoad } from '../built/where'
import { drawMap } from '../built/map'
import { dryPlace } from './dry'
import { createHour } from './hour'
import { HANDHELD } from './device'
import { byDay, say, ui } from '../ui/store'
import { createAssets } from '../assets/assets'
import type { Asset, Spot } from '../assets/shelf'
import { freeSpots } from '../together/beside'
import { createOthers, type Others } from '../together/others'
import type { Together } from '../together/together'
import type { Sound } from '../sound/sound'
import type { Part } from '../sound/shots'

const HIGH = 620, WIDE = 760, FALL = 2600
const ease = (t: number) => t * t * (3 - 2 * t)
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
  zoom: (by: number) => void
  /** The left thumb, -1 .. 1 to the right and forward. */
  stick: (x: number, y: number, run: boolean) => void
  /** The large buttons for the right thumb: what Space, H, L and R do. `lift`: a jeep that lies on its side stands again. */
  jump: () => void; /** Lies down or gets up. Without a word: the other one of both. */ lie: (on?: boolean) => void; brake: (on: boolean) => void; horn: () => void; lamps: () => void; lift: () => void
  map: (canvas: HTMLCanvasElement, big: boolean) => void
  /** A tap on the large map, -0.5 .. 0.5 from its middle. */
  correct: (x: number, y: number) => void
  /** Calls the jeep, gets in or out. */
  jeep: () => void
  /** Gets on what stands beside, or off again: the jeep, or a bike of the visitor. */
  ride: () => void
  /** The one of the visitor's things on which one sits. */
  rides: () => string | null
  /** The visitor's own things: those that have a place stand there. */
  assets: (list: Asset[]) => void
  /** A spot before the visitor for something so many metres wide, a little to the side so that one does not stand in front of it. It looks back at the visitor. null: there is no room. */
  ahead: (wide: number) => Spot | null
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
  dispose: () => void
}

/** Fetches what the land needs besides, before anybody has said that they really go. */
export const fetchAhead = () => physicsProgram()

/** `parked`: one of the visitor's things was ridden to another place, and should be found there again. */
export function openVisit({ renderer, dom, place, sound, parked, together }: { renderer: THREE.WebGLRenderer; dom: HTMLElement; place: Place; sound: Sound; parked: (id: string, at: Spot) => void; together: Together }): Visit {
  const calm = ui.get().calm, scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.15, 40_000), look = makeLook()
  const frame = frameAt(place), at = toMetres(frame, place), home = new THREE.Vector3(at.x, 0, at.z)
  look.from.value.set(at.x, at.z); for (const l of LAYERS) look.made[l].value = 0
  let roof = false, jeep: Jeep | null = null, bike: Bike | null = null, others: Others | null = null, rides: string | null = null, thumb = false, remember = 0, mine: Asset[] = [], heard: Part | null = null, look2 = 0; const air = { wind: 0, rain: 0, night: 0, trees: 0, warm: 0, water: 0, morning: 0 }
  const land = createLand({ scene, look, place }), sky = createSky({ scene, renderer, look, calm, height: land.height, covered: () => roof, thunder: (m) => sound.thunder(m) }), weather = createWeather({}), making = createMaking({ calm })
  const hour = createHour(byDay()), life = createLife({ scene, look, calm, height: land.height, region: () => ({ lat: place.lat, lon: place.lon, green: 0.35 + 0.65 * air.trees }), ground: land }), grass = createGrass({ scene, look, ground: land }), animals = createAnimals({ scene, look, ground: land, calm, place })
  let person: Awaited<ReturnType<typeof createPerson>> | null = null, physics: Awaited<ReturnType<typeof createPhysics>> | null = null, gone = false
  let phase: 'waiting' | 'making' | 'landing' | 'walking' = 'waiting', turn = -0.6, since = 0, waited = 0, high = FALL, ended: ((e: Ending) => void) | null = null, heightKnown = false, named = '', nameAgain = 0, unknown = false, free = 0
  // Lines of light before any land is there. Each real square takes the place of one.
  const w = land.frame.side, plain = makingPlain(look, w, Math.floor(at.x / w) * w, Math.floor(at.z / w) * w); scene.add(plain.group); let made = false, told2 = false, veil = 0, level = -1
  const listen = [land.onPieces(() => { if (!made) for (const p of land.pieces()) plain.take(p.x, p.z) }), land.onShift((x, z) => { home.x += x; home.z += z; at.x += x; at.z += z; sky.moved(x, z); life.moved(x, z); animals.moved(x, z) })]
  const breath = () => new Promise<void>((f) => setTimeout(f, 20))
  void createPhysics(land).then(async (p) => { if (gone) return p.dispose(); physics = p; animals.solid(p); person = createPerson({ scene, camera, ground: land, look, dom, calm, physics: p }); person.visible = false; person.enabled = false
    // The jeep waits out of sight, so that nothing has to be prepared when it is called.
    // It is built piece by piece, and the picture goes on in between.
    const shapes = await jeepShapes(breath); if (gone) return
    jeep = createJeep({ scene, camera, ground: land, look, dom, calm, physics: p, shapes }); jeep.onHorn((on) => { if (on) honk() }); if (jeep.bed.parent) renderer.compileAsync(jeep.bed.parent, camera, scene).catch(() => {})
    await breath(); if (gone) return
    bike = createBike({ scene, camera, ground: land, look, dom, calm, physics: p, lamp: jeep }); bike.onHorn(honk); warm()
    others = createOthers({ scene, look, ground: land, physics: p, calm, people: together.people, level: () => level, shapes: jeep.shapes, prepare: (thing) => renderer.compileAsync(thing, camera, scene) }) })
  function honk(): void { const on = jeep?.driving ? jeep : bike?.driving && bike.kind === 'motorbike' ? bike : null; if (on) { sound.horn(); animals.horn(on.place.x, on.place.z) } }
  /** Who moves through the world now. */
  const goes = () => (jeep?.driving ? jeep : bike?.driving ? bike : person)
  /** Under a bridge, or in a gallery: what is put down there does not belong on top of it. */
  const under = (p: { x: number; y: number; z: number }) => { const top = physics?.level(p.x, p.z); return !!top && top - p.y > 1.6 }
  const lies = new THREE.Euler(0, 0, 0, 'YXZ')
  /** For the people who are near: where one is and how one moves. */
  function tellOthers(): void {
    const g = goes(), now = performance.now(); if (phase !== 'walking' || !g || !person) return
    const { zero, side } = land.frame, h = g.heading, base = { x: zero.x + g.place.x / side, y: zero.y + g.place.z / side, high: g.place.y, heading: h, look: h, vx: Math.sin(h) * g.speed, vz: -Math.cos(h) * g.speed, pitch: 0, roll: 0, bar: 0, deep: 0, grounded: true, lights: false, brakes: false, lies: false }
    if (jeep?.driving) { lies.setFromQuaternion(jeep.rules.q); together.here({ ...base, what: 'jeep', pitch: lies.x, roll: lies.z, bar: jeep.rules.wheels[0].turn, lights: jeep.lights, brakes: jeep.rules.braking }, now) }
    else if (bike?.driving) together.here({ ...base, what: bike.kind, pitch: bike.rules.pitch, roll: -bike.rules.lean, bar: bike.rules.bar, lights: bike.lit, brakes: bike.rules.braking }, now)
    else { const w = person.walker; together.here({ ...base, what: 'walks', look: person.look, vx: w.vx, vz: w.vz, deep: w.deep, grounded: w.grounded, lies: w.lies }, now) }
  }
  /** What one says stands over one's own head too. Through the eyes there is no head: then the page shows it as a line. */
  const myself = () => { const g = goes(); return phase !== 'walking' || !g || g.view === 'eyes' || g.view === 'driver' ? null : { place: g.place, up: g === jeep ? 2.15 : g === person && person?.lies ? 0.95 : 1.98, words: ui.get().heard } }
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
    if (phase !== 'walking' || !person || !physics || !jeep) return
    if (bike?.driving) getOff(); if (jeep.driving) { const p = jeep.leave(); person.stand(p.x, p.z, p.heading, p.y); person.visible = true; person.enabled = true; leftJeep(); return ui.set({ kmh: null }) }
    if (!jeep.near(person.place.x, person.place.z)) {
      const road = standOnRoad(land.pieces(), land.frame, person.place.x, person.place.z), near = road && Math.hypot(road.x - person.place.x, road.z - person.place.z) < 45, h = near ? road.heading : person.heading, x = near ? road.x : person.place.x, z = near ? road.z : person.place.z
      if (![5, 9, 0, -6, 14].some((d) => jeep!.park(x + Math.sin(h) * d, z - Math.cos(h) * d, h, person!.place.y))) return say('There is no room for the jeep here. Walk to a road first.', { stays: 5 })
    }
    person.enabled = false; person.visible = false; jeep.take(); leftJeep(); ui.set({ kmh: 0, beside: false, lies: false })
    if (!localStorage.getItem('drove')) { say(matchMedia('(pointer: coarse)').matches ? 'Left thumb: forward and back. Right thumb: left and right.' : 'W A S D to drive, E to get out, H for the horn', { stays: 6 }); try { localStorage.setItem('drove', '1') } catch { /* fine */ } }
  }
  function getOff(save = true): void {
    if (!bike?.driving || !person || !rides) return
    const p = bike.leave(), at = own.back(rides, bike.place.x, bike.place.z, bike.heading, under(bike.place)); if (save) parked(rides, at); rides = null
    person.stand(p.x, p.z, p.heading, p.y); person.visible = true; person.enabled = true; ui.set({ kmh: null })
  }
  function rideNow(): void {
    if (phase !== 'walking' || !person) return
    if (jeep?.driving) return jeepNow(); if (bike?.driving) return getOff()
    const { x, z } = person.place, near = own.near(x, z), car = !!jeep?.near(x, z); if (!near || !bike || (car && Math.hypot(jeep!.place.x - x, jeep!.place.z - z) < near.far)) { if (car) jeepNow(); return }
    const o = own.take(near.id); if (!o) return
    if (!bike.take({ ...o, near: person.place.y, heading: person.look })) { own.back(near.id, o.x, o.z, person.look, false); return }
    rides = near.id; remember = since + 10; person.enabled = false; person.visible = false; ui.set({ kmh: 0, beside: false, bike: true, lies: false })
    if (!localStorage.getItem('rode')) { say(matchMedia('(pointer: coarse)').matches ? 'Left thumb: forward and back. Right thumb: left and right.' : `W A S D to ride, Space to brake, E to get off${o.kind === 'motorbike' ? ', H for the horn' : ''}`, { stays: 6 }); try { localStorage.setItem('rode', '1') } catch { /* fine */ } }
  }
  const own = createAssets({ scene, ground: land, calm, level: (x, z, low) => { const h = land.height(x, z); return h === null ? null : physics?.level(x, z, low ? h : undefined) ?? h }, say: (text) => say(text, { stays: 6 }) })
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
    skip: () => making.skip(),
    update(dt) {
      look.time.value += dt; since += dt
      const walks = phase === 'walking' && person, focus = jeep?.driving ? jeep.place : bike?.driving ? bike.place : person?.visible ? person.place : home, goer = goes()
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
      physics?.around(jeep?.here && !jeep.driving ? [focus, jeep.place] : [focus]); person?.update(dt); jeep?.update(dt); bike?.update(dt); tellOthers(); others?.update(camera, dt, performance.now(), myself(), !!ui.get().hint)
      if (walks) {
        const on = jeep?.driving ? jeep : bike?.driving ? bike : null
        if (on) ui.set({ kmh: Math.round(on.kmh), bike: on === bike, view: on.view === 'driver' ? 'eyes' : 'behind', horn: on === jeep || bike!.kind === 'motorbike', lamps: on === jeep ? jeep.lights : bike!.lit, tipped: on === jeep && jeep.tipped }); else { const car = !!jeep?.near(focus.x, focus.z), near = own.near(focus.x, focus.z); ui.set({ beside: car || !!near, bike: !!near && !(car && Math.hypot(jeep!.place.x - focus.x, jeep!.place.z - focus.z) < near.far), view: person!.view, lies: person!.lies }) }
        // Where it is now, in case the page is closed while somebody rides.
        if (rides && since > remember) { remember = since + 10; parked(rides, own.at(rides, focus.x, focus.z, bike!.heading, under(focus))) }
        for (const f of person!.feet) if (f.hit && person!.visible) sound.step(person!.walker.deep > 0.05 ? 'water' : person!.walker.on === 'hard' ? 'tar' : air.trees > 0.3 ? 'grass' : 'earth', Math.min(1, 0.25 + person!.speed / 6))
        if (bike?.driving) sound.jeep({ on: true, speed: Math.min(1, Math.abs(bike.speed) / 27), gas: bike.load, ground: bike.on, tone: bike.kind === 'motorbike' ? 1.45 : 0 })
        else if (jeep) sound.jeep({ on: jeep.driving, speed: Math.min(1, Math.abs(jeep.speed) / 27), gas: jeep.driving ? jeep.load : 0, ground: jeep.on === 'tar' ? 'tar' : 'earth' })
        if (since > look2) { look2 = since + 0.5; listenAround(focus.x, focus.y, focus.z) }
      }
      const here = toPlace(land.frame, focus.x, focus.z); weather.update(here, dt, walks ? focus.y : undefined)
      const w = weather.now(); own.update(camera, focus, dt)
      sky.set(w.weather, since < 4 ? 0 : 6); const light = hour.at(here, Date.now(), byDay(), dt, ui.get().calm); sky.update({ camera, focus, place: here, at: light, dt })
      if (walks) life.update(camera, focus, dt, sky.now, sunFrom(here, light).y)
      // Already while the land is made, so that the bodies are there when the visitor is.
      animals.update(camera, focus, dt, { night: look.night.value, jeep: bike?.driving ? bike : jeep }); if (jeep) jeep.input.brake = (animals.brake || thumb) && jeep.driving; if (bike) bike.input.brake = (animals.brake || thumb) && bike.driving
      if (walks) { air.wind = Math.min(1, sky.wind() / 55); air.rain = Math.min(1, Math.sqrt(w.weather.rain / 18)) * (roof ? 0.6 : 1) * (1 - snowShare(w.weather)); air.night = look.night.value; air.warm = Math.min(1, Math.max(0, (w.weather.temperature - 6) / 20)); sound.air(air) }
      look.hazeTo.value *= 0.35 + 0.65 * ui.get().sees; look.hazeFrom.value *= 0.35 + 0.65 * ui.get().sees
      grass.update(camera, focus, dt)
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
    zoom: (by) => goes()?.zoom(by),
    stick(x, y, run) { const on = goes(); if (person) Object.assign(person.input, on !== person ? { x: 0, y: 0, run: false } : { x, y, run }); for (const c of [jeep, bike]) if (c) Object.assign(c.input, on === c ? { gas: y, steer: x } : { gas: 0, steer: 0 }) },
    jump() { if (person && goes() === person) person.input.jump = true }, lie(on) { if (person && goes() === person) person.lies = on ?? !person.lies }, brake(on) { thumb = on }, horn: honk,
    lamps() { if (jeep?.driving) jeep.lights = !jeep.lights; else if (bike?.driving) bike.light(!bike.lit) }, lift() { if (jeep?.driving) jeep.upright() },
    level(l) { if (l === level) return; level = l; plantAmount.value = [0.3, 0.6, 1][l]; life.amount([0.4, 0.7, 1][l]); animals.amount([0.25, 0.4, 0.55][l]); sky.quality([{ shadow: 1024, reach: 45, clouds: 96 }, { shadow: 1024, reach: 60, clouds: 64 }, { shadow: 2048, reach: 80, clouds: 48 }][l]) },
    jeep: jeepNow, ride: rideNow, rides: () => rides, veil: () => veil, still: () => phase === 'walking' && Math.abs(goes()?.speed ?? 0) < 0.05 && !others?.spots().length,
    assets(list) { mine = list; if (rides && !list.some((a) => a.id === rides && a.at)) getOff(false); own.show(list); warm() },
    ahead(wide) {
      const p = goes(), c = camera.getWorldDirection(new THREE.Vector3()), to = p ? Math.atan2(c.x, -c.z) : 0, far = 2.2 + wide * 0.6 + (jeep?.driving ? 3 : bike?.driving ? 1.5 : 0), a = p?.place ?? at, room = Math.min(wide / 2, 4) + 0.15
      // Not in a wall, not in a tree, and not behind a wall: to the right, to the left, and then farther around.
      for (const turn of [0.42, -0.42, 0, 0.9, -0.9, 1.5, -1.5, 2.2, -2.2, Math.PI]) {
        const s = Math.sin(to + turn), k = -Math.cos(to + turn), x = a.x + s * far, z = a.z + k * far, y = p?.place.y ?? land.height(a.x, a.z); if (y === null || land.height(x, z) === null) continue
        if (!physics || (!physics.inHouse(x, z, room) && !physics.atTrunk(x, z, room) && physics.free({ x: a.x, y: y + 1, z: a.z }, { x: s, y: 0, z: k }, far) >= far)) return { ...toPlace(land.frame, x, z), turn: Math.round(((to + turn) * 180) / Math.PI + 180), ...(p && under({ x, y: p.place.y, z }) && { low: true }) }
      }
      return null
    },
    here: () => { const p = jeep?.driving ? jeep.place : bike?.driving ? bike.place : person?.visible ? person.place : home; return toPlace(land.frame, p.x, p.z) },
    map(canvas, big) { const p = goes(); if (p) drawMap(canvas, land.pieces(), land.frame, p.place.x, p.place.z, p.heading, big ? 1200 : 260, big, null, own.spots(), others?.spots()) },
    beside(id) {
      const s = others?.spots().find((o) => o.id === id); if (!s || !person || phase !== 'walking' || land.height(s.x, s.z) === null || Math.hypot(s.x - goes()!.place.x, s.z - goes()!.place.z) > 1500) return false
      if (jeep?.driving) jeepNow(); getOff(); return person.stand(s.x + Math.cos(s.heading) * 1.4, s.z + Math.sin(s.heading) * 1.4, s.heading, s.y)
    },
    correct(x, y) { if (!person) return; if (jeep?.driving) jeepNow(); getOff(); const to = { x: person.place.x + x * 1200, z: person.place.z + y * 1200 }, road = standOnRoad(land.pieces(), land.frame, to.x, to.z); if (road && Math.hypot(road.x - to.x, road.z - to.z) < 60) person.stand(road.x, road.z, road.heading); else person.stand(to.x, to.z, person.heading); ui.set({ bigMap: false }) },
    numbers: () => ({ ...land.numbers(), ...sharp?.numbers(), snow: Math.round(look.snow.value), animals: animals.beasts.filter((b) => b.on && b.shown > 0.05).map((b) => ({ kind: b.name, x: b.x, z: b.z, far: Math.hypot(b.x - (goes()?.place ?? home).x, b.z - (goes()?.place ?? home).z) })).sort((a, b) => a.far - b.far).map((a) => { const p = goes()?.place ?? home; return `${a.kind} ${a.far.toFixed(0)} m ${Math.round((Math.atan2(a.x - p.x, p.z - a.z) * 180) / Math.PI)}`; }).join(', '), birds: life.who().join(', '), ...(person ? { 'person at': `${person.place.x.toFixed(0)}, ${person.place.y.toFixed(1)}, ${person.place.z.toFixed(0)}` } : {}) }),
    dispose() { gone = true; sharp?.dispose(); together.parked(null); together.leave(); others?.dispose(); if (rides && bike) parked(rides, own.at(rides, bike.place.x, bike.place.z, bike.heading, under(bike.place))); bike?.dispose(); own.dispose(); for (const end of listen) end(); sound.jeep({ on: false, speed: 0, gas: 0, ground: 'tar' }); ui.set({ kmh: null, beside: false, bike: false, horn: false, lamps: false, tipped: false, lies: false }); animals.dispose(); jeep?.dispose(); person?.dispose(); physics?.dispose(); plain.dispose(); grass.dispose(); life.dispose(); sky.dispose(); weather.dispose(); land.dispose(); scene.clear() },
  }
}
let told: string | null = null
