/** The jeep as one sees it: three draw calls (body, five wheels, the wheel for the hands), dusty paint, and lamps. */
import { Color, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Object3D, Quaternion, SpotLight, Vector3, Vector4, type BufferGeometry, type Scene } from 'three'
import type { Look } from '../world/parts'
import { HANDS, SIZE } from './jeep-feel'
import type { Wheel } from './jeep-rules'
import { handShape, jeepShape, wheelShape } from './jeep-shape'

export type JeepLook = ReturnType<typeof createLook>
/** The three shapes. All jeeps of the world can share them. */
export interface JeepShapes { body: BufferGeometry; wheel: BufferGeometry; hand: BufferGeometry }
/** `shared`: the jeep of somebody else. It takes the shapes of the own one, and its lamps only glow: a second beam of light would cost in every point of the land. */
/** `ready`: the shapes of the own jeep, when they were made before. */
export function createLook(scene: Scene, look: Look, shared?: JeepShapes, ready?: JeepShapes) {
  /** How bright the lamps are: in front, brakes, orange ones, dials. */
  const lamps = { value: new Vector4() }, needle = { value: 0 }
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 })
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { lamps, needle, wetness: look.wet, nightness: look.night, air: look.haze, dustColour: { value: new Color('#a58a68') } })
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 skin; varying vec3 vSkin, vSpot, vFace;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkin = skin; vSpot = position; vFace = normal;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform vec4 lamps; uniform float needle, wetness, nightness; uniform vec3 air, dustColour; varying vec3 vSkin, vSpot, vFace;
      float seed(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5); }
      float cloudy(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(seed(i), seed(i + vec3(1, 0, 0)), f.x), mix(seed(i + vec3(0, 1, 0)), seed(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(seed(i + vec3(0, 0, 1)), seed(i + vec3(1, 0, 1)), f.x), mix(seed(i + vec3(0, 1, 1)), seed(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
      float dirt;`)
      // Dust: much of it low down, some on what lies flat, in clouds and never even. Rain washes it off.
      .replace('#include <color_fragment>', `#include <color_fragment>
      bool wheel = vSkin.z > 4.5 && vSkin.z < 5.5; float some = cloudy(vSpot * 5.) * .6 + cloudy(vSpot * 17.) * .4, flat_ = max(vFace.y, 0.);
      dirt = wheel ? .16 + .3 * some : (1. - smoothstep(.42, 1.0, vSpot.y)) * (.2 + .62 * some) + flat_ * flat_ * .2 * some + .07;
      dirt *= (vSkin.x < .15 ? .35 : 1.) * (1. - .75 * wetness);
      diffuseColor.rgb = mix(diffuseColor.rgb * (.93 + .12 * some), dustColour * (.75 + .4 * some), clamp(dirt, 0., .85));
      // Less light comes to the floor between the sides, and under it.
      if (!wheel) { float in_ = (1. - smoothstep(.66, .71, abs(vSpot.x))) * smoothstep(-.5, -.4, vSpot.z) * (1. - smoothstep(1.68, 1.715, vSpot.z)); diffuseColor.rgb *= mix(1., mix(.42, 1., smoothstep(.56, 1.08, vSpot.y)), in_); diffuseColor.rgb *= mix(.35, 1., smoothstep(.36, .6, vSpot.y + (abs(vSpot.x) > .7 ? .2 : 0.))); }
      // The dials: marks all around, and in the large one a needle that shows how fast it goes.
      if (vSkin.z > 3.5 && vSkin.z < 4.5) { vec2 d = vSpot.xy - vec2(.35, 1.015); bool big = length(d) < .056; if (!big) d = vSpot.xy - vec2(vSpot.x < .21 ? .165 : .255, 1.015); d /= big ? .055 : .028; float r = length(d), a = atan(d.x, -d.y), n = big ? 1.75 : 1.2, mark = smoothstep(.16, .08, abs(fract(a * n * 1.27) - .5)) * step(.66, r) * step(r, .86), at = big ? -2.4 + 4.8 * needle : 1.9;
        vec2 to = vec2(sin(at), cos(at)); float hand = step(0., dot(d, to)) * smoothstep(.07, .03, abs(d.x * to.y - d.y * to.x)) * step(r, .74); diffuseColor.rgb = mix(mix(vec3(.62, .6, .5), vec3(.02), mark), vec3(.55, .05, .02), max(hand, step(r, .1))); if (r > .92) diffuseColor.rgb = vec3(.03); }
      diffuseColor.rgb *= vSkin.z > 5.5 ? .12 : 1. - .22 * wetness;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(vSkin.x, .95, clamp(dirt * 1.2, 0., 1.)), .18, wetness * .6);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSkin.y * (1. - dirt);')
      // The sky in the paint: there is no picture of the surroundings, so the colour of the air stands for it.
      .replace('#include <opaque_fragment>', `{ vec3 e = normalize(vViewPosition), r = reflect(-e, normal); float up = dot(r, (viewMatrix * vec4(0., 1., 0., 0.)).xyz), rim = pow(1. - max(dot(normal, e), 0.), 5.), shine = (1. - roughnessFactor) * (1. - roughnessFactor);
        vec3 sky = mix(vec3(.16, .15, .11), mix(air, vec3(.42, .6, .85), smoothstep(.15, .9, up) * .7), smoothstep(-.12, .2, up)) * (1. - .93 * nightness);
        outgoingLight += sky * (mix(.05, .75, vSkin.y) + .8 * rim) * shine;
        float glow = vSkin.z < .5 || vSkin.z > 4.5 ? 0. : vSkin.z < 1.5 ? lamps.x : vSkin.z < 2.5 ? lamps.y : vSkin.z < 3.5 ? lamps.z : lamps.w;
        vec3 light = vSkin.z < 1.5 ? vec3(1., .9, .68) * 2.2 : vSkin.z < 2.5 ? vec3(1., .05, .02) * 1.6 : vSkin.z < 3.5 ? vec3(1., .42, .03) * 1.7 : vec3(.75, .9, .6) * .5; outgoingLight += light * glow; }
      #include <opaque_fragment>`)
  }
  const shapes: JeepShapes = shared ?? ready ?? { body: jeepShape(), wheel: wheelShape(), hand: handShape() }
  const group = new Group(), body = new Mesh(shapes.body, material), wheels = new InstancedMesh(shapes.wheel, material, 5), hands = new Mesh(shapes.hand, material), driver = new Object3D(), bed = new Object3D()
  for (const m of [body, wheels, hands]) { m.castShadow = m.receiveShadow = true; group.add(m) }
  wheels.frustumCulled = false; hands.position.set(HANDS.x, HANDS.y, HANDS.z); hands.castShadow = false
  bed.position.set(0, 0.59, 1.15); group.add(driver, bed); group.visible = false; scene.add(group)
  // One lamp for both: two would cost twice in every point of the land.
  const light = new SpotLight('#ffdfa8', 0, 90, 0.62, 1, 1.2); light.position.set(0, 0.95, -1.75); light.target.position.set(0, 0.15, -16); 
  // The lamp is always in the scene and only gets brighter or darker: when a light comes or goes, three.js prepares every material anew, and the picture stops for a second.
  const beam = new Group(); beam.add(light, light.target); if (!shared) scene.add(beam)

  const m = new Matrix4(), place = new Vector3(), q = new Quaternion(), turn = new Quaternion(), roll = new Quaternion(), one = new Vector3(1, 1, 1), X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), flip = new Quaternion().setFromAxisAngle(Y, Math.PI), lie = new Quaternion().setFromAxisAngle(X, HANDS.tilt - Math.PI / 2), Z = new Vector3(0, 0, 1)
  wheels.setMatrixAt(4, m.compose(new Vector3(0, 0.93, 1.885), new Quaternion().setFromAxisAngle(Y, -Math.PI / 2), one))
  const rolls = [0, 0, 0, 0]
  return {
    group, driver, bed, shapes, lamps: lamps.value, /** 0..1 of the large dial. */ needle, light, beam, material,
    /** Puts the wheels where the springs have them. `rolled`: metres since the last time, for each wheel. */
    wheels(list: { turn: number; up: number }[], rolled: number[], steer: number) {
      list.forEach((w, i) => {
        const left = i % 2 === 0; rolls[i] = (rolls[i] - rolled[i] / SIZE.wheel) % (Math.PI * 2)
        place.set((left ? -1 : 1) * SIZE.track, SIZE.wheel + w.up, i < 2 ? -SIZE.axle : SIZE.axle); q.copy(turn.setFromAxisAngle(Y, -w.turn)).multiply(roll.setFromAxisAngle(X, rolls[i])); if (left) q.multiply(flip); wheels.setMatrixAt(i, m.compose(place, q, one))
      })
      wheels.instanceMatrix.needsUpdate = true; hands.quaternion.copy(lie).multiply(turn.setFromAxisAngle(Z, -steer))
    },
    dispose() { group.removeFromParent(); beam.removeFromParent(); if (!shared) for (const s of Object.values(shapes) as BufferGeometry[]) s.dispose(); wheels.dispose(); light.dispose(); material.dispose() },
  }
}
export type { Wheel }
