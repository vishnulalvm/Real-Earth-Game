/**
 * The clouds of the Earth, painted once at the start into a cube of pictures by the graphics card, a few pieces a frame.
 * The real ones of now come from the server, see realClouds below. Where they cannot be had, these made-up ones stand in.
 * The card of a phone would need more than a minute for it. Phones, and computers that are too slow, take a small picture that tools/earth-clouds.mjs has painted with this same shader.
 */
import * as THREE from 'three'
import { NOISE } from './shaders'
import { spot } from './view'
import { translated } from '../visit/ready'
type Four = [number, number, number, number]
/** Low pressure: latitude, longitude, size and strength. They wind the clouds into spirals. */
const LOWS: Four[] = [
  [57, -28, 0.2, 1], [44, -52, 0.13, 0.8], [50, -168, 0.21, 1.05], [43, 163, 0.15, 0.9], [54, -137, 0.14, 0.85], [63, 22, 0.13, 0.6], [58, 88, 0.17, 0.55], [47, -95, 0.14, 0.5], [16, 139, 0.055, 0.9],
  [-52, 8, 0.2, 1], [-57, 62, 0.17, 1], [-47, 104, 0.18, 1], [-56, 150, 0.19, 0.95], [-49, -158, 0.2, 1], [-58, -108, 0.17, 0.9], [-46, -46, 0.17, 1], [-44, 178, 0.11, 0.7], [-17, 66, 0.06, 1],
]
/** Where it is usually clear or cloudy: latitude, longitude, size, less or more. So the deserts are open and the rain forests are not. */
const USUAL: Four[] = [
  [23, 8, 0.3, -0.34], [24, 28, 0.24, -0.34], [23, 46, 0.2, -0.32], [30, 62, 0.18, -0.22], [21, 78, 0.17, -0.3], [12, 77, 0.1, -0.12], [40, 95, 0.24, -0.16], [-25, 134, 0.26, -0.3], [-23, 20, 0.15, -0.2], [32, -108, 0.2, -0.24], [-22, -70, 0.1, -0.24], [38, 5, 0.14, -0.12],
  [-6, -62, 0.24, 0.17], [-3, 23, 0.2, 0.14], [-2, 115, 0.3, 0.17], [-18, -100, 0.2, 0.08], [-15, 3, 0.16, 0.08], [28, -128, 0.12, 0.08],
]
const list = (all: Four[]) => all.map(([lat, lon, size]) => new THREE.Vector4(...spot({ lat, lon }), size))

