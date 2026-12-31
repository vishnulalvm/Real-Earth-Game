/** What steps leave for a moment: a little dust on dry earth, rings in the water. All of it is one draw call, and none when nothing is there. */
import { DoubleSide, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial, type Scene } from 'three'
import type { Look } from '../world/parts'

const MANY = 40
export function createTraces(scene: Scene, look: Look) {
  const plane = new PlaneGeometry(2, 2), g = new InstancedBufferGeometry(); g.index = plane.index; g.setAttribute('position', plane.getAttribute('position'))
  const place = new InstancedBufferAttribute(new Float32Array(MANY * 4), 4).setUsage(DynamicDrawUsage), kind = new InstancedBufferAttribute(new Float32Array(MANY * 4), 4).setUsage(DynamicDrawUsage)
  g.setAttribute('place', place); g.setAttribute('kind', kind); g.instanceCount = MANY
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, uniforms: { time: { value: 0 }, sun: look.sun, night: look.night },
    // place: x, y, z, when it began. kind: 0 dust, 1 ring; how large; how long; a random number.
    vertexShader: `attribute vec4 place, kind; uniform float time; varying vec2 at; varying float age, what, some;
      void main() { age = (time - place.w) / kind.z; what = kind.x; some = kind.w; at = position.xy; float on = step(0., age) * step(age, 1.), far = kind.y * (what > .5 ? .15 + .85 * sqrt(max(age, 0.)) : .35 + .65 * sqrt(max(age, 0.))) * on;
        vec3 p = place.xyz; vec4 v;
        if (what > .5) v = viewMatrix * vec4(p + vec3(position.x, 0., position.y) * far, 1.);
        else { p.y += .05 + age * .16; float c = cos(some * 6.), s = sin(some * 6.); v = viewMatrix * vec4(p, 1.); v.xy += mat2(c, s, -s, c) * position.xy * far; }
        gl_Position = projectionMatrix * v; }`,
    fragmentShader: `uniform float night; varying vec2 at; varying float age, what, some;
      float blot(vec2 p) { return sin(p.x * 3.1 + some * 9.) * sin(p.y * 3.7 + some * 5.) * .5 + sin(p.x * 7.3 - p.y * 5.1 + some * 3.) * .25; }
      void main() { float r = length(at), a; vec3 c;
        if (what > .5) { float w = mix(.22, .07, age); a = (1. - smoothstep(0., w, abs(r - 1. + w))) * (1. - age) * .32; c = vec3(.85, .93, .95); }
        else { a = (1. - smoothstep(.1, 1., r + blot(at) * .35)) * (1. - age) * smoothstep(0., .12, age) * .13; c = vec3(.72, .60, .46); }
        if (a < .004) discard; gl_FragColor = vec4(c * mix(1., .12, night), a);
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new Mesh(g, material); mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 5; scene.add(mesh)
  let next = 0, last = -1e9
  function add(x: number, y: number, z: number, what: 0 | 1, size: number, long: number): void { const t = material.uniforms.time.value as number; place.setXYZW(next, x, y, z, t); kind.setXYZW(next, what, size, long, Math.random()); next = (next + 1) % MANY; last = Math.max(last, t + long); place.needsUpdate = kind.needsUpdate = true }
  return {
    dust(x: number, y: number, z: number, hard: number) { const dry = 1 - look.wet.value; if (dry < 0.5) return; for (let i = 0; i < 2 + Math.round(hard * 3); i++) add(x + (Math.random() - 0.5) * 0.12, y, z + (Math.random() - 0.5) * 0.12, 0, (0.12 + 0.2 * hard) * (0.7 + Math.random() * 0.6), 0.6 + 0.7 * hard + Math.random() * 0.3) },
    ring(x: number, level: number, z: number, size: number) { add(x, level + 0.012, z, 1, size, 1.5) },
    update(dt: number) { material.uniforms.time.value += dt; mesh.visible = (material.uniforms.time.value as number) < last },
    shift(x: number, z: number) { for (let i = 0; i < MANY; i++) { place.setX(i, place.getX(i) + x); place.setZ(i, place.getZ(i) + z) } place.needsUpdate = true },
    dispose() { mesh.removeFromParent(); g.dispose(); plane.dispose(); material.dispose() },
  }
}
