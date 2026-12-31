/** One visit to a place: the land there, its sky, the making of it in front of the visitor, and the person who walks. It is loaded only when a place is chosen. */
import * as THREE from 'three'
import { createLand } from '../world/land'
import { createMaking } from '../world/making'
import { setMakingBase } from '../ground/material'
import { makingPlain } from '../ground/plain'
import { makeLook } from '../world/look'
import { LAYERS, MADE } from '../world/parts'
import { frameAt, toMetres, toPlace, type Place } from '../world/geo'
import { createSky } from '../sky/sky'
import { createLife } from '../sky/life'
import { sunFrom } from '../sky/sun'
import { createWeather, symbolFor, wordsFor } from '../data/weather'
import { createPhysics } from '../person/physics'
import { createPerson } from '../person/person'
import { createJeep, type Jeep } from '../person/jeep'
import { createGrass } from '../plants/grass'
import { plantAmount } from '../plants/amount'
import { nameAt, standOnRoad } from '../built/where'
import { drawMap } from '../built/map'
import { dryPlace } from './dry'
import { createHour } from './hour'
import { say, ui } from '../ui/store'
import { createElement } from 'react'
import type { Farm } from '../farm/farm'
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
  map: (canvas: HTMLCanvasElement, big: boolean) => void
  /** A tap on the large map, -0.5 .. 0.5 from its middle. */
  correct: (x: number, y: number) => void
  /** Calls the jeep, gets in or out. */
  jeep: () => void
  /** A season of rice, here. All of it is loaded only now. */
  farm: () => Promise<void>
  leaveFarm: () => void
  /** How much is drawn: 2 everything .. 0 the least. May be called in each frame. */
  level: (l: 0 | 1 | 2) => void
  /** 0..1: how much of the picture is still covered, when somebody wants less movement. */
  veil: () => number
  /** Where the visitor is now. */
  here: () => Place
  numbers: () => Record<string, string | number>
  dispose: () => void
}

