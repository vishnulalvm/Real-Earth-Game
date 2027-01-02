/** How animals look: hair, skin, wool, and the patterns of their coats, all calculated. One material for every kind, so that all of them are one draw call. */
import { BufferAttribute, DataTexture, DynamicDrawUsage, FloatType, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshDepthMaterial, MeshStandardMaterial, NearestFilter, RGBAFormat, ShaderMaterial, type WebGLProgramParametersWithUniforms } from 'three'
import type { Look } from '../world/parts'
import { BONES } from './body'

/** Patterns of a coat. The second tone is what they are drawn with. */
export const PATTERN = { plain: 0, patches: 1, stripes: 2, spots: 3, band: 4, tabby: 5, saddle: 6, hide: 7, wool: 8, belt: 9, tiger: 10, roses: 11 } as const
/** For each animal one row: three texels for a joint, then its colours and what is special about it. */
export const ROW = BONES.length * 3 + 4, OWN = BONES.length * 3
export function rows(count: number): DataTexture { const t = new DataTexture(new Float32Array(ROW * count * 4), ROW, count, RGBAFormat, FloatType); t.magFilter = t.minFilter = NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t }

const READ = /* glsl */`
#include <batching_pars_vertex>
uniform highp sampler2D uRows; attribute vec4 aBones, aWeights;
mat4 joints(int row) {
  mat4 m = mat4(0.);
  for (int i = 0; i < 4; i++) { float w = aWeights[i]; if (w <= 0.) continue; int x = int(aBones[i] + .5) * 3; m += w * mat4(texelFetch(uRows, ivec2(x, row), 0), texelFetch(uRows, ivec2(x + 1, row), 0), texelFetch(uRows, ivec2(x + 2, row), 0), vec4(0., 0., 0., .25)); }
  return m;
}`
const HEAD = /* glsl */`
attribute vec4 aPaint; attribute vec2 aGrain;
varying vec3 vRest; varying vec4 vPaint; varying vec2 vGrain; flat varying vec4 vTone, vTone2, vSelf;`
const INSIDE = /* glsl */`
varying vec3 vRest; varying vec4 vPaint; varying vec2 vGrain; flat varying vec4 vTone, vTone2, vSelf;
uniform vec3 uHaze; uniform float uHazeFrom, uHazeTo, uNight, uWet; float fur = 0., bumpy = 0.;
float dice(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float cloud(vec3 p) {
  vec3 i = floor(p), f = p - i; f = f * f * (3. - 2. * f);
  return mix(mix(mix(dice(i), dice(i + vec3(1., 0., 0.)), f.x), mix(dice(i + vec3(0., 1., 0.)), dice(i + vec3(1., 1., 0.)), f.x), f.y), mix(mix(dice(i + vec3(0., 0., 1.)), dice(i + vec3(1., 0., 1.)), f.x), mix(dice(i + vec3(0., 1., 1.)), dice(i + vec3(1., 1., 1.)), f.x), f.y), f.z);
}
/** Distance to the nearest line between cells: the net of cracks in thick skin. */
float cracks(vec3 p) { vec3 i = floor(p); float a = 9., b = 9.; for (int k = 0; k < 27; k++) { vec3 o = vec3(k % 3 - 1, (k / 3) % 3 - 1, k / 9 - 1), q = i + o, c = q + vec3(dice(q), dice(q + 17.3), dice(q + 41.7)) - p; float d = dot(c, c); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return sqrt(b) - sqrt(a); }
float own() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); }
vec3 bumped(vec3 n, vec3 at, float h) { vec3 a = dFdx(at), b = dFdy(at), r1 = cross(b, n), r2 = cross(n, a); float d = dot(a, r1); return normalize(abs(d) * n - sign(d) * (dFdx(h) * r1 + dFdy(h) * r2)); }`
const COLOUR = /* glsl */`
  if (vSelf.x < 1. && own() >= vSelf.x) discard;
  float coat = vPaint.a, light = 2. * vGrain.y * vGrain.y, mine = smoothstep(.05, .5, light), seed = vTone.a * 97., high = vSelf.z; int kind = int(vTone2.a + .5);
  if (coat > .22 && coat < .38 && vSelf.y < .5) discard;
  vec3 paint = vPaint.rgb * vPaint.rgb, tone = mix(vec3(dot(vTone.rgb, vec3(.3, .6, .1))), vTone.rgb, .8), q = vRest / high, away = fwidth(vRest); float px = max(max(away.x, away.y), away.z);
  float soft_ = cloud(q * 5. + seed), soft2 = cloud(q * 11. + seed + 9.); fur = smoothstep(.62, .8, coat);
  if (kind == 1) { float n = soft_ * .72 + soft2 * .28 + (cloud(vRest * 60.) - .5) * .05 * (1. - smoothstep(.004, .02, px)); tone = mix(tone, vTone2.rgb, smoothstep(-.02, .02, n - vSelf.w)); }
  else if (kind == 2) { float l = vGrain.x * 47. + (soft_ - .5) * 2.6 + (soft2 - .5) * .9, w = fwidth(l), s = sin(l) + .16 + .3 * (soft2 - .5), under = (1. - smoothstep(.03, .09, abs(q.x))) * (1. - smoothstep(.46, .53, q.y)) * step(.3, q.y) * step(-.4, q.z); tone = mix(tone, vTone2.rgb, smoothstep(-.16 - w, .16 + w, s) * (1. - smoothstep(1.4, 3., w)) * (1. - under) + .5 * smoothstep(1.4, 3., w)); }
  else if (kind == 3) { vec2 g = vec2(q.z * 13. + .5 * floor(q.y * 17.), q.y * 17.) + (soft_ - .5) * .6, c = floor(g), f = g - c - .5 - (vec2(dice(vec3(c, 1.)), dice(vec3(c, 2.))) - .5) * .4; float at = smoothstep(.62, .7, q.y) * (1. - smoothstep(1., 1.06, q.y)) * smoothstep(-.5, -.36, q.z) * smoothstep(.02, .06, abs(q.x)); tone = mix(tone, vTone2.rgb, vSelf.w * at * (1. - smoothstep(.2, .32, length(f * vec2(1., .8)))) * step(.16, dice(vec3(c, 3.)))); tone *= mix(1., .62, (1. - smoothstep(.0, .05, abs(q.x))) * smoothstep(.85, .95, q.y) * step(-.45, q.z)); }
  else if (kind == 4) { float y = q.y - .615 - .07 * smoothstep(.1, .45, q.z) + (soft2 - .5) * .02, body = smoothstep(-.52, -.44, q.z), w = .01 + px / high; vec3 white = vec3(.78, .73, .65); tone = mix(tone, mix(mix(tone * 1.1, white, smoothstep(.4, .56, q.y) * .75 + .25), vTone2.rgb, smoothstep(-w, w, y)), body * (1. - smoothstep(-w, w, y - .075))); tone = mix(tone, white, (1. - smoothstep(.0, .1, abs(q.x) + .0)) * step(q.y, .56) * step(.4, q.y)); }
  else if (kind == 5) { float l = vGrain.x * 68. + (soft_ - .5) * 5.2, w = fwidth(l), s = sin(l) + (soft2 - .5) * 1.7 + (soft_ - .5) * 1.1, face = 1. - smoothstep(-.86, -.74, q.z), body = 1. - smoothstep(.55, .7, abs(q.z)), whole = smoothstep(.3, .62, cloud(vec3(q.x * 5., q.y * 9., q.z * 6.) + seed + 3.) + .3 * (1. - body)), back = (1. - smoothstep(.02, .055, abs(q.x))) * smoothstep(.84, .9, q.y) * body; tone *= mix(1., 1.32, (1. - smoothstep(.5, .66, q.y + .1 * soft2)) * body); tone = mix(tone, vTone2.rgb, max(.4 * (1. - .75 * face) * (.3 + .7 * whole) * smoothstep(-.1 - w, 1.05 + w, s) * smoothstep(.3, .6, q.y + .22 * step(q.y, .3)) * (1. - smoothstep(1.4, 3., w)), .42 * back)); }
  else if (kind == 6) { float y = q.y - .1 * soft_ - .05 * soft2 - vSelf.w; tone = mix(tone, vTone2.rgb, smoothstep(-.05, .06, y)); }
  else if (kind == 7) { float l = 1. - smoothstep(.0, .2, cracks(vRest * vec3(44., 60., 44.) + soft_ * 2.)), fold = cloud(vRest * vec3(7., 26., 7.)); tone *= .88 + .24 * soft_ - .1 * l * vSelf.w * (1. - smoothstep(.006, .03, px)); bumpy = (-.0016 * l + .013 * fold) * vSelf.w * (1. - smoothstep(.01, .05, px)); fur *= .15; tone = mix(tone, vTone2.rgb, .4 * smoothstep(.55, .8, soft2) * (1. - smoothstep(-.62, -.45, q.z)) * step(q.y, .75)); }
  else if (kind == 8) { float a = cloud(vRest * 46. + seed), b = cloud(vRest * 120.); tone *= .8 + .26 * a + .16 * soft_; bumpy = (.0075 * a + .003 * b) * smoothstep(.88, .97, coat) * (1. - smoothstep(.01, .06, px)); tone = mix(vTone.rgb, tone, smoothstep(.88, .97, coat)); }
  else if (kind == 10 || kind == 11) {
    // White below, inside of the legs, around the eyes and on the cheeks: both have it.
    float face = 1. - smoothstep(-.86, -.8, q.z), low = (1. - smoothstep(.45, .56, q.y + .05 * (soft2 - .5))) * smoothstep(.3, .38, q.y), inner = (1. - smoothstep(.085, .125, abs(q.x))) * (1. - smoothstep(.5, .6, q.y)), chin = face * (1. - smoothstep(-.03, .05, q.y - .84 - .34 * (q.z + .92) + .04 * soft2)), brow = face * smoothstep(.03, .06, abs(q.x)) * (1. - smoothstep(.016, .04, length(vec2(q.y - .895 - .34 * (q.z + .96), (q.z + .965) * .8))));
    tone = mix(tone, vec3(.66, .6, .5), clamp(max(max(low * (1. - smoothstep(.1, .2, abs(q.x)) * .5), inner), max(chin, brow * .9)), 0., 1.) * .88 * (1. - step(vTone.r, .03)));
    if (kind == 10) { float l = vGrain.x * 50. + (soft_ - .5) * 4.4 + (soft2 - .5) * 1.5, w = fwidth(l), top = smoothstep(.02, .3, q.y - .42), s = sin(l) + (cloud(vec3(q.x * 4., q.y * 7., q.z * 5.) + seed) - .5) * 1.5 * (1. - face), fore = (1. - smoothstep(-.5, -.36, q.z)) * (1. - smoothstep(.5, .66, q.y)) * (1. - face), nose = face * smoothstep(-.94, -1.0, q.z); tone = mix(tone, vTone2.rgb, (smoothstep(.34 - w, .6 + w, s) * (1. - smoothstep(1.4, 3., w)) + .3 * smoothstep(1.4, 3., w)) * (1. - .85 * fore) * (1. - nose)); }
    else {
      vec3 g = q * vec3(10.5, 10.5, 9.5) * mix(1., 1.5, face) + (soft_ - .5) * .5, i = floor(g); float a = 9.; for (int k = 0; k < 27; k++) { vec3 o = i + vec3(k % 3 - 1, (k / 3) % 3 - 1, k / 9 - 1), c = o + .25 + .5 * vec3(dice(o), dice(o + 17.3), dice(o + 41.7)) - g; a = min(a, dot(c, c)); } a = sqrt(a);
      float w = fwidth(a), ring = step(.52, q.y) * step(-.66, q.z) * (1. - smoothstep(.62, .78, q.z)), fade = 1. - smoothstep(.25, .6, w), spot = 1. - smoothstep(.3 - w, .36 + w, a), rose = smoothstep(.2 - w, .28 + w, a) * (1. - smoothstep(.42 - w, .5 + w, a)) * smoothstep(.24, .34, cloud(g * 2.1 + 3.));
      tone *= mix(1., .72, ring * (1. - smoothstep(.3, .4, a)) * fade); tone = mix(tone, vTone2.rgb, mix(.28, mix(spot, rose, ring), fade) * (1. - .7 * face * smoothstep(-.98, -1.04, q.z)));
    }
  }
  else if (kind == 9) tone = mix(tone, vTone2.rgb, smoothstep(.01, -.01, abs(q.z + .02 + .03 * soft2) - vSelf.w));
  // Hair lies to the back: strands that are long along the body and thin across it.
  float strand = cloud(vRest * vec3(260., 200., 60.)) * .65 + cloud(vRest * vec3(110., 90., 26.)) * .35, seen = 1. - smoothstep(.003, .014, px);
  diffuseColor.rgb = paint + tone * light;
  diffuseColor.rgb *= mix(1., (.93 + .14 * soft2) * mix(1., .84 + .32 * strand, seen), fur) * (1. - .22 * uWet * fur); if (kind != 8 && kind != 7) bumpy = .0006 * strand * seen * fur;`
