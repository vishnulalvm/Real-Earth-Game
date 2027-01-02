/** The camera while driving: softly behind the jeep, or in the eyes of the driver. It only touches the camera when it is asked to. */
import { Euler, Quaternion, Vector3, type PerspectiveCamera } from 'three'
import type { Ground } from '../world/parts'
import { EYE, EYES } from './jeep-feel'
import type { Physics } from './physics'

export type JeepView = 'behind' | 'driver'
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v), turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), glide = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)
export function createJeepCamera(camera: PerspectiveCamera, ground: Ground, physics: Physics, calm: boolean, head: { x: number; y: number; z: number } = EYES) {
  const at = new Vector3(), look = { x: 0, y: 0, z: 0 }, from = new Vector3(), first = new Quaternion(), eyes = new Vector3(), e = new Euler(0, 0, 0, 'YXZ'), goal = new Vector3(), aim = new Quaternion()
  let view: JeepView = 'behind', yaw = 0, side = 0, wantSide = 0, tip = 0, wantTip = 0, far: number = EYE.far, wantFar: number = EYE.far, rest = 9, ahead = 0, high = 0, grown = 1, over = 0, room = 1e9, t = 1, long = 1, nod = 0, bank = 0
  const fly = (seconds: number) => { from.copy(camera.position); first.copy(camera.quaternion); t = 0; long = calm ? 0.01 : seconds }
  const look_ = (dx: number, dy: number) => { wantSide = view === 'behind' ? wantSide + dx : clamp(wantSide + dx, -2.4, 2.4); wantTip = clamp(wantTip + dy, view === 'behind' ? -0.35 : -0.9, view === 'behind' ? 0.95 : 0.9) }
  return {
    get view() { return view },
    /** Takes the camera from where it is now. */
    take(place: Vector3, heading: number) { yaw = heading; side = wantSide = tip = wantTip = ahead = 0; high = place.y; room = 1e9; rest = 9; fly(1.2) },
    next() { view = view === 'behind' ? 'driver' : 'behind'; side = wantSide = tip = wantTip = 0; fly(0.9) },
    turn(dx: number, dy: number) { rest = 0; look_(dx, dy) },
    /** The phone itself was turned, in `dt` seconds. A hand that shakes while driving does not keep the view from going back. */
    tilt(dx: number, dy: number, dt: number) { if (rest < 0) return; if (Math.hypot(dx, dy) > 0.5 * dt) rest = 0; look_(dx, dy) },
    face(rad: number, heading: number) { rest = -1; wantSide = side + turn(rad - (view === 'behind' ? yaw : heading) - side) },
    /** What is larger than the jeep is seen from so many times as far, and from so many metres higher. */
    size(times: number, higher: number) { grown = times; over = higher },
    zoom(by: number) { wantFar = clamp(wantFar * 0.8 ** by, 4, 16) },
    shift(x: number, z: number) { from.x += x; from.z += z },
    /** False: one looks through the eyes of the driver, so do not draw them. */
    update(place: Vector3, q: Quaternion, heading: number, speed: number, dt: number): boolean {
      const ease = (k: number) => 1 - Math.exp(-dt * k), fast = Math.abs(speed); rest += dt
      // Who looks around while standing may go on looking. While driving the view goes back by itself.
      if (rest > EYE.back && fast > 1) { wantSide = turn(wantSide); wantSide *= 1 - ease(1.8); wantTip *= 1 - ease(1.8); if (Math.abs(side) > 4) side = turn(side) }
      side += (wantSide - side) * ease(16); tip += (wantTip - tip) * ease(16); far += (wantFar - far) * ease(6); yaw += turn(heading - yaw) * ease(EYE.follow * (0.45 + Math.min(fast / 9, 1)))
      ahead += (speed * EYE.ahead - ahead) * ease(1.6); high = Math.abs(high - place.y) > 4 ? place.y : high + (place.y - high) * ease(9)
      if (view === 'behind') {
        const a = yaw + side, down = EYE.down + tip - Math.min(fast / 25, 1) * 0.045, d0 = far * grown * (1 + 0.1 * Math.min(fast / 22, 1)), c = Math.cos(down)
        at.set(place.x + Math.sin(heading) * ahead * 0.55, high + EYE.high + over, place.z - Math.cos(heading) * ahead * 0.55); look.x = -Math.sin(a) * c; look.y = Math.sin(down); look.z = Math.cos(a) * c
        // From over the jeep back to the camera: what is between them brings it closer at once, and lets it go slowly.
        eyes.set(place.x, high + EYE.high + over + 0.25, place.z); goal.set(at.x + look.x * d0, at.y + look.y * d0, at.z + look.z * d0); aim.identity(); const dx = goal.x - eyes.x, dy = goal.y - eyes.y, dz = goal.z - eyes.z, whole = Math.hypot(dx, dy, dz) || 1, free = Math.max(physics.free(eyes, { x: dx / whole, y: dy / whole, z: dz / whole }, whole + 0.4) - 0.4, 0.8) / whole
        room = free < room ? free : Math.min(room + Math.max(dt * 0.4, (free - room) * ease(2.5)), 1); const k = Math.min(room, 1); goal.set(eyes.x + dx * k, eyes.y + dy * k, eyes.z + dz * k)
        for (const part of [0.5, 1]) { const land = ground.height(eyes.x + dx * k * part, eyes.z + dz * k * part); if (land !== null) goal.y = Math.max(goal.y, land + 0.55) }
        aim.setFromEuler(e.set(-Math.asin(clamp((goal.y - at.y) / Math.max(goal.distanceTo(at), 0.5), -1, 1)), -a, 0))
      } else {
        // The head does not nod as much as the jeep does.
        e.setFromQuaternion(q, 'YXZ'); nod += (e.x - nod) * ease(10); bank += (e.z - bank) * ease(8); goal.set(head.x, head.y, head.z).applyQuaternion(q).add(place); aim.setFromEuler(e.set(nod * 0.75 - tip - 0.12, -(heading + side + clamp(turn(heading - yaw), -0.5, 0.5) * 0.25), bank * 0.5))
      }
      if (t < 1) { t = Math.min(t + dt / long, 1); const k = glide(t); goal.lerpVectors(from, goal, k); aim.copy(first.clone().slerp(aim, k)) }
      camera.position.copy(goal); camera.quaternion.copy(aim); return view === 'behind' || t < 0.6
    },
  }
}
