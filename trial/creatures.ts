/** Made animals, alone on a plain: film(['dog', 'hand:dinosaur'], 'walks', 8, .12) draws many moments into one picture. With #live: twelve of them on a land that is made up, with their own minds, and what they cost. Real files are looked for at /examples/NAME.glb. */
import * as THREE from 'three'
import { shapeOf, wearShape, type Shape } from '../src/assets/bones'
import { createCreatures, type Ask } from '../src/assets/creatures'
import { Gait, walkOf, type Moves } from '../src/assets/gait'
import { lifeOf, type AnimalLife, type Does } from '../src/assets/life'
import { readModel } from '../src/assets/model'
import { createPhysics } from '../src/person/physics'
import { toMetres } from '../src/world/geo'
import { makeLook } from '../src/world/look'
import { handMade, HOUSES, MEADOW, POND, pretendLand, type HandMade } from './creatures.land'

const look = makeLook(), renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true }); renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.setSize(innerWidth, innerHeight); document.body.style.margin = '0'; document.body.append(renderer.domElement)
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.1, 2000); scene.background = new THREE.Color('#c3d3e2'); look.haze.value.set('#c3d3e2')
const sun = new THREE.DirectionalLight('#fff2dc', 2.9); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 10, far: 900 }); sun.shadow.normalBias = 0.03; sun.shadow.bias = -0.0002; sun.position.set(0.45, 0.75, 0.5).multiplyScalar(400); scene.add(new THREE.HemisphereLight('#dfeaf5', '#7d8a5e', 1.5), sun, sun.target)
const plain = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#7a8a4c', roughness: 1 })); plain.receiveShadow = true; scene.add(plain)
/** Lines on the ground every half metre: does a foot slide? */
const grid = new THREE.GridHelper(60, 120, '#55603a', '#6b7745'); grid.position.y = 0.004; scene.add(grid)

