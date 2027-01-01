/** Sky, light and weather around the person. Everything follows from the place, the moment and one object with the weather. */
import { Color, DirectionalLight, Group, HemisphereLight, PCFShadowMap, Vector3, type PerspectiveCamera, type Scene, type WebGLRenderer } from 'three'
import { FRIENDLY, snowLine, snowShare, type Weather } from '../data/weather'
import type { Place } from '../world/geo'
import type { Look } from '../world/parts'
import { clearAir, dress, HIGH, readAir, sunColour, WIDE, type Dressed, type RGB } from './air'
import { makeHeaps } from './clouds'
import { makeDome } from './dome'
import { moonFrom, starsFrom } from './moon'
import { clamp01, createSlow, degreesUp, mix, ramp, skyNumbers, soakedBy, wetAfter, windAt, type SkyNumbers } from './numbers'
import { makeLightning, makeRain } from './rain'
import { bakeClouds, levelFor, makeShade, REPEAT, slant, type Shade } from './shade'
import { sunFrom } from './sun'

export interface Quality { /** Points of the shadow map along a side, and metres around the person that have sharp shadows. */ shadow: number; reach: number; /** In so many frames the clouds are painted anew: fewer cost more. */ clouds: number }
export interface SkyOptions {
  scene: Scene; renderer: WebGLRenderer; look: Look
  /** "Less movement" is set: no lightning. */
  calm?: boolean
  /** Is there a roof over the person? Then no rain falls close to the camera. */
  covered?: () => boolean
  /** Height of the ground, for the drops that land. Without it they land at the height of `focus`. */
  height?: (x: number, z: number) => number | null
  /** Called when the thunder arrives, with the distance of the lightning in metres. */
  thunder?: (metres: number) => void
  quality?: Partial<Quality>
}
export interface Sky {
  /** Goes over to this weather in so many seconds. May be called in each frame with the same weather. */
  set: (weather: Weather, seconds?: number) => void
  update: (o: { camera: PerspectiveCamera; focus: Vector3; place: Place; at: Date; dt: number }) => void
  /** 0 the hard light of space .. 1 the own light of the place. */
  light: (t: number) => void
  /** The zero point of the land moved: call it with the same metres as all else (Ground.onShift), or the clouds jump. */
  moved: (x: number, z: number) => void
  quality: (q: Partial<Quality>) => void
  /** Uniforms for the shadows of the clouds on the land. The words for the shader are SHADE_GLSL in shade.ts. */
  shade: Shade
  /** Lightning now, so many metres away in this direction (radians, 0 east, a quarter turn is south). It comes by itself in a storm. */
  strike: (metres: number, side: number) => void
  /** The weather as it is drawn at this moment, and what follows from it. For sounds and plants. */
  now: Weather; numbers: () => SkyNumbers
  /** The wind of this moment in km/h, with its gusts. */
  wind: () => number
  sun: DirectionalLight; fill: HemisphereLight
  dispose: () => void
}
/** Where the snow that fell during the visit lies, from so many cm at a height. */
export const freshLine = (cm: number, height: number): number => cm < 0.05 ? Infinity : height + 150 - 850 * Math.min(1, Math.log(cm / 0.05) / Math.log(300))
const light3 = (c: RGB) => c[0] * 0.25 + c[1] * 0.6 + c[2] * 0.15
/** Where the light of a night without a moon comes from: high up, from the side, so that things still have a shape. */
const STARLIGHT = new Vector3(0.35, 0.8, 0.45).normalize(), MOONLIGHT = new Color('#a9c3f0')

