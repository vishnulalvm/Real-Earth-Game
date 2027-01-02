/**
 * The things of the game on a small piece of land of their own: with the same shapes, leaves, walls and wind as in the game, so that one sees here what stands there.
 * One renderer makes both the small pictures of the list and the large view that one turns.
 */
import { BackSide, Box3, BufferAttribute, CapsuleGeometry, CircleGeometry, Color, DirectionalLight, Fog, Group, HemisphereLight, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicMaterial, MeshLambertMaterial, PCFShadowMap, PerspectiveCamera, Scene, SphereGeometry, Vector3, WebGLRenderer, type BufferGeometry, type Object3D } from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import * as build from '../built/index.build'
import * as draw from '../built/index.draw'
import { ADDED, REGIONS } from '../built/regions'
import { lookOf, STYLES, type StyleRecipe } from '../built/style'
import { HOUSE, ROOF, type House, type Pack, type Road } from '../data/pack'
import { geometryOf } from '../plants/far'
import { plantMaterial, plantShadow, type Own } from '../plants/materials'
import { formsFrom, type PlantMesh, type PlantRecipe } from '../plants/recipe'
import { BUILT } from '../plants/shapes'
import { tileOf } from '../world/geo'
import { makeLook } from '../world/look'

/** What is needed to draw one: see contract.txt, THE THINGS OF THE GAME ITSELF. */
export type Shown = { id: string; kind: 'plant'; recipe: PlantRecipe; mesh: PlantMesh | null } | { id: string; kind: 'houses'; recipe: StyleRecipe; mesh: null }
interface Made { group: Group; born: { value: number }; /** Where the camera looks in the small picture, and in the large one. */ one: Box3; all: Box3; from: Vector3; eye?: Vector3; update?: (camera: Vector3) => void; free: () => void }
export interface Stage {
  canvas: HTMLCanvasElement
  /** Draws it into a small picture, as soon as there is time. Gives back how to call it off. */
  photo: (s: Shown, to: HTMLCanvasElement) => () => void
  /** Into the large view, or nothing. `stay`: another version of the same: the view does not move, and it grows anew. */
  show: (s: Shown | null, stay?: boolean) => void
}

const look = makeLook(); look.wind.value.set(2.6, 0.9)
/** The side of the made-up square, and its middle, where the houses stand. */
const SIDE = 1200, MID = SIDE / 2

// ---- Plants
function plantOf(s: Extract<Shown, { kind: 'plant' }>): Made {
  const forms = formsFrom(s.recipe, s.mesh, BUILT.find((b) => b.id === s.id)?.kind ?? 'added'), group = new Group(), born = { value: 1 }, own: Own = { uEye: { value: new Vector3() }, uBorn: born, uFine: { value: 1e5 }, uNear: { value: 1e5 }, uSmall: { value: 0 } }, material = plantMaterial(look, own, 2), shade = plantShadow(look, own, 2), shapes: BufferGeometry[] = []
  const one = new Box3(), all = new Box3(); let left = 0, right = 0
  forms.forEach((f, k) => {
    const shape = geometryOf(f.make(true)), g = new InstancedBufferGeometry(); g.index = shape.index; for (const [name, a] of Object.entries(shape.attributes)) g.setAttribute(name, a); shape.computeBoundingBox(); const b = shape.boundingBox!.clone(), half = Math.max(b.max.x, -b.min.x, b.max.z, -b.min.z)
    // The first stands in the middle, the others of its kind beside it, by turns left and right.
    const x = k === 0 ? 0 : k % 2 ? (right += half * 0.95) : (left -= half * 0.95); if (k === 0) { right = half * 0.95; left = -right } else if (k % 2) right += half * 0.95; else left -= half * 0.95
    const at = new Vector3(x, 0, k === 0 ? 0 : -half * 0.8); g.setAttribute('aPlace', new InstancedBufferAttribute(new Float32Array([at.x, 0, at.z, 1]), 4)); g.setAttribute('aMore', new InstancedBufferAttribute(new Uint8Array([(k * 83) % 256, 128, 128, 128]), 4, true)); g.instanceCount = 1; shapes.push(g, shape)
    const m = new Mesh(g, material); m.customDepthMaterial = shade; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; group.add(m); b.min.y = Math.max(0, b.min.y); if (k === 0) one.copy(b); else m.userData.other = true; all.union(b.translate(at))
  })
  return { group, born, one, all, from: new Vector3(0.35, 0.16, 1), free: () => { material.dispose(); shade.dispose(); for (const g of shapes) g.dispose() } }
}

