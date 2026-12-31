/** Quiet life around the visitor: birds of the region in the air and on the ground, and fireflies over the grass on warm nights. Two draw calls, and next to nothing is made anew while it runs. */
import { AdditiveBlending, BufferAttribute, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, Vector3, type PerspectiveCamera, type Scene } from 'three'
import { isStorm, mistOf, type Weather } from '../data/weather'
import { hash, seeded } from '../plants/random'
import { tileOf } from '../world/geo'
import type { Ground, Look } from '../world/parts'
import { createWalkers, GROUPS } from './birds-ground'
import { birdOf, choose, living, numberOf, type BirdName, type Living } from './birds-kinds'
import { isTown, isVillage } from './birds-where'
import { makeBirds, SEEN as FAR } from './birds-shape'
import { ramp } from './numbers'

export interface Region { lat: number; lon: number; /** How green the place is, 0 town or desert .. 1 fields and forest. */ green: number; /** The day, for the birds of the season. Left out: today. */ date?: Date }
export interface Life {
  /** `focus` is the person or the jeep. `sunHigh`: the sine of the height of the sun, as sunFrom(place, at).y. */
  update: (camera: PerspectiveCamera, focus: Vector3, dt: number, now: Weather, sunHigh: number) => void
  /** The zero point of the land moved: the same metres as for everything else. */
  moved: (x: number, z: number) => void
  /** How much life there is, 0 none .. 1 all. For slow computers less. */
  amount: (share: number) => void
  /** How many are there now, 0 when they have faded away. */
  count: { flock: number; circling: number; ground: number; flies: number }
  /** Which ones are there now. For trying it. */
  who: () => string[]
  /** A flock comes at once. Only for trying it. */
  fly: () => void
  dispose: () => void
}

/* ---------- when they are there ---------- */

/** 0 no bird is in the air .. 1 all is well: daylight, no rain, no storm, no thick mist. */
export const birdsLike = (w: Weather, sunHigh: number): number => w.rain >= 0.1 || isStorm(w) ? 0 : ramp(0, 0.08, sunHigh) * (1 - ramp(35, 55, w.wind)) * (1 - ramp(0.3, 0.7, mistOf(w, sunHigh)))
/** Kites and vultures circle where warm air rises, with the sun well up. Those of the coast and of the mountains need only the wind. */
export const circlingLike = (w: Weather, sunHigh: number, warm: boolean): number => birdsLike(w, sunHigh) * (warm ? ramp(5, 14, w.temperature) * ramp(0.12, 0.3, sunHigh) * (1 - ramp(25, 40, w.wind)) : ramp(0.03, 0.12, sunHigh))
/** On the ground they stay a little longer, in the first drops and in mist. At night all are asleep in the trees. */
export const walkingLike = (w: Weather, sunHigh: number): number => (w.rain >= 0.4 || isStorm(w) ? 0 : 1 - 0.7 * ramp(0.05, 0.4, w.rain)) * ramp(-0.02, 0.06, sunHigh) * (1 - ramp(45, 65, w.wind))
/** Ducks do not mind rain. */
export const swimmingLike = (w: Weather, sunHigh: number): number => (isStorm(w) ? 0 : 1 - ramp(3, 8, w.rain)) * ramp(-0.06, 0.04, sunHigh) * (1 - ramp(45, 65, w.wind))
/** Fireflies: after dusk, warm, no rain and little wind, and only where something grows. `wet`: the ground is still wet from the rain. */
export const firefliesLike = (w: Weather, sunHigh: number, green: number, wet = 0): number => w.rain >= 0.05 ? 0 : ramp(-0.05, -0.13, sunHigh) * ramp(16, 22, w.temperature) * (1 - ramp(10, 22, w.wind)) * ramp(0.1, 0.6, green) * (1 - 0.8 * ramp(0.2, 0.7, wet))

