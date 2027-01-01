/**
 * Moves the figure. The feet lead: each one is put down at a place in the world and stays exactly there until it is lifted, so it never slides.
 * Hips, knees and ankles follow from that, arms and shoulders swing against the legs. Everything is a sum of soft curves, no recorded movement.
 */
import { Bone, BufferAttribute, BufferGeometry, Euler, Group, Matrix4, MeshStandardMaterial, Quaternion, Skeleton, SkinnedMesh, Vector3 } from 'three'
import { ANKLE, ARM, HIP, HIP_X, JOINTS, SHIN, THIGH, type Shape } from './shape'
import { AMOUNTS } from '../visit/device'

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
  /** Height of what one stands on. */
  floor: (x: number, z: number) => number
}
interface Foot { side: -1 | 1; /** Where the middle of the ankle is over the ground, in the world. */ x: number; y: number; z: number; yaw: number; /** Radians: heel up is positive, toes up negative. */ pitch: number; lift: number; fx: number; fy: number; fz: number; fyaw: number; fpitch: number; down: boolean; /** 0..1 of a small step while standing, 1 is done. */ step: number; /** Set when it just came down. */ hit: boolean }

const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v), mix = (a: number, b: number, t: number) => a + (b - a) * t
const soft = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), RAD = Math.PI / 180, TAU = Math.PI * 2
/** A curve through points [at, value], soft at each of them. */
const curve = (t: number, ...p: [number, number][]) => { let i = 0; while (i < p.length - 2 && t > p[i + 1][0]) i++; return mix(p[i][1], p[i + 1][1], soft(p[i][0], p[i + 1][0], t)) }
/** From the ankle to the ball of the foot and to the heel, along the foot. */
const BALL = 0.125, HEEL = 0.062

