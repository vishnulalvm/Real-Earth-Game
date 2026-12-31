/** Small quiet life in the air: birds far up by day, fireflies over the grass on warm nights. Two draw calls, and nothing is made anew while it runs. */
import { AdditiveBlending, BufferAttribute, DoubleSide, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, Vector3, type PerspectiveCamera, type Scene } from 'three'
import { isStorm, mistOf, type Weather } from '../data/weather'
import type { Look } from '../world/parts'
import { ramp } from './numbers'

export interface Region { lat: number; lon: number; /** How green the place is, 0 town or desert .. 1 fields and forest. */ green: number }
export interface Life {
  /** `sunHigh`: the sine of the height of the sun, as sunFrom(place, at).y. */
  update: (camera: PerspectiveCamera, focus: Vector3, dt: number, now: Weather, sunHigh: number) => void
  /** The zero point of the land moved: the same metres as for everything else. */
  moved: (x: number, z: number) => void
  /** How many are there now, 0 when they have faded away. */
  count: { flock: number; kites: number; flies: number }
  /** A flock comes at once. Only for trying it. */
  fly: () => void
  dispose: () => void
}

/* ---------- when they are there ---------- */

/** 0 no bird is in the air .. 1 all is well: daylight, no rain, no storm, no thick mist. */
export const birdsLike = (w: Weather, sunHigh: number): number => w.rain >= 0.1 || isStorm(w) ? 0 : ramp(0, 0.08, sunHigh) * (1 - ramp(35, 55, w.wind)) * (1 - ramp(0.3, 0.7, mistOf(w, sunHigh)))
/** Kites circle where warm air rises: in warm places, with the sun well up. */
export const kitesLike = (w: Weather, sunHigh: number, lat: number): number => birdsLike(w, sunHigh) * (Math.abs(lat) < 38 ? 1 : 0) * ramp(16, 22, w.temperature) * ramp(0.12, 0.3, sunHigh) * (1 - ramp(25, 40, w.wind))
/** Fireflies: after dusk, warm, no rain and little wind, and only where something grows. `wet`: the ground is still wet from the rain. */
export const firefliesLike = (w: Weather, sunHigh: number, green: number, wet = 0): number => w.rain >= 0.05 ? 0 : ramp(-0.05, -0.13, sunHigh) * ramp(16, 22, w.temperature) * (1 - ramp(10, 22, w.wind)) * ramp(0.1, 0.6, green) * (1 - 0.8 * ramp(0.2, 0.7, wet))

/* ---------- birds ---------- */

const FLOCK = 12, KITES = 2, BIRDS = FLOCK + KITES, FLIES = 110, NEAR = 25, FAR = 560
/** Half of the width over the wings is 1. The nose points to -z. */
const SHAPE = (() => {
  const nose = [0, 0, -0.62], left = [-0.09, 0, -0.1], right = [0.09, 0, -0.1], top = [0, 0.09, -0.1], under = [0, -0.09, -0.1], end = [0, 0, 0.45], out = [nose, left, top, nose, top, right, nose, right, under, nose, under, left, end, top, left, end, right, top, end, under, right, end, left, under, [0, 0, 0.3], [-0.13, 0, 0.74], [0.13, 0, 0.74]]
  for (const s of [-1, 1]) { const a = [0.05 * s, 0, -0.28], b = [0.05 * s, 0, 0.12], c = [0.5 * s, 0, -0.34], d = [0.5 * s, 0, 0.05], e = [0.82 * s, 0, 0.06], f = [s, 0, -0.08]; out.push(a, b, c, c, b, d, c, d, e, c, e, f) }
  return new Float32Array(out.flat())
})()
const BIRD_VERTEX = /* glsl */ `attribute vec4 place, way; attribute vec3 beat; varying vec3 vPlace; varying float vTone, vShow;
void main(){
  float side = sign(position.x), out1 = min(abs(position.x), .5), out2 = max(abs(position.x) - .5, 0.), a = beat.y * sin(beat.x) + .1, b = a + beat.y * .8 * sin(beat.x - .9) - .04;
  vec3 p = vec3(side * (cos(a) * out1 + cos(b) * out2), position.y + sin(a) * out1 + sin(b) * out2 - beat.y * .12 * sin(beat.x), position.z * (way.w > .3 && way.w < .7 ? 1.2 : 1.));
  float c = cos(way.z), s = sin(way.z); p.xy = vec2(p.x * c + p.y * s, p.y * c - p.x * s); 
  // never smaller than an eye would still know as a bird: far away they are drawn a little larger than they are
  p *= abs(place.w) * max(1., distance(cameraPosition, place.xyz) * .005 / max(abs(place.w), .3));
  vec3 at = place.xyz + vec3(-way.y, 0., way.x) * p.x + vec3(0., p.y, 0.) - vec3(way.x, 0., way.y) * p.z; vec4 v = viewMatrix * vec4(at, 1.);
  vPlace = at; vTone = way.w; vShow = smoothstep(${FAR.toFixed(1)}, ${(FAR * 0.7).toFixed(1)}, -v.z) * beat.z; gl_Position = projectionMatrix * v; }`
