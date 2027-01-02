/** A gun in the hand, and houses at night, on a flat made-up land: no server is needed. &gun=URL and &house=URL: GLB files, else ones that are built here. &avatar=CODE, &tall=1.2, &phone for the buttons. look(DEGREES, METRES, HEIGHT): a camera beside the figure, look() the own one. advance(2, 'KeyW') runs two seconds at once. night(0..1), aimUp(radians), shoot(). */
import * as THREE from 'three'
import { createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { lifeOf, type GunLife } from '../src/assets/life'
import { readModel, type Model } from '../src/assets/model'
import { lightRooms } from '../src/assets/rooms'
import { PLAIN, READY, type Look } from '../src/person/avatar'
import { createBody } from '../src/person/body'
import { createGun } from '../src/person/gun'
import { createPerson } from '../src/person/person'
import { createPhysics, TOUCH, touches } from '../src/person/physics'
import { createSound } from '../src/sound/sound'
import { App } from '../src/ui/App'
import { act, ui } from '../src/ui/store'
import { makeLook } from '../src/world/look'
import type { Ground, Piece } from '../src/world/parts'

const ask = (key: string) => new RegExp(`[#&]${key}=([^&]+)`).exec(location.hash)?.[1], look = makeLook()
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.setSize(innerWidth, innerHeight); document.body.style.margin = '0'; renderer.domElement.id = 'world'; document.body.append(renderer.domElement)
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.15, 3000), sky = new THREE.Color(); scene.background = sky
const sun = new THREE.DirectionalLight('#fff2dc', 2.9), fill = new THREE.HemisphereLight('#dfeaf5', '#7d8a5e', 1.5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 10, far: 900 }); sun.shadow.normalBias = 0.02; scene.add(sun, sun.target, fill)
/** A made-up flat land with one square. */
const side = 1200, n = 257, flat = new Float32Array((n + 2) ** 2), pack = { side, n, heights: () => flat, roads: () => [], houses: () => [], waters: () => [], cover: () => null, picture: () => null } as unknown as Piece['pack'], piece: Piece = { tile: { x: 0, y: 0 }, version: 1, pack, x: -600, z: -600 }
const ground: Ground = { frame: { zero: { x: 0, y: 0 }, side }, pieces: () => [piece], onPieces: () => () => {}, onShift: () => () => {}, height: () => 0 }
const grass = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#7d8f55', roughness: 1 })); grass.receiveShadow = true; scene.add(grass); const grid = new THREE.GridHelper(200, 200, '#6a7a48', '#74864e'); grid.position.y = 0.004; scene.add(grid)

const physics = await createPhysics(ground), base: Look = READY.find((r) => r.code === ask('avatar'))?.look ?? PLAIN, tall = Number(ask('tall') ?? base.body.height), body = createBody({ look: { ...base, body: { ...base.body, height: tall } }, worn: null }, Number(ask('net') ?? 1))
const person = createPerson({ body, scene, camera, ground, look, dom: renderer.domElement, calm: false, physics }) as ReturnType<typeof createPerson> & { controls: { hold: (codes: string[]) => void }; figure: { ready: Promise<void> } }; await person.figure.ready
const mat = (color: string, name = 'satin', more: object = {}) => Object.assign(new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...more }), { name }), box = (m: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; return b }

