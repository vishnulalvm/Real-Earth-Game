/** Plants on real land, and with #sheet all kinds side by side on a plain ground. #sheet&only=0,6&gap=12 shows some of them. */
import * as THREE from 'three'
import { makeLook } from '../src/world/look'
import { draw } from '../src/plants/plants.draw'
import { plantAmount } from '../src/plants/amount'
import type { PlantData } from '../src/plants/data'
import { FORMS, RICE, riceShape, type RiceAge } from '../src/plants/shapes'
import { geometryOf } from '../src/plants/far'
import { leafPicture } from '../src/plants/leaves'

const hash = location.hash, number = (key: string, or: number) => Number(new RegExp(`[#&]${key}=(-?[\\d.]+)`).exec(hash)?.[1] ?? or), list = (key: string) => new RegExp(`[#&]${key}=([-\\d.,]+)`).exec(hash)?.[1].split(',').map(Number)
plantAmount.value = number('amount', 1)
if (hash.includes('tour=')) await tour(); else if (hash.includes('sheet')) await sheet(); else await land()

async function sheet() {
  const look = makeLook(), renderer = new THREE.WebGLRenderer({ antialias: true }); renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(innerWidth, innerHeight); renderer.shadowMap.enabled = true; document.body.style.margin = '0'; document.body.append(renderer.domElement)
  const scene = new THREE.Scene(); scene.background = look.haze.value
  if (hash.includes('leaves')) { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: leafPicture(), alphaTest: 0.4 })); m.scale.y = -1; m.material.side = THREE.DoubleSide; scene.background = new THREE.Color('#8899aa'); scene.add(m); renderer.setAnimationLoop(() => { renderer.render(scene, new THREE.OrthographicCamera(-1.78, 1.78, 1, -1, -1, 1)); document.documentElement.dataset.ready = '1' }); return }
  const sun = new THREE.DirectionalLight('#fff2dc', 2.9); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); Object.assign(sun.shadow.camera, { left: -90, right: 90, top: 90, bottom: -90, near: 10, far: 900 }); sun.shadow.normalBias = 0.06; scene.add(new THREE.HemisphereLight('#dfeaf5', '#7d8a5e', 1.5), sun, sun.target)
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#7f8a52' })); ground.receiveShadow = true; scene.add(ground)
  const only = list('only') ?? FORMS.map((_, i) => i), gap = number('gap', 0), zero = 600, at: number[] = []; let x = 0
  only.forEach((f, i) => { const wide = gap || FORMS[f].wide * 2 + 1.2; x += i ? wide / 2 + (gap || FORMS[only[i - 1]].wide * 2 + 1.2) / 2 : 0; at.push(x) }); const half = x / 2, rows = number('rows', 1)
  const n = only.length * rows, place = new Float32Array(n * 4), more = new Uint8Array(n * 4), form = new Uint8Array(n)
  for (let k = 0; k < n; k++) { const i = k % only.length, r = Math.floor(k / only.length); place.set([zero + at[i] - half, 0, zero - 0.5 - r * number('deep', 14), 1], k * 4); more.set([(k * 83) % 256, 128 + ((k * 57) % 90) - 45, 128, 128], k * 4); form[k] = only[i] }
  const starts = new Uint32Array(17); starts.fill(n, 6) // all in block 5, which is at 300..600
  const none = { starts: new Uint32Array(17), place: new Float32Array(), more: new Uint8Array() }
  const tea = hash.includes('tea') ? (() => { const p: number[] = [], m: number[] = []; for (let r = 0; r < 9; r++) for (let q = -4; q < 4; q++) { p.push(zero + q * 5.9, 0, zero - 4 - r * 1.75, 1); m.push(0, (r * 31 + q * 77) & 127, 128, 128) } const s = new Uint32Array(17); s.fill(p.length / 4, 6); return { starts: s, place: new Float32Array(p), more: new Uint8Array(m) } })() : none
  const data: PlantData = { side: 1200, plants: { starts, place, more, form }, tea, fields: Array(16).fill(null), tall: new Uint32Array(16).fill(n), trunks: new Float32Array(), trunkStarts: new Uint32Array(17), high: new Float32Array(32) }
  const drawn = draw(data, look); for (const b of drawn.blocks) if (b) { b.position.set(-zero, 0, -zero); scene.add(b) }
  if (hash.includes('rice')) RICE.forEach((_, age) => { const g = geometryOf(riceShape(age as RiceAge)), c = g.getAttribute('aTone'), rgb = new Float32Array(c.count * 3); for (let i = 0; i < c.count; i++) rgb.set([c.getX(i) * 2, c.getY(i) * 2, c.getZ(i) * 2], i * 3); g.setAttribute('color', new THREE.BufferAttribute(rgb, 3)); const m = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 144), o = new THREE.Object3D(); for (let i = 0; i < 144; i++) { o.position.set((age - 2) * 3 + (i % 12) * 0.2 + 0.4, 0, 3 + Math.floor(i / 12) * 0.2); o.rotation.y = i * 2.4; o.updateMatrix(); m.setMatrixAt(i, o.matrix) } m.receiveShadow = m.castShadow = true; scene.add(m) })
  const away = number('away', 0), eye = list('cam') ?? [0, away ? 1.7 : 14, away || Math.max(24, half * 1.15)], to = list('to') ?? [0, away ? 5.5 : 4, 0]
  const camera = new THREE.PerspectiveCamera(number('fov', 50), innerWidth / innerHeight, 0.2, 6000); camera.position.set(eye[0], eye[1], eye[2]); camera.lookAt(to[0], to[1], to[2])
  sun.position.copy(look.sun.value).multiplyScalar(400); let last = performance.now(), shown = 0; const local = new THREE.Vector3()
  renderer.setAnimationLoop((t) => { look.time.value += Math.min(0.1, (t - last) / 1000); last = t; drawn.update!(local.copy(camera.position).addScalar(0).add(new THREE.Vector3(zero, 0, zero))); renderer.render(scene, camera); if (++shown === 40) document.documentElement.dataset.ready = '1' })
  Object.assign(window, { trial: { scene, camera, renderer, look }, numbers: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }) })
}