const BIRD_FRAGMENT = /* glsl */ `varying vec3 vPlace; varying float vTone, vShow; uniform vec3 uHaze, uSun; uniform float uHazeFrom, uHazeTo;
void main(){
  vec3 toEye = cameraPosition - vPlace, n = normalize(cross(dFdx(vPlace), dFdy(vPlace))); if (dot(n, toEye) < 0.) n = -n;
  vec3 own = vTone < .5 ? mix(vec3(.05, .047, .045), vec3(.2, .11, .06), vTone * 2.) : mix(vec3(.2, .11, .06), vec3(.95, .95, .92), vTone * 2. - 1.);
  // a little of the sun shines through the feathers
  float day = dot(uHaze, vec3(.33)), light = .62 + .12 * n.y + .45 * max(dot(n, uSun), 0.) + .3 * max(dot(-n, uSun), 0.);
  float far = length(toEye); vec3 c = mix(own * light * day * 1.25, uHaze, .85 * smoothstep(uHazeFrom, uHazeTo, far)); gl_FragColor = vec4(c, vShow);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

/* ---------- fireflies ---------- */

const FLY_VERTEX = /* glsl */ `attribute vec4 place, own; varying vec2 vAt; varying float vGlow; uniform float uTime, uShown, uCalm; uniform vec3 uAround;
void main(){
  float t = uTime, part = fract(t / (3.2 + 4.2 * own.z) + own.x), blink = mix(smoothstep(0., .09, part) * smoothstep(.48, .14, part), .32, uCalm);
  vec3 at = place.xyz + vec3(sin(t * .31 + own.y * 40.) + .5 * sin(t * .73 + own.x * 60.), .28 * sin(t * .47 + own.z * 50.), cos(t * .27 + own.x * 40.) + .5 * cos(t * .81 + own.y * 60.)) * .75;
  float near = 1. - smoothstep(${(NEAR * 0.72).toFixed(1)}, ${NEAR.toFixed(1)}, distance(at.xz, uAround.xz)); vec4 v = viewMatrix * vec4(at, 1.);
  // each comes in at its own share, so that they appear one after another
  vGlow = blink * near * smoothstep(0., .12, uShown - own.w * .88) * smoothstep(0., 2., t - place.w) * smoothstep(.4, 1.6, -v.z);
  if (vGlow < .01) { gl_Position = vec4(2., 2., 2., 1.); return; }
  v.xy += position.xy * max(.1, -v.z * .0105); vAt = position.xy; gl_Position = projectionMatrix * v; }`
const FLY_FRAGMENT = /* glsl */ `varying vec2 vAt; varying float vGlow;
void main(){ float d = length(vAt); if (d > 1.) discard; float core = smoothstep(.34, .08, d), halo = (1. - d) * (1. - d) * .26; gl_FragColor = vec4(mix(vec3(.5, .9, .1), vec3(.82, 1., .26), core), (core * .95 + halo) * vGlow);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

export function createLife({ scene, look, calm = false, height, region, random = Math.random }: {
  scene: Scene; look: Look; /** "Less movement" is set: no flocks, and fireflies that glow without blinking. */ calm?: boolean
  height: (x: number, z: number) => number | null; region: () => Region; random?: () => number
}): Life {
  const changing = (g: InstancedBufferGeometry, name: string, each: number, count: number) => { const a = new InstancedBufferAttribute(new Float32Array(each * count), each); a.setUsage(DynamicDrawUsage); g.setAttribute(name, a); return a }
  const bird = new InstancedBufferGeometry(); bird.setAttribute('position', new BufferAttribute(SHAPE, 3)); const place = changing(bird, 'place', 4, BIRDS), way = changing(bird, 'way', 4, BIRDS), beat = changing(bird, 'beat', 3, BIRDS)
  const birds = new Mesh(bird, new ShaderMaterial({ uniforms: { uHaze: look.haze, uSun: look.sun, uHazeFrom: look.hazeFrom, uHazeTo: look.hazeTo }, vertexShader: BIRD_VERTEX, fragmentShader: BIRD_FRAGMENT, side: DoubleSide, transparent: true, depthWrite: false, fog: false }))
  const fly = new InstancedBufferGeometry(); fly.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3)); fly.setIndex([0, 1, 2, 2, 1, 3]); const spot = changing(fly, 'place', 4, FLIES), own = changing(fly, 'own', 4, FLIES)
  const u = { uTime: { value: 0 }, uShown: { value: 0 }, uCalm: { value: calm ? 1 : 0 }, uAround: { value: new Vector3() } }
  const flies = new Mesh(fly, new ShaderMaterial({ uniforms: u, vertexShader: FLY_VERTEX, fragmentShader: FLY_FRAGMENT, transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false }))
  for (const m of [birds, flies]) { m.frustumCulled = false; m.visible = false; scene.add(m) } birds.renderOrder = 920; flies.renderOrder = 930; birds.name = 'birds'; flies.name = 'fireflies'
  const p = place.array as Float32Array, q = way.array as Float32Array, b = beat.array as Float32Array, s = spot.array as Float32Array
  /** Four lots for each bird: how it differs from the others. */
  const lot = new Float32Array(BIRDS * 4); for (let i = 0; i < lot.length; i++) lot[i] = random()
  for (let i = 0; i < FLIES * 4; i++) own.array[i] = random()
  // the share at which each of them comes in is spread evenly, so that half the share is half of them
  for (let i = 0; i < FLIES; i++) { own.array[i * 4 + 3] = (i + 0.5) / FLIES; s[i * 4] = 1e9 }

  const count = { flock: 0, kites: 0, flies: 0 }, flock = { there: false, n: 0, x: 0, y: 0, z: 0, dx: 1, dz: 0, up: 60, speed: 11, shown: 0, wait: 15 + 40 * random(), tone: 1 }
  const kites = Array.from({ length: KITES }, (_, i) => ({ x: 0, y: 0, z: 0, wide: 35, turn: random() * 7, side: 1, shown: 0, rest: i * (60 + 60 * random()), left: 0, set: false }))
  let time = 0, next = 0, lat = 0, green = 0, asked = 9
  const start = (focus: Vector3) => {
    const a = random() * 2 * Math.PI, aside = (random() < 0.5 ? -1 : 1) * (25 + 105 * random()); flock.dx = Math.cos(a); flock.dz = Math.sin(a); flock.x = focus.x - flock.dx * FAR - flock.dz * aside; flock.z = focus.z - flock.dz * FAR + flock.dx * aside
    flock.n = 5 + Math.min(7, Math.floor(8 * random())); flock.up = 26 + 38 * random(); flock.y = (height(flock.x, flock.z) ?? focus.y) + flock.up; flock.speed = 9.5 + 3 * random(); flock.tone = random() < 0.5 ? 1 : 0.06; flock.there = true
    // half of the width over the wings, in metres: white egrets, or smaller dark birds
    for (let i = 0; i < FLOCK; i++) p[i * 4 + 3] = (flock.tone > 0.5 ? 0.62 : 0.42) * (0.9 + 0.2 * lot[i * 4 + 3]!)
  }
  const settle = (k: typeof kites[number], focus: Vector3) => { const a = random() * 2 * Math.PI, r = 60 + 100 * random(); k.x = focus.x + Math.cos(a) * r; k.z = focus.z + Math.sin(a) * r; k.y = (height(k.x, k.z) ?? focus.y) + 34 + 34 * random(); k.wide = 24 + 20 * random(); k.side = random() < 0.5 ? -1 : 1; k.left = 90 + 150 * random(); k.set = true }

  return {
    count,
    fly: () => { flock.wait = 0; flock.there = false },
    update: (camera, focus, dt, now, sunHigh) => {
      dt = Math.min(dt, 0.1); time += dt; if ((asked += dt) > 2) { const r = region(); lat = r.lat; green = r.green; asked = 0 }

      /* a flock now and then. In the evening they fly home, so more of them come */
      const like = birdsLike(now, sunHigh)
      if (!flock.there && !calm && like > 0.5 && (flock.wait -= dt * (sunHigh < 0.3 ? 2 : 1)) <= 0) start(focus)
      if (flock.there) {
        flock.shown = like > 0.2 ? Math.min(1, flock.shown + dt / 3) : Math.max(0, flock.shown - dt / 5); flock.x += flock.dx * flock.speed * dt; flock.z += flock.dz * flock.speed * dt
        const land = height(flock.x + flock.dx * 40, flock.z + flock.dz * 40); if (land !== null) flock.y += (Math.max(land + flock.up, land + 30) - flock.y) * Math.min(1, dt * 0.25)
        const x = flock.x - focus.x, z = flock.z - focus.z; if (x * flock.dx + z * flock.dz > FAR || x * x + z * z > (FAR * 1.5) ** 2 || (like <= 0.2 && flock.shown <= 0)) { flock.there = false; flock.shown = 0; flock.wait = 45 + 110 * random() }
      }
      for (let i = 0; i < FLOCK; i++) {
        const k = i * 4, a = lot[k]!, c = lot[k + 1]!, e = lot[k + 2]!, on = flock.there && i < flock.n; if (!on) { p[k + 3] = -Math.abs(p[k + 3]!); p[k + 1] = -1e5; continue }
        // loose, never in a grid: each has its place behind the first one and strays a little from it
        const back = i * 2.1 + 5 * a + 1.2 * Math.sin(time * 0.31 + a * 40), aside = (i % 2 ? 1 : -1) * (i * 1.5 + 4 * c) + 1.6 * Math.sin(time * 0.23 + c * 50), sway = 0.5 * Math.cos(time * 0.23 + c * 50)
        p[k] = flock.x - flock.dx * back - flock.dz * aside; p[k + 1] = flock.y + (e - 0.5) * 6 + 0.9 * Math.sin(time * 0.42 + e * 30); p[k + 2] = flock.z - flock.dz * back + flock.dx * aside; p[k + 3] = Math.abs(p[k + 3]!)
        q[k] = flock.dx; q[k + 1] = flock.dz; q[k + 2] = sway * 0.12; q[k + 3] = flock.tone
        // some strokes, then a short glide
        b[i * 3] = time * (flock.tone > 0.5 ? 15 : 24) * (0.92 + 0.16 * a) + a * 6; b[i * 3 + 1] = 0.62 * (0.25 + 0.75 * ramp(-0.75, -0.2, Math.sin(time * 0.7 + c * 30))); b[i * 3 + 2] = flock.shown
      }

      /* kites: wide circles on still wings, in air that drifts with the wind */
      const warm = kitesLike(now, sunHigh, lat); count.kites = 0
      for (let i = 0; i < KITES; i++) {
        const k = kites[i]!, n = FLOCK + i, o = n * 4, x = k.x - focus.x, z = k.z - focus.z, wanted = warm > 0.3 && k.set && k.left > 0 && x * x + z * z < 340 * 340
        if (k.shown <= 0 && !wanted) { p[o + 1] = -1e5; k.set = false; if (warm > 0.3 && (k.rest -= dt) <= 0) { settle(k, focus); k.rest = 40 + 120 * random() } continue }
        k.shown = Math.min(1, Math.max(0, k.shown + (wanted ? dt : -dt) / 4)); k.left -= dt; k.turn += (k.side * 8.5 * dt) / k.wide; k.x += look.wind.value.x * 0.15 * dt; k.z += look.wind.value.y * 0.15 * dt
        const cos = Math.cos(k.turn), sin = Math.sin(k.turn), still = Math.max(0, Math.sin(time * 0.29 + i * 2.6)); p[o] = k.x + cos * k.wide; p[o + 1] = k.y + 5 * Math.sin(time * 0.05 + i * 3); p[o + 2] = k.z + sin * k.wide; p[o + 3] = 0.74
        q[o] = -sin * k.side; q[o + 1] = cos * k.side; q[o + 2] = 0.38 * k.side; q[o + 3] = 0.5; b[n * 3] = time * 11; b[n * 3 + 1] = 0.05 + 0.4 * still ** 40; b[n * 3 + 2] = ramp(0, 1, k.shown); if (k.shown > 0) count.kites++
      }
      count.flock = flock.there ? flock.n : 0; birds.visible = count.flock + count.kites > 0; if (birds.visible) place.needsUpdate = way.needsUpdate = beat.needsUpdate = true

      /* fireflies: a few are looked at in each frame. One that was left behind gets a new place around the person, where it comes in softly */
      const glow = firefliesLike(now, sunHigh, green, look.wet.value); u.uShown.value += (glow - u.uShown.value) * Math.min(1, dt * 0.4); count.flies = u.uShown.value < 0.01 ? 0 : Math.round(u.uShown.value * FLIES); flies.visible = count.flies > 0 && camera.position.y - focus.y < 40
      if (!flies.visible) return
      u.uTime.value = time; u.uAround.value.copy(focus); let touched = false
      for (let i = 0; i < 4; i++) {
        next = (next + 1) % FLIES; const o = next * 4, x = s[o]! - focus.x, z = s[o + 2]! - focus.z; if (x * x + z * z < (NEAR + 1) ** 2) continue
        const a = random() * 2 * Math.PI, r = NEAR * (0.12 + 0.88 * Math.sqrt(random())), nx = focus.x + Math.cos(a) * r, nz = focus.z + Math.sin(a) * r, land = height(nx, nz); if (land === null) continue
        s[o] = nx; s[o + 1] = land + 0.45 + 1.2 * random() ** 1.6; s[o + 2] = nz; s[o + 3] = time; touched = true
      }
      if (touched) spot.needsUpdate = true
    },
    moved: (x, z) => { flock.x += x; flock.z += z; for (const k of kites) { k.x += x; k.z += z } for (let i = 0; i < FLIES; i++) { s[i * 4] = s[i * 4]! + x; s[i * 4 + 2] = s[i * 4 + 2]! + z } spot.needsUpdate = true },
    dispose: () => { for (const m of [birds, flies]) { scene.remove(m); m.geometry.dispose(); (m.material as ShaderMaterial).dispose() } },
  }
}