export function openVisit({ renderer, dom, place, sound }: { renderer: THREE.WebGLRenderer; dom: HTMLElement; place: Place; sound: Sound }): Visit {
  const calm = ui.get().calm, scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.15, 40_000), look = makeLook()
  const frame = frameAt(place), at = toMetres(frame, place), home = new THREE.Vector3(at.x, 0, at.z)
  look.from.value.set(at.x, at.z); for (const l of LAYERS) look.made[l].value = 0
  let roof = false, jeep: Jeep | null = null, heard: Part | null = null, look2 = 0; const air = { wind: 0, rain: 0, night: 0, trees: 0, warm: 0, water: 0, morning: 0 }
  const land = createLand({ scene, look, place }), sky = createSky({ scene, renderer, look, calm, height: land.height, covered: () => roof, thunder: (m) => sound.thunder(m) }), weather = createWeather({}), making = createMaking({ calm })
  const hour = createHour(ui.get().day), life = createLife({ scene, look, calm, height: land.height, region: () => ({ lat: place.lat, lon: place.lon, green: 0.35 + 0.65 * air.trees }) }), grass = createGrass({ scene, look, ground: land })
  let person: Awaited<ReturnType<typeof createPerson>> | null = null, physics: Awaited<ReturnType<typeof createPhysics>> | null = null, gone = false
  let phase: 'waiting' | 'making' | 'landing' | 'walking' = 'waiting', turn = -0.6, since = 0, waited = 0, high = FALL, ended: ((e: Ending) => void) | null = null, heightKnown = false, named = '', nameAgain = 0
  // Lines of light before any land is there. Each real square takes the place of one.
  const w = land.frame.side, plain = makingPlain(look, w, Math.floor(at.x / w) * w, Math.floor(at.z / w) * w); scene.add(plain.group); let made = false, told2 = false, veil = 0, level = -1
  const listen = [land.onPieces(() => { if (!made) for (const p of land.pieces()) plain.take(p.x, p.z) }), land.onShift((x, z) => { home.x += x; home.z += z; at.x += x; at.z += z; sky.moved(x, z); life.moved(x, z) })]
  void createPhysics(land).then((p) => { if (gone) return p.dispose(); physics = p; person = createPerson({ scene, camera, ground: land, look, dom, calm, physics: p }); person.visible = false; person.enabled = false
    // The jeep waits out of sight, so that nothing has to be prepared when it is called.
    jeep = createJeep({ scene, camera, ground: land, look, dom, calm, physics: p }); jeep.onHorn((on) => { if (on) sound.horn() }); if (jeep.bed.parent) renderer.compileAsync(jeep.bed.parent, camera, scene).catch(() => {}) })

  const finish = (e: Ending) => { const f = ended; ended = null; f?.(e) }
  async function goDown(): Promise<void> {
    phase = 'landing'
    // The land can be there a moment before the physics program is.
    while (!person && !gone) await new Promise((f) => setTimeout(f, 30))
    if (gone || !person) return
    const road = standOnRoad(land.pieces(), land.frame, at.x, at.z), spot = road ?? (() => { const d = dryPlace(land.pieces(), land.frame.side, at.x, at.z); return d ? { ...d, heading: 0 } : null })()
    if (!spot) return finish(land.pieces().length ? 'water' : 'nothing')
    person.stand(spot.x, spot.z, spot.heading); person.visible = true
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
    if (jeep.driving) { const p = jeep.leave(); person.stand(p.x, p.z, p.heading); person.visible = true; person.enabled = true; return ui.set({ kmh: null }) }
    if (!jeep.near(person.place.x, person.place.z)) {
      const road = standOnRoad(land.pieces(), land.frame, person.place.x, person.place.z), near = road && Math.hypot(road.x - person.place.x, road.z - person.place.z) < 45, h = near ? road.heading : person.heading, x = near ? road.x : person.place.x, z = near ? road.z : person.place.z
      if (![5, 9, 0, -6, 14].some((d) => jeep!.park(x + Math.sin(h) * d, z - Math.cos(h) * d, h))) return say('There is no room for the jeep here. Walk to a road first.', { stays: 5 })
    }
    person.enabled = false; person.visible = false; jeep.take(); ui.set({ kmh: 0, beside: false })
    if (!localStorage.getItem('drove')) { say(matchMedia('(pointer: coarse)').matches ? 'Left thumb drives, right thumb looks around' : 'W A S D to drive, E to get out, H for the horn', { stays: 6 }); try { localStorage.setItem('drove', '1') } catch { /* fine */ } }
  }
  let farm: Farm | null = null; const trunks = land.trunks, none = look.bare.value
  if (trunks) land.trunks = (x, z, r) => { const all = trunks(x, z, r); return farm ? all.filter((t) => !farm!.bare(t.x, t.z, 2.5)) : all }
  async function farmNow(): Promise<void> {
    if (farm || phase !== 'walking' || !person) return
    const m = await import('../farm/farm'); if (gone || farm) return
    const f = farm = m.createFarm({ scene, ground: land, look, place, say, calm, jeep: () => (jeep?.here ? { x: jeep.place.x, z: jeep.place.z, driving: jeep.driving, bed: jeep.bed } : null) })
    ui.set({ farm: createElement(m.FarmPanel, { farm: f, leave: leaveFarm, calm }) })
    if (!(await f.ready) || farm !== f || !f.start) return
    if (jeep?.driving) jeepNow(); person.stand(f.start.x, f.start.z, f.start.heading)
  }
  function leaveFarm(): void { farm?.leave(); farm?.dispose(); farm = null; look.bare.value = none; say(null); ui.set({ farm: null }) }
  const key = (e: KeyboardEvent) => { if (e.code !== 'KeyE' || e.repeat || e.metaKey || e.ctrlKey || e.altKey || (e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))) return; if (farm?.act()) return; if (jeep?.driving || (jeep && person && jeep.near(person.place.x, person.place.z))) jeepNow() }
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
      const walks = phase === 'walking' && person, focus = jeep?.driving ? jeep.place : person?.visible ? person.place : home, goer = jeep?.driving ? jeep : person
      land.update({ x: focus.x, z: focus.z, dirX: walks ? Math.sin(goer!.heading) : 0, dirZ: walks ? -Math.cos(goer!.heading) : -1, speed: walks ? Math.abs(goer!.speed) : 0 }, dt, camera.position)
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
      physics?.around(jeep?.here && !jeep.driving ? [focus, jeep.place] : [focus]); person?.update(dt); jeep?.update(dt)
      if (walks) {
        if (jeep?.driving) ui.set({ kmh: Math.round(jeep.kmh) }); else ui.set({ beside: !!jeep?.near(focus.x, focus.z) })
        for (const f of person!.feet) if (f.hit && person!.visible) sound.step(person!.walker.deep > 0.05 ? 'water' : person!.walker.on === 'hard' ? 'tar' : air.trees > 0.3 ? 'grass' : 'earth', Math.min(1, 0.25 + person!.speed / 6))
        if (jeep) sound.jeep({ on: jeep.driving, speed: Math.min(1, Math.abs(jeep.speed) / 27), gas: jeep.driving ? jeep.load : 0, ground: jeep.on === 'tar' ? 'tar' : 'earth' })
        if (since > look2) { look2 = since + 0.5; listenAround(focus.x, focus.y, focus.z) }
      }
      const here = toPlace(land.frame, focus.x, focus.z); weather.update(here, dt)
      farm?.update(dt, focus); if (farm) look.bare.value = farm.rectangles
      const own = farm?.weather() ?? null, now = weather.now(), at_ = own && farm!.at(), w = own && at_ ? { ...now, weather: own, symbol: symbolFor(own, sunFrom(here, at_).y < 0), words: wordsFor(own, sunFrom(here, at_).y < 0), age: 0, missing: false } : now
      sky.set(w.weather, since < 4 ? 0 : own ? 1.5 : 6); const light = at_ ?? hour.at(here, Date.now(), ui.get().day, dt, ui.get().calm); sky.update({ camera, focus, place: here, at: light, dt })
      if (walks) life.update(camera, focus, dt, sky.now, sunFrom(here, light).y)
      if (walks) { air.wind = Math.min(1, w.weather.wind / 55); air.rain = Math.min(1, Math.sqrt(w.weather.rain / 18)) * (roof ? 0.6 : 1); air.night = look.night.value; air.warm = Math.min(1, Math.max(0, (w.weather.temperature - 6) / 20)); sound.air(air) }
      look.hazeTo.value *= 0.35 + 0.65 * ui.get().sees; look.hazeFrom.value *= 0.35 + 0.65 * ui.get().sees
      grass.update(camera, focus, dt)
      ui.set({ weather: ((o) => { const a = ui.get().weather; return a && a.symbol === o.symbol && a.words === o.words && a.missing === o.missing && Math.abs(a.age - o.age) < 60 ? a : o })({ symbol: w.symbol === 'moon' && ui.get().day ? 'sun' : w.symbol, words: w.words, temperature: w.weather.temperature, wind: w.weather.wind, rain: w.weather.rain, humidity: w.weather.humidity, age: w.age, missing: w.missing }) })
      if (walks && since > nameAgain) { nameAgain = since + 1; const n = nameAt(land.pieces(), land.frame, focus.x, focus.z); if (n && n !== named) { named = n; ui.set({ name: n }) } }
      const m = land.message(); if (phase === 'walking' && m !== told) { told = m; say(m) }
    },
    resize(w, h) { camera.aspect = w / h; camera.updateProjectionMatrix() },
    heading: () => { const d = camera.getWorldDirection(new THREE.Vector3()); return (Math.atan2(d.x, -d.z) * 180) / Math.PI },
    north: () => (jeep?.driving ? jeep : person)?.face(0),
    nextView: () => (jeep?.driving ? jeep : person)?.nextView(),
    zoom: (by) => (jeep?.driving ? jeep : person)?.zoom(by),
    stick(x, y, run) { const drives = !!jeep?.driving; if (person) Object.assign(person.input, drives ? { x: 0, y: 0, run: false } : { x, y, run }); if (jeep) Object.assign(jeep.input, drives ? { gas: y, steer: x } : { gas: 0, steer: 0 }) },
    level(l) { if (l === level) return; level = l; plantAmount.value = [0.3, 0.6, 1][l]; sky.quality([{ shadow: 1024, reach: 45, clouds: 96 }, { shadow: 1024, reach: 60, clouds: 64 }, { shadow: 2048, reach: 80, clouds: 48 }][l]) },
    jeep: jeepNow, farm: farmNow, leaveFarm, veil: () => veil,
    here: () => { const p = jeep?.driving ? jeep.place : person?.visible ? person.place : home; return toPlace(land.frame, p.x, p.z) },
    map(canvas, big) { const p = jeep?.driving ? jeep : person; if (p) drawMap(canvas, land.pieces(), land.frame, p.place.x, p.place.z, p.heading, big ? 1200 : 260, big, farm?.way, farm?.spots()) },
    correct(x, y) { if (!person) return; if (jeep?.driving) jeepNow(); const to = { x: person.place.x + x * 1200, z: person.place.z + y * 1200 }, road = standOnRoad(land.pieces(), land.frame, to.x, to.z); if (road && Math.hypot(road.x - to.x, road.z - to.z) < 60) person.stand(road.x, road.z, road.heading); else person.stand(to.x, to.z, person.heading); ui.set({ bigMap: false }) },
    numbers: () => ({ ...land.numbers(), ...(person ? { 'person at': `${person.place.x.toFixed(0)}, ${person.place.y.toFixed(1)}, ${person.place.z.toFixed(0)}` } : {}) }),
    dispose() { gone = true; if (farm) leaveFarm(); for (const end of listen) end(); sound.jeep({ on: false, speed: 0, gas: 0, ground: 'tar' }); ui.set({ kmh: null, beside: false }); jeep?.dispose(); person?.dispose(); physics?.dispose(); plain.dispose(); grass.dispose(); life.dispose(); sky.dispose(); weather.dispose(); land.dispose(); scene.clear() },
  }
}
let told: string | null = null
