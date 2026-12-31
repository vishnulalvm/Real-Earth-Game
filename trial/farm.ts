/**
 * The farm on real land, by itself. #stage=bare|wet|seedling|green|golden|flat|cut|yard|sacks shows one state of the field; without it the season runs, W A S D and the mouse are not there:
 * the "person" is where the camera looks. &cam=u,y,v&to=u,y,v are metres from the middle of the field, along it and across it. window.farm has everything.
 */
import * as THREE from 'three'
import { openTrial } from './ground'
import { builders } from '../src/world/builders'
import { drawers } from '../src/world/drawers'
import { createGrass } from '../src/plants/grass'
import type { PlantData, Rows } from '../src/plants/data'
import { findFarm } from '../src/farm/find'
import { createField } from '../src/farm/field'
import { within } from '../src/farm/shapes'
import { newSeason, type Season } from '../src/farm/season'

const hash = decodeURI(location.hash), word = (key: string) => new RegExp(`[#&]${key}=([^&]+)`).exec(hash)?.[1], three = (key: string, or: number[]) => (word(key)?.split(',').map(Number) ?? or) as [number, number, number]
const t = await openTrial(), side = t.ground.frame.side, begin = performance.now(), found = findFarm(t.pieces, side, t.start.x, t.start.z); if (!found) throw Error('There is no land for a farm here.')
const took = performance.now() - begin, bare = (x: number, z: number, more: number) => within(found.field, x, z, more + 0.2) || within(found.yard, x, z, more + 1.5)

// The wild plants stay out of the field here by taking them out of what the worker made. On the page they are kept out while drawing.
function keepOut(data: PlantData, px: number, pz: number): void {
  const thin = (r: Rows, form?: Uint8Array) => { const starts = r.starts.slice(); let n = 0; for (let b = 0; b < 16; b++) { const [a, e] = [starts[b], starts[b + 1]]; r.starts[b] = n; for (let k = a; k < e; k++) { if (bare(px + r.place[k * 4], pz + r.place[k * 4 + 2], 2.5)) continue; r.place.copyWithin(n * 4, k * 4, k * 4 + 4); r.more.copyWithin(n * 4, k * 4, k * 4 + 4); if (form) form[n] = form[k]; n++ } } r.starts[16] = n }
  thin(data.plants, data.plants.form); thin(data.tea)
  for (const f of data.fields) if (f) { const out: number[] = []; for (let k = 0; k < f.index.length; k += 3) { let x = 0, z = 0; for (let q = 0; q < 3; q++) { x += f.position[f.index[k + q] * 3] / 3; z += f.position[f.index[k + q] * 3 + 2] / 3 } if (!bare(px + x, pz + z, 0)) out.push(f.index[k], f.index[k + 1], f.index[k + 2]) } f.index = new Uint32Array(out) }
}
const eye = new THREE.Vector3(), all = hash.includes('alone') ? [] : t.pieces.flatMap((p) => Object.entries(builders).map(([name, build]) => { const made = (build as (pack: unknown, side: number) => { data: unknown })(p.pack, side); if (name === 'plants') keepOut(made.data as PlantData, p.x, p.z); const d = (drawers as Record<string, (data: unknown, look: unknown) => import('../src/world/parts').Drawn>)[name](made.data, t.look); const g = new THREE.Group(); g.position.set(p.x, 0, p.z); for (const b of d.blocks) if (b) g.add(b); t.scene.add(g); return { p, d } }))
const grass = hash.includes('alone') ? null : createGrass({ scene: t.scene, look: t.look, ground: { ...t.ground, height: (x, z) => (bare(x, z, 0.1) ? null : t.ground.height(x, z)) } })
t.renderer.shadowMap.type = THREE.PCFShadowMap