// ---- A rifle and a pistol by hand, as long as there is no file. The barrel to -z.
function rifle(): { thing: THREE.Object3D; life: GunLife } { const wood = mat('#7a4a28'), steel = mat('#3a3f45'), g = new THREE.Group(); g.add(box(wood, 0, 0.09, 0.2, 0.04, 0.09, 0.26), box(wood, 0, 0.1, -0.22, 0.05, 0.05, 0.34), box(steel, 0, 0.12, -0.02, 0.045, 0.07, 0.22), box(wood, 0, 0.03, 0.03, 0.035, 0.1, 0.045), box(steel, 0, 0.13, -0.5, 0.022, 0.022, 0.5), box(steel, 0, 0.17, -0.05, 0.02, 0.025, 0.12)); return { thing: g, life: { is: 'gun', grip: [0, 0.03, 0.03], hand2: [0, 0.085, -0.25], muzzle: [0, 0.13, -0.75] } } }
function pistol(): { thing: THREE.Object3D; life: GunLife } { const red = mat('#d2492a'), dark = mat('#3a3f45'), g = new THREE.Group(); g.add(box(red, 0, 0.1, -0.06, 0.035, 0.045, 0.2), box(dark, 0, 0.035, 0.015, 0.032, 0.1, 0.045), box(dark, 0, 0.1, -0.18, 0.02, 0.02, 0.05)); return { thing: g, life: { is: 'gun', grip: [0, 0.04, 0.015], hand2: null, muzzle: [0, 0.1, -0.205] } } }
// ---- A house by hand, marked as the server marks it: a room of 5 x 4 m with two windows, a door, a bed and a bulb.
function house(): THREE.Group {
  const g = new THREE.Group(), out = mat('#d8b46a', 'matte'), inn = mat('#efe3cc', 'matte'), frame = mat('#5a3d28'), glass = mat('#bcd3d6', 'glass', { transparent: true, opacity: 0.38, roughness: 0.08 }), glow = Object.assign(new THREE.MeshBasicMaterial({ color: '#fff0c0' }), { name: 'glow' }), t = 0.12; inn.userData.lit = 'inside'; glass.userData.lit = 'pane'; glow.userData.lit = 'lamp'
  const wall = (x: number, y: number, z: number, w: number, h: number, d: number, ox: number, oz: number) => { g.add(box(out, x + ox * t / 4, y, z + oz * t / 4, w - Math.abs(ox) * t / 2 + Math.abs(oz) * t, h, d - Math.abs(oz) * t / 2), box(inn, x - ox * t / 4, y, z - oz * t / 4, w - Math.abs(ox) * t / 2, h, d - Math.abs(oz) * t / 2)) }
  wall(-1.9, 1.4, -2, 1.2, 2.8, t, 0, -1); wall(0.15, 1.4, -2, 0.9, 2.8, t, 0, -1); wall(2.2, 1.4, -2, 0.6, 2.8, t, 0, -1); wall(-0.8, 2.45, -2, 1, 0.7, t, 0, -1); wall(1.25, 0.45, -2, 1.3, 0.9, t, 0, -1); wall(1.25, 2.45, -2, 1.3, 0.7, t, 0, -1)
  wall(0, 1.4, 2, 5, 2.8, t, 0, 1); wall(2.5, 1.4, 0, t, 2.8, 4, 1, 0); wall(-2.5, 1.4, -1.3, t, 2.8, 1.4, -1, 0); wall(-2.5, 1.4, 1.3, t, 2.8, 1.4, -1, 0); wall(-2.5, 0.45, 0, t, 0.9, 1.2, -1, 0); wall(-2.5, 2.45, 0, t, 0.7, 1.2, -1, 0)
  g.add(box(inn, 0, 2.76, 0, 4.94, 0.08, 3.94), box(mat('#8a4a35', 'matte'), 0, 0.03, 0, 4.9, 0.06, 3.9), box(mat('#8c3b2a', 'matte'), 0, 2.95, 0, 5.8, 0.24, 4.8), box(glass, 1.25, 1.5, -2, 1.3, 1.2, 0.012), box(frame, 1.25, 1.5, -2, 0.04, 1.2, 0.05), box(frame, 1.25, 0.91, -2, 1.36, 0.05, 0.16), box(glass, -2.5, 1.5, 0, 0.012, 1.2, 1.2), box(frame, -2.5, 1.5, 0, 0.05, 1.2, 0.04))
  g.add(box(mat('#3f6fa8', 'matte'), 1.3, 0.4, 1, 1.5, 0.5, 1.9), box(mat('#f0ece2', 'matte'), 1.3, 0.72, 1.6, 1.1, 0.14, 0.4), box(mat('#7a5232'), -1.4, 0.37, 0.4, 0.9, 0.74, 0.6), box(mat('#b8402a', 'matte'), -1.4, 0.84, 0.4, 0.2, 0.2, 0.2), box(glow, 0, 2.3, 0.1, 0.1, 0.12, 0.1)); return g
}
const pieces = (o: THREE.Object3D) => { const points: number[] = [], index: number[] = [], v = new THREE.Vector3(); o.updateMatrixWorld(true); o.traverse((m) => { const k = m as THREE.Mesh; if (!k.isMesh) return; const p = k.geometry.getAttribute('position'), from = points.length / 3, i = k.geometry.index; for (let j = 0; j < p.count; j++) points.push(...v.fromBufferAttribute(p, j).applyMatrix4(k.matrixWorld).toArray()); for (let j = 0; j < (i ? i.count : p.count); j++) index.push(from + (i ? i.getX(j) : j)) }); return { points: new Float32Array(points), index: new Uint32Array(index) } }

