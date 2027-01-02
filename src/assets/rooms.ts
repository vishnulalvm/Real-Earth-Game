/**
 * Houses at night: what stands in a room is lit by its lamps, the windows shine warm to the outside, and the lamps themselves are the brightest. No real lamps: a new one would make three.js prepare every material of the land again.
 * In the 3D file a material says what it is (extras.lit: "inside", "pane" or "lamp", see LIFE in contract.txt). From the walls that are marked "inside" the rooms are found, as boxes, and then everything in such a box is lit: walls, beds and pots, in their own colours.
 */
import { Box3, Color, Matrix4, Vector3, Vector4, type Material, type Mesh, type MeshStandardMaterial, type Object3D } from 'three'

export type Lit = 'inside' | 'pane' | 'lamp'
/** At most so many lights in one house, and seconds do not matter here: each point of the picture asks all of them. */
const MANY = 6, WARM = new Color(1, 0.7, 0.4), PANE = new Color(1, 0.6, 0.2)
const soft = (a: number, b: number, v: number) => { const t = Math.min(Math.max((v - a) / (b - a), 0), 1); return t * t * (3 - 2 * t) }
/** They are switched on while it gets dark, and not only when it is dark. */
export const lightAt = (night: number): number => soft(0.08, 0.72, night)

/** What a material is for the light. Older houses have no marks: there the name says it. `room`: one can walk into the thing. */
export function litOf(k: Material, room: boolean): Lit | null {
  const v = k.userData.lit as unknown; if (v === 'inside' || v === 'pane' || v === 'lamp') return v
  const name = k.name.split(/[_.]/)[0]; return name === 'glow' ? 'lamp' : name === 'glass' && room ? 'pane' : null
}

/** The boxes of all pieces of a mesh that hang together, in the space of the thing. */
function pieces(mesh: Mesh): Box3[] {
  const p = mesh.geometry.getAttribute('position'), index = mesh.geometry.index, v = new Vector3(), known = new Map<string, number>(), up: number[] = [], of: number[] = [], at: Vector3[] = []
  const root = (i: number): number => { while (up[i] !== i) i = up[i] = up[up[i]]; return i }
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld); const key = `${Math.round(v.x * 500)} ${Math.round(v.y * 500)} ${Math.round(v.z * 500)}`; let k = known.get(key); if (k === undefined) { k = up.length; known.set(key, k); up.push(k); at.push(v.clone()) } of.push(k) }
  const many = index ? index.count : p.count, corner = (i: number) => of[index ? index.getX(i) : i]; for (let i = 0; i + 2 < many; i += 3) { const a = root(corner(i)); up[root(corner(i + 1))] = a; up[root(corner(i + 2))] = a }
  const out = new Map<number, Box3>(); at.forEach((q, i) => { const r = root(i); (out.get(r) ?? out.set(r, new Box3()).get(r)!).expandByPoint(q) }); return [...out.values()]
}
/** Rooms, out of the boxes of their walls and ceilings. Walls that touch beside each other are one room. What only stands on top of another is the next floor of the house. */
export function roomsOf(walls: Box3[]): Box3[] {
  const all = walls.map((b) => b.clone()), near = 0.012
  for (let again = true; again;) { again = false; for (let i = 0; i < all.length; i++) for (let j = all.length - 1; j > i; j--) { const a = all[i], b = all[j]; if (Math.min(a.max.y, b.max.y) - Math.max(a.min.y, b.min.y) < near || a.min.x > b.max.x + near || b.min.x > a.max.x + near || a.min.z > b.max.z + near || b.min.z > a.max.z + near) continue; a.union(b); all.splice(j, 1); again = true } }
  const size = new Vector3(), large = (b: Box3) => { b.getSize(size); return size.x * size.y * size.z }; return all.filter((b) => { b.getSize(size); return size.x > 0.7 && size.z > 0.7 && size.y > 1.1 }).sort((a, b) => large(b) - large(a)).slice(0, MANY)
}
export interface Lamp { at: Vector3; room: number; /** Several in one room share their light. */ strong: number }
/** One light in each room: its own lamp, or one that is not seen, under the ceiling. Then the other lamps, as long as there is room for them. */
export function lampsOf(rooms: Box3[], lamps: Box3[]): Lamp[] {
  const c = new Vector3(), own = rooms.map((r) => lamps.map((l) => l.getCenter(new Vector3())).filter((p) => r.containsPoint(p))), out: Lamp[] = rooms.map((r, i) => ({ room: i, strong: 1, at: own[i].shift() ?? (r.getCenter(c), new Vector3(c.x, Math.max(r.max.y - 0.5, c.y), c.z)) }))
  for (let more = true; more && out.length < MANY;) { more = false; own.forEach((list, i) => { const at = list.shift(); if (at && out.length < MANY) { out.push({ at, room: i, strong: 1 }); more = true } }) }
  for (const l of out) l.strong = 1 / out.filter((o) => o.room === l.room).length ** 0.6; return out
}

