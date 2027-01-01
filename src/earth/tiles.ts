/** When one comes near, the picture of the Earth gets sharper with map tiles from our own server: coarse ones first, a few at a time, and freed again when they are not seen. */
import * as THREE from 'three'
import { placeAt } from '../world/geo'
import { AMOUNTS } from '../visit/device'
import type { Shared } from './globe'
import { LIGHT } from './shaders'
import { loadPicture } from './pictures'
import { spot, type Lens, type View } from './view'

const FIRST = 5, LAST = 12, ASKS = 6, KEPT = AMOUNTS.tiles, /** Heights in Earth radii between which the tiles come in. */ FAR = 0.52, NEAR = 0.3
interface Tile { key: string; z: number; x: number; y: number; middle: THREE.Vector3; wide: number; state: 'new' | 'asked' | 'there' | 'broken'; mesh: THREE.Mesh | null; show: { value: number }; seen: number; stop: AbortController | null; far: number }

const VERTEX = 'varying vec3 vN; varying vec2 vAt; void main(){ vN = position; vAt = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }'
const FRAGMENT = /* glsl */`${LIGHT}
uniform sampler2D uPic, uDay, uNight; uniform float uShow, uTiles, uFineness; varying vec3 vN; varying vec2 vAt;
void main(){
  vec3 n = normalize(vN); vec2 at = onMap(n), ax = mapSlope(n, dFdx(n)), ay = mapSlope(n, dFdy(n));
  float water; vec3 globe = softDay(textureGrad(uDay, at, ax, ay).rgb, water);
  vec3 c = texture(uPic, vAt).rgb;
  // The tiles are darker than the picture of the globe, and their sea is almost black: so make them lighter, and take the sea of the globe while one is still far away.
  float sea = smoothstep(.0, .012, c.b - max(c.r, c.g * .8)) * water;
  c = max(c - vec3(.0035, .0075, .0125), 0.) * vec3(1.95, 2.15, 2.05); c = c * (.80 + .35 * smoothstep(0., .22, lum(c))) / (1. + .22 * c); c = mix(vec3(lum(c)), c, vec3(.90, 1., .95));
  c = mix(c, globe, sea * mix(.95, .55, uFineness));
  // Seen from far, both have the same brightness on the whole.
  c *= mix(clamp((lum(globe) + .02) / (lum(textureLod(uPic, vAt, 6.).rgb) * 1.9 + .02), .7, 1.4), 1., .35 + .65 * uFineness);
  vec3 d = normalize(vN - cameraPosition);
  gl_FragColor = vec4(max(throughAir(litGround(c, townLights(textureGrad(uNight, at, ax, ay).rgb), sea, n, -d), n, d), 0.) * uOpen, 1.);
  #include <colorspace_fragment>
  gl_FragColor.a = uShow * uTiles;
}`

