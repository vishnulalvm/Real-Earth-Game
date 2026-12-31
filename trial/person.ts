/** A person on the trial land. #at=lat,lon, and &heading=DEGREES, &view=behind|eyes|above. advance(20, 'KeyW') runs 20 seconds at once. &look=DEGREES,DISTANCE,HEIGHT: a camera beside the figure. */
import { Vector3 } from 'three'
import { openTrial } from './ground'
import { createPerson } from '../src/person/person'
import { createPhysics } from '../src/person/physics'

const trial = await openTrial(), { scene, camera, ground, look, start, renderer, sun } = trial, ask = (key: string) => new RegExp(`[#&]${key}=([^&]+)`).exec(location.hash)?.[1]
const physics = await createPhysics(ground), begin = performance.now(), person = createPerson({ scene, camera, ground, look, dom: renderer.domElement, calm: false, physics }) as ReturnType<typeof createPerson> & { controls: { hold: (codes: string[]) => void } }
console.info(`person made in ${Math.round(performance.now() - begin)} ms`); await (person as unknown as { figure: { ready: Promise<void> } }).figure.ready; console.info(`its body is there after ${Math.round(performance.now() - begin)} ms`)
Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14 }); sun.shadow.normalBias = 0.02; sun.shadow.camera.updateProjectionMatrix()
person.stand(start.x, start.z, (Number(ask('heading') ?? 0) * Math.PI) / 180)
let side = ask('look')?.split(',').map(Number); let paused = false, cost = 0
const frame = (dt: number) => {
  const t = performance.now(); physics.around([person.place]); person.update(dt); cost += (performance.now() - t - cost) * 0.05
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
Object.assign(window, { person, physics, advance, sheet, plates, aside, pause: (on = true) => { paused = on }, cost: () => cost, V: Vector3 })
const costs = (window as unknown as { numbers: () => object }).numbers; Object.assign(window, { numbers: () => ({ ...costs(), logicMs: +cost.toFixed(2), at: person.place.toArray().map((v) => +v.toFixed(2)), speed: +person.speed.toFixed(2), colliders: physics.world.colliders.len() }) })
trial.run((dt) => { if (!paused) frame(dt) })
