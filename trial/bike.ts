/** A bike, or anything else that is driven, on the trial land. #at=lat,lon, &kind=bicycle, bus, car, auto, van, truck or boat (on water), &own=ADDRESS of a 3D file that is ridden instead of the shape made in code: what it is stands in it, &look=DEGREES,DISTANCE,HEIGHT[,HEIGHT OF WHAT ONE LOOKS AT]: a camera beside it (0 = in front). &night=0..1, &wet=0..1, &avatar=CODE: how the rider looks, &guests=CODE: who rides along. advance(20, 'KeyW') rides 20 seconds at once. */
import { Color, Group, Mesh, MeshStandardMaterial, PlaneGeometry, SpotLight, Vector3 } from 'three'
import { openTrial } from './ground'
import { DRIVEN, lifeOf, type DriveLife } from '../src/assets/life'
import { readModel } from '../src/assets/model'
import { createBike } from '../src/person/bike'
import { fitOf, type BikeKind } from '../src/person/bike-feel'
import { createGuest } from '../src/person/guest'
import { seatsOf } from '../src/person/seats'
import { PLAIN, READY } from '../src/person/avatar'
import { createBody } from '../src/person/body'
import { createPhysics } from '../src/person/physics'
import { standOnRoad } from '../src/built/where'
import { buildRoads } from '../src/built/roads.build'
import { drawRoads } from '../src/built/roads.draw'
import { buildHouses } from '../src/built/houses.build'
import { drawHouses } from '../src/built/houses.draw'