export interface Tiles { group: THREE.Group; /** `ahead`: a place to which one is flying: what will be seen there is loaded before. */ update(view: View, lens: Lens, dots: number, dt: number, ahead: View[] | null): void; waiting(): number; dispose(): void }
export function createTiles(shared: Shared, base = '/api/far/picture'): Tiles {
  const group = new THREE.Group(), all = new Map<string, Tile>(), uTiles = { value: 0 }, uFineness = { value: 0 }, eye = new THREE.Vector3(), v = new THREE.Vector3(), look = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3()
  let turn = 0, asked = 0, over = false
  const tileOf = (z: number, x: number, y: number): Tile => {
    const key = `${z}/${x}/${y}`; let t = all.get(key)
    if (!t) { const m = new THREE.Vector3(...spot(placeAt({ x: x + 0.5, y: y + 0.5 }, z))); let wide = 0; for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) wide = Math.max(wide, m.distanceTo(v.set(...spot(placeAt({ x: x + i, y: y + j }, z))))); t = { key, z, x, y, middle: m, wide, state: 'new', mesh: null, show: { value: 0 }, seen: 0, stop: null, far: 0 }; all.set(key, t) }
    return t
  }
  function build(t: Tile, picture: THREE.Texture) {
    // So many pieces that the edges of the tile follow the round Earth.
    const n = t.z < 7 ? 16 : 8, at = new Float32Array((n + 1) ** 2 * 3), uv = new Float32Array((n + 1) ** 2 * 2), index: number[] = []
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const k = j * (n + 1) + i; at.set(spot(placeAt({ x: t.x + i / n, y: t.y + j / n }, t.z)), k * 3); uv.set([i / n, j / n], k * 2); if (i < n && j < n) index.push(k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(at, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(index)
    t.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...shared, uPic: { value: picture }, uShow: t.show, uTiles, uFineness }, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthTest: false, depthWrite: false }))
    t.mesh.frustumCulled = false; t.mesh.renderOrder = 2 + t.z; t.mesh.visible = false; group.add(t.mesh)
  }
  const free = (t: Tile) => { t.stop?.abort(); if (t.mesh) { group.remove(t.mesh); t.mesh.geometry.dispose(); const m = t.mesh.material as THREE.ShaderMaterial; (m.uniforms.uPic.value as THREE.Texture).dispose(); m.dispose() } all.delete(t.key) }
  async function ask(t: Tile) {
    asked++; t.state = 'asked'; t.stop = new AbortController()
    try { const p = await loadPicture(`${base}/${t.key}`, t.stop.signal); if (over || all.get(t.key) !== t) p.dispose(); else { p.wrapS = p.wrapT = THREE.ClampToEdgeWrapping; build(t, p); t.state = 'there' } }
    catch { t.state = t.stop.signal.aborted ? 'new' : 'broken' }
    asked--
  }
  /** Which tiles does this view need? Those of all steps down to the finest, so that there is always something to see. */
  function needs(view: View, lens: Lens, dots: number, found: Map<string, Tile>) {
    const far = 1 + view.height, edge = Math.acos(1 / far); eye.set(...spot(view)).multiplyScalar(far); look.copy(eye).normalize().negate()
    const h = view.heading * Math.PI / 180, lon = view.lon * Math.PI / 180, e = new THREE.Vector3(-Math.sin(lon), 0, -Math.cos(lon)), north = new THREE.Vector3().crossVectors(e, look).negate(); right.copy(e).multiplyScalar(Math.cos(h)).addScaledVector(north, -Math.sin(h)); up.copy(north).multiplyScalar(Math.cos(h)).addScaledVector(e, Math.sin(h))
    const ks = Math.hypot(1, lens.side), ku = Math.hypot(1, lens.up)
    const visit = (z: number, x: number, y: number) => {
      const t = tileOf(z, x, y)
      if (-t.middle.dot(look) < Math.cos(Math.min(edge + 2 * Math.asin(Math.min(1, t.wide / 2)), Math.PI))) return
      v.copy(t.middle).sub(eye); const deep = v.dot(look), r = t.wide * 1.02
      if ((Math.abs(v.dot(right)) - deep * lens.side) / ks > r || (Math.abs(v.dot(up)) - deep * lens.up) / ku > r) return
      const near = Math.max(v.length() - t.wide * 0.8, view.height)
      if (z >= FIRST) { t.far = v.length(); found.set(t.key, t) }
      if (z < FIRST || (z < LAST && (t.wide * 1.41 / 256) / near / (2 * lens.up) * dots > AMOUNTS.tileDots)) for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) visit(z + 1, 2 * x + i, 2 * y + j)
    }
    visit(0, 0, 0)
  }
  return {
    group, waiting: () => asked,
    update(view, lens, dots, dt, ahead) {
      turn++
      const found = new Map<string, Tile>(), later = new Map<string, Tile>(), s = Math.min(1, Math.max(0, (FAR - view.height) / (FAR - NEAR)))
      uTiles.value = s * s * (3 - 2 * s); uFineness.value = Math.min(1, Math.max(0, (Math.log(0.25) - Math.log(view.height)) / (Math.log(0.25) - Math.log(0.03))))
      if (view.height < FAR) needs(view, lens, dots, found)
      for (const a of ahead ?? []) needs(a, lens, dots * 0.6, later)
      for (const t of found.values()) { t.seen = turn; if (t.state === 'there') t.show.value = Math.min(1, t.show.value + dt / 0.35) }
      for (const t of later.values()) t.seen = turn
      for (const t of all.values()) if (t.mesh) {
        // A tile that is covered by finer ones is not drawn.
        let hidden = !found.has(t.key)
        if (!hidden && t.z < LAST) { let kids = 0, full = 0; for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const k = found.get(`${t.z + 1}/${2 * t.x + i}/${2 * t.y + j}`); if (k) { kids++; if (k.show.value >= 1) full++ } } hidden = kids === 4 && full === 4 }
        t.mesh.visible = !hidden
      }
      // What is no longer needed is not waited for.
      for (const t of all.values()) if (t.state === 'asked' && t.seen < turn - 20) t.stop!.abort()
      if (asked < ASKS) { const wish = (m: Map<string, Tile>) => [...m.values()].filter((t) => t.state === 'new').sort((a, b) => a.z - b.z || a.far - b.far); for (const t of [...wish(found), ...wish(later)].slice(0, ASKS - asked)) void ask(t) }
      if (all.size > KEPT) { const old = [...all.values()].filter((t) => t.seen < turn && t.state !== 'asked').sort((a, b) => a.seen - b.seen); for (const t of old.slice(0, all.size - KEPT)) free(t) }
    },
    dispose() { over = true; for (const t of all.values()) free(t) },
  }
}
