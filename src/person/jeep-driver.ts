/** The same person who walks, sitting in the jeep with the hands on the wheel. The shape is made when somebody drives for the first time. */
import { Quaternion, Vector3, type Object3D } from 'three'
import { createFigure, type Body } from './figure'
import { HANDS, SEAT } from './jeep-feel'
import { ARM, FORE_ARM, UPPER_ARM } from './shape'

const UPPER = UPPER_ARM, FORE = FORE_ARM + 0.05, X = new Vector3(1, 0, 0)
export function createDriver(slot: Object3D, body?: Body) {
  const figure = createFigure(body), bones = Object.fromEntries(figure.mesh.skeleton.bones.map((b) => [b.name, b]))
  // The hips of the figure are 0.95 m over its feet. Who is tall or small is so here too, but not more than fits between the seat and the wheel.
  let k = 1; const seat = () => { k = Math.min(Math.max(figure.size, 0.92), 1.06); figure.group.scale.setScalar(k); figure.group.position.set(SEAT.x, SEAT.y - 0.95 * k, SEAT.z) }; seat(); slot.add(figure.group)
  const bend = (name: string, x: number, y = 0, z = 0) => bones[name]?.rotation.set(x, y, z, 'YXZ'), lean = -0.13
  bend('spine', -lean); bend('chest', 0.07); bend('neck', -0.1); bend('head', -0.08)
  const rest = new Vector3(); for (const [n, s] of [['L', -1], ['R', 1]] as const) { bend(`thigh${n}`, 1.5, s * -0.2); bend(`shin${n}`, -0.72); bend(`foot${n}`, -0.5); bend(`grip${n}`, 0, 0, s * -1.15); bones[`hand${n}`].quaternion.setFromAxisAngle(rest.set(s * Math.sin(ARM), -Math.cos(ARM), 0), s * -0.5) }
  const shoulder = new Vector3(), hand = new Vector3(), way = new Vector3(), elbow = new Vector3(), down = new Vector3(), a = new Quaternion(), b = new Quaternion(), base = new Quaternion(), place = new Vector3()
  return {
    figure,
    /** The hands go with the wheel, and the driver looks where the jeep turns. */
    update(steer: number) {
      seat(); const t = Math.min(Math.max(steer, -0.95), 0.95); bend('neck', -0.1, -steer * 0.16); bend('head', -0.08, -steer * 0.2); figure.group.updateMatrixWorld(true)
      for (const [n, s] of [['L', -1], ['R', 1]] as const) {
        // Where the hand holds on: a little over the middle, at the side.
        const at = (s > 0 ? 0.2 : Math.PI - 0.2) - t, r = HANDS.round; hand.set(Math.cos(at) * r, Math.sin(at) * r, 0.02).applyAxisAngle(X, HANDS.tilt - Math.PI / 2).add(place.set(HANDS.x, HANDS.y, HANDS.z)).sub(figure.group.position).divideScalar(k)
        const arm = bones[`arm${n}`], fore = bones[`fore${n}`], chest = arm?.parent; if (!arm || !fore || !chest) return
        figure.group.worldToLocal(arm.getWorldPosition(shoulder)); base.copy(bones.hips.quaternion).multiply(bones.spine.quaternion).multiply(bones.chest.quaternion).invert()
        way.copy(hand).sub(shoulder); const d = Math.min(way.length(), UPPER + FORE - 0.005); way.normalize(); const c = (UPPER * UPPER + d * d - FORE * FORE) / (2 * UPPER * d), h = UPPER * Math.sqrt(Math.max(1 - c * c, 0))
        down.set(s * 0.55, -1, 0.15); down.addScaledVector(way, -down.dot(way)).normalize(); elbow.copy(shoulder).addScaledVector(way, c * UPPER).addScaledVector(down, h)
        rest.set(s * Math.sin(ARM), -Math.cos(ARM), 0); a.setFromUnitVectors(rest, elbow.clone().sub(shoulder).normalize().applyQuaternion(base)); b.setFromUnitVectors(rest, hand.clone().sub(elbow).normalize().applyQuaternion(base)); arm.quaternion.copy(a); fore.quaternion.copy(a).invert().multiply(b)
      }
    },
    dispose() { figure.dispose() },
  }
}
