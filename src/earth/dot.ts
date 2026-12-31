/** The blue dot that says "here": it drops onto the Earth, and one ring spreads out. The only colour of our own. */
import * as THREE from 'three'
import type { Place } from '../world/geo'
import { spot } from './view'
export const DROP = 0.6
export interface Dot { group: THREE.Group; set(p: Place | null): void; update(dt: number, camera: THREE.Vector3, perDot: number): void; dispose(): void }
export function createDot(calm: boolean): Dot {
  const plane = new THREE.PlaneGeometry(2, 2), group = new THREE.Group(), at = new THREE.Vector3(1, 0, 0), look = new THREE.Vector3(), z = new THREE.Vector3(0, 0, 1), u = { uFall: { value: 0 }, uShow: { value: 0 }, uRing: { value: 0 } }
  const paint = (fragment: string) => new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'varying vec2 vAt; void main(){ vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec2 vAt; uniform float uFall, uShow, uRing; void main(){ float r = length(vAt), w = fwidth(r); ${fragment} }` })
  const dot = new THREE.Mesh(plane, paint('float white = 1. - smoothstep(.62 - w, .62 + w, r), blue = 1. - smoothstep(.45 - w, .45 + w, r), shade = (1. - smoothstep(.5, 1., r)) * .35; gl_FragColor = vec4(mix(vec3(1.), vec3(.10, .45, .95), blue) * white, max(white, shade) * uShow);'))
  const ring = new THREE.Mesh(plane, paint('float at = mix(.12, .92, uRing), wide = mix(.10, .03, uRing); gl_FragColor = vec4(.45, .72, 1., (1. - smoothstep(wide, wide + max(w, .03), abs(r - at))) * uShow * (1. - uRing) * step(.001, uRing));'))
  dot.renderOrder = 71; ring.renderOrder = 70; dot.frustumCulled = ring.frustumCulled = false; group.add(ring, dot); group.visible = false
  let age = 9, on = false
  return {
    group,
    set(p) { on = !!p; if (p) { at.set(...spot(p)); age = calm ? DROP : 0; group.visible = true } },
    update(dt, camera, perDot) {
      if (!group.visible) return
      age += dt; const t = Math.min(1, age / (DROP * 0.55)), fall = 1 - (1 - t) ** 3, away = camera.distanceTo(at), size = away * perDot
      u.uShow.value = Math.max(0, Math.min(1, u.uShow.value + (on ? dt / 0.12 : -dt / 0.25))); if (!on && !u.uShow.value) group.visible = false
      const r = Math.min(1, Math.max(0, (age - DROP * 0.45) / (DROP * 1.3))); u.uRing.value = 1 - (1 - r) ** 2
      dot.position.copy(at).multiplyScalar(1 + (1 - fall) * size * 70); dot.scale.setScalar(size * 11 * (1.6 - 0.6 * fall)); dot.lookAt(camera)
      ring.position.copy(at); ring.scale.setScalar(size * 62); ring.quaternion.setFromUnitVectors(z, at)
      // Behind the Earth it is not seen.
      const front = look.copy(at).dot(camera) > 1; dot.visible = front; ring.visible = front && u.uRing.value < 1
    },
    dispose() { plane.dispose(); (dot.material as THREE.Material).dispose(); (ring.material as THREE.Material).dispose() },
  }
}
