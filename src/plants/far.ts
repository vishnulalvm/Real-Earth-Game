/** The picture of the far plants. The near ones are photographed once by the graphics card, so both always look alike. */
import { BufferAttribute, BufferGeometry, DoubleSide, LinearFilter, LinearMipmapLinearFilter, Mesh, OrthographicCamera, Scene, ShaderMaterial, Vector4, WebGLRenderTarget, type WebGLRenderer } from 'three'
import { FORMS, type Shape } from './shapes'
import { leafPicture } from './leaves'
import { VIEWS, VIEW_STEP } from './materials'
import { AMOUNTS, HANDHELD } from '../visit/device'

export const ACROSS = 10
const SIZE = AMOUNTS.plants

export function geometryOf(s: Shape): BufferGeometry {
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(s.position, 3)); g.setAttribute('normal', new BufferAttribute(s.normal, 3)); g.setAttribute('uv', new BufferAttribute(s.uv, 2)); g.setAttribute('aTone', new BufferAttribute(s.tone, 4, true)); g.setIndex(new BufferAttribute(s.index, 1))
  return g
}
const kept = new Map<string, BufferGeometry>()
/** The shape of a form is made once, when it is needed first, and all squares share it. */
export function formShape(form: number, fine: boolean): BufferGeometry { const key = `${form} ${fine}`; let g = kept.get(key); if (!g) kept.set(key, (g = geometryOf(FORMS[form].make(fine)))); return g }

/** For each form: height of its middle, half its size, and its first place in the picture. Known only after its picture was taken: until then the size is 0. */
export const SIZES: Vector4[] = FORMS.map((_, i) => new Vector4(0, 0, i * VIEWS, 0))
let target: WebGLRenderTarget | null = null, camera: OrthographicCamera, material: ShaderMaterial
const taken = new Set<number>()
let by: WebGLRenderer | null = null

export function farPicture(): WebGLRenderTarget {
  if (target) return target
  target = new WebGLRenderTarget(SIZE, SIZE, { magFilter: LinearFilter, minFilter: LinearMipmapLinearFilter, generateMipmaps: true, depthBuffer: true }); target.texture.anisotropy = 4
  camera = new OrthographicCamera(0, ACROSS, ACROSS, 0, -2, 2)
  // roots of the colours are stored, since 8 bits are too few for dark green
  material = new ShaderMaterial({
    side: DoubleSide, uniforms: { map: { value: leafPicture() } },
    vertexShader: 'attribute vec4 aTone; varying vec2 vAt; varying vec3 vTone; void main() { vAt = uv; vTone = aTone.rgb * 2. * (aTone.a > .01 ? .8 + .2 * normal.y : .8); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform sampler2D map; varying vec2 vAt; varying vec3 vTone; void main() { vec4 c = texture2D(map, vAt); if (c.a < .42) discard; gl_FragColor = vec4(sqrt(c.rgb * vTone), 1.); }',
  })
  return target
}
/** On a phone one form after the other, each in a picture of its own: all at once take a third of a second there. */
const AT_ONCE = HANDHELD ? 1 : Infinity; let last = -1e9
/** Takes the pictures of these forms, when they are not there yet. Called while the scene is drawn. True: some are still to be taken. */
export function takePictures(renderer: WebGLRenderer, forms: Iterable<number>): boolean {
  // another drawer (or the old one after it was lost) knows nothing of the pictures
  if (renderer !== by || (target && taken.size && !(renderer.properties as { has(o: object): boolean }).has(target))) { by = renderer; taken.clear() }
  const scene = new Scene(); let more = false
  for (const f of forms) {
    if (taken.has(f)) continue
    if (scene.children.length >= AT_ONCE * VIEWS || performance.now() - last < 12) { more = true; break }
    taken.add(f)
    const g = formShape(f, true), p = g.attributes.position; let lo = 1e9, hi = -1e9, r = 0
    for (let i = 0; i < p.count; i++) { lo = Math.min(lo, p.getY(i)); hi = Math.max(hi, p.getY(i)) }
    const middle = (Math.max(lo, 0) + hi) / 2; for (let i = 0; i < p.count; i++) if (p.getY(i) > -0.1) r = Math.max(r, Math.hypot(p.getX(i), p.getY(i) - middle, p.getZ(i)))
    SIZES[f].set(middle, r, f * VIEWS, 0)
    for (let v = 0; v < VIEWS; v++) {
      const m = new Mesh(g, material), k = 0.47 / r, a = v * VIEW_STEP, at = f * VIEWS + v
      m.rotation.x = a; m.scale.setScalar(k); m.position.set((at % ACROSS) + 0.5, Math.floor(at / ACROSS) + 0.5 - Math.cos(a) * middle * k, -Math.sin(a) * middle * k); m.frustumCulled = false; scene.add(m)
    }
  }
  if (!scene.children.length) return more
  const t = farPicture(), before = renderer.getRenderTarget(), shadows = renderer.shadowMap.autoUpdate, clears = renderer.autoClear
  renderer.shadowMap.autoUpdate = false; renderer.autoClear = false; renderer.setRenderTarget(t)
  if (taken.size === scene.children.length / VIEWS) { const a = renderer.getClearAlpha(); renderer.setClearAlpha(0); renderer.clear(); renderer.setClearAlpha(a) } else renderer.clearDepth()
  renderer.render(scene, camera); renderer.setRenderTarget(before); renderer.shadowMap.autoUpdate = shadows; renderer.autoClear = clears; if (AT_ONCE < Infinity) last = performance.now(); return more
}
