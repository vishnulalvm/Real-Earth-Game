/** The jeep: puts together how it drives, how it looks, its camera, its keys, and what flies from its wheels. */
import { Quaternion, Vector3, type Group, type Object3D, type PerspectiveCamera, type Scene, type SpotLight } from 'three'
import type { Ground, Look } from '../world/parts'
import { createJeepCamera, type JeepView } from './jeep-camera'
import { createDriver } from './jeep-driver'
import { createDust } from './jeep-dust'
import { SIZE } from './jeep-feel'
import { createKeys } from './jeep-keys'
import { createLook, type JeepShapes } from './jeep-look'
import { createRules, type Drive, type Rules } from './jeep-rules'
import { TOUCH, touches, type Physics } from './physics'

export { SEAT } from './jeep-feel'
export type { Drive, JeepView }
export interface Jeep {
  /** The middle of the jeep on the ground, in metres near zero, smoothed between the steps of the physics. */
  readonly place: Vector3
  /** Radians, 0 = north, clockwise. */
  readonly heading: number
  /** Metres a second, below zero when it goes backwards; and km/h, never below zero. */
  readonly speed: number
  readonly kmh: number
  /** For the sound: how fast the engine turns (0.2 standing .. 1), how much gas it gets 0..1, how much the wheels slide 0..1, and what they roll on. */
  readonly revs: number; readonly load: number; readonly slip: number
  readonly on: 'tar' | 'earth' | 'field' | 'wet'
  /** Is it in the world? Does somebody drive it? */
  readonly here: boolean
  readonly driving: boolean
  /** The land ahead is not there yet, so it slows down by itself. */
  readonly waiting: boolean
  readonly view: JeepView
  lights: boolean
  /** It lies on its side or on its back, and does not get up by itself. */
  readonly tipped: boolean
  /** Touch controls write into this. It is added to the keys. */
  readonly input: Drive
  /** Puts it there, or right beside, where it has room, and blinks once. False: no land there yet. */
  park: (x: number, z: number, heading: number, near?: number) => boolean
  /** Driving on. The camera flies to it from where it is. False: it is not here. */
  take: () => boolean
  /** Driving off: the brakes hold it. Gives a free place beside it for the person. */
  leave: () => { x: number; y: number; z: number; heading: number }
  /** Within 3 m of it. */
  near: (x: number, z: number) => boolean
  /** In every frame, after the steps of the physics (person.update runs them). */
  update: (dt: number) => void
  nextView: () => void
  zoom: (by: number) => void
  /** Turns the view softly to a direction, in degrees, 0 = north. */
  face: (degrees: number) => void
  /** Called with true when the horn is pressed, and with false when it is let go. Returns a function that ends it. */
  onHorn: (call: (loud: boolean) => void) => () => void
  /** Back on its wheels. The key R does it too. */
  upright: () => void
  /** Takes it out of the world. `park` brings it back. */
  remove: () => void
  dispose: () => void
  /** The place of the driver: a person who sits is made there when somebody drives. And the open back, for loads. */
  readonly driver: Object3D
  readonly bed: Object3D
  /** The one beam of light in the world. The bike borrows it. */
  readonly light: SpotLight; readonly beam: Group
  readonly rules: Rules
  /** For the jeeps of others. */
  readonly shapes: JeepShapes
}

