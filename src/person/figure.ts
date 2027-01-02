/**
 * Moves the figure. The feet lead: each one is put down at a place in the world and stays exactly there until it is lifted, so it never slides.
 * Hips, knees and ankles follow from that, arms and shoulders swing against the legs. Everything is a sum of soft curves, no recorded movement.
 * All of it is calculated for a body of 1.74 m. Who is smaller or larger is drawn so, and lives in a world that is as much larger or smaller: so the steps fit.
 */
import { Bone, Box3, BufferAttribute, BufferGeometry, Euler, Group, Matrix4, Quaternion, Skeleton, SkinnedMesh, Vector3, type Material, type Object3D } from 'three'
import type { GunLife } from '../assets/life'
import { PLAIN } from './avatar'
import { TALL, type Body } from './body'
import { GESTURES, type Gesture } from './gestures'
import { ANKLE, ARM, FORE_ARM, HIP, HIP_X, JOINTS, SHIN, THIGH, TOES, UPPER_ARM } from './shape'
import { createStuff } from './stuff'

export type { Body }
export interface Moves {
  /** The feet of the walker, smoothed between the steps. */
  place: Vector3
  /** Radians, 0 = north, clockwise. */
  heading: number
  vx: number; vz: number
  grounded: boolean; up: number
  /** The direction in which the visitor looks, for the head. */
  look: number
  deep: number
  /** On the belly, leaning on the elbows. */
  lies?: boolean
  /** The number of a gesture, see gestures.ts. 0: none. */
  does?: number
  /** One is about to jump: the knees bend first. */
  leaps?: boolean
  /** Who holds a weapon aims it: so far it looks up, in radians. Missing: it is carried low, across the body. */
  aims?: number
  /** Height of what one stands on. */
  floor: (x: number, z: number) => number
}
/** Something for the right hand, as it lies in its file: see GunLife. */
export interface Held { thing: Object3D; life: GunLife }
/** A foot as others need it: where it is in the world, and if it came down just now. */
export interface Foot { x: number; y: number; z: number; yaw: number; hit: boolean; down: boolean }
interface Own extends Foot { side: -1 | 1; /** Radians: heel up is positive, toes up negative. */ pitch: number; lift: number; fx: number; fy: number; fz: number; fyaw: number; fpitch: number; /** 0..1 of a small step while standing, 1 is done. */ step: number }

const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v), mix = (a: number, b: number, t: number) => a + (b - a) * t
const soft = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), RAD = Math.PI / 180, TAU = Math.PI * 2
/** A curve through points [at, value], soft at each of them. */
const curve = (t: number, ...p: [number, number][]) => { let i = 0; while (i < p.length - 2 && t > p[i + 1][0]) i++; return mix(p[i][1], p[i + 1][1], soft(p[i][0], p[i + 1][0], t)) }
/** From the ankle to the ball of the foot and to the heel, along the foot. Beyond `ROLL` the ball leaves the ground too, and one goes over the tips of the toes. */
const BALL = TOES, HEEL = 0.062, TIP = 0.062, ROLL = 34 * RAD
/** Where the ankle is when the foot is turned by `pitch`: how far before its place on the flat ground, and how high. */
const over = (pitch: number): [number, number] => { const arm = pitch > 0 ? BALL : -HEEL, c = Math.cos(pitch), s = Math.sin(pitch), t = Math.max(pitch - ROLL, 0); return [arm - arm * c + ANKLE * s + TIP * (1 - Math.cos(t)), arm * s + ANKLE * c + TIP * Math.sin(t)] }
/** How long a leg is with so much bend in the knee. */
const long = (bend: number) => Math.sqrt(THIGH * THIGH + SHIN * SHIN + 2 * THIGH * SHIN * Math.cos(bend * RAD)), STRIKE = long(5), LEG = long(3)

