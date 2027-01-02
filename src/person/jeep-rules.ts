/** How the jeep drives: only rules and numbers, no pictures. It runs in the fixed steps of the physics, so it can be tested without a page. */
import { Matrix4, Quaternion, Vector3 } from 'three'
import { COVER, type Pack } from '../data/pack'
import type { Ground } from '../world/parts'
import { STEP, TOUCH, touches, type Physics } from './physics'
import { BODY, FLOOR, GO, RAIN, SIZE, SPRING, STEER, STOP, type Floor } from './jeep-feel'

/** What the driver wants. gas: -1 back .. 1 forward, steer: -1 left .. 1 right. */
export interface Drive { gas: number; steer: number; brake: boolean; /** Only what flies: 1 up, -1 down. */ rise?: number }
export interface Wheel { /** Turned to the side (right is positive), and how far the wheel is over where it rests. */ turn: number; up: number; touch: boolean; floor: Floor; /** Slides or spins, 0..1. */ slip: number; x: number; y: number; z: number }
export interface Rules {
  /** Middle of the jeep, on the ground when it stands: in the last step and in the one before. */
  at: Vector3; q: Quaternion; before: Vector3; qBefore: Quaternion
  wheels: Wheel[]; wheelsBefore: { turn: number; up: number }[]
  /** Metres a second, backwards below zero. */
  speed: number
  /** What the foot does now, for lamps and sound. */
  braking: boolean; gas: number
  /** The land ahead is not there yet. */
  waiting: boolean
  readonly asleep: boolean
  /** `near`: over or under a bridge, see `level` in the physics. False: no land there yet, or no room among the houses. */
  put: (x: number, z: number, heading: number, near?: number) => boolean
  /** Back on its wheels, where it is. */
  upright: () => void
  tick: (want: Drive, wet: number) => void
  wake: () => void
  /** Out of the world, until `put`. */
  away: () => void
  heading: () => number
  shift: (x: number, z: number) => void
  dispose: () => void
}

const G = 9.81, clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v), to = (v: number, goal: number, most: number) => v + clamp(goal - v, -most, most)
const PLACES: [number, number][] = [[-SIZE.track, -SIZE.axle], [SIZE.track, -SIZE.axle], [-SIZE.track, SIZE.axle], [SIZE.track, SIZE.axle]]
/** Under the weight the springs are so much shorter, so that y = 0 of the body is the ground when it stands. */
const REST = SPRING.long - G / (4 * SPRING.hard), HANG = SIZE.wheel + REST

/** Is it a rice field there? Nothing else in the ground cover holds wheels like that. */
function rice(pack: Pack, u: number, v: number): boolean { const c = pack.cover(); return !!c && c.cells[clamp(Math.floor(v * c.n), 0, c.n - 1) * c.n + clamp(Math.floor(u * c.n), 0, c.n - 1)] === COVER.rice }