const NONE: Drive = { gas: 0, steer: 0, brake: true }, GEARS = [0, 4.2, 9, 15.5, 27]
export function createJeep({ scene, camera, ground, look, dom, calm, physics, shapes }: { scene: Scene; camera: PerspectiveCamera; ground: Ground; look: Look; dom: HTMLElement; calm: boolean; physics: Physics; shapes?: JeepShapes }): Jeep {
  const rules = createRules(ground, physics), shape = createLook(scene, look, undefined, shapes), dust = createDust(scene, look), eye = createJeepCamera(camera, ground, physics, calm), place = new Vector3(), q = new Quaternion(), horns = new Set<(loud: boolean) => void>(), v = new Vector3()
  let here = false, driving = false, lights = false, blink = 9, revs = 0.2, driver: ReturnType<typeof createDriver> | null = null, owed = 0, wheel = 0, lying = 0, want: Drive = NONE
  const keys = createKeys(dom, { active: () => driving, look: (dx, dy) => eye.turn(dx, dy), zoom: (by) => eye.zoom(by), view: () => jeep.nextView(), lights: () => { lights = !lights }, horn: (loud) => { for (const c of horns) c(loud) }, upright: () => jeep.upright() })
  const off = physics.every(() => { if (here) rules.tick(driving ? want : NONE, look.wet.value) })
  const offShift = ground.onShift((x, z) => { rules.shift(x, z); place.x += x; place.z += z; shape.group.position.copy(place); shape.beam.position.copy(place); dust.shift(x, z); eye.shift(x, z) })
  // Better land came: it may be higher or lower now, so the jeep finds its feet again.
  const offPieces = ground.onPieces(() => { if (here && rules.asleep && !driving) rules.wake() })
  const turned = () => rules.wheels.map((w, i) => { const b = rules.wheelsBefore[i], k = physics.between; return { turn: b.turn + (w.turn - b.turn) * k, up: b.up + (w.up - b.up) * k } })
  const pose = () => { place.lerpVectors(rules.before, rules.at, physics.between); q.slerpQuaternions(rules.qBefore, rules.q, physics.between); shape.group.position.copy(place); shape.group.quaternion.copy(q); shape.beam.position.copy(place); shape.beam.quaternion.copy(q) }

  /** Dust from earth, spray from what is wet: the more the faster, and from the wheels at the back, where one sees it. */
  function throwUp(dt: number): void {
    const fast = Math.abs(rules.speed); if (fast < 1.5) return
    owed = Math.min(owed + dt * Math.min(fast * 2.6, 46), 6)
    while (owed >= 1) {
      owed--; const w = rules.wheels[Math.random() < 0.75 ? 2 + Math.round(Math.random()) : Math.round(Math.random())]; if (!w.touch) continue
      const rain = look.wet.value, wet = w.floor === 'wet' || rain > 0.45, hard = Math.min(fast / 17, 1); if (!wet && (w.floor === 'tar' || rain > 0.25) && w.slip < 0.5) continue
      if (wet && w.floor !== 'wet' && Math.random() > rain * hard * 1.6) continue
      v.set(0, 0, -rules.speed).applyQuaternion(rules.q); dust.puff(w.x, w.y, w.z, v.x, v.z, wet, w.floor === 'tar' ? 0.35 : Math.max(hard, w.slip * 0.6))
    }
  }

  const jeep: Jeep = {
    place, get heading() { return rules.heading() }, get speed() { return rules.speed }, get kmh() { return Math.abs(rules.speed) * 3.6 }, get revs() { return revs }, get load() { return Math.abs(rules.gas) }, get slip() { return Math.max(...rules.wheels.map((w) => w.slip)) }, get on() { return rules.wheels[2].floor },
    get here() { return here }, get driving() { return driving }, get waiting() { return driving && rules.waiting }, get view() { return eye.view }, get lights() { return lights }, set lights(on) { lights = on }, get tipped() { return lying > 1 }, input: keys.input, driver: shape.driver, bed: shape.bed, shapes: shape.shapes, light: shape.light, beam: shape.beam, rules,
    park(x, z, heading, near) {
      if (!rules.put(x, z, heading, near)) return false
      here = true; blink = 0; shape.group.visible = true; pose(); return true
    },
    take() {
      if (!here) return false
      driving = true; keys.free(); physics.around([rules.at], true); rules.wake(); lights = lights || look.night.value > 0.45
      driver ??= createDriver(shape.driver); shape.driver.visible = true; eye.take(place, rules.heading()); return true
    },
    leave() {
      driving = false; keys.free(); shape.driver.visible = false; const heading = rules.heading(), s = Math.sin(heading), c = Math.cos(heading), { x, y, z } = rules.at
      const spot = (right: number, ahead: number) => ({ x: x + c * right + s * ahead, y, z: z + s * right - c * ahead, heading })
      const good = (p: { x: number; z: number }) => {
        const h = physics.level(p.x, p.z, y), dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz); if (h === null || Math.abs(h - y) > 1.2 || physics.inHouse(p.x, p.z, 0.5) || physics.water(p.x, p.z).level - h > 0.6) return false
        // Not through a wall either, and not over a railing.
        const way = { x: dx / d, y: 0, z: dz / d }; return physics.free({ x, y: y + 1, z }, way, d + 0.3) >= d + 0.25 && !physics.world.castRay(new physics.R.Ray({ x, y: y + 0.7, z }, way), d + 0.3, true, undefined, touches(0xffff, TOUCH.TRUNK))
      }
      // The driver's side first, then the other side, behind, in front, and then in wider and wider circles.
      for (const [r, a] of [[1.45, -0.1], [-1.5, -0.1], [1.45, -1.4], [-1.5, -1.4], [0, -2.7], [0, 2.5]]) { const p = spot(r, a); if (good(p)) return p }
      for (let i = 0; i < 60; i++) { const p = spot(Math.sin(i * 2.4) * (2.4 + i * 0.12), Math.cos(i * 2.4) * (2.6 + i * 0.12)); if (good(p)) return p }
      return spot(1.45, -0.1)
    },
    near(x, z) { if (!here) return false; const h = rules.heading(), dx = x - place.x, dz = z - place.z, long = Math.sin(h) * dx - Math.cos(h) * dz, half = SIZE.long / 2 - 0.7, a = Math.max(Math.abs(long) - half, 0), b = Math.cos(h) * dx + Math.sin(h) * dz; return Math.hypot(a, b) < 3 },
    update(dt) {
      dt = Math.min(Math.max(dt, 0), 0.1); want = driving ? keys.read() : NONE; dust.update(dt); if (!here) return
      pose(); lying = v.set(0, 1, 0).applyQuaternion(q).y < 0.5 && Math.abs(rules.speed) < 2 ? lying + dt : 0; shape.group.visible = driving || camera.position.distanceToSquared(place) < 900 ** 2; if (!shape.group.visible) { shape.light.intensity = 0; return }
      const ease = (k: number) => 1 - Math.exp(-dt * k), night = look.night.value, list = turned(), roll = rules.speed * dt, locked = want.brake && driving; wheel += (rules.wheels[0].turn * 2.6 - wheel) * ease(14)
      shape.wheels(list, [roll, roll, locked ? 0 : roll, locked ? 0 : roll], wheel); throwUp(dt)
      blink += dt; const flash = blink > 0.25 && blink < 0.75 ? 1 : 0, l = shape.lamps; l.x += (Math.max(lights ? 1 : 0, flash) - l.x) * ease(22); l.y += ((rules.braking && driving ? 1 : lights ? 0.32 : 0) - l.y) * ease(26); l.z += (flash - l.z) * ease(18); l.w += ((lights ? night : 0) - l.w) * ease(8)
      shape.light.intensity = night > 0.02 ? 230 * l.x * Math.min(night * 1.4, 1) : 0
      const fast = Math.abs(rules.speed); shape.needle.value = Math.min(fast / 30, 1); const gear = Math.max(GEARS.findIndex((g) => fast < g), 1), low = GEARS[gear - 1], goal = driving ? 0.2 + 0.72 * Math.min(Math.max((fast - low * 0.55) / (GEARS[gear] - low * 0.55), 0), 1) * (0.72 + 0.28 * Math.abs(rules.gas)) + 0.08 * Math.abs(rules.gas) : 0.2; revs += (goal - revs) * ease(goal < revs ? 7 : 4)
      if (driving) { const seen = eye.update(place, q, rules.heading(), rules.speed, dt); shape.driver.visible = seen; if (seen) driver?.update(wheel) }
    },
    nextView() { if (driving) eye.next() }, zoom(by) { eye.zoom(by) }, face(degrees) { eye.face((degrees * Math.PI) / 180, rules.heading()) },
    onHorn(call) { horns.add(call); return () => { horns.delete(call) } },
    upright() { if (here) { rules.upright(); pose() } },
    remove() { if (driving) { driving = false; keys.free() } here = false; lights = false; shape.group.visible = false; shape.light.intensity = 0; rules.away() },
    dispose() { off(); offShift(); offPieces(); keys.dispose(); horns.clear(); driver?.dispose(); dust.dispose(); shape.dispose(); rules.dispose() },
  }
  return jeep
}