/** From the middle of the Earth through this point of the face that is painted. */
const OUTWARD = /* glsl */`
precision highp float; precision highp int;
varying vec2 vAt; uniform int uFace;
vec3 outward(){ float a = vAt.x, b = vAt.y; return normalize(uFace == 0 ? vec3(1., -b, -a) : uFace == 1 ? vec3(-1., -b, a) : uFace == 2 ? vec3(a, 1., b) : uFace == 3 ? vec3(a, -1., -b) : uFace == 4 ? vec3(a, -b, 1.) : vec3(-a, -b, -1.)); }
${NOISE}`
const PAINT = /* glsl */`${OUTWARD}
uniform vec4 uLow[${LOWS.length}], uUsual[${USUAL.length}]; uniform float uLowPower[${LOWS.length}], uUsualPower[${USUAL.length}];
float bell(float x){ return exp(-x * x); }
/** The wind, as a flow without sources: noise, lows, and the bands of the west and east winds. */
vec3 wind(vec3 n){
  float far = abs(n.y), mid = smoothstep(.22, .6, far);
  vec3 g = noised(n * 2.1 + 5.3).yzw * .16 * (.35 + mid) + noised(n * 4.7 + 31.7).yzw * .10 * (.35 + mid) + noised(n * 11. + 3.1).yzw * .035;
  g.y += -.42 * bell((far - .68) / .22) + .16 * bell((far - .22) / .16);
  for (int i = 0; i < ${LOWS.length}; i++) { vec3 d = n - uLow[i].xyz; float r = uLow[i].w; g += 2. * d / r * exp(-dot(d, d) / (r * r)) * uLowPower[i]; }
  return cross(n, g);
}
float usual(vec3 n){
  float lat = degrees(asin(clamp(n.y, -1., 1.))), wave = noise(n * 2.7 + 11.) * 9.;
  float c = .15 * bell((lat + 2. - wave) / 6.5) - .17 * bell((abs(lat) - 21. - wave) / 10.) + .19 * bell((lat - 53. - wave) / 13.) + .27 * bell((lat + 53. - wave) / 14.) + .06 * smoothstep(66., 80., abs(lat));
  for (int i = 0; i < ${USUAL.length}; i++) { vec3 d = n - uUsual[i].xyz; c += uUsualPower[i] * exp(-dot(d, d) / (uUsual[i].w * uUsual[i].w)); }
  return c;
}
/** Moist air is carried by the wind for some days. That draws it out into fronts, hooks and spirals, as in nature. */
float carried(vec3 n){
  vec3 p = n, part = n, late = n;
  for (int i = 0; i < 26; i++) { p = normalize(p - wind(p) * .016); if (i == 7) part = p; if (i == 15) late = p; }
  float lat = abs(n.y), u = usual(p) * .5 + usual(n) * .5;
  float big = layers(p * 3.3 + 4., 5), drawn = layers(late * 8.5 + 55., 6), fine = layers(part * 15. + 2., 6), edge = layers(n * 46. + 8., 5), t = big * .92 + drawn * .5 + fine * .34 + edge * .14 + u;
  float sheet = smoothstep(.0, .40, t) * (.58 + .75 * fine + .55 * drawn + .5 * edge + .30 * smoothstep(.2, .5, t));
  // High thin veils, drawn far out.
  float veil = smoothstep(-.04, .5, layers(p * 6.7 + 40., 5) * 1.1 + drawn * .5 + fine * .2 + u * .8) * .46;
  // Clusters of storms near the equator, and fields of small clouds over the warm seas: broken, in lines with the wind.
  float field = smoothstep(-.05, .22, layers(n * 6. + 70., 4) + u * .3 + .02) * (1. - smoothstep(.34, .66, lat));
  float cells = smoothstep(.10, .34, layers(mix(part, n, .6) * 120., 4) + .22 * layers(part * 34., 3)) * field * .6;
  float storm = smoothstep(.12, .42, fine * .9 + edge * .5 + u * 1.1) * bell((lat - .05) / .16) * .9;
  return max(max(sheet, veil), max(cells, storm));
}
void main(){
  vec3 n = outward();
  gl_FragColor = vec4(clamp(carried(n), 0., 1.), 0., 0., 1.);
}`

export interface Clouds { texture: THREE.CubeTexture; /** Paints the next pieces. True when all is there. */ paint(renderer: THREE.WebGLRenderer): boolean; dispose(): void }
/** A face is painted in so many pieces a side, and never more than so many pieces at once. */
const CUT = 8, MOST = 64
/** How many pieces come next: twice as many when the last ones were soon there, fewer when they took longer than three frames. Any card then works without long pauses, and never for long at a stretch. `frames`: for how long they were waited for. */
export const morePieces = (last: number, frames: number): number => (frames <= 2 ? Math.min(MOST, last * 2) : Math.max(1, Math.floor((last * 3) / frames)))
function paintCube(size: number, fragmentShader: string, uniforms: Record<string, THREE.IUniform>, done?: () => void): Clouds {
  const target = new THREE.WebGLCubeRenderTarget(size, { format: THREE.RedFormat, type: THREE.UnsignedByteType, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 4 })
  const material = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, fragmentShader, vertexShader: 'varying vec2 vAt; void main(){ vAt = position.xy; gl_Position = vec4(position.xy, 0., 1.); }', uniforms: { uFace: { value: 0 }, ...uniforms } })
  const scene = new THREE.Scene(), camera = new THREE.Camera(), sheet = new THREE.Mesh(screenSheet(), material); sheet.frustumCulled = false; scene.add(sheet)
  const all = 6 * CUT * CUT; let next = 0, many = 8, frames = 0, sent: WebGLSync | null = null, ready = false, asked = false, gone = false
  const free = () => { material.dispose(); sheet.geometry.dispose(); done?.() }
  return {
    texture: target.texture,
    paint(renderer) {
      if (next >= all) return true
      // The program is long. A phone needs up to a second to translate it: beside the drawing, so that the stars are there meanwhile.
      if (!asked) { asked = true; void translated(renderer, scene, camera, undefined, target).catch(() => {}).then(() => { ready = true }) } if (!ready) return false
      // Only when the last pieces are finished come new ones. All points sent at once hang a weak graphics card for seconds, and then the browser takes it away from the page.
      const gl = renderer.getContext() as WebGL2RenderingContext
      if (sent) { frames++; if (gl.getSyncParameter(sent, gl.SYNC_STATUS) !== gl.SIGNALED && frames < 240) return false; gl.deleteSync(sent); sent = null; many = morePieces(many, frames) }
      const before = renderer.getRenderTarget(), side = size / CUT, clear = renderer.autoClear; renderer.autoClear = false; target.scissorTest = true; target.viewport.set(0, 0, size, size)
      for (let i = 0; i < many && next < all; i++) {
        const k = next % (CUT * CUT), face = Math.floor(next / (CUT * CUT)); material.uniforms.uFace.value = face; target.scissor.set((k % CUT) * side, Math.floor(k / CUT) * side, side, side)
        // The smaller copies for looking from far away are made once, after the last piece.
        if (++next === all) target.texture.generateMipmaps = true
        renderer.setRenderTarget(target, face); renderer.render(scene, camera)
      }
      renderer.setRenderTarget(before); renderer.autoClear = clear; frames = 0; sent = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush()
      if (next >= all) { if (sent) gl.deleteSync(sent); sent = null; if (!gone) free() }
      return next >= all
    },
    dispose() { gone = true; target.dispose(); free() },
  }
}
export const createClouds = (size = 1536): Clouds => paintCube(size, PAINT, {
  uLow: { value: list(LOWS) }, uUsual: { value: list(USUAL) }, uUsualPower: { value: USUAL.map((u) => u[3]) },
  // North of the equator they turn against the clock, south of it with the clock.
  uLowPower: { value: LOWS.map(([lat, , wide, p]) => Math.sign(lat) * p * wide * 3.7) },
})