const NORMAL = /* glsl */`#include <normal_fragment_maps>
  if (bumpy != 0.) normal = bumped(normal, -vViewPosition, bumpy);
  { float edge = 1. - saturate(dot(nonPerturbedNormal, normalize(vViewPosition))); diffuseColor.rgb *= 1. + fur * .75 * edge * edge * edge; }`
const GLOSS = /* glsl */`float roughnessFactor = coat < .05 ? .1 : coat < .22 ? .35 : coat < .7 ? .55 : .86;`
const SHINE = /* glsl */`#include <emissivemap_fragment>
  if (coat < .05) { vec3 up = (viewMatrix * vec4(.35, 1., .2, 0.)).xyz, r = reflect(-normalize(vViewPosition), normal); totalEmissiveRadiance += uHaze * (.5 * smoothstep(.82, .97, dot(r, normalize(up))) + .05 * smoothstep(-.2, 1., dot(r, up))); }`
const END = /* glsl */`#include <opaque_fragment>
  gl_FragColor.rgb = mix(gl_FragColor.rgb * (1. - .25 * uNight), uHaze, smoothstep(uHazeFrom, uHazeTo, length(vViewPosition)));`
const change = (code: string, by: Record<string, string>) => Object.entries(by).reduce((s, [a, b]) => { if (!s.includes(`#include <${a}>`)) throw Error(`no ${a}`); return s.replace(`#include <${a}>`, b) }, code)

