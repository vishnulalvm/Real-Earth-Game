/**
 * The field in the world. It shows what the rules say (season.ts) and decides nothing: earth, water, rice, yard, gate, board and sacks, each one draw call.
 * What changes goes over softly within about a second; work runs over the field from one end to the other.
 */
import { BufferAttribute, BufferGeometry, CanvasTexture, Frustum, Group, InstancedBufferAttribute, InstancedBufferGeometry, Matrix4, Mesh, Sphere, SRGBColorSpace, Vector2, Vector3, Vector4, type Camera, type Object3D } from 'three'
import type { Ground, Look } from '../world/parts'
import type { Found } from './find'
import { riceMaterial, soilMaterial, thingsMaterial, thingsShadow, waterMaterial, type Uniforms } from './shaders'
import { cargoShape, EACH, hillShape, hillsOf, soilShape, stallShape, thingsShape, waterShape, type Hills, type Mesh3 } from './shapes'
import { sacks, type Season, type Work } from './season'
import { VALUES as V } from './values'

/** Triangles of a hill times this is most of what the field costs. */
const MOST_HILLS = 2080
/** Beyond this nobody sees the field, or the market. */
const SEEN = 1100, SEEN_MARKET = 420
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
type RGB = readonly [number, number, number]
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
/** Goes through a row of colours, each with the growth at which it is reached. */
const along = (row: [number, RGB][], g: number): RGB => { for (let i = 1; i < row.length; i++) if (g <= row[i][0]) return mix(row[i - 1][1], row[i][1], clamp((g - row[i - 1][0]) / (row[i][0] - row[i - 1][0]))); return row.at(-1)![1] }

/** What the shaders are told. All of it can be mixed, so everything can go over into everything. */
export interface Shown { form: number[]; hue: number[]; low: number[]; tip: number[]; soil: number[]; canopy: number[] }
const TIP: [number, RGB][] = [[0, [0.33, 0.52, 0.085]], [0.22, [0.27, 0.49, 0.075]], [0.45, [0.185, 0.4, 0.06]], [0.66, [0.2, 0.375, 0.065]], [0.8, [0.36, 0.4, 0.085]], [0.92, [0.5, 0.41, 0.115]], [1, [0.52, 0.4, 0.13]]]
const LOW: [number, RGB][] = [[0, [0.15, 0.27, 0.05]], [0.3, [0.075, 0.17, 0.032]], [0.7, [0.08, 0.16, 0.032]], [0.9, [0.24, 0.23, 0.065]], [1, [0.33, 0.255, 0.085]]]
/** How the field looks in this season. Pure, for the tests too. */
export function shownOf(s: Season): Shown {
  const wet = s.water > 1.5 ? 1 : 0.35, g = s.growth
  if (s.stage === 'bare') return { form: [0.13, 1.6, 0, 0.006], hue: [0, 0, 0, 0.16], low: [0.16, 0.15, 0.05], tip: [0.33, 0.31, 0.11], soil: [s.water > 1.5 ? 0.9 : 0.12, 0, 0, 1], canopy: [0, 0, 0] }
  if (s.stage === 'prepared') return { form: [0.02, 1, 0, 0.005], hue: [0, 0, 0, 0], low: [0.1, 0.2, 0.05], tip: [0.3, 0.5, 0.09], soil: [Math.max(wet, 0.78), 1, 0, 0], canopy: [0, 0, 0] }
  if (s.stage !== 'growing') return { form: [0.15, 0.55, 0, 0.0085], hue: [0, 0, 0, 0.9], low: [0.3, 0.215, 0.085], tip: [0.56, 0.43, 0.2], soil: [s.water > 1.5 ? 0.85 : 0.3, 0.1, 0.42, 0.15], canopy: [0.4, 0.3, 0.135] }
  const high = 0.17 + 0.62 * smooth(0.03, 0.62, g) + 0.1 * smooth(0.5, 0.75, g), tip = along(TIP, g), low = along(LOW, g)
  return { form: [high, 0.85 + 0.35 * smooth(0.1, 0.5, g), smooth(0.6, 0.84, g), 0.0052 + 0.0045 * smooth(0.05, 0.4, g)], hue: [s.flat, s.weeds, 1 - s.health, 1], low: [...low], tip: [...tip], soil: [Math.max(wet, 0.5), 0.5 * (1 - smooth(0.05, 0.3, g)), smooth(0.06, 0.42, g) * 0.92, 0], canopy: [...mix(low, tip, 0.45 + 0.35 * smooth(0.6, 0.95, g))] }
}
const KEYS = ['form', 'hue', 'low', 'tip', 'soil', 'canopy'] as const, NAMES = { form: 'uForm', hue: 'uHue', low: 'uLow', tip: 'uTip', soil: 'uSoil', canopy: 'uCanopy' } as const