const got = new Map<string, { model: THREE.Object3D; life: AnimalLife; shape: Shape }>()
async function load(name: string): Promise<{ model: THREE.Object3D; life: AnimalLife; shape: Shape }> {
  const old = got.get(name); if (old) return old; let m: { model: THREE.Object3D; life: AnimalLife }; if (name.startsWith('hand:')) m = handMade(name.slice(5) as HandMade); else { const f = await readModel(await (await fetch(`/examples/${name}.glb`)).arrayBuffer(), { wide: null }); m = { model: f.thing, life: lifeOf(f.thing) as AnimalLife } }
  const t = performance.now(), shape = shapeOf(m.model, m.life, look), all = { ...m, shape }; console.log(name, 'shape', (performance.now() - t).toFixed(1), 'ms', shape.triangles, 'triangles', shape.parts.length, 'parts', shape.frame.joints.length, 'joints'); got.set(name, all); return all
}
/** `count` moments of each, `gap` seconds apart, after `first` seconds. `fast`: times its walking speed. `degrees`: from where one looks, 90 is its right side. */
async function film(names: string[], does: Does, count: number, gap: number, o: { fast?: number; degrees?: number; first?: number; close?: number; up?: number; bend?: number; slope?: number; set?: Partial<Moves>; before?: Does; model?: boolean } = {}) {
  live = false; const { fast = 1, degrees = 90, first = 1, close = 1, up = 0.25, bend = 0, slope = 0 } = o, w = innerWidth / count, h = innerHeight / names.length, c = document.createElement('canvas'); c.width = innerWidth * 2; c.height = innerHeight * 2; c.className = 'film'; c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:9'; document.querySelectorAll('.film').forEach((e) => e.remove()); const g = c.getContext('2d')!; g.scale(2, 2); camera.aspect = w / h; plain.rotation.x = Math.atan(slope); grid.visible = !slope; const out: unknown[] = []
  for (const [line, name] of names.entries()) {
    const { life, shape, model } = await load(name), gait = new Gait(shape.frame, 3), worn = wearShape(shape), floor = (_x: number, z: number) => -z * slope, v = does === 'flies' ? 7 : does === 'walks' || does === 'runs' ? walkOf(life.high) * fast : 0, size = Math.max(life.long, shape.frame.top * 1.2, does === 'flies' ? life.long * 1.6 : 0) * 1.12 * close
    const m: Moves = { x: 0, y: 0, z: 0, yaw: 0, speed: v, does: o.before ?? does, bank: 0, climb: 0, flaps: does === 'flies' ? 1 : 0, looks: 0, lookX: 0, lookY: 0, lookZ: 0, joy: 0, hand: 1, ...o.set }; scene.add(worn.group); if (o.model) { worn.group.visible = false; scene.add(model) }
    let t = 0, slid = 0, off = 0; const feet = shape.frame.legs.length, was = new Float64Array(feet * 2), P = new THREE.Vector3()
    const step = () => { const dt = 1 / 60; t += dt; m.yaw += bend * dt; m.x += Math.sin(m.yaw) * v * dt; m.z -= Math.cos(m.yaw) * v * dt; m.y = does === 'flies' ? 2 : floor(m.x, m.z); for (let n = 0; n < feet; n++) { was[n * 2] = gait.planted(n) ? gait.feet[n * 6] : NaN; was[n * 2 + 1] = gait.feet[n * 6 + 2] } gait.update(dt, m, floor, t); for (let n = 0; n < feet; n++) if (gait.planted(n)) { const d = Math.hypot(gait.feet[n * 6] - was[n * 2], gait.feet[n * 6 + 2] - was[n * 2 + 1]); if (d === d && t > 0.1) slid = Math.max(slid, d); const j = shape.frame.legs[n].joints[2], a = shape.frame.joints[j].at, want = Math.hypot(gait.feet[n * 6] - m.x, gait.feet[n * 6 + 2] - m.z); P.set(gait.P[j * 3], gait.P[j * 3 + 1], gait.P[j * 3 + 2]); off = Math.max(off, Math.abs(P.y - (a[1] + gait.feet[n * 6 + 1] - m.y))); void want } }
    while (t < first) step(); if (o.before) { m.does = does }
    for (let n = 0; n < count; n++) {
      const until = t + (n ? gap : 1e-9); while (t < until - 1e-6) step(); gait.write(worn.table); worn.changed(); if (!o.model) worn.show(1); worn.group.position.set(m.x, m.y, m.z); worn.group.rotation.y = -m.yaw; const a = m.yaw + (degrees * Math.PI) / 180, far = size * 4; camera.fov = (2 * Math.atan((size * 0.5) / far) * 180) / Math.PI / Math.min(1, w / h); camera.updateProjectionMatrix(); camera.position.set(m.x + Math.sin(a) * far, m.y + far * up, m.z - Math.cos(a) * far); camera.lookAt(m.x, m.y + shape.frame.top * 0.5, m.z); sun.position.set(m.x + 180, 300, m.z + 200); sun.target.position.set(m.x, 0, m.z)
      renderer.render(scene, camera); const e = renderer.domElement; g.drawImage(e, 0, 0, e.width, e.height, n * w, line * h, w - 1, h - 1)
    }
    out.push({ name, slid: +slid.toFixed(4), off: +off.toFixed(3) }); worn.free(); model.removeFromParent()
  }
  document.body.append(c); return out
}

