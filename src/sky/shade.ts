/** The clouds as a map from above: the sky draws them from it, and the land can take their shadows from the same map, so both fit together. */
import { HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Mesh, OrthographicCamera, PlaneGeometry, RepeatWrapping, Scene, ShaderMaterial, Vector2, Vector4, WebGLRenderTarget, type Texture, type Vector3, type WebGLRenderer } from 'three'
import { along } from './numbers'

/** After so many metres the clouds repeat. The way they have drifted is kept below this, so that the numbers stay exact. */
export const REPEAT = 40_000
export interface Shade {
  uCloudMap: { value: Texture }
  /** How far the clouds have drifted (x, z in metres), above which value of the map there is a cloud, and how dark its shadow is (0..1). */
  uCloudAt: { value: Vector4 }
  /** How far the shadow lies from under the cloud, in metres, from the slant of the sun. */
  uCloudSlant: { value: Vector2 }
}
/**
 * For the shader of the land. Put the uniforms of `sky.shade` into it, and multiply only the light of the sun:
 *   directLight.color *= cloudShade(worldPosition.xz);   // 1 in the sun .. 0 in deep shadow
 */
export const SHADE_GLSL = /* glsl */ `
uniform sampler2D uCloudMap; uniform vec4 uCloudAt; uniform vec2 uCloudSlant;
float cloudBody(vec2 p, float lod){ return textureLod(uCloudMap, p / 10000., lod).r * .72 + textureLod(uCloudMap, p / ${REPEAT}., 0.).a * .28; }
float cloudShade(vec2 p){ return 1. - uCloudAt.w * smoothstep(0., .09, cloudBody(p + uCloudSlant - uCloudAt.xy, 1.5) - uCloudAt.z); }`

/** The value of the map above which so much of the sky is cloud: measured on the finished map. */
const LEVEL = [[0, 0.76], [0.05, 0.61], [0.15, 0.57], [0.3, 0.535], [0.5, 0.5], [0.7, 0.455], [0.85, 0.4], [0.95, 0.31], [1, 0.16]] as const
export const levelFor = (cover: number): number => along(LEVEL, cover)

const BAKE = /* glsl */ `varying vec2 vUv;
vec2 pair(vec2 p, float per){ p = mod(p, per); vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973) + per * .0137); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float smooth2(vec2 p, float per){ vec2 i = floor(p), f = fract(p), u = f * f * f * (f * (f * 6. - 15.) + 10.); vec2 e = vec2(1., 0.);
  float a = dot(pair(i, per) * 2. - 1., f), b = dot(pair(i + e, per) * 2. - 1., f - e), c = dot(pair(i + e.yx, per) * 2. - 1., f - e.yx), d = dot(pair(i + 1., per) * 2. - 1., f - 1.);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y) * .75 + .5; }
float puffs(vec2 p, float per){ vec2 i = floor(p), f = fract(p); float d = 1.; for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 o = vec2(x, y), q = o + pair(i + o, per) - f; d = min(d, dot(q, q)); } return 1. - sqrt(d); }
float soft(vec2 uv, float per, int n){ float s = 0., a = .5, all = 0.; for (int i = 0; i < n; i++) { s += a * smooth2(uv * per, per); all += a; a *= .5; per *= 2.; } return s / all; }
float heaps(vec2 uv, float per){ return puffs(uv * per, per) * .6 + puffs(uv * per * 2., per * 2.) * .27 + puffs(uv * per * 4., per * 4.) * .13; }
void main(){
  float r = soft(vUv, 5., 5), h = heaps(vUv, 9.);
  // thin high clouds: long threads, bent by the wind
  vec2 bend = vec2(soft(vUv + .31, 3., 3), soft(vUv + .77, 4., 3)) - .5, w = vUv + bend * .22;
  float threads = 0., a = .5, per = 4.; for (int i = 0; i < 5; i++) { threads += a * smooth2(vec2(w.x * per, w.y * per * 4.), per); per *= 2.; a *= .52; }
  gl_FragColor = vec4(clamp(r * .62 + h * .42 - .02, 0., 1.), heaps(vUv + .5, 12.), threads * soft(vUv, 3., 2) * 1.9, soft(vUv + .13, 5., 3));
}`

/** Draws the map of the clouds once, on the graphics card. A few milliseconds. */
export function bakeClouds(renderer: WebGLRenderer): WebGLRenderTarget {
  const target = new WebGLRenderTarget(1024, 1024, { depthBuffer: false, wrapS: RepeatWrapping, wrapT: RepeatWrapping, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true, type: HalfFloatType })
  const material = new ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, fragmentShader: BAKE, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }' })
  const scene = new Scene(), quad = new Mesh(new PlaneGeometry(2, 2), material), before = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate; quad.frustumCulled = false; scene.add(quad)
  renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(target); renderer.render(scene, new OrthographicCamera()); renderer.setRenderTarget(before); renderer.shadowMap.autoUpdate = auto
  quad.geometry.dispose(); material.dispose(); return target
}
export const makeShade = (map: Texture): Shade => ({ uCloudMap: { value: map }, uCloudAt: { value: new Vector4(0, 0, levelFor(0.2), 0) }, uCloudSlant: { value: new Vector2() } })
/** Sets where the shadows lie: `sun` points to the sun, `base` is the height of the clouds over the land. */
export function slant(shade: Shade, sun: Vector3, base: number): void { const k = base / Math.max(sun.y, 0.12); shade.uCloudSlant.value.set(sun.x * k, sun.z * k) }
