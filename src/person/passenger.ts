/** The visitor on a seat of somebody else: no wheel and no gas, only eyes. The vehicle is the one that others.ts draws, and the camera goes with it. */
import { Quaternion, Vector3, type Group, type Object3D, type PerspectiveCamera, type SpotLight } from 'three'
import { flies, type DriveLife } from '../assets/life'
import type { Ground, Look } from '../world/parts'
import { eyesAt, feelOf, viewOf } from './bike-feel'
import type { Body } from './body'
import { createGuest } from './guest'
import { createJeepCamera, type JeepView } from './jeep-camera'
import { createKeys } from './jeep-keys'
import { ashore, outOf, outOfBox, type Spot } from './out'
import type { Physics } from './physics'
import { EYES_UP, seatsOf, type Seat, type Vehicle } from './seats'

/** A vehicle that somebody drives, as it stands in this picture. `group`: what moves as a whole. `rise`: its saddle is so much higher than usual. */
export interface Car { kind: Vehicle; /** Its measures, when it has some of its own. null: the jeep, a bike, or an older bus. */ drive: DriveLife | null; group: Object3D; rise: number; heading: number; /** Metres a second, below zero backwards. */ speed: number; /** Its lamps shine. */ lights: boolean }
/** How bright the lamp in front is. */
const BRIGHT: Record<Vehicle, number> = { jeep: 230, motorbike: 190, bicycle: 60, bus: 230, car: 210, van: 210, truck: 230, auto: 130, boat: 110, helicopter: 230, balloon: 60, glider: 110 }

/** `lamp`: the one beam of light that there is, as for the bike. */
export function createPassenger({ camera, ground, look: world, physics, dom, calm, lamp }: { look: Look; lamp: { light: SpotLight; beam: Group }; camera: PerspectiveCamera; ground: Ground; physics: Physics; dom: HTMLElement; calm: boolean }) {
  const eyes = { x: 0, y: 0, z: 0 }, eye = createJeepCamera(camera, ground, physics, calm, eyes), place = new Vector3(), head = new Vector3(), ahead = new Vector3(), q = new Quaternion()
  let seat: Seat | null = null, kind: Vehicle = 'jeep', drive: DriveLife | null = null, heading = 0, speed = 0, gas = 0, look = 0, near = false, guest: ReturnType<typeof createGuest> | null = null, clothes: Body | undefined
  const keys = createKeys(dom, { active: () => !!seat, look: (dx, dy) => eye.turn(dx, dy), zoom: (by) => eye.zoom(by), view: () => eye.next(), lights() {}, horn() {}, upright() {} })
  const offShift = ground.onShift((x, z) => { for (const p of [place, head]) { p.x += x; p.z += z } eye.shift(x, z) })
  const put = (car: Car) => { car.group.updateWorldMatrix(true, false); place.copy(car.group.position); q.copy(car.group.quaternion); heading = car.heading; head.set(seat!.at[0], seat!.at[1] + car.rise, seat!.at[2]).applyMatrix4(car.group.matrixWorld) }
  return {
    /** The middle of the vehicle on the ground. */
    place, /** Where one's own hips are. */ head, get heading() { return heading }, get speed() { return speed }, get kmh() { return Math.abs(speed) * 3.6 }, get view() { return eye.view as JeepView }, get on() { return !!seat }, get kind() { return kind },
    /** Where one looks, and how the body sits: radians, 0 = north. */
    get look() { return look }, get faces() { return heading + (seat?.turn ?? 0) }, /** For the sound: about how much gas it gets. */ get load() { return gas },
    take(car: Car, number: number): boolean {
      const s = seatsOf(car.kind, car.drive)[number - 1]; if (!s) return false; seat = s; kind = car.kind; drive = car.drive; speed = car.speed; gas = 0; keys.free(); Object.assign(eyes, { x: s.at[0], y: drive ? eyesAt(s.at[1], drive) : s.at[1] + car.rise + EYES_UP, z: s.at[2] - 0.02 * Math.cos(s.turn) }); guest ??= createGuest(clothes); guest.sit(car.group, s, car.rise); put(car)
      // A bike is smaller than a jeep, so one sees it from nearer.
      const bus = kind === 'bus' && !drive, view = viewOf(kind, drive); eye.size(bus ? 2 : view.times, view.higher); if ((kind !== 'jeep' && !bus) !== near) { near = !near; eye.zoom(near ? 1.4 : -1.4) } eye.take(place, heading); return true
    },
    /** In every frame, when the vehicle has its place in it. null: it is not seen just now, and the eyes wait. */
    update(car: Car | null, dt: number): void {
      if (!seat || !guest || !car) return; gas += (Math.min(Math.max((Math.abs(car.speed) - Math.abs(speed)) / Math.max(dt, 0.004) / 4 + Math.abs(car.speed) / 40, 0), 1) - gas) * (1 - Math.exp(-dt * 3)); speed = car.speed; guest.sit(car.group, seat, car.rise); put(car)
      const night = world.night.value; lamp.beam.position.copy(place); if (drive) lamp.beam.position.add(ahead.set(0, 0, Math.min(1.2 - drive.box.front, 0)).applyQuaternion(q)); lamp.beam.quaternion.copy(q); lamp.light.intensity = car.lights && night > 0.02 ? BRIGHT[kind] * Math.min(night * 1.4, 1) : 0
      const seen = eye.update(place, q, heading, speed, dt); camera.getWorldDirection(ahead); look = Math.atan2(ahead.x, -ahead.z); guest.slot.visible = seen; if (seen) guest.update(look - heading - seat.turn, dt)
    },
    /** Can one get out here? Not in the air. */
    lands: () => !flies(kind) || place.y - Math.max(physics.level(place.x, place.z) ?? place.y, physics.water(place.x, place.z).level) < 1.2,
    /** A free place beside the vehicle, for getting out. */
    beside(): Spot { const [r, a] = seat?.out ?? [-1.45, 0]; const box = kind === 'jeep' ? undefined : feelOf(kind, drive).box; if (kind === 'boat') return ashore(physics, place, heading, box!); if (drive) return outOfBox(physics, flies(kind) ? { x: place.x, y: physics.level(place.x, place.z) ?? place.y, z: place.z } : place, heading, box!, [r, a]); if (kind === 'bus') return outOf(physics, place, heading, [[r, a], [r, a - 2], [-r, a + 2], [0, 6.6], [0, -7.6]], 7); return outOf(physics, place, heading, [[r, a], [-r, a], [r, a - 0.9], [-r, a - 0.9], [0, -2.9], [0, 2.9]], kind === 'jeep' ? 2.4 : 1.2) },
    leave() { seat = null; lamp.light.intensity = 0; keys.free(); guest?.sit(null) },
    async wear(b: Body) { clothes = b; await guest?.figure.wear(b) },
    nextView() { if (seat) eye.next() }, tilt(x: number, y: number, dt: number) { if (seat) eye.tilt(x, y, dt) }, zoom(by: number) { eye.zoom(by) }, face(degrees: number) { eye.face((degrees * Math.PI) / 180, heading) },
    dispose() { offShift(); keys.dispose(); guest?.dispose() },
  }
}
export type Passenger = ReturnType<typeof createPassenger>
