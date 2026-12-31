/** Fine stars, always the same ones, and a hint of the Milky Way made of very faint ones. */
import * as THREE from 'three'
export interface Stars { points: THREE.Points; uniforms: { uShow: { value: number }; uDots: { value: number } }; dispose(): void }
export function createStars(bright = 3000, faint = 9000): Stars {
  let seed = 20261231; const rand = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  const bell = () => (rand() + rand() + rand() + rand() - 2) / 1.15, all = bright + faint, at = new Float32Array(all * 3), tint = new Float32Array(all * 4), size = new Float32Array(all), v = new THREE.Vector3(), c = new THREE.Color()
  // The plane of the Milky Way lies across the sky.
  const tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(1.05, 0.4, 0.5))
  for (let i = 0; i < all; i++) {
    const milky = i >= bright || rand() < 0.25
    if (milky) { const a = rand() * 2 * Math.PI, core = Math.exp(-((a - 2.2) ** 2) / 1.2), lane = bell() * (0.09 + 0.1 * core); v.set(Math.cos(a), lane + 0.03 * Math.sin(a * 5) + (Math.abs(lane) < 0.02 ? 0.05 * Math.sign(lane) : 0), Math.sin(a)).normalize().applyQuaternion(tilt) }
    else { const y = rand() * 2 - 1, a = rand() * 2 * Math.PI, r = Math.sqrt(1 - y * y); v.set(r * Math.cos(a), y, r * Math.sin(a)) }
    v.toArray(at, i * 3)
    // Few are bright, most are hardly seen. Some a little blue, some a little warm.
    const m = i < bright ? 0.22 + 0.78 * rand() ** 4 : 0.07 + 0.13 * rand(), warm = rand(); c.setRGB(warm > 0.7 ? 1 : 0.8 + 0.2 * warm, 0.9, warm < 0.6 ? 1 : 0.78)
    tint.set([c.r, c.g, c.b, m], i * 4); size[i] = i < bright ? 1.0 + 1.6 * m : 1.1
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(at, 3)); g.setAttribute('tint', new THREE.BufferAttribute(tint, 4)); g.setAttribute('size', new THREE.BufferAttribute(size, 1))
  const uniforms = { uShow: { value: 0 }, uDots: { value: 1 } }
  const m = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
    // Far away in every direction: only the turn of the camera counts.
    vertexShader: 'attribute vec4 tint; attribute float size; uniform float uDots, uShow; varying vec4 vTint; void main(){ gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); float s = size * uDots; gl_PointSize = max(s, 1.) + 1.; vTint = vec4(tint.rgb, tint.a * uShow * min(s, 1.)); }',
    fragmentShader: 'varying vec4 vTint; void main(){ float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vTint.rgb, vTint.a * exp(-r * r * 2.6)); }',
  })
  const points = new THREE.Points(g, m); points.frustumCulled = false; points.renderOrder = 0
  return { points, uniforms, dispose() { g.dispose(); m.dispose() } }
}
