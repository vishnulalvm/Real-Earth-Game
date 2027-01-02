/** The bikes and all else that is driven, as one sees them: a body, what turns with the handlebar or is the steering wheel, wheels and pedals, all with one material. The paint has the colour of the photo. In their place a 3D file can be worn, whose own parts turn then. */
import { Color, Group, Mesh, MeshStandardMaterial, Object3D, Vector3, Vector4, type Scene } from 'three'
import type { DriveLife } from '../assets/life'
import type { Look } from '../world/parts'
import { CRANK, feelOf, HEAD, HELM, helmOf, measures, type BikeKind } from './bike-feel'
import { bikeShapes, headMatrix } from './bike-shape'

export type BikeLook = ReturnType<typeof createBikeLook>
interface Built { group: Group; /** The handlebar or the steering wheel, and the front wheels that stand for themselves. */ steer: Group; fronts: Object3D[]; wheels: Mesh[]; crank: Mesh | null; free: () => void }
/** `shapesOf`: where the shapes come from, so that the bikes of several people can share them. */
export function createBikeLook(scene: Scene, look: Look, shapesOf: (k: BikeKind, drive?: DriveLife | null) => ReturnType<typeof bikeShapes> = bikeShapes) {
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
  const group = new Group(), rider = new Object3D(), slot = new Group(), built = new Map<BikeKind | DriveLife, Built>(); group.add(rider, slot); group.visible = false; scene.add(group); let now: Built | null = null, kind: BikeKind = 'motorbike', radius = feelOf(kind, null).wheel, /* how much more the steering wheel turns */ gear = 1, rolled = 0, trod = 0, /* how fast rotors turn just now, 0 .. 1 */ whirl = 0
  /** What turns on a thing that the visitor's AI made: its file says it (contract.txt, AI). */
  const turning: { roll: Object3D[]; steer: Object3D[]; pedals: Object3D[]; helm: Object3D[]; spin: Object3D[] } = { roll: [], steer: [], pedals: [], helm: [], spin: [] }; /** Of what rolls there: the size of each wheel. */ let sizes: number[] = []
  function build(k: BikeKind, drive: DriveLife | null): Built {
    const shapes = shapesOf(k, drive), own = shapes.of, { base, wheel } = feelOf(k, own), g = new Group(), mesh = (geometry: Mesh['geometry']) => { const m = new Mesh(geometry, material); m.castShadow = m.receiveShadow = true; return m }, head = new Group(), steer = new Group(), wheels: Mesh[] = [], fronts: Object3D[] = [], holds = helmOf(k, own)
    if (k === 'bicycle' || k === 'motorbike') { head.position.set(0, HEAD[k].y, HEAD[k].z); head.rotation.x = HEAD[k].rake } else { const [x, y, z, rake] = holds!.helm; head.position.set(x, y, z); head.rotation.x = rake } head.add(steer); steer.add(mesh(shapes.front)); g.add(mesh(shapes.body), head)
    // Its wheels one by one, each with its place; on an auto there is one in front. Those of the old bus are an axle, and those of a bike hang in the fork.
    if (own) { if (own.wheel) for (const z of [-1, 1]) for (const x of k === 'auto' && z < 0 ? [0] : [-own.half, own.half]) { const w = mesh(shapes.wheel), at = new Group(); at.position.set(x, wheel, (z * base) / 2); if (x < 0) w.scale.x = -1; at.add(w); g.add(at); wheels.push(w); if (z < 0) fronts.push(at) } }
    else { const front = mesh(shapes.wheel), back = mesh(shapes.wheel), axle = new Vector3(0, wheel, -base / 2); if (k === 'bus') { front.position.copy(axle); g.add(front) } else { steer.add(front); front.position.copy(axle.clone().applyMatrix4(headMatrix(k as 'bicycle').invert())) } back.position.copy(axle).setZ(-axle.z); g.add(back); wheels.push(front, back) }
    const crank = shapes.crank && mesh(shapes.crank); if (crank) { crank.position.set(0, CRANK.y, CRANK.z); g.add(crank) } g.visible = false; group.add(g)
    return { group: g, steer, fronts, wheels, crank, free: () => { g.removeFromParent(); for (const s of [shapes.body, shapes.front, shapes.wheel, shapes.crank]) s?.dispose() } }
  }
  /** What stands in for the file of somebody has its size. Only the last one of those is kept. */
  function get(k: BikeKind, drive: DriveLife | null): Built {
    const key = drive ?? k; let b = built.get(key); if (!b) { if (drive) for (const [old, o] of built) if (typeof old !== 'string') { o.free(); built.delete(old) } built.set(key, (b = build(k, drive))) } return b
  }
  return {
    group, rider, material, lamps: lamps.value, paint: paint.value,
    /** Makes the shapes before somebody needs them. */
    ready(k: BikeKind) { return get(k, null).group },
    /** Shows one of them, or a 3D file in its place. `drive`: its measures, when it has some; without a file it is made in code in this size. */
    wear(k: BikeKind, own: Object3D | null, drive: DriveLife | null = null) {
      kind = k; const d = measures(k, drive); radius = feelOf(k, drive).wheel; whirl = 0; gear = (d ? !d.bars : k === 'bus') ? HELM.turns : 1; for (const b of built.values()) b.group.visible = false; slot.clear(); now = null; for (const l of Object.values(turning)) l.length = 0
      if (!own) { now = get(k, drive); now.group.visible = true; return } slot.add(own); own.traverse((o) => { const t: unknown = o.userData.turns; if (t === 'roll' || t === 'steer' || t === 'pedals' || t === 'helm' || t === 'spin') turning[t].push(o) })
      sizes = turning.roll.map((o) => { const r: unknown = o.userData.r; return typeof r === 'number' && r > 0.02 && r < 5 ? r : radius })
    },
    /** `far`: metres since the last time. `bar`: to the right. `treads`: the feet push. */
    move(far: number, bar: number, treads: boolean) {
      const whole = Math.PI * 2, /* the rudder of a boat is behind */ front = kind === 'boat' ? bar : -bar; rolled = (rolled - far / radius) % whole; if (treads) trod = (trod - far / 0.95) % whole
      turning.roll.forEach((o, i) => { o.rotation.x = (o.rotation.x - far / sizes[i]) % whole }); for (const o of turning.steer) o.rotation.y = front; for (const o of turning.pedals) o.rotation.x = trod; for (const o of turning.helm) o.rotation.y = -bar * gear
      if (!now) return; now.steer.rotation.y = -bar * gear; for (const f of now.fronts) f.rotation.y = -bar; for (const w of now.wheels) w.rotation.x = rolled; if (now.crank) now.crank.rotation.x = trod
    },
    /** Rotors and propellers, in each picture: they need a moment until they are fast. A large one turns more slowly. */
    spin(dt: number): void {
      if (!turning.spin.length) return; whirl += (1 - whirl) * (1 - Math.exp(-dt * 0.9)); for (const o of turning.spin) { const axis = o.userData.axis === 'x' ? 'x' : o.userData.axis === 'z' ? 'z' : 'y'; o.rotation[axis] = (o.rotation[axis] + dt * whirl * (axis === 'y' ? 17 : 27)) % (Math.PI * 2) }
    },
    /** The angle of the pedals: 0 = the right one is down. */
    get trod() { return trod }, get steer() { return now?.steer ?? null },
    dispose() { for (const b of built.values()) b.free(); group.removeFromParent(); material.dispose() },
  }
}