/** #tour=lat,lon,cam x,y,z,to x,y,z;...: several places one after another, side by side in one picture, with their numbers. Saves starting the browser for each. window.toured tells when it is done. */
async function tour() {
  const shots: HTMLElement[] = [], numbers: object[] = [], w = window as unknown as { numbers: () => object; trial: { renderer: THREE.WebGLRenderer } }
  for (const s of decodeURI(/tour=([^&]+)/.exec(hash)![1]).split(';')) {
    const [lat, lon, ...c] = s.split(',').map(Number); history.replaceState(null, '', `#at=${lat},${lon}&cam=${c.slice(0, 3)}&to=${c.slice(3, 6)}`); await land()
    const frames = (n: number) => new Promise<number>((done) => { const a = performance.now(); let k = 0; const go = () => (++k > n ? done((performance.now() - a) / n) : requestAnimationFrame(go)); go() })
    await frames(50); const ms = await frames(40), n = w.numbers(), r = w.trial.renderer, img = new Image(); r.render((w.trial as unknown as { scene: THREE.Scene }).scene, (w.trial as unknown as { camera: THREE.Camera }).camera); img.src = r.domElement.toDataURL('image/jpeg', 0.9)
    numbers.push({ at: `${lat},${lon}`, frameMs: +ms.toFixed(1), ...n }); r.setAnimationLoop(null); r.domElement.remove(); r.dispose(); r.forceContextLoss(); shots.push(img)
  }
  const cols = Math.ceil(Math.sqrt(shots.length)); document.body.style.cssText = `margin:0;display:grid;grid-template-columns:repeat(${cols},1fr)`; for (const i of shots) { i.style.width = '100%'; document.body.append(i) }
  Object.assign(window, { toured: true }); w.numbers = () => ({}); for (const n of numbers) console.log(JSON.stringify(n))
}

async function land() {
  const { openTrial } = await import('./ground'), { build } = await import('../src/plants/plants.build'), { createGrass } = await import('../src/plants/grass'), { Vector3 } = THREE
  const t = await openTrial({ around: number('around', 1) }), local = new Vector3(), times: number[] = []; let plants = 0, tea = 0
  const all = t.pieces.map((p) => { const a = performance.now(), { data, count } = build(p.pack, t.ground.frame.side); times.push(performance.now() - a); plants += count; tea += data.tea.more.length / 4; const d = draw(data, t.look); for (const b of d.blocks) if (b) { b.position.set(p.x, 0, p.z); t.scene.add(b) } return { p, d } })
  const grass = createGrass({ scene: t.scene, look: t.look, ground: t.ground }), person = new Vector3(); let cost = 0, frames = 0
  t.renderer.shadowMap.type = THREE.PCFShadowMap
  if (location.hash.includes('wave')) t.look.made.plants.value = 0
  t.run((dt) => {
    if (location.hash.includes('wave')) t.look.made.plants.value += dt * 60
    if (hash.includes('go')) { t.camera.position.x += dt * 5 }
    const a = performance.now(); for (const { p, d } of all) d.update?.(local.set(t.camera.position.x - p.x, t.camera.position.y, t.camera.position.z - p.z))
    person.copy(t.camera.position); person.y = t.ground.height(person.x, person.z) ?? person.y; grass.update(t.camera, person, dt); cost += performance.now() - a; frames++
  })
  // what the plants cost by themselves, without the ground of this trial
  const alone = () => { const ground = t.scene.children.filter((o) => (o as THREE.Mesh).isMesh && !((o as THREE.Mesh).geometry as THREE.InstancedBufferGeometry).isInstancedBufferGeometry), shown = ground.map((g) => g.visible), auto = t.renderer.shadowMap.autoUpdate; for (const g of ground) g.visible = false; t.renderer.shadowMap.autoUpdate = false; t.renderer.render(t.scene, t.camera); const { calls, triangles } = t.renderer.info.render; t.renderer.shadowMap.autoUpdate = auto; t.renderer.shadowMap.needsUpdate = true; t.renderer.render(t.scene, t.camera); const all = t.renderer.info.render, out = { plantCalls: calls, plantTriangles: triangles, shadowCalls: all.calls - calls, shadowTriangles: all.triangles - triangles }; ground.forEach((g, i) => (g.visible = shown[i])); return { ...out, all: parts() } }
  // ... and which of them, counted without what the camera leaves out
  const parts = () => { const sum: Record<string, number> = {}; t.scene.traverseVisible((o) => { const g = (o as THREE.Mesh).geometry as THREE.InstancedBufferGeometry | undefined; if (!g?.index) return; const a = g.attributes, k = a.aSpot ? 'grass' : a.aForm ? 'far' : a.aField ? 'rice' : a.aPlace ? ((o as THREE.Mesh).frustumCulled ? 'teaBody' : 'near') : ''; if (k) sum[k] = (sum[k] ?? 0) + (g.index.count / 3) * (g.isInstancedBufferGeometry ? g.instanceCount : 1) }); return sum }
  const before = (window as unknown as { numbers: () => object }).numbers; Object.assign(window, { numbers: () => ({ ...before(), ...alone(), plants, tea, buildMs: times.map(Math.round).join(), updateMs: +(cost / frames).toFixed(2) }) })
}