/** A body that several figures wear. It is made somewhere else, and does not end with one of them. */
export interface Body { geometry: BufferGeometry; ready: Promise<void> }
export function createFigure(body_?: Body) {
  const geometry = body_?.geometry ?? new BufferGeometry(), material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0 })
  const bones = JOINTS.map(([name]) => { const b = new Bone(); b.name = name; return b }), by = Object.fromEntries(bones.map((b) => [b.name, b])) as Record<string, Bone>, rest = JOINTS.map(([, , x, y, z]) => new Vector3(x, y, z))
  JOINTS.forEach(([, parent], i) => { if (parent === null) { bones[i].position.copy(rest[i]); return } const p = JOINTS.findIndex((j) => j[0] === parent); bones[p].add(bones[i]); bones[i].position.copy(rest[i]).sub(rest[p]) })
  const mesh = new SkinnedMesh(geometry, material), group = new Group(); mesh.add(bones[0]); mesh.visible = false; mesh.updateMatrixWorld(true); mesh.bind(new Skeleton(bones)); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; group.add(mesh)
  // The body is made aside, so that nothing stops meanwhile. It is there long before the person is seen.
  const worker = body_ ? null : new Worker(new URL('./shape.worker.ts', import.meta.url), { type: 'module', name: String(AMOUNTS.net) }); let gone = false
  const ready = !worker ? body_!.ready.then(() => { mesh.visible = !gone }) : new Promise<void>((done) => { worker.onmessage = ({ data }: MessageEvent<Shape>) => { worker.terminate(); if (!gone) { for (const [name, each] of [['position', 3], ['normal', 3], ['color', 3], ['skinIndex', 4], ['skinWeight', 4]] as const) geometry.setAttribute(name, new BufferAttribute(data[name], each)); geometry.setIndex(new BufferAttribute(data.index, 1)); mesh.visible = true } done() } })

  const feet: Foot[] = ([-1, 1] as const).map((side) => ({ side, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, lift: 0, fx: 0, fy: 0, fz: 0, fyaw: 0, fpitch: 0, down: true, step: 1, hit: false }))
  let phase = 0, moving = false, active = 0, run = 0, time = 0, body = 0, lower = 0, dip = 0, dipping = 0, was = true, yaw = 0, turning = 0, glance = 0, glanceTo = 0, glanceAt = 4, air = 0, lean = 0, bank = 0, low = 0, crawl = 0, crawls = 0
  const q = new Quaternion(), qp = new Quaternion(), qa = new Quaternion(), qb = new Quaternion(), e = new Euler(), m = new Matrix4(), v = new Vector3(), hip = new Vector3(), ankle = new Vector3(), knee = new Vector3(), right = new Vector3(), upv = new Vector3(), back = new Vector3(), dir = new Vector3()
  const set = (name: string, x: number, y: number, z: number) => by[name].quaternion.setFromEuler(e.set(x, y, z, 'YXZ'))
  /** Where the feet belong when standing. */
  const home = (f: Foot, o: Moves) => { const c = Math.cos(o.heading), s = Math.sin(o.heading), a = f.side * 0.098, b = f.side * 0.018; return { x: o.place.x + c * a + s * b, z: o.place.z + s * a - c * b, yaw: o.heading + f.side * 0.13 } }
  /** Puts both feet under the body at once. */
  function reset(o: Moves): void { for (const f of feet) { const h = home(f, o); Object.assign(f, { ...h, y: o.floor(h.x, h.z), pitch: 0, lift: 0, down: true, step: 1 }) } body = o.place.y; yaw = o.heading; moving = false; active = 0; dip = dipping = 0; low = o.lies ? 1 : 0 }
  const lift = (f: Foot) => { f.down = false; f.fx = f.x; f.fy = f.y + f.lift; f.fz = f.z; f.fyaw = f.yaw; f.fpitch = f.pitch }

  function walk(o: Moves, dt: number, speed: number): void {
    const stride = mix(1.42 * Math.max(speed / 1.5, 0.12) ** 0.55, 3.25 * (Math.max(speed, 1) / 5) ** 0.7, run), stance = mix(mix(0.68, 0.61, soft(0.4, 1.3, speed)), 0.3, run), dx = o.vx / speed, dz = o.vz / speed
    if (!moving) {
      // The foot that is further behind goes first.
      moving = true; const l = feet[0].x * dx + feet[0].z * dz, r = feet[1].x * dx + feet[1].z * dz; phase = l <= r ? stance : stance + 0.5
    }
    phase = (phase + (speed * dt) / stride) % 1
    for (const f of feet) {
      const p = (phase + (f.side < 0 ? 0 : 0.5)) % 1, ahead = stance * stride * mix(0.415, 0.36, run)
      if (p < stance) {
        if (!f.down) { f.down = true; f.lift = 0; f.y = o.floor(f.x, f.z); f.hit = true }
        const u = p / stance, walkPitch = curve(u, [0, -17], [0.13, 0], [0.5, 0], [0.8, 17], [1, 50]), runPitch = curve(u, [0, -5], [0.15, 0], [0.4, 2], [1, 58])
        f.pitch = mix(walkPitch * soft(0.3, 1.4, speed), runPitch, run) * RAD
      } else {
        if (f.down) lift(f)
        const u = (p - stance) / (1 - stance), left = (1 - p) * stride + ahead, wide = f.side * mix(0.08, 0.045, run), tx = o.place.x + dx * left - dz * wide, tz = o.place.z + dz * left + dx * wide
        const g = mix(soft(0, 1, u) * 0.75 + u * 0.25, soft(-0.05, 1.02, u), run), ground = o.floor(tx, tz)
        f.x = mix(f.fx, tx, g); f.z = mix(f.fz, tz, g); f.y = mix(f.fy, ground, soft(0, 0.8, u))
        const over = Math.max(o.floor(f.x, f.z) - f.y, 0)
        f.lift = over + mix(0.035 * Math.sin(Math.PI * u) * (0.6 + 0.4 * u) * soft(0.2, 1.2, speed) + 0.012 * Math.sin(Math.PI * u), curve(u, [0, 0], [0.38, 0.3], [0.72, 0.17], [1, 0]) * soft(2, 5.5, speed), run)
        f.yaw = f.fyaw + turn(Math.atan2(dx, -dz) + f.side * 0.07 - f.fyaw) * soft(0, 0.8, u)
        const land = mix(-17 * soft(0.3, 1.4, speed), -5, run) * RAD, high = mix(curve(u, [0, 50], [0.16, 58], [0.55, 6], [0.78, -13], [1, -17]) * soft(0.3, 1.4, speed), curve(u, [0, 58], [0.3, 88], [0.62, 40], [0.86, -2], [1, -5]), run) * RAD
        f.pitch = mix(mix(f.fpitch, high, soft(0, 0.2, u)), land, soft(0.9, 1, u))
      }
    }
  }
  /** Standing: when a foot is not where it belongs, it makes one small step, never both at once. */
  function stand(o: Moves, dt: number): void {
    if (moving) { moving = false; for (const f of feet) { if (!f.down) { lift(f); f.step = 0.25 } else f.step = 1 } }
    for (const f of feet) {
      const h = home(f, o), other = feet[f.side < 0 ? 1 : 0]
      if (f.step >= 1) {
        f.pitch *= Math.exp(-dt * 14); f.lift = 0; f.down = true
        if (other.step >= 1 && (Math.hypot(f.x - h.x, f.z - h.z) > 0.07 || Math.abs(turn(f.yaw - h.yaw)) > 0.5)) { lift(f); f.step = 0 }
      } else {
        f.step = Math.min(f.step + dt / 0.36, 1); const u = f.step, g = soft(0, 1, u); f.x = mix(f.fx, h.x, g); f.z = mix(f.fz, h.z, g); f.y = mix(f.fy, o.floor(h.x, h.z), g); f.yaw = f.fyaw + turn(h.yaw - f.fyaw) * g
        f.lift = Math.sin(Math.PI * u) * 0.045; f.pitch = mix(f.fpitch, 0, soft(0, 0.7, u)) + 0.25 * Math.sin(Math.PI * u) * (1 - u); if (u >= 1) { f.down = true; f.hit = true }
      }
    }
  }
  /** The ankle of a foot that is turned over its ball or its heel, in the world. */
  function ankleOf(f: Foot, pitch: number, out: Vector3): Vector3 {
    const arm = pitch > 0 ? BALL : -HEEL, c = Math.cos(pitch), s = Math.sin(pitch), far = arm - arm * c + ANKLE * s, high = arm * s + ANKLE * c
    return out.set(f.x + Math.sin(f.yaw) * far, f.y + f.lift + high, f.z - Math.cos(f.yaw) * far)
  }

  /** Bends a joint from where it is now towards lying, and a little more on the way there: nobody falls over like a board. */
  const bend = (name: string, x: number, y: number, z: number, between = 0) => { const b = by[name].quaternion; b.slerp(qa.setFromEuler(e.set(x, y, z, 'YXZ')), soft(0, 1, low)); if (between) b.multiply(qb.setFromEuler(e.set(between * Math.sin(Math.PI * soft(0, 1, low)), 0, 0))) }
  /** On the belly: the chest stands on the elbows, the legs lie behind. Arms and legs take turns while one crawls. */
  function lie(o: Moves, dt: number, speed: number): void {
    const k = soft(0, 1, low), s = Math.sin(o.heading), c = Math.cos(o.heading), hill = (x: number, z: number) => clamp((o.floor(o.place.x + x * 0.6, o.place.z + z * 0.6) - o.floor(o.place.x - x * 0.6, o.place.z - z * 0.6)) / 1.2, -1, 1)
    crawl = (crawl + (speed * dt) / 0.75) % 1; crawls += (soft(0.05, 0.35, speed) - crawls) * (1 - Math.exp(-dt * 6)); const way = Math.sin(crawl * TAU) * crawls
    by.hips.position.lerp(v.set(0, 0.165, 0.05), k)
    q.setFromEuler(e.set(Math.atan(hill(s, -c)), 0, Math.atan(hill(c, s)), 'YXZ')).multiply(qa.setFromEuler(e.set(-Math.PI / 2, 0, way * 0.1, 'YXZ'))); by.hips.quaternion.slerp(q, k)
    bend('spine', 0.24, 0, way * -0.08); bend('chest', 0.28, 0, way * -0.08); bend('neck', 0.36, -glance * 0.35, 0); bend('head', 0.34, -glance * 0.5, 0)
    for (const side of [-1, 1] as const) {
      const n = side < 0 ? 'L' : 'R', reach = way * side, pull = Math.max(-reach, 0)
      bend(`arm${n}`, 1.48 + reach * 0.32, 0, side * 0.1); bend(`fore${n}`, 1.08 - reach * 0.2, side * 0.35, 0); bend(`hand${n}`, 0, 0, 0)
      bend(`thigh${n}`, 0.08, 0, side * (0.14 + pull * 0.6), 0.9); bend(`shin${n}`, 0, 0, side * -pull * 0.85, -1.6); bend(`foot${n}`, -1.2, 0, 0); bend(`toes${n}`, 0, 0, 0)
    }
  }

  function update(o: Moves, dt: number): void {
    const speed = Math.hypot(o.vx, o.vz), ease = (k: number) => 1 - Math.exp(-dt * k); time += dt
    if (feet.some((f) => Math.hypot(f.x - o.place.x, f.z - o.place.z) > 2.4 || Math.abs(f.y - o.place.y) > 3)) reset(o)
    run += (soft(2.1, 3.5, speed) - run) * ease(7); active += (soft(0.15, 1.1, speed) - active) * ease(7); air += ((o.grounded ? 0 : 1) - air) * ease(o.grounded ? 14 : 9)
    // Small edges, as at the side of a road, go through the knees and not through the head.
    body = o.grounded ? body + (o.place.y - body) * ease(12 + speed * 9) : o.place.y; if (Math.abs(body - o.place.y) > 0.5) body = o.place.y
    if (o.grounded && !was) dipping -= 1.1; was = o.grounded
    dipping += (-dip * 160 - dipping * 20) * dt; dip += dipping * dt
    const ways = turn(o.heading - yaw); yaw = o.heading; turning += ((dt > 0 ? clamp(ways / dt, -4, 4) : 0) - turning) * ease(8)
    for (const f of feet) f.hit = false
    if (o.grounded || air < 0.5) { if (speed > 0.22) walk(o, dt, speed); else stand(o, dt) }
    // In the air the feet belong to the body. It comes down on both of them.
    else { moving = false; for (const f of feet) Object.assign(f, home(f, o), { y: o.place.y, lift: 0, pitch: 0, down: true, step: 1 }) }

    // The trunk. t is the phase of the right leg: at 0 its heel comes down in front.
    const t = ((phase + 0.5) % 1) * TAU, a = active, idle = 1 - a, slope = speed > 0.3 ? (o.floor(o.place.x + (o.vx / speed) * 0.6, o.place.z + (o.vz / speed) * 0.6) - o.floor(o.place.x - (o.vx / speed) * 0.6, o.place.z - (o.vz / speed) * 0.6)) / 1.2 : 0
    lean += ((mix(1.5, 9.5, run) * RAD + clamp(slope, -0.5, 0.8) * 0.2) * a - lean) * ease(6); bank += (clamp(turning * speed * 0.016, -0.12, 0.12) - bank) * ease(5)
    const breath = Math.sin(time * TAU * mix(0.24, 0.55, run)), sway = Math.sin(time * 0.41) * 0.65 + Math.sin(time * 0.173 + 1) * 0.5, weight = clamp(sway * 1.8, -1, 1) * idle * (feet.every((f) => f.step >= 1) ? 1 : 0.4)
    const hipYaw = Math.cos(t) * mix(6, 8, run) * RAD * a, hipRoll = Math.sin(t - 0.25) * mix(3.4, 3.2, run) * RAD * a + weight * 0.04
    const bounce = mix(-0.026 - 0.02 * Math.cos(2 * (t - 0.32)), -0.052 - 0.036 * Math.cos(2 * (t - 0.95)), run) * a - 0.002 * idle
    const shiftX = Math.sin(t - 0.3) * mix(0.02, 0.01, run) * a + weight * 0.034, height = HIP + bounce + dip + 0.0022 * breath * idle
    const cy = Math.cos(o.heading), sy = Math.sin(o.heading), px = o.place.x + cy * shiftX, pz = o.place.z + sy * shiftX

    // What the legs can reach decides how low the hips must be. A foot that is far behind lifts its heel first.
    let need = 0; const LEG = THIGH + SHIN - mix(0.004, 0.001, idle)
    for (const f of feet) {
      const hx = px + (cy + sy * Math.sin(hipYaw)) * f.side * HIP_X, hz = pz + (sy - cy * Math.sin(hipYaw)) * f.side * HIP_X, hy = body + height + f.side * HIP_X * Math.sin(hipRoll)
      const reach = (pitch: number) => { ankleOf(f, pitch, ankle); const d2 = (ankle.x - hx) ** 2 + (ankle.z - hz) ** 2; return ankle.y + Math.sqrt(Math.max(LEG * LEG - d2, 0.05)) - hy }
      const behind = (f.x - hx) * sy - (f.z - hz) * cy < 0; let r = reach(f.pitch)
      if (behind && f.down) for (let i = 0; i < 14 && r < 0 && f.pitch < 1.15; i++) { f.pitch += 0.05; r = reach(f.pitch) }
      if (f.down || run < 0.5) need = Math.min(need, r)
    }
    if (!o.grounded) need = 0
    lower += (clamp(need, -0.4, 0) - lower) * ease(need < lower ? 45 : 14)

    group.position.set(o.place.x, body, o.place.z); group.rotation.y = -o.heading
    by.hips.position.set(shiftX, 0.95 + bounce + dip + Math.max(lower, need - 0.02) + 0.0022 * breath * idle, lean * 0.1)
    qp.setFromEuler(e.set(-lean * 0.45, hipYaw, hipRoll - bank * 0.4, 'YXZ')); by.hips.quaternion.copy(qp)

    // Where the visitor looks, there goes the head, when standing still also now and then somewhere else.
    glanceAt -= dt; if (glanceAt < 0) { glanceAt = 3 + Math.random() * 6; glanceTo = Math.random() < 0.45 ? 0 : (Math.random() - 0.5) * 1.3 }
    const see = clamp(turn(o.look - o.heading), -1.1, 1.1) * (Math.abs(turn(o.look - o.heading)) > 2.2 ? 0 : 0.6), want = see * (1 - 0.3 * idle) + glanceTo * idle; glance += (want - glance) * ease(3.2)
    const chestYaw = -Math.cos(t - 0.12) * mix(9, 14, run) * RAD * a, twist = glance * 0.22
    set('spine', -lean * 0.35 + 0.012 * breath * idle, chestYaw * 0.45 - hipYaw * 0.5 - twist * 0.5, -hipRoll * 0.75 - bank * 0.3); set('chest', -lean * 0.3 - 0.016 * breath * mix(1, 0.6, a) + 0.02 * idle, chestYaw * 0.55 - hipYaw * 0.5 - twist * 0.5, -hipRoll * 0.35 - bank * 0.3)
    const swell = 1 + 0.009 * breath; by.chest.scale.set(1 + 0.005 * breath, 1, swell)
    set('neck', lean * 0.45 - 0.05 * run, -chestYaw * 0.5 - glance * 0.4 + twist * 0.5, hipRoll * 0.05); set('head', lean * 0.5 + 0.05 * Math.sin(time * 0.6) * idle + 0.02 * Math.cos(2 * t) * a - 0.03, -chestYaw * 0.5 - glance * 0.6 + twist * 0.5, bank * 0.6 - 0.03 * glance)

    // Arms: against the leg of their side, a little late, loose in the elbow. In deep water and in the air they go to the sides.
    const wet = soft(0.5, 1.1, o.deep)
    for (const s of [-1, 1] as const) {
      const n = s < 0 ? 'L' : 'R', w = -Math.cos(t + (s < 0 ? Math.PI : 0) - 0.2) * a, fwd = clamp(w * 0.5 + 0.5), hang = ARM - 0.1, own = Math.sin(time * 0.5 + s) * 0.012 * idle
      const swing = mix(w * 21 * (0.4 + 0.6 * soft(0.4, 1.6, speed)) - 1, w * 33 - 17, run) * RAD + own + lean * 0.5, elbow = mix(9 + 13 * fwd * a, 88 + 8 * fwd, run) * RAD
      const wide = -hang + mix(0, 0.1, run) + (wet * 0.75 + air * 0.4) + 0.012 * breath * idle + (weight * s > 0 ? 0.03 : 0)
      e.set(swing - air * 0.25, mix(0.12, 0.3, run) * s, s * wide, 'XYZ'); by[`arm${n}`].quaternion.setFromEuler(e)
      e.set(elbow + air * 0.4, s * mix(0.12, 0.42, run) * fwd, s * -0.05, 'XYZ'); by[`fore${n}`].quaternion.setFromEuler(e)
      e.set(0.1 * w - 0.02, 0, s * -mix(0.04, 0.02, run), 'XYZ'); by[`hand${n}`].quaternion.setFromEuler(e)
    }

    // Legs: from the hip to the ankle there is one way for the knee.
    for (const f of feet) {
      const n = f.side < 0 ? 'L' : 'R'
      hip.set(f.side * HIP_X, HIP - 0.95, 0).applyQuaternion(qp).add(by.hips.position)
      ankleOf(f, f.pitch, v).sub(group.position); ankle.set(v.x * cy + v.z * sy, v.y, -v.x * sy + v.z * cy)
      let pitch = f.pitch, foot = -turn(f.yaw - o.heading)
      if (air > 0.01) { const jump = v.set(f.side * 0.1, ANKLE + (f.side < 0 ? 0.12 : 0.02), f.side < 0 ? -0.12 : 0.13); ankle.lerp(jump, air); pitch = mix(pitch, 0.5, air); foot *= 1 - air }
      dir.copy(ankle).sub(hip); let far = dir.length(); const most = LEG + 0.002; if (far > most) { ankle.copy(hip).addScaledVector(dir, most / far); far = most } dir.normalize()
      const bend = Math.acos(clamp((THIGH * THIGH + far * far - SHIN * SHIN) / (2 * THIGH * far), -1, 1)), out = foot * 0.55 - f.side * (0.05 + 0.04 * idle)
      right.set(Math.cos(out), 0, -Math.sin(out)); right.addScaledVector(dir, -right.dot(dir)).normalize()
      // Turned about the axis to the right, the knee goes to the front.
      knee.copy(dir).applyAxisAngle(right, bend); upv.copy(knee).negate(); back.crossVectors(right, upv); qa.setFromRotationMatrix(m.makeBasis(right, upv, back)); by[`thigh${n}`].quaternion.copy(q.copy(qp).invert().multiply(qa))
      knee.multiplyScalar(THIGH).add(hip); upv.copy(knee).sub(ankle).normalize(); back.crossVectors(right, upv).normalize(); qb.setFromRotationMatrix(m.makeBasis(right, upv, back)); by[`shin${n}`].quaternion.copy(qa.invert().multiply(qb))
      // The sole lies on the ground, also on a slope. The toes stay down when the heel goes up.
      const wx = Math.sin(f.yaw), wz = -Math.cos(f.yaw), flat = f.down && f.pitch < 0.2 || !moving ? clamp((o.floor(f.x + wx * 0.12, f.z + wz * 0.12) - o.floor(f.x - wx * 0.08, f.z - wz * 0.08)) / 0.2, -0.7, 0.7) : slope * 0.8
      q.setFromEuler(e.set(-pitch + Math.atan(flat) * (1 - air), foot, 0, 'YXZ')); by[`foot${n}`].quaternion.copy(qb.invert().multiply(q))
      by[`toes${n}`].quaternion.setFromEuler(e.set(clamp(pitch, 0, 0.95) * (f.down ? 1 : 0.35), 0, 0))
    }
    low = clamp(low + (o.lies ? dt : -dt) / 0.7); if (low > 0) { lie(o, dt, speed); if (low > 0.3) for (const f of feet) f.hit = false }
  }
  return {
    group, mesh, feet, update, reset, ready,
    /** Height of the eyes over the ground, with the movement of the hips. */
    eyes: () => mix(1.625 + (by.hips.position.y - 0.95) * 0.8, 0.46, soft(0, 1, low)),
    /** 0 standing .. 1 lying on the ground. */
    low: () => soft(0, 1, low),
    /** Seen or not: the shadow stays, for through one's own eyes one still sees that. */
    show(on: boolean) { material.colorWrite = material.depthWrite = on },
    shift(x: number, z: number) { for (const f of feet) { f.x += x; f.z += z; f.fx += x; f.fz += z } },
    dispose() { gone = true; worker?.terminate(); group.removeFromParent(); if (!body_) geometry.dispose(); material.dispose(); mesh.skeleton.dispose() },
  }
}
export type Figure = ReturnType<typeof createFigure>
