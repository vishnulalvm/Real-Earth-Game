/** The same person who walks, sitting on a bike: hands on the handlebar, feet on the pegs or pedals, one foot down when it stands. Or at the wheel of a car, a bus or a boat. Arms and legs find their own way to where they hold on. */
import { Euler, Quaternion, Vector3, type Object3D } from 'three'
import type { DriveLife } from '../assets/life'
import { CRANK, HEAD, HELM, helmOf, type BikeKind, type Fit } from './bike-feel'
import { createFigure, type Body } from './figure'
import { ARM, FORE_ARM, SHIN, THIGH, UPPER_ARM } from './shape'

const soft = (a: number, b: number, v: number) => { const t = Math.min(Math.max((v - a) / (b - a), 0), 1); return t * t * (3 - 2 * t) }
/** How somebody rides just now. `foot`: 0..1, one foot is on the ground. `trod`: the angle of the pedals. `fast`: metres a second. `drive`: the measures of the vehicle, when it has some. */
export interface Riding { kind: BikeKind; drive?: DriveLife | null; fit: Fit; bar: number; lean: number; foot: number; trod: number; fast: number }

const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b), SITS = { knee: 0.2, grip: 1.15 }
const HOLDS = { knee: 0.32, grip: 1.35 }
export function createRider(slot: Object3D, body?: Body) {
  const holds = [new Vector3(), new Vector3()], steps = [new Vector3(), new Vector3()], v = new Vector3(), e = new Euler(0, 0, 0, 'YXZ')
  const figure = createFigure(body), bones = Object.fromEntries(figure.mesh.skeleton.bones.map((b) => [b.name, b])); slot.add(figure.group); let fit: Fit | null = null, k = 1
  /** Who is tall or small is so here too, but not more than fits on the bike. */
  const seat = (f: Fit) => { k = Math.min(Math.max(figure.size, 0.92), 1.06); figure.group.scale.setScalar(k); figure.group.position.set(f.hips[0], f.hips[1] - 0.95 * k, f.hips[2]) }
  const bend = (name: string, x: number, y = 0, z = 0) => bones[name]?.rotation.set(x, y, z, 'YXZ'), root = new Vector3(), way = new Vector3(), out = new Vector3(), mid = new Vector3(), rest = new Vector3(), dir = new Vector3(), goal = new Vector3(), a = new Quaternion(), b = new Quaternion(), base = new Quaternion(), whole = new Quaternion(), flat = new Quaternion()
  /** Two bones from their root to a goal, in the space of the figure. `pole`: to which side the joint between them goes. Returns how the lower one lies. */
  function reach(upper: string, lower: string, chain: string[], to: Vector3, pole: Vector3, U: number, L: number): Quaternion {
    const up = bones[upper], low = bones[lower]; figure.group.worldToLocal(up.getWorldPosition(root)); base.identity(); for (const n of chain) base.multiply(bones[n].quaternion); whole.copy(base); base.invert()
    way.copy(to).sub(root); const d = Math.min(Math.max(way.length(), 0.1), U + L - 0.004); way.normalize(); const c = (U * U + d * d - L * L) / (2 * U * d), h = U * Math.sqrt(Math.max(1 - c * c, 0)); out.copy(pole).addScaledVector(way, -pole.dot(way)).normalize(); mid.copy(root).addScaledVector(way, c * U).addScaledVector(out, h); goal.copy(root).addScaledVector(way, d)
    a.setFromUnitVectors(rest, dir.copy(mid).sub(root).normalize().applyQuaternion(base)); b.setFromUnitVectors(rest, dir.copy(goal).sub(mid).normalize().applyQuaternion(base)); up.quaternion.copy(a); low.quaternion.copy(a).invert().multiply(b); return whole.multiply(b)
  }
  const pole = new Vector3(), to = new Vector3(), X = new Vector3(1, 0, 0)
  const rider = {
    figure,
    /** Hands to the handlebar, feet to the pegs, the pedals or the ground. */
    ride({ kind, drive = null, fit, bar, lean, foot, trod, fast }: Riding) {
      if (kind !== 'bicycle' && kind !== 'motorbike') {
        // As in the jeep: the hands hold the steering wheel at its sides and go with it, and both feet stay inside. A handlebar is held at its ends.
        const { helm: [x, y, z, rake, round], bars } = helmOf(kind, drive)!, t = bars ? bar : clamp(bar * HELM.turns, -0.95, 0.95)
        for (const [i, s] of [[0, -1], [1, 1]] as const) { if (bars) holds[i].set(s * (round - 0.015), 0.02, 0.04); else holds[i].set(s * Math.cos(0.2) * round, 0.02, -Math.sin(0.2) * round); holds[i].applyEuler(e.set(0, -t, 0)).applyEuler(e.set(rake, 0, 0)).add(v.set(x, y, z)); steps[i].set(fit.hips[0] + s * fit.foot[0], fit.foot[1], fit.foot[2]) }
        return rider.update(holds, steps, clamp(bar * 1.2, -0.8, 0.8), 0, 0, SITS)
      }
      const h = HEAD[kind], treads = kind === 'bicycle'
      // The hands go with the handlebar: around the head of the fork, which lies back.
      for (const [i, s] of [[0, -1], [1, 1]] as const) {
        v.set(s * fit.hand[0], fit.hand[1] - h.y, fit.hand[2] - h.z).applyEuler(e.set(-h.rake, 0, 0)).applyEuler(e.set(0, -bar, 0)).applyEuler(e.set(h.rake, 0, 0)); holds[i].set(v.x, v.y + h.y, v.z + h.z)
        if (treads) { const a = trod + (s < 0 ? Math.PI : 0); steps[i].set(s * (fit.foot[0] + 0.02), CRANK.y - Math.cos(a) * CRANK.arm + 0.1, CRANK.z - Math.sin(a) * CRANK.arm + 0.09) } else steps[i].set(s * fit.foot[0], fit.foot[1], fit.foot[2])
      }
      steps[0].lerp(v.set(-0.3, 0.085, treads ? 0.02 : -0.02), foot)
      rider.update(holds, steps, Math.min(Math.max(bar * 0.9 + lean * 0.5, -0.8), 0.8), soft(8, 24, fast), treads ? -0.12 * Math.sin(trod) : 0)
    },
    sit(f: Fit) { fit = f; seat(f) },
    /** `hands`, `feet`: left and right, in the space of the bike. `look`: how far the head turns to the right. `crouch`: 0..1, the faster the lower. `knee`: how far the knees go aside. `grip`: how far the fingers close. */
    update(hands: Vector3[], feet: Vector3[], look: number, crouch: number, toes: number, { knee, grip }: { knee: number; grip: number } = HOLDS) {
      if (!fit) return; seat(fit); const lean = fit.lean + crouch * 0.16; bend('hips', -lean * 0.35); bend('spine', -lean * 0.4); bend('chest', -lean * 0.25); bend('neck', lean * 0.25, -look * 0.4); bend('head', lean * 0.3 - 0.05, -look * 0.5); figure.group.updateMatrixWorld(true)
      for (const [i, n, s] of [[0, 'L', -1], [1, 'R', 1]] as const) {
        rest.set(s * Math.sin(ARM), -Math.cos(ARM), 0); reach(`arm${n}`, `fore${n}`, ['hips', 'spine', 'chest'], to.copy(hands[i]).sub(figure.group.position).divideScalar(k), pole.set(s * 0.75, -0.8, 0.25), UPPER_ARM, FORE_ARM + 0.05)
        // The palms look down and the fingers close around the grips: half of the turn is in the forearm.
        bones[`fore${n}`].quaternion.multiply(flat.setFromAxisAngle(rest, s * -0.7)); bones[`hand${n}`].quaternion.setFromAxisAngle(rest, s * -0.75); bend(`grip${n}`, 0, 0, s * -grip)
        rest.set(0, -1, 0); const shin = reach(`thigh${n}`, `shin${n}`, ['hips'], to.copy(feet[i]).sub(figure.group.position).divideScalar(k), pole.set(s * knee, 0.35, -1), THIGH, SHIN); bones[`foot${n}`].quaternion.copy(shin.invert()).multiply(flat.setFromAxisAngle(X, toes))
      }
    },
    dispose() { figure.dispose() },
  }
  return rider
}
