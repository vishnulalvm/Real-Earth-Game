/** The bikes as one sees them: a body, what turns with the handlebar, two wheels and pedals, all with one material. The paint has the colour of the photo. */
import { Color, Group, Mesh, MeshStandardMaterial, Object3D, Vector3, Vector4, type Scene } from 'three'
import type { Look } from '../world/parts'
import { CRANK, FEEL, HEAD, type BikeKind } from './bike-feel'
import { bikeShapes, headMatrix } from './bike-shape'

export type BikeLook = ReturnType<typeof createBikeLook>
interface Built { group: Group; steer: Group; wheels: [Mesh, Mesh]; crank: Mesh | null; free: () => void }
/** `shapesOf`: where the shapes come from, so that the bikes of several people can share them. */
export function createBikeLook(scene: Scene, look: Look, shapesOf: (k: BikeKind) => ReturnType<typeof bikeShapes> = bikeShapes) {
  /** How bright the lamps are: in front, brake, orange ones, dials. */
  const lamps = { value: new Vector4() }, paint = { value: new Color('#8d1712') }, material = new MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 })
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { lamps, paint, wetness: look.wet, nightness: look.night, air: look.haze })
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 skin; varying vec3 vSkin;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkin = skin;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 lamps; uniform float wetness, nightness; uniform vec3 air, paint; varying vec3 vSkin;')
      .replace('#include <color_fragment>', '#include <color_fragment>\nif (vSkin.z > 6.5) diffuseColor.rgb = paint; diffuseColor.rgb *= 1. - .2 * wetness;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(vSkin.x, .18, wetness * .5);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSkin.y;')
      // As on the jeep: the colour of the air stands for a picture of the surroundings.
      .replace('#include <opaque_fragment>', `{ vec3 e = normalize(vViewPosition), r = reflect(-e, normal); float up = dot(r, (viewMatrix * vec4(0., 1., 0., 0.)).xyz), rim = pow(1. - max(dot(normal, e), 0.), 5.), shine = (1. - roughnessFactor) * (1. - roughnessFactor);
        vec3 sky = mix(vec3(.16, .15, .11), mix(air, vec3(.42, .6, .85), smoothstep(.15, .9, up) * .7), smoothstep(-.12, .2, up)) * (1. - .93 * nightness); outgoingLight += sky * (mix(.06, .75, vSkin.y) + .8 * rim) * shine;
        float glow = vSkin.z < .5 || vSkin.z > 4.5 ? 0. : vSkin.z < 1.5 ? lamps.x : vSkin.z < 2.5 ? lamps.y : vSkin.z < 3.5 ? lamps.z : lamps.w; outgoingLight += (vSkin.z < 1.5 ? vec3(2.2, 2., 1.5) : vSkin.z < 2.5 ? vec3(1.6, .08, .03) : vSkin.z < 3.5 ? vec3(1.7, .7, .05) : vec3(.38, .45, .3)) * glow; }
      #include <opaque_fragment>`)
  }
  const group = new Group(), rider = new Object3D(), slot = new Group(), built = new Map<BikeKind, Built>(); group.add(rider, slot); group.visible = false; scene.add(group); let now: Built | null = null, kind: BikeKind = 'motorbike', rolled = 0, trod = 0
  /** What turns on a thing that the visitor's AI made: its file says it (contract.txt, AI). */
  const turning: { roll: Object3D[]; steer: Object3D[]; pedals: Object3D[] } = { roll: [], steer: [], pedals: [] }
  function build(k: BikeKind): Built {
    const shapes = shapesOf(k), g = new Group(), mesh = (geometry: Mesh['geometry']) => { const m = new Mesh(geometry, material); m.castShadow = m.receiveShadow = true; return m }, head = new Group(), steer = new Group(), front = mesh(shapes.wheel), back = mesh(shapes.wheel), axle = new Vector3(0, FEEL[k].wheel, -FEEL[k].base / 2)
    head.position.set(0, HEAD[k].y, HEAD[k].z); head.rotation.x = HEAD[k].rake; head.add(steer); steer.add(mesh(shapes.front), front); front.position.copy(axle.clone().applyMatrix4(headMatrix(k).invert())); back.position.copy(axle).setZ(-axle.z); g.add(mesh(shapes.body), head, back)
    const crank = shapes.crank && mesh(shapes.crank); if (crank) { crank.position.set(0, CRANK.y, CRANK.z); g.add(crank) } g.visible = false; group.add(g)
    return { group: g, steer, wheels: [front, back], crank, free: () => { g.removeFromParent(); for (const s of [shapes.body, shapes.front, shapes.wheel, shapes.crank]) s?.dispose() } }
  }
  return {
    group, rider, material, lamps: lamps.value, paint: paint.value,
    /** Makes the shapes before somebody needs them. */
    ready(k: BikeKind) { if (!built.has(k)) built.set(k, build(k)); return built.get(k)!.group },
    /** Shows one of the bikes, or the visitor's own 3D file in its place. */
    wear(k: BikeKind, own: Object3D | null) { kind = k; for (const b of built.values()) b.group.visible = false; slot.clear(); now = null; for (const l of Object.values(turning)) l.length = 0; if (own) { slot.add(own); own.traverse((o) => { const t: unknown = o.userData.turns; if (t === 'roll' || t === 'steer' || t === 'pedals') turning[t].push(o) }) } else { this.ready(k); now = built.get(k)!; now.group.visible = true } },
    /** `far`: metres since the last time. `bar`: to the right. `treads`: the feet push. */
    move(far: number, bar: number, treads: boolean) { rolled = (rolled - far / FEEL[kind].wheel) % (Math.PI * 2); if (treads) trod = (trod - far / 0.95) % (Math.PI * 2); for (const o of turning.roll) o.rotation.x = rolled; for (const o of turning.steer) o.rotation.y = -bar; for (const o of turning.pedals) o.rotation.x = trod; if (!now) return; now.steer.rotation.y = -bar; for (const w of now.wheels) w.rotation.x = rolled; if (now.crank) now.crank.rotation.x = trod },
    /** The angle of the pedals: 0 = the right one is down. */
    get trod() { return trod }, get steer() { return now?.steer ?? null },
    dispose() { for (const b of built.values()) b.free(); group.removeFromParent(); material.dispose() },
  }
}
