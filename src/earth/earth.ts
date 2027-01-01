/** The Earth in space: the home page. It owns its scene and its camera; the page draws them, and calls update once a frame. */
import * as THREE from 'three'
import type { Place } from '../world/geo'
import { sunOver } from '../sky/sun'
import { HANDHELD } from '../visit/device'
import { createClouds, loadClouds, realClouds, type Clouds } from './clouds'
import { createDot } from './dot'
import { createFalling } from './falling'
import { planFlight, planRise, type Flight } from './flight'
import { createGlobe, makeShared } from './globe'
import { listenToHand } from './hand'
import { createNames } from './names'
import { loadPicture } from './pictures'
import { createStars } from './stars'
import { createTiles } from './tiles'
import { clamp, hold, RADIUS_KM, spot, stand, under, wrap, type Lens, type View } from './view'

/** Everything one may want to turn. Seconds, degrees, kilometres. */
export const EARTH = {
  /** Share of the window that the Earth fills. */ fills: 0.85, field: 40,
  /** One turn, and the time without a touch after which it turns again. */ turn: 180, rest: 5,
  /** The stars come, then the Earth out of the dark. */ stars: 0.5, open: 1.2,
  /** Zoom goes on so long after the wheel stops. */ zoom: 0.4, /** How long it runs on after the hand. */ run: 0.75,
  /** Kilometres between which the lights of the night give way to moonlight. */ lightsUntil: 2600, moonFrom: 700,
  lowest: 60,
  /** The real clouds are waited for so many seconds; then the made-up ones stand in, and these drift so many degrees a second. */ patience: 2, cloudDrift: 0.03,
}
export interface EarthOptions { renderer: THREE.WebGLRenderer; dom: HTMLElement; /** Less movement. */ calm?: boolean; /** What time it is. For trying day and night. */ now?: () => Date; /** What one sees first. Else the day side that is nearest to the visitor's clock. */ start?: Place }
export interface Fly { /** When one is above the place, inside the cloud. */ done: Promise<void>; skip(): void; /** Kilometres above the ground. */ height(): number }
export interface Earth {
  scene: THREE.Scene; camera: THREE.PerspectiveCamera; /** When the small picture is shown. */ ready: Promise<void>
  update(dt: number): void; resize(w: number, h: number): void
  /** What the top of the screen points to: 0 = north, 90 = east. */ heading(): number; north(): void; /** More than 0: nearer. */ zoom(steps: number): void
  onTap(call: (place: Place) => void): void; dot(place: Place | null): void
  flyTo(place: Place): Fly; rise(place: Place): Promise<void>; /** 0 clear, 1 white. After the arrival it stays 1: the page opens it over the land. */ veil(): number; busy(): boolean
  /** The middle of the view, and the height in km. */ view(): Place & { height: number }; look(place: Place, km?: number): void; /** Map tiles that are still on the way. */ waiting(): number
  /** Which clouds are shown. */ clouds(): 'none' | 'real' | 'made up'
  dispose(): void
}