/** `first`: the body it wears, see body.ts: several figures can wear one, and it does not end with one of them. Without it the figure is there as soon as it wears something. */
export function createFigure(first?: Body) {
  const nothing = new BufferGeometry(), stuff = createStuff(PLAIN), worn: SkinnedMesh[] = []
  const bones = JOINTS.map(([name]) => { const b = new Bone(); b.name = name; return b }), by = Object.fromEntries(bones.map((b) => [b.name, b])) as Record<string, Bone>, rest = JOINTS.map(([, , x, y, z]) => new Vector3(x, y, z))
  JOINTS.forEach(([, parent], i) => { if (parent === null) { bones[i].position.copy(rest[i]); return } const p = JOINTS.findIndex((j) => j[0] === parent); bones[p].add(bones[i]); bones[i].position.copy(rest[i]).sub(rest[p]) })
  const mesh = new SkinnedMesh(nothing, stuff.material), group = new Group(), skeleton = new Skeleton(bones); mesh.add(bones[0]); mesh.visible = false; mesh.updateMatrixWorld(true); mesh.bind(skeleton); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; group.add(mesh)
  let gone = false, asked: Body | null = null, seen = true, size = 1, skirted = false
  /** Changes the body and the clothes. The old ones stay until the new ones are there; what was asked last is worn. */
  async function wear(b: Body): Promise<void> {
    asked = b; await b.ready; if (gone || asked !== b) return
    for (const m of worn) m.removeFromParent(); worn.length = 0; mesh.geometry = b.geometry; stuff.wear(b.look, b.colour); size = b.look.body.height / TALL; skirted = ['skirt', 'long_skirt', 'mundu'].includes(b.look.bottom.kind); mesh.visible = true
    for (const { geometry, material } of b.worn) { const m = new SkinnedMesh(geometry, material === 'body' ? stuff.material : material); m.bind(skeleton, mesh.bindMatrix); m.castShadow = mesh.castShadow && !(m.material as Material).transparent; m.receiveShadow = true; m.frustumCulled = mesh.frustumCulled; m.boundingSphere = mesh.boundingSphere; worn.push(m); mesh.add(m) }
    sleeves?.end(); sleeves = null; show(seen)
  }
  const show = (on: boolean) => { seen = on; for (const m of [mesh, ...worn]) { const a = m.material as Material; if (a === stuff.material) a.colorWrite = a.depthWrite = on; else m.visible = on } if (on && sleeves) sleeves.mesh.visible = false }
  /** Through one's own eyes one sees only the arms, and only when they hold something. They are made when they are needed for the first time. */
  let sleeves: { mesh: SkinnedMesh; end: () => void } | null = null
  const ready = first ? wear(first) : Promise.resolve()

  const legs: Own[] = ([-1, 1] as const).map((side) => ({ side, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, lift: 0, fx: 0, fy: 0, fz: 0, fyaw: 0, fpitch: 0, down: true, step: 1, hit: false })), feet: Foot[] = legs.map((f) => ({ x: 0, y: 0, z: 0, yaw: 0, hit: false, down: f.down }))
  let phase = 0, moving = false, active = 0, run = 0, time = 0, body = 0, lower = 0, dip = 0, dipping = 0, was = true, yaw = 0, turning = 0, glance = 0, glanceTo = 0, glanceAt = 4, blinkAt = 2, blinked = 1, gazeX = 0, gazeY = 0, gazeAt = 1, leapt = false, air = 0, lean = 0, bank = 0, low = 0, crawl = 0, crawls = 0, high = 0, rising = 0, flown = 0, ahead = 0.3, hill = 0, push = 0, pace = 0
  let weight = 0, weightTo = 0, weightAt = 2, habit = 0, habitAt = 9, habitFor = 0, doing: Gesture | null = null, done = 0, doneFor = 0
  const q = new Quaternion(), qp = new Quaternion(), qa = new Quaternion(), qb = new Quaternion(), qc = new Quaternion(), e = new Euler(), m = new Matrix4(), v = new Vector3(), hip = new Vector3(), ankle = new Vector3(), knee = new Vector3(), right = new Vector3(), upv = new Vector3(), back = new Vector3(), dir = new Vector3(), place = new Vector3()
  const set = (name: string, x: number, y: number, z: number) => by[name].quaternion.setFromEuler(e.set(x, y, z, 'YXZ'))
  /** What the figure is told, in its own metres. */
  const o = { place, heading: 0, vx: 0, vz: 0, grounded: true, look: 0, deep: 0, lies: false, does: 0, leaps: false, aims: undefined as number | undefined, floor: (x: number, z: number) => told.floor(x * size, z * size) / size }; let told: Moves = { place, heading: 0, vx: 0, vz: 0, grounded: true, up: 0, look: 0, deep: 0, floor: () => 0 }
  const hear = (t: Moves) => { told = t; place.copy(t.place).divideScalar(size); o.heading = t.heading; o.vx = t.vx / size; o.vz = t.vz / size; o.grounded = t.grounded; o.look = t.look; o.deep = t.deep / size; o.lies = !!t.lies; o.does = t.does ?? 0; o.leaps = !!t.leaps; o.aims = t.aims }
  const tell = () => legs.forEach((f, i) => { const g = feet[i]; g.x = f.x * size; g.y = f.y * size; g.z = f.z * size; g.yaw = f.yaw; g.hit = f.hit; g.down = f.down })
  /** Where the feet belong when standing. Who rests on one leg puts the other one a little forward. */
  const home = (f: Own) => { const c = Math.cos(o.heading), s = Math.sin(o.heading), a = f.side * 0.1, b = f.side * 0.02 + (weightTo * f.side < 0 ? 0.045 : 0); return { x: place.x + c * a + s * b, z: place.z + s * a - c * b, yaw: o.heading + f.side * (weightTo * f.side < 0 ? 0.3 : 0.15) } }
  /** Puts both feet under the body at once. */
  function reset(t: Moves): void { hear(t); for (const f of legs) { const h = home(f); Object.assign(f, { ...h, y: o.floor(h.x, h.z), pitch: 0, lift: 0, down: true, step: 1, hit: false }) } body = high = place.y; yaw = o.heading; moving = false; active = air = flown = rising = 0; was = true; dip = dipping = lower = 0; low = o.lies ? 1 : 0; tell() }
  const lift = (f: Own) => { f.down = false; f.fx = f.x; f.fy = f.y + f.lift; f.fz = f.z; f.fyaw = f.yaw; f.fpitch = f.pitch }

  /** Who aims looks at the goal and goes to the side or backwards too: the feet turn only as far as the hips let them. */
  const way = (to: number) => { if (!gun || raise < 0.3) return to; const off = turn(to - o.heading); return o.heading + clamp(Math.abs(off) > 1.75 ? turn(off + Math.PI) : off, -0.8, 0.8) }
  function walk(dt: number, speed: number): void {
    // Uphill and downhill the steps are shorter.
    const steep = 1 - 0.3 * soft(0.1, 0.6, Math.abs(hill)), stride = mix(1.42 * Math.max(speed / 1.5, 0.12) ** 0.55, 3.25 * (Math.max(speed, 1) / 5) ** 0.7, run) * steep, stance = mix(mix(0.66, 0.6, soft(0.4, 1.3, speed)), 0.28, run), dx = o.vx / speed, dz = o.vz / speed, firm = soft(0.3, 1.4, speed), toes = way(Math.atan2(dx, -dz))
    ahead = stance * stride * mix(0.418, 0.355, run)
    if (!moving) {
      // The foot that is further behind goes first.
      moving = true; const l = legs[0].x * dx + legs[0].z * dz, r = legs[1].x * dx + legs[1].z * dz; phase = l <= r ? stance : stance + 0.5
    }
    phase = (phase + (speed * dt) / stride) % 1
    const strike = mix(-18 * firm, -6, run) * RAD
    for (const f of legs) {
      const p = (phase + (f.side < 0 ? 0 : 0.5)) % 1
      if (p < stance) {
        if (!f.down) { f.down = true; f.lift = 0; f.y = o.floor(f.x, f.z); f.hit = true }
        const u = p / stance, walks = curve(u, [0, -18], [0.13, 0], [0.5, 0], [0.82, 13], [1, 63]), runs = curve(u, [0, -6], [0.14, 0], [0.42, 4], [1, 74])
        f.pitch = mix(walks * firm, runs, run) * RAD
      } else {
        if (f.down) lift(f)
        const u = (p - stance) / (1 - stance), left = (1 - p) * stride + ahead, wide = f.side * mix(0.062, 0.03, run), tx = place.x + dx * left - dz * wide, tz = place.z + dz * left + dx * wide
        // It starts at once and comes to rest softly.
        const uu = u * u, uuu = uu * u, g = -2 * uuu + 3 * uu + mix(0.55, 0.35, run) * (uuu - 2 * uu + u) + 0.12 * (uuu - uu), ground = o.floor(tx, tz)
        f.x = mix(f.fx, tx, g); f.z = mix(f.fz, tz, g); f.y = mix(f.fy, ground, soft(0, 0.8, u))
        const above = Math.max(o.floor(f.x, f.z) - f.y, 0)
        f.lift = above + mix(curve(u, [0, 0], [0.3, 0.045], [0.62, 0.022], [0.85, 0.022], [1, 0]) * mix(0.45, 1, firm), curve(u, [0, 0], [0.36, 0.26], [0.7, 0.16], [1, 0]) * soft(2, 5.5, speed), run)
        f.yaw = f.fyaw + turn(toes + f.side * 0.09 - f.fyaw) * soft(0, 0.8, u)
        const way = mix(curve(u, [0, 63], [0.1, 64], [0.5, 12], [0.74, -6], [1, -18]) * firm, curve(u, [0, 74], [0.3, 92], [0.62, 44], [0.86, 0], [1, -6]), run) * RAD
        f.pitch = mix(mix(f.fpitch, way, soft(0, 0.22, u)), strike, soft(0.9, 1, u))
      }
    }
  }
  /** Standing: when a foot is not where it belongs, it makes one small step, never both at once. */
  function stand(dt: number): void {
    if (moving) { moving = false; for (const f of legs) { if (!f.down) { lift(f); f.step = 0.2 } else f.step = 1 } }
    for (const f of legs) {
      const h = home(f), other = legs[f.side < 0 ? 1 : 0], off = Math.hypot(f.x - h.x, f.z - h.z), twist = Math.abs(turn(f.yaw - h.yaw))
      if (f.step >= 1) {
        // Who dances lifts one heel and then the other, and the toes stay where they are.
        f.pitch += ((doing === 'dance' ? 0.42 * Math.max(-Math.sin(doneFor * 3.9) * f.side, 0) ** 1.5 : 0) - f.pitch) * (1 - Math.exp(-dt * 11)); f.lift = 0; f.down = true
        // The foot that is farther off goes first, and while one turns they follow quickly.
        if (other.step >= 1 && (off > 0.06 || twist > 0.42) && off + twist * 0.25 >= Math.hypot(other.x - home(other).x, other.z - home(other).z) + Math.abs(turn(other.yaw - home(other).yaw)) * 0.25 - 1e-6) { lift(f); f.step = 0 }
      } else {
        f.step = Math.min(f.step + dt / mix(0.42, 0.3, soft(0.5, 3, Math.abs(turning))), 1); const u = f.step, g = soft(0, 1, u); f.x = mix(f.fx, h.x, g); f.z = mix(f.fz, h.z, g); f.y = mix(f.fy, o.floor(h.x, h.z), g); f.yaw = f.fyaw + turn(h.yaw - f.fyaw) * g
        f.lift = Math.sin(Math.PI * u) * 0.04; f.pitch = mix(f.fpitch, 0, soft(0, 0.7, u)) + 0.3 * Math.sin(Math.PI * u) * (1 - u); if (u >= 1) { f.down = true; f.hit = true }
      }
    }
  }
  /** The ankle of a foot that is turned over its toes or its heel, in the world. */
  const ankleOf = (f: Own, pitch: number, out: Vector3): Vector3 => { const [far, up] = over(pitch); return out.set(f.x + Math.sin(f.yaw) * far, f.y + f.lift + up, f.z - Math.cos(f.yaw) * far) }

  const M = (x: Vector3, y: Vector3, z: Vector3, out: Quaternion) => out.setFromRotationMatrix(m.makeBasis(x, y, z))
  /** From the hip to the ankle there is one way for the knee. `ankle` and `right`, the axis of the knee, are in the space of the figure. `k`: how much of it. Returns in qb how the shin lies. */
  function leg(n: string, side: number, k = 1): void {
    hip.set(side * HIP_X, HIP - 0.95, 0).applyQuaternion(by.hips.quaternion).add(by.hips.position); dir.copy(ankle).sub(hip); let far = dir.length(); if (far > LEG) { ankle.copy(hip).addScaledVector(dir, LEG / far); far = LEG } dir.normalize()
    const bend = Math.acos(clamp((THIGH * THIGH + far * far - SHIN * SHIN) / (2 * THIGH * far), -1, 1)); right.addScaledVector(dir, -right.dot(dir)).normalize()
    // Turned about the axis to the right, the knee goes to the front.
    knee.copy(dir).applyAxisAngle(right, bend); upv.copy(knee).negate(); M(right, upv, back.crossVectors(right, upv), qa); q.copy(by.hips.quaternion).invert().multiply(qa); by[`thigh${n}`].quaternion.slerp(q, k)
    knee.multiplyScalar(THIGH).add(hip); upv.copy(knee).sub(ankle).normalize(); M(right, upv, back.crossVectors(right, upv).normalize(), qb); by[`shin${n}`].quaternion.slerp(qa.invert().multiply(qb), k)
  }
  const shoulder = new Vector3(), elbow = new Vector3(), wrist = new Vector3(), pole = new Vector3(), chest = new Quaternion(), a0 = new Vector3(), h0 = new Vector3(), turned = new Quaternion()
  /** Brings a hand to a place, in the space of the figure. `pole`: to which side the elbow goes. `k`: how much of it. */
  function arm(side: -1 | 1, x: number, y: number, z: number, px: number, py: number, pz: number, k: number): void {
    const n = side < 0 ? 'L' : 'R'; chest.identity(); shoulder.copy(by[`arm${n}`].position)
    for (const b of ['chest', 'spine', 'hips']) { shoulder.applyQuaternion(by[b].quaternion).add(by[b].position); chest.premultiply(by[b].quaternion) }
    dir.set(x, y, z).sub(shoulder); const far = clamp(dir.length(), 0.08, UPPER_ARM + FORE_ARM - 0.004); dir.normalize(); const c = (UPPER_ARM ** 2 + far * far - FORE_ARM ** 2) / (2 * UPPER_ARM * far), up = UPPER_ARM * Math.sqrt(Math.max(1 - c * c, 0))
    pole.set(px, py, pz); pole.addScaledVector(dir, -pole.dot(dir)).normalize(); elbow.copy(dir).multiplyScalar(c * UPPER_ARM).addScaledVector(pole, up); wrist.copy(dir).multiplyScalar(far).sub(elbow).normalize(); elbow.normalize(); right.crossVectors(elbow, wrist).normalize()
    // At rest the arm stands off, and its elbow bends to the front.
    a0.set(-side * Math.sin(ARM), Math.cos(ARM), 0); h0.set(Math.cos(ARM), side * Math.sin(ARM), 0); M(h0, a0, back.crossVectors(h0, a0), turned).invert()
    M(right, upv.copy(elbow).negate(), back.crossVectors(right, upv), qa).multiply(turned); M(right, upv.copy(wrist).negate(), back.crossVectors(right, upv), qb).multiply(turned)
    by[`arm${n}`].quaternion.slerp(q.copy(chest).invert().multiply(qa), k); by[`fore${n}`].quaternion.slerp(qa.invert().multiply(qb), k)
  }
  const ease3 = (name: string, x: number, y: number, z: number, k: number) => by[name].quaternion.slerp(qc.setFromEuler(e.set(x, y, z, 'YXZ')), k)

  /** Bends a joint from where it is now towards lying, and a little more on the way there: nobody falls over like a board. */
  const bend = (name: string, x: number, y: number, z: number, between = 0) => { ease3(name, x, y, z, soft(0, 1, low)); if (between) by[name].quaternion.multiply(qb.setFromEuler(e.set(between * Math.sin(Math.PI * soft(0, 1, low)), 0, 0))) }
  /** On the belly: the chest stands on the elbows, the legs lie behind. Arms and legs take turns while one crawls. */
  function lie(dt: number, speed: number): void {
    const k = soft(0, 1, low), s = Math.sin(o.heading), c = Math.cos(o.heading), rise = (x: number, z: number) => clamp((o.floor(place.x + x * 0.6, place.z + z * 0.6) - o.floor(place.x - x * 0.6, place.z - z * 0.6)) / 1.2, -1, 1)
    crawl = (crawl + (speed * dt) / 0.75) % 1; crawls += (soft(0.05, 0.35, speed) - crawls) * (1 - Math.exp(-dt * 6)); const way = Math.sin(crawl * TAU) * crawls
    by.hips.position.lerp(v.set(0, 0.145, 0.05), k)
    q.setFromEuler(e.set(Math.atan(rise(s, -c)), 0, Math.atan(rise(c, s)), 'YXZ')).multiply(qa.setFromEuler(e.set(-Math.PI / 2, 0, way * 0.1, 'YXZ'))); by.hips.quaternion.slerp(q, k)
    bend('spine', 0.24, 0, way * -0.08); bend('chest', 0.28, 0, way * -0.08); bend('neck', 0.36, -glance * 0.35, 0); bend('head', 0.34, -glance * 0.5, 0)
    for (const side of [-1, 1] as const) {
      const n = side < 0 ? 'L' : 'R', reach = way * side, pull = Math.max(-reach, 0)
      bend(`arm${n}`, 1.48 + reach * 0.32, 0, side * 0.1); bend(`fore${n}`, 1.08 - reach * 0.2, side * 0.35, 0); bend(`hand${n}`, 0, 0, 0); bend(`grip${n}`, 0.1, 0, 0)
      bend(`thigh${n}`, 0.08, 0, side * (0.14 + pull * 0.6), 0.9); bend(`shin${n}`, 0, 0, side * -pull * 0.85, -1.6); bend(`foot${n}`, -1.2, 0, 0); bend(`toes${n}`, 0, 0, 0)
    }
  }
  /** What others shall see. Each comes softly over what the body does anyway, and goes again. */
  function gesture(dt: number): void {
    const want = low > 0.05 || air > 0.5 ? null : (GESTURES[o.does - 1] ?? null)
    if (doing !== want && done > 0.01) done = Math.max(done - dt / (doing === 'sit' ? 0.7 : 0.3), 0); else { if (doing !== want) { doing = want; doneFor = 0 } done = clamp(done + (doing ? dt / (doing === 'sit' ? 0.9 : 0.35) : -dt)) }
    doneFor += dt; if (!doing || done <= 0) return; const k = soft(0, 1, done), t = doneFor, L = by.hips.position
    if (doing === 'wave') {
      const w = Math.sin(t * 9.5) * soft(0.25, 0.6, t); arm(1, 0.385, 1.62 + L.y - 0.95, -0.16, 0.9, -0.55, 0.3, k); ease3('handR', -0.1, -1.5, -0.1 + w * 0.34, k); by.foreR.quaternion.multiply(qc.setFromEuler(e.set(0, 0, w * 0.2 * k))); ease3('gripR', -0.05, 0, 0, k)
      by.head.quaternion.multiply(qc.setFromEuler(e.set(0.02, 0, -0.07 * k))); by.chest.quaternion.multiply(qc.setFromEuler(e.set(0, 0, 0.045 * k)))
    } else if (doing === 'point') {
      // Where one looks, there goes the hand, if the arm can do it.
      const a = clamp(turn(o.look - o.heading), -0.75, 1.5); arm(1, 0.16 + Math.sin(a) * 0.62, 1.44 + L.y - 0.95, -Math.cos(a) * 0.62, 0.5, -1, 0.2, k); ease3('handR', 0.02, 0, 0, k); ease3('gripR', 0, 0, 0, k)
      by.chest.quaternion.multiply(qc.setFromEuler(e.set(0, -a * 0.16 * k, 0))); by.head.quaternion.multiply(qc.setFromEuler(e.set(0, -a * 0.3 * k, 0)))
    } else if (doing === 'clap') {
      const open = 0.045 + 0.105 * Math.abs(Math.sin(t * 9.2)) ** 1.4
      for (const s of [-1, 1] as const) { const n = s < 0 ? 'L' : 'R'; arm(s, s * open, 1.23 + L.y - 0.95 + s * 0.012, -0.3, s * 0.75, -0.9, 0.35, k); ease3(`hand${n}`, 0.5, 0, s * 0.18, k); ease3(`grip${n}`, 0.06, 0, 0, k) }
      by.chest.quaternion.multiply(qc.setFromEuler(e.set(-0.05 * k, 0, 0)))
    } else if (doing === 'dance') {
      // To one side and to the other, with the hands up, as at a wedding.
      const b = t * 3.9, s1 = Math.sin(b), up = Math.abs(Math.cos(b)); L.x += s1 * 0.075 * k; L.y -= (0.028 + 0.034 * up) * k; by.hips.quaternion.multiply(qc.setFromEuler(e.set(0, s1 * 0.2 * k, -s1 * 0.085 * k)))
      by.spine.quaternion.multiply(qc.setFromEuler(e.set(0, -s1 * 0.16 * k, s1 * 0.1 * k))); by.chest.quaternion.multiply(qc.setFromEuler(e.set(0.03 * k, -s1 * 0.1 * k, s1 * 0.06 * k))); by.head.quaternion.multiply(qc.setFromEuler(e.set(0.03 * up * k, 0, -s1 * 0.12 * k)))
      for (const s of [-1, 1] as const) { const n = s < 0 ? 'L' : 'R', h = Math.sin(b + s * 0.9); arm(s, s * (0.31 + 0.05 * h) + s1 * 0.05, 1.56 + 0.09 * h + L.y - 0.95, -0.2 - 0.05 * up, s * 0.9, -0.7, 0.1, k); ease3(`hand${n}`, -0.35 * h, s * -1.1, s * 0.2 * h, k); ease3(`grip${n}`, 0.25 + 0.3 * up, 0, 0, k) }
    } else if (doing === 'sit') {
      // Down with crossed legs, the hands on the knees.
      const hung = Math.sin(Math.PI * k); L.lerp(v.set(0, 0.125, 0.1), k); L.z += hung * 0.12; by.hips.quaternion.slerp(qc.setFromEuler(e.set(-0.1 - hung * 0.5, 0, 0)), k); ease3('spine', 0.02, 0, 0, k); ease3('chest', 0.04 + Math.sin(time * 1.5) * 0.008, 0, 0, k)
      // In a skirt the legs lie side by side in front, and the cloth over them: crossed legs would tear it.
      if (skirted) for (const s of [-1, 1] as const) { const n = s < 0 ? 'L' : 'R'; ankle.set(s * 0.06 + 0.03, 0.085, -0.665 + s * 0.03); right.set(1, 0, 0); leg(n, s, k); ease3(`foot${n}`, -0.3, 0, s * -0.12, k); ease3(`toes${n}`, 0, 0, 0, k); arm(s, s * 0.11, 0.235, -0.21, s, -0.1, 0.7, k); ease3(`hand${n}`, 0.2, s * 0.9, 0, k); ease3(`grip${n}`, 0.3, 0, 0, k) }
      else for (const s of [-1, 1] as const) { const n = s < 0 ? 'L' : 'R'; ankle.set(s * -0.085, s > 0 ? 0.09 : 0.075, s > 0 ? -0.27 : -0.19); right.set(-0.05, s * 1, s * 0.25).multiplyScalar(s); v.set(s * 1, 0.34, -0.5); right.crossVectors(upv.copy(ankle).sub(hip.set(s * HIP_X, 0.1, 0.1)), v).normalize(); leg(n, s, k); ease3(`foot${n}`, -0.62, 0, s * 0.3, k); ease3(`toes${n}`, 0, 0, 0, k); arm(s, s * 0.325, 0.235, -0.13, s * 0.6, -0.2, 1, k); ease3(`hand${n}`, 0.25, s * 0.5, 0, k); ease3(`grip${n}`, 0.45, 0, 0, k) }
    }
  }
  /** Standing still, one does something with a hand now and then. */
  function habits(dt: number, idle: number): void {
    const free = idle > 0.95 && !doing && !gun && low === 0 && air < 0.1; if (!free) { if (!habit) habitAt = Math.max(habitAt, 6); habitFor = habit ? Math.min(habitFor, 0.35) : 0 }
    if (!habit) { habitAt -= dt; if (habitAt < 0 && free) { habit = Math.random() < 0.5 ? 1 : 2; habitFor = 3.4; habitAt = 14 + Math.random() * 18 } return }
    habitFor -= dt; if (habitFor <= 0) { habit = 0; return } const k = soft(0, 0.7, habitFor) * soft(3.4, 2.5, habitFor), y = by.hips.position.y - 0.95, rub = Math.sin(time * 7) * 0.012
    // A hand in the neck, or the strap is put right.
    if (habit === 1) { arm(1, 0.06, 1.545 + y + rub, 0.1, 0.9, 0.35, -0.25, k); ease3('handR', 0.3, 0.9, 0, k); ease3('gripR', 0.5, 0, 0, k); by.head.quaternion.multiply(qc.setFromEuler(e.set(-0.14 * k, 0.1 * k, -0.05 * k))) }
    else { arm(-1, -0.1, 1.33 + y + rub, -0.155, -0.7, -0.8, 0.3, k); ease3('handL', 0.35, 0, -0.3, k); ease3('gripL', 0.9, 0, 0, k); by.head.quaternion.multiply(qc.setFromEuler(e.set(-0.1 * k, 0.16 * k, 0))) }
  }

  // ---- What one holds
  let gun: Held | null = null, long = false, butt = 0, top = 0, raise = 0, loose = 0, jolt = 0
  /** It hangs here, in the space of the figure: so it is as much smaller or larger as the person is. */
  const slot = new Group(), grip = new Vector3(), fore = new Vector3(), muzzle = new Vector3(), at = new Vector3(), lay = new Quaternion(), to = new Vector3(), lies = new Quaternion(), goal = new Vector3(), palm = new Vector3(), hand = new Quaternion(), twist = new Quaternion(), one = new Quaternion()
  /** How the hands lie on it. The right one is around the grip, with the fingers to the front and the thumb above. The left one carries it from below, or closes around the right one when it is short. */
  const RIGHT = new Quaternion().setFromEuler(new Euler(76 * RAD, 0, 0)), LEFT = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3(0.28, 0.96, 0), new Vector3(-0.46, 0.13, 0.88), new Vector3(0.84, -0.25, 0.48))), BESIDE = new Quaternion().setFromEuler(new Euler(62 * RAD, 0.35, 0.2)), BACK = RIGHT.clone().invert(), PALM_R = new Vector3(-0.03, -0.072, -0.008), PALM_L = new Vector3(0.034, -0.07, 0)
  function hold(h: Held | null): void {
    if (h?.thing === gun?.thing) return; slot.clear(); slot.removeFromParent(); gun = h; jolt = 0; if (!h) { if (sleeves) sleeves.mesh.visible = false; return }
    h.thing.removeFromParent(); const box = new Box3().setFromObject(h.thing), { hand2 } = h.life; grip.set(...h.life.grip); muzzle.set(...h.life.muzzle); const far = grip.z - muzzle.z
    long = hand2 ? grip.z - hand2[2] > 0.14 : far > 0.45; butt = clamp(box.max.z - grip.z, 0, 0.5); top = clamp(box.max.y - grip.y, 0.03, 0.3)
    if (hand2) fore.set(...hand2); else if (long) fore.set(muzzle.x, muzzle.y - 0.02, grip.z - Math.min(far * 0.55, 0.36)); else fore.copy(grip)
    raise = seen ? 0 : 1; loose = long ? 0 : 1; slot.add(h.thing); group.add(slot)
  }
  /** Where a bone is, in the space of the figure. */
  const whereIs = (name: string, p: Vector3, r: Quaternion) => { p.set(0, 0, 0); r.identity(); for (let b: Object3D | null = by[name]; b && b !== mesh; b = b.parent) { p.applyQuaternion(b.quaternion).add(b.position); r.premultiply(b.quaternion) } }
  /** Where the grip is while one aims, and how the weapon lies then. Through the eyes it is fixed to the eyes, else to the shoulders. */
  function aimed(p: Vector3, r: Quaternion, up: number, kick = 0): void {
    const a = clamp(turn(o.look - o.heading), -1.9, 1.9), L = by.hips.position; r.setFromEuler(e.set(up + kick * 0.05, -a, 0, 'YXZ'))
    if (!seen) { p.set(long ? 0.125 : 0.1, long ? -0.17 : -0.15, (long ? -0.3 : -0.4) + kick * 0.03).applyQuaternion(r); p.y += mix(1.625 + (L.y - 0.95) * 0.8, 0.46, soft(0, 1, low)) + place.y - body; return }
    p.set(long ? 0.105 : 0.045, (long ? clamp(1.545 - top, 1.33, 1.47) : clamp(1.55 - top, 1.38, 1.5)) - 1.42, (long ? -clamp(butt + 0.07, 0.24, 0.33) : -0.44) + kick * 0.035).applyQuaternion(r); p.x += L.x; p.y += 1.42 + L.y - 0.95; p.z += L.z
  }
  /** Turns a hand as it shall lie and closes it. Half of the turn is in the forearm, as it really is. */
  function clasp(side: -1 | 1, want: Quaternion, close: number, k: number): void {
    const n = side < 0 ? 'L' : 'R', lower = by[`fore${n}`], x = side * Math.sin(ARM), y = -Math.cos(ARM); whereIs(`fore${n}`, v, qa); q.copy(qa).invert().multiply(want); const d = q.x * x + q.y * y; twist.set(x * d, y * d, 0, q.w); if (twist.lengthSq() > 1e-6) { twist.normalize(); lower.quaternion.multiply(qc.copy(one).slerp(twist, 0.5 * k)) }
    whereIs(`fore${n}`, v, qa); by[`hand${n}`].quaternion.slerp(q.copy(qa).invert().multiply(want), k); by[`grip${n}`].quaternion.slerp(qc.setFromEuler(e.set(0, 0, -side * close, 'XYZ')), k)
  }
  /** Brings it up, and both hands to it. What is short hangs in the right hand as long as nobody aims; so does everything in water and on the belly. */
  function holding(dt: number, t: number, a: number): void {
    const ease = (k: number) => 1 - Math.exp(-dt * k), rests = doing ? soft(0, 1, done) : 0, wet = o.deep > 0.85, aims = !seen || (o.aims !== undefined && !doing && low < 0.02 && !wet), up = o.aims ?? 0, L = by.hips.position
    raise = seen ? raise + ((aims ? 1 : 0) - raise) * ease(aims ? 18 : 6) : 1; loose += ((!aims && (!long || wet || o.lies) ? 1 : 0) - loose) * ease(aims ? 18 : 7); jolt *= 1 - ease(13); const k = soft(0, 1, raise), falls = loose * (1 - k), yaw_ = clamp(turn(o.look - o.heading), -1.9, 1.9), blade = long ? 0.62 : 0.12
    if (k > 0.001) {
      // The left shoulder goes forward, the trunk leans with the weapon, and the head comes to it.
      const trunk = qa.setFromEuler(e.set(clamp(up, -0.9, 0.9) * 0.42 - 0.03, -yaw_ - blade, 0, 'YXZ')), half = qb.copy(by.hips.quaternion).slerp(trunk, 0.45), head = hand.setFromEuler(e.set(clamp(up, -1, 1) * 0.9 - 0.05, -yaw_ - (long ? 0.04 : 0), long ? -0.13 : -0.02, 'YXZ')), neck = twist.copy(trunk).slerp(head, 0.5)
      by.spine.quaternion.slerp(q.copy(by.hips.quaternion).invert().multiply(half), k); by.chest.quaternion.slerp(q.copy(half).invert().multiply(trunk), k); by.neck.quaternion.slerp(q.copy(trunk).invert().multiply(neck), k); by.head.quaternion.slerp(q.copy(neck).invert().multiply(head), k)
    }
    // Carried: across the body, the barrel to the left and a little down. It goes along with the steps.
    const s = Math.sin(t) * a, hop = Math.cos(2 * t) * a; at.set(0.165 + L.x - s * 0.012, 1.075 + L.y - 0.95 + hop * mix(0.004, 0.02, run), -0.185 + L.z - 0.03 * run); lay.setFromEuler(e.set(-0.2 + hop * 0.03 * run, 1.12 + s * mix(0.03, 0.13, run), 0, 'YXZ'))
    aimed(to, lies, up, jolt); at.lerp(to, k); lay.slerp(lies, k)
    if (falls < 0.999) { const w = (1 - falls) * (1 - rests); hand.copy(lay).multiply(RIGHT); goal.copy(at).sub(palm.copy(PALM_R).applyQuaternion(hand)); arm(1, goal.x, goal.y, goal.z, mix(0.9, 0.85, k), mix(-0.5, -0.85, k), mix(0.75, 0.25, k), w); hand.copy(lay).multiply(RIGHT); clasp(1, hand, 1.5, w) }
    if (falls > 0.001) { by.gripR.quaternion.slerp(qc.setFromEuler(e.set(0, 0, -1.5)), falls * (1 - rests)); if (low < 0.02) by.foreR.quaternion.multiply(qc.setFromEuler(e.set(0.22 * falls, 0, 0))) }
    // From here on it is where the right hand is, and the left one follows it.
    whereIs('handR', at, hand); at.add(palm.copy(PALM_R).applyQuaternion(hand)); lay.copy(hand).multiply(BACK); slot.quaternion.copy(lay); slot.position.copy(at).sub(palm.copy(grip).applyQuaternion(lay)); slot.scale.setScalar(Math.max(1 - rests, 0.001)); slot.visible = rests < 0.98
    const w = (long ? 1 - falls : k) * (1 - rests)
    if (w > 0.001) {
      hand.copy(lay).multiply(long ? LEFT : BESIDE); palm.copy(PALM_L).applyQuaternion(hand); whereIs('armL', shoulder, qa)
      // Who has short arms holds it nearer to the body.
      to.copy(fore).sub(grip); if (!long) to.add(v.set(-0.012, -0.022, -0.03)); goal.copy(to).applyQuaternion(lay).add(at).sub(palm); for (let i = 0; i < 12 && long && goal.distanceTo(shoulder) > UPPER_ARM + FORE_ARM - 0.012; i++) { to.multiplyScalar(0.94); goal.copy(to).applyQuaternion(lay).add(at).sub(palm) }
      arm(-1, goal.x, goal.y, goal.z, long ? -0.45 : -0.8, -1, 0.1, w); hand.copy(lay).multiply(long ? LEFT : BESIDE); clasp(-1, hand, long ? 1.05 : 1.35, w)
    }
    if (!seen && !sleeves && mesh.visible && asked) sleeves = armsOf(asked); if (sleeves) sleeves.mesh.visible = !seen && rests < 0.5
  }
  /** The arms alone, out of the same body: with its points, and only the triangles that belong to them. */
  function armsOf(b: Body): { mesh: SkinnedMesh; end: () => void } {
    const all = b.geometry, index = all.index!, bone = all.getAttribute('skinIndex'), share = all.getAttribute('skinWeight'), its = new Set(JOINTS.flatMap(([n], i) => (/^(fore|hand|grip)/.test(n) ? [i] : []))), is = (i: number) => { let most = 0, j = 0; for (let c = 0; c < 4; c++) { const w = share.getComponent(i, c); if (w > most) { most = w; j = bone.getComponent(i, c) } } return its.has(j) }, out: number[] = []
    for (let i = 0; i < index.count; i += 3) { const x = index.getX(i), y = index.getX(i + 1), z = index.getX(i + 2); if (is(x) && is(y) && is(z)) out.push(x, y, z) }
    const g = new BufferGeometry(); for (const [n, a] of Object.entries(all.attributes)) g.setAttribute(n, a); g.setIndex(new BufferAttribute(new Uint32Array(out), 1)); const own = createStuff(b.look); own.wear(b.look, b.colour); const m = new SkinnedMesh(g, own.material); m.bind(skeleton, mesh.bindMatrix); m.frustumCulled = false; m.receiveShadow = true; mesh.add(m); return { mesh: m, end() { m.removeFromParent(); g.dispose(); own.dispose() } }
  }

  function update(t_: Moves, dt: number): void {
    hear(t_); const speed = Math.hypot(o.vx, o.vz), ease = (k: number) => 1 - Math.exp(-dt * k); time += dt
    if (legs.some((f) => Math.hypot(f.x - place.x, f.z - place.z) > 2.4 || Math.abs(f.y - place.y) > 3)) reset(t_)
    run += (soft(2.1, 3.5, speed) - run) * ease(7); active += (soft(0.15, 1.1, speed) - active) * ease(speed > 0.3 ? 9 : 6); air += ((o.grounded ? 0 : 1) - air) * ease(o.grounded ? 16 : 10); push += (clamp((speed - pace) / Math.max(dt, 1e-3), -6, 6) - push) * ease(8); pace = speed
    // Small edges, as at the side of a road, go through the knees and not through the head.
    body = o.grounded ? body + (place.y - body) * ease(12 + speed * 9) : place.y; if (Math.abs(body - place.y) > 0.5) body = place.y
    if (!o.grounded) { rising = mix(rising, dt > 0 ? clamp((place.y - high) / dt, -30, 10) : 0, 0.6); flown += dt } high = place.y
    if (o.grounded && !was) {
      // The harder one comes down, the deeper go the knees.
      dipping -= clamp(-rising * 0.62, 0.4, 3.6); rising = flown = 0
      if (speed > 0.6) { const dx = o.vx / speed, dz = o.vz / speed; legs.forEach((f) => { const fore = f.side > 0, b = fore ? 0.3 : -0.25, x = place.x + dx * b - dz * f.side * 0.07, z = place.z + dz * b + dx * f.side * 0.07; Object.assign(f, { x, z, y: o.floor(x, z), yaw: o.heading, pitch: fore ? 0 : 0.5, lift: 0, down: true, step: 1, hit: fore }) }); moving = true; phase = mix(0.52, 0.5, run) } else for (const f of legs) f.hit = true
    } else for (const f of legs) f.hit = false
    if (o.leaps && !leapt && o.grounded) dipping -= speed > 2 ? 1.6 : 3.2; if (!o.grounded && leapt) dipping = Math.max(dipping, 1.2); leapt = o.leaps || (leapt && !o.grounded && air < 0.5)
    was = o.grounded; dipping += (-dip * 130 - dipping * 17) * dt; dip = clamp(dip + dipping * dt, -0.34, 0.01)
    const ways = turn(o.heading - yaw); yaw = o.heading; turning += ((dt > 0 ? clamp(ways / dt, -4, 4) : 0) - turning) * ease(8)
    const to = speed > 0.3 && o.grounded ? (o.floor(place.x + (o.vx / speed) * 0.6, place.z + (o.vz / speed) * 0.6) - o.floor(place.x - (o.vx / speed) * 0.6, place.z - (o.vz / speed) * 0.6)) / 1.2 : 0; hill += (clamp(to, -1, 1) - hill) * ease(7)
    if (o.grounded) { if (speed > 0.22) walk(dt, speed); else stand(dt) }
    // In the air the feet belong to the body.
    else { moving = false; for (const f of legs) Object.assign(f, home(f), { y: place.y, lift: 0, pitch: 0, down: true, step: 1 }) }

    // The trunk. t is the phase of the right leg: at 0 its heel comes down in front.
    const t = ((phase + 0.5) % 1) * TAU, a = active, idle = 1 - a, near = Math.cos(t)
    lean += (((mix(1, 9, run) * RAD * (gun && raise > 0.3 && speed > 0.3 ? Math.cos(turn(Math.atan2(o.vx, -o.vz) - o.heading)) : 1) + clamp(hill, -0.5, 0.8) * 0.24) * a + push * mix(0.028, 0.012, run)) - lean) * ease(6); bank += (clamp(turning * speed * 0.016, -0.12, 0.12) - bank) * ease(5)
    weightAt -= dt; if (weightAt < 0) { weightAt = 5 + Math.random() * 8; weightTo = weightTo ? (Math.random() < 0.4 ? 0 : -weightTo) : Math.random() < 0.5 ? -1 : 1 } if (a > 0.3 || doing) weightTo = 0; weight += (weightTo * idle - weight) * ease(2.2)
    const breath = Math.sin(time * TAU * mix(0.24, 0.55, run)), sway = (Math.sin(time * 0.61) * 0.6 + Math.sin(time * 0.273 + 1) * 0.5) * idle
    const hipYaw = near * mix(7.5, 9, run) * soft(0.1, 1, a) * RAD * a, hipRoll = (Math.sin(t + 0.55) * mix(3.2, 3, run) * RAD) * a + weight * 0.075
    // Walking, the hips are highest over the standing foot, and lowest when the other heel comes down with an almost straight leg: as the legs want it, and not as a number. Running, they are lowest over the foot.
    const firm = soft(0.3, 1.4, speed), [off, up] = over(-18 * firm * RAD), high_ = HIP - 0.005, reach = Math.max(ahead + off - HIP_X * 0.13, 0.02), fall = high_ - up - Math.sqrt(Math.max(STRIKE * STRIKE - reach * reach, 0.3))
    const bounce = mix(-0.005 - clamp(fall, 0, 0.085) * (0.5 + 0.5 * Math.cos(2 * (t - 0.11))) , -0.03 - 0.042 * Math.cos(2 * (t - 0.86)), run) * a - 0.003 * idle - Math.abs(weight) * 0.006
    const shiftX = Math.sin(t - 0.25) * mix(0.022, 0.01, run) * a + weight * 0.042 + sway * 0.006, height = HIP + bounce + dip + 0.0022 * breath * idle
    const cy = Math.cos(o.heading), sy = Math.sin(o.heading), px = place.x + cy * shiftX, pz = place.z + sy * shiftX

    // What the legs can reach decides how low the hips must be: on uneven ground, and while one begins or stops. A foot that is far behind lifts its heel first.
    let need = 0
    for (const f of legs) {
      const hx = px + (cy - sy * Math.sin(-hipYaw)) * f.side * HIP_X, hz = pz + (sy + cy * Math.sin(-hipYaw)) * f.side * HIP_X, hy = body + height + f.side * HIP_X * Math.sin(hipRoll)
      const room = (pitch: number) => { ankleOf(f, pitch, ankle); const d2 = (ankle.x - hx) ** 2 + (ankle.z - hz) ** 2; return ankle.y + Math.sqrt(Math.max(LEG * LEG - d2, 0.05)) - hy }
      const behind = (f.x - hx) * sy - (f.z - hz) * cy < 0; let r = room(f.pitch)
      if (behind && f.down) for (let i = 0; i < 16 && r < 0 && f.pitch < 1.2; i++) { f.pitch += 0.05; r = room(f.pitch) }
      if (f.down) need = Math.min(need, r)
    }
    if (!o.grounded) need = 0
    lower += (clamp(need, -0.4, 0) - lower) * ease(need < lower ? 40 : 12)

    group.position.set(place.x, body, place.z).multiplyScalar(size); group.scale.setScalar(size); group.rotation.y = -o.heading
    const crouch = clamp(-dip / 0.3)
    by.hips.position.set(shiftX, 0.95 + bounce + dip + Math.max(lower, need - 0.03) + 0.0022 * breath * idle, lean * 0.1 + crouch * 0.09)
    qp.setFromEuler(e.set(-lean * 0.4 - crouch * 0.45, hipYaw, hipRoll - bank * 0.4, 'YXZ')); by.hips.quaternion.copy(qp)

    // Where the visitor looks, there goes the head, when standing still also now and then somewhere else.
    glanceAt -= dt; if (glanceAt < 0) { glanceAt = 2.5 + Math.random() * 6; glanceTo = Math.random() < 0.4 ? 0 : (Math.random() - 0.5) * 1.5 }
    const wish = turn(o.look - o.heading), see = clamp(wish, -1.1, 1.1) * (Math.abs(wish) > 2.2 ? 0 : 0.6), want = see * (1 - 0.3 * idle) + glanceTo * idle; glance += (want - glance) * ease(3)
    // The eyes go first and the head follows. They rest on something for a while, and blink now and then.
    gazeAt -= dt; if (gazeAt < 0) { gazeAt = 0.5 + Math.random() * 2.2; gazeX = (Math.random() - 0.5) * 0.0026; gazeY = (Math.random() - 0.6) * 0.0012 } blinkAt -= dt; if (blinkAt < 0) { blinkAt = Math.random() < 0.15 ? 0.25 : 2 + Math.random() * 4; blinked = 0 } blinked += dt / 0.17
    stuff.sink(skirted && doing === 'sit' ? soft(0, 1, done) : 0); stuff.eyes(clamp((want - glance) * 0.011 + gazeX, -0.0048, 0.0048), gazeY, blinked < 1 ? Math.sin(Math.PI * blinked) : 0)
    const chestYaw = -Math.cos(t - 0.1) * mix(6.5, 13, run) * RAD * a, twist = glance * 0.24
    set('spine', -lean * 0.35 - crouch * 0.16 + 0.012 * breath * idle, chestYaw * 0.45 - hipYaw * 0.5 - twist * 0.5, -hipRoll * 0.7 - bank * 0.3); set('chest', -lean * 0.3 - crouch * 0.12 - 0.016 * breath * mix(1, 0.6, a) + 0.02 * idle, chestYaw * 0.55 - hipYaw * 0.5 - twist * 0.5, -hipRoll * 0.42 - bank * 0.3)
    by.chest.scale.set(1 + 0.005 * breath, 1, 1 + 0.009 * breath)
    set('neck', lean * 0.45 - 0.05 * run + crouch * 0.3, -chestYaw * 0.5 - glance * 0.38 + twist * 0.5, hipRoll * 0.06); set('head', lean * 0.5 + crouch * 0.3 + 0.045 * Math.sin(time * 0.6) * idle + 0.018 * Math.cos(2 * t) * a - 0.03, -chestYaw * 0.5 - glance * 0.62 + twist * 0.5, bank * 0.6 - 0.05 * glance + 0.02 * sway)

    // Arms: against the leg of their side, a little late, loose in the elbow. They swing more to the back than to the front. In deep water and in the air they go to the sides.
    const wet = soft(0.5, 1.1, o.deep), falls = soft(0.5, 1.1, flown) * air, brisk = soft(0.3, 1.6, speed), /* the arms throw the body up */ throwing = soft(-1.5, 2.2, rising) * (1 - run)
    for (const s of [-1, 1] as const) {
      const n = s < 0 ? 'L' : 'R', w = -Math.cos(t + (s < 0 ? Math.PI : 0) - 0.16) * a, fwd = clamp(w * 0.5 + 0.5), late = clamp(-Math.cos(t + (s < 0 ? Math.PI : 0) - 0.55) * 0.5 + 0.5), hang = ARM - 0.075, idly = Math.sin(time * 0.5 + s) * 0.012 * idle
      const swing = mix((w * 15 - 5 * a) * (0.35 + 0.65 * brisk), w * 34 - 16, run) * RAD + idly + lean * 0.5 - 0.01 - crouch * 0.5 + falls * 0.3 * Math.sin(time * 9 + s * 1.3) + air * throwing * 1.15, elbow = mix(9 + 9 * late * a * brisk + 3 * brisk, 86 + 12 * fwd, run) * RAD
      const wide = -hang + mix(0, 0.08, run) + (wet * 0.75 + air * 0.42 + falls * 0.5) + crouch * 0.25 + 0.012 * breath * idle + (weight * s > 0 ? 0.035 * Math.abs(weight) : 0)
      e.set(swing - air * 0.25 + wet * 0.25, mix(0.1, 0.25, run) * s, s * wide, 'XYZ'); by[`arm${n}`].quaternion.setFromEuler(e)
      e.set(elbow + air * 0.5 + wet * 0.5 + crouch * 0.5, s * mix(0.1, 0.42, run) * fwd, s * -0.04, 'XYZ'); by[`fore${n}`].quaternion.setFromEuler(e)
      e.set(0.06 * w + 0.04, s * 0.12, s * -0.03, 'XYZ'); by[`hand${n}`].quaternion.setFromEuler(e); set(`grip${n}`, 0, 0, 0); by[`grip${n}`].quaternion.setFromEuler(e.set(0, 0, s * -mix(0.32, 1.25, Math.max(run * (1 - air), 0)) * (1 - wet * 0.6), 'XYZ'))
    }

    for (const f of legs) {
      const n = f.side < 0 ? 'L' : 'R'; ankleOf(f, f.pitch, v).sub(hip.set(place.x, body, place.z)); ankle.set(v.x * cy + v.z * sy, v.y, -v.x * sy + v.z * cy)
      let pitch = f.pitch, foot = -turn(f.yaw - o.heading)
      if (air > 0.01) {
        // Off the ground with both legs long, then the knees come up, and before the ground is there the feet look for it.
        const tuck = soft(2.8, -0.2, rising) * soft(-4.2, -1.2, rising), go = soft(0.5, 3, speed), fore = f.side > 0; v.set(f.side * 0.1, ANKLE + tuck * (fore ? 0.1 : 0.2) + 0.03, mix(fore ? -0.06 - tuck * 0.06 : 0.05 + tuck * 0.1, fore ? -0.3 - tuck * 0.08 : 0.3 + tuck * 0.1, go))
        ankle.lerp(v, soft(0, 0.85, air)); pitch = mix(pitch, mix(0.75, 0.15, soft(0.5, -2.6, rising)) + (fore ? 0 : 0.35 * tuck), air); foot *= 1 - air
      }
      // Who rests on one leg lets the other knee go.
      const out = foot * 0.55 - f.side * (0.045 + 0.05 * idle + (weight * f.side < 0 ? 0.1 * Math.abs(weight) : 0)); right.set(Math.cos(out), 0, -Math.sin(out)); leg(n, f.side)
      // The sole lies on the ground, also on a slope. The toes stay down when the heel goes up.
      const wx = Math.sin(f.yaw), wz = -Math.cos(f.yaw), flat = (f.down && f.pitch < 0.2) || !moving ? clamp((o.floor(f.x + wx * 0.12, f.z + wz * 0.12) - o.floor(f.x - wx * 0.08, f.z - wz * 0.08)) / 0.2, -0.7, 0.7) : hill * 0.8
      q.setFromEuler(e.set(-pitch + Math.atan(flat) * (1 - air), foot, 0, 'YXZ')); by[`foot${n}`].quaternion.copy(qb.invert().multiply(q))
      const p = (phase + (f.side < 0 ? 0 : 0.5)) % 1; by[`toes${n}`].quaternion.setFromEuler(e.set(clamp(pitch, 0, ROLL) * (f.down && o.grounded ? 1 : moving ? soft(0.85, 0.6, p) * 0.8 + 0.2 : 0.2), 0, 0))
    }
    habits(dt, idle); gesture(dt)
    low = clamp(low + (o.lies ? dt : -dt) / 0.7); if (low > 0) { lie(dt, speed); if (low > 0.3) for (const f of legs) f.hit = false }
    if (gun) holding(dt, t, a)
    tell()
  }
  return {
    group, mesh, feet, update, reset, ready, wear,
    /** For the jeep and the bikes: the bones by their names, and how large the person is. */
    bones: by, get size() { return size }, get worn(): readonly SkinnedMesh[] { return worn },
    /** Height of the eyes over the ground, with the movement of the hips. */
    eyes: () => mix(1.625 + (by.hips.position.y - 0.95) * 0.8, 0.46, soft(0, 1, low)) * size,
    /** Puts something into the right hand, or takes it away again. Who gives it also ends it. */
    hold,
    /** It was shot: it jumps a little in the hands. */
    jolt() { jolt = 1 },
    /** Where the shot comes out, in the world. `up`: as if one aimed already, for the hands need a moment to bring it up. */
    muzzle(out: Vector3, up?: number): Vector3 { if (!gun) return out.copy(place).multiplyScalar(size); /* On the belly and in water it stays where the hand is. */ if (up === undefined || (seen && (low > 0.02 || o.deep > 0.85))) return slot.localToWorld(out.copy(muzzle)); aimed(to, lies, up); return group.localToWorld(out.copy(muzzle).sub(grip).applyQuaternion(lies).add(to)) },
    /** 0 standing .. 1 lying on the ground. */
    low: () => soft(0, 1, low),
    /** Seen or not: the shadow stays, for through one's own eyes one still sees that. */
    show,
    shift(x: number, z: number) { x /= size; z /= size; for (const f of legs) { f.x += x; f.z += z; f.fx += x; f.fz += z } },
    dispose() { gone = true; hold(null); sleeves?.end(); group.removeFromParent(); nothing.dispose(); stuff.dispose(); skeleton.dispose() },
  }
}
export type Figure = ReturnType<typeof createFigure>
