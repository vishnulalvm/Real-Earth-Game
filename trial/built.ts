/** Roads, houses and water on real land. More in the address: &wet=1 &night=1 &made=METRES (how far the making has come) &born=0..1 &map=1 &only=houses &sun=x,y,z &middle=1 (the cheap mesh for squares further away) &stand=1 (from the eyes of the person) */
import { Group } from 'three'
import * as build from '../src/built/index.build'
import * as draw from '../src/built/index.draw'
import { drawMap } from '../src/built/map'
import { middle } from '../src/built/middle'
import { standOnRoad } from '../src/built/where'
import type { Drawn } from '../src/world/parts'
import { openTrial } from './ground'

const say = (key: string) => new RegExp(`[#&]${key}=([^&]+)`).exec(location.hash)?.[1]
const t = await openTrial(), { look, scene, camera } = t, side = t.ground.frame.side, all: { drawn: Drawn; x: number; z: number }[] = [], times: Record<string, number[]> = {}
if (say('wet')) look.wet.value = Number(say('wet'))
if (say('night')) look.night.value = Number(say('night'))
if (say('sun')) { const [x, y, z] = say('sun')!.split(',').map(Number); look.sun.value.set(x, y, z).normalize() }
if (say('made')) for (const l of ['water', 'roads', 'houses'] as const) look.made[l].value = Number(say('made'))
let before = { calls: 0, triangles: 0 }
for (const p of t.pieces) for (const kind of ['roads', 'houses', 'water'] as const) {
  if (say('only') && say('only') !== kind) continue
  const a = performance.now()
  const made = say('middle') ? (kind === 'houses' ? middle.build(p.pack, side) : null) : build[kind](p.pack, side); if (!made) continue
  const b = performance.now(), drawn = say('middle') ? middle.draw(made.data as never, look) : draw[kind](made.data as never, look), g = new Group(); (times[kind] ??= []).push(b - a); (times[`draw ${kind}`] ??= []).push(performance.now() - b)
  g.position.set(p.x, 0, p.z); for (const o of drawn.blocks) if (o) { g.add(o); o.traverse((m) => { const i = (m as { geometry?: { index: { count: number } } }).geometry?.index; if (i) before = { calls: before.calls + 1, triangles: before.triangles + i.count / 3 } }) }
  if (say('born')) drawn.born.value = Number(say('born'))
  scene.add(g); all.push({ drawn, x: p.x, z: p.z })
}
const canvas = say('map') ? document.body.appendChild(document.createElement('canvas')) : null; if (canvas) Object.assign(canvas.style, { position: 'fixed', left: '20px', bottom: '20px', width: '420px', height: '420px' })
let mapTime = 0, turn = 0
const spot = camera.position.clone(), stand = standOnRoad(t.pieces, t.ground.frame, t.start.x, t.start.z)
if (say('stand') && stand) { const y = t.ground.height(stand.x, stand.z)!; camera.position.set(stand.x, y + 1.7, stand.z); camera.lookAt(stand.x + Math.sin(stand.heading) * 20, y + 1.5, stand.z - Math.cos(stand.heading) * 20) }
// &tour=x,y,z,x,y,z;... (from, to) with --do="tour()" --row=COUNT,1500: several views in one picture.
const views = (say('tour') ?? '').split(';').filter(Boolean).map((v) => v.split(',').map(Number)); let began = 0; Object.assign(window, { tour: () => { began = performance.now() } })
const go = (v: number[]) => { const [a, b] = [v.slice(0, 3), v.slice(3)].map(([x, y, z]) => [t.start.x + x, (t.ground.height(t.start.x + x, t.start.z + z) ?? t.start.y) + y, t.start.z + z]); camera.position.set(a[0], a[1], a[2]); camera.lookAt(b[0], b[1], b[2]) }
t.run(() => {
  if (views.length) go(views[began ? Math.min(views.length - 1, Math.floor((performance.now() - began + 400) / 1500)) : 0])
  for (const o of all) o.drawn.update?.(spot.copy(camera.position).setX(camera.position.x - o.x).setZ(camera.position.z - o.z))
  if (canvas) { const a = performance.now(); turn += 0.002; drawMap(canvas, t.pieces, t.ground.frame, t.start.x, t.start.z, stand ? stand.heading + turn : turn, Number(say('map')), false); mapTime = mapTime * 0.95 + (performance.now() - a) * 0.05 }
})
const short = (l: number[]) => `${(l.reduce((a, b) => a + b) / l.length).toFixed(1)} (max ${Math.max(...l).toFixed(1)})`
const old = (window as unknown as { numbers: () => object }).numbers
Object.assign(window, { numbers: () => ({ ...old(), built: before, ms: Object.fromEntries(Object.entries(times).map(([k, v]) => [k, short(v)])), mapMs: +mapTime.toFixed(3), stand }) })
