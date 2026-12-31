/** Falling rain and snow, the small rings and splashes where drops land, and lightning. All of it moves on the graphics card. */
import { BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, Vector2, Vector3, type PerspectiveCamera } from 'three'
import { clamp01, ramp } from './numbers'

export const DROPS = 9000, SPOTS = 900
const LIFE = 0.42, NEAR = new Vector3(13, 9, 13), FAR = new Vector3(38, 19, 38)
/** Flakes are seen less far than drops, so they stand closer together. */
const FLAKES_NEAR = new Vector3(8.5, 7, 8.5), FLAKES_FAR = new Vector3(27, 15, 27)
const wrap = (x: number, by: number) => x - Math.floor(x / by) * by
/** How many drops are drawn for so many mm an hour: many for little rain already, for an eye sees the first ones best. */
export const dropsFor = (mm: number): number => mm < 0.02 ? 0 : Math.round(DROPS * Math.min(1, 0.05 + 0.95 * (mm / 45) ** 0.6))
/** ... and how many flakes: they are slow, so many more of them are in the air at once. */
export const flakesFor = (mm: number): number => mm < 0.02 ? 0 : Math.round(DROPS * Math.min(1, 0.12 + 0.88 * (mm / 4) ** 0.6))

export interface Rain {
  group: Group
  update: (o: { camera: PerspectiveCamera; focus: Vector3; dt: number; rain: number; /** 0 only drops .. 1 only flakes. */ snow: number; windX: number; windZ: number; colour: Color; height: (x: number, z: number) => number | null; covered: boolean; pixels: number }) => void
  dispose: () => void
}
export function makeRain(random: () => number = Math.random): Rain {
  const group = new Group(); group.name = 'rain'
  /* a box full of streaks goes with the camera, but each streak keeps its place in the world. One that leaves the box comes in on the other side */
  const drop = new InstancedBufferGeometry(), seed = new Float32Array(DROPS * 4); for (let i = 0; i < seed.length; i++) seed[i] = random()
  drop.setAttribute('position', new BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0]), 3)); drop.setIndex([0, 1, 2, 2, 1, 3]); drop.setAttribute('seed', new InstancedBufferAttribute(seed, 4))
  const u = { uCentre: { value: new Vector3() }, uNear: { value: NEAR }, uFar: { value: FAR }, uFlownNear: { value: new Vector3() }, uFlownFar: { value: new Vector3() }, uSpeed: { value: new Vector3() }, uColour: { value: new Color() }, uStrong: { value: 1 }, uInner: { value: 0 }, uPixel: { value: 0.001 }, uSnow: { value: 0 }, uBoxNear: { value: FLAKES_NEAR }, uBoxFar: { value: FLAKES_FAR }, uSnowNear: { value: new Vector3() }, uSnowFar: { value: new Vector3() }, uClock: { value: 0 } }
  const streaks = new Mesh(drop, new ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, side: DoubleSide, fog: false,
    vertexShader: `attribute vec4 seed; varying float vShow, vFlake; varying vec2 vAt; uniform vec3 uCentre, uNear, uFar, uFlownNear, uFlownFar, uSpeed, uSnowNear, uSnowFar, uBoxNear, uBoxFar; uniform float uInner, uPixel, uSnow, uClock;
      void main(){
        // the same quads are drops or flakes, so sleet costs no more than rain
        bool far = seed.w > .34, flake = fract(seed.w * 53.) < uSnow; vec3 box = flake ? (far ? uBoxFar : uBoxNear) : (far ? uFar : uNear), part = fract(seed.xyz + ((flake ? (far ? uSnowFar : uSnowNear) : (far ? uFlownFar : uFlownNear)) - uCentre) / box) - .5, at = uCentre + part * box; vFlake = flake ? 1. : 0.;
        vec3 way = uSpeed * (.8 + .4 * fract(seed.w * 71.)) * (far ? .034 : .021);
        // a flake sways on its way down, each in its own time
        if (flake) at += vec3(sin(uClock * (.7 + seed.x) + seed.y * 40.), .3 * sin(uClock * (.9 + seed.z) + seed.x * 40.), cos(uClock * (.6 + seed.y) + seed.z * 40.)) * .22;
        vec4 a = viewMatrix * vec4(at, 1.), b = viewMatrix * vec4(at + way, 1.), p = mix(a, b, position.y);
        float real = .0022 + .0016 * fract(seed.w * 37.), away = max(length(p.xyz), .3), wide = max(real, away * uPixel * .85);
        if (flake) { p = a; away = max(length(p.xyz), .3); real = .007 + .011 * pow(fract(seed.w * 37.), 2.); wide = max(real, away * uPixel * 1.5); p.xy += vec2(position.x, position.y * 2. - 1.) * wide; }
        else p.xyz += normalize(cross(b.xyz - a.xyz, p.xyz)) * position.x * wide;
        vec3 edge = 1. - smoothstep(.36, .5, abs(part)); float flat2 = length(at.xz - uCentre.xz);
        vShow = edge.x * edge.y * edge.z * mix(1., real / wide, .62) * smoothstep(.35, 1.2, away) * smoothstep(uInner, uInner + .6, flat2 + (uInner > .0 ? 0. : 1.));
        vAt = position.xy; gl_Position = projectionMatrix * p; }`,
    fragmentShader: `varying float vShow, vFlake; varying vec2 vAt; uniform vec3 uColour; uniform float uStrong;
      void main(){ float a = vFlake > .5 ? vShow * .92 * smoothstep(1., .3, length(vec2(vAt.x, vAt.y * 2. - 1.))) : vShow * uStrong * (1. - vAt.x * vAt.x) * smoothstep(0., .25, vAt.y) * smoothstep(1., .6, vAt.y); if (a < .004) discard; gl_FragColor = vec4(uColour, a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  })); streaks.frustumCulled = false; streaks.renderOrder = 950; group.add(streaks)

  /* where drops land: a ring on the wet ground, and a few tiny drops that jump up */
  const land = new InstancedBufferGeometry(), spots = new InstancedBufferAttribute(new Float32Array(SPOTS * 4).fill(-99), 4), slopes = new InstancedBufferAttribute(new Float32Array(SPOTS * 3), 3); spots.setUsage(DynamicDrawUsage); slopes.setUsage(DynamicDrawUsage)
  land.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0, -1, 0, 1, 1, 0, 1, -1, 1, 1, 1, 1, 1]), 3)); land.setIndex([0, 1, 2, 2, 1, 3, 4, 5, 6, 6, 5, 7]); land.setAttribute('spot', spots); land.setAttribute('slope', slopes)
  const s = { uNow: { value: 0 }, uColour: u.uColour, uStrong: { value: 0.5 } }
  const splashes = new Mesh(land, new ShaderMaterial({
    uniforms: s, transparent: true, depthWrite: false, side: DoubleSide, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: `attribute vec4 spot; attribute vec3 slope; varying vec3 vAt; varying float vAge, vFade; uniform float uNow;
      void main(){ float age = (uNow - spot.w) / ${LIFE}; vAge = age; vAt = position; vec3 at = spot.xyz; float size = slope.z;
        if (age < 0. || age > 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
        if (position.z < .5) { vec2 o = position.xy * size; at += vec3(o.x, dot(slope.xy, o) + .012, o.y); }
        else { vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]); at += right * position.x * size * .7 + vec3(0., position.y * size * .95, 0.); }
        vec4 p = viewMatrix * vec4(at, 1.); vFade = smoothstep(17., 7., -p.z) * smoothstep(.3, 1., -p.z); gl_Position = projectionMatrix * p; }`,
    fragmentShader: `varying vec3 vAt; varying float vAge, vFade; uniform vec3 uColour; uniform float uStrong;
      void main(){ float a;
        if (vAt.z < .5) { float r = length(vAt.xy), w = fwidth(r) + .1; a = smoothstep(w, 0., abs(r - .15 - vAge * .7)) * (1. - vAge) * .5; }
        else { float up = 4. * vAge * (1. - vAge) * .75; vec2 p = vec2(abs(vAt.x) - vAge * .75, vAt.y - up); float one = length(p * vec2(1., .8)), two = length(vec2(vAt.x + .1 * vAge, vAt.y - up * 1.25)); a = (smoothstep(.17, .04, one) + smoothstep(.15, .03, two)) * (1. - vAge * vAge) * .9; }
        a *= vFade * uStrong; if (a < .01) discard; gl_FragColor = vec4(uColour, a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  })); splashes.frustumCulled = false; splashes.renderOrder = 940; group.add(splashes)
  const ahead = new Vector3(); let next = 0, owed = 0, inner = 0
  return {
    group,
    update: ({ camera, focus, dt, rain, snow, windX, windZ, colour, height, covered, pixels }) => {
      const count = Math.round(dropsFor(rain) * (1 - snow) + flakesFor(rain) * snow), wet = rain * (1 - snow); streaks.visible = count > 0; splashes.visible = dropsFor(wet) > 0 && snow < 0.95; inner += ((covered ? 4.5 : 0) - inner) * Math.min(1, dt * 5); if (!count) return
      // big drops fall faster than drizzle, and the wind carries all of them along
      const fall = 5 + 4 * ramp(0.2, 12, rain), lean = 0.75; u.uSpeed.value.set(windX * lean, -fall, windZ * lean); drop.instanceCount = count
      for (const [flown, box] of [[u.uFlownNear.value, NEAR], [u.uFlownFar.value, FAR]] as const) flown.set(wrap(flown.x + windX * lean * dt, box.x), wrap(flown.y - fall * dt, box.y), wrap(flown.z + windZ * lean * dt, box.z))
      if (snow > 0) {
        u.uSnow.value = snow > 0.98 ? 1 : snow; u.uClock.value = (u.uClock.value + dt) % 5000; const sinks = 0.9 + 0.5 * ramp(0.3, 4, rain)
        for (const [flown, box] of [[u.uSnowNear.value, FLAKES_NEAR], [u.uSnowFar.value, FLAKES_FAR]] as const) flown.set(wrap(flown.x + windX * 0.8 * dt, box.x), wrap(flown.y - sinks * dt, box.y), wrap(flown.z + windZ * 0.8 * dt, box.z))
      } else u.uSnow.value = 0
      camera.getWorldDirection(ahead); u.uCentre.value.copy(camera.position).addScaledVector(ahead, 2.5); u.uColour.value.copy(colour); u.uInner.value = inner < 0.05 ? 0 : inner
      u.uPixel.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / pixels; u.uStrong.value = 0.34 + 0.2 * ramp(1, 30, rain); s.uStrong.value = 0.38 + 0.2 * ramp(1, 20, rain)
      s.uNow.value += dt; if (s.uNow.value > 2000) { s.uNow.value = 0; for (let i = 0; i < SPOTS; i++) spots.setW(i, -99) }
      if (!splashes.visible || camera.position.y - focus.y > 25) { splashes.visible = false; return }
      owed += (SPOTS / LIFE) * clamp01(0.06 + 0.94 * (wet / 30) ** 0.7) * dt; let n = Math.min(60, Math.floor(owed)); owed -= n; if (owed > 60) owed = 0
      const cx = camera.position.x + ahead.x * 5, cz = camera.position.z + ahead.z * 5, touched = n > 0
      for (; n > 0; n--) {
        const a = random() * 2 * Math.PI, r = 11 * random() ** 0.62, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r; next = (next + 1) % SPOTS
        const y = inner > 0.5 && Math.hypot(x - focus.x, z - focus.z) < inner ? null : height(x, z)
        if (y === null) { spots.setW(next, -99); continue }
        spots.setXYZW(next, x, y, z, s.uNow.value - random() * dt); slopes.setXYZ(next, ((height(x + 0.4, z) ?? y) - y) / 0.4, ((height(x, z + 0.4) ?? y) - y) / 0.4, 0.05 + 0.07 * random())
      }
      if (touched) spots.needsUpdate = slopes.needsUpdate = true
    },
    dispose: () => { for (const m of [streaks, splashes]) { m.geometry.dispose(); m.material.dispose() } },
  }
}

