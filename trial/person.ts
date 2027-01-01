/** A person on the trial land. #at=lat,lon, and &heading=DEGREES, &view=behind|eyes|above. advance(20, 'KeyW') runs 20 seconds at once. &look=DEGREES,DISTANCE,HEIGHT: a camera beside the figure. &avatar=CODE: a look from READY in avatar.ts, &net=1.7: a wider net. wear({ hair: { style: 'afro' } }) puts on another look, does('wave') makes a gesture, and everybody() shows all looks beside each other. */
import { Vector3 } from 'three'
import { openTrial } from './ground'
import { PLAIN, READY, readLook, type Look } from '../src/person/avatar'
import { createBody, type Body } from '../src/person/body'
import { createFigure } from '../src/person/figure'
import type { Gesture } from '../src/person/gestures'
import { createPerson } from '../src/person/person'
import { createPhysics } from '../src/person/physics'

const trial = await openTrial(), { scene, camera, ground, look, start, renderer, sun } = trial, ask = (key: string) => new RegExp(`[#&]${key}=([^&]+)`).exec(location.hash)?.[1]
const physics = await createPhysics(ground), begin = performance.now(), net = Number(ask('net') ?? 1), looked = (code?: string) => READY.find((r) => r.code === code)?.look ?? PLAIN; let body: Body = createBody({ look: looked(ask('avatar')), worn: null }, net)
const person = createPerson({ body, scene, camera, ground, look, dom: renderer.domElement, calm: false, physics }) as ReturnType<typeof createPerson> & { controls: { hold: (codes: string[]) => void } }
console.info(`person made in ${Math.round(performance.now() - begin)} ms`); await (person as unknown as { figure: { ready: Promise<void> } }).figure.ready; console.info(`its body is there after ${Math.round(performance.now() - begin)} ms`)
/** Another look: a code of READY, or what an AI would write. `worn`: a GLB with what was built for it. */
async function wear(raw: unknown, worn: ArrayBuffer | null = null): Promise<string[]> { const wrong: string[] = [], look_: Look = typeof raw === 'string' ? looked(raw) : readLook(raw, { wrong: (say) => wrong.push(say) }), old = body; body = createBody({ look: look_, worn }, net); await person.wear(body); old.dispose(); return wrong }
const crowd: { update: (dt: number) => void; end: () => void }[] = []
/** Several looks in a row beside the person, looking at the camera side. */
async function everybody(looks: unknown[] = READY.map((r) => r.code), gap = 0.95, turned = 0): Promise<void> {
  for (const c of crowd.splice(0)) c.end(); const s = Math.sin(person.heading), c = Math.cos(person.heading)
  await Promise.all(looks.map(async (raw, i) => { const b = createBody({ look: typeof raw === 'string' ? looked(raw) : readLook(raw, { wrong: console.warn }), worn: null }, net), f = createFigure(b); await f.ready; const off = (i - (looks.length - 1) / 2) * gap, place = new Vector3(person.place.x + c * off, person.place.y, person.place.z + s * off), floor = (x: number, z: number) => physics.under(x, place.y + 1, z)?.y ?? place.y; place.y = floor(place.x, place.z); const m = { place, heading: person.heading + turned, vx: 0, vz: 0, grounded: true, up: 0, look: person.heading + turned, deep: 0, floor }; f.reset(m); scene.add(f.group); crowd.push({ update: (dt) => f.update(m, dt), end: () => { f.dispose(); b.dispose() } }) }))
  person.visible = false; frame(1 / 60)
}
Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14 }); sun.shadow.normalBias = 0.02; sun.shadow.camera.updateProjectionMatrix()
person.stand(start.x, start.z, (Number(ask('heading') ?? 0) * Math.PI) / 180)
let side = ask('look')?.split(',').map(Number); let paused = false, cost = 0
const frame = (dt: number) => {
  const t = performance.now(); physics.around([person.place]); person.update(dt); for (const c of crowd) c.update(dt); cost += (performance.now() - t - cost) * 0.05
  if (side) { const a = person.heading + (side[0] * Math.PI) / 180; camera.position.set(person.place.x + Math.sin(a) * side[1], person.place.y + side[2], person.place.z - Math.cos(a) * side[1]); camera.lookAt(person.place.x, person.place.y + (side[3] ?? 0.92), person.place.z) }
  sun.position.copy(person.place).addScaledVector(look.sun.value, 400); sun.target.position.copy(person.place)
}
/** Runs the logic faster than time. Returns where the feet were, and how far a foot slid while it stood. */
function advance(seconds: number, keys = '', dt = 1 / 60) {
  person.controls.hold(keys.split('+').filter(Boolean)); const from = person.place.clone(), feet = (person as unknown as { figure: { feet: { x: number; z: number; down: boolean }[] } }).figure.feet; let off = 0, slid = 0, way = 0; const last = new Vector3().copy(from)
  for (let t = 0; t < seconds - 1e-9; t += dt) { const before = feet.map((f) => ({ ...f })); frame(dt); const h = physics.under(person.place.x, person.place.y + 0.5, person.place.z)?.y ?? 1e9; off = Math.max(off, Math.abs(person.place.y - h)); feet.forEach((f, i) => { if (f.down && before[i].down) slid = Math.max(slid, Math.hypot(f.x - before[i].x, f.z - before[i].z)) }); way += Math.hypot(person.place.x - last.x, person.place.z - last.z); last.copy(person.place) }
  person.controls.hold([]); return { far: from.distanceTo(person.place), way, off, slid, view: person.view, speed: person.speed }
}
/** Many moments in one picture: each of `scenes` changes something, then a picture is taken. */
function plates(scenes: (() => void)[], columns = 4) {
  paused = true; const w = innerWidth / columns, h = innerHeight / Math.ceil(scenes.length / columns), c = document.createElement('canvas'); c.width = innerWidth * 2; c.height = innerHeight * 2; c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:9'; const g = c.getContext('2d')!; g.scale(2, 2)
  camera.aspect = w / h; camera.updateProjectionMatrix()
  scenes.forEach((scene_, i) => { scene_(); renderer.render(scene, camera); const s = renderer.domElement; g.drawImage(s, 0, 0, s.width, s.height, (i % columns) * w, Math.floor(i / columns) * h, w - 1, h - 1) }); document.body.append(c)
}
/** `count` pictures, `gap` seconds apart, while keys are held. */
const sheet = (count: number, gap: number, keys = '', columns = 4) => plates(Array.from({ length: count }, () => () => { advance(gap, keys) }), columns)
/** Looks at the figure from there: degrees from its front, metres away, height. Nothing: its own camera. */
const aside = (...a: number[]) => { side = a.length ? a : undefined; frame(0) }
// In a paused picture the time stands: for rows of pictures of one step.
Object.assign(window, { camera, wear, everybody, does: (g: Gesture | null) => { person.does = g }, person, physics, advance, sheet, plates, aside, pause: (on = true) => { paused = on }, cost: () => cost, V: Vector3 })
const costs = (window as unknown as { numbers: () => object }).numbers; Object.assign(window, { numbers: () => ({ ...costs(), logicMs: +cost.toFixed(2), at: person.place.toArray().map((v) => +v.toFixed(2)), speed: +person.speed.toFixed(2), colliders: physics.world.colliders.len() }) })
trial.run((dt) => { if (!paused) frame(dt) })