export function createRules(ground: Ground, physics: Physics): Rules {
  const { R, world } = physics, m = BODY.mass
  // Gravity is added by hand before the wheels are asked: so the brakes see it, and a parked jeep does not creep down the hill.
  const body = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0, -1000, 0).setGravityScale(0).setAngularDamping(0.7).setCcdEnabled(true)
    .setAdditionalMassProperties(m, { x: 0, y: BODY.middle, z: 0.05 }, { x: m * 1.15, y: m * 1.3, z: m * 0.42 }, { x: 0, y: 0, z: 0, w: 1 }))
  // It does not push the person: whoever sits in it has left their capsule outside. The person is still stopped by it, see walker.ts.
  // Its body only touches roads when it lies on its side: at crossings the edge of one road can stand up out of the other like a kerb, and that would stop it dead. The wheels climb it.
  const groups = touches(TOUCH.MOVES, TOUCH.GROUND | TOUCH.WALL | TOUCH.MOVES | TOUCH.STOP), lying = touches(TOUCH.MOVES, TOUCH.GROUND | TOUCH.ROAD | TOUCH.WALL | TOUCH.MOVES | TOUCH.STOP); let lies = false
  world.createCollider(R.ColliderDesc.roundCuboid(0.68, 0.2, 1.72, 0.1).setTranslation(0, 0.84, 0.05).setDensity(0).setFriction(0.25).setRestitution(0.05).setCollisionGroups(groups), body)
  world.createCollider(R.ColliderDesc.roundCuboid(0.5, 0.2, 0.3, 0.1).setTranslation(0, 1.38, 0.6).setDensity(0).setFriction(0.5).setCollisionGroups(groups), body)
  const car = world.createVehicleController(body); car.indexUpAxis = 1; car.setIndexForwardAxis = 2
  PLACES.forEach(([x, z], i) => {
    car.addWheel({ x, y: HANG, z }, { x: 0, y: -1, z: 0 }, { x: 1, y: 0, z: 0 }, SPRING.long, SIZE.wheel)
    car.setWheelSuspensionStiffness(i, SPRING.hard); car.setWheelSuspensionCompression(i, SPRING.press); car.setWheelSuspensionRelaxation(i, SPRING.open); car.setWheelMaxSuspensionTravel(i, SPRING.travel); car.setWheelMaxSuspensionForce(i, m * G * 0.9)
  })
  const fwd = new Vector3(), up = new Vector3(), right = new Vector3(), v = new Vector3(), basis = new Matrix4(), solid = touches(0xffff, TOUCH.GROUND | TOUCH.ROAD | TOUCH.WALL)
  let steer = 0, still = 0, ticks = 0, limit = Infinity, asleep = true, out = false, shaken = 0, moved = false, laid = 0

  /** The height of what carries wheels there: not physics.under, for that would find the jeep itself. */
  const top = (x: number, z: number, y: number) => { const hit = world.castRay(new R.Ray({ x, y, z }, { x: 0, y: -1, z: 0 }), 30, true, undefined, solid); return hit && hit.timeOfImpact > 0 ? y - hit.timeOfImpact : ground.height(x, z) }
  const box = new R.Cuboid(0.85, 0.4, 1.95)
  /** Is there room for it? `space`: so many metres to the houses beside. With 0 it may stand close to a wall, but not in it. */
  const good = (x: number, z: number, heading: number, near?: number, space = 1) => { const s = Math.sin(heading), c = -Math.cos(heading), y = physics.level(x, z, near); return y !== null && !world.intersectionWithShape({ x, y: y + 1.1, z }, { x: 0, y: Math.sin(-heading / 2), z: 0, w: Math.cos(heading / 2) }, box, undefined, touches(0xffff, space ? TOUCH.STOP : TOUCH.STOP | TOUCH.WALL)) && [-1.5, 0, 1.5].every((d) => ground.height(x + s * d, z + c * d) !== null && !physics.inHouse(x + s * d, z + c * d, space)) }
  /** On what does a wheel stand? */
  function floorOf(i: number, x: number, y: number, z: number): Floor {
    const is = (car.wheelGroundObject(i)?.collisionGroups() ?? 0) >>> 16
    // From just over the ground, so that the ray does not begin in the jeep itself.
    if (is !== TOUCH.GROUND) return physics.under(x, y + 0.12, z)?.on === 'hard' || is === TOUCH.WALL ? 'tar' : 'earth'
    const s = ground.frame.side, p = ground.pieces().find((q) => x >= q.x && z >= q.z && x < q.x + s && z < q.z + s)
    return physics.water(x, z).deep > 0.02 || (p && rice(p.pack, (x - p.x) / s, (z - p.z) / s)) ? 'wet' : 'field'
  }
  const read = () => { const t = body.translation(), r = body.rotation(); rules.at.set(t.x, t.y, t.z); rules.q.set(r.x, r.y, r.z, r.w) }
  const axes = () => { fwd.set(0, 0, -1).applyQuaternion(rules.q); up.set(0, 1, 0).applyQuaternion(rules.q); right.set(1, 0, 0).applyQuaternion(rules.q) }
  const same = () => { rules.before.copy(rules.at); rules.qBefore.copy(rules.q); rules.wheels.forEach((w, i) => { rules.wheelsBefore[i].turn = w.turn; rules.wheelsBefore[i].up = w.up }) }
  function set(x: number, y: number, z: number, q: Quaternion): void {
    body.setTranslation({ x, y, z }, true); body.setRotation(q, true); body.setLinvel({ x: 0, y: 0, z: 0 }, true); body.setAngvel({ x: 0, y: 0, z: 0 }, true)
    steer = still = rules.speed = rules.gas = 0; asleep = false; limit = Infinity; for (const w of rules.wheels) w.turn = w.up = w.slip = 0
    read(); same()
  }
  /** Lies flat on the ground there, whatever its slope is. */
  function lay(x: number, z: number, heading: number, over: number, lift: number): void {
    const s = Math.sin(heading), c = -Math.cos(heading), h = (f: number, r: number) => { const px = x + s * f - c * r, pz = z + c * f + s * r; return top(px, pz, over) ?? over - 1 }
    const front = (h(SIZE.axle, -SIZE.track) + h(SIZE.axle, SIZE.track)) / 2, back = (h(-SIZE.axle, -SIZE.track) + h(-SIZE.axle, SIZE.track)) / 2, l = (h(SIZE.axle, -SIZE.track) + h(-SIZE.axle, -SIZE.track)) / 2, r = (h(SIZE.axle, SIZE.track) + h(-SIZE.axle, SIZE.track)) / 2
    fwd.set(s * 2 * SIZE.axle, front - back, c * 2 * SIZE.axle).normalize(); right.set(-c * 2 * SIZE.track, r - l, s * 2 * SIZE.track); up.crossVectors(right, fwd).normalize(); right.crossVectors(fwd, up)
    set(x, (front + back) / 2 + lift, z, new Quaternion().setFromRotationMatrix(basis.makeBasis(right, up, v.copy(fwd).negate())))
  }
  /** The nearest place where the jeep has room. In narrow lanes close to a wall is good enough. Null: everything here is full of houses. */
  const room = (x: number, z: number, heading: number, near?: number) => { for (const space of [1, 0]) for (let i = 0; i < 500; i++) { const a = i * 2.39996, d = 0.8 * Math.sqrt(i), q = { x: x + Math.sin(a) * d, z: z + Math.cos(a) * d }; if (good(q.x, q.z, heading, near, space)) return q } return null }

  /** So fast may it go, that it stands before the land ends. */
  function lookAhead(): void {
    const s = Math.sign(rules.speed) || 1, far = Math.abs(rules.speed) * STOP.ahead + 14, l = Math.hypot(fwd.x, fwd.z) || 1; let free = Infinity
    for (let d = 4; d <= far; d += 8) if (ground.height(rules.at.x + (fwd.x / l) * s * d, rules.at.z + (fwd.z / l) * s * d) === null) { free = d - 8; break }
    limit = free === Infinity ? Infinity : Math.sqrt(2 * STOP.soft * Math.max(free - 4, 0)); rules.waiting = limit < Math.abs(rules.speed) + 2
  }

  const rules: Rules = {
    at: new Vector3(0, -1000, 0), q: new Quaternion(), before: new Vector3(0, -1000, 0), qBefore: new Quaternion(),
    wheels: PLACES.map(() => ({ turn: 0, up: 0, touch: false, floor: 'tar', slip: 0, x: 0, y: 0, z: 0 })), wheelsBefore: PLACES.map(() => ({ turn: 0, up: 0 })), speed: 0, braking: false, gas: 0, waiting: false,
    get asleep() { return asleep },
    put(x, z, heading, near) {
      physics.around([{ x, z }], true); const h = ground.height(x, z); if (h === null) return false
      const p = room(x, z, heading, near); if (!p) return false; const y = physics.level(p.x, p.z, near)!
      lay(p.x, p.z, heading, y + 1.2, 0.02); out = true; return true
    },
    upright() {
      if (!out) return; const heading = rules.heading(), p = room(rules.at.x, rules.at.z, heading, rules.at.y) ?? rules.at, land = ground.height(p.x, p.z); if (land === null) return
      lay(p.x, p.z, heading, Math.max(rules.at.y + 0.9, land + 0.9), 0.35)
    },
    tick(want, wet) {
      if (!out) return
      read(); if (laid !== physics.laid) { laid = physics.laid; const over = physics.over(rules.at.x, rules.at.y, rules.at.z); if (over > 0.12) { body.setTranslation({ x: rules.at.x, y: rules.at.y + over, z: rules.at.z }, true); read() } }
      same()
      if (asleep) { if (want.gas || want.steer) rules.wake(); else return }
      const land = ground.height(rules.at.x, rules.at.z)
      // No land here (any more): it waits as it is, until there is some.
      if (land === null) { body.setLinvel({ x: 0, y: 0, z: 0 }, false); body.setAngvel({ x: 0, y: 0, z: 0 }, false); rules.speed = 0; rules.waiting = true; return }
      axes(); const l = body.linvel(); v.set(l.x, l.y, l.z); const speed = v.dot(fwd), fast = Math.abs(speed), w = body.angvel(), spin = w.x * up.x + w.y * up.y + w.z * up.z; rules.speed = speed
      if (ticks++ % 6 === 0) lookAhead()
      if (lies !== up.y < 0.6) { lies = !lies; for (let i = 0; i < body.numColliders(); i++) body.collider(i).setCollisionGroups(lies ? lying : groups) }

      // The ground under the four wheels, together.
      let tops = 0, drag = 0, grip = 0, rough = 0, on = 0
      const count = (o: Wheel) => { const f = FLOOR[o.floor]; tops += f.top; drag += f.drag; grip += f.grip; rough += f.rough; on++ }
      rules.wheels.forEach((o, i) => {
        // Just after the zero point moved, Rapier still tells the old places.
        o.touch = car.wheelIsInContact(i); if (!o.touch) return; if (moved) { count(o); return } const p = car.wheelContactPoint(i); if (!p) return
        if ((ticks + i) % 4 === 0 || (o.x === 0 && o.z === 0)) o.floor = floorOf(i, p.x, p.y, p.z)
        o.x = p.x; o.y = p.y; o.z = p.z; count(o)
      })
      moved = false
      const hold = 1 - (1 - RAIN) * wet, max = on ? Math.min(tops / on, limit) : 25; if (on) { drag /= on; grip = (grip / on) * hold; rough /= on }

      // Gas, brake, or neither.
      const goal = clamp(want.gas, -1, 1); rules.gas = Math.sign(goal) === Math.sign(rules.gas) || !rules.gas ? to(rules.gas, goal, GO.pedal * (Math.abs(goal) < Math.abs(rules.gas) ? 3 : 1) * STEP) : 0
      const against = goal * speed < 0 && fast > 0.4, gas = against || want.brake ? 0 : rules.gas, most = gas < 0 ? Math.min(GO.reverse, max) : max
      let push = 0, stop = 0
      if (against) stop = STOP.foot * Math.abs(goal); else if (!goal || want.brake) stop = fast < STOP.hold ? 12 : GO.coast
      if (gas) { push = gas * GO.push * Math.max(1 - (fast / most) ** 3, 0) + GO.hill * G * fwd.y * (Math.sign(gas) === Math.sign(speed) || fast < 1 ? 1 : 0); const can = Math.min(GO.most, GO.power / Math.max(fast, 1)); push = clamp(push, -can, can); if (gas * push < 0) push = 0 }
      if (fast > max + 0.3) { push = 0; stop = Math.max(stop, Math.min(limit < fast ? STOP.soft * 1.5 : drag, (fast - max) * 3)) }
      if (limit < 1 && fast < 1.5) { push = 0; stop = Math.max(stop, 4) }
      rules.braking = against || (want.brake && fast > 0.3)

      // The faster, the less the wheels turn: the push to the side stays the same.
      const turned = clamp(want.steer, -1, 1); steer = to(steer, turned, (Math.abs(turned) < Math.abs(steer) || turned * steer < 0 ? STEER.back : STEER.into) * STEP)
      const angle = steer * Math.min(STEER.most, Math.atan((2 * SIZE.axle * STEER.side * hold) / Math.max(speed * speed, 0.01)))
      for (let i = 0; i < 4; i++) {
        const front = i < 2, hand = want.brake && !front, inner = angle * PLACES[i][0] > 0 ? 1.08 : 0.94, o = rules.wheels[i]
        // Right is minus for Rapier. The inner wheel goes the smaller circle.
        o.turn = front ? angle * inner : 0; car.setWheelSteering(i, -o.turn); car.setWheelEngineForce(i, stop ? 0 : (push * m) / 4)
        car.setWheelBrake(i, ((stop + (hand && fast > STOP.hold ? STOP.hand * 2 : 0)) * m * STEP) / 4); car.setWheelFrictionSlip(i, hand && fast > 2 ? grip * 0.42 : grip)
      }

      // The weight goes to the outside in a curve and to the front when braking. The wheels of Rapier give only a little of that.
      // In the air it falls a little faster than nature has it: sharp crests in coarse heights must not make a flying car of it.
      v.y -= G * STEP * (on ? 1 : 1.6); const ax = clamp(speed * spin, -7, 7), was = fast
      if (on > 2) { const roll = ax * BODY.lean * 0.9, dip = rules.braking ? (BODY.dip - 1) * Math.sign(speed) * STOP.foot * Math.min(fast, 1) : push * (1 - BODY.dip), j = m * BODY.middle * STEP; shaken += STEP * (3 + was * 2.2); const shake = rough * BODY.shake * Math.min(fast / 4, 1) * G * j
        body.applyTorqueImpulse({ x: fwd.x * roll * j - right.x * dip * j + (fwd.x * Math.sin(shaken * 1.7) + right.x * Math.sin(shaken * 2.3)) * shake * 8, y: fwd.y * roll * j - right.y * dip * j, z: fwd.z * roll * j - right.z * dip * j + (fwd.z * Math.sin(shaken * 1.7) + right.z * Math.sin(shaken * 2.3)) * shake * 8 }, true) }
      body.setLinvel(v, true)
      car.updateVehicle(STEP, undefined, solid)
      for (let i = 0; i < 4; i++) {
        const o = rules.wheels[i], long = car.wheelIsInContact(i) ? car.wheelSuspensionLength(i) ?? REST : SPRING.long; o.up = to(o.up, clamp(REST - long, -0.14, 0.2), 0.05)
        const side = o.touch ? Math.abs(v.dot(right) + (i < 2 ? -spin : spin) * SIZE.axle) : 0; o.slip = clamp(Math.max((side - 0.8) / 4, want.brake && i > 1 && fast > 2 ? 0.7 : 0, against && fast > 5 ? 0.25 : 0), 0, 1)
      }

      // Whatever happens, never under the land.
      if (rules.at.y < land - 0.9) { body.setTranslation({ x: rules.at.x, y: land + 0.3, z: rules.at.z }, true); body.setLinvel({ x: v.x * 0.5, y: 0, z: v.z * 0.5 }, true) }
      still = !want.gas && !want.steer && fast < 0.08 && Math.abs(l.y) < 0.08 && Math.hypot(w.x, w.y, w.z) < 0.05 && (on > 2 || up.y < 0.5) ? still + STEP : 0
      if (still > 0.8) { body.setLinvel({ x: 0, y: 0, z: 0 }, false); body.setAngvel({ x: 0, y: 0, z: 0 }, false); body.sleep(); asleep = true; rules.speed = 0; rules.braking = false }
    },
    wake() { if (!out) return; asleep = false; still = 0; body.wakeUp() },
    away() { out = false; asleep = true; body.setLinvel({ x: 0, y: 0, z: 0 }, false); body.setTranslation({ x: 0, y: -1000, z: 0 }, false); body.sleep(); read(); same() },
    heading() { const f = v.set(0, 0, -1).applyQuaternion(rules.q); return Math.atan2(f.x, -f.z) },
    shift(x, z) { moved = true; for (const p of [rules.at, rules.before, ...rules.wheels]) { p.x += x; p.z += z } },
    dispose() { world.removeVehicleController(car); world.removeRigidBody(body) },
  }
  return rules
}
