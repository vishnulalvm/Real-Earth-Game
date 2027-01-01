/** How the ground looks. One material for each square, since each has its own picture; all of them share four programs: near or not, still being made or not. A fifth one is for sharp ground: see sharp.ts. */
import { Color, DataTexture, Mesh, MeshLambertMaterial, Vector2, Vector4, type BufferGeometry, type Camera, type Material, type Object3D, type Scene, type Texture, type WebGLRenderer } from 'three'
import type { Look } from '../world/parts'
import { KIND_ROWS } from './kinds'
import { across, EDGES, meet, type Edge, type Sheet } from './meet'
import { groundNoise } from './noise'
import { sharpCorner, sharpLook, sharpProgram } from './sharp'
import { FRAGMENT_COLOUR, FRAGMENT_END, FRAGMENT_HEAD, FRAGMENT_NORMAL, MAKING, softPicture, VERTEX_HEAD, VERTEX_NORMAL, VERTEX_PLACE } from './shader'

export interface GroundSkin {
  /** The satellite picture of the square, row 0 in the north. Null: plain ground. */
  picture: Texture | null
  /** What covers the ground: one number of COVER for each cell, red channel, row 0 in the north. Null for land far away. */
  cover: Texture | null
  /** Width of what the material lies on, in metres. uv 0,0 is its north-west corner, 1,1 its south-east corner. */
  side: number
  detail: 'near' | 'middle' | 'far'
  /** Which square it is. Only a near square that says so can show sharp ground. */
  tile?: { x: number; y: number }
}

const base = { value: 0 }
/** The height of the plain out of which the land rises, in metres: that of the place itself. Counts only during the making. */
export function setMakingBase(y: number): void { base.value = y }

/** Metres after which each layer of chance repeats, from clouds of colour down to blades of grass; how long the turning by whole numbers makes it is divided out. */
const PERIODS = [[420, 1], [96, Math.hypot(2, 1)], [13, Math.hypot(1, 2)], [1.9, Math.hypot(3, 2)]] as const
export const repeats = (side: number): number[] => PERIODS.map(([metres, turned]) => Math.max(1, Math.round(side / metres / turned)))

let none: DataTexture | null = null
const nothing = (): DataTexture => { if (!none) { none = new DataTexture(new Uint8Array(4), 1, 1); none.needsUpdate = true } return none }

/** Metres after which all points of a near square, or all that is not yet haze, are behind the last front: then the simple program takes over. */
const FINISHED = { near: 4200, middle: 15_000, far: 15_000 }

export const groundMaterial = (skin: GroundSkin, look: Look): Material => build(skin, look, false)

function build(skin: GroundSkin, look: Look, finished: boolean, sharply = false): MeshLambertMaterial {
  const near = skin.detail === 'near', material = new MeshLambertMaterial(), [x, y, z, w] = repeats(skin.side), { grid, heights, picture } = look.made
  const uniforms = {
    uPicture: { value: skin.picture ?? nothing() }, uCover: { value: skin.cover ?? nothing() }, uNoise: { value: groundNoise() }, uHas: { value: new Vector2(skin.picture ? 1 : 0, skin.cover ? 1 : 0) },
    uSide: { value: skin.side }, uMany: { value: new Vector4(x, y, z, w) }, uPlain: { value: new Color('#7f8a55') }, uKindA: { value: KIND_ROWS.a }, uKindB: { value: KIND_ROWS.b }, uKindC: { value: KIND_ROWS.c },
    uTime: look.time, uWet: look.wet, uNight: look.night, uSnow: look.snow, uSun: look.sun, uHaze: look.haze, uHazeFrom: look.hazeFrom, uHazeTo: look.hazeTo,
    uFrom: look.from, uMadeGrid: grid, uMadeHeights: heights, uMadePicture: picture, uBase: base,
    ...(near && skin.tile && { ...sharpLook, uSharpAt: { value: sharpCorner(skin.tile) } }),
  }
  const isMaking = () => !finished && Math.min(grid.value, heights.value, picture.value) < FINISHED[skin.detail]
  const isSharp = () => sharply || (near && !finished && !!skin.tile && !isMaking() && sharpProgram.wanted && sharpProgram.ready)
  let making = isMaking(), sharp = isSharp()
  material.onBeforeCompile = (s) => {
    const close = near && !making; Object.assign(s.uniforms, uniforms)
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VERTEX_HEAD}`).replace('#include <beginnormal_vertex>', VERTEX_NORMAL).replace('#include <begin_vertex>', VERTEX_PLACE)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${sharp ? '#define SHARP_GROUND\n' : ''}${FRAGMENT_HEAD}\n${softPicture(near)}\n${making ? MAKING : ''}`)
      .replace('#include <map_fragment>', FRAGMENT_COLOUR(near, close)).replace('#include <opaque_fragment>', FRAGMENT_END(close, making))
    if (close) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', FRAGMENT_NORMAL)
  }
  material.customProgramCacheKey = () => `ground ${near ? 'near' : 'plain'} ${making ? 'making' : 'made'}${sharp ? ' sharp' : ''}`
  const place = skin.detail === 'far' || finished ? null : join(material, skin)
  material.onBeforeRender = (renderer, scene, camera, geometry, object) => {
    const now = isMaking(), keen = isSharp(); if (now !== making || keen !== sharp) { making = now; sharp = keen; material.needsUpdate = true }
    place?.(geometry, object)
    if (making) prepare(renderer, scene, camera, object as Mesh, skin, look); else if (near && skin.tile && sharpProgram.wanted && !sharpProgram.ready) prepare(renderer, scene, camera, object as Mesh, skin, look, true)
  }
  return material
}

