/** From how an animal holds itself to its joints: legs that reach their footprint, a neck that reaches the grass, lying, sitting. Writes into one row of the table, makes nothing new. */
import { B, BONES, rigOf, type Rig, type Spec } from './body'
import { OWN } from './coat'
import { clamp, mix, soft } from './net'

/** What a kind is able to do, calculated once from its measures. In metres and radians. */
export interface Frame {
  rig: Rig; spec: Spec; h: number
  /** The height of the middle of the body, about which it turns. */
  mid: number
  /** How far it goes down when it lies on its belly, on its side, and when it sits; how far the back leans when it sits. */
  belly: number; flank: number; sit: number; lean: number
  /** The neck and the head when the mouth is at the ground, and how far the front of the body goes down for it. */
  low: number; lowHead: number; bow: number
  /** Where the feet stand at rest, seen from the middle: to the side, and to the back. Front, hind. */
  foot: [[number, number], [number, number]]
  /** From the hip to the fetlock at rest. */
  reach: [number, number]
  /** Ears that hang do so however the head is held. */ limp: number
}
/** How it holds itself now. All angles are changes against the resting body; nose, neck: up is positive. */
export interface Pose {
  sink: number; pitch: number; roll: number; shift: number; bend: number
  neck: number; neckYaw: number; head: number; headYaw: number; headRoll: number; jaw: number
  ears: number; earL: number; earR: number; tail: number; tailUp: number; breath: number
  lie: number; side: number; sit: number; /** On which side it lies: -1 or 1. */ hand: number
  /** Trunk of an elephant: how far curled, and to the side. */ curl: number; curlSide: number
  /** For each foot (front left, front right, hind left, hind right): its place seen from the middle (side, up, back), how much the joint is bent more, and how the hoof turns. */
  feet: Float32Array
}
export const newPose = (): Pose => ({ sink: 0, pitch: 0, roll: 0, shift: 0, bend: 0, neck: 0, neckYaw: 0, head: 0, headYaw: 0, headRoll: 0, jaw: 0, ears: 0, earL: 0, earR: 0, tail: 0, tailUp: 0, breath: 0, lie: 0, side: 0, sit: 0, hand: 1, curl: 0, curlSide: 0, feet: new Float32Array(20) })

const mouth = (f: Pick<Frame, 'rig'>, neck: number, head: number): number => {
  const J = f.rig.joints, at = (b: number) => [J[b * 3 + 1], J[b * 3 + 2]], a = at(B.neck1), b = at(B.neck2), c = at(B.head), go = (p: number[], q: number[], t: number) => (q[0] - p[0]) * Math.cos(t) - (q[1] - p[1]) * Math.sin(t), t = f.rig.tilt - head
  return a[0] + go(a, b, neck * 0.6) + go(b, c, neck) - Math.sin(t) * f.rig.headLong - Math.cos(t) * f.rig.headLong * 0.13
}
export function frameOf(spec: Spec): Frame {
  const rig = rigOf(spec), h = spec.h, mid = (spec.trunk.reduce((s, t) => s + t[1], 0) / spec.trunk.length) * h, under = Math.min(...spec.trunk.slice(1, -1).map((t) => t[1] - t[3])) * h, wide = Math.max(...spec.trunk.map((t) => t[2])) * h
  const base = { rig, spec, h, mid }, head = rig.tilt - 1.12; let low = 0; while (low > -2.35 && mouth(base, low, head) > 0.02 * h) low -= 0.02
  const rest = Math.max(mouth(base, low, head) - 0.02 * h, 0), hip = spec.hind.j[0], arm = spec.front.j
  const reach = [spec.front, spec.hind].map((l) => Math.hypot(l.j[3][0] - l.j[0][0], l.j[3][1] - l.j[0][1]) * h) as [number, number]
  // Sitting up: only so far as the forelegs still reach the ground.
  let lean = 0.86; while (lean > 0.1 && 0.2 + (arm[0][0] - hip[0]) * Math.cos(lean) - (arm[0][1] - hip[1]) * Math.sin(lean) > (reach[0] / h) * 0.98 + arm[3][0]) lean -= 0.02
  return {
    ...base, belly: under + 0.012 * h, flank: mid - wide * 0.93, lean, sit: mid + (hip[0] * h - mid) * Math.cos(lean) - hip[1] * h * Math.sin(lean) - 0.2 * h, limp: spec.ears.dir[1] < -0.3 && spec.foot === 'hoof' ? 0.85 : 0, low, lowHead: head, bow: Math.min(rest, 0.16 * h), reach,
    foot: [spec.front, spec.hind].map((l) => [l.x[1] * h, (l.j[3][1] - (spec.foot === 'hoof' ? 0.035 : 0.01)) * h]) as Frame['foot'],
  }
}