const FLOCK = 12, CIRCLING = 3, FLIES = 110, NEAR = 25, /** Metres: birds do not climb over higher houses. */ TALL = 85
/** At most so many birds at once. */
export const MOST = FLOCK + CIRCLING + GROUPS.reduce((a, b) => a + b, 0)
/** Who needs warm air to circle, and how high they do it, in metres over the land. */
const WARM: ReadonlySet<BirdName> = new Set<BirdName>(['blackKite', 'brahminyKite', 'griffon', 'egyptianVulture', 'blackVulture'])
const HIGH: Partial<Record<BirdName, number>> = { griffon: 75, egyptianVulture: 60, goldenEagle: 85, frigatebird: 60, blackVulture: 50 }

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

export function createLife({ scene, look, calm = false, height, region, ground, random = Math.random, clock = () => Date.now() / 1000 }: {
  scene: Scene; look: Look; /** "Less movement" is set: no flocks, no swarm that starts up, and fireflies that glow without blinking. */ calm?: boolean
  height: (x: number, z: number) => number | null; region: () => Region; /** The land. Without it there are no birds on the ground. */ ground?: Ground
  /** Chance for what they do, not for who is there. */ random?: () => number; /** Seconds. Passing flocks follow the real clock, so that two visitors see the same ones. */ clock?: () => number
}): Life {
  const changing = (g: InstancedBufferGeometry, name: string, each: number, count: number) => { const a = new InstancedBufferAttribute(new Float32Array(each * count), each); a.setUsage(DynamicDrawUsage); g.setAttribute(name, a); return a }
  const flight = makeBirds(MOST, look), walkers = ground ? createWalkers({ flight, ground, look, calm, random }) : null
  const fly = new InstancedBufferGeometry(); fly.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3)); fly.setIndex([0, 1, 2, 2, 1, 3]); const spot = changing(fly, 'place', 4, FLIES), own = changing(fly, 'own', 4, FLIES)
  const u = { uTime: { value: 0 }, uShown: { value: 0 }, uCalm: { value: calm ? 1 : 0 }, uAround: { value: new Vector3() } }
  const flies = new Mesh(fly, new ShaderMaterial({ uniforms: u, vertexShader: FLY_VERTEX, fragmentShader: FLY_FRAGMENT, transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false })); flies.frustumCulled = false; flies.visible = false; flies.renderOrder = 930; flies.name = 'fireflies'; scene.add(flight.mesh, flies)
  const { place, way, wing, act, spot: under, more } = flight, s = spot.array as Float32Array
  for (let i = 0; i < FLIES * 4; i++) own.array[i] = random()
  // the share at which each of them comes in is spread evenly, so that half the share is half of them
  for (let i = 0; i < FLIES; i++) { own.array[i * 4 + 3] = (i + 0.5) / FLIES; s[i * 4] = 1e9 }

  const count = { flock: 0, circling: 0, ground: 0, flies: 0 }, begun = clock(), SLOT = 95, ROUND = 260
  /** Four lots for each bird in the air: how it differs from the others. */
  const lot = new Float32Array((FLOCK + CIRCLING) * 4)
  const flock = { there: false, kind: 'egret' as BirdName, n: 0, x: 0, y: 0, z: 0, dx: 1, dz: 0, ax: 0, az: 0, up: 60, roofs: -Infinity, asks: 0, speed: 11, shown: 0, slot: -1, wait: 0, row: 1.5, now: false }
  const circling = Array.from({ length: CIRCLING }, () => ({ kind: null as BirdName | null, x: 0, y: 0, z: 0, wide: 35, turn: 0, side: 1, shown: 0, slot: -1, least: -Infinity, still: 0 }))
  let time = 0, next = 0, lat = 0, lon = 0, green = 0, month = 1, day = 0, square = { x: 0, y: 0 }, asked = 9, share = 1, alive: Living = { flock: {}, circle: {}, ground: {}, swim: {} }, knows = 0
  /** The middle of the part of the square in which the visitor is, 300 m wide: what passes there is the same for everybody. */
  const middle = { x: 0, z: 0, a: 0, b: 0 }
  const settle = (focus: Vector3) => {
    middle.x = focus.x; middle.z = focus.z; middle.a = square.x * 4; middle.b = square.y * 4
    if (ground) { const side = ground.frame.side, q = side / 4; for (const p of ground.pieces()) if (focus.x >= p.x && focus.z >= p.z && focus.x < p.x + side && focus.z < p.z + side) { const i = Math.floor((focus.x - p.x) / q), j = Math.floor((focus.z - p.z) / q); middle.x = p.x + (i + 0.5) * q; middle.z = p.z + (j + 0.5) * q; middle.a = p.tile.x * 4 + i; middle.b = p.tile.y * 4 + j } }
  }
  const around = { houses: 0, shops: 0, wall: 0, cover: 0, rice: false, water: 0, sea: 0 }
  /** Who lives here. Asked again from time to time, for one walks on. */
  const learn = (focus: Vector3) => {
    if (walkers?.where.ready()) walkers.where.around(focus.x, focus.z, around); const known = !!walkers?.where.ready()
    alive = living({ lat, lon, month, high: focus.y, town: known && isTown(around, lat), village: known && isVillage(around, lat), rice: known && around.rice, water: known && around.water < 60, sea: known && (around.sea < 60 || !!walkers?.where.coast()), dry: green < 0.25 })
  }
  /** Before the land around is read, nobody knows whether this is a town. After some seconds it goes on without. */
  const knownHere = () => (walkers ? walkers.where.ready() || time > 12 : time > 1)
  /** The height it needs over the houses of its next 14 seconds: enough time to climb without haste. */
  const ahead = () => { const d = flock.speed * 14; flock.roofs = walkers ? walkers.where.over(flock.x, flock.z, flock.x + flock.dx * d, flock.z + flock.dz * d, 20) + 8 : -Infinity }
  const start = (slot: number, focus: Vector3) => {
    settle(focus); const r = seeded(hash(middle.a, middle.b, day, slot)), comes = r(), kind = choose(alive.flock, r()); if (!kind || (comes > 0.62 * (0.4 + 0.6 * share) && !flock.now)) return
    const bird = birdOf(kind), a = r() * 2 * Math.PI, aside = (r() < 0.5 ? -1 : 1) * (15 + 95 * r()), dx = Math.cos(a), dz = Math.sin(a)
    // birds of the land do not cross wide water
    if (!bird.sea && walkers) { let wet = 0; for (let i = -2; i <= 2; i++) if (walkers.where.water(middle.x - dz * aside + dx * i * 55, middle.z + dx * aside + dz * i * 55) !== null) wet++; if (wet > 2) return }
    flock.kind = kind; flock.dx = dx; flock.dz = dz; flock.ax = middle.x; flock.az = middle.z; flock.x = middle.x - dx * FAR - dz * aside; flock.z = middle.z - dz * FAR + dx * aside; flock.shown = 0; flock.there = true
    const [least, most] = bird.many, goose = bird.marks === 'goose'; flock.n = Math.min(FLOCK, Math.max(1, Math.round((kind === 'egret' || goose ? 5 + 7 * r() : least + (most - least) * r()) * (0.5 + 0.5 * share)))); flock.up = goose ? 65 + 45 * r() : kind === 'swift' ? 16 + 20 * r() : 24 + 32 * r(); flock.speed = bird.flies * (0.9 + 0.2 * r()); flock.row = Math.max(0.9, bird.wing[0] * 2.4)
    // over the houses on its way. Where towers stand in the way, none comes
    for (let d = 0; d < 2 * FAR && walkers; d += 160) { const x = flock.x + dx * d, z = flock.z + dz * d; if (walkers.where.over(x, z, x + dx * 160, z + dz * 160, 20) > (height(x, z) ?? focus.y) + TALL) { flock.there = false; return } }
    ahead(); flock.y = Math.max((height(flock.x, flock.z) ?? focus.y) + flock.up, flock.roofs); for (let i = 0; i < FLOCK * 4; i++) lot[i] = r()
  }
  /** The wind carries the circles along, so the houses under them are asked for again from time to time. */
  const roofs = (k: { x: number; z: number; wide: number; least: number }) => { k.least = walkers ? walkers.where.over(k.x, k.z, k.x + look.wind.value.x * 2, k.z + look.wind.value.y * 2, k.wide + 12) + 12 : -Infinity }
  const circle = (i: number, slot: number, focus: Vector3) => {
    const k = circling[i]!; k.slot = slot; settle(focus); const r = seeded(hash(middle.a, middle.b, day, 5000 + (slot % 100_000))), first = r(), kind = choose(alive.circle, r()), second = choose(alive.circle, r()), alone = r()
    // often two of the same kind share the same rising air
    k.kind = i === 0 ? (first < 0.75 * (0.4 + 0.6 * share) ? kind : null) : i === 1 ? (first < 0.75 * (0.4 + 0.6 * share) && alone < 0.55 * share ? kind : null) : first > 0.35 && alone > 1 - 0.4 * share ? second : null; if (!k.kind) return
    const a = r() * 2 * Math.PI, d = 45 + 85 * r(), bird = birdOf(k.kind); for (let j = 0; j < i * 5; j++) r(); k.x = middle.x + Math.cos(a) * d + (i === 1 ? 14 * r() : 0) + (i === 2 ? 60 : 0); k.z = middle.z + Math.sin(a) * d + (i === 1 ? 14 * r() : 0)
    if (!bird.sea && walkers && walkers.where.water(k.x, k.z) !== null) { k.kind = null; return }
    k.y = (height(k.x, k.z) ?? focus.y) + (HIGH[k.kind] ?? 34) + 32 * r(); k.wide = (18 + 18 * r()) * (0.7 + 0.45 * bird.wing[0]); k.side = r() < 0.5 ? -1 : 1; k.turn = r() * 6.28; k.still = r() * 9; k.shown = 0; roofs(k); k.y = Math.max(k.y, k.least); if (k.least > (height(k.x, k.z) ?? focus.y) + TALL) k.kind = null; for (let j = 0; j < 4; j++) lot[(FLOCK + i) * 4 + j] = r()
  }

  return {
    count,
    amount: (v) => { share = Math.min(1, Math.max(0, v)); if (share > 0 && share < 0.02) share = 0.02 },
    who: () => [...(flock.there ? [`${flock.n} ${flock.kind} passing`] : []), ...circling.filter((k) => k.kind && k.shown > 0).map((k) => `${k.kind} circling`), ...(walkers?.groups.filter((g) => g.plan).map((g) => `${g.many} ${g.kind} ${g.up ? 'flying up' : 'on the ground'} at ${g.birds[0]!.x.toFixed(0)}, ${g.birds[0]!.z.toFixed(0)}`) ?? [])],
    fly: () => { flock.there = false; flock.now = true },
    update: (camera, focus, dt, now, sunHigh) => {
      dt = Math.min(dt, 0.1); time += dt; const at = begun + time
      if ((asked += dt) > 2) { const r = region(), date = r.date ?? new Date(); lat = r.lat; lon = r.lon; green = r.green; asked = 0; square = tileOf(r); month = date.getUTCMonth() + 1; day = Math.floor(date.getTime() / 864e5 + lon / 360) }
      if ((knows -= dt) <= 0) { knows = knownHere() && time > 1 ? 5 : 0.1; learn(focus); for (const k of circling) if (k.kind && k.shown > 0) roofs(k) }

      /* a flock now and then. In the evening they fly home, so more of them come */
      const like = birdsLike(now, sunHigh), slot = Math.floor(at / (sunHigh < 0.3 ? SLOT * 0.6 : SLOT)); let n = 0
      if (flock.slot < 0) flock.slot = slot
      if (!flock.there && !calm && like > 0.5 && share > 0 && knownHere() && (flock.now || flock.slot !== slot)) { flock.slot = slot; start(slot, focus); flock.now = false }
      if (flock.there) {
        flock.shown = like > 0.2 && share > 0 ? Math.min(1, flock.shown + dt / 3) : Math.max(0, flock.shown - dt / 5); flock.x += flock.dx * flock.speed * dt; flock.z += flock.dz * flock.speed * dt
        const land = height(flock.x + flock.dx * 40, flock.z + flock.dz * 40); if ((flock.asks -= dt) < 0) { flock.asks = 1; ahead() }
        const up = Math.max(land === null ? flock.y : land + flock.up, flock.roofs) - flock.y; flock.y += up > 0 ? Math.max(up * Math.min(1, dt * 0.25), Math.min(up, 3.2 * dt)) : up * Math.min(1, dt * 0.25)
        const x = flock.x - flock.ax, z = flock.z - flock.az; if (x * flock.dx + z * flock.dz > FAR || (flock.x - focus.x) ** 2 + (flock.z - focus.z) ** 2 > (FAR * 1.6) ** 2 || (flock.shown <= 0 && (like <= 0.2 || share <= 0))) { flock.there = false; flock.shown = 0 }
      }
      if (flock.there) {
        const b = birdOf(flock.kind), goose = b.marks === 'goose', swift = flock.kind === 'swift', which = numberOf(flock.kind), loose = goose ? 0.25 : swift ? 2.2 : 1
        for (let i = 0; i < flock.n; i++) {
          const k = n * 4, a = lot[i * 4]!, c = lot[i * 4 + 1]!, e = lot[i * 4 + 2]!, rank = Math.ceil(i / 2)
          // loose, never in a grid: each has its place behind the first one and strays a little from it. Geese keep their V
          const back = (goose ? rank * flock.row * 1.25 : i * flock.row * 1.1) + loose * (4 * a + 1.2 * Math.sin(time * 0.31 + a * 40)), aside = (i % 2 ? 1 : -1) * (goose ? rank * flock.row * 0.85 : i * flock.row * 0.75 + 4 * c * loose) + loose * 1.6 * Math.sin(time * (swift ? 0.6 : 0.23) + c * 50), sway = 0.5 * Math.cos(time * (swift ? 0.6 : 0.23) + c * 50) * loose
          place[k] = flock.x - flock.dx * back - flock.dz * aside; place[k + 1] = flock.y + (e - 0.5) * (goose ? 1.4 : 6) + 0.9 * Math.sin(time * 0.42 + e * 30) * loose; place[k + 2] = flock.z - flock.dz * back + flock.dx * aside; place[k + 3] = which
          way[k] = flock.dx; way[k + 1] = flock.dz; way[k + 2] = sway * 0.16; way[k + 3] = 0.05
          // some strokes, then a short glide. Geese row on without a rest
          wing[k] = 1; wing[k + 1] = (time * b.beats * 6.283 * (0.93 + 0.14 * a) + a * 6) % 6283; wing[k + 2] = goose ? 0.5 : 0.58 * (0.12 + 0.88 * ramp(-0.75, -0.2, Math.sin(time * (swift ? 1.9 : 0.7) + c * 30))); wing[k + 3] = flock.shown
          act[k] = act[k + 1] = act[k + 2] = act[k + 3] = 0; under[k] = under[k + 1] = 0; under[k + 2] = 99; under[k + 3] = 0.94 + 0.12 * lot[i * 4 + 3]!; more[k] = more[k + 1] = more[k + 2] = 0; more[k + 3] = 0.94 + 0.12 * e; n++
        }
      }
      count.flock = flock.there ? flock.n : 0

      /* wide circles on still wings, in air that drifts with the wind */
      const warm = circlingLike(now, sunHigh, true), cool = circlingLike(now, sunHigh, false), round = Math.floor(at / ROUND); count.circling = 0
      for (let i = 0; i < CIRCLING; i++) {
        const k = circling[i]!, x = k.x - focus.x, z = k.z - focus.z, likes = k.kind && WARM.has(k.kind) ? warm : cool, wanted = !!k.kind && share > 0 && likes > 0.3 && k.slot === round && x * x + z * z < 430 * 430
        if (k.shown <= 0 && !wanted) { if ((k.slot !== round || (k.kind && x * x + z * z > 430 * 430)) && share > 0 && cool > 0.3 && knownHere()) circle(i, round, focus); continue }
        if (!k.kind) continue
        const b = birdOf(k.kind), o = n * 4, l = (FLOCK + i) * 4, still = Math.max(0, Math.sin(time * 0.29 + k.still)), speed = b.flies * (calm ? 0.7 : 0.95); k.shown = Math.min(1, Math.max(0, k.shown + (wanted ? dt : -dt) / 4)); k.turn += (k.side * speed * dt) / k.wide; k.x += look.wind.value.x * 0.12 * dt; k.z += look.wind.value.y * 0.12 * dt
        const cos = Math.cos(k.turn), sin = Math.sin(k.turn), land = height(k.x + cos * k.wide, k.z + sin * k.wide), least = Math.max(k.least, land === null ? -Infinity : land + 22); if (k.y < least) k.y += Math.min(least - k.y, 3 * dt)
        place[o] = k.x + cos * k.wide; place[o + 1] = k.y + 5 * Math.sin(time * 0.05 + i * 3); place[o + 2] = k.z + sin * k.wide; place[o + 3] = numberOf(k.kind); way[o] = -sin * k.side; way[o + 1] = cos * k.side; way[o + 2] = Math.min(0.55, (speed * speed) / (9.8 * k.wide)) * k.side; way[o + 3] = 0.05
        wing[o] = 1; wing[o + 1] = (time * b.beats * 6.283) % 6283; wing[o + 2] = 0.03 + 0.45 * still ** 40; wing[o + 3] = ramp(0, 1, k.shown); act[o] = 0.25 * Math.sin(time * 0.5 + k.still); act[o + 1] = act[o + 2] = act[o + 3] = 0; under[o] = under[o + 1] = 0; under[o + 2] = 99; under[o + 3] = 0.95 + 0.1 * lot[l]!; more[o] = 0; more[o + 1] = 0.6; more[o + 2] = 0; more[o + 3] = 0.92 + 0.16 * lot[l + 1]!; if (k.shown > 0) count.circling++; n++
      }

      /* on the ground */
      const from = n; if (walkers) n = walkers.update({ n, focus, dt, like: walkingLike(now, sunHigh), swimLike: swimmingLike(now, sunHigh), share, lat, lon, month, day })
      count.ground = n - from; flight.show(n)

      /* fireflies: a few are looked at in each frame. One that was left behind gets a new place around the person, where it comes in softly */
      const glow = firefliesLike(now, sunHigh, green, look.wet.value) * share; u.uShown.value += (glow - u.uShown.value) * Math.min(1, dt * 0.4); count.flies = u.uShown.value < 0.01 ? 0 : Math.round(u.uShown.value * FLIES); flies.visible = count.flies > 0 && camera.position.y - focus.y < 40
      if (!flies.visible) return
      u.uTime.value = time; u.uAround.value.copy(focus); let touched = false
      for (let i = 0; i < 4; i++) {
        next = (next + 1) % FLIES; const o = next * 4, x = s[o]! - focus.x, z = s[o + 2]! - focus.z; if (x * x + z * z < (NEAR + 1) ** 2) continue
        const a = random() * 2 * Math.PI, r = NEAR * (0.12 + 0.88 * Math.sqrt(random())), nx = focus.x + Math.cos(a) * r, nz = focus.z + Math.sin(a) * r, land = height(nx, nz); if (land === null) continue
        s[o] = nx; s[o + 1] = land + 0.45 + 1.2 * random() ** 1.6; s[o + 2] = nz; s[o + 3] = time; touched = true
      }
      if (touched) spot.needsUpdate = true
    },
    moved: (x, z) => { flock.x += x; flock.z += z; flock.ax += x; flock.az += z; for (const k of circling) { k.x += x; k.z += z } walkers?.moved(x, z); for (let i = 0; i < FLIES; i++) { s[i * 4] = s[i * 4]! + x; s[i * 4 + 2] = s[i * 4 + 2]! + z } spot.needsUpdate = true },
    dispose: () => { scene.remove(flight.mesh, flies); flight.dispose(); flies.geometry.dispose(); (flies.material as ShaderMaterial).dispose() },
  }
}