// ---------- alive ----------
let live = false, advance: ((seconds: number) => void) | null = null
async function alive(names: string[], o: { pet?: string; amount?: number } = {}) {
  document.querySelectorAll('.film').forEach((e) => e.remove()); grid.visible = false; plain.rotation.x = 0; const land = pretendLand(), physics = await createPhysics(land), at = toMetres(land.frame, MEADOW), me = { x: at.x, y: 50, z: at.z, speed: 0, heading: 0, drives: false }; plain.position.y = 50; physics.around([me], true)
  const box = (a: number, b: number, c: number, d: number, high: number, colour: string, y = 50) => { const s = land.frame.side, p = land.pieces()[4], m = new THREE.Mesh(new THREE.BoxGeometry((c - a) * s, high, (d - b) * s), new THREE.MeshStandardMaterial({ color: colour })); m.position.set(p.x + ((a + c) / 2) * s, y + high / 2, p.z + ((b + d) / 2) * s); m.castShadow = m.receiveShadow = true; scene.add(m) }; for (const [a, b, c, d, high] of HOUSES) box(a, b, c, d, high, '#c9b79a'); box(...POND, 0.02, '#4a7a9a'); box(0, 0.5 - 2.5 / land.frame.side, 1, 0.5 + 2.5 / land.frame.side, 0.06, '#666666')
  for (const t of land.trees) { const m = new THREE.Mesh(new THREE.CylinderGeometry(t.radius, t.radius, 3, 8), new THREE.MeshStandardMaterial({ color: '#5a4030' })); m.position.set(t.x, 51.5, t.z); m.castShadow = true; scene.add(m) } const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.25, 1.2), new THREE.MeshStandardMaterial({ color: '#3355aa' })); body.castShadow = true; scene.add(body)
  const creatures = createCreatures({ scene, look, ground: land, physics: () => physics, handheld: false }), ask: Ask = { camera, focus: me, night: 0, owner: me, vehicle: null, amount: o.amount ?? 2 }, times: number[] = [], id = (i: number) => `creature${String(i).padStart(8, '0')}`; camera.fov = 50; camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix()
  for (const [i, n] of names.entries()) { const m = await load(n), a = i * 2.4, r = 6 + i * 2.2; creatures.add(id(i), { model: m.model, life: m.life, thing: `thing${n.replace(/\W/g, '').padEnd(11, '0').slice(0, 11)}`, rev: 1, x: me.x + Math.sin(a) * r, z: me.z - Math.cos(a) * r, turn: i * 77, low: false, pet: false }) } if (o.pet) { const m = await load(o.pet); creatures.add('mypetmypetmypet0', { model: m.model, life: { ...m.life, pet: true }, thing: 'thingpetthingpet', rev: 1, x: me.x + 2, z: me.z, turn: 0, low: false, pet: true }) }
  const look_ = { x: 0, y: 7, z: 14, at: '' }; const step = (dt: number) => { me.x += Math.sin(me.heading) * me.speed * dt; me.z -= Math.cos(me.heading) * me.speed * dt; physics.around([me]); physics.step(dt); body.position.set(me.x, me.y + 0.85, me.z); const one = look_.at ? creatures.spots().find((s) => s.key === look_.at) : null, c = one ?? me; camera.position.set(c.x + look_.x, 50 + look_.y, c.z + look_.z); camera.lookAt(c.x, 51, c.z); camera.updateMatrixWorld(); sun.position.set(me.x + 180, 350, me.z + 200); sun.target.position.set(me.x, 50, me.z); const t = performance.now(); creatures.update(dt, ask); times.push(performance.now() - t); if (times.length > 3000) times.shift() }
  advance = (seconds) => { live = false; for (let t = 0; t < seconds; t += 1 / 60) step(1 / 60); renderer.render(scene, camera) }; live = true; let last = performance.now(); renderer.setAnimationLoop(() => { const n = performance.now(); if (live) { step(Math.min((n - last) / 1000, 0.05)); renderer.render(scene, camera) } last = n })
  return Object.assign(window, { creatures, me, ask, look_, land, physics, cost: () => { const s = [...times].sort((a, b) => a - b), sum = s.reduce((a, b) => a + b, 0); return { mean: +(sum / s.length).toFixed(3), p50: +s[s.length >> 1].toFixed(3), p95: +s[Math.floor(s.length * 0.95)].toFixed(3), max: +s[s.length - 1].toFixed(2), calls: renderer.info.render.calls, ...creatures.numbers() } }, clear: () => { times.length = 0 } }) && creatures.numbers()
}
Object.assign(window, { film, alive, load, advance: (s: number) => advance?.(s), renderer, scene, camera }); document.documentElement.dataset.ready = '1'; renderer.render(scene, camera)
if (location.hash.startsWith('#live')) void alive(['hand:dog', 'hand:dinosaur', 'hand:bird', 'hand:snake', 'hand:spider', 'hand:block'], { pet: 'hand:dog' })
