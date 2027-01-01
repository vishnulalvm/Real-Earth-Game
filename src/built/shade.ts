/** What all materials of built things share: how packed corners become a mesh, how things grow, and how they go over into the haze. Main thread. */
import { BufferAttribute, BufferGeometry, Color, Group, InterleavedBuffer, InterleavedBufferAttribute, Mesh, Sphere, Vector3, type Material, type WebGLProgramParametersWithUniforms } from 'three'
import { NONE, SNOW_LIES, SNOW_LOOK } from '../ground/snow'
import type { Layer, Look } from '../world/parts'
import type { Part } from './shape'

type Uniforms = Record<string, { value: unknown }>
export const colours = (list: string[]): Color[] => list.map((c) => new Color(c))

/** Chance and soft noise without tables. `grow` gives 0..1 for a place: nothing yet .. all there, with a soft front of 40 m. */
export const TOOLS = /* glsl */ `
uniform vec2 uFrom; uniform float uMade, uBorn, uTime, uWet, uNight, uHazeFrom, uHazeTo; uniform vec3 uSun, uHaze;
float dice(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float soft(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return mix(mix(dice(i), dice(i + vec2(1., 0.)), f.x), mix(dice(i + vec2(0., 1.)), dice(i + 1.), f.x), f.y); }
float front(vec2 at) { return clamp((uMade - distance(at, uFrom)) / 40., 0., 1.); }`
export interface Words { /** Before main of the vertex shader; after the place `transformed` is known; after gl_Position. */ head: string; place: string; after?: string; /** Fragment: before main; where the colour is made (diffuseColor); own light (totalEmissiveRadiance); on the finished light (outgoingLight). */ inside: string; colour: string; glow?: string; end?: string; /** Runs after the colour, and only where there is snow at all: says in gWhite how much of this point is snow, and in tone_ how light it is. `deep_`: snowDeep of this point. */ snow?: string }

/** Snow on what is drawn with few words: houses and roads far away, where only the direction of a face is known, and still water, which begins to freeze at its edge. */
const SNOW: Record<string, string> = {
  middle: /* glsl */ `gWhite = vLook.y > 99. ? .55 * smoothstep(-.8, 1., deep_) : snowOn(deep_, up_ > .3 ? 1. : 0., .3 + .4 * dice(vLook), .92);`,
  water: /* glsl */ `if (line < .5 && kind > .5 && kind < 1.5) { float ice = smoothstep(-.4, 1.2, deep_) * smoothstep(1.15, .25, depth + (soft(vAt * .6) - .5) * .7); diffuseColor.rgb = mix(diffuseColor.rgb, snowWhite(.62 + .2 * soft(vAt * 1.9)), ice * .8); diffuseColor.a = max(diffuseColor.a, ice * .9 * gThin * uBorn); }`,
}

/** Puts our words into a material of three.js, so that its lights and shadows stay. */
export function dress(m: Material, name: string, look: Look, layer: Layer, born: { value: number }, own: Uniforms, w: Words) {
  const snow = w.snow ?? SNOW[name]
  m.onBeforeCompile = (s: WebGLProgramParametersWithUniforms) => {
    Object.assign(s.uniforms, { uFrom: look.from, uMade: look.made[layer], uBorn: born, uTime: look.time, uWet: look.wet, uNight: look.night, uHazeFrom: look.hazeFrom, uHazeTo: look.hazeTo, uSun: look.sun, uHaze: look.haze, uSnow: look.snow }, own)
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${TOOLS}\n${w.head}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${w.place}`).replace('#include <project_vertex>', `#include <project_vertex>\n${w.after ?? ''}`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${TOOLS}\n${snow ? `${SNOW_LIES}\n${SNOW_LOOK}` : ''}\n${w.inside}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${w.colour}\n${snow ? `if (uSnow < ${NONE}) { float deep_ = snowDeep(snowHigh(vViewPosition)), tone_ = 1.; ${snow} diffuseColor.rgb = mix(diffuseColor.rgb, snowWhite(tone_), gWhite); }` : ''}`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${w.glow ?? ''}`)
      .replace('#include <opaque_fragment>', `${snow ? 'if (gWhite > 0.) outgoingLight = snowLight(outgoingLight, reflectedLight.indirectDiffuse, gWhite);' : ''}\n${w.end ?? ''}\noutgoingLight = mix(outgoingLight, uHaze, smoothstep(uHazeFrom, uHazeTo, length(vViewPosition)));\n#include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => `built-${name}`
}

/** `fields`: names of attributes with their first number and how many, out of the shorts and the bytes of a corner. */
export type Fields = [string, 'shorts' | 'bytes', number, number][]
export function shapeOf(p: Part, wide: number, thin: number, fields: Fields): { main: BufferGeometry; fine: BufferGeometry | null } {
  const ball = new Sphere(new Vector3(p.ball[0] - p.at[0], p.ball[1] - p.at[1], p.ball[2] - p.at[2]).divideScalar(p.scale), p.ball[3] / p.scale)
  const one = (of: { shorts: Int16Array; bytes: Int8Array; index: Uint16Array | Uint32Array }) => {
    const g = new BufferGeometry(), shorts = new InterleavedBuffer(of.shorts, wide), bytes = new InterleavedBuffer(of.bytes, thin), index = new BufferAttribute(of.index, 1)
    // Once the graphics card has the numbers, nobody reads them here again. When the card is lost, the land is made anew.
    shorts.onUpload(() => { shorts.array = new Int16Array(0) }); bytes.onUpload(() => { bytes.array = new Int8Array(0) }); index.onUpload(() => { index.array = new Uint16Array(0) })
    for (const [name, from, at, many] of fields) g.setAttribute(name, new InterleavedBufferAttribute(from === 'shorts' ? shorts : bytes, many, at, name === 'normal')); g.setIndex(index); g.boundingSphere = ball; return g
  }
  return { main: one(p), fine: p.fine ? one(p.fine) : null }
}
/** A block holds its meshes, which have their own place and scale: whoever puts the block somewhere does not have to know of it. */
export function blockOf(p: Part, shape: { main: BufferGeometry; fine: BufferGeometry | null }, material: Material, set: (m: Mesh) => void): { block: Group; fine: Mesh | null } {
  const block = new Group(), mesh = (g: BufferGeometry) => { const m = new Mesh(g, material); m.position.set(...p.at); m.scale.setScalar(p.scale); m.updateMatrix(); m.matrixAutoUpdate = false; set(m); block.add(m); return m }
  if (shape.main.index!.count) mesh(shape.main)
  return { block, fine: shape.fine ? mesh(shape.fine) : null }
}