/**
 * The picture of the server has a point every 28 km, and its greys say how much of the ground is hidden. Painted as it is one would see its squares,
 * and a closed cloud would be a flat grey sheet. So it is bent a little, and gets the small shapes that it has no room for. What is clear stays clear.
 */
const REAL = /* glsl */`${OUTWARD}
uniform sampler2D uWorld; uniform vec2 uSize;
float known(vec3 n){ return textureLod(uWorld, vec2(atan(-n.z, n.x) * .15915494 + .5 + .5 / uSize.x, ((.5 - asin(clamp(n.y, -1., 1.)) * .31830989) * (uSize.y - 1.) + .5) / uSize.y), 0.).r; }
void main(){
  vec3 n = outward(), m = normalize(n + noised(n * 62. + 9.).yzw * .0016 + noised(n * 190. + 4.).yzw * .0009);
  float c = known(m), fine = layers(m * 46. + 3., 6), small = layers(m * 260. + 20., 4), thin = 4. * c * (1. - c);
  c = c * (1. + .34 * fine + .16 * small) + thin * (.62 * fine + .38 * small);
  gl_FragColor = vec4(clamp(c, 0., 1.), 0., 0., 1.);
}`
/** The clouds as they are now over the whole Earth. `size` as above. */
export async function realClouds(url: string, size: number, signal?: AbortSignal): Promise<Clouds> {
  const r = await fetch(url, { signal }); if (!r.ok) throw new Error(`${url}: ${r.status}`)
  const picture = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), t = new THREE.Texture(picture)
  t.format = THREE.RedFormat; t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true
  return paintCube(size, REAL, { uWorld: { value: t }, uSize: { value: new THREE.Vector2(picture.width, picture.height) } }, () => { t.dispose(); picture.close() })
}
/** The made-up clouds as a finished picture: six faces, one below the other. Each row lies as the graphics card has it. */
export async function loadClouds(url: string, signal?: AbortSignal): Promise<THREE.CubeTexture> {
  const r = await fetch(url, { signal }); if (!r.ok) throw new Error(`${url}: ${r.status}`)
  const sheet = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), side = sheet.width, faces = await Promise.all([0, 1, 2, 3, 4, 5].map((f) => createImageBitmap(sheet, 0, f * side, side, side))); sheet.close()
  const t = new THREE.CubeTexture(faces as unknown as HTMLImageElement[]), close = () => { for (const f of faces) f.close() }; t.format = THREE.RedFormat; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.flipY = false; t.anisotropy = 2; t.needsUpdate = true
  t.onUpdate = () => { close(); t.onUpdate = null }; t.addEventListener('dispose', close); return t
}
/** One triangle that covers the whole screen. */
export function screenSheet(): THREE.BufferGeometry { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); return g }