export function createSky({ scene, renderer, look, calm = false, covered = () => false, height, thunder, quality }: SkyOptions): Sky {
  const map = bakeClouds(renderer), shade = makeShade(map.texture), dome = makeDome(shade, look.haze), u = dome.uniforms, heaps = makeHeaps(renderer, shade), h = heaps.uniforms, rain = makeRain(), flash = makeLightning({ thunder, calm })
  const sun = new DirectionalLight('#ffffff', 2.9), fill = new HemisphereLight('#ffffff', '#7d8a5e', 1.5), group = new Group(); group.name = 'weather'
  sun.castShadow = true; renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap; sun.shadow.bias = -0.0002; sun.shadow.normalBias = 0.05; sun.shadow.radius = 1.6
  group.add(dome.mesh, rain.group, flash.mesh, sun, sun.target, fill); scene.add(group)

  const own: Quality = { shadow: 2048, reach: 80, clouds: 48, ...quality }
  const useQuality = () => {
    const s = sun.shadow, c = s.camera; if (s.mapSize.x !== own.shadow) { s.map?.dispose(); s.map = null; s.mapSize.set(own.shadow, own.shadow) }
    c.left = c.bottom = -own.reach; c.right = c.top = own.reach; c.near = 1; c.far = 900; c.updateProjectionMatrix();
  }
  useQuality()

  const slow = createSlow(FRIENDLY), table = new Float32Array(WIDE * HIGH * 3), base = new Float32Array(WIDE * HIGH * 3), dressed: Dressed = { table, mean: [0.4, 0.5, 0.6] }
  const toSun = new Vector3(0, 1, 0), toMoon = new Vector3(0, -1, 0), toLight = new Vector3(0, 1, 0), shown = new Vector3(0, 0, 0), ahead = new Vector3(), right = new Vector3(), up = new Vector3(), spot = new Vector3(), UP = new Vector3(0, 1, 0), rainColour = new Color(), c: RGB = [0, 0, 0]
  let own1 = 1, last = '', upWas = 9, starsAt = 0, first = true, fresh = true, wet = 0, soaked = 0, blow = 0, storm = 0, fallen = 0, lineAgain = 0, line = 0, lineThere = false, n = skyNumbers(slow.now, 1)

  const set = (weather: Weather, seconds = 20) => {
    // the first weather is there at once: nobody saw another one before
    const now = first || seconds <= 0; if (!slow.set(weather, now ? 0 : seconds) && !first) return
    soaked = soakedBy(weather)
    if (now) { wet = Math.max(soaked, ramp(0, 2, weather.rain * (1 - snowShare(weather)))); storm = 0; fresh = true; lineThere = false }
    first = false
  }
  const update: Sky['update'] = ({ camera, focus, place, at, dt }) => {
    slow.step(dt); const w = slow.now, s = sunFrom(place, at), m = moonFrom(place, at), space = 1 - own1, deg = degreesUp(s.y)
    toSun.set(s.x, s.y, s.z); toMoon.set(m.x, m.y, m.z); n = skyNumbers(w, s.y)
    const full = clamp01((1 - toSun.dot(toMoon)) / 2), dark = ramp(-4, -10, deg), moon = full ** 1.5 * ramp(0.0, 0.2, m.y) * dark * (1 - 0.9 * n.grey) * (1 - n.mist)

    /* the air: only when something of it changed */
    if (Math.abs(s.y - upWas) > 0.02) fresh = true
    if (Math.abs(s.y - upWas) > 0.0008) { clearAir(s.y, base); upWas = s.y; last = '' }
    const key = `${n.grey.toFixed(3)} ${n.dark.toFixed(3)} ${n.mist.toFixed(3)} ${n.hot.toFixed(3)} ${moon.toFixed(3)} ${space.toFixed(3)}`
    if (key !== last) { dress(base, upWas, n, moon, space, dressed); dome.air(table); last = key }

    /* snow that lies. While it snows it gets more, about fifteen times as fast as in reality, or nobody would see it; in warm air it goes again */
    fallen = clamp01(fallen / 35 + (dt / 35) * (n.snow * w.rain * 0.7 * 15) / 3600 - (dt / 35) * ramp(1, 8, w.temperature) * 0.05) * 35
    if ((lineAgain -= dt) <= 0 || !lineThere) { lineAgain = 0.5; line = Math.min(snowLine(w, place.lat, at), freshLine(fallen, focus.y)) }
    if (lineThere) look.snow.value += (line - look.snow.value) * (1 - Math.exp(-dt / 9)); else { look.snow.value = line; lineThere = true }
    const white = clamp01((focus.y - look.snow.value + 150) / 300)

    /* light: from the sun, or at night from the moon and the stars. It changes over while neither of them shines */
    const strong = mix(n.sun, 3, space)
    if (deg > -3) toLight.copy(toSun); else toLight.copy(STARLIGHT).lerp(toMoon, ramp(0.03, 0.2, m.y) * ramp(0.05, 0.3, full)).normalize()
    look.sun.value.copy(toLight)
    const lift = Math.max(toLight.y, 0.045); if (shown.angleTo(toLight) > 0.0006) shown.copy(toLight).setY(lift).normalize()
    if (deg > -3) { sunColour(s.y).forEach((v, k) => { c[k] = Math.max(v, 1e-4) ** 0.7 }); const most = Math.max(...c); sun.color.setRGB(mix(c[0] / most, 1, 0.12 + 0.8 * space), mix(c[1] / most, 1, 0.12 + 0.8 * space), mix(c[2] / most, 1, 0.12 + 0.8 * space)); sun.intensity = strong }
    else { sun.color.copy(MOONLIGHT); sun.intensity = dark * (0.12 * (1 - 0.6 * n.grey) + 0.62 * moon) }
    const mean = dressed.mean, l = light3(mean), most = Math.max(...mean), bright = flash.now()
    fill.color.setRGB(mix(mean[0] / most, 1, 0.5), mix(mean[1] / most, 1, 0.5), mix(mean[2] / most, 1, 0.5)); fill.groundColor.setRGB(0.27, 0.27, 0.17).lerp(fill.color, Math.max(0.12 + 0.3 * n.grey, 0.72 * white))
    fill.intensity = mix(n.fill, 0.5, space) + 0.1 * moon + bright * 1.5 * (0.35 + n.night)

    /* the shadows go with the person, in steps of whole points of their map, so that their edges stand still */
    const cell = (2 * own.reach) / own.shadow; right.crossVectors(UP, shown).normalize(); up.crossVectors(shown, right)
    const a = Math.round(focus.dot(right) / cell) * cell, b = Math.round(focus.dot(up) / cell) * cell, d = focus.dot(shown)
    spot.copy(right).multiplyScalar(a).addScaledVector(up, b).addScaledVector(shown, d); sun.target.position.copy(spot); sun.position.copy(spot).addScaledVector(shown, 450)

    /* the clouds: up there the wind is stronger than at the ground */
    const drift = shade.uCloudAt.value, layer = u.uLayer.value; drift.x = (drift.x + (n.windX * 1.7 + 1.2) * dt) % REPEAT; drift.y = (drift.y + n.windZ * 1.7 * dt) % REPEAT; drift.z = levelFor(n.cover)
    layer.set(mix(mix(950, 620, n.dark), 2100, n.middle * (1 - n.dark)), mix(520, 950, ramp(0.1, 0.7, n.cover)) * (1 - 0.45 * n.middle)); slant(shade, shown, layer.x + 150)
    drift.w = 0.72 * clamp01(sun.intensity / 1.2) * (1 - ramp(0.8, 0.98, n.cover)) * own1
    const high = sunColour(s.y, 1.6).map((v) => 1 - Math.exp(-2.7 * Math.max(0, v) ** 0.85)) as RGB, dim = (1 - n.dark) * (1 - 0.55 * n.grey)
    u.uLit.value.setRGB(high[0] * 0.86 * dim + 0.05 * moon, high[1] * 0.86 * dim + 0.062 * moon, high[2] * 0.86 * dim + 0.085 * moon)
    // clouds are grey by day, but after sunset they have only the blue of the sky
    const plain = mix(0.62, 0.2, ramp(3, -5, deg)); u.uSoft.value.setRGB(mix(mean[0], l, plain) * 1.05, mix(mean[1], l, plain) * 1.05, mix(mean[2], l, plain) * 1.05); h.uUnder.value.setRGB(mix(mean[0], l, plain + 0.1) * 0.74, mix(mean[1], l, plain + 0.1) * 0.75, mix(mean[2], l, plain + 0.1) * 0.78)
    u.uSun.value.copy(toSun); u.uMoon.value.copy(toMoon);  u.uHigh.value = n.high * (1 - 0.6 * n.night); u.uVeil.value = n.veil; u.uThere.value = own1; u.uSight.value = Math.max(mix(5200, 900, n.mist), n.hazeTo * 1.9); u.uTime.value = look.time.value % 1000
    const disc = clamp01(ramp(-1.2, 1, deg)) * (1 - 0.97 * n.grey) * (1 - 0.8 * n.mist), low = ramp(14, 1, deg); u.uDisc.value.setRGB(disc, disc * mix(0.95, 0.6, low), disc * mix(0.86, 0.26, low)); if (space > 0) u.uDisc.value.lerp(sun.color, space)
    u.uStarry.value = Math.max(ramp(-5, -12, deg) * (1 - 0.95 * n.grey) * (1 - n.mist) * (1 - 0.45 * moon), space); u.uMoonlit.value = ramp(2, -7, deg) * (1 - n.grey) * (1 - 0.9 * n.mist) * ramp(-0.02, 0.05, m.y)
    if (Math.abs(at.getTime() - starsAt) > 500) { u.uStars.value.fromArray(starsFrom(place, at)); starsAt = at.getTime() }
    u.uEye.value.set(camera.position.x, camera.position.y - focus.y, camera.position.z)

    h.uLit.value.copy(u.uLit.value); h.uSoft.value.copy(u.uSoft.value); h.uLight.value.copy(toLight); h.uLayer.value.copy(layer); h.uEye.value.copy(u.uEye.value); heaps.update(own.clouds, u, fresh); fresh = false

    /* rain and lightning. The gusts carry the drops and the leaves; the clouds go with the steady wind */
    blow = calm ? w.wind : windAt(w, look.time.value); const side1 = (w.from * Math.PI) / 180, blowX = (-Math.sin(side1) * blow) / 3.6, blowZ = (Math.cos(side1) * blow) / 3.6
    storm += ((n.storm ? 1 : 0) - storm) * Math.min(1, dt / 4); flash.update(dt, storm * own1, camera.position, focus.y); u.uFlash.value = bright; u.uFlashAt.value.copy(flash.at)
    rainColour.setRGB(mean[0], mean[1], mean[2]).multiplyScalar(1.25).addScalar(0.05 + 0.12 * l + 0.5 * bright + n.snow * (0.05 + 0.1 * l))
    rain.update({ camera, focus, dt, rain: own1 > 0.5 ? w.rain : 0, snow: n.snow, windX: blowX, windZ: blowZ, colour: rainColour, height: height ?? (() => focus.y), covered: covered(), pixels: renderer.domElement.height })

    /* what all others read. The haze has the colour of the sky low down where the camera looks, so far land goes over into it */
    camera.getWorldDirection(ahead); const flat = Math.hypot(ahead.x, ahead.z) * Math.hypot(s.x, s.z), side = flat < 1e-4 ? 0.5 : Math.acos(Math.min(1, Math.max(-1, (ahead.x * s.x + ahead.z * s.z) / flat))) / Math.PI
    readAir(table, side, 0.03, c); look.haze.value.setRGB(c[0] + bright * 0.1, c[1] + bright * 0.12, c[2] + bright * 0.16)
    look.hazeFrom.value = n.hazeFrom * (1 + 30 * space); look.hazeTo.value = n.hazeTo * (1 + 30 * space); look.wind.value.set(blowX, blowZ); look.night.value = n.night * own1
    // what fell before one came, where the land was there before its weather
    wet = wetAfter(wet, w, dt); if (soaked > wet) wet = Math.min(soaked, wet + dt / 8); else soaked = 0
    look.wet.value = wet
  }
  return {
    set, update, shade, sun, fill, now: slow.now, numbers: () => n, wind: () => blow, strike: flash.strike, light: (t) => { own1 = clamp01(t) },
    moved: (x, z) => { const d = shade.uCloudAt.value; d.x = (d.x + x) % REPEAT; d.y = (d.y + z) % REPEAT },
    quality: (q) => { Object.assign(own, q); useQuality() },
    dispose: () => { scene.remove(group); dome.dispose(); heaps.dispose(); rain.dispose(); flash.dispose(); map.dispose(); sun.dispose(); fill.dispose() },
  }
}
