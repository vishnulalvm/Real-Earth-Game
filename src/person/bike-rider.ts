/** The same person who walks, sitting on a bike: hands on the handlebar, feet on the pegs or pedals, one foot down when it stands. Arms and legs find their own way to where they hold on. */
import { Quaternion, Vector3, type Object3D } from 'three'
import type { Fit } from './bike-feel'
import { createFigure } from './figure'
import { ARM, FORE_ARM, SHIN, THIGH, UPPER_ARM } from './shape'

export function createRider(slot: Object3D) {
  const figure = createFigure(), bones = Object.fromEntries(figure.mesh.skeleton.bones.map((b) => [b.name, b])); slot.add(figure.group); let fit: Fit | null = null
  const bend = (name: string, x: number, y = 0, z = 0) => bones[name]?.rotation.set(x, y, z, 'YXZ'), root = new Vector3(), way = new Vector3(), out = new Vector3(), mid = new Vector3(), rest = new Vector3(), dir = new Vector3(), goal = new Vector3(), a = new Quaternion(), b = new Quaternion(), base = new Quaternion(), whole = new Quaternion(), flat = new Quaternion()
  /** Two bones from their root to a goal, in the space of the figure. `pole`: to which side the joint between them goes. Returns how the lower one lies. */
  function reach(upper: string, lower: string, chain: string[], to: Vector3, pole: Vector3, U: number, L: number): Quaternion {
    const up = bones[upper], low = bones[lower]; figure.group.worldToLocal(up.getWorldPosition(root)); base.identity(); for (const n of chain) base.multiply(bones[n].quaternion); whole.copy(base); base.invert()
    way.copy(to).sub(root); const d = Math.min(Math.max(way.length(), 0.1), U + L - 0.004); way.normalize(); const c = (U * U + d * d - L * L) / (2 * U * d), h = U * Math.sqrt(Math.max(1 - c * c, 0)); out.copy(pole).addScaledVector(way, -pole.dot(way)).normalize(); mid.copy(root).addScaledVector(way, c * U).addScaledVector(out, h); goal.copy(root).addScaledVector(way, d)
    a.setFromUnitVectors(rest, dir.copy(mid).sub(root).normalize().applyQuaternion(base)); b.setFromUnitVectors(rest, dir.copy(goal).sub(mid).normalize().applyQuaternion(base)); up.quaternion.copy(a); low.quaternion.copy(a).invert().multiply(b); return whole.multiply(b)
  }
  const pole = new Vector3(), to = new Vector3(), X = new Vector3(1, 0, 0)
  return {
    figure,
    sit(f: Fit) { fit = f; figure.group.position.set(f.hips[0], f.hips[1] - 0.95, f.hips[2]) },
    /** `hands`, `feet`: left and right, in the space of the bike. `look`: how far the head turns to the right. `crouch`: 0..1, the faster the lower. */
    update(hands: Vector3[], feet: Vector3[], look: number, crouch: number, toes: number) {
      if (!fit) return; const lean = fit.lean + crouch * 0.16; bend('hips', -lean * 0.35); bend('spine', -lean * 0.4); bend('chest', -lean * 0.25); bend('neck', lean * 0.25, -look * 0.4); bend('head', lean * 0.3 - 0.05, -look * 0.5); figure.group.updateMatrixWorld(true)
      for (const [i, n, s] of [[0, 'L', -1], [1, 'R', 1]] as const) {
        rest.set(s * Math.sin(ARM), -Math.cos(ARM), 0); reach(`arm${n}`, `fore${n}`, ['hips', 'spine', 'chest'], to.copy(hands[i]).sub(figure.group.position), pole.set(s * 0.75, -0.8, 0.25), UPPER_ARM, FORE_ARM + 0.05); bend(`hand${n}`, 0.25)
        rest.set(0, -1, 0); const shin = reach(`thigh${n}`, `shin${n}`, ['hips'], to.copy(feet[i]).sub(figure.group.position), pole.set(s * 0.32, 0.35, -1), THIGH, SHIN); bones[`foot${n}`].quaternion.copy(shin.invert()).multiply(flat.setFromAxisAngle(X, toes))
      }
    },
    dispose() { figure.dispose() },
  }
}