export function createEarth({ renderer, dom, calm = false, now = () => new Date(), start }: EarthOptions): Earth {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(EARTH.field, 1, 1e-4, 20), shared = makeShared(), size = new THREE.Vector2(), base = import.meta.env.BASE_URL
  scene.background = new THREE.Color(0x000000)
  /** `real` is undefined while the server is asked, and null when it has none. */
  let real: Clouds | null | undefined, standIn: Clouds | THREE.CubeTexture | null = null, standing = false, standsSince = 0, cloudy = HANDHELD ? 0 : 1, kind: 'none' | 'real' | 'made up' = 'none'
  const globe = createGlobe(shared), stars = createStars(), tiles = createTiles(shared), falling = createFalling(shared), dot = createDot(calm), names = createNames(dom)
  shared.uUnproject.value = camera.projectionMatrixInverse
  // If a picture cannot be loaded, the Earth is a quiet blue ball and not black.
  const plain = (r: number, g: number, b: number) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t }
  const day0 = plain(12, 32, 74), night0 = plain(0, 0, 0); shared.uDay.value = shared.uDaySharp.value = day0; shared.uNight.value = shared.uNightSharp.value = night0
  scene.add(stars.points, globe.ground, tiles.group, globe.air, falling.group, dot.group)

  const lens: Lens = { up: Math.tan(EARTH.field * Math.PI / 360), side: 1 }, stop = new AbortController()
  let w = dom.clientWidth || innerWidth, h = dom.clientHeight || innerHeight, home = 2.4, gone = false, age = 0, opened = -1, loaded = false, sharp: 'no' | 'asked' | 'there' = 'no', sharpDone = false, sunAge = 9
  // The first look: part of the day side, with the edge of the night in view, as near as possible to where the clock of the visitor says they are.
  const sun0 = sunOver(now()), clock = -new Date().getTimezoneOffset() / 4, first = start ?? { lat: 14, lon: wrap(sun0.lon + clamp(wrap(clock - sun0.lon), -48, 48)) }
  const view: View = { ...first, heading: 0, height: home }
  let aim = 0, anchor: { p: Place; x: number; y: number } | null = null, grabbed: Place | null = null, finger = { x: 0, y: 0 }, idle = 99, spin = calm ? 0 : 1, northing = false, there = false
  const run = { lat: 0, lon: 0 }, taps: ((p: Place) => void)[] = []
  let fly: { plan: Flight; t: number; to: Place; down: boolean; done(): void; skip: number; dotted: boolean } | null = null, veil = 0
  let shown!: () => void; const ready = new Promise<void>((f) => { shown = f })

  function resize(nw: number, nh: number) {
    w = Math.max(1, nw); h = Math.max(1, nh); camera.aspect = w / h; camera.updateProjectionMatrix(); lens.side = lens.up * camera.aspect
    // The whole Earth fits, in a wide and in a narrow window. Who has not come nearer stays at that distance.
    const old = home, a = Math.atan(Math.min(EARTH.fills * lens.up, 0.92 * lens.side)); home = 1 / Math.sin(a) - 1
    if (!fly && !there && Math.abs(view.height - old) < old * 0.02) { view.height = home; aim = Math.log(home) } else aim = clamp(aim, lowest(), highest())
  }
  const lowest = () => Math.log(EARTH.lowest / RADIUS_KM), highest = () => Math.log(home * 1.5), toX = (x: number) => (x / w) * 2 - 1, toY = (y: number) => 1 - (y / h) * 2
  aim = Math.log(home); resize(w, h); view.height = home; aim = Math.log(home)

  const free = () => !fly && !there, touched = () => { idle = 0; spin = 0 }
  const forget = listenToHand(dom, {
    grab(x, y) { if (!free()) return; touched(); run.lat = run.lon = 0; anchor = null; finger = { x: toX(x), y: toY(y) }; grabbed = under(view, lens, finger.x, finger.y, true) },
    drag(x, y) { if (free()) { touched(); northing = false; finger = { x: toX(x), y: toY(y) } } },
    let() { grabbed = null; const most = 90 * Math.min(1, view.height); run.lat = clamp(run.lat, -most, most); run.lon = clamp(run.lon, -most * 1.5, most * 1.5) },
    tap(x, y) { if (!free()) return; const p = under(view, lens, toX(x), toY(y)); if (p) for (const c of taps) c(p) },
    near(steps, x, y) { if (!free()) return; touched(); run.lat = run.lon = 0; const p = under(view, lens, toX(x), toY(y)); anchor = p && !grabbed && steps > 0 ? { p, x: toX(x), y: toY(y) } : null; aim = clamp(aim - steps * 0.42, lowest(), highest()) },
    twist(d) { if (!free()) return; touched(); northing = false; view.heading = wrap(view.heading + d) },
    push(east, north) { if (!free()) return; touched(); anchor = null; const a = view.heading * Math.PI / 180, k = 420 * Math.min(1.2, view.height), most = 70 * Math.min(1.2, view.height); run.lon = clamp(run.lon + (east * Math.cos(a) + north * Math.sin(a)) * k / Math.max(0.2, Math.cos(view.lat * Math.PI / 180)), -most, most); run.lat = clamp(run.lat + (north * Math.cos(a) - east * Math.sin(a)) * k, -most, most) },
  })

  async function load() {
    const month = String(now().getUTCMonth() + 1).padStart(2, '0'), get = async (name: string, to: 'uDay' | 'uNight', other: 'uDaySharp' | 'uNightSharp') => { try { const t = await loadPicture(`${base}earth/${name}`, stop.signal); if (gone) t.dispose(); else shared[to].value = shared[other].value = t } catch { /* the plain colour stays */ } }
    await Promise.all([get(`day-${month}-small.webp`, 'uDay', 'uDaySharp'), get('night-small.webp', 'uNight', 'uNightSharp')]); loaded = true
  }
  async function loadSharp() {
    sharp = 'asked'
    try {
      const month = String(now().getUTCMonth() + 1).padStart(2, '0'), [d, n] = await Promise.all([loadPicture(`${base}earth/day-${month}-sharp.webp`, stop.signal), loadPicture(`${base}earth/night-sharp.webp`, stop.signal)])
      if (gone) { d.dispose(); n.dispose(); return }
      shared.uDaySharp.value = d; shared.uNightSharp.value = n; renderer.initTexture(d); renderer.initTexture(n); sharp = 'there'
    } catch { /* the small one stays */ }
  }
  /** The finished picture of made-up clouds, for who cannot paint them. */
  async function picture() { standIn?.dispose(); standIn = null; try { const t = await loadClouds(`${base}earth/clouds.webp`, stop.signal); if (gone || kind === 'real') t.dispose(); else standIn = t } catch { /* an Earth without clouds */ } }
  /** The clouds that are ready to be shown. The real ones come first, whenever they are there. */
  function ready_(): THREE.CubeTexture | null {
    if (real?.paint(renderer)) return real.texture
    if (!real && !standing && (real === null || age > EARTH.patience)) { standing = true; standsSince = age; if (HANDHELD) void picture(); else standIn = createClouds() }
    if (!standIn) return null; if (!('paint' in standIn)) return standIn
    if (standIn.paint(renderer)) return standIn.texture
    // too slow a card
    if (age - standsSince > 3) void picture(); return null
  }
  /** Other clouds never jump in: the old ones go first. */
  function moveClouds(dt: number) {
    const next = kind === 'real' ? shared.uClouds.value : ready_(); if (!next) return
    if (shared.uClouds.value && next !== shared.uClouds.value && cloudy > 0) { cloudy = Math.max(0, cloudy - dt / 0.5); return }
    if (next !== shared.uClouds.value) { shared.uClouds.value = next; kind = next === real?.texture ? 'real' : 'made up'; if (kind === 'real') { standIn?.dispose(); standIn = null } }
    cloudy = Math.min(1, cloudy + dt / 0.9)
  }
  void load(); void realClouds(`/api/clouds${HANDHELD ? '?small' : ''}`, HANDHELD ? 768 : 1536, stop.signal).then((c) => { if (gone) c.dispose(); else real = c }, () => { real = null })

  function arrive() {
    const f = fly!; fly = null; Object.assign(view, f.plan.at(f.plan.seconds)); aim = Math.log(view.height); idle = 0; spin = 0
    if (f.down) { veil = 1; there = true } else { veil = 0; there = false; falling.over(null) }
    f.done()
  }
  function begin(plan: Flight, to: Place, down: boolean): Promise<void> {
    if (fly) { const old = fly; fly = null; old.done() }
    grabbed = null; anchor = null; northing = false; run.lat = run.lon = 0; there = false
    return new Promise((done) => { fly = { plan, t: 0, to, down, done, skip: calm ? 0 : -1, dotted: !down }; falling.over(calm ? null : to); if (calm && down) { dot.set(to); fly.dotted = true } if (calm && !down) { Object.assign(view, plan.at(plan.seconds)); veil = 1 } })
  }
  function moveFlight(dt: number) {
    const f = fly!
    if (f.skip >= 0) { // Skipped, or less movement: it only gets white, and then one is there.
      f.skip += dt / (calm ? 0.45 : 0.25); if (f.down) { veil = Math.max(veil, Math.min(1, f.skip)); if (!calm) { f.t += dt; Object.assign(view, f.plan.at(Math.min(f.t, f.plan.seconds))) } } else veil = Math.max(0, 1 - f.skip)
      if (f.skip >= 1) arrive(); return
    }
    f.t += dt; Object.assign(view, f.plan.at(Math.min(f.t, f.plan.seconds))); veil = f.plan.veil(f.t)
    if (!f.dotted && f.t >= f.plan.dotAt) { f.dotted = true; dot.set(f.to) }
    if (f.t >= f.plan.seconds) arrive()
  }
  function moveHand(dt: number) {
    idle += dt
    const l = Math.log(view.height), nl = l + (aim - l) * (1 - Math.exp(-dt / (EARTH.zoom / 3))); view.height = Math.abs(aim - nl) < 1e-5 ? Math.exp(aim) : Math.exp(nl)
    const before = { lat: view.lat, lon: view.lon }
    if (grabbed) {
      Object.assign(view, hold(view, lens, grabbed, finger.x, finger.y)); const k = Math.min(1, dt / 0.06)
      run.lat += ((view.lat - before.lat) / Math.max(dt, 1e-3) - run.lat) * k; run.lon += (wrap(view.lon - before.lon) / Math.max(dt, 1e-3) - run.lon) * k
    } else {
      if (anchor && Math.abs(aim - nl) > 1e-3) Object.assign(view, hold(view, lens, anchor.p, anchor.x, anchor.y)); else anchor = null
      const slow = Math.exp(-dt / EARTH.run); view.lat = clamp(view.lat + run.lat * dt, -88, 88); view.lon = wrap(view.lon + run.lon * dt); run.lat *= slow; run.lon *= slow
      // By itself only while one sees the whole Earth: who looks for a town does not want it to run away.
      const alone = !calm && idle > EARTH.rest && view.height > home * 0.55; spin = clamp(spin + (alone ? dt / 2.5 : -dt / 0.6), 0, 1); view.lon = wrap(view.lon - (360 / EARTH.turn) * spin * spin * (3 - 2 * spin) * dt)
    }
    if (northing) { view.heading *= Math.exp(-dt / 0.13); if (Math.abs(view.heading) < 0.05) { view.heading = 0; northing = false } }
  }
  const low = [0.3, 0.12, 0.045, 0.018, 40 / RADIUS_KM]
  function update(dtRaw: number) {
    if (gone) return
    const dt = clamp(dtRaw, 0, 0.1); age += dt
    moveClouds(dt)
    // A busy card needs long for the clouds. The Earth does not wait for them longer than a second: they then come softly while it opens.
    if (opened < 0 && (kind !== 'none' || age > 1) && loaded && age > (calm ? 0 : EARTH.stars * 0.6)) { opened = 0; if (kind === 'none') cloudy = 0; shown() }
    if (opened >= 0) opened += dt
    const s = clamp(opened / (EARTH.open - EARTH.stars * 0.3), 0, 1); shared.uOpen.value = s * s * (3 - 2 * s); stars.uniforms.uShow.value = clamp(age / EARTH.stars, 0, 1)
    if ((sunAge += dt) > 1) { sunAge = 0; shared.uSun.value.set(...spot(sunOver(now()))) }
    if (fly) moveFlight(dt); else if (!there) moveHand(dt)

    const q = stand(view), dots = renderer.getDrawingBufferSize(size).y
    camera.position.set(...spot(view)).multiplyScalar(1 + view.height); camera.quaternion.set(...q); camera.updateMatrixWorld(); shared.uFacing.value.setFromMatrix4(camera.matrixWorld); stars.uniforms.uDots.value = Math.max(1, dots / h)
    // The sharp picture comes when the screen can show it, after the Earth is there.
    // On a phone the small one is enough until somebody comes near with the fingers: it is 1.6 MB, and most visitors fly on at once.
    if (sharp === 'no' && opened > EARTH.open && (view.height < home * 0.8 ? !fly || !HANDHELD : !HANDHELD && dots * EARTH.fills > 560)) void loadSharp()
    if (sharp === 'there' && !sharpDone) { shared.uSharp.value = Math.min(1, shared.uSharp.value + dt / 0.8); if (shared.uSharp.value === 1) { const [d, n] = [shared.uDay.value!, shared.uNight.value!]; shared.uDay.value = shared.uDaySharp.value; shared.uNight.value = shared.uNightSharp.value; shared.uSharp.value = 0; sharpDone = true; d.dispose(); n.dispose() } }
    // Made-up clouds go slowly eastward; the real ones stay over their places. Near the ground they open, so that one finds one's own town.
    const a = kind === 'real' ? 0 : -(age * EARTH.cloudDrift) * Math.PI / 180, c = Math.cos(a), i = Math.sin(a); shared.uDrift.value.set(c, 0, i, 0, 1, 0, -i, 0, c)
    const km = view.height * RADIUS_KM; shared.uCloudy.value = cloudy * THREE.MathUtils.smoothstep(Math.log(km), Math.log(fly ? 260 : 550), Math.log(fly ? 1800 : 3600)); shared.uDetail.value = 1 - THREE.MathUtils.smoothstep(km, 2500, 9000)
    shared.uNear.value = 1 - THREE.MathUtils.smoothstep(Math.log(km), Math.log(300), Math.log(5000)); shared.uMoon.value = 1 - THREE.MathUtils.smoothstep(Math.log(km), Math.log(EARTH.moonFrom), Math.log(EARTH.lightsUntil)); falling.update(view.height)
    dot.update(dt, camera.position, 2 * lens.up / h)
    tiles.update(view, lens, dots, dt, fly && fly.down && !calm ? low.filter((v) => v < view.height).map((height) => ({ ...fly!.to, heading: 0, height })) : null)
    names.update(view, lens, w, h, free() && opened > 0, dt)
  }
  return {
    scene, camera, ready, update, resize, heading: () => view.heading, veil: () => veil, busy: () => !!fly, view: () => ({ lat: view.lat, lon: view.lon, height: view.height * RADIUS_KM }), clouds: () => kind, waiting: () => tiles.waiting() + Number(sharp === 'asked') + Number(!sharpDone && sharp === 'there'),
    north() { if (free()) { northing = true; idle = 0 } },
    zoom(steps) { if (free()) { touched(); anchor = null; aim = clamp(aim - steps * 0.55, lowest(), highest()) } },
    onTap(call) { taps.push(call) }, dot: (p) => dot.set(p),
    look(p, km) { view.lat = p.lat; view.lon = p.lon; run.lat = run.lon = 0; idle = 0; spin = 0; if (km) { view.height = km / RADIUS_KM; aim = Math.log(view.height) } },
    flyTo(to) { const plan = planFlight(view, to, home), done = begin(plan, to, true); return { done, skip() { if (fly?.plan === plan && fly.skip < 0) fly.skip = 0 }, height: () => view.height * RADIUS_KM } },
    rise(from) { const plan = planRise(from, home); veil = 1; return begin(plan, from, false) },
    dispose() {
      if (gone) return; gone = true; stop.abort(); forget(); names.dispose(); tiles.dispose(); falling.dispose(); dot.dispose(); stars.dispose(); globe.dispose(); real?.dispose(); standIn?.dispose()
      for (const t of new Set([shared.uDay.value, shared.uDaySharp.value, shared.uNight.value, shared.uNightSharp.value, day0, night0])) t?.dispose()
      scene.clear(); taps.length = 0; if (fly) { const f = fly; fly = null; f.done() }
    },
  }
}