const VERTEX = 'uniform mat4 uRoomAt;\nvarying vec3 vRoomAt, vRoomUp;\n', FRAGMENT = /* glsl */ `
uniform float uLit; uniform vec4 uLamp[${MANY}]; uniform vec3 uLo[${MANY}], uHi[${MANY}], uWarm, uPane;
varying vec3 vRoomAt, vRoomUp;
float least(vec3 v) { return min(v.x, min(v.y, v.z)); }
/* How much light comes to this point. Towards the corners of a room it gets darker. */
float roomLight(vec3 n) {
  float sum = 0.;
  for (int i = 0; i < ${MANY}; i++) {
    if (uLamp[i].w <= 0.) continue; vec3 a = vRoomAt - uLo[i], b = uHi[i] - vRoomAt; float within = smoothstep(-.012, -.002, least(min(a, b))); if (within <= 0.) continue;
    vec3 to = uLamp[i].xyz - vRoomAt; float d = length(to), face = dot(n, to / max(d, .01)), corner = least(min(a, b) + abs(n) * 9.);
    sum += within * uLamp[i].w * (.13 + 1.15 * (.32 + .68 * max(face, 0.) + .1 * min(face, 0.)) / (1. + d * d * .34)) * (.62 + .38 * smoothstep(0., .7, corner));
  }
  return sum;
}
/* Behind this side of a window there is a lit room: how bright it looks from outside. */
float paneLight(vec3 n) {
  float most = 0.; vec3 behind = vRoomAt - n * .28;
  for (int i = 0; i < ${MANY}; i++) { if (uLamp[i].w <= 0.) continue; float within = step(-.02, least(min(behind - uLo[i], uHi[i] - behind))); vec3 to = uLamp[i].xyz - vRoomAt; most = max(most, within * (.34 + .8 / (1. + dot(to, to) * .42))); }
  return most;
}
`
export interface Rooms {
  /** 0 day .. 1 night. */
  night: (v: number) => void
  /** How strongly everything shines now, 0..1, and what was found. */
  readonly light: { value: number }; rooms: Box3[]; lamps: Lamp[]
}
/** Looks for rooms, windows and lamps in a thing that was just read, and makes their materials ready. `room`: one can walk into it, as the server says. */
export function lightRooms(thing: Object3D, room = false): Rooms {
  const light = { value: 0 }, walls: Box3[] = [], bulbs: Box3[] = [], all: { mesh: Mesh; k: Material; lit: Lit | null }[] = [], glows: { paint: MeshStandardMaterial; was: Color }[] = [], plain: { paint: MeshStandardMaterial; most: number }[] = []; thing.updateMatrixWorld(true)
  thing.traverse((o) => { const mesh = o as Mesh; if (!mesh.isMesh || Array.isArray(mesh.material)) return; const k = mesh.material, lit = litOf(k, room); all.push({ mesh, k, lit }); if (lit === 'inside') walls.push(...pieces(mesh)); else if (lit === 'lamp') bulbs.push(...pieces(mesh)) })
  const rooms = roomsOf(walls), lamps = rooms.length ? lampsOf(rooms, bulbs) : [], none = () => new Vector3(), pad = <T,>(list: T[], empty: () => T) => Array.from({ length: MANY }, (_, i) => list[i] ?? empty())
  const shared = { uLit: light, uWarm: { value: WARM }, uPane: { value: PANE }, uLamp: { value: pad(lamps.map((l) => new Vector4(l.at.x, l.at.y, l.at.z, l.strong)), () => new Vector4()) }, uLo: { value: pad(lamps.map((l) => rooms[l.room].min), none) }, uHi: { value: pad(lamps.map((l) => rooms[l.room].max), none) } }, at = new Map<Material, Matrix4>()
  for (const { mesh, k: first, lit } of all) {
    const paint = first as MeshStandardMaterial
    if (lit === 'lamp') { if (!glows.some((g) => g.paint === paint)) glows.push({ paint, was: paint.color.clone() }); if (paint.emissive && !at.has(paint)) { at.set(paint, mesh.matrixWorld); paint.emissive.copy(paint.color); plain.push({ paint, most: 1.1 }) } continue }
    if (!paint.isMeshStandardMaterial) continue
    // Without a room that was found, a window still shines, only evenly.
    if (!rooms.length) { if (lit && !at.has(paint)) { at.set(paint, mesh.matrixWorld); paint.emissive.copy(lit === 'pane' ? PANE : WARM); plain.push({ paint, most: lit === 'pane' ? 0.8 : 0.2 }) } continue }
    // The places are those of the thing, so a part that stands in another way needs a material of its own.
    let k = paint; const seen = at.get(k); if (seen && !seen.equals(mesh.matrixWorld)) mesh.material = k = paint.clone(); else if (seen) continue
    const own = { uRoomAt: { value: mesh.matrixWorld.clone() }, ...shared }; at.set(k, own.uRoomAt.value)
    k.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, own); s.vertexShader = s.vertexShader.replace('#include <common>', `${VERTEX}#include <common>`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoomAt = (uRoomAt * vec4(position, 1.)).xyz; vRoomUp = mat3(uRoomAt) * normal;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${FRAGMENT}`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\nif (uLit > 0.) { vec3 to_ = normalize(vRoomUp) * faceDirection; ${lit === 'pane' ? 'float pane_ = paneLight(to_) * uLit; totalEmissiveRadiance += mix(uPane, uWarm, pane_ * .4) * pane_ * 2.1; diffuseColor.a = mix(diffuseColor.a, max(diffuseColor.a, .6), min(pane_ * 1.4, 1.));' : 'totalEmissiveRadiance += diffuseColor.rgb * uWarm * roomLight(to_) * uLit;'} }`)
    }
    k.customProgramCacheKey = () => `rooms ${lit === 'pane'}`
  }
  let was = 0
  return { light, rooms, lamps, night(v) { const k = lightAt(v); if (Math.abs(k - was) < 0.004 && (k > 0 || was === 0) && (k < 1 || was === 1)) return; was = light.value = k; for (const g of glows) g.paint.color.copy(g.was).multiplyScalar(1 + 0.55 * k); for (const p of plain) p.paint.emissiveIntensity = p.most * k } }
}
