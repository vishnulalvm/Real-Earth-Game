/** The birds on the real land, with sky and weather, and somebody who walks. #at=lat,lon. Not part of the page. In the console: go(east, south, speed), use({...weather}, hour), look2(cam, to), near(), who(). */
import * as THREE from 'three'
import type { Weather } from '../src/data/weather'
import { createLife } from '../src/sky/life'
import { createSky } from '../src/sky/sky'
import { sunFrom } from '../src/sky/sun'
import { standOnRoad } from '../src/built/where'
import { frameAt, placeFrom, toMetres } from '../src/world/geo'
import { createLand } from '../src/world/land'
import { makeLook } from '../src/world/look'

const ask = new URLSearchParams(location.search), place = placeFrom(location.hash) ?? { lat: 10.77, lon: 76.74 }, look = makeLook(), at = toMetres(frameAt(place), place), calm = ask.has('calm')
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); renderer.setPixelRatio(devicePixelRatio); renderer.setSize(innerWidth, innerHeight); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; document.body.append(renderer.domElement)
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.15, 40_000)
const land = createLand({ scene, look, place }), sky = createSky({ scene, renderer, look, calm, height: land.height }), state = { hour: +(ask.get('hour') ?? 10), date: ask.get('date') ?? '2026-12-24', life: true, run: 1 }
const life = createLife({ scene, look, calm, height: land.height, ground: land, region: () => ({ ...place, green: 0.8, date: new Date(state.date) }) }); land.onShift((x, z) => { walk.x += x; walk.z += z; sky.moved(x, z); life.moved(x, z) })
const goal: Weather = { temperature: +(ask.get('warm') ?? 28), humidity: 58, rain: 0, wind: 9, from: 290, clouds: 0.3 }
/** The person, the camera from there, and a way to go. */
const walk = { x: at.x, z: at.z, dirX: 0, dirZ: -1, speed: 0 }, eye = new THREE.Vector3(0, 1.7, 0), to = new THREE.Vector3(0, 1.2, -20), focus = new THREE.Vector3(at.x, 0, at.z); let left = 0, follows: number | null = null, stood = false, fov = 50
const zone = place.lon / 15, cost: number[] = [], say = document.querySelector('#say')!; let last = performance.now(), begun = 0, frames = 0
renderer.setAnimationLoop(() => {
  const t = performance.now(), dt = Math.min((t - last) / 1000, 0.1) * state.run; last = t; look.time.value += dt
  if (left > 0) { const d = Math.min(left, walk.speed * dt); walk.x += walk.dirX * d; walk.z += walk.dirZ * d; left -= d; if (left <= 0) walk.speed = 0 }
  focus.set(walk.x, land.height(walk.x, walk.z) ?? focus.y, walk.z); camera.position.copy(focus).add(eye)
  // a bird can be followed with the eye
  const seen = follows === null ? null : birds()[follows]; if (seen) camera.lookAt(seen.x, seen.y + 0.15, seen.z); else camera.lookAt(focus.x + to.x, focus.y + to.y, focus.z + to.z)
  if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix() }
  land.update(walk, dt, camera.position); const when = new Date(new Date(state.date).setUTCHours(0, 0, 0, 0) + (state.hour - zone) * 36e5); sky.set({ ...goal }, 0); sky.update({ camera, focus, place, at: when, dt })
  if (land.nearReady() && !begun) { begun = t; const road = standOnRoad(land.pieces(), land.frame, walk.x, walk.z); if (road && !stood) { walk.x = road.x; walk.z = road.z; to.set(Math.sin(road.heading) * 20, 1.2, -Math.cos(road.heading) * 20) } stood = true }
  if (begun && state.life) { const a = performance.now(); life.update(camera, focus, dt, sky.now, sunFrom(place, when).y); cost.push(performance.now() - a); if (cost.length > 600) cost.shift() }
  renderer.render(scene, camera); if (++frames % 20 === 0) say.textContent = life.who().join('\n'); if (begun && t - begun > 6000) document.documentElement.dataset.ready = '1'
})
interface Seen { kind: number; x: number; y: number; z: number; far: number; open: number; shown: number }
/** All birds that are there now. */
function birds(): Seen[] { const m = scene.getObjectByName('birds') as THREE.Mesh<THREE.InstancedBufferGeometry>, p = m.geometry.getAttribute('place').array, w = m.geometry.getAttribute('wing').array; return m.visible ? Array.from({ length: m.geometry.instanceCount }, (_, i) => ({ kind: p[i * 4]!, x: p[i * 4]!, y: p[i * 4 + 1]!, z: p[i * 4 + 2]!, far: Math.hypot(p[i * 4]! - focus.x, p[i * 4 + 2]! - focus.z), open: w[i * 4]!, shown: w[i * 4 + 3]! })) : [] }
const wait = (s: number) => new Promise((f) => { setTimeout(f, s * 1000) })
Object.assign(window, { life, land, look, sky, state, goal, walk, birds, wait, scene, camera, renderer, who: () => life.who(), fov: (v: number) => { fov = v }, follow: (i: number | null) => { follows = i },
  use: (w: Partial<Weather>, hour?: number) => { delete goal.snowDepth; delete goal.elevation; Object.assign(goal, w); if (hour !== undefined) state.hour = hour }, look2: (cam: number[], at_: number[]) => { eye.set(cam[0]!, cam[1]!, cam[2]!); to.set(at_[0]!, at_[1]!, at_[2]!); follows = null },
  go: (x: number, z: number, speed: number) => { const d = Math.hypot(x, z); Object.assign(walk, { dirX: x / d, dirZ: z / d, speed }); left = d },
  /** Stands so many metres beside the group with this number, and looks at it. Null when there is none. */
  near: (far: number, group = 0) => { const n = life.count.flock + life.count.circling, all = birds().slice(n), g = all[Math.min(all.length - 1, group)]; if (!g) return null; const a = Math.atan2(g.x - focus.x, g.z - focus.z); left = 0; walk.x = g.x - Math.sin(a) * far; walk.z = g.z - Math.cos(a) * far; follows = n + Math.min(all.length - 1, group); return life.who() },
  numbers: () => ({ lifeMs: +(cost.reduce((a, b) => a + b, 0) / Math.max(1, cost.length)).toFixed(3), lifeMostMs: +Math.max(...cost).toFixed(2), calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, birds: birds().length, who: life.who().join('; ') }) })