const field = createField({ scene: t.scene, look: t.look, ground: t.ground, found, calm: false }), c = Math.cos(found.field.turn), s = Math.sin(found.field.turn)
// &market=1: the metres are from the stall at the market, x along its road and v towards it.
const m = found.market, my = t.ground.height(m.x, m.z) ?? 0, world = ([u, y, v]: [number, number, number]) => word('market') ? new THREE.Vector3(m.x - m.out.z * u - m.out.x * v, my + y, m.z + m.out.x * u - m.out.z * v) : new THREE.Vector3(found.field.x + u * c - v * s, found.field.y + y, found.field.z + u * s + v * c)
const base: Season = { ...newSeason(), stage: 'growing', health: 1 }, STAGES: Record<string, Partial<Season>> = {
  bare: { stage: 'bare' }, puddles: { stage: 'bare', water: 14 }, wet: { stage: 'prepared', water: 22 }, seedling: { growth: 0.07, water: 40 }, young: { growth: 0.25, water: 45 }, green: { growth: 0.55, water: 40 }, weedy: { growth: 0.42, water: 30, weeds: 0.6 }, ill: { growth: 0.5, water: 0, health: 0.4 },
  golden: { growth: 0.97, water: 6 }, flat: { growth: 0.97, water: 12, flat: 0.75 }, cut: { stage: 'sold', growth: 1, water: 0 }, yard: { stage: 'yard', growth: 1, kilos: 900, grain: 0.19 }, sacks: { stage: 'sacks', growth: 1, kilos: 940, grain: 0.14 },
}
const words = ['rain, strong wind', 'dry'], show = (name: string, more: Partial<Season> = {}, rain = 0) => field.show({ ...base, ...STAGES[name], ...more }, { rain, words })
show(word('stage') ?? 'green', JSON.parse(word('with') ?? '{}'), Number(word('rain') ?? 0))
t.look.wet.value = Number(word('damp') ?? 0); const wind = Number(word('wind') ?? 4); t.look.wind.value.set(wind, wind * 0.3)
// #sheet=stage/cam/to/{"more":1}/rain;...: several pictures in one, so that the browser starts only once.
const jobs = word('sheet')?.split(';').map((j) => j.split('/')), shots: HTMLImageElement[] = []; let job = 0, shown = 0, view = { cam: three('cam', [-30, 1.7, 26]), to: three('to', [0, 0.2, 0]) }
const next = () => { const j = jobs![job]; show(j[0], JSON.parse(j[3] || '{}'), Number(j[4] || 0)); t.look.wet.value = Number(j[4]) > 0 ? 1 : 0; const n = (w: string) => w.split(',').map(Number) as [number, number, number]; view = { cam: n(j[1]), to: n(j[2]) } }
if (jobs) next()
let cost = 0, frames = 0; const person = new THREE.Vector3(), foot = word('at') ? world(three('at', [0, 0, 0])) : null
t.run((dt) => {
  if (jobs && ++shown % 110 === 0) {
    const img = new Image(); t.renderer.render(t.scene, t.camera); img.src = t.renderer.domElement.toDataURL('image/jpeg', 0.9); shots.push(img)
    if (++job < jobs.length) next(); else { t.renderer.setAnimationLoop(null); t.renderer.domElement.remove(); const cols = Math.ceil(Math.sqrt(shots.length)); document.body.style.cssText = `margin:0;display:grid;overflow:visible;grid-template-columns:repeat(${cols},1fr)`; document.querySelector('#ui')?.remove(); for (const i of shots) { i.style.width = '100%'; document.body.append(i) } document.documentElement.dataset.done = '1'; return }
  }
  t.camera.position.copy(world(view.cam)); t.camera.lookAt(world(view.to)); t.camera.updateMatrixWorld()
  for (const { p, d } of all) d.update?.(eye.set(t.camera.position.x - p.x, t.camera.position.y, t.camera.position.z - p.z))
  person.copy(foot ?? new THREE.Vector3(1e5, 0, 0)); grass?.update(t.camera, t.camera.position, dt); const a = performance.now(); field.update(dt, person); cost += performance.now() - a; frames++
})
const before = (window as unknown as { numbers: () => object }).numbers
Object.assign(window, { farm: { field, show, found, t }, numbers: () => ({ ...before(), findMs: Math.round(took), farm: field.numbers(), updateMs: +(cost / frames).toFixed(3) }) })