const R = new Float32Array(9), P = new Float32Array(3), A = new Float32Array(4), Q = new Float32Array(4)
/** R = turn about z, then y, then x (the last one first). */
function turned(x: number, y: number, z: number): void {
  const a = Math.cos(x), b = Math.sin(x), c = Math.cos(y), d = Math.sin(y), e = Math.cos(z), f = Math.sin(z)
  R[0] = e * c; R[1] = e * d * b - f * a; R[2] = e * d * a + f * b; R[3] = f * c; R[4] = f * d * b + e * a; R[5] = f * d * a - e * b; R[6] = -d; R[7] = c * b; R[8] = c * a
}
/** The four angles of a leg that ends at (up, back), seen from its hip: hoof turned by `turn`, the wrist or heel bent more by `flex`. */
function reachTo(f: Frame, k: number, up: number, back: number, flex: number, turn: number): void {
  const { long, angle } = f.rig.legs[k], foot = angle[3] + turn, y = up + Math.cos(foot) * long[3], z = back + Math.sin(foot) * long[3], d = Math.max(Math.hypot(y, z), 1e-4), s = k ? 1 : -1
  const less = (f.reach[k] - d) / f.h, more = k ? clamp(less * 3.4, -0.6, 1.7) : clamp((less - 0.02) * 3, 0, 2.2), w = angle[2] - angle[1] + s * (flex + more), S = Math.hypot(long[1] + long[2] * Math.cos(w), long[2] * Math.sin(w)), beta = Math.atan2(long[2] * Math.sin(w), long[1] + long[2] * Math.cos(w))
  const line = Math.atan2(-z, -y), top = line + s * Math.acos(clamp((long[0] * long[0] + d * d - S * S) / (2 * long[0] * d), -1, 1)), strut = Math.atan2(-(z + Math.sin(top) * long[0]), -(y + Math.cos(top) * long[0]))
  A[0] = top; A[1] = strut - beta; A[2] = A[1] + w; A[3] = foot
}

