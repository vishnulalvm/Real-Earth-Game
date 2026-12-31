/** The ball of the Earth, and over it the clouds and the air. Both are reckoned for each point of the screen, so the edge is round and smooth at any size. */
import * as THREE from 'three'
import { screenSheet } from './clouds'
import { LIGHT, NOISE, RAY_VERTEX } from './shaders'

/** Numbers that all parts share. */
export interface Shared { [name: string]: THREE.IUniform; uSun: THREE.IUniform<THREE.Vector3>; uOpen: THREE.IUniform<number>; uCloudy: THREE.IUniform<number>; /** 0 far away, 1 close to the ground. */ uNear: THREE.IUniform<number>; /** 0 the lights of the towns, 1 moonlight on the ground: for the night from close by. */ uMoon: THREE.IUniform<number>; uClouds: THREE.IUniform<THREE.CubeTexture | null>; uDrift: THREE.IUniform<THREE.Matrix3>; uUnproject: THREE.IUniform<THREE.Matrix4>; uFacing: THREE.IUniform<THREE.Matrix3>; uDay: THREE.IUniform<THREE.Texture | null>; uDaySharp: THREE.IUniform<THREE.Texture | null>; uNight: THREE.IUniform<THREE.Texture | null>; uNightSharp: THREE.IUniform<THREE.Texture | null>; uSharp: THREE.IUniform<number>; uDetail: THREE.IUniform<number> }
export const makeShared = (): Shared => ({
  uSun: { value: new THREE.Vector3(1, 0, 0) }, uOpen: { value: 0 }, uCloudy: { value: 1 }, uNear: { value: 0 }, uMoon: { value: 0 }, uClouds: { value: null }, uDrift: { value: new THREE.Matrix3() }, uUnproject: { value: new THREE.Matrix4() }, uFacing: { value: new THREE.Matrix3() },
  uDay: { value: null }, uDaySharp: { value: null }, uNight: { value: null }, uNightSharp: { value: null }, uSharp: { value: 0 }, uDetail: { value: 0 },
})

/** Where the ray meets the Earth, or passes it nearest. */
const MEET = /* glsl */`
varying vec3 vRay;
void meet(out vec3 n, out vec3 d, out float past){
  d = normalize(vRay); float b = dot(cameraPosition, d); vec3 q = cameraPosition - b * d; past = length(q);
  n = past >= 1. ? q / past : normalize(cameraPosition + d * (-b - sqrt(1. - past * past)));
}`

const GROUND = /* glsl */`${LIGHT}
uniform sampler2D uDay, uDaySharp, uNight, uNightSharp; uniform float uSharp; ${MEET}
void main(){
  vec3 n, d; float past; meet(n, d, past);
  float wide = max(fwidth(past), 1e-7), cover = clamp((1. - past) / wide + .5, 0., 1.);
  vec3 nx = dFdx(n), ny = dFdy(n);
  if (cover <= 0. || dot(cameraPosition, d) > 0.) discard;
  vec2 at = onMap(n), ax = mapSlope(n, nx), ay = mapSlope(n, ny);
  vec3 day = textureGrad(uDay, at, ax, ay).rgb, night = textureGrad(uNight, at, ax, ay).rgb;
  if (uSharp > 0.) { day = mix(day, textureGrad(uDaySharp, at, ax * .8, ay * .8).rgb, uSharp); night = mix(night, textureGrad(uNightSharp, at, ax, ay).rgb, uSharp); }
  float water; day = softDay(day, water);
  gl_FragColor = vec4(max(throughAir(litGround(day, townLights(night), water, n, -d), n, d), 0.) * uOpen, 1.);
  #include <colorspace_fragment>
  gl_FragColor *= cover;
}`

const AIR = /* glsl */`${LIGHT} ${NOISE} uniform float uDetail; ${MEET}
void main(){
  vec3 n, d; float past; meet(n, d, past);
  float over = past - 1., wide = max(fwidth(past), 1e-7), ball = clamp(-over / wide + .5, 0., 1.);
  if (over > .06 || dot(cameraPosition, d) > 0.) discard;
  float s = dot(n, uSun); vec4 rim = vec4(0.);
  if (ball < 1.) {
    // Beside the Earth: only air, a thin blue line that is brighter towards the sun.
    gl_FragColor = vec4(airLight(sqrt(6.28318 / HIGH) * exp(-max(over, 0.) / HIGH), s, d) * uOpen, 1.);
    #include <colorspace_fragment>
    rim = vec4(gl_FragColor.rgb, max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b))) * (1. - ball);
    if (ball <= 0.) { gl_FragColor = rim; return; }
  }
  float c = cloudAt(n);
  if (uDetail > 0.) c = clamp(c + uDetail * c * (1.2 - c) * 1.6 * (layers(n * 210., 4) + .4 * layers(n * 900., 3)), 0., 1.);
  vec3 side = normalize(uSun - n * s + 1e-5);
  // Where the cloud gets thicker towards the sun it lies in its own shadow: that makes it a body.
  float rise = cloudAt(normalize(n + side * .006)) - cloudAt(normalize(n - side * .003));
  float body = clamp(1. - rise * 1.15 * (1.25 - max(s, 0.)), .45, 1.25);
  vec3 lit = sunlight(s + .02) * vec3(.93, .95, .97) * body * (.70 + .30 * c) + vec3(.30, .42, .62) * mix(.012, .11, uMoon);
  c = min(c * (.45 + .62 * smoothstep(0., .8, c)), .96) * uCloudy * ball;
  gl_FragColor = vec4(max(throughAir(lit, n, d), 0.) * uOpen, 1.);
  #include <colorspace_fragment>
  gl_FragColor = gl_FragColor * c + rim;
}`

const premultiplied = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor } as const
export function createGlobe(shared: Shared): { ground: THREE.Mesh; air: THREE.Mesh; dispose(): void } {
  const sheet = screenSheet(), make = (fragmentShader: string, order: number) => { const m = new THREE.Mesh(sheet, new THREE.ShaderMaterial({ uniforms: shared, vertexShader: RAY_VERTEX, fragmentShader, ...premultiplied })); m.frustumCulled = false; m.renderOrder = order; return m }
  const ground = make(GROUND, 1), air = make(AIR, 50)
  return { ground, air, dispose() { sheet.dispose(); (ground.material as THREE.Material).dispose(); (air.material as THREE.Material).dispose() } }
}
