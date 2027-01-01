/**
 * The heaped clouds. A view through real thickness, with light that comes through from the sun, costs too much for each picture. So they are painted onto a map of the whole sky,
 * one narrow strip in each frame, and the sky goes softly from one finished painting to the next. One quarter of a millisecond instead of five.
 */
import { Color, HalfFloatType, LinearFilter, Mesh, OrthographicCamera, PlaneGeometry, RepeatWrapping, ClampToEdgeWrapping, Scene, ShaderMaterial, Vector2, Vector3, Vector4, WebGL3DRenderTarget, WebGLRenderTarget, type Data3DTexture, type Texture, type WebGLRenderer } from 'three'
import { AMOUNTS } from '../visit/device'
import { SHADE_GLSL, type Shade } from './shade'

const [W, H] = AMOUNTS.heaps, PUFF = 64
const FLAT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }'
/** Round cells in three directions, small ones on large ones, like a cauliflower. It repeats at its sides. */
const PUFFS = /* glsl */ `varying vec2 vUv; uniform float uSlice;
vec3 lot(vec3 p, float per){ p = mod(p, per); vec3 q = fract(p * vec3(.1031, .1030, .0973) + per * .0171); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yxx) * q.zyx); }
float cells(vec3 p, float per){ vec3 i = floor(p), f = fract(p); float d = 1.; for (int z = -1; z < 2; z++) for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec3 o = vec3(x, y, z), q = o + lot(i + o, per) - f; d = min(d, dot(q, q)); } return 1. - sqrt(d); }
void main(){ vec3 p = vec3(vUv, uSlice); gl_FragColor = vec4(cells(p * 4., 4.) * .58 + cells(p * 8., 8.) * .28 + cells(p * 16., 16.) * .14, 0., 0., 1.); }`
const PAINT = /* glsl */ `precision highp sampler3D; varying vec2 vUv; uniform sampler3D uPuffs; uniform vec3 uEye, uLight, uLit, uSoft, uUnder; uniform vec2 uLayer; ${SHADE_GLSL}
float level; float lod;
/** How far inside the outline of a cloud: its height grows with the value of the map, its underside is flat. */
float outline(vec2 p, float h){ return min((cloudBody(p, lod) - level) * 6.5, 1.25) - h * 1.05 - (1. - smoothstep(0., .07, h)) * .16; }
float dense(vec3 q, float h, float edge){ float big = texture(uPuffs, q / 1500.).r, small = texture(uPuffs, q / 420.).r; return edge - (1. - big) * .95 - (1. - small) * .3 + .48; }
void main(){
  float az = vUv.x * 6.2831853, el = pow(vUv.y, 1.6) * 1.5707963; vec3 d = vec3(cos(el) * cos(az), sin(el), cos(el) * sin(az));
  float k = 1. / (d.y + .011), base = max(uLayer.x - uEye.y, 60.), thick = uLayer.y, t0 = base * k; if (t0 > 60000.) { gl_FragColor = vec4(0.); return; }
  level = uCloudAt.z; lod = clamp(log2(t0 * .0021 / 9.8 * (1. + .12 * k)), 0., 4.); vec2 from = uEye.xz - uCloudAt.xy;
  float n = mix(72., 34., smoothstep(.06, .6, d.y)), wide = 1. / n, h = wide * .5, stride = thick * k; vec3 sum = vec3(0.); float left = 1., toLight = max(dot(d, uLight), 0.), silver = pow(toLight, 12.) * 1.3, closed = smoothstep(.45, .3, level); bool inside = false; int empty = 0;
  for (int i = 0; i < 120; i++) {
    if (h > 1.) break;
    vec2 p = from + d.xz * k * (base + h * thick); float edge = outline(p, h), a = edge < -.1 ? -1. : dense(vec3(p.x, h * thick, p.y), h, edge);
    if (a <= 0.) { if (inside && ++empty > 6) inside = false; h += inside ? wide * .25 : wide; continue; }
    // the first point inside a cloud: go back and come in with small steps, for a clean edge
    if (!inside) { inside = true; empty = 0; h = max(h - wide * .75, 0.); continue; }
    empty = 0; float thickness = 0., step = 60.; vec3 q = vec3(p.x, h * thick, p.y);
    for (int j = 0; j < 4; j++) { q += uLight * step; float g = q.y / thick; if (g > 1.2) break; float e = outline(q.xz, g); if (e > -.1) thickness += max(j < 2 ? dense(q, g, e) : e - .18, 0.) * step; step *= 1.7; }
    float lit = .72 * exp(-thickness * .016) + .28 * exp(-thickness * .0035);
    vec3 c = uLit * lit * (1. + silver * left) * (.82 + .18 * smoothstep(0., .25, a)) + mix(uUnder, uSoft, smoothstep(.05, .8, h)) * (1. - .16 * smoothstep(0., .6, a) * (1. - h));
    // a closed layer: dark where it is thick, light where it is thin, or it would be a flat grey wall
    if (closed > 0.) { float heavy = smoothstep(.41, .62, cloudBody(p, lod)) * .6 + (1. - textureLod(uCloudMap, p / 4300. + .2, lod + 1.).g) * .42 + (1. - texture(uPuffs, q / 900.).r) * .2; c *= mix(1., 1.42 - .78 * heavy, closed); }
    float s = 1. - exp(-min(a, .8) * stride * wide * .25 * .05); sum += c * s * left; left *= 1. - s; if (left < .02) { left = 0.; break; } h += wide * .25;
  }
  gl_FragColor = vec4(sum, 1. - left) * smoothstep(60000., 30000., t0); }`

