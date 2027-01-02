/** With #at=lat,lon: on real land, see animals.land.ts. Else: animals alone on a plain, to look at their bodies and how they hold themselves. sheet(['zebu'], [['stand', 90, 5]]) puts many views into one picture. */
import * as THREE from 'three'
import { createBodies } from '../src/animals/bodies'
import { OWN, PATTERN, ROW, spots } from '../src/animals/coat'
import { NAMES, SPECS, type Name } from '../src/animals/kinds'
import { frameOf, hold, newPose, type Pose } from '../src/animals/pose'
import { LOOKS } from '../src/animals/looks'
import { PREY } from '../src/animals/hunt'
import { makeLook } from '../src/world/look'
import { Beast, type Around, type Doing } from '../src/animals/beast'

if (location.hash.includes('at=')) await import('./animals.land'); else plainly()
function plainly() {
const look = makeLook(), renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }); renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.setSize(innerWidth, innerHeight); document.body.style.margin = '0'; document.body.append(renderer.domElement)
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.1, 2000); scene.background = new THREE.Color('#c3d3e2'); look.haze.value.set('#c3d3e2')
const sun = new THREE.DirectionalLight('#fff2dc', 2.9); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 10, far: 900 }); sun.shadow.normalBias = 0.05; sun.shadow.bias = -0.0002; sun.shadow.radius = 1.6
sun.position.set(0.45, 0.75, 0.5).multiplyScalar(400); scene.add(new THREE.HemisphereLight('#dfeaf5', '#7d8a5e', 1.5), sun)
const plain = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#7a8a4c', roughness: 1 })); plain.receiveShadow = true; scene.add(plain)
const bodies = createBodies(look, NAMES.length), dark = spots(NAMES.length); scene.add(bodies.mesh, dark.mesh)
const frames = NAMES.map((n) => frameOf(SPECS[n])), poses = NAMES.map(newPose), m = new THREE.Matrix4(), data = bodies.table.image.data as Float32Array
/** The ways to stand that are tried. */
const HOLD: Record<string, (p: Pose, f: (typeof frames)[number]) => void> = {
  stand: () => {}, graze: (p, f) => { p.neck = f.low; p.head = f.lowHead; p.pitch = -f.bow / f.h * 1.1; p.sink = f.bow * 0.45 }, lie: (p) => { p.lie = 1; p.neck = -0.1 }, sit: (p) => { p.sit = 1; p.neck = -0.15 }, side: (p) => { p.side = 1; p.hand = 1; p.neck = -0.25; p.head = -0.1; p.neckYaw = -0.12 },
  look: (p) => { p.neck = 0.12; p.neckYaw = 0.7; p.headYaw = 0.5; p.ears = 1 }, walk: (p, f) => { const u = [0.3, -0.28, 0.05, -0.02]; for (let i = 0; i < 4; i++) p.feet[i * 5 + 2] += u[i] * f.h * 0.9; p.feet[2 * 5 + 1] = 0.12 * f.h; p.feet[2 * 5 + 4] = -0.7; p.feet[1] = 0; p.feet[4] = -0.35 },
}
function put(i: number, how: string, x = 0, z = 0, yaw = 0, pick = 0) {
  const f = frames[i], p = poses[i], look_ = LOOKS[NAMES[i]][pick % LOOKS[NAMES[i]].length]; Object.assign(p, newPose()); for (let n = 0; n < 4; n++) { const [a, b] = f.foot[n >> 1]; p.feet.set([n & 1 ? a : -a, 0, b, 0, 0], n * 5) }
  HOLD[how](p, f); hold(f, p, data, i * ROW * 4); const o = (i * ROW + OWN) * 4, a = new THREE.Color(look_.tone), b = new THREE.Color(look_.second ?? '#ffffff'); data.set([a.r, a.g, a.b, 0.37, b.r, b.g, b.b, PATTERN[look_.pattern ?? 'plain'], 1, look_.horns === false ? 0 : 1, f.h, look_.much ?? 0.5], o); bodies.table.needsUpdate = true
  bodies.place(i, m.makeRotationY(yaw).setPosition(x, 0, z)); bodies.set(i, NAMES[i], true)
}
const ready = () => NAMES.every((n) => bodies.want(n))
let paused = false
function sheet(kinds: Name[], views: [how: string, degrees: number, far: number, up?: number, pick?: number][], columns = views.length) {
  paused = true; const count = kinds.length * views.length, w = innerWidth / columns, h = innerHeight / Math.ceil(count / columns), c = document.createElement('canvas'); c.width = innerWidth * 2; c.height = innerHeight * 2; c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:9'; const g = c.getContext('2d')!; g.scale(2, 2); camera.aspect = w / h
  let n = 0; for (const k of kinds) for (const [how, degrees, away, up = 1.5, pick = 0] of views) {
    const i = NAMES.indexOf(k), s = frames[i].h, close = away < 0, far = Math.abs(away); NAMES.forEach((_, j) => bodies.set(j, null)); put(i, how, 0, 0, 0, pick); const a = (degrees * Math.PI) / 180; camera.fov = far > 20 ? 50 : 2 * Math.atan((s * (close ? 0.45 : 1.15)) / far) * 57.3; camera.updateProjectionMatrix()
    camera.position.set(Math.sin(a) * far, up, -Math.cos(a) * far); if (up > 4) camera.position.set(0.01, up, 0.01); camera.lookAt(0, s * 0.68, -s * 0.12); if (close) { const hd = SPECS[k].neck[SPECS[k].neck.length - 1]; camera.lookAt(0, hd[0] * s, (hd[1] - 0.1) * s) }
    dark.place.set([0, 0, 0, 1]); dark.lie.set([s * 0.42, s * 0.95, 0, 0]); dark.turn.set([1, 0]); dark.changed(1)
    renderer.render(scene, camera); const e = renderer.domElement; g.drawImage(e, 0, 0, e.width, e.height, (n % columns) * w, Math.floor(n / columns) * h, w - 1, h - 1); n++
  }
  document.body.append(c)
}
/** One picture of each, without anything around it: for the collection of the hunter, see tools/animal-pictures.mjs. */
async function portraits(wide: number, high: number, columns: number, quality = 0.86): Promise<string> {
  paused = true; const kinds = Object.keys(PREY) as Name[], c = document.createElement('canvas'); c.width = wide * columns; c.height = high * Math.ceil(kinds.length / columns); const g = c.getContext('2d')!; renderer.setPixelRatio(2); renderer.setSize(wide * 2, high * 2); scene.background = null; plain.visible = dark.mesh.visible = false; camera.aspect = wide / high; g.imageSmoothingQuality = 'high'
  for (const [n, k] of kinds.entries()) { const i = NAMES.indexOf(k), s = frames[i].h, a = 1.08, far = s * 7; NAMES.forEach((_, j) => bodies.set(j, null)); put(i, 'stand'); camera.fov = 17.2; camera.updateProjectionMatrix(); camera.position.set(Math.sin(a) * far, s * 1.5, -Math.cos(a) * far); const tall = ['camel', 'llama', 'deer', 'reindeer', 'ibex', 'sika', 'springbok', 'horse', 'zebra'].includes(k); camera.lookAt(0, s * (tall ? 0.86 : 0.68), -s * 0.16); if (tall) { camera.fov = 18.5; camera.updateProjectionMatrix() } renderer.render(scene, camera); g.drawImage(renderer.domElement, (n % columns) * wide, Math.floor(n / columns) * high, wide, high) }
  return c.toDataURL('image/webp', quality)
}
// ---- one that lives ----
const beast = new Beast(), hill = { a: 0, b: 0 }, around: Around = { time: 0, calm: false, night: 0, x: 500, y: 1.6, z: 0, height: (x, z) => x * hill.a + z * hill.b, free: () => true }
function born(name: Name, doing: Doing = 'stand', pick = 0) {
  const i = NAMES.indexOf(name), l = LOOKS[name][pick]; NAMES.forEach((_, j) => bodies.set(j, null)); put(i, 'stand', 0, 0, 0, pick); void l; beast.put(name, frames[i], 7, 0, 0, 0, doing, around); plain.rotation.set(-Math.atan(hill.b), 0, Math.atan(hill.a)); return beast
}
/** Runs it. Tells how far a standing foot moved, and how far feet are from the ground. */
function advance(seconds: number, dt = 1 / 60) {
  let slid = 0, off = 0, deep = 0; const i = NAMES.indexOf(beast.name), was = new Float64Array(12)
  for (let t = 0; t < seconds - 1e-9; t += dt) {
    for (let n = 0; n < 4; n++) for (let c = 0; c < 3; c++) was[n * 3 + c] = beast.planted(n) ? beast.feet[n * 6 + c] : NaN
    around.time += dt; beast.update(dt, around)
    for (let n = 0; n < 4; n++) if (beast.planted(n)) { const d = Math.hypot(beast.feet[n * 6] - was[n * 3], beast.feet[n * 6 + 2] - was[n * 3 + 2]); if (d === d) slid = Math.max(slid, d); off = Math.max(off, Math.abs(beast.feet[n * 6 + 1] - around.height(beast.feet[n * 6], beast.feet[n * 6 + 2])!)) }
  }
  hold(beast.f, beast.pose, data, i * ROW * 4); bodies.table.needsUpdate = true; bodies.place(i, m.makeRotationY(-beast.yaw).setPosition(beast.x, beast.y, beast.z)); void deep
  return { x: beast.x, z: beast.z, speed: beast.speed, slid, off, doing: beast.doing }
}
/** `count` moments, `gap` seconds apart, seen from beside it. `do_` is called before each. */
function film(count: number, gap: number, degrees = 90, far = 7, up = 1.5, columns = 5, do_: (i: number) => void = () => {}, close = 1) {
  paused = true; const w = innerWidth / columns, h = innerHeight / Math.ceil(count / columns), c = document.createElement('canvas'); c.width = innerWidth * 2; c.height = innerHeight * 2; c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:9'; const g = c.getContext('2d')!; g.scale(2, 2); camera.aspect = w / h; const s = beast.f.h, out: unknown[] = []
  for (let n = 0; n < count; n++) {
    do_(n); out.push(advance(gap)); const a = beast.yaw + (degrees * Math.PI) / 180; camera.fov = 2 * Math.atan((s * 1.15 * close) / far) * 57.3; camera.updateProjectionMatrix(); camera.position.set(beast.x + Math.sin(a) * far, beast.y + up, beast.z - Math.cos(a) * far); camera.lookAt(beast.x, beast.y + s * 0.6, beast.z)
    dark.changed(0); renderer.render(scene, camera); const e = renderer.domElement; g.drawImage(e, 0, 0, e.width, e.height, (n % columns) * w, Math.floor(n / columns) * h, w - 1, h - 1)
  }
  document.body.append(c); return out
}
Object.assign(window, { beast, around, hill, born, advance, film, sheet, portraits, NAMES, trial: { scene, camera, renderer, bodies }, numbers: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }) })
renderer.setAnimationLoop(() => { if (paused) return; if (ready() && !document.documentElement.dataset.ready) document.documentElement.dataset.ready = '1'; camera.position.set(0, 3, 12); camera.lookAt(0, 1, 0); renderer.render(scene, camera) })
}
