/** Animals on real land, with its houses, roads and plants. tour([[lat, lon], ...]) goes to one place after another and puts pictures of the animals there into one sheet. */
import * as THREE from 'three'
import { createAnimals, type Animals, type Vehicle } from '../src/animals/animals'
import type { Name } from '../src/animals/kinds'
import { standOnRoad } from '../src/built/where'
import { createPhysics } from '../src/person/physics'
import { frameAt, toMetres } from '../src/world/geo'
import { createLand } from '../src/world/land'
import { makeLook } from '../src/world/look'
import { MADE } from '../src/world/parts'

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); renderer.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; document.body.style.margin = '0'; document.body.append(renderer.domElement)
const sleep = (ms: number) => new Promise((f) => setTimeout(f, ms)), camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.2, 30_000)
export interface Stop { animals: Animals; look: ReturnType<typeof makeLook>; land: ReturnType<typeof createLand>; scene: THREE.Scene; me: { x: number; y: number; z: number }; heading: number; jeep: Vehicle | null; run: (seconds: number, dt?: number) => void; draw: () => void; end: () => void; ms: number[]; sun: THREE.DirectionalLight }
let now: Stop | null = null
/** Opens the land at a place and waits until everything stands there. */
async function open(lat: number, lon: number, { night = 0, snow = 1e5, day = new Date(), physics = false, amount = 1 } = {}): Promise<Stop> {
  now?.end(); const place = { lat, lon }, look = makeLook(), scene = new THREE.Scene(), at = toMetres(frameAt(place), place), land = createLand({ scene, look, place, server: '' }), walk = { x: at.x, z: at.z, dirX: 0, dirZ: -1, speed: 0 }; scene.background = look.haze.value; look.snow.value = snow; look.night.value = night; for (const l of Object.values(look.made)) l.value = MADE; look.from.value.set(at.x, at.z)
  const sun = new THREE.DirectionalLight('#fff2dc', 2.9 * (1 - 0.95 * night)); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 10, far: 900 }); sun.shadow.normalBias = 0.05; sun.shadow.bias = -0.0002; scene.add(sun, sun.target, new THREE.HemisphereLight('#dfeaf5', '#7d8a5e', 1.5 * (1 - 0.9 * night)))
  if (night) look.haze.value.lerp(new THREE.Color('#0a0f18'), night)
  camera.position.set(at.x, (land.height(at.x, at.z) ?? 0) + 60, at.z); const begin = performance.now(); while (!land.nearReady() && performance.now() - begin < 40e3) { land.update(walk, 0.03, camera.position); await sleep(16) } for (let i = 0; i < 60; i++) { land.update(walk, 0.05, camera.position); await sleep(4) }
  const s = standOnRoad(land.pieces(), land.frame, at.x, at.z) ?? { x: at.x, z: at.z, heading: 0 }, me = { x: s.x, y: land.height(s.x, s.z) ?? 0, z: s.z }, animals = createAnimals({ scene, look, ground: land, place, day }); animals.amount(amount)
  if (physics) animals.solid(await createPhysics(land))
  const stop: Stop = {
    animals, look, land, scene, me, heading: s.heading, jeep: null, ms: [], sun,
    run(seconds, dt = 1 / 60) { for (let t = 0; t < seconds - 1e-9; t += dt) { look.time.value += dt; me.y = land.height(me.x, me.z) ?? me.y; const a = performance.now(); animals.update(camera, me, dt, { night, jeep: stop.jeep }); stop.ms.push(performance.now() - a) } },
    draw() { sun.target.position.copy(camera.position); sun.position.copy(camera.position).addScaledVector(new THREE.Vector3(0.45, 0.75, 0.5).normalize(), 400); land.update({ ...walk, x: me.x, z: me.z }, 0.001, camera.position); renderer.render(scene, camera) },
    end() { animals.dispose(); land.dispose(); now = null },
  }
  camera.position.set(me.x, me.y + 1.65, me.z); camera.lookAt(me.x + Math.sin(s.heading) * 10, me.y + 1.2, me.z - Math.cos(s.heading) * 10); camera.updateMatrixWorld()
  // The bodies are made in a worker: it needs real time.
  for (let i = 0; i < 150; i++) { stop.run(0.1); await sleep(12) } return (now = stop)
}
/** Looks at a point from `far` metres, from the side where the visitor is. */
function aim(s: Stop, x: number, z: number, far: number, up = 1.6, down = 0.6) { const dx = s.me.x - x, dz = s.me.z - z, l = Math.hypot(dx, dz) || 1, cx = x + (dx / l) * far, cz = z + (dz / l) * far, y = s.land.height(x, z) ?? 0; camera.position.set(cx, Math.max(s.land.height(cx, cz) ?? 0, y - 2) + up, cz); camera.lookAt(x, y + down, z); camera.updateMatrixWorld() }
function board(count: number, columns: number) { const w = innerWidth / columns, h = innerHeight / Math.ceil(count / columns), c = document.createElement('canvas'); c.width = innerWidth * 2; c.height = innerHeight * 2; c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:9'; const g = c.getContext('2d')!; g.scale(2, 2); g.font = '13px sans-serif'; camera.aspect = w / h; camera.updateProjectionMatrix(); let n = 0; document.body.append(c); renderer.setPixelRatio(1); renderer.setSize(w * 2, h * 2, false); return (text: string) => { const e = renderer.domElement, x = (n % columns) * w, y = Math.floor(n / columns) * h; g.drawImage(e, 0, 0, e.width, e.height, x, y, w - 1, h - 1); g.fillStyle = '#fff'; g.fillText(text, x + 6, y + 15); n++ } }
type Goal = [lat: number, lon: number, options?: Parameters<typeof open>[2] & { seek?: Name; far?: number }]
/** For each place: what one sees on coming down, and the nearest one from 6 m and all from above. */
async function tour(goals: Goal[], views = 3) {
  const put = board(goals.length * views, views), out: unknown[] = []
  for (const [lat, lon, o] of goals) {
    const s = await open(lat, lon, o), list = [...s.animals.near()], n = s.animals.numbers(); s.draw(); put(`${lat},${lon} ${n.region}: ${n.animals} ${n.kinds}`)
    const away = (q: { x: number; z: number }) => Math.hypot(q.x - s.me.x, q.z - s.me.z), a = o?.seek ? s.animals.beasts.filter((q) => q.on && q.name === o.seek).map((q) => ({ kind: q.name, x: q.x, z: q.z, far: away(q) })).sort((p, q) => p.far - q.far)[0] : list[0]; if (a) { const b = o?.seek ? a : s.animals.near()[0]; aim(s, b.x, b.z, o?.far ?? 6); s.animals.update(camera, s.me, 0.001, { night: o?.night ?? 0 }); s.draw(); put(`${b.kind}, ${b.far.toFixed(0)} m from the start`) } else put('nothing within 60 m')
    if (views > 2) { const b = a ?? { x: s.me.x, z: s.me.z }; camera.position.set((b.x + s.me.x) / 2, s.me.y + 60, (b.z + s.me.z) / 2 + 35); camera.lookAt((b.x + s.me.x) / 2, s.me.y, (b.z + s.me.z) / 2); s.draw(); put('from above') }
    out.push({ at: `${lat},${lon}`, ...n, near: list.map((q) => `${q.kind} ${q.far.toFixed(0)}`).join(', '), ms: +(s.ms.slice(-200).reduce((p, q) => p + q, 0) / 200).toFixed(3), most: +Math.max(...s.ms).toFixed(2), calls: renderer.info.render.calls })
  }
  for (const l of out) console.log(JSON.stringify(l)); return out
}
Object.assign(window, { open, tour, aim, camera, renderer, board, THREE, V: (n: Name) => n }); document.documentElement.dataset.ready = '1'
