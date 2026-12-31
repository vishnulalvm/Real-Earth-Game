/** The clouds of the Earth, painted once at the start into a cube of pictures by the graphics card, a few pieces a frame. We found no free cloud picture of NASA any more. */
import * as THREE from 'three'
import { NOISE } from './shaders'
import { spot } from './view'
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

const PAINT = /* glsl */`
precision highp float; precision highp int;
varying vec2 vAt; uniform int uFace; uniform vec4 uLow[${LOWS.length}], uUsual[${USUAL.length}]; uniform float uLowPower[${LOWS.length}], uUsualPower[${USUAL.length}];
${NOISE}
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
  float a = vAt.x, b = vAt.y;
  vec3 n = normalize(uFace == 0 ? vec3(1., -b, -a) : uFace == 1 ? vec3(-1., -b, a) : uFace == 2 ? vec3(a, 1., b) : uFace == 3 ? vec3(a, -1., -b) : uFace == 4 ? vec3(a, -b, 1.) : vec3(-a, -b, -1.));
  gl_FragColor = vec4(clamp(carried(n), 0., 1.), 0., 0., 1.);
}`

export interface Clouds { texture: THREE.CubeTexture; /** Paints the next piece. True when all is there. */ paint(renderer: THREE.WebGLRenderer): boolean; dispose(): void }
export function createClouds(size = 1536): Clouds {
  const target = new THREE.WebGLCubeRenderTarget(size, { format: THREE.RedFormat, type: THREE.UnsignedByteType, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 4 })
  const material = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, fragmentShader: PAINT, vertexShader: 'varying vec2 vAt; void main(){ vAt = position.xy; gl_Position = vec4(position.xy, 0., 1.); }',
    uniforms: {
      uFace: { value: 0 }, uLow: { value: list(LOWS) }, uUsual: { value: list(USUAL) }, uUsualPower: { value: USUAL.map((u) => u[3]) },
      // North of the equator they turn against the clock, south of it with the clock.
      uLowPower: { value: LOWS.map(([lat, , wide, p]) => Math.sign(lat) * p * wide * 3.7) },
    },
  })
  const scene = new THREE.Scene(), camera = new THREE.Camera(), sheet = new THREE.Mesh(screenSheet(), material); sheet.frustumCulled = false; scene.add(sheet)
  const cut = 4, all = 6 * cut * cut; let next = 0
  const free = () => { material.dispose(); sheet.geometry.dispose() }
  return {
    texture: target.texture,
    paint(renderer) {
      if (next >= all) return true
      const before = renderer.getRenderTarget(), side = size / cut, k = next % (cut * cut), clear = renderer.autoClear, face = Math.floor(next / (cut * cut))
      material.uniforms.uFace.value = face; target.scissorTest = true; target.scissor.set((k % cut) * side, Math.floor(k / cut) * side, side, side); target.viewport.set(0, 0, size, size)
      // The smaller copies for looking from far away are made once, after the last piece.
      if (++next === all) target.texture.generateMipmaps = true
      renderer.autoClear = false; renderer.setRenderTarget(target, face); renderer.render(scene, camera); renderer.setRenderTarget(before); renderer.autoClear = clear
      if (next === all) free()
      return next >= all
    },
    dispose() { target.dispose(); free() },
  }
}
/** One triangle that covers the whole screen. */
export function screenSheet(): THREE.BufferGeometry { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); return g }