// ---- Houses: a short street, built by the same program as the towns of the game
const AT = { lat: 0, lon: -30 }, TILE = tileOf(AT)
/** Metres from the middle of the square. North is -z. */
const street = (): House[] => {
  const box = (x: number, z: number, w: number, d: number) => new Float32Array([x, z, x + w, z, x + w, z + d, x, z + d].map((v) => (v + MID) / SIDE)), house = (x: number, w: number, d: number, floors: number, roof: number, colour: number, seed: number, z = -6 - d): House => ({ kind: HOUSE.house, floors, roof, colour, floor: 0, height: floors * 3, seed, rings: [box(x, z, w, d)] })
  return [house(-32, 9, 8, 1, ROOF.metal, 9, 5), house(-19, 11, 9, 1, ROOF.tiles, 1, 12), house(-4, 10, 9, 2, ROOF.flat, 4, 31), house(10, 12, 9, 2, ROOF.tiles, 7, 44), house(26, 10, 9, 1, ROOF.flat, 12, 58), house(-27, 13, 11, 4, ROOF.tiles, 2, 71, -36), house(-9, 12, 10, 1, ROOF.tiles, 10, 83, -34), house(8, 14, 11, 3, ROOF.flat, 14, 90, -36)]
}
function packOf(): Pack {
  const n = 257, heights = new Float32Array((n + 2) ** 2), road = (kind: number, surface: number, width: number, points: number[]): Road => ({ kind, surface, bridge: false, width, name: '', points: new Float32Array(points.map((v, i) => (i % 3 === 1 ? v : (v + MID) / SIDE))) })
  return { bytes: new ArrayBuffer(0), ...TILE, version: 1, quality: { height: 0, picture: 0, map: 0, all: 0 }, side: SIDE, n, heights: () => heights, picture: () => null, cover: () => null, names: () => [], sources: () => [], waters: () => [], houses: street, roads: () => [road(4, 0, 5.5, [-70, 0, 0, 70, 0, 0]), road(6, 1, 3, [22.6, 0, 0, 23.4, 0, -60])] }
}
function housesOf(s: Extract<Shown, { kind: 'houses' }>): Made {
  const own = STYLES.find((o) => o.id === s.id), no = STYLES.length; REGIONS[no] = lookOf(s.recipe, (own ?? STYLES[STYLES.length - 1]).look); ADDED.splice(0, ADDED.length, { at: no, place: { ...AT, km: 50 } })
  const pack = packOf(), group = new Group(), houses = draw.houses(build.houses(pack, SIDE).data, look), roads = draw.roads(build.roads(pack, SIDE).data, look), inner = new Group(); inner.position.set(-MID, 0, -MID); group.add(inner)
  for (const d of [houses, roads]) for (const b of d.blocks) if (b) inner.add(b)
  const camera = new Vector3()
  return { group, born: houses.born, one: new Box3(new Vector3(-17, 0, -15), new Vector3(21, 7, 0)), all: new Box3(new Vector3(-26, 0, -22), new Vector3(30, 7.5, 0)), from: new Vector3(0.42, 0.2, 1), update: (c) => { camera.copy(c).sub(inner.position); houses.update?.(camera); roads.update?.(camera) }, free: () => { houses.dispose(); roads.dispose() } }
}

