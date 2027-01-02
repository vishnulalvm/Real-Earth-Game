/** The visitor's bike, car, bus or boat when somebody rides or drives it: puts together how it drives, how it looks, the rider, the camera and the keys. When nobody rides, it stands there as the thing of the visitor (src/assets), and nothing of this is seen. */
import { Euler, Quaternion, Vector3, type Group, type Object3D, type PerspectiveCamera, type Scene, type SpotLight } from 'three'
import { flies, type DriveLife } from '../assets/life'
import type { Ground, Look } from '../world/parts'
import { feelOf, FIT, fitOf, viewOf, type BikeKind, type Fit } from './bike-feel'
import { createBikeLook } from './bike-look'
import { createRider } from './bike-rider'
import type { Body } from './body'
import { createBikeRules, type BikeRules } from './bike-rules'
import { createJeepCamera, type JeepView } from './jeep-camera'
import { createKeys } from './jeep-keys'
import type { Drive } from './jeep-rules'
import { ashore, outOfBox } from './out'
import type { Physics } from './physics'

export type { BikeKind }
export interface Bike {
  /** The middle between the wheels on the ground, smoothed between the steps of the physics. */
  readonly place: Vector3
  readonly heading: number; readonly speed: number; readonly kmh: number
  readonly kind: BikeKind; /** The measures of what is driven. null: a bike, or an older bus. */ readonly drive: DriveLife | null; readonly driving: boolean; /** It is in the world as something that moves, for the animals. */ readonly here: boolean; readonly view: JeepView
  /** How much gas it gets, 0..1, and what it rolls on: for the sound. */
  readonly load: number; readonly on: 'tar' | 'earth'
  /** Touch controls write into this. */
  readonly input: Drive
  readonly rules: BikeRules
  /** What moves as a whole: who rides along sits on it. And how much higher the saddle is than on the bikes made here. */
  readonly group: Object3D; readonly rise: number
  /** Do the lamps shine? */
  readonly lit: boolean
  light: (on: boolean) => void
  /** Prepares the shapes, so that nothing stops when somebody gets on. */
  ready: (kind: BikeKind) => Object3D
  /** Somebody gets on. `near`: how high they stand, to say if it is over or under a bridge. `own`: a 3D file that is ridden instead of the shape made here, with its front to the north, and where one sits on it; `hands` and `feet`: where the right ones are, when that is known. `drive`: what its file says about it, then all comes from there. A boat goes to the water when it lies beside it. False: there is no land, or no water for a boat. */
  take: (o: { kind: BikeKind; x: number; z: number; near?: number; heading: number; paint: string | null; own?: { thing: Object3D; seat: number; hands?: [number, number, number] | null; feet?: [number, number, number] | null } | null; drive?: DriveLife | null }) => boolean
  setPaint: (colour: string) => void
  /** What the rider wears. Before the first one nobody is seen on the bike. */
  wear: (b: Body) => Promise<void>
  /** Getting off. Gives a free place beside it; from a boat the nearest land within a few metres, else the water beside it. */
  leave: () => { x: number; y: number; z: number; heading: number }
  /** Can one get off here? A boat can be too far out, and what flies has to stand on the ground. */
  lands: () => boolean
  /** Metres over the ground of what flies, null for everything else. */
  readonly high: number | null
  /** It should go down, but something is in its way. */
  readonly caught: boolean
  update: (dt: number) => void
  nextView: () => void; /** The phone was turned: radians to the right and down, in `dt` seconds. */ tilt: (x: number, y: number, dt: number) => void; zoom: (by: number) => void; face: (degrees: number) => void
  onHorn: (call: () => void) => void
  dispose: () => void
}

