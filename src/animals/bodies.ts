/** All animals in one mesh, so that they are one draw call and one more for their shadows. The bodies are made in a worker, two for each kind: for near and for far. */
import { BatchedMesh, BufferAttribute, BufferGeometry, Matrix4, Sphere, Vector3, type DataTexture } from 'three'
import type { Look } from '../world/parts'
import type { Body } from './body'
import { coat, rows } from './coat'
import { SPECS, type Name } from './kinds'

export const NEAR_SIZE = 1.12, FAR_SIZE = 1.95
/** Room for four kinds. It grows when there are more. */
const ROOM = 26_000
export interface Bodies {
  mesh: BatchedMesh; table: DataTexture
  /** Asks for a kind. True when it can be shown. */
  want: (name: Name) => boolean
  /** Puts a kind into a slot, or takes it out. */
  set: (slot: number, name: Name | null, near?: boolean) => void
  place: (slot: number, m: Matrix4) => void
  triangles: () => number
  dispose: () => void
}
const geometryOf = (b: Body, h: number): BufferGeometry => {
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(b.position, 3)); g.setAttribute('normal', new BufferAttribute(b.normal, 4, true)); g.setAttribute('aPaint', new BufferAttribute(b.paint, 4, true)); g.setAttribute('aGrain', new BufferAttribute(b.grain, 2, true)); g.setAttribute('aBones', new BufferAttribute(b.bones, 4)); g.setAttribute('aWeights', new BufferAttribute(b.weights, 4, true)); g.setIndex(new BufferAttribute(b.index, 1))
  g.boundingSphere = new Sphere(new Vector3(0, 0.65 * h, 0), 1.55 * h); return g
}

export function createBodies(look: Look, slots: number, make?: (name: Name, size: number, done: (b: Body) => void) => void): Bodies {
  const table = rows(slots + 1), { near, depth } = coat(look, table), mesh = new BatchedMesh(slots + 1, ROOM, ROOM * 6, near); mesh.customDepthMaterial = depth; mesh.castShadow = mesh.receiveShadow = true; mesh.sortObjects = false; mesh.frustumCulled = false; mesh.name = 'animals'
  // One triangle without a size is always drawn: so the graphics card has everything ready before the first animal comes.
  const nothing = geometryOf({ position: new Float32Array(9), normal: new Int8Array(12), paint: new Uint8Array(12), grain: new Int16Array(6), bones: new Uint8Array(12), weights: new Uint8Array(12), index: new Uint16Array([0, 1, 2]), high: 0 }, 1); nothing.boundingSphere!.radius = 1e9
  const none = mesh.addGeometry(nothing), one = new Matrix4(), used: (number | null)[] = Array(slots).fill(null), has = new Map<Name, { near: number; far: number; count: [number, number] }>(), asked = new Map<Name, Partial<Record<'near' | 'far', Body>>>(), counts = new Map<number, number>()
  for (let i = 0; i <= slots; i++) { mesh.addInstance(none); mesh.setMatrixAt(i, one); mesh.setVisibleAt(i, i === slots) }
  let worker: Worker | null = null, vertices = 3, indices = 3
  const put = (name: Name, b: Body): number => {
    const v = b.position.length / 3, n = b.index.length
    if (vertices + v > mesh['_maxVertexCount' as never] || indices + n > mesh['_maxIndexCount' as never]) mesh.setGeometrySize(Math.ceil((vertices + v) * 1.5), Math.ceil((indices + n) * 1.5))
    vertices += v; indices += n; const id = mesh.addGeometry(geometryOf(b, SPECS[name].h)); counts.set(id, n / 3); return id
  }
  const came = (name: Name, size: number, b: Body) => { const a = asked.get(name); if (!a) return; a[size === FAR_SIZE ? 'far' : 'near'] = b; if (a.near && a.far) { const near_ = put(name, a.near), far = put(name, a.far); has.set(name, { near: near_, far, count: [a.near.index.length / 3, a.far.index.length / 3] }); asked.set(name, {}); if (worker && has.size === asked.size) { worker.terminate(); worker = null } } }
  return {
    mesh, table,
    want(name) {
      if (has.has(name)) return true
      if (!asked.has(name)) {
        asked.set(name, {}); const sizes = [NEAR_SIZE, FAR_SIZE]
        if (make) for (const s of sizes) make(name, s, (b) => came(name, s, b))
        else { worker ??= Object.assign(new Worker(new URL('./shape.worker.ts', import.meta.url), { type: 'module' }), { onmessage: (e: MessageEvent<{ name: Name; size: number; body: Body }>) => came(e.data.name, e.data.size, e.data.body) }); for (const size of sizes) worker.postMessage({ name, size }) }
      }
      return has.has(name)
    },
    set(slot, name, close = true) {
      const g = name ? has.get(name) : undefined, id = g ? (close ? g.near : g.far) : null; if (used[slot] === id) return
      if (id === null) mesh.setVisibleAt(slot, false); else { mesh.setGeometryIdAt(slot, id); mesh.setVisibleAt(slot, true) } used[slot] = id
    },
    place: (slot, m) => { mesh.setMatrixAt(slot, m) },
    triangles: () => used.reduce<number>((s, id) => s + (id === null ? 0 : counts.get(id)!), 0),
    dispose() { worker?.terminate(); worker = null; asked.clear(); mesh.removeFromParent(); mesh.dispose(); near.dispose(); depth.dispose(); table.dispose() },
  }
}
