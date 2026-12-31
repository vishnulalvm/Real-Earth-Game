/** The whole making over real land, by itself. R begins again, a click skips. #slow=1.5 lets the heights come late, #calm=1 shows it for "less movement", #hold=2.4 stops at that second. */
import * as THREE from 'three'
import { openTrial } from './ground.ts'
import { setMakingBase } from '../src/ground/material'
import { makingPlain } from '../src/ground/plain'
import { LAYERS } from '../src/world/parts'
import { createMaking, type Making } from '../src/world/making'

const t = await openTrial(), line = document.getElementById('text')!, given = (k: string) => Number(new RegExp(`${k}=([\\d.]+)`).exec(location.hash)?.[1] ?? 0)
const roads = t.pieces.reduce((n, p) => n + p.pack.roads().length, 0), houses = t.pieces.reduce((n, p) => n + p.pack.houses().length, 0), waters = t.pieces.reduce((n, p) => n + p.pack.waters().length, 0)
setMakingBase(t.start.y)
// while the land is a flat plain it does not lie where three.js thinks
t.scene.traverse((o) => { if (o instanceof THREE.Mesh) o.frustumCulled = false })

// before any land has come there is only the plain; with #slow one can see whether the change is noticed
const real = t.scene.children.filter((o) => o instanceof THREE.Mesh), plain = makingPlain(t.look, t.ground.frame.side); t.scene.add(plain.group)

// houses as plain boxes, only so that the wave can be judged
const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), wall = new THREE.MeshLambertMaterial(), found: THREE.Matrix4[] = [], side = t.ground.frame.side, m = new THREE.Matrix4()
for (const p of t.pieces) for (const h of p.pack.houses()) {
  const r = h.rings[0]; let x0 = 9, x1 = -9, z0 = 9, z1 = -9; for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); z0 = Math.min(z0, r[i + 1]); z1 = Math.max(z1, r[i + 1]) }
  found.push(m.clone().makeScale((x1 - x0) * side * 0.85, h.height, (z1 - z0) * side * 0.85).setPosition(p.x + ((x0 + x1) / 2) * side, h.floor, p.z + ((z0 + z1) / 2) * side))
}
wall.onBeforeCompile = (s) => {
  Object.assign(s.uniforms, { uFrom: t.look.from, uMade: t.look.made.houses })
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec2 uFrom; uniform float uMade;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat q = clamp((uMade - distance(instanceMatrix[3].xz, uFrom)) / 90., 0., 1.) - 1.; transformed.y *= 1. + 2.6 * q * q * q + 1.6 * q * q; if (q <= -1.) transformed = vec3(0.);')
}
const boxes = new THREE.InstancedMesh(box, wall, Math.max(1, found.length)); found.forEach((f, i) => { boxes.setMatrixAt(i, f); boxes.setColorAt(i, new THREE.Color().setHSL(0.07, 0.25, 0.62 + 0.2 * ((i * 0.618) % 1))) }); boxes.count = found.length; boxes.frustumCulled = false; t.scene.add(boxes)

let making = createMaking({ calm: given('calm') > 0 }), time = 0, land = 0, now: Making | null = null
const again = () => { making = createMaking({ calm: given('calm') > 0 }); time = land = 0 }
addEventListener('keydown', (e) => { if (e.key.toLowerCase() === 'r') again() }); addEventListener('pointerdown', () => making.skip())
const eye = new THREE.Vector3(), to = new THREE.Vector3(), ease = (p: number) => p * p * (3 - 2 * p)
t.run((dt) => {
  const hold = given('hold'); if (hold && time >= hold) dt = 0
  const slow = given('slow'); time += dt
  if (!now?.over || time < 0.05) now = making.update(dt, { heights: time >= slow, picture: time >= slow * 1.3, roads: time >= slow * 1.3 ? roads : 0, houses: time >= slow * 1.3 ? houses : 0, waters: time >= slow * 1.3 ? waters : 0, plants: 0, all: time >= slow * 1.3, failed: false, waited: time })
  for (const o of real) o.visible = time >= slow; plain.group.visible = time < slow
  for (const l of LAYERS) t.look.made[l].value = now.made[l]
  if (now.done) land = Math.min(1, land + dt / 1.6)
  const down = ease(land), turn = 0.5 + time * 0.07, high = THREE.MathUtils.lerp(600 - now.camera * 60, 3, down), far = THREE.MathUtils.lerp(720 - now.camera * 60, 9, down)
  eye.set(Math.sin(turn) * far, high, Math.cos(turn) * far).add(t.start); to.copy(t.start).y += 1.5 * down
  eye.y = Math.max(eye.y, (t.ground.height(eye.x, eye.z) ?? t.start.y) + 2)
  t.camera.position.copy(eye); t.camera.lookAt(to)
  line.textContent = now.text ?? ''; line.style.opacity = now.text ? '1' : '0'
  t.renderer.domElement.style.opacity = String(1 - now.veil)
})
Object.assign(window, { making: { again, skip: () => making.skip(), now: () => now } })
