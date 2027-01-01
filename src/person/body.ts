/** A body that a figure wears: the shape of a look, and the things that were built for it. It is made aside in a worker, so that nothing stops meanwhile. Several figures can wear the same one. */
import { BufferAttribute, BufferGeometry, MeshBasicMaterial, MeshStandardMaterial, type Material, type Mesh } from 'three'
import type { Dressed, Look } from './avatar'
import { JOINTS, KIND, type Shape } from './shape'

/** The height for which everything is calculated and built. */
export const TALL = 1.74
/** One kind of surface of what was built: 'body' is drawn with the material of the person. */
export interface Worn { geometry: BufferGeometry; material: Material | 'body' }
export interface Body { look: Look; /** Another colour for the top: the others are told apart by it. */ colour: string | null; geometry: BufferGeometry; /** Filled when it is ready. */ worn: Worn[]; ready: Promise<void>; dispose: () => void }

let worker: Worker | null = null, next = 0, idle: ReturnType<typeof setTimeout> | undefined
const waiting = new Map<number, (s: Shape) => void>()
/** One worker for all of them, one after the other. It goes when there was nothing to do for a while. */
export function shapeOf(look: Look, rough: number): Promise<Shape> {
  clearTimeout(idle); worker ??= Object.assign(new Worker(new URL('./shape.worker.ts', import.meta.url), { type: 'module' }), { onmessage: ({ data }: MessageEvent<{ id: number; shape: Shape }>) => { waiting.get(data.id)?.(data.shape); waiting.delete(data.id); if (!waiting.size) idle = setTimeout(() => { worker?.terminate(); worker = null }, 4000) } })
  return new Promise((done) => { const id = next++; waiting.set(id, done); worker!.postMessage({ id, look, rough }) })
}
export function fill(g: BufferGeometry, s: Shape): BufferGeometry { for (const [name, each] of [['position', 3], ['normal', 3], ['color', 3], ['skinIndex', 4], ['skinWeight', 4], ['stuff', 4]] as const) g.setAttribute(name, new BufferAttribute(s[name], each)); g.setIndex(new BufferAttribute(s.index, 1)); return g }

const SURFACES: Record<string, number> = { matte: KIND.matte, satin: KIND.satin, shiny: KIND.shiny, metal: KIND.metal }
/** What was built for the look: a GLB with one node for each bone. All that is firm becomes one skinned mesh, and what one sees through and what shines one more each. Each point belongs to the one bone of its node. */
async function open(file: ArrayBuffer): Promise<Worn[]> {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'), gltf = await new GLTFLoader().parseAsync(file, ''), parts = { body: [] as [Mesh, number, number][], glass: [] as [Mesh, number, number][], glow: [] as [Mesh, number, number][] }, signs: [Mesh, number][] = []
  const nodes = (gltf.parser.json as { nodes?: { name?: string }[] }).nodes ?? [], boneOf = (m: Mesh): number => { for (let p: Mesh['parent'] | Mesh = m; p; p = p.parent) { const i = gltf.parser.associations.get(p)?.nodes, b = JOINTS.findIndex((j) => j[0] === (i === undefined ? p!.name : nodes[i]?.name)); if (b >= 0) return b } return -1 }
  if (gltf.parser.json.materials?.some((m: { extras?: { sign?: unknown } }) => m.extras?.sign)) (await import('../assets/sign')).writeSigns(gltf.scene)
  gltf.scene.updateMatrixWorld(true); gltf.scene.traverse((o) => { const m = o as Mesh; if (!m.isMesh) return; const bone = boneOf(m), name = (m.material as Material).name.split(/[_.]/)[0]; if (bone < 0) return; if ((m.material as MeshStandardMaterial).map && (m.material as Material).userData.sign) { signs.push([m, bone]); return } (name === 'glass' || name === 'glow' ? parts[name] : parts.body).push([m, bone, SURFACES[name] ?? KIND.matte]) })
  const join = (list: [Mesh, number, number][]): BufferGeometry => {
    const count = list.reduce((s, [m]) => s + m.geometry.attributes.position.count, 0), position = new Float32Array(count * 3), normal = new Float32Array(count * 3), color = new Float32Array(count * 3).fill(1), stuff = new Uint8Array(count * 4), bones = new Uint16Array(count * 4), share = new Float32Array(count * 4), index: number[] = []; let at = 0
    for (const [m, bone, kind] of list) {
      const g = m.geometry.applyMatrix4(m.matrixWorld); if (!g.attributes.normal) g.computeVertexNormals(); const { position: p, normal: n, color: c } = g.attributes, tint = (m.material as MeshStandardMaterial).color?.toArray() ?? [1, 1, 1]
      for (let i = 0; i < p.count; i++) { const a = (at + i) * 3, b = (at + i) * 4; for (let k = 0; k < 3; k++) { position[a + k] = p.getComponent(i, k); normal[a + k] = n.getComponent(i, k); color[a + k] = (c ? c.getComponent(i, k) : 1) * tint[k] } bones[b] = bone; share[b] = 1; stuff[b] = kind; stuff[b + 1] = 255 }
      if (g.index) for (let i = 0; i < g.index.count; i++) index.push(at + g.index.getX(i)); else for (let i = 0; i < p.count; i++) index.push(at + i); at += p.count; g.dispose(); (m.material as Material).dispose()
    }
    return fill(new BufferGeometry(), { position, normal, color, stuff, skinIndex: bones, skinWeight: share, index: new Uint32Array(index) })
  }
  // What is written on a shirt stays a picture of its own. Clothes do not shine, unless the sign on them has a light.
  const written = signs.map(([m, bone]): Worn => { const old = m.material as MeshStandardMaterial, uv = m.geometry.attributes.uv.clone(), geometry = join([[m, bone, KIND.satin]]); geometry.setAttribute('uv', uv); return { geometry, material: new MeshStandardMaterial({ map: old.map, roughness: 0.7, emissive: '#ffffff', emissiveMap: old.map, emissiveIntensity: (old.userData.sign as { lit?: boolean }).lit ? 0.85 : 0.04 }) } })
  return [...written, ...(parts.body.length ? [{ geometry: join(parts.body), material: 'body' as const }] : []), ...(parts.glass.length ? [{ geometry: join(parts.glass), material: new MeshStandardMaterial({ vertexColors: true, roughness: 0.06, transparent: true, opacity: 0.38, depthWrite: false }) }] : []), ...(parts.glow.length ? [{ geometry: join(parts.glow), material: new MeshBasicMaterial({ vertexColors: true }) }] : [])]
}

/** `rough`: how wide the net is, 1 is the finest. What was built and cannot be read is left out: then one sees the look alone. */
export function createBody({ look, worn }: Dressed, rough: number): Body {
  const geometry = new BufferGeometry(); let gone = false
  const body: Body = { look, colour: null, geometry, worn: [], ready: Promise.resolve(), dispose() { gone = true; geometry.dispose(); for (const w of body.worn) { w.geometry.dispose(); if (w.material !== 'body') { (w.material as MeshStandardMaterial).map?.dispose(); w.material.dispose() } } body.worn = [] } }
  body.ready = Promise.all([shapeOf(look, rough), worn ? open(worn.slice(0)).catch((e: unknown) => { console.warn('What was built for this avatar cannot be read.', e); return [] }) : []]).then(([s, w]) => { if (gone) { for (const q of w) q.geometry.dispose(); return } fill(geometry, s); body.worn = w })
  return body
}