/** Writes the joints of an animal into its row of the table. */
export function hold(f: Frame, p: Pose, out: Float32Array, at: number): void {
  const J = f.rig.joints, mid = f.mid, h = f.h
  const lie = p.lie, side = p.side * p.hand, down = p.sink + f.belly * lie + f.flank * p.side + f.sit * p.sit, pitch = p.pitch + f.lean * p.sit, roll = p.roll + side * 1.5 + lie * p.hand * 0.1
  /** The joint `b` at P with the turn R goes into the row; `wide`: a little larger, for breathing. */
  const write = (b: number, wide = 1) => {
    const o = at + b * 12, x = J[b * 3], y = J[b * 3 + 1], z = J[b * 3 + 2]
    for (let i = 0; i < 3; i++) { const a = R[i * 3] * wide, c = R[i * 3 + 1] * wide, e = R[i * 3 + 2]; out[o + i * 4] = a; out[o + i * 4 + 1] = c; out[o + i * 4 + 2] = e; out[o + i * 4 + 3] = P[i] - a * x - c * y - e * z }
  }
  /** P goes on from joint `a` to joint `b`, turned by R. */
  const go = (a: number, b: number) => { const x = J[b * 3] - J[a * 3], y = J[b * 3 + 1] - J[a * 3 + 1], z = J[b * 3 + 2] - J[a * 3 + 2]; P[0] += R[0] * x + R[1] * y + R[2] * z; P[1] += R[3] * x + R[4] * y + R[5] * z; P[2] += R[6] * x + R[7] * y + R[8] * z }
  /** P is the joint `b` in the body, turned about the middle by R. */
  const inBody = (b: number) => { const x = J[b * 3], y = J[b * 3 + 1] - mid, z = J[b * 3 + 2]; P[0] = p.shift + R[0] * x + R[1] * y + R[2] * z; P[1] = mid - down + R[3] * x + R[4] * y + R[5] * z; P[2] = R[6] * x + R[7] * y + R[8] * z }

  turned(pitch, p.bend * 0.5, roll); inBody(B.chest); write(B.chest, 1 + p.breath * 0.4); inBody(B.neck1); const nx = P[0], ny = P[1], nz = P[2]
  turned(pitch, 0, roll); inBody(B.spine); write(B.spine, 1 + p.breath)
  turned(pitch, -p.bend * 0.5, roll); inBody(B.hips); write(B.hips, 1 + p.breath * 0.25)
  // The tail hangs down from the hips, whatever the back does.
  inBody(B.tail1); const long = f.spec.tail[0][0] - f.spec.tail[f.spec.tail.length - 1][0] > 0.3 ? lie : 0; const last = f.spec.tail[f.spec.tail.length - 1], laid = f.spec.foot === 'paw' && last[1] - f.spec.tail[0][1] > 0.8 ? p.sit : 0, round = laid * p.hand /* a sitting cat lays its tail around itself */
  turned(-p.tailUp - long * 0.35 - laid * 0.15, p.tail * 0.5 - p.bend * 0.5 + round * 0.35, roll); write(B.tail1); go(B.tail1, B.tail2); turned(-p.tailUp * 1.3 - long * 0.7 - laid * 0.42, p.tail * 0.9 + round * 1.1, roll); write(B.tail2); go(B.tail2, B.tail3); turned(-p.tailUp * 1.1 - long * 1.35 + laid * 0.4, p.tail * 1.5 + round * 1.9, roll); write(B.tail3)

  // The neck and the head keep their own slope, so that the head stays level when the body leans.
  const free = 1 - p.side
  P[0] = nx; P[1] = ny; P[2] = nz; turned(p.neck * 0.6 + pitch * 0.4, p.neckYaw * 0.4 + p.bend * 0.5, roll); write(B.neck1); go(B.neck1, B.neck2)
  turned(p.neck + pitch * 0.1, p.neckYaw * 0.8 + p.bend * 0.5, roll); write(B.neck2); go(B.neck2, B.head)
  const yaw = p.neckYaw + p.headYaw + p.bend * 0.5; turned(p.head, yaw, roll + p.headRoll * free); write(B.head); const hx = P[0], hy = P[1], hz = P[2]
  go(B.head, B.jaw); turned(p.head - p.jaw, yaw + p.jaw * 0.25, roll + p.headRoll * free); write(B.jaw)
  // An ear turns about its root: to the front or the back, and it drops.
  for (let e = 0; e < 2; e++) { const b = e ? B.earR : B.earL, s = e ? 1 : -1; P[0] = hx; P[1] = hy; P[2] = hz; turned(p.head, yaw, roll + p.headRoll * free); go(B.head, b); const flick = e ? p.earR : p.earL; turned(p.head * (1 - f.limp), yaw + s * (p.ears * 0.55 + flick * 0.7), roll + p.headRoll * free - s * (flick * 0.35 - p.ears * 0.1)); write(b) }
  P[0] = hx; P[1] = hy; P[2] = hz; turned(p.head, yaw, roll + p.headRoll * free); go(B.head, B.hose1)
  for (let i = 0; i < 4; i++) { turned(p.head * (1 - (i + 1) * 0.25) + p.curl * (i + 0.4) * 0.42, yaw * (1 - i * 0.25) + p.curlSide * i * 0.3, roll + p.curlSide * i * 0.22); write(B.hose1 + i); if (i < 3) go(B.hose1 + i, B.hose1 + i + 1) }

  for (let n = 0; n < 4; n++) {
    const k = n >> 1, s = n & 1 ? 1 : -1, first = (k ? B.hl1 : B.fl1) + (n & 1) * 4, leg = f.rig.legs[k], F = p.feet, o = n * 5, r = f.spec.front.r[1] * h
    turned(pitch, k ? -p.bend * 0.5 : p.bend * 0.5, roll); inBody(first)
    const x0 = P[0], y0 = P[1], z0 = P[2], taper = leg.x[1] - leg.x[0], toe = Math.abs(Math.sin(F[o + 4])) * f.spec.footSize * h * 0.9, dx = F[o] - x0 - s * taper; let out_ = Math.atan2(dx, Math.max(y0 - F[o + 1], 0.2 * h)) * (1 - p.side)
    reachTo(f, k, -Math.hypot(y0 - F[o + 1] - toe, dx), F[o + 2] - z0, F[o + 3], F[o + 4])
    // Lying on the belly: the legs are folded under the body, or, with paws, laid to the front.
    const fold = soft(0.3, 1, lie), paws = f.spec.foot === 'paw', { long, angle } = leg
    if (fold > 0) {
      const floor = r * 1.05
      if (k) { Q[0] = 0.72; const knee = y0 - long[0] * Math.cos(Q[0]); Q[1] = -Math.acos(clamp((knee - floor) / long[1], 0, 1)); Q[2] = 1.5; Q[3] = paws ? angle[3] : 1.5 }
      else if (paws) { Q[0] = -0.75; const elbow = y0 - long[0] * Math.cos(Q[0]); Q[1] = Math.acos(clamp((elbow - floor) / long[1], 0, 1)); Q[2] = 1.52; Q[3] = angle[3] }
      else { Q[0] = -0.95; const elbow = y0 - long[0] * Math.cos(Q[0]); Q[1] = Math.acos(clamp((elbow - floor) / long[1], 0, 1)); const straight = s === p.hand && f.spec.foot === 'hoof'; Q[2] = straight ? 1.5 : -1.5; Q[3] = straight ? 1.45 : -1.75 }
      for (let i = 0; i < 4; i++) A[i] = mix(A[i], Q[i], fold); out_ = mix(out_, k ? p.hand * (s === p.hand ? 0.34 : 0.1) : s * 0.02, fold)
    }
    if (p.sit > 0 && k) { const w = soft(0.2, 1, p.sit); Q[0] = 1.25; const knee = y0 - long[0] * Math.cos(Q[0]); Q[1] = -Math.acos(clamp((knee - r) / long[1], -0.2, 1)); Q[2] = 1.5; Q[3] = angle[3]; for (let i = 0; i < 4; i++) A[i] = mix(A[i], Q[i], w); out_ = mix(out_, s * 0.16, w) }
    if (p.side > 0) {
      // On the side: legs lie loose on the ground, the upper ones a little further to the front.
      const upper = s === -p.hand ? 0 : 1, w = soft(0.15, 0.9, p.side); Q[0] = k ? 0.42 - upper * 0.2 : -0.12 + upper * 0.28; Q[1] = k ? -0.5 : 0.42 - upper * 0.3; Q[2] = k ? 0.28 : 0.02 - upper * 0.35; Q[3] = angle[3] - 0.45
      for (let i = 0; i < 4; i++) A[i] = mix(A[i], Q[i], w); out_ = mix(out_, -p.hand * (upper ? 0.02 : 0.3) * -1, w)
    }
    for (let i = 0; i < 4; i++) { turned(A[i] - leg.angle[i], 0, (p.side > 0 ? side * 1.5 : 0) + out_); write(first + i); if (i < 3) go(first + i, first + i + 1) }
  }
}
export { BONES, OWN }