/** Somebody of 1.7 metres, to see how large a plant is. */
function person(): Object3D {
  const m = new MeshLambertMaterial({ color: '#4a5560' }), dark = new MeshLambertMaterial({ color: '#333b45' }), g = new Group(), put = (shape: BufferGeometry, x: number, y: number, by = m, flat = 1) => { const o = new Mesh(shape, by); o.position.set(x, y, 0); o.scale.z = flat; o.castShadow = o.receiveShadow = true; g.add(o) }
  put(new CapsuleGeometry(0.17, 0.36, 6, 14), 0, 1.13, m, 0.72); put(new SphereGeometry(0.115, 18, 14), 0, 1.58); for (const s of [-1, 1]) { put(new CapsuleGeometry(0.075, 0.68, 4, 10), s * 0.09, 0.42, dark); put(new CapsuleGeometry(0.048, 0.5, 4, 8), s * 0.235, 1.1) } return g
}
/** A pale sky, lighter to the horizon, where the land goes over into it. */
function sky(haze: Color): Mesh {
  const g = new SphereGeometry(1500, 32, 24), p = g.getAttribute('position'), c = new Float32Array(p.count * 3), high = new Color('#7fabcf'), mix = new Color(); for (let i = 0; i < p.count; i++) { mix.copy(haze).lerp(high, Math.min(1, Math.max(0, p.getY(i) / 1500) ** 0.6 * 1.15)); mix.toArray(c, i * 3) }
  g.setAttribute('color', new BufferAttribute(c, 3)); const m = new Mesh(g, new MeshBasicMaterial({ vertexColors: true, side: BackSide, fog: false, depthWrite: false })); m.renderOrder = -1; return m
}

