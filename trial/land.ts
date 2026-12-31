/** The land by itself, with simple light. #at=lat,lon and &cam=x,y,z&to=x,y,z in metres from the place, y above the ground. ?pretend: the server of tests/land.pretend.ts. ?posts: pretend things. ?magenta: holes glow. */
import * as THREE from 'three'
import { drawers } from '../src/world/drawers'
import { frameAt, placeFrom, toMetres } from '../src/world/geo'
import { createLand } from '../src/world/land'
import { makeLook } from '../src/world/look'
import type { Drawn } from '../src/world/parts'

const ask = new URLSearchParams(location.search), place = placeFrom(location.hash) ?? { lat: 10.77, lon: 76.74 }, look = makeLook(), at = toMetres(frameAt(place), place), server = ask.has('pretend') ? 'http://localhost:5291' : ''
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true }); renderer.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight); document.body.append(renderer.domElement)
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.5, 30_000); scene.background = ask.has('magenta') ? new THREE.Color('#ff00ff') : look.haze.value
const sun = new THREE.DirectionalLight('#fff2dc', 2.9); sun.position.copy(look.sun.value); scene.add(new THREE.HemisphereLight('#dfeaf5', '#7d8a5e', 1.5), sun)
if (ask.has('posts')) drawers.posts = (data: Float32Array): Drawn => {
  const shape = new THREE.BoxGeometry(1, 8, 1), paint = new THREE.MeshLambertMaterial({ color: '#d33' }), group = new THREE.InstancedMesh(shape, paint, data.length / 3), m = new THREE.Matrix4(), born = { value: 0 }
  for (let i = 0; i < data.length / 3; i++) group.setMatrixAt(i, m.makeTranslation(data[i * 3], data[i * 3 + 1] + 4, data[i * 3 + 2]))
  return { blocks: [group, ...Array<null>(15).fill(null)], born, dispose() { shape.dispose(); paint.dispose(); group.dispose() } }
}
for (const name of ask.get('without')?.split(',') ?? []) delete drawers[name]
const land = createLand({ scene, look, place, server, ...(ask.has('posts') ? { makeWorker: () => new Worker(new URL('../tests/land.fake.worker.ts', import.meta.url), { type: 'module' }) } : {}) })
const three = (key: string, or: number[]) => new THREE.Vector3(...((new RegExp(`${key}=(-?[\\d.]+),(-?[\\d.]+),(-?[\\d.]+)`).exec(location.hash)?.slice(1).map(Number) ?? or) as [number, number, number]))
/** The person, and where the camera is and looks from there. */
const walk = { x: at.x, z: at.z, dirX: 0, dirZ: -1, speed: 0 }, eye = three('cam', [0, 60, 160]), to = three('to', [0, 0, 0]); let ground = 0
land.onShift((x, z) => { walk.x += x; walk.z += z })
const times: number[] = []; let last = performance.now(), holes = 0, slowest = 0, readyAt = 0, nearAt = 0, allAt = 0, each: ((dt: number) => void) | null = null
const begin = last, loaded = () => +(performance.getEntriesByType('resource').reduce((a, r) => a + ((r as PerformanceResourceTiming).transferSize || 0), 0) / 1e6).toFixed(2)
function look_() { ground = land.height(walk.x, walk.z) ?? ground; camera.position.set(walk.x + eye.x, ground + eye.y, walk.z + eye.z); camera.lookAt(walk.x + to.x, ground + to.y, walk.z + to.z) }
const ready = () => { document.documentElement.dataset.ready = '1' }
function frame() {
  const t = performance.now(), dt = Math.min((t - last) / 1000, 0.1); times.push(t - last); last = t; each?.(dt); look_()
  const a = performance.now(); land.update(walk, dt, camera.position); slowest = Math.max(slowest, performance.now() - a); look_(); if (land.height(walk.x, walk.z) === null) holes++
  look.time.value += dt; renderer.render(scene, camera)
  if (!readyAt && land.ready()) readyAt = Math.round(t - begin); if (!nearAt && land.nearReady()) nearAt = Math.round(t - begin)
  if (!allAt && land.numbers()['land missing'] === 0) { allAt = Math.round(t - begin); setTimeout(ready, 3500) }
  // A new place takes the server a minute. The picture does not wait for all of it.
  if (nearAt && t - begin > 38_000) ready()
}
renderer.setAnimationLoop(frame)
const memory = () => ({ geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles })
const wait = (ms: number) => new Promise((go) => { setTimeout(go, ms) }), pixels = () => { const g = renderer.getContext(), w = g.drawingBufferWidth, h = g.drawingBufferHeight, p = new Uint8Array(w * h * 4); renderer.render(scene, camera); g.readPixels(0, 0, w, h, g.RGBA, g.UNSIGNED_BYTE, p); return p }
let result: Record<string, unknown> = {}
const trial = {
  land, scene, camera, renderer, walk, eye, to, look, memory, pixels, wait,
  /** Goes so many metres in a direction, at a speed, and tells what it cost. */
  async go(metres: number, speed: number, dirX = 1, dirZ = 0) {
    // The most of each in the 1,300 m after the first kilometre, and in the last 1,300 m: one square more or less is there from moment to moment.
    let done = 0; const first = { geometries: 0, textures: 0 }, end_ = { geometries: 0, textures: 0 }; Object.assign(walk, { dirX, dirZ, speed }); times.length = 0; holes = 0; slowest = 0
    await new Promise<void>((end) => { each = (dt) => { const d = Math.min(speed * dt, metres - done); walk.x += dirX * d; walk.z += dirZ * d; done += d; const into = done > metres - 1300 ? end_ : done > 1000 && done < 2300 ? first : null; if (into) { const m = memory(); into.geometries = Math.max(into.geometries, m.geometries); into.textures = Math.max(into.textures, m.textures) } if (done >= metres) end() } })
    each = null; walk.speed = 0; const sorted = times.slice(5).sort((a, b) => a - b)
    result = { metres: done, holes, first, last: end_, fps: Math.round(1000 * sorted.length / sorted.reduce((a, b) => a + b, 0)), longestMs: Math.round(sorted.at(-1)!), over20: sorted.filter((q) => q > 20).length, updateMs: +slowest.toFixed(1), numbers: land.numbers() }; return result
  },
  /** Takes all land away: what is left on the graphics card must be nothing. */
  async end() {
    const before = memory(), near = land.trunks?.(walk.x, walk.z, 60) ?? [], outside = near.filter((t) => Math.hypot(t.x - walk.x, t.z - walk.z) > 61).length, off = near.filter((t) => land.height(t.x, t.z) === null).length
    renderer.setAnimationLoop(null); land.dispose(); renderer.render(scene, camera); await wait(200); const m = memory(); result = { before, left: { geometries: m.geometries, textures: m.textures, children: scene.children.length }, trunks: { near: near.length, outside, off } }; return result
  },
  /** Every answer takes 1.5 s, and the person goes on at 60 m a second. */
  async slow() { await fetch(`${server}/set?slow=1500`); const r = await trial.go(3000, 60); await fetch(`${server}/set?slow=0`); return r },
  /** A second visit to the same place while the server is away: the squares that the browser kept must come. */
  async again() {
    await wait(5500); renderer.setAnimationLoop(null); land.dispose(); await fetch(`${server}/set?down=1`)
    const next = createLand({ scene, look, place, server }), t = performance.now(), me = { ...at, dirX: 0, dirZ: -1, speed: 0 }; let ground = 0, near = 0
    while (performance.now() - t < 25_000 && next.numbers()['land middle'] !== 72) { next.update(me, 0.016, camera.position); renderer.render(scene, camera); if (!ground && next.ready()) ground = Math.round(performance.now() - t); if (!near && next.nearReady() && next.progress().here === 9) near = Math.round(performance.now() - t); await wait(16) }
    const away = { ground, near, took: Math.round(performance.now() - t), message: next.message(), ...next.numbers() }; await fetch(`${server}/set?down=0`); result = { away }; next.dispose(); return result
  },
  /** Counts points of the picture that are magenta, that is, where nothing was drawn. */
  magenta() { const p = pixels(); let n = 0; for (let i = 0; i < p.length; i += 4) if (p[i] > 200 && p[i + 1] < 60 && p[i + 2] > 200) n++; result = { ...result, magenta: n }; return n },
  /** Stands in the middle of a square while the pretend server gets a better one: the ground must rise by 6 m, and softly. */
  async better() {
    const f = land.frame, x = (Math.floor(walk.x / f.side) + 0.5) * f.side, z = (Math.floor(walk.z / f.side) + 0.5) * f.side; walk.x = x; walk.z = z; await wait(1000)
    const from = land.height(x, z)!, heights: number[] = []; await fetch(`${server}/set?better=${f.zero.x + Math.floor(x / f.side)},${f.zero.y + Math.floor(z / f.side)}`)
    let jump = 0, old = from, began = 0; each = () => { const h = land.height(walk.x, walk.z)!; jump = Math.max(jump, Math.abs(h - old)); if (h !== old && !began) began = performance.now(); old = h; heights.push(h) }
    const t = performance.now(); while (Math.abs(old - from) < 5.9 && performance.now() - t < 40_000) await wait(50)
    await wait(600); each = null; result = { rose: old - from, jump, took: Math.round(performance.now() - began - 600), after: Math.round(began - t), version: land.pieces().find((p) => p.x <= x && p.x + f.side > x && p.z <= z && p.z + f.side > z)?.version }; return result
  },
  /** The server goes away, the person walks on, and it comes back. */
  async lost() {
    await fetch(`${server}/set?down=1`); each = (dt) => { walk.x += 150 * dt }; walk.speed = 150; walk.dirX = 1; walk.dirZ = 0; await wait(6000); const away = { message: land.message(), ...land.progress() }; await wait(26_000); const end = { ground: land.height(walk.x, walk.z), message: land.message() }; each = null; walk.speed = 0
    await fetch(`${server}/set?down=0`); const t = performance.now(); while (!land.nearReady() || land.progress().here < 9) { if (performance.now() - t > 20_000) break; await wait(50) }
    result = { away, end, backAfter: Math.round(performance.now() - t), messageNow: land.message(), here: land.progress().here }; return result
  },
  /** Crosses the line at which the zero point moves, with a step of nothing, and compares the picture before and after. */
  async zero() {
    let moved = 0; const end = land.onShift(() => { moved++ }), side = land.frame.side, far = Math.round((2000 - at.x) / side) * side; walk.x += far; await wait(12_000)
    const before = walk.x; renderer.setAnimationLoop(null); each = null
    // Just under the limit, then just over it: the same place to a millimetre.
    walk.x = 1999.9995; look_(); land.update(walk, 0, camera.position); look_(); const a = pixels(), m0 = moved; walk.x = 2000.0005; look_(); land.update(walk, 0, camera.position); look_(); const b = pixels(); let most = 0, other = 0
    for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - b[i]); if (d > most) most = d; if (d > 3) other++ }
    // Where it differs, shown over the page.
    const show = document.createElement('canvas'), w = show.width = renderer.domElement.width, h = show.height = renderer.domElement.height, pen = show.getContext('2d')!, d = pen.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = ((h - 1 - y) * w + x) * 4, q = (y * w + x) * 4; for (let c = 0; c < 3; c++) d.data[q + c] = Math.min(255, Math.abs(a[p + c] - b[p + c]) * 4); d.data[q + 3] = 255 } pen.putImageData(d, 0, 0); show.style.cssText = 'position:fixed;inset:0'; document.body.append(show)
    end(); renderer.setAnimationLoop(frame); result = { before, moved: moved - m0, most, other, of: a.length, x: walk.x }; return result
  },
}
Object.assign(window, { trial, numbers: () => ({ readyAt, nearAt, allAt, MB: loaded(), ...memory(), ...land.progress(), ...land.numbers(), message: land.message(), ...result }) })