/* ---------- lightning ---------- */

export interface Lightning {
  mesh: Mesh
  /** How bright it is now, 0..1, and in which direction. */
  now: () => number; at: Vector3
  update: (dt: number, storm: number, camera: Vector3, land: number) => void
  strike: (metres: number, side: number) => void
  dispose: () => void
}
/** `thunder` is called when the sound arrives, with the distance in metres. Calm: no light at all, only the sound. */
export function makeLightning({ thunder, calm = false, random = Math.random }: { thunder?: (metres: number) => void; calm?: boolean; random?: () => number }): Lightning {
  const PARTS = 40, pos: number[] = [], index: number[] = []
  // one long way down and two side ways: along, side, which
  for (let w = 0; w < 3; w++) for (let i = 0; i <= PARTS; i++) { const n = pos.length / 3; pos.push(i / PARTS, -1, w, i / PARTS, 1, w); if (i < PARTS) index.push(n, n + 1, n + 2, n + 2, n + 1, n + 3) }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setIndex(index)
  const u = { uFoot: { value: new Vector3() }, uSize: { value: new Vector2(700, 3) }, uSeed: { value: 0 }, uBright: { value: 0 } }
  const mesh = new Mesh(g, new ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, side: DoubleSide, fog: false,
    vertexShader: `uniform vec3 uFoot; uniform vec2 uSize; uniform float uSeed; varying float vSide, vAlong;
      float r(float n){ return fract(sin(n * 12.9898 + uSeed) * 43758.5453) - .5; }
      float bent(float t, float s){ float sum = 0., a = 1., f = 4.; for (int i = 0; i < 4; i++) { float x = t * f, k = floor(x); sum += a * mix(r(k + s), r(k + 1. + s), x - k); a *= .5; f *= 2.3; } return sum; }
      void main(){ float t = position.x, w = position.z, start = w < .5 ? 0. : .25 + .3 * (r(w * 7.) + .5), down = w < .5 ? t : start + t * .35; float x = bent(down, 3.) * .2;
        if (w > .5) x += t * (.22 + .2 * r(w)) * (w < 1.5 ? 1. : -1.) + bent(t, 20. * w) * .06;
        vec4 p = viewMatrix * vec4(uFoot + vec3(0., (1. - down) * uSize.x, 0.), 1.); p.x += x * uSize.x + position.y * uSize.y * (w < .5 ? 1. : .5) * (1.2 - t); vSide = position.y; vAlong = t; gl_Position = projectionMatrix * p; }`,
    fragmentShader: `varying float vSide, vAlong; uniform float uBright; void main(){ float a = (1. - vSide * vSide); gl_FragColor = vec4(mix(vec3(.6, .7, 1.), vec3(1.), a), a * uBright * smoothstep(0., .12, vAlong));
      #include <colorspace_fragment>
      }`,
  })); mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 910; mesh.name = 'lightning'
  let wait = 3, age = 9, bright = 0, second = 0.12, floor = 0; const seen = new Vector3(), at = new Vector3(0, 0.2, 1), sounds: { in: number; far: number }[] = []
  const strike = (far: number, a: number) => {
    age = 0; second = 0.09 + 0.12 * random(); sounds.push({ in: far / 340, far }); at.set(Math.cos(a), 0.18, Math.sin(a)).normalize()
    u.uFoot.value.set(seen.x + Math.cos(a) * far, floor - 30, seen.z + Math.sin(a) * far); u.uSeed.value = random() * 60; u.uSize.value.set(760, Math.max(1.6, far * 0.0012))
  }
  return {
    mesh, at, now: () => bright, strike,
    update: (dt, storm, camera, land) => {
      seen.copy(camera); floor = land
      for (const s of sounds) { s.in -= dt; if (s.in <= 0) thunder?.(s.far) }
      for (let i = sounds.length - 1; i >= 0; i--) if (sounds[i]!.in <= 0) sounds.splice(i, 1)
      age += dt
      if (storm > 0.2 && (wait -= dt * storm) <= 0) {
        wait = 5 + 16 * random(); strike(900 + 5200 * random() ** 1.4, random() * 2 * Math.PI)
      }
      const b = age > 1.2 ? 0 : Math.exp(-age * 13) + (age > second ? 0.75 * Math.exp(-(age - second) * 11) : 0) + (age > second * 2.4 ? 0.4 * Math.exp(-(age - second * 2.4) * 7) : 0)
      bright = calm ? 0 : Math.min(1, b); mesh.visible = bright > 0.03; u.uBright.value = Math.min(1, bright * 1.6)
    },
    dispose: () => { g.dispose(); (mesh.material as ShaderMaterial).dispose() },
  }
}