/** `calm`: nothing turns or grows by itself. */
export function createStage({ calm = false } = {}): Stage {
  const canvas = document.createElement('canvas'), renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap
  const scene = new Scene(), haze = new Color('#d5e3e8'); scene.background = haze; scene.fog = new Fog(haze, 70, 520); scene.add(sky(haze)); look.haze.value.copy(haze)
  const sun = new DirectionalLight('#fff2dc', 2.9), ground = new Mesh(new CircleGeometry(900, 64).rotateX(-Math.PI / 2), new MeshLambertMaterial({ color: '#7d8c55' })); ground.receiveShadow = true; sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0002; sun.shadow.normalBias = 0.05; sun.shadow.radius = 1.6; scene.add(new HemisphereLight('#ffffff', '#7d8a5e', 1.5), sun, sun.target, ground)
  const small = new PerspectiveCamera(26, 4 / 3, 0.1, 3000), large = new PerspectiveCamera(32, 1, 0.1, 3000), who = person(); scene.add(who)
  const turn = new OrbitControls(large, canvas); turn.enableDamping = true; turn.enablePan = false; turn.autoRotate = !calm; turn.autoRotateSpeed = 0.5; turn.maxPolarAngle = Math.PI * 0.495; turn.addEventListener('start', () => { turn.autoRotate = false })
  // On a phone one still scrolls the page up and down over it; to the side it turns.
  canvas.style.touchAction = 'pan-y'
  /** The light and its shadow go around what is there. */
  const light = (b: Box3) => { const m = b.getCenter(new Vector3()), r = b.getSize(new Vector3()).length() * 0.62 + 2; sun.target.position.copy(m); sun.position.copy(look.sun.value).multiplyScalar(r * 3).add(m); Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 0.1, far: r * 6 }); sun.shadow.camera.updateProjectionMatrix() }
  /** Stands so far away that all of the box is seen. */
  const frame = (c: PerspectiveCamera, b: Box3, from: Vector3, room: number): Vector3 => {
    const mid = b.getCenter(new Vector3()), size = b.getSize(new Vector3()), t = Math.tan((c.fov * Math.PI) / 360), wide = Math.hypot(size.x, size.z * 0.6) / 2, far = Math.max((size.y / 2) / t, wide / (t * c.aspect)) * room + size.z * 0.35
    c.position.copy(from).normalize().multiplyScalar(far).add(mid); c.position.y = Math.max(c.position.y, 0.5); c.lookAt(mid); c.updateProjectionMatrix(); return mid
  }
  /** The first plant and the first houses are never thrown away: with them the graphics card would forget how to draw all others, and learn it anew for each picture. */
  const kept = new Set<string>(), made = (s: Shown): Made => { const m = s.kind === 'plant' ? plantOf(s) : housesOf(s); if (!kept.has(s.kind)) { kept.add(s.kind); m.free = () => {} } return m }

  // ---- The small pictures
  const waits: { s: Shown; to: HTMLCanvasElement; off: boolean }[] = []
  function takePhoto(): void {
    let w = waits.shift(); while (w?.off) w = waits.shift(); if (!w) return; const { s, to } = w; let m: Made; try { m = made(s) } catch (e) { return console.warn(`${s.id} cannot be drawn:`, (e as Error).message) }
    const [width, height] = [to.width, to.height]; renderer.setPixelRatio(1); renderer.setSize(width, height, false); small.aspect = width / height; for (const o of m.group.children) if (o.userData.other) o.visible = false
    if (shown) shown.group.visible = false; who.visible = false; scene.add(m.group); light(m.one); frame(small, m.one, m.from, 1.12); m.update?.(small.position); renderer.render(scene, small); to.getContext('2d')!.drawImage(canvas, 0, 0); to.dataset.drawn = '1'
    m.group.removeFromParent(); m.free(); if (shown) { shown.group.visible = true; light(shown.all) } sized = ''
  }

  // ---- The large view
  let shown: Made | null = null, sized = '', last = 0, running = false, fresh = false
  function fit(): void {
    const box = canvas.parentElement; if (!box) return; const key = `${box.clientWidth} ${box.clientHeight} ${devicePixelRatio}`; if (key === sized || !box.clientWidth || !box.clientHeight) return
    sized = key; renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(box.clientWidth, box.clientHeight, false); large.aspect = box.clientWidth / box.clientHeight; large.updateProjectionMatrix(); if (shown && fresh) { turn.target.copy(frame(large, shown.all, shown.from, 1.1)); fresh = false }
  }
  function tick(t: number): void {
    const dt = Math.min(0.1, (t - last) / 1000); last = t; if (waits.length) takePhoto()
    if (shown && canvas.isConnected && !document.hidden) { fit(); if (!calm) look.time.value += dt; who.visible = !!who.userData.here; shown.born.value = Math.min(1, shown.born.value + dt * 0.8); turn.update(dt); shown.update?.(large.position); renderer.render(scene, large) }
    if (waits.length || shown) requestAnimationFrame(tick); else running = false
  }
  const run = () => { if (running) return; running = true; last = performance.now(); requestAnimationFrame(tick) }
  return {
    canvas,
    photo(s, to) { const w = { s, to, off: false }; waits.push(w); run(); return () => { w.off = true } },
    show(s, stay = false) {
      const old = shown; let next: Made | null = null; if (s) try { next = made(s) } catch (e) { console.warn(`${s.id} cannot be drawn:`, (e as Error).message); if (stay) return }
      if (old) { old.group.removeFromParent(); old.free() } shown = next; if (!next || !s) return
      scene.add(next.group); light(next.all); next.born.value = calm || !stay ? 1 : 0; who.userData.here = s.kind === 'plant'; who.position.set(Math.min(next.one.max.x * 0.55 + 0.9, 3.2), 0, Math.min(next.one.max.z * 0.5 + 0.8, 3)); who.rotation.y = -0.5
      if (!stay || !old) { const size = next.all.getSize(new Vector3()).length(); turn.minDistance = Math.min(2, size * 0.3); turn.maxDistance = size * 3; turn.autoRotate = !calm; fresh = true; sized = '' }
      run()
    },
  }
}
