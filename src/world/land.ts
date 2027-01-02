/** The land around the person: it asks for what is needed, puts it into the scene bit by bit, and takes away what lies behind. See stream.ts for what is needed, land.worker.ts for the building. */
import { BufferAttribute, BufferGeometry, DataTexture, DynamicDrawUsage, Group, LinearFilter, LinearMipmapLinearFilter, Mesh, RedFormat, SRGBColorSpace, Sphere, Vector3, type Material, type Object3D, type Scene } from 'three'
import { heightIn, readPack } from '../data/pack'
import { browserStore, Kept } from '../data/squares'
import { groundMaterial } from '../ground/material'
import { SETTINGS } from '../settings'
import { AMOUNTS } from '../visit/device'
import { drawers } from './drawers'
import type { Commons } from '../commons/live'
import type { Taken } from '../commons/taken'
import type { RoadSurface } from '../person/surface'
import { cornerOf, frameAt, toMetres, type Place } from './geo'
import type { Counts, FromWorker, GroundDone, ThingsDone, ToWorker } from './land.worker'
import { inBare } from './bare'
import { MADE, type Drawn, type Ground, type Look, type Piece, type Trunk } from './parts'
import { blockIndex, blockUv, BLOCKS, FAR_INDEX, farIndex, farParts, farUv, heightOnMiddle, MIDDLE, NEAR, seam, type Levels, type Shape } from './shapes'
import { FAR, farKey, squareKey, Stream, type Detail, type Job } from './stream'

export interface Walk { x: number; z: number; dirX: number; dirZ: number; speed: number }
export interface Progress { asked: number; here: number; of: number; counts: { roads: number; houses: number; waters: number; plants: number; [name: string]: number }; failed: number; waiting: number; offline: boolean }
export interface Land extends Ground {
  /** Called in each frame before it is drawn. `at` is the person in metres near zero, `dirX`, `dirZ` where they go. */
  update: (at: Walk, dt: number, camera: Vector3) => void
  progress: () => Progress
  /** The ground of the square under the person is there. */
  ready: () => boolean
  /** All nine near squares are there with everything on them, or will not come. */
  nearReady: () => boolean
  numbers: () => Record<string, number | string>
  /** One simple sentence when something is wrong. */
  message: () => string | null
  /** What the builder `name` made for a near square. */
  data: (tile: { x: number; y: number }, name: string) => unknown
  dispose: () => void
}
/** A square, or a piece of far land, that is drawn or is about to be. */
interface Spot {
  key: string; far: boolean; x: number; y: number; detail: Detail; group: Group; meshes: Mesh<BufferGeometry, Material>[]; material: Material; levels: Levels | null; picture: DataTexture | null; cover: DataTexture | null
  piece: Piece | null; heights: Float32Array | null; version: number; counts: Counts; drawn: Drawn[]; /** Blocks of things that still have to go into the scene, one in each frame. */ waits: Object3D[][]; things: Record<string, unknown> | null; melt: Melt | null; shown: boolean
  /** The same square in a few calls, and whether it is drawn now in place of all its blocks. */ plain: { group: Group; ground: Mesh<BufferGeometry, Material>; on: boolean } | null
}
/** From the old land to the better one. Only the blocks that differ. */
interface Melt { t: number; heights: Float32Array; blocks: { mesh: Mesh<BufferGeometry>; from: Float32Array[]; to: Float32Array[] }[]; picture: { from: Uint8Array[]; to: Uint8Array[] } | null; step: number }

const S = SETTINGS.land
/** Blocks that are handed to the graphics card in one frame, before anybody sees them. */
const HANDED = 6
/** Metres from the camera beyond which a near square is drawn in its plain form. On a computer never. */
const PLAIN = AMOUNTS.plain, LEAN = PLAIN < Infinity
/** The graphics card has the numbers now. On a phone they are not kept twice, only the first point: it says where the block lies. */
function handed(this: BufferAttribute) { this.array = this.array.slice(0, 3) }
const soft = (t: number) => t * t * (3 - 2 * t)

