/** Reads a 3D file (GLB) as the game needs it: without lamps, with its signs written, standing where its place is. */
import { Box3, Group, Material, Texture, Vector3, type Mesh, type MeshStandardMaterial, type Object3D } from 'three'
import type { BikeKind } from '../person/bike-feel'
import { seatOf } from './ride'
import { lightRooms } from './rooms'
import type { Rider } from './shelf'
import { writeSigns, type Signs } from './sign'

/** The program that reads 3D files. It is a file of its own, and its name is another one each time the game is made anew. */
export const fetchReader = () => import('three/addons/loaders/GLTFLoader.js')

export interface Model { thing: Object3D; signs: Signs; /** 0 day .. 1 night: signs with a light, rooms, windows and lamps shine. */ night: (v: number) => void; free: () => void; /** Which way it looks, and how high one sits on it. */ front?: number; seat?: number }
/** `wide`: metres of its longest side on the ground; then it is made so large, and its middle comes to zero. null: it comes from the server, in its real size and with its zero where that belongs. `inside`: one can walk into it. Then the glass of an older house, which says nothing about light, shines at night too. */
export async function readModel(bytes: ArrayBuffer, { wide, ride = null, rider = null, inside = false }: { wide: number | null; ride?: BikeKind | null; rider?: Rider | null; inside?: boolean }): Promise<Model> {
  const { GLTFLoader } = await fetchReader(), { scene: thing } = await new GLTFLoader().parseAsync(bytes, '')
  const lamps: Object3D[] = [], used = new Set<{ dispose: () => void }>(), signs = writeSigns(thing), rooms = lightRooms(thing, inside), night = (v: number) => { signs.night(v); rooms.night(v) }
  thing.traverse((o) => {
    // A new lamp would make three.js prepare every material of the land again.
    if ((o as { isLight?: boolean }).isLight || (o as { isCamera?: boolean }).isCamera) return void lamps.push(o)
    const m = o as Mesh; if (!m.isMesh) return; const all: Material[] = Array.isArray(m.material) ? m.material : [m.material]; m.receiveShadow = true; m.castShadow = !all.every((k) => k.transparent) /* Glass lets the sun through. */; used.add(m.geometry)
    for (const k of all) { used.add(k); for (const v of Object.values(k)) if (v instanceof Texture) used.add(v); const metal = k as MeshStandardMaterial; if (metal.metalness > 0.4) metal.metalness = 0.4 }  // There is no picture of the surroundings, so pure metal would be black.
  })
  for (const l of lamps) l.removeFromParent()
  const box = new Box3().setFromObject(thing), size = box.getSize(new Vector3()), middle = box.getCenter(new Vector3()), long = Math.max(size.x, size.z), free = () => { for (const d of used) d.dispose(); signs.free() }
  if (!(long > 0) || !Number.isFinite(long)) { free(); throw new Error('nothing in it') }
  // It comes in its real size, and turns around its zero while one rides.
  if (rider) return { thing: new Group().add(thing), signs, night, free, front: 0, seat: rider.seat }
  if (wide === null) return { thing: new Group().add(thing), signs, night, free }
  const k = wide / long, whole = new Group().add(thing); whole.scale.setScalar(k); whole.position.set(-middle.x * k, -box.min.y * k, -middle.z * k); return { thing: whole, signs, night, free, ...(ride ? seatOf(whole) : {}) }
}
