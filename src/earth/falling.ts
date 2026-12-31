/** Clouds that one falls through on the way down: three thin sheets over the place, at different heights. They are there only during the flight. */
import * as THREE from 'three'
import type { Place } from '../world/geo'
import { LIGHT, NOISE } from './shaders'
import type { Shared } from './globe'
import { RADIUS_KM, spot, stand } from './view'
/** Kilometres above the ground. */
const SHEETS = [420, 210, 105]
export interface Falling { group: THREE.Group; over(p: Place | null): void; update(height: number): void; dispose(): void }
export function createFalling(shared: Shared): Falling {
  const group = new THREE.Group(), plane = new THREE.PlaneGeometry(2, 2); group.visible = false
  const sheets = SHEETS.map((km, i) => {
    const m = new THREE.Mesh(plane, new THREE.ShaderMaterial({
      uniforms: { ...shared, uThick: { value: 0 }, uOwn: { value: i * 17.3 + 3 }, uUp: { value: new THREE.Vector3() } }, transparent: true, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vAt; void main(){ vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: /* glsl */`${LIGHT} ${NOISE} varying vec2 vAt; uniform float uThick, uOwn; uniform vec3 uUp;
        void main(){
          float r = length(vAt); if (r > 1. || uThick <= 0.) discard;
          vec3 p = vec3(vAt * 3.4, uOwn); float bend = layers(p * .8 + 9., 3), f = layers(p + bend * 1.3, 6), f2 = layers(p + bend * 1.3 + vec3(uSun.x, uSun.y, 0.) * .12, 3);
          float c = smoothstep(-.02, .42, f + .07) * (1. - smoothstep(.55, 1., r));
          float s = dot(uUp, uSun);
          gl_FragColor = vec4((sunlight(s + .05) * (.86 + .5 * (f - f2)) + vec3(.042, .060, .095)) * uOpen, 1.);
          #include <colorspace_fragment>
          gl_FragColor.a = c * uThick;
        }`,
    }))
    m.renderOrder = 60 + i; m.frustumCulled = false; group.add(m); return { m, km }
  })
  return {
    group,
    over(p) {
      group.visible = !!p; if (!p) return
      const s = spot(p), q = stand({ ...p, heading: 0 })
      for (const { m, km } of sheets) { m.position.set(...s).multiplyScalar(1 + km / RADIUS_KM); m.quaternion.set(...q); m.scale.setScalar(km * 5.5 / RADIUS_KM); (m.material as THREE.ShaderMaterial).uniforms.uUp.value.set(...s) }
    },
    update(height) {
      if (!group.visible) return
      // It comes in from far, gets thick, and is thin again when one goes through it.
      for (const { m, km } of sheets) { const h = height * RADIUS_KM / km, k = THREE.MathUtils.smoothstep(h, 1.0, 1.35) * (1 - THREE.MathUtils.smoothstep(h, 2.2, 6)); (m.material as THREE.ShaderMaterial).uniforms.uThick.value = k * 0.85; m.visible = k > 0.002 }
    },
    dispose() { plane.dispose(); for (const { m } of sheets) (m.material as THREE.Material).dispose() },
  }
}