export function createLand({ scene, look, place, server = '', commons, makeWorker = () => new Worker(new URL('./land.worker.ts', import.meta.url), { type: 'module' }) }: { scene: Scene; look: Look; place: Place; server?: string; /** What people changed in the game itself. The first squares wait for it, or they would be made twice. */ commons?: Commons; makeWorker?: () => Worker }): Land {
  const frame = frameAt(place), side = frame.side, begin = toMetres(frame, place), at: Walk = { ...begin, dirX: 0, dirZ: -1, speed: 0 }
  const stream = new Stream({ near: S.near, middle: S.middle, far: S.far / side, margin: S.margin, asks: S.asks }), kept = new Kept(browserStore(), S.kept * 1e6), workers = [makeWorker(), makeWorker()]
  const spots = new Map<string, Spot>(), coming = new Map<string, Spot>(), jobs = new Map<number, Job & { worker: Worker; done?: Spot; /** Only what stands on it is made anew. */ again?: boolean; /** Something changed while it was made, so it is made once more. */ old?: boolean }>(), byKey = new Map<string, number>()
  /** Squares on which everything has to be made anew. */
  const redo = new Set<string>(); let begun = !commons
  /** Versions that the server called the newest in this visit. */
  const sure = new Map<string, number>()
  const onPieces = new Set<() => void>(), onShift = new Set<(x: number, z: number) => void>()
  const near = new Group(), away = new Group(); scene.add(near, away)
  // Middle and far land have their own haze: while the land is made in front of the visitor they are not there, and then they come out of it.
  const veil = { ...look, hazeFrom: { value: look.hazeFrom.value }, hazeTo: { value: look.hazeTo.value } }; let clear = 0
  // These are the same for all squares, so the graphics card has them once.
  const index = { near: new BufferAttribute(blockIndex(NEAR), 1), middle: new BufferAttribute(blockIndex(MIDDLE), 1) }, parts = farParts()
  const uv = { near: Array.from({ length: BLOCKS ** 2 }, (_, k) => new BufferAttribute(blockUv(NEAR, k % BLOCKS, Math.floor(k / BLOCKS), BLOCKS), 2)), middle: new BufferAttribute(blockUv(MIDDLE), 2), plain: new BufferAttribute(blockUv(NEAR), 2), far: new BufferAttribute(farUv(), 2) }
  let work: { key: string; run: () => void }[] = [], next = 1, looked = -1, saved = 0, asking = 0, news = -1, seen = 0, seenBefore = 0, gone = false, why = '', now = performance.now()
  const seams = new Set<string>(), holes = new Set<string>(), unasked = new Set<string>(), camera = new Vector3(), view = new Vector3(), stop = new AbortController()

  // ---- putting land into the scene ----
  function geometry(shape: Shape, detail: Detail | 'plain', k: number): BufferGeometry {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(shape.position, 3)); g.setAttribute('normal', new BufferAttribute(shape.normal, 3))
    g.setAttribute('uv', detail === 'near' ? uv.near[k] : uv[detail]); g.setIndex(detail === 'far' ? new BufferAttribute(new Uint16Array(FAR_INDEX), 1) : index[detail === 'plain' ? 'near' : detail])
    if (LEAN && (detail === 'near' || detail === 'plain')) for (const name of ['position', 'normal']) (g.getAttribute(name) as BufferAttribute).onUpload(handed)
    const wide = detail === 'far' ? side * FAR : detail === 'near' ? side / BLOCKS : side, c = detail === 'near' ? [k % BLOCKS, Math.floor(k / BLOCKS)] : [0, 0]
    g.boundingSphere = new Sphere(new Vector3((c[0] + 0.5) * wide, (shape.low + shape.high) / 2, (c[1] + 0.5) * wide), Math.hypot(wide * Math.SQRT1_2, (shape.high - shape.low) / 2))
    return g
  }
  /** Leaves out of a piece of far land the squares where nearer land is drawn. */
  function hole(s: Spot) {
    const g = s.meshes[0].geometry, i = g.index!, n = farIndex(parts, (c, r) => spots.has(squareKey(s.x * FAR + c, s.y * FAR + r)), i.array as Uint16Array)
    i.clearUpdateRanges(); i.addUpdateRange(0, n); i.needsUpdate = true; g.setDrawRange(0, n); s.meshes[0].visible = n > 0
  }
  const cut = (x: number, y: number) => holes.add(farKey(Math.floor(x / FAR), Math.floor(y / FAR)))
  function texture(levels: Levels): DataTexture {
    const t = new DataTexture(levels.data[0] as Uint8Array<ArrayBuffer>, levels.width[0], levels.width[0])
    t.mipmaps = levels.data.map((data, k) => ({ data: data as Uint8Array<ArrayBuffer>, width: levels.width[k], height: levels.width[k] }))
    t.colorSpace = SRGBColorSpace; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.anisotropy = AMOUNTS.slant; t.needsUpdate = true; return t
  }
  const neighbours = (s: { far: boolean; x: number; y: number }) => (dx: number, dy: number) => (spots.get((s.far ? farKey : squareKey)(s.x + dx, s.y + dy)))?.levels ?? null
  function make(job: Job, r: GroundDone): Spot {
    const { key, far, x, y, detail } = job, group = new Group(), picture = r.levels && texture(r.levels), old = spots.get(key), wide = far ? side * FAR : side
    let cover: DataTexture | null = null; if (r.cover) { cover = new DataTexture(r.cover.cells as Uint8Array<ArrayBuffer>, r.cover.n, r.cover.n, RedFormat); cover.needsUpdate = true }
    const material = groundMaterial({ picture, cover, side: wide, detail, ...(detail === 'near' && { tile: { x, y } }) }, detail === 'near' ? look : veil)
    const meshes = r.shapes.map((shape, k) => { const m = new Mesh(geometry(shape, detail, k), material); m.receiveShadow = !far; m.onBeforeRender = () => { seen++ }; group.add(m); return m })
    const pack = r.bytes ? readPack(r.bytes) : null, heights = r.heights ?? null
    const spot: Spot = {
      key, far, x, y, detail, group, meshes, material, levels: r.levels, picture, cover, heights, version: r.version, counts: r.counts, drawn: [], waits: [], things: null, melt: null, shown: false, plain: null,
      piece: pack && heights ? { tile: { x, y }, version: r.version, pack: { ...pack, heights: () => heights }, x: 0, z: 0 } : null,
    }
    if (r.plain) { const ground = new Mesh(geometry(r.plain, 'plain', 0), material), p = new Group(); ground.receiveShadow = true; ground.onBeforeRender = () => { seen++ }; p.add(ground); p.visible = false; group.add(p); spot.plain = { group: p, ground, on: false } }
    if (r.levels) seam(r.levels, neighbours(spot))
    if (old?.heights && heights && old.version !== r.version) spot.melt = meltFrom(old, spot)
    put(spot); return spot
  }
  /** Where a square lies now. It changes when the zero point moves. */
  function put(s: Spot) { const c = cornerOf(frame, s.far ? { x: s.x * FAR, y: s.y * FAR } : s); s.group.position.set(c.x, 0, c.z); if (s.piece) { s.piece.x = c.x; s.piece.z = c.z } }
  /** It is on the graphics card: now it takes the place of the old one, within one frame, so there is never a hole. */
  function show(s: Spot) {
    const old = spots.get(s.key); spots.set(s.key, s); coming.delete(s.key); s.shown = true
    if (s.detail !== 'near') away.add(s.group); else for (const m of s.meshes) { m.geometry.setDrawRange(0, Infinity); m.frustumCulled = true }
    if (old) {
      // The houses stay until the new ones are built.
      plainly(old, false); if (old.plain && s.plain) join(s.plain.group, old.plain.group.children.filter((c) => c !== old.plain!.ground))
      if (old.piece && s.piece) { s.drawn = old.drawn; s.things = old.things; s.waits = old.waits; join(s.group, things(old)); old.drawn = [] }
      free(old)
    } else if (s.far) holes.add(s.key); else cut(s.x, s.y)
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) seams.add((s.far ? farKey : squareKey)(s.x + dx, s.y + dy))
    if (s.piece || old?.piece) for (const call of onPieces) call()
  }
  /** The shared parts stay for the others, unless all goes. */
  function free(s: Spot, all = false) {
    s.group.removeFromParent(); for (const d of s.drawn) d.dispose()
    for (const m of s.plain ? [...s.meshes, s.plain.ground] : s.meshes) { if (!all) { if (!s.far) m.geometry.setIndex(null); m.geometry.deleteAttribute('uv') } m.geometry.dispose() }
    s.material.dispose(); s.picture?.dispose(); s.cover?.dispose()
  }
  function remove(key: string) {
    work = work.filter((w) => w.key !== key); seams.delete(key); unasked.delete(key)
    const c = coming.get(key); if (c) { coming.delete(key); free(c) }
    const s = spots.get(key); if (!s) return
    spots.delete(key); if (!s.far) cut(s.x, s.y)
    free(s); if (s.piece) for (const call of onPieces) call()
  }
  /** One after the other: a list can be empty, and an add() with nothing is a mistake for three.js. */
  const join = (group: Group, list: Object3D[]) => { for (const o of list) group.add(o) }
  const things = (s: Spot): Object3D[] => s.group.children.filter((c) => !(s.meshes as Object3D[]).includes(c) && c !== s.plain?.group)
  /** Changes between all blocks of a near square and its plain form. */
  function plainly(s: Spot, on: boolean) {
    const p = s.plain; if (!p || p.on === on) return
    p.on = p.group.visible = on; for (const m of s.meshes) m.visible = !on; for (const d of s.drawn) if (d.plain !== undefined) for (const b of d.blocks) if (b) b.visible = !on
  }
  function dress(s: Spot, r: ThingsDone) {
    // On better land they stand there at once: they were there before.
    plainly(s, false); const before = s.drawn.length > 0; if (before) { s.group.remove(...things(s)); s.plain?.group.remove(...s.plain.group.children.filter((c) => c !== s.plain!.ground)) }
    for (const d of s.drawn) d.dispose()
    s.drawn = []; s.waits = []; s.things = r.things; Object.assign(s.counts, r.counts)
    for (const [name, data] of Object.entries(r.things)) {
      const draw = drawers[name]; if (!draw) continue
      try { const d = draw(data, s.piece ? look : veil); const blocks = d.blocks.filter((b) => b !== null), simple = name === 'middle' && s.plain; if (d.plain) s.plain?.group.add(d.plain)
        // The simple houses of the farther squares also serve a near one that is far away.
        if (simple) { join(s.plain!.group, blocks); s.drawn.push({ ...d, blocks: [] }); d.born.value = 1; continue }
        d.born.value = before ? 1 : 0; s.drawn.push(d); if (before) join(s.group, blocks); else s.waits.push(blocks) } catch (e) { console.error(`${name} on square ${s.x}/${s.y}:`, e) }
    }
    // Now there are trunks: the physics looks again.
    if (s.shown && s.piece) for (const call of onPieces) call()
  }

  // ---- better land ----
  function meltFrom(old: Spot, s: Spot): Melt {
    const blocks: Melt['blocks'] = []
    s.meshes.forEach((mesh, k) => {
      const names = ['position', 'normal'], to = names.map((n) => mesh.geometry.getAttribute(n).array as Float32Array), from = names.map((n) => (old.meshes[k].geometry.getAttribute(n).array as Float32Array).slice())
      // On a phone only the card still has the old numbers: there the better land takes its place at once.
      if (from[0].length !== to[0].length || from[0].every((v, i) => v === to[0][i])) return
      blocks.push({ mesh, from, to: to.map((a) => a.slice()) }); to.forEach((a, i) => { a.set(from[i]); (mesh.geometry.getAttribute(names[i]) as BufferAttribute).setUsage(DynamicDrawUsage) })
    })
    let picture: Melt['picture'] = null
    if (old.levels && s.levels) {
      // The old picture can be coarser: each point of the new one takes the point that lies there.
      const from = s.levels.data.map((d, k) => { const w = s.levels!.width[k], o = Math.max(0, old.levels!.width.findIndex((v) => v <= w)), n = old.levels!.width[o], a = old.levels!.data[o], out = new Uint8Array(d.length); for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { const p = (Math.floor((j * n) / w) * n + Math.floor((i * n) / w)) * 4, q = (j * w + i) * 4; out[q] = a[p]; out[q + 1] = a[p + 1]; out[q + 2] = a[p + 2]; out[q + 3] = 255 } return out })
      picture = { from, to: s.levels.data.map((d) => d.slice()) }; s.levels.data.forEach((d, k) => d.set(from[k]))
    }
    return { t: 0, heights: old.melt ? s.heights! : old.heights!, blocks, picture, step: 0 }
  }
  function melting(s: Spot, m: Melt, dt: number) {
    m.t = Math.min(1, m.t + dt / S.melt); const k = soft(m.t)
    for (const b of m.blocks) ['position', 'normal'].forEach((name, i) => { const a = b.mesh.geometry.getAttribute(name) as BufferAttribute, to = b.to[i], from = b.from[i], out = a.array; for (let q = 0; q < out.length; q++) out[q] = from[q] + (to[q] - from[q]) * k; a.needsUpdate = true })
    // Colours change slowly, so every fourth frame is enough.
    if (m.picture && (m.t === 1 || m.step++ % 4 === 0)) { const { from, to } = m.picture; s.levels!.data.forEach((d, l) => { const a = from[l], b = to[l]; for (let q = 0; q < d.length; q++) d[q] = a[q] + (b[q] - a[q]) * k }); s.picture!.needsUpdate = true }
    if (m.t === 1) { s.melt = null; seams.add(s.key) }
  }

  // ---- talking with the workers ----
  function hear({ data: r }: MessageEvent<FromWorker>) {
    const job = jobs.get(r.id); if (!job) return
    if (job.again && r.is !== 'things') { jobs.delete(r.id); return }
    if (r.is === 'things') { jobs.delete(r.id); if (r.faults.length) console.warn(`Square ${job.x}/${job.y}: ${r.faults.join('; ')}`); work.push({ key: job.key, run: () => { const s = job.done; if (s && (spots.get(s.key) === s || coming.get(s.key) === s)) dress(s, r); if (job.old) redo.add(job.key) } }); return }
    if (byKey.get(job.key) === r.id) byKey.delete(job.key)
    if (r.is === 'failed') { jobs.delete(r.id); why = r.why; stream.failed(job.key, r.how, performance.now(), r.pause); return }
    if (job.far) jobs.delete(r.id)
    if (r.faults.length) console.warn(`Square ${job.x}/${job.y}: ${r.faults.join('; ')}`)
    if (!job.far) { const k = `${job.x}/${job.y}`; kept.used(name(job.x, job.y), r.size, Date.now()); if (r.asked) { sure.set(k, r.version); heard() } else { if (r.silent) stream.silence(performance.now()); if (!sure.has(k)) unasked.add(job.key) } }
    work.push({ key: job.key, run: () => {
      if (!stream.wants(job.key)) { jobs.delete(r.id); return }
      // The browser had kept just this land, and now the server says that it is still the newest: what stands there stays. Made anew, all of it would be on the card twice for a moment.
      const is = spots.get(job.key); if (!job.far && r.asked && is && is.detail === job.detail && is.version === r.version) { jobs.get(r.id)?.worker.postMessage({ stop: r.id } satisfies ToWorker); jobs.delete(r.id); stream.done(job.key, job.detail, r.version, performance.now()); return }
      const s = make(job, r); job.done = s; const c = coming.get(s.key); if (c) free(c)
      coming.set(s.key, s)
      if (s.detail === 'near') { for (const m of s.meshes) { m.visible = false; m.geometry.setDrawRange(0, 0); m.frustumCulled = false } near.add(s.group) } else settle(s)
    } })
  }
  /** The server is there. Far land says nothing about that, for the browser keeps it. */
  function heard() { stream.heard(); for (const k of unasked) stream.doubt(k); unasked.clear() }
  const settle = (s: Spot) => { show(s); stream.done(s.key, s.detail, s.version, performance.now()) }
  /** The Earth goes round: beyond the last tile comes the first. */
  const name = (x: number, y: number) => `${((x % 32768) + 32768) % 32768}/${y}`
  const has = (x: number, y: number) => kept.has(name(x, y))
  const order = (job: Omit<Job, 'key'>) => { const n = job.far ? 32768 / FAR : 32768; return { far: job.far, x: ((job.x % n) + n) % n, y: job.y, near: job.detail === 'near', side, server, sure: sure.has(`${job.x}/${job.y}`) || (stream.quiet() && has(job.x, job.y)), zoom: S.farZoom, asks: S.asks / 2, plain: LEAN } }
  function send(job: Job) {
    const id = next++, worker = workers[job.far ? 1 : (job.x + job.y) & 1]
    jobs.set(id, { ...job, worker }); byKey.set(job.key, id); worker.postMessage({ ...order(job), id } satisfies ToWorker)
  }
  function wanted() {
    for (const g of stream.look(frame.zero.x + at.x / side, frame.zero.y + at.z / side, at.dirX, at.dirZ, at.speed)) {
      const id = byKey.get(g.key); if (id !== undefined) { byKey.delete(g.key); jobs.get(id)?.worker.postMessage({ stop: id } satisfies ToWorker); jobs.delete(id) }
      for (const [k, j] of jobs) if (j.key === g.key) { j.worker.postMessage({ stop: k } satisfies ToWorker); jobs.delete(k) }
      remove(g.key)
    }
    if (!begun) return
    for (let j = stream.next(now, has); j; j = stream.next(now, has)) send(j)
    // The nearest first, and only two at a time: new land is more urgent.
    for (let free = 2 - [...jobs.values()].filter((j) => j.again).length; redo.size && free > 0; free--) {
      let best: Spot | null = null, least = Infinity; for (const key of redo) { const s = spots.get(key); if (!s?.things) { redo.delete(key); continue } const d = Math.hypot(s.group.position.x + side / 2 - at.x, s.group.position.z + side / 2 - at.z); if (d < least) { least = d; best = s } }
      if (!best) break; redo.delete(best.key)
      const id = next++, worker = workers[(best.x + best.y) & 1]; jobs.set(id, { key: best.key, far: false, x: best.x, y: best.y, detail: best.detail, worker, done: best, again: true })
      worker.postMessage({ ...order(best), id, sure: true, only: true } satisfies ToWorker)
    }
  }
  const tell = (all: Taken) => { for (const w of workers) w.postMessage({ commons: all } satisfies ToWorker) }
  function renew(what: { plants: boolean; styles: boolean }) { for (const s of [...spots.values(), ...coming.values()]) if (!s.far && (what.styles || s.detail === 'near')) redo.add(s.key); for (const j of jobs.values()) if (!j.far) j.old = true }
  /** What got better on the server since the last question. */
  async function askNews() {
    asking = now
    try {
      const r = await fetch(`${server}/api/changes?since=${news < 0 ? 1e15 : news}`, { signal: stop.signal }); if (!r.ok) return
      const told = await r.json() as { now: number; squares: [number, number, number][] }
      news = told.now
      for (const [x, y, version] of told.squares) if ((sure.get(`${x}/${y}`) ?? version) < version) { sure.delete(`${x}/${y}`); stream.better(x, y, version) }
    } catch { /* the next question comes soon */ }
  }

  // ---- in each frame ----
  function shift() {
    const [i, j] = [Math.round(at.x / side), Math.round(at.z / side)], x = -i * side, z = -j * side
    frame.zero = { x: frame.zero.x + i, y: frame.zero.y + j }; at.x += x; at.z += z
    for (const s of spots.values()) put(s); for (const s of coming.values()) put(s)
    look.from.value.x += x; look.from.value.y += z; for (const call of onShift) call(x, z)
  }
  function update(to: Walk, dt: number, eye: Vector3) {
    if (gone) return
    now = performance.now(); Object.assign(at, to); seenBefore = seen; seen = 0
    view.copy(eye)
    if (Math.max(Math.abs(at.x), Math.abs(at.z)) > S.zero) {
      const { x, z } = at; shift()
      // Whoever holds the camera may move it with the listeners or only later in this frame. Plants choose their detail by it, so it has to be right now, or they all change for one frame.
      if (eye.x === view.x && eye.z === view.z) { view.x += at.x - x; view.z += at.z - z } else view.copy(eye)
    }
    if (now - looked > 100) { looked = now; wanted() }
    // At most so many milliseconds, but always one thing, or a slow computer would never get on.
    while (work.length) { work.shift()!.run(); if (performance.now() - now > S.slice) break }
    let hand = HANDED
    for (const s of coming.values()) {
      const m = s.meshes.filter((q) => !q.visible); if (!m.length) { settle(s); break }
      for (const q of m.slice(0, hand)) q.visible = true
      if ((hand -= m.length) <= 0) break
    }
    if (performance.now() - now < S.slice) for (const key of seams) { const s = spots.get(key); if (s?.melt) continue; seams.delete(key); if (s?.levels) { seam(s.levels, neighbours(s)); s.picture!.needsUpdate = true; break } }
    const made = look.made.heights.value >= MADE
    away.visible = made; clear = made ? (away.children.length ? Math.min(1, clear + dt / 2.5) : clear) : 0
    veil.hazeTo.value = side * 1.3 + (look.hazeTo.value - side * 1.3) * soft(clear); veil.hazeFrom.value = Math.min(look.hazeFrom.value, look.hazeFrom.value * soft(clear))
    for (const key of holes) { const s = spots.get(key); if (s) hole(s) } holes.clear()
    for (const s of spots.values()) {
      if (s.melt) melting(s, s.melt, dt)
      const w = s.waits[0], b = w?.shift(); if (b) s.group.add(b); else if (w) s.waits.shift()
      if (s.drawn.length) { camera.set(view.x - s.group.position.x, view.y, view.z - s.group.position.z); for (const d of s.drawn) { if (d.born.value < 1) d.born.value = Math.min(1, d.born.value + dt / S.grow); d.update?.(camera) } }
    }
    // A near square that is far away needs not all its parts. A little later back than there, so that it does not change to and fro.
    if (LEAN) for (const s of spots.values()) if (s.plain) {
      const x = s.group.position.x - view.x, z = s.group.position.z - view.z, d = Math.hypot(Math.max(x, 0, -x - side), Math.max(z, 0, -z - side))
      plainly(s, made && !s.melt && !!s.things && !s.waits.length && s.drawn.every((o) => o.born.value >= 1) && d > PLAIN * (s.plain.on ? 0.9 : 1))
    }
    if (now - asking > S.news * 1000) void askNews()
    if (now - saved > 5000) { saved = now; void kept.save() }
  }
  function height(x: number, z: number): number | null {
    const u = x / side, v = z / side, i = Math.floor(u), j = Math.floor(v), s = spots.get(squareKey(frame.zero.x + i, frame.zero.y + j)); if (!s) return null
    if (!s.piece) return heightOnMiddle(s.meshes[0].geometry.getAttribute('position').array as Float32Array, u - i, v - j)
    const h = heightIn(s.heights!, s.piece.pack.n, u - i, v - j); return s.melt ? h + (heightIn(s.melt.heights, s.piece.pack.n, u - i, v - j) - h) * (1 - soft(s.melt.t)) : h
  }
  const full = (key: string) => { const s = spots.get(key); return !!s?.piece && !!s.things }
  const under = () => stream.round()[Math.floor((2 * S.near + 1) ** 2 / 2)]
  const back = () => stream.wake(); addEventListener('online', back)
  for (const w of workers) { w.onmessage = hear; w.onerror = (e) => { why = e.message; console.error('land worker:', e.message) } }
  if (commons) { let over = false; const off = commons.onChange((c) => { tell(c.all); if (begun) renew(c) }); stop.signal.addEventListener('abort', () => { over = true; off(); commons.dispose() }); tell(commons.all); void commons.first.then(() => { if (over) return; begun = true; looked = -1 }) }
  void kept.load(); wanted(); void askNews()
  return {
    frame, height, update,
    pieces: () => [...spots.values()].flatMap((s) => s.piece ?? []),
    onPieces: (call) => { onPieces.add(call); return () => { onPieces.delete(call) } },
    onShift: (call) => { onShift.add(call); return () => { onShift.delete(call) } },
    ready: () => under().here,
    nearReady: () => stream.round().every((r) => r.failed || full(r.key)),
    progress() {
      const round = stream.round(), counts: Progress['counts'] = { roads: 0, houses: 0, waters: 0, plants: 0 }
      for (const r of round) for (const [k, n] of Object.entries((spots.get(r.key) ?? coming.get(r.key))?.counts ?? {})) counts[k] = (counts[k] ?? 0) + n
      return { asked: round.filter((r) => r.asked).length, here: round.filter((r) => full(r.key)).length, of: round.length, counts, failed: round.filter((r) => r.failed).length, waiting: stream.waiting(), offline: stream.offline() }
    },
    numbers() {
      const n = stream.count()
      return { 'land near': n.near, 'land middle': n.middle, 'land far': n.far, 'land missing': n.missing, 'land made anew': redo.size + [...jobs.values()].filter((j) => j.again).length, ...(commons && { 'made by people': `${commons.all.plants.length} plants, ${commons.all.styles.length} styles of houses` }), 'blocks drawn': `${seenBefore} of ${[...spots.values()].reduce((a, s) => a + s.meshes.length, 0)}`, 'land asked for': stream.waiting(), 'land kept MB': Math.round(kept.megabytes()), 'metres from zero': Math.round(Math.hypot(at.x, at.z)) }
    },
    message() {
      if (stream.offline()) return navigator.onLine ? 'The server for the land does not answer. New land comes by itself when it is back.' : 'There is no internet. New land comes by itself when it is back.'
      return under().failed ? why || 'There is no land here.' : null
    },
    trunks(x, z, r) {
      const out: Trunk[] = []
      for (const { piece: p, drawn } of spots.values()) {
        // Only squares that the circle touches.
        if (!p || Math.hypot(x - Math.min(Math.max(x, p.x), p.x + side), z - Math.min(Math.max(z, p.z), p.z + side)) > r) continue
        for (const d of drawn) for (const t of d.trunks?.(x - p.x, z - p.z, r) ?? []) if (!inBare(look.bare.value, t.x + p.x, t.z + p.z, 2.5)) out.push({ ...t, x: t.x + p.x, z: t.z + p.z })
      }
      return out
    },
    roads: (p) => (spots.get(squareKey(p.tile.x, p.tile.y))?.things?.surface as RoadSurface | undefined) ?? null,
    solids: (p) => { const t = spots.get(squareKey(p.tile.x, p.tile.y))?.things as Record<string, { solids?: Float32Array } | undefined> | null | undefined; return t ? [t.houses, t.roads].flatMap((d) => d?.solids ? [d.solids] : []) : null },
    data: (t, name) => spots.get(squareKey(t.x, t.y))?.things?.[name],
    dispose() {
      if (gone) return
      gone = true; stop.abort(); removeEventListener('online', back); for (const w of workers) w.terminate()
      for (const s of [...spots.values(), ...coming.values()]) free(s, true)
      spots.clear(); coming.clear(); work = []; jobs.clear(); onPieces.clear(); onShift.clear(); near.removeFromParent(); away.removeFromParent(); void kept.save()
    },
  }
}