const trial = await openTrial(), { scene, camera, ground, look, start, renderer, sun, pieces } = trial, ask = (key: string) => new RegExp(`[#&]${key}=([^&]+)`).exec(location.hash)?.[1]
const physics = await createPhysics(ground); let begin = performance.now(); const light = new SpotLight('#ffdfa8', 0, 90, 0.62, 1, 1.2), beam = new Group(); light.position.set(0, 0.95, -1.75); light.target.position.set(0, 0.15, -16); beam.add(light, light.target); scene.add(beam)
const bike = createBike({ scene, camera, ground, look, dom: renderer.domElement, calm: false, physics, lamp: { light, beam } }), made = performance.now() - begin
await (async () => { const b = createBody({ look: READY.find((r) => r.code === ask('avatar'))?.look ?? PLAIN, worn: null }, 1); await bike.wear(b); await b.ready })()
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16 }); sun.shadow.normalBias = 0.02; sun.shadow.camera.updateProjectionMatrix()
look.night.value = Number(ask('night') ?? 0); look.wet.value = Number(ask('wet') ?? 0)
if (look.night.value) { sun.intensity *= 1 - look.night.value * 0.95; scene.traverse((o) => { if ('isHemisphereLight' in o) (o as unknown as { intensity: number }).intensity *= 1 - look.night.value * 0.93 }); look.haze.value.lerp(new Color('#0a0f18'), look.night.value) }
for (const p of pieces) for (const d of [drawRoads(buildRoads(p.pack, ground.frame.side).data, look), drawHouses(buildHouses(p.pack, ground.frame.side).data, look)]) for (const b of d.blocks) if (b) { b.position.set(p.x, 0, p.z); scene.add(b) }
const file = ask('own'), own = file ? await fetch(file).then((a) => a.arrayBuffer()).then((b) => readModel(b, { wide: null })) : null, life = own && lifeOf(own.thing), drive: DriveLife | null = life?.is === 'drive' ? life : null, kind: BikeKind = drive?.kind ?? ([...DRIVEN, 'bicycle'] as const).find((k) => k === ask('kind')) ?? 'motorbike'
const road = (kind === 'boat' ? null : standOnRoad(pieces, ground.frame, start.x, start.z)) ?? { x: start.x, z: start.z, heading: 0 }
if (kind === 'boat') { const sea = new Mesh(new PlaneGeometry(900, 900).rotateX(-Math.PI / 2), new MeshStandardMaterial({ color: '#4d7378', roughness: 0.15 })); sea.position.set(start.x, physics.water(start.x, start.z).level, start.z); sea.receiveShadow = true; scene.add(sea) }
const get = (heading = road.heading) => bike.take({ kind, x: road.x, z: road.z, heading, paint: ask('paint') ? `#${ask('paint')}` : null, own: own && { thing: own.thing, seat: fitOf(kind, drive).hips[1] - 0.095 }, drive }); console.info(`${kind}: ${get()}, bike made in ${Math.round(made)} ms`)
/** Who rides along: #guests=CODE,CODE,... of READY, on the seats in their order. */
const guests = await Promise.all((ask('guests')?.split(',') ?? []).map(async (code, i) => { const b = createBody({ look: READY.find((r) => r.code === code)?.look ?? PLAIN, worn: null }, 1), g = createGuest(b); await b.ready; g.sit(bike.group, seatsOf(kind, drive)[i]); return g }))
/** `near(x, y, z, x, y, z)`: a camera that goes with the vehicle, from the first point in it to the second. */
let side = ask('look')?.split(',').map(Number), close: number[] | null = null; const say = document.querySelector('#say')!; let paused = false, cost = 0
function frame(dt: number) {
  const t = performance.now(); physics.around([bike.place]); physics.step(dt); bike.update(dt); for (const g of guests) g.update(0, dt); cost += (performance.now() - t - cost) * 0.05
  if (side) { const a = bike.heading + (side[0] * Math.PI) / 180; camera.position.set(bike.place.x + Math.sin(a) * side[1], bike.place.y + side[2], bike.place.z - Math.cos(a) * side[1]); camera.lookAt(bike.place.x, bike.place.y + (side[3] ?? 0.8), bike.place.z) }
  if (close) { bike.group.updateMatrixWorld(true); camera.position.set(close[0], close[1], close[2]).applyMatrix4(bike.group.matrixWorld); camera.lookAt(new Vector3(close[3], close[4], close[5]).applyMatrix4(bike.group.matrixWorld)) }
  sun.position.copy(bike.place).addScaledVector(look.sun.value, 400); sun.target.position.copy(bike.place); say.textContent = `${bike.kmh.toFixed(0)} km/h, ${bike.on}, ${cost.toFixed(2)} ms`
}
const press = (codes: string, type: 'keydown' | 'keyup') => { for (const code of codes.split('+').filter(Boolean)) dispatchEvent(new KeyboardEvent(type, { code })) }
/** Runs the logic faster than time, with keys held. */
function advance(seconds: number, codes = '', dt = 1 / 60) { press(codes, 'keydown'); for (let t = 0; t < seconds - 1e-9; t += dt) { look.time.value += dt; frame(dt) } press(codes, 'keyup'); return { kmh: bike.kmh, on: bike.on, at: bike.place.toArray() } }
/** Several moments in one picture: before each one `make` may change something, drive on, or move the camera with `see`. */
function sheet(make: (() => void)[], columns = 2) {
  paused = true; const rows = Math.ceil(make.length / columns), w = innerWidth / columns, h = innerHeight / rows, c = document.createElement('canvas'); c.width = innerWidth * 2; c.height = innerHeight * 2; c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:9'; const g = c.getContext('2d')!; g.scale(2, 2); camera.aspect = w / h; camera.updateProjectionMatrix()
  make.forEach((call, i) => { call(); frame(1 / 60); sun.target.updateMatrixWorld(); renderer.render(scene, camera); const s = renderer.domElement, sh = s.height, sw = Math.min(s.width, (sh * w) / h); g.drawImage(s, (s.width - sw) / 2, 0, sw, sh, (i % columns) * w, Math.floor(i / columns) * h, w - 1, h - 1) }); document.body.append(c)
}
Object.assign(window, { sheet, get, see: (...to: number[]) => { close = null; side = to.length ? to : undefined }, near: (...to: number[]) => { close = to }, seat: () => fitOf(kind, drive), night: (k: number) => { look.night.value = k; sun.intensity = 2.9 * (1 - k * 0.97); scene.traverse((o) => { if ('isHemisphereLight' in o) (o as unknown as { intensity: number }).intensity = 1.5 * (1 - k * 0.93) }); look.haze.value.set('#cfdfe6').lerp(new Color('#0a0f18'), k) }, bike, physics, advance, pause: (on = true) => { paused = on }, cost: () => cost })
trial.run((dt) => { if (!paused) frame(dt) })