export function coat(look: Look, table: DataTexture): { near: MeshStandardMaterial; depth: MeshDepthMaterial } {
  const uRows = { value: table }, near = new MeshStandardMaterial({ roughness: 1, metalness: 0 }), depth = new MeshDepthMaterial()
  near.onBeforeCompile = (s: WebGLProgramParametersWithUniforms) => {
    Object.assign(s.uniforms, { uRows, uHaze: look.haze, uHazeFrom: look.hazeFrom, uHazeTo: look.hazeTo, uNight: look.night, uWet: look.wet })
    s.vertexShader = change(s.vertexShader, {
      batching_pars_vertex: READ + HEAD,
      beginnormal_vertex: `int row = int(getIndirectIndex(gl_DrawID) + .5); mat4 bones = joints(row); vec3 objectNormal = normalize(vec3(dot(bones[0].xyz, normal), dot(bones[1].xyz, normal), dot(bones[2].xyz, normal)));`,
      begin_vertex: `vec4 rest = vec4(position, 1.); vec3 transformed = vec3(dot(bones[0], rest), dot(bones[1], rest), dot(bones[2], rest)); vRest = position; vPaint = aPaint; vGrain = vec2(aGrain.x * 4., aGrain.y); vTone = texelFetch(uRows, ivec2(${OWN}, row), 0); vTone2 = texelFetch(uRows, ivec2(${OWN + 1}, row), 0); vSelf = texelFetch(uRows, ivec2(${OWN + 2}, row), 0);`,
    })
    s.fragmentShader = change(s.fragmentShader, { common: '#include <common>' + INSIDE, color_fragment: COLOUR, roughnessmap_fragment: GLOSS, normal_fragment_maps: NORMAL, emissivemap_fragment: SHINE, opaque_fragment: END })
  }
  near.customProgramCacheKey = () => 'animals'
  depth.onBeforeCompile = (s: WebGLProgramParametersWithUniforms) => {
    s.uniforms.uRows = uRows; s.vertexShader = change(s.vertexShader, { batching_pars_vertex: READ + 'attribute vec4 aPaint;', begin_vertex: `int row = int(getIndirectIndex(gl_DrawID) + .5); mat4 bones = joints(row); vec4 rest = vec4(position, 1.); vec3 transformed = vec3(dot(bones[0], rest), dot(bones[1], rest), dot(bones[2], rest)); vec4 self = texelFetch(uRows, ivec2(${OWN + 2}, row), 0); if (self.x < .6 || (aPaint.a > .22 && aPaint.a < .38 && self.y < .5)) transformed = vec3(0., -1e3, 0.);` })
  }
  depth.customProgramCacheKey = () => 'animals-depth'
  return { near, depth }
}