export interface Heaps {
  uniforms: { uEye: { value: Vector3 }; uLight: { value: Vector3 }; uLit: { value: Color }; uSoft: { value: Color }; uUnder: { value: Color }; uLayer: { value: Vector2 } }
  /** Paints one of `strips` strips and tells the sky what to show. `fresh`: something jumped, so all of it is painted at once. */
  update: (strips: number, sky: { uHeapA: { value: Texture | null }; uHeapB: { value: Texture | null }; uWasA: { value: Vector4 }; uWasB: { value: Vector4 }; uTurn: { value: number } }, fresh: boolean) => void
  dispose: () => void
}
export function makeHeaps(renderer: WebGLRenderer, shade: Shade): Heaps {
  const scene = new Scene(), eye = new OrthographicCamera(), quad = new Mesh(new PlaneGeometry(2, 2)); quad.frustumCulled = false; scene.add(quad)
  /** Draws without leaving a trace in the state of the page. */
  const paint = (target: WebGLRenderTarget, slice = 0) => {
    const before = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate, clear = renderer.autoClear; renderer.shadowMap.autoUpdate = false; renderer.autoClear = false
    renderer.setRenderTarget(target, slice); renderer.render(scene, eye); renderer.setRenderTarget(before); renderer.shadowMap.autoUpdate = auto; renderer.autoClear = clear
  }
  const puffs = new WebGL3DRenderTarget(PUFF, PUFF, PUFF, { depthBuffer: false, magFilter: LinearFilter, minFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: RepeatWrapping }), slice = { value: 0 }; (puffs.texture as Data3DTexture).wrapR = RepeatWrapping
  const first = new ShaderMaterial({ uniforms: { uSlice: slice }, vertexShader: FLAT, fragmentShader: PUFFS, depthTest: false, depthWrite: false, toneMapped: false }); quad.material = first
  for (let i = 0; i < PUFF; i++) { slice.value = (i + 0.5) / PUFF; paint(puffs, i) } first.dispose()

  const wanted = { uEye: { value: new Vector3() }, uLight: { value: new Vector3(0, 1, 0) }, uLit: { value: new Color() }, uSoft: { value: new Color() }, uUnder: { value: new Color() }, uLayer: { value: new Vector2() } }
  // what is painted with stays the same until a painting is finished, or its strips would not fit together
  const used = { uEye: { value: new Vector3() }, uLight: { value: new Vector3() }, uLit: { value: new Color() }, uSoft: { value: new Color() }, uUnder: { value: new Color() }, uLayer: { value: new Vector2() }, uCloudAt: { value: new Vector4() } }
  const material = new ShaderMaterial({ uniforms: { ...used, uCloudMap: shade.uCloudMap, uCloudSlant: shade.uCloudSlant, uPuffs: { value: puffs.texture } }, vertexShader: FLAT, fragmentShader: PAINT, depthTest: false, depthWrite: false, toneMapped: false }); quad.material = material
  const make = () => ({ target: new WebGLRenderTarget(W, H, { depthBuffer: false, type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: ClampToEdgeWrapping }), was: new Vector4() }), three = [make(), make(), make()] as const
  let [old, now, next] = three as readonly [typeof three[0], typeof three[0], typeof three[0]], strip = 0
  const begin = () => { for (const k of ['uEye', 'uLight', 'uLit', 'uSoft', 'uUnder', 'uLayer'] as const) (used[k].value as Vector3).copy(wanted[k].value as Vector3); used.uCloudAt.value.copy(shade.uCloudAt.value); next.was.set(used.uEye.value.x - used.uCloudAt.value.x, used.uEye.value.z - used.uCloudAt.value.y, 0, 0) }
  const part = (target: WebGLRenderTarget, from: number, to: number) => { target.scissorTest = true; target.scissor.set(from, 0, to - from, H); paint(target) }
  const turn = () => { [old, now, next] = [now, next, old]; strip = 0 }
  return {
    uniforms: wanted,
    update: (strips, sky, fresh) => {
      if (fresh) { begin(); part(next.target, 0, W); turn(); begin(); part(next.target, 0, W); turn() }
      if (strip === 0) begin()
      part(next.target, Math.floor((strip * W) / strips), Math.floor(((strip + 1) * W) / strips)); strip++
      sky.uHeapA.value = old.target.texture; sky.uHeapB.value = now.target.texture; sky.uWasA.value.copy(old.was); sky.uWasB.value.copy(now.was); sky.uTurn.value = strip / strips
      if (strip >= strips) turn()
    },
    dispose: () => { quad.geometry.dispose(); material.dispose(); puffs.dispose(); for (const t of three) t.target.dispose() },
  }
}
