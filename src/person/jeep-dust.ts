/** What the wheels throw up: dust from dry earth, spray from wet ground. One draw call, and none when nothing flies. */
import { DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial, type Scene } from 'three'
import type { Look } from '../world/parts'

const MANY = 150
export function createDust(scene: Scene, look: Look) {
  const plane = new PlaneGeometry(2, 2), g = new InstancedBufferGeometry(); g.index = plane.index; g.setAttribute('position', plane.getAttribute('position'))
  const make = () => new InstancedBufferAttribute(new Float32Array(MANY * 4), 4).setUsage(DynamicDrawUsage), place = make(), way = make(), kind = make()
  g.setAttribute('place', place); g.setAttribute('way', way); g.setAttribute('kind', kind); g.instanceCount = MANY
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { time: { value: 0 }, night: look.night, wind: look.wind },
    // place: x, y, z, when it began. way: metres a second, and how large. kind: 0 dust, 1 spray; how long; a random number; how thick.
    vertexShader: `attribute vec4 place, way, kind; uniform float time; uniform vec2 wind; varying vec2 at; varying float age, what, some, thick;
      void main() { float t = time - place.w; age = t / kind.y; what = kind.x; some = kind.z; thick = kind.w; at = position.xy; float on = step(0., age) * step(age, 1.);
        float slow = what > .5 ? t : (1. - exp(-t * 2.2)) / 2.2; vec3 p = place.xyz + way.xyz * slow; if (what > .5) p.y -= 4.9 * t * t; else p.xz += wind * t * .35;
        float far = way.w * (what > .5 ? .5 + age : .3 + 1.25 * sqrt(max(age, 0.))) * on, c = cos(some * 6.3 + age * .5), s = sin(some * 6.3 + age * .5);
        vec4 v = viewMatrix * vec4(p, 1.); v.xy += mat2(c, s, -s, c) * position.xy * far; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `uniform float night; varying vec2 at; varying float age, what, some, thick;
      float blot(vec2 p) { return sin(p.x * 3.1 + some * 9.) * sin(p.y * 3.7 + some * 5.) * .5 + sin(p.x * 7.3 - p.y * 5.1 + some * 13.) * .28 + sin(p.y * 11.7 + p.x * 4.1 + some * 3.) * .14; }
      void main() { float r = length(at), body = smoothstep(1., .05, r + blot(at) * .32), a = body * (1. - age) * (1. - age) * smoothstep(0., .08, age) * thick; if (a < .004) discard;
        vec3 c = what > .5 ? vec3(.80, .85, .88) : mix(vec3(.66, .54, .41), vec3(.80, .69, .55), some * .6 + .4 * at.y * body); gl_FragColor = vec4(c * mix(1., .1, night), a);
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new Mesh(g, material); mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 6; scene.add(mesh)
  let next = 0, last = -1e9
  return {
    /** One puff at a wheel. `hard`: 0..1. */
    puff(x: number, y: number, z: number, vx: number, vz: number, wet: boolean, hard: number) {
      const t = material.uniforms.time.value as number, r = Math.random, long = wet ? 0.35 + r() * 0.25 : 1.1 + hard * 1.3 + r() * 0.5, side = () => (r() - 0.5) * (wet ? 1.6 : 1.1)
      place.setXYZW(next, x + side() * 0.12, y + 0.06, z + side() * 0.12, t); way.setXYZW(next, vx * (wet ? 0.45 : 0.22) + side(), wet ? 1.1 + hard * 1.6 * r() : 0.35 + 0.7 * hard * r(), vz * (wet ? 0.45 : 0.22) + side(), wet ? 0.12 + 0.26 * hard * r() : 0.4 + 0.75 * hard); kind.setXYZW(next, wet ? 1 : 0, long, r(), wet ? 0.4 : 0.1 + 0.16 * hard)
      next = (next + 1) % MANY; last = Math.max(last, t + long); place.needsUpdate = way.needsUpdate = kind.needsUpdate = true
    },
    update(dt: number) { material.uniforms.time.value += dt; mesh.visible = (material.uniforms.time.value as number) < last },
    shift(x: number, z: number) { for (let i = 0; i < MANY; i++) { place.setX(i, place.getX(i) + x); place.setZ(i, place.getZ(i) + z) } place.needsUpdate = true },
    dispose() { mesh.removeFromParent(); g.dispose(); plane.dispose(); material.dispose() },
  }
}