const file = async (url: string, more: object = {}): Promise<Model> => readModel(await (await fetch(url)).arrayBuffer(), { wide: null, ...more }); let nightOf: (v: number) => void = () => {}, lights: object | null = null
const houses = new THREE.Group(); scene.add(houses)
if (ask('house') !== 'none') { const url = ask('house'); if (url) { const m = await file(url, { inside: true }); nightOf = m.night; lights = m; houses.add(m.thing) } else { const h = house(), r = lightRooms(h); nightOf = r.night; lights = r; houses.add(h) } houses.position.set(Number(ask('hx') ?? 0), 0, -9); const { points, index } = pieces(houses); physics.world.createCollider(physics.R.ColliderDesc.trimesh(points, index).setCollisionGroups(touches(TOUCH.WALL))) }
const sound = createSound(), own = ask('gun'), made = own === 'pistol' ? pistol() : own && own !== 'rifle' ? await file(own).then((m) => ({ thing: m.thing, life: lifeOf(m.thing) as GunLife })) : rifle()
/** A ball that falls down when it is hit stands for an animal. */
const beast = new THREE.Mesh(new THREE.SphereGeometry(0.35, 20, 14), mat('#c98a3a')); beast.position.set(Number(ask('bx') ?? 5), 0.5, -12); beast.castShadow = true; scene.add(beast); let fell = 0, hits = 0
const gun = createGun({ scene, camera, ground, physics, person, dom: renderer.domElement, aim: (from, dir, far) => { const o = new THREE.Ray(new THREE.Vector3(from.x, from.y, from.z), new THREE.Vector3(dir.x, dir.y, dir.z)).intersectSphere(new THREE.Sphere(beast.position, 0.38), new THREE.Vector3()); return !fell && o && o.distanceTo(from as THREE.Vector3) < far ? { key: 'ball', far: o.distanceTo(from as THREE.Vector3) } : null }, asks: () => shoot() })
const shoot = () => { const s = gun.shoot(); if (!s) return null; sound.gun(0); if (s.key) { fell = 2; hits++ } return { from: s.from.toArray(), to: s.to.toArray(), key: s.key } }
await renderer.compileAsync(gun.ready(), camera, scene); gun.hush(); gun.take({ ...made, name: 'Gun' }); ui.set({ gun: true, mode: 'ground', weather: null })

let paused = false, aside: number[] | null = ask('look')?.split(',').map(Number) ?? null, dark = Number(ask('night') ?? 0), up: number | null = null
const day = new THREE.Color('#a9c8e4'), late = new THREE.Color('#0b1020')
function light(): void { look.night.value = dark; nightOf(dark); sky.copy(day).lerp(late, dark ** 0.5); sun.intensity = 2.9 * (1 - dark) ** 3 + 0.16 * dark; sun.color.set(dark > 0.5 ? '#9fb4d8' : '#fff2dc'); fill.intensity = 1.5 * (1 - dark) ** 1.6 + 0.14 * dark; fill.color.set(dark > 0.5 ? '#8ea4cc' : '#dfeaf5') }
function frame(dt: number): void {
  if (up !== null) { person.aim(0.5); person.input.look(0, (((person.aims ?? 0) - up) / 0.0024) * 0.3) }
  physics.around([person.place]); person.update(dt); gun.update(dt); if (fell > 0) fell -= dt; beast.position.y = fell > 0 ? 0.2 : 0.5; beast.scale.y = fell > 0 ? 0.5 : 1; ui.set({ view: person.view, lies: person.lies, gun: !!gun.held }); light(); sun.position.copy(person.place).add(new THREE.Vector3(120, 300, 160)); sun.target.position.copy(person.place)
  if (aside) { const a = person.heading + (aside[0] * Math.PI) / 180; camera.position.set(person.place.x + Math.sin(a) * aside[1], person.place.y + aside[2], person.place.z - Math.cos(a) * aside[1]); camera.lookAt(person.place.x, person.place.y + (aside[3] ?? 1.1) * tall / 1.74, person.place.z) }
}
person.stand(Number(ask('x') ?? 0), Number(ask('z') ?? 0), (Number(ask('heading') ?? 0) * Math.PI) / 180)
if (ask('ui') !== undefined || /&phone/.test(location.hash)) { const root = document.createElement('div'); root.id = 'ui'; document.body.append(root); createRoot(root).render(createElement(App)); Object.assign(act, { shoot, putDown: () => { gun.drop() }, view: () => person.nextView(), jump: () => { person.input.jump = true }, lie: (on?: boolean) => { person.lies = on ?? !person.lies }, map: (c: HTMLCanvasElement) => { if (c.width !== 300) { c.width = c.height = 300; const g = c.getContext('2d')!; g.fillStyle = '#1c242b'; g.fillRect(0, 0, 300, 300) } }, stick: (x: number, y: number, run: boolean) => Object.assign(person.input, { x, y, run }) }); ui.set({ weather: { symbol: 'sun', words: '27 degrees', temperature: 27, wind: 9, rain: 0, humidity: 84, age: 300, missing: false } as never }) }
Object.assign(window, { person, gun, physics, camera, scene, renderer, shoot, lights, ui, sound, hits: () => hits, night: (v: number) => { dark = v }, look: (...a: number[]) => { aside = a.length ? a : null }, aimUp: (v: number | null) => { up = v }, pause: (on = true) => { paused = on }, render: () => renderer.render(scene, camera), advance(seconds: number, keys = '', dt = 1 / 60) { person.controls.hold(keys.split('+').filter(Boolean)); for (let t = 0; t < seconds - 1e-9; t += dt) frame(dt); person.controls.hold([]); renderer.render(scene, camera) } })
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix() })
let last = performance.now(), shown = 0; renderer.setAnimationLoop((t) => { const dt = Math.min((t - last) / 1000, 0.1); last = t; if (!paused) { frame(dt); renderer.render(scene, camera) } if (++shown === 5) document.documentElement.dataset.ready = '1' })
