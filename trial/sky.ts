/** The sky over a small piece of real land, with a panel for the hour and the weather (key T). Not part of the page. */
import * as THREE from 'three'
import { createSky } from '../src/sky/sky'
import { createLife } from '../src/sky/life'
import { sunFrom } from '../src/sky/sun'
import { wordsFor, symbolFor, createWeather, type Weather } from '../src/data/weather'
import { openTrial } from './ground'

const t = await openTrial(), { scene, camera, renderer, look, ground, start, place } = t
scene.background = null; for (const o of scene.children.filter((c) => c instanceof THREE.Light)) scene.remove(o)
// a few plain things, so that one sees the light and the shadows
const things = new THREE.Group(), white = new THREE.MeshLambertMaterial({ color: '#e9e4d8' }), red = new THREE.MeshLambertMaterial({ color: '#a5543c' }), green = new THREE.MeshLambertMaterial({ color: '#4d7a34' }), brown = new THREE.MeshLambertMaterial({ color: '#6b5138' })
const put = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; o.position.set(start.x + x, (ground.height(start.x + x, start.z + z) ?? start.y) + y, start.z + z); things.add(o); return o }
put(new THREE.CapsuleGeometry(0.25, 1.2), white, 1.4, 0.85, 3)
put(new THREE.BoxGeometry(8, 3.2, 6), white, -12, 1.6, -14); put(new THREE.ConeGeometry(6.6, 2.4, 4), red, -12, 4.4, -14).rotation.y = Math.PI / 4
for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 14 + i * 3.1, x = Math.cos(a) * r, z = Math.sin(a) * r - 12, h = 5 + (i % 4) * 1.6; put(new THREE.CylinderGeometry(0.14, 0.22, h), brown, x, h / 2, z); put(new THREE.IcosahedronGeometry(1.9 + (i % 3) * 0.5, 2), green, x, h, z) }
scene.add(things)

const zone = place.lon / 15, day0 = new Date('2026-12-24T00:00:00Z').getTime()
const sky = createSky({ scene, renderer, look, height: ground.height, covered: () => state.roof, thunder: (m) => { state.thunder = m } }), state = { hour: 11, day: 0, run: 1, roof: false, thunder: 0 }
const life = createLife({ scene, look, height: ground.height, region: () => ({ ...place, green: 0.9 }) })
const CLEAR: Weather = { temperature: 30, humidity: 58, rain: 0, wind: 10, from: 290, clouds: 0.3 }
const goal: Weather = { ...CLEAR }, focus = new THREE.Vector3()
const SETS: Record<string, { hour?: number; w: Weather }> = {
  clear: { hour: 11, w: CLEAR }, rain: { hour: 15, w: { temperature: 25, humidity: 95, rain: 6, wind: 14, from: 250, clouds: 0.97 } }, storm: { hour: 16, w: { temperature: 24, humidity: 96, rain: 45, wind: 60, from: 240, clouds: 1 } },
  mist: { hour: 7.2, w: { temperature: 19, humidity: 99, rain: 0, wind: 2, from: 60, clouds: 0.2 } }, night: { hour: 21, w: { ...CLEAR, temperature: 23, clouds: 0.18 } }, sunset: { hour: 18.0, w: { ...CLEAR, clouds: 0.35 } },
  snow: { hour: 12, w: { temperature: -4, humidity: 88, rain: 1.4, wind: 9, from: 300, clouds: 1, snowDepth: 0.3, elevation: 90 } }, sleet: { hour: 12, w: { temperature: 1.1, humidity: 94, rain: 2, wind: 14, from: 260, clouds: 1 } },
}
const panel = document.querySelector<HTMLElement>('#panel')!, SLIDERS = [['hour', 0, 24, 0.05], ['temperature', -20, 45, 1], ['humidity', 10, 100, 1], ['rain', 0, 80, 0.5], ['wind', 0, 100, 1], ['from', 0, 360, 5], ['clouds', 0, 1, 0.01]] as const
const words = document.createElement('b'), buttons = document.createElement('div'), show: (() => void)[] = []
panel.append(words, buttons); for (const name of Object.keys(SETS)) { const b = document.createElement('button'); b.textContent = name; b.onclick = () => use(name, 6); buttons.append(b) }
for (const [key, min, max, step] of SLIDERS) {
  const l = document.createElement('label'), i = document.createElement('input'), o = document.createElement('output'); i.type = 'range'; Object.assign(i, { min, max, step }); l.append(key, i, o); panel.append(l)
  i.oninput = () => { if (key === 'hour') state.hour = +i.value; else goal[key] = +i.value; sky.set({ ...goal }, 2); tell() }; show.push(() => { const v = key === 'hour' ? state.hour : goal[key]; i.value = String(v); o.textContent = v.toFixed(key === 'clouds' || key === 'hour' ? 1 : 0) })
}
const tell = () => { const night = state.hour < 6.3 || state.hour > 18.5; words.textContent = `${wordsFor(goal, night)} (${symbolFor(goal, night)})`; for (const s of show) s() }
/** `hour` in the time of the sun at the place. */
function use(name: string, seconds = 0, hour?: number, more: Partial<Weather> = {}, day = 0) { const s = SETS[name]!; delete goal.snowDepth; delete goal.elevation; Object.assign(goal, s.w, more); state.hour = hour ?? s.hour ?? state.hour; state.day = day; sky.set({ ...goal }, seconds); tell() }
const look2 = (cam: number[], to: number[]) => { camera.position.set(cam[0]!, cam[1]!, cam[2]!).add(start); camera.lookAt(new THREE.Vector3(to[0], to[1], to[2]).add(start)) }
use('clear'); addEventListener('keydown', (e) => { if (e.key === 't' || e.key === 'T') panel.hidden = !panel.hidden })
let drag: PointerEvent | null = null; addEventListener('pointerdown', (e) => { if (e.target === renderer.domElement) drag = e }); addEventListener('pointerup', () => { drag = null }); camera.rotation.reorder('YXZ')
addEventListener('pointermove', (e) => { if (!drag) return; camera.rotation.y += e.movementX * 0.003; camera.rotation.x = Math.min(1.5, Math.max(-1.5, camera.rotation.x + e.movementY * 0.003)) })
let busy = 0, lively = 0, frames = 0
t.run((dt) => {
  focus.copy(camera.position).setY(ground.height(camera.position.x, camera.position.z) ?? start.y); const from = performance.now()
  const at = new Date(day0 + (state.day * 24 + state.hour - zone) * 36e5); sky.update({ camera, focus, place, at, dt: dt * state.run }); const mid = performance.now(); busy += mid - from
  life.update(camera, focus, dt, sky.now, sunFrom(place, at).y); lively += performance.now() - mid; frames++
})
const before = (window as unknown as { numbers: () => object }).numbers
Object.assign(window, { sky, life, look, use, look2, state, goal, weather: createWeather, numbers: () => ({ ...before(), skyMs: +(busy / frames).toFixed(3), lifeMs: +(lively / frames).toFixed(3) }) })