/** A soft dark spot on the ground under each: where little light of the sky comes. `place`: x, y, z, how dark; `lie`: half its width and length, and how the ground rises along both. */
export function spots(count: number): { mesh: Mesh; place: Float32Array; lie: Float32Array; turn: Float32Array; changed: (n: number) => void; dispose: () => void } {
  const g = new InstancedBufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array([-1, 0, -1, 1, 0, -1, -1, 0, 1, 1, 0, 1]), 3)); g.setIndex([0, 2, 1, 1, 2, 3])
  const make = (name: string, each: number) => { const a = new InstancedBufferAttribute(new Float32Array(count * each), each); a.setUsage(DynamicDrawUsage); g.setAttribute(name, a); return a }, place = make('aPlace', 4), lie = make('aLie', 4), turn = make('aTurn', 2)
  const m = new ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: /* glsl */`attribute vec4 aPlace, aLie; attribute vec2 aTurn; varying vec2 vAt; varying float vDark;
      void main() { vec2 p = position.xz * aLie.xy; vAt = position.xz; vDark = aPlace.w; vec4 v = viewMatrix * vec4(aPlace.xyz + vec3(p.x * aTurn.x + p.y * aTurn.y, .025 + p.x * aLie.z + p.y * aLie.w, p.y * aTurn.x - p.x * aTurn.y), 1.); vDark *= 1. - smoothstep(60., 120., -v.z); gl_Position = vDark < .01 ? vec4(2., 2., 2., 1.) : projectionMatrix * v; }`,
    fragmentShader: /* glsl */`varying vec2 vAt; varying float vDark; void main() { float d = 1. - smoothstep(0., 1., length(vAt)); gl_FragColor = vec4(0., 0., 0., vDark * d * d * (3. - 2. * d) * .62); }`,
  })
  const mesh = new Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 2; g.instanceCount = 0
  return { mesh, place: place.array as Float32Array, lie: lie.array as Float32Array, turn: turn.array as Float32Array, changed: (n) => { g.instanceCount = n; if (n) place.needsUpdate = lie.needsUpdate = turn.needsUpdate = true }, dispose: () => { g.dispose(); m.dispose() } }
}