export interface Field {
  group: Group
  /** What it has to show from now on. */
  show: (s: Season, now: { rain: number; words: string[] }) => void
  /** The new state comes over the field from one end to the other in so many seconds. Call it before `show`. */
  work: (what: Work, seconds: number) => void
  update: (dt: number, person: { x: number; z: number }) => void
  /** Puts sacks on the back of the jeep, or takes them away (null). */
  cargo: (bed: Object3D | null, count: number) => void
  /** Lays it on the ground again, when the land got better. */
  lay: () => void
  shift: (x: number, z: number) => void
  numbers: () => { hills: number; triangles: number; reach: number }
  dispose: () => void
}
export function createField({ scene, look, ground, found, calm }: { scene: Object3D; look: Look; ground: Ground; found: Found; calm: boolean }): Field {
  const group = new Group(), market = new Group(); group.name = 'farm'; market.name = 'market'
  const height = (x: number, z: number) => ground.height(x, z) ?? found.field.y
  // Everything the shaders share. A: as it was, B: as it is.
  const own: Uniforms = { uFront: { value: 1 }, uLevel: { value: 0 }, uFlow: { value: 0 }, uRain: { value: 0 }, uTurn: { value: found.field.turn }, uYard: { value: new Vector4() }, uGateAt: { value: new Vector2(found.gate.x - found.field.x, found.gate.z - found.field.z) }, uGateIn: { value: new Vector2(-found.gate.out.x, -found.gate.out.z) }, uStorm: { value: new Vector2(1, 0.2) }, uEye: { value: new Vector3(0, 1e4, 0) }, uReach: { value: 6 }, uFeet: { value: new Vector4(0, 0, 0, 0) }, uGate: { value: 0 }, uSacks: { value: 0 }, uGo: { value: 0 }, uGoTo: { value: new Vector2(found.gate.out.x * 4, found.gate.out.z * 4) } }
  for (const k of KEYS) for (const e of ['A', 'B']) own[NAMES[k] + e] = { value: [0, 0, 0, 0].slice(0, k === 'low' || k === 'tip' || k === 'canopy' ? 3 : 4) }
  const set = (k: (typeof KEYS)[number], e: 'A' | 'B') => own[NAMES[k] + e].value as number[]

  const board = document.createElement('canvas'); board.width = 512; board.height = 272; const map = new CanvasTexture(board); map.colorSpace = SRGBColorSpace; map.anisotropy = 8; let written = ''
  function write(words: string[]) {
    const now = words.join('|'); if (now === written) return; written = now; const c = board.getContext('2d')!
    c.fillStyle = '#4b3826'; c.fillRect(0, 0, 512, 272); for (let k = 0; k < 60; k++) { c.fillStyle = `rgba(${k % 2 ? '30,20,10' : '120,95,65'},.10)`; c.fillRect(0, (k * 47) % 272, 512, 1 + (k % 4)) }
    c.fillStyle = '#efe6d2'; c.textBaseline = 'middle'; const lines: [string, string][] = [['Tomorrow', words[0] ?? ''], ['The day after', words[1] ?? '']]
    lines.forEach(([a, b], i) => { const y = 36 + i * 128; c.globalAlpha = 0.74; c.font = '32px system-ui, sans-serif'; c.fillText(a, 30, y); c.globalAlpha = 0.96; let size = 62; c.font = `600 ${size}px system-ui, sans-serif`; while (c.measureText(b).width > 450 && size > 24) c.font = `600 ${--size}px system-ui, sans-serif`; c.fillText(b, 30, y + 56) })
    c.globalAlpha = 1; c.fillStyle = '#ffffff'; c.fillRect(496, 0, 16, 16); map.needsUpdate = true
  }
  write(['', ''])

  const geometry = (m: Mesh3) => { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(m.position, 3)); g.setAttribute('normal', new BufferAttribute(m.normal, 3)); for (const [k, [a, n]] of Object.entries(m.more)) g.setAttribute(k, new BufferAttribute(a, n)); g.setIndex(new BufferAttribute(m.index, 1)); g.computeBoundingSphere(); return g }
  const things = thingsMaterial(look, own, map), soil = new Mesh(geometry(soilShape(found, height)), soilMaterial(look, own)), water = new Mesh(geometry(waterShape(found, height)), waterMaterial(look, own)), tools = new Mesh(geometry(thingsShape(found, height)), things)
  soil.receiveShadow = water.receiveShadow = tools.receiveShadow = tools.castShadow = true; tools.customDepthMaterial = thingsShadow(look, own); water.renderOrder = 1
  const m = found.market, fallAt = (x: number, z: number) => { const y0 = ground.height(m.x + m.out.x * 2.4, m.z + m.out.z * 2.4), y = ground.height(m.x + m.out.x * 2.4 + x, m.z + m.out.z * 2.4 + z); return y0 === null || y === null ? 0 : y - y0 }
  // The stall does not have the uniforms of the sacks: nothing in it moves.
  const stall = new Mesh(geometry(stallShape(Math.atan2(-m.out.x, -m.out.z), () => 0)), things); stall.castShadow = stall.receiveShadow = true; stall.customDepthMaterial = tools.customDepthMaterial; market.add(stall)

  // ---- rice ----
  let hills: Hills = hillsOf(found, height); const shape = hillShape(), triangles = shape.index.length / 3
  const rice = new InstancedBufferGeometry(), places = new InstancedBufferAttribute(new Float32Array((MOST_HILLS + EACH) * 4), 4), more = new InstancedBufferAttribute(new Uint8Array((MOST_HILLS + EACH) * 4), 4, true)
  rice.setAttribute('position', new BufferAttribute(shape.position, 3)); rice.setAttribute('normal', new BufferAttribute(shape.position.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); rice.setAttribute('aBlade', new BufferAttribute(shape.blade, 4)); rice.setAttribute('aHill', places); rice.setAttribute('aMore', more); rice.setIndex(new BufferAttribute(shape.index, 1)); rice.instanceCount = 0
  const plants = new Mesh(rice, riceMaterial(look, own, EACH)); plants.frustumCulled = false; plants.receiveShadow = true
  group.add(soil, water, plants, tools); scene.add(group, market)
  // The camera is taken from the first picture: whoever makes the farm does not have to give it.
  let camera: Camera | null = null; soil.onBeforeRender = (_r, _s, c) => { camera = c }
  const frustum = new Frustum(), matrix = new Matrix4(), ball = new Sphere(), eye = new Vector3(), last = new Matrix4(); let count = 0, reach = 6, settled = 0
  /** Which hills are drawn: all of those close by, and fewer and broader ones with the distance. Always about as many. */
  function gather(dt: number) {
    if (!camera) return
    matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); if (matrix.equals(last) && (settled += dt) > 1.5) return
    if (!matrix.equals(last)) settled = 0
    last.copy(matrix); frustum.setFromProjectionMatrix(matrix); eye.setFromMatrixPosition(camera.matrixWorld).sub(group.position)
    const { cells } = hills, seen: number[] = [], far: number[] = []
    for (let k = 0; k * 4 < cells.length; k++) { ball.center.set(cells[k * 4], cells[k * 4 + 1], cells[k * 4 + 2]).add(group.position); ball.radius = cells[k * 4 + 3] + 0.3; if (frustum.intersectsSphere(ball)) { seen.push(k); far.push(Math.max(0.1, Math.hypot(cells[k * 4] - eye.x, cells[k * 4 + 1] - eye.y, cells[k * 4 + 2] - eye.z) - cells[k * 4 + 3])) } }
    const some = (r: number, d: number) => Math.min(EACH, Math.ceil(Math.max(1.6, EACH * Math.min(1, (r / d) ** 1.3)))), all = (r: number) => far.reduce((n, d) => n + some(r, d), 0)
    let a = 0.5, b = 60; for (let i = 0; i < 9; i++) { const r = (a + b) / 2; if (all(r) > MOST_HILLS) b = r; else a = r }
    // Less at once, for there is no room for more; more only slowly, so that nothing pops up.
    reach = Math.min(a, reach + (a - reach) * Math.min(1, dt * 3)); own.uReach.value = reach; count = 0
    seen.forEach((k, i) => { const n = Math.min(some(reach, far[i]), MOST_HILLS + EACH - count), from = k * EACH * 4; places.array.set(hills.hill.subarray(from, from + n * 4), count * 4); more.array.set(hills.more.subarray(from, from + n * 4), count * 4); count += n })
    rice.instanceCount = count; for (const t of [places, more]) { t.clearUpdateRanges(); if (count) { t.addUpdateRange(0, count * 4); t.needsUpdate = true } }
  }

  // ---- what changes ----
  let cargo: Mesh<BufferGeometry> | null = null, goal: Shown | null = null, front = 1, speed = 0, first = true, season: Season | null = null, rain = 0, going = 0
  const now = { level: 0, gate: 0, flow: 0, grain: 0, damp: 0, sheet: 0, sacks: 0, floor: 0 }
  const place = () => { group.position.set(found.field.x, found.field.y, found.field.z); market.position.set(m.x + m.out.x * 2.4, ground.height(m.x + m.out.x * 2.4, m.z + m.out.z * 2.4) ?? found.yard.y, m.z + m.out.z * 2.4) }
  place()
  return {
    group,
    work(what, seconds) {
      going = what === 'load' ? 0.0001 : 0
      if (what === 'prepare' || what === 'sow' || what === 'weed' || what === 'harvest') { for (const k of KEYS) set(k, 'A').splice(0, 9, ...set(k, 'B')); front = calm ? 1 : 0; speed = 1 / seconds }
      own.uGo.value = 0
    },
    show(s, o) {
      season = s; rain = o.rain; goal = shownOf(s); write(o.words)
      if (front < 1 || first) for (const k of KEYS) set(k, 'B').splice(0, 9, ...goal[k])
    },
    update(dt, person) {
      if (!season || !goal) return
      const ease = first ? 1 : 1 - Math.exp(-dt * 3.2), slow = first ? 1 : 1 - Math.exp(-dt * 1.6), to = (k: keyof typeof now, v: number, e = ease) => { now[k] += (v - now[k]) * e }
      if (front < 1) front = Math.min(1, front + dt * speed)
      for (const k of KEYS) { const b = set(k, 'B'); goal[k].forEach((v, i) => { b[i] += (v - b[i]) * ease }) }
      own.uFront.value = front
      const s = season, inYard = s.stage === 'yard', full = Math.min(1, Math.sqrt(s.kilos / V.best)), open = s.gate !== 'closed'
      to('level', s.water / 1000, slow); to('gate', open ? 1 : 0); to('flow', s.gate === 'in' && s.water < V.water.level ? 1 : s.gate === 'out' && s.water > 0.5 ? -1 : 0)
      to('grain', inYard ? 0.35 + 0.65 * full : -0.08, slow); to('damp', clamp((s.grain - V.grain.good) / (V.grain.field - V.grain.good))); to('sheet', inYard && rain > 0.1 ? 1 : 0); to('floor', rain > 0.1 ? 1 : 0, first ? 1 : 1 - Math.exp(-dt * 0.4))
      const here = s.stage === 'sacks' || (going > 0 && going < 1) ? Math.min(20, sacks(s)) : 0; now.sacks = first ? here : now.sacks < here ? Math.min(here, now.sacks + dt * 7) : going > 0 && going < 1 ? now.sacks : here
      if (going > 0 && going < 1) going = Math.min(1, going + dt / 2.6); own.uGo.value = going > 0 && going < 1 ? going : 0
      own.uLevel.value = now.level; own.uGate.value = now.gate; own.uFlow.value = now.flow; own.uSacks.value = now.sacks; own.uRain.value = calm ? 0 : rain; (own.uYard.value as Vector4).set(now.grain, now.damp, now.sheet, now.floor)
      const w = look.wind.value; if (w.lengthSq() > 1) (own.uStorm.value as Vector2).lerp(w.clone().normalize(), Math.min(1, dt * 0.05 + (first ? 1 : 0)))
      const x = person.x - group.position.x, z = person.z - group.position.z; (own.uFeet.value as Vector4).set(x, 0, z, 1); (own.uEye.value as Vector3).copy(eye); first = false
      const d = camera ? Math.hypot(camera.position.x - group.position.x, camera.position.z - group.position.z) : 0; group.visible = d < SEEN; market.visible = !camera || Math.hypot(camera.position.x - market.position.x, camera.position.z - market.position.z) < SEEN_MARKET
      if (group.visible) gather(dt)
    },
    cargo(bed, count) { if (bed === (cargo?.parent ?? null)) return; cargo?.removeFromParent(); cargo?.geometry.dispose(); cargo = null; if (bed) { cargo = new Mesh(geometry(cargoShape(count)), things); cargo.receiveShadow = true; bed.add(cargo) } },
    lay() {
      for (const [mesh, make] of [[soil, soilShape], [water, waterShape], [tools, thingsShape]] as const) { mesh.geometry.dispose(); mesh.geometry = geometry(make(found, height)) }
      hills = hillsOf(found, height); last.set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0); stall.geometry.dispose(); stall.geometry = geometry(stallShape(Math.atan2(-m.out.x, -m.out.z), fallAt)); place()
    },
    shift() { place(); last.identity() },
    numbers: () => ({ hills: count, triangles: count * triangles + [soil, water, tools].reduce((n, o) => n + o.geometry.index!.count / 3, 0) + tools.geometry.index!.count / 3, reach }),
    dispose() { cargo?.removeFromParent(); cargo?.geometry.dispose(); group.removeFromParent(); market.removeFromParent(); for (const o of [soil, water, plants, tools, stall]) o.geometry.dispose(); for (const o of [soil, water, plants]) o.material.dispose(); things.dispose(); tools.customDepthMaterial?.dispose(); map.dispose() },
  }
}