/** While the land is being made, the program for afterwards is translated already, beside the drawing. Otherwise the page would stop for a moment just when the camera comes down. */
const prepared = new WeakMap<WebGLRenderer, Map<string, Material>>()
function prepare(renderer: WebGLRenderer, scene: Scene, camera: Camera, like: Mesh, skin: GroundSkin, look: Look, sharply = false): void {
  const all = prepared.get(renderer) ?? new Map<string, Material>(), key = sharply ? 'sharp' : skin.detail === 'near' ? 'near' : 'plain'; if (all.has(key)) return
  const spare = build(skin, look, true, sharply), mesh = new Mesh(like.geometry, spare); mesh.receiveShadow = like.receiveShadow
  all.set(key, spare); prepared.set(renderer, all)
  // not now: this is the middle of drawing a picture
  setTimeout(() => { void renderer.compileAsync(mesh, camera, scene).catch(() => {}).then(() => { if (sharply) sharpProgram.ready = true }) }, 0)
}

/* ---------- squares that meet ---------- */

interface Member { side: number; mesh: Object3D | null; /** From the mesh to the north-west corner of the square. */ dx: number; dz: number; picture: Sheet | null; cover: Sheet | null; skin: GroundSkin; beside: Partial<Record<Edge, Member>> }
const members = new Set<Member>()

/** The numbers of a texture, when they are plain bytes. A picture that lives only on the graphics card stays as it is. */
function sheetOf(t: Texture | null): Sheet | null {
  const i = t?.image as { data?: unknown; width: number; height: number } | undefined
  return i && i.data instanceof Uint8Array ? { width: i.width, height: i.height, each: i.data.length / (i.width * i.height), data: i.data } : null
}
/** Finds the neighbours when the square is drawn for the first time, since only then its place is known, and gives both sides the same edge. */
function join(material: Material, skin: GroundSkin): ((geometry: BufferGeometry, object: Object3D) => void) | null {
  const me: Member = { side: skin.side, mesh: null, dx: 0, dz: 0, picture: sheetOf(skin.picture), cover: sheetOf(skin.cover), skin, beside: {} }
  if (!me.picture && !me.cover) return null
  members.add(me)
  material.addEventListener('dispose', () => { members.delete(me); for (const e of EDGES) { const o = me.beside[e]; if (o && o.beside[across[e]] === me) delete o.beside[across[e]] } })
  return (geometry, object) => {
    if (me.mesh) return
    const place = geometry.getAttribute('position'), uv = geometry.getAttribute('uv'); if (!place || !uv) return
    me.mesh = object; me.dx = place.getX(0) - uv.getX(0) * me.side; me.dz = place.getZ(0) - uv.getY(0) * me.side
    const [x, z] = cornerOf(me), met: Member[] = []
    for (const other of members) {
      if (other === me || !other.mesh || Math.abs(other.side - me.side) > 0.01) continue
      const [ox, oz] = cornerOf(other), i = (ox - x) / me.side, j = (oz - z) / me.side
      const edge: Edge | null = same(i, 1) && same(j, 0) ? 'east' : same(i, -1) && same(j, 0) ? 'west' : same(i, 0) && same(j, 1) ? 'south' : same(i, 0) && same(j, -1) ? 'north' : null
      if (edge) { me.beside[edge] = other; other.beside[across[edge]] = me; met.push(other) }
    }
    if (met.length) for (const m of [me, ...met]) even(m)
  }
}
const same = (a: number, b: number): boolean => Math.abs(a - b) < 0.01
const cornerOf = (m: Member): [number, number] => { const e = m.mesh!.matrixWorld.elements; return [e[12] + m.dx, e[14] + m.dz] }
/** Puts new numbers into the texture and leaves the old ones alone: they may be the bytes of the package itself. */
function even(m: Member): void {
  for (const what of ['picture', 'cover'] as const) {
    const own = m[what], texture = m.skin[what]; if (!own || !texture) continue
    const data = meet(own, Object.fromEntries(EDGES.map((e) => [e, m.beside[e]?.[what] ?? null])), what === 'picture' ? 'mean' : 'pick')
    texture.image = { data, width: own.width, height: own.height }; texture.needsUpdate = true
  }
}