const NONE: Drive = { gas: 0, steer: 0, brake: true }
/** `lamp`: the one beam of light that there is; the jeep has it. A second lamp would cost in every point of the land. */
export function createBike({ scene, camera, ground, look, dom, calm, physics, lamp }: { scene: Scene; camera: PerspectiveCamera; ground: Ground; look: Look; dom: HTMLElement; calm: boolean; physics: Physics; lamp: { light: SpotLight; beam: Group } }): Bike {
  const rules = createBikeRules(ground, physics), shape = createBikeLook(scene, look), eyes = { ...FIT.motorbike.eyes }, eye = createJeepCamera(camera, ground, physics, calm, eyes), place = new Vector3(), ahead = new Vector3(), q = new Quaternion(), e = new Euler(0, 0, 0, 'YXZ')
  /** null: they go on by themselves when it gets dark. The key L decides otherwise. */
  let lights: boolean | null = null, driving = false, want: Drive = NONE, rider: ReturnType<typeof createRider> | null = null, clothes: Body | undefined, fit: Fit = FIT.motorbike, stands = 1, foot = 1, tilt = 0, heading = 0, horn = () => {}, nearer = false, own = false, rise = 0
  const keys = createKeys(dom, { active: () => driving, look: (dx, dy) => eye.turn(dx, dy), zoom: (by) => eye.zoom(by), view: () => eye.next(), lights: () => { lights = !(lights ?? look.night.value > 0.45) }, horn: (loud) => { if (loud) horn() }, upright: () => {} })
  const off = physics.every(() => { if (driving) rules.tick(want, look.wet.value) }), offShift = ground.onShift((x, z) => { rules.shift(x, z); place.x += x; place.z += z; shape.group.position.copy(place); eye.shift(x, z) })
  function pose(): void {
    const k = physics.between, a = rules.before, b = rules.at; place.set(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k); heading = rules.headingBefore + (rules.heading - rules.headingBefore) * k
    q.setFromEuler(e.set(rules.pitch, -heading, -(rules.leanBefore + (rules.lean - rules.leanBefore) * k) + tilt)); shape.group.position.copy(place); shape.group.quaternion.copy(q)
  }
  const bike: Bike = {
    place, rules, group: shape.group, get rise() { return rise }, get heading() { return heading }, get speed() { return rules.speed }, get kmh() { return Math.abs(rules.speed) * 3.6 }, get kind() { return rules.kind }, get drive() { return rules.drive }, get driving() { return driving }, get here() { return driving }, get view() { return eye.view }, get load() { return rules.gas }, get high() { return driving && flies(rules.kind) ? rules.high : null }, get caught() { return driving && rules.caught }, get on() { return rules.on === 'hard' ? 'tar' : 'earth' }, input: keys.input, get lit() { return (!own || !!rules.drive) && (lights ?? look.night.value > 0.45) }, light(on) { lights = on },
    ready: (kind) => shape.ready(kind), setPaint(colour) { shape.paint.set(colour) }, async wear(b) { clothes = b; await rider?.figure.wear(b) }, onHorn(call) { horn = call },
    take({ kind, x, z, near, heading: to, paint, own: thing, drive = null }) {
      if (!rules.put(kind, x, z, to, near, drive)) return false
      const base = fitOf(kind, drive), view = viewOf(kind, drive); own = !!thing
      // On a file of the visitor one sits as high as its seat is; hands and feet go with that.
      const by = (rise = thing && !rules.drive ? thing.seat + 0.095 - base.hips[1] : 0); fit = by ? { ...base, hips: [0, base.hips[1] + by, base.hips[2]], hand: [base.hand[0], base.hand[1] + by, base.hand[2]], foot: [base.foot[0], Math.max(base.foot[1] + by, 0.2), base.foot[2]] } : base
      // The wrist is a little behind the middle of the grip, and the ankle over what the foot stands on.
      if (thing?.hands && !rules.drive) { const [hx, hy, hz] = thing.hands; fit = { ...fit, hand: [hx, hy, hz + 0.015] } } if (thing?.feet && !rules.drive) { const [fx, fy, fz] = thing.feet; fit = { ...fit, foot: [fx, fy + 0.095, fz] } }
      Object.assign(eyes, base.eyes, { y: base.eyes.y + by }); if (paint) shape.paint.set(paint); shape.wear(kind, thing?.thing ?? null, drive)
      driving = true; keys.free(); keys.input.rise = 0; lights = null; rider ??= createRider(shape.rider, clothes); rider.sit(fit); foot = stands = 1; tilt = 0; pose(); shape.group.visible = true; if (!nearer) { nearer = true; eye.zoom(1.4) } eye.size(view.times, view.higher); eye.take(place, heading); return true
    },
    leave() {
      driving = false; keys.free(); shape.group.visible = false; lamp.light.intensity = 0; const { x, y, z } = rules.at, s = Math.sin(heading), c = Math.cos(heading); rules.away()
      const spot = (right: number, ahead: number) => ({ x: x + c * right + s * ahead, y, z: z + s * right - c * ahead, heading })
      const good = (p: { x: number; z: number }) => { const u = physics.under(p.x, y + 0.6, p.z), dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz); return !!u && Math.abs(u.y - y) < 0.8 && !physics.inHouse(p.x, p.z, 0.4) && !physics.atTrunk(p.x, p.z, 0.3) && physics.water(p.x, p.z).level - u.y < 0.5 && physics.free({ x, y: y + 1, z }, { x: dx / d, y: 0, z: dz / d }, d + 0.3) >= d + 0.25 }
      if (rules.drive) { const box = feelOf(rules.kind, rules.drive).box!, at = { x, y: flies(rules.kind) ? physics.level(x, z) ?? y : y, z }; return rules.kind === 'boat' ? ashore(physics, at, heading, box) : outOfBox(physics, at, heading, box, [fit.hips[0] || -1, -fit.hips[2]]) }
      // To the left, as one gets off, then to the other side, behind, and wider and wider around.
      // Out of a bus through the front door at the left, or through the door of the driver.
      const bus = rules.kind === 'bus', near = bus ? 7 : 1.2; for (const [r, a] of bus ? [[-2.1, 1.7], [2.1, 3.8], [-2.1, -3.2], [0, 6.6], [0, -7.6]] : [[-0.8, 0.1], [0.8, 0.1], [0, 1.6], [0, -1.7]]) { const p = spot(r, a); if (good(p)) return p }
      for (let i = 0; i < 50; i++) { const p = spot(Math.sin(i * 2.4) * (near + i * 0.1), Math.cos(i * 2.4) * (near + i * 0.1)); if (good(p)) return p }
      return bus ? spot(-2.1, 1.7) : spot(-0.8, 0.1)
    },
    lands: () => flies(rules.kind) ? !driving || (rules.high < 0.4 && rules.firm && Math.abs(rules.speed) < 4) : rules.kind !== 'boat' || !driving || ashore(physics, rules.at, rules.heading, feelOf('boat', rules.drive).box!, 24).dry,
    update(dt) {
      dt = Math.min(Math.max(dt, 0), 0.1); want = driving ? keys.read() : NONE; if (!driving) return
      const ease = (k: number) => 1 - Math.exp(-dt * k), fast = Math.abs(rules.speed), night = look.night.value, treads = rules.kind === 'bicycle'
      // When it stands, one foot is on the ground and the bike leans a little to it.
      stands += ((fast < 0.7 && !want.gas ? 1 : 0) - stands) * ease(7); foot += (stands - foot) * ease(12); tilt = rules.kind === 'bus' || rules.drive ? 0 : foot * 0.055; pose()
      shape.move(rules.speed * dt, rules.bar, treads && want.gas > 0 && rules.speed > 0); shape.spin(dt); const l = shape.lamps, lit = lights ?? night > 0.45, on = lit && !own ? 1 : 0; l.x += (on - l.x) * ease(20); l.y += ((rules.braking ? 1 : on * 0.32) - l.y) * ease(24); l.w = on * night
      if (night > 0.02 && lit) { lamp.beam.position.copy(place); const out = rules.drive ? Math.min(1.2 - rules.drive.box.front, 0) : rules.kind === 'bus' ? -3.8 : 0; if (out) lamp.beam.position.add(ahead.set(0, 0, out).applyQuaternion(q)); lamp.beam.quaternion.copy(q); lamp.light.intensity = (treads ? 60 : 190) * Math.min(night * 1.4, 1) } else lamp.light.intensity = 0
      const seen = eye.update(place, q, heading, rules.speed, dt); shape.rider.visible = seen; if (!seen || !rider) return
      rider.ride({ kind: rules.kind, drive: rules.drive, fit, bar: rules.bar, lean: rules.lean, foot, trod: shape.trod, fast })
    },
    nextView() { if (driving) eye.next() }, tilt(x, y, dt) { if (driving) eye.tilt(x, y, dt) }, zoom(by) { eye.zoom(by) }, face(degrees) { eye.face((degrees * Math.PI) / 180, heading) },
    dispose() { off(); offShift(); keys.dispose(); rider?.dispose(); shape.dispose(); rules.dispose() },
  }
  return bike
}
