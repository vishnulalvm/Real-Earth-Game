/** How a bike drives: only rules and numbers, no pictures. It runs in the fixed steps of the physics, so it can be tested without a page. It cannot fall over: this is a quiet world. */
import type { Ground } from '../world/parts'
import { FEEL, type BikeKind } from './bike-feel'
import type { Drive } from './jeep-rules'
import { STEP, TOUCH, touches, type Physics } from './physics'

export interface BikeRules {
  kind: BikeKind
  /** The middle between the wheels, on the ground: in the last step and in the one before. */
  at: { x: number; y: number; z: number }; before: { x: number; y: number; z: number }
  /** Radians: 0 = north, clockwise; leaning to the right; nose up; and the handlebar to the right. */
  heading: number; lean: number; pitch: number; bar: number
  headingBefore: number; leanBefore: number
  /** Metres a second, backwards below zero. */
  speed: number; gas: number; braking: boolean
  on: 'hard' | 'earth'; deep: number
  /** The land ahead is not there yet. */
  waiting: boolean
  /** Puts it there, looking to `heading`, or to the next side that is free. `near`: over or under a bridge, see `level` in the physics. False: no land. */
  put: (kind: BikeKind, x: number, z: number, heading: number, near?: number) => boolean
  tick: (want: Drive, wet: number) => void
  shift: (x: number, z: number) => void
  /** Out of the world. */
  away: () => void
  dispose: () => void
}
const G = 9.81, KNEE = 0.45, STEEP = Math.tan((36 * Math.PI) / 180), DEEPEST = 0.45, RADIUS = 0.24
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)

export function createBikeRules(ground: Ground, physics: Physics): BikeRules {
  const { R, world } = physics, solid = touches(0xffff, TOUCH.WALL | TOUCH.TRUNK | TOUCH.MOVES | TOUCH.STOP), half = 0.3, middle = KNEE + RADIUS + half
  const body = world.createCollider(R.ColliderDesc.capsule(half, RADIUS).setTranslation(0, -1000, 0).setCollisionGroups(touches(TOUCH.PERSON)))
  const control = world.createCharacterController(0.02); control.setSlideEnabled(true); control.disableAutostep(); control.disableSnapToGround()
  let up = 0, flies = false, steer = 0, laid = 0
  /** A ray from the middle to the front or the back: how far it is free, and which way the wall looks. */
  const ahead = (x: number, y: number, z: number, heading: number, far: number) => world.castRayAndGetNormal(new R.Ray({ x, y, z }, { x: Math.sin(heading), y: 0, z: -Math.cos(heading) }), far, true, undefined, solid)
  const b: BikeRules = {
    kind: 'motorbike', at: { x: 0, y: 0, z: 0 }, before: { x: 0, y: 0, z: 0 }, heading: 0, lean: 0, pitch: 0, bar: 0, headingBefore: 0, leanBefore: 0, speed: 0, gas: 0, braking: false, on: 'hard', deep: 0, waiting: false,
    put(kind, x, z, heading, near) {
      physics.around([{ x, z }], true); const y = physics.level(x, z, near); if (y === null) return false
      b.kind = kind; laid = physics.laid; const long = FEEL[kind].half + 0.5; let to = heading
      // Where one looks, if there is room; else to the side with the most of it.
      let most = -1; for (const turn of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4, Math.PI]) { const room = Math.min(ahead(x, y + 0.7, z, heading + turn, 6)?.timeOfImpact ?? 6, turn === 0 ? 6 : 5.9); if (turn === 0 && room > long + 1) { to = heading; break } if (room > most) { most = room; to = heading + turn } }
      b.at = { x, y, z }; b.before = { ...b.at }; b.heading = b.headingBefore = to; b.lean = b.leanBefore = b.pitch = b.bar = b.speed = b.gas = up = steer = 0; flies = b.waiting = b.braking = false; body.setTranslation({ x, y: y + middle, z }); return true
    },
    tick(want, wet) {
      const f = FEEL[b.kind], p = b.at; if (laid !== physics.laid) { laid = physics.laid; if (!flies) p.y += physics.over(p.x, p.y, p.z) }
      b.before = { ...p }; b.headingBefore = b.heading; b.leanBefore = b.lean
      const v = b.speed, s = Math.sin(b.heading), c = -Math.cos(b.heading), grip = (b.on === 'hard' ? 1 : 0.65) * (1 - 0.35 * clamp(wet, 0, 1)), tall = Math.abs(Math.sin(b.pitch)) > 0.02 ? Math.sin(b.pitch) : 0

      // Faster and slower. Uphill takes strength.
      const top = f.top * (b.on === 'hard' ? 1 : f.rough) * (b.deep > 0.05 ? 0.4 : 1) * (b.waiting ? 0.15 : 1), gas = clamp(want.gas, -1, 1); b.gas = Math.max(gas, 0); b.braking = want.brake || (gas < -0.05 && v > 0.3)
      let push = -Math.sign(v) * f.roll - v * Math.abs(v) * 0.004 - G * tall * 0.75
      if (want.brake) push -= Math.sign(v) * f.stop * grip; else if (gas > 0) push += v < 0 ? f.stop * 0.5 : (f.go * grip * Math.max(1 - (v / top) ** 2, 0) + (v < top ? f.roll + v * v * 0.004 : 0)) * gas + Math.max(G * tall * 0.75, 0) * 0.8; else if (gas < 0) push += v > 0.1 ? f.stop * 0.85 * gas * grip : v > -f.back ? 1.8 * gas : 0
      if (v > top) push -= (v - top) * 1.5
      let next = v + push * STEP
      // Brakes and rolling only slow down, they never turn it around. And on a slope the feet hold it.
      if ((want.brake || !gas) && (Math.sign(next) !== Math.sign(v) || Math.abs(next) < 0.12)) next = 0
      if (v > 0 && next < 0) next = 0

      // The bend: at low speed the handlebar decides, at high speed how far one dares to lean.
      steer += (clamp(want.steer, -1, 1) - steer) * (1 - Math.exp(-STEP * (3 + 5 / (1 + Math.abs(v) * 0.25)))); const curve = steer * Math.min(1 / f.circle, (f.bend * grip) / (next * next + 0.01))
      b.heading += next * curve * STEP; b.bar = Math.atan(f.base * curve) + steer * 0.12 * Math.max(1 - Math.abs(next) / 3, 0)
      b.lean += (Math.atan((next * next * curve) / G) - b.lean) * (1 - Math.exp(-STEP * 7))

      // The way of this step. Walls, trees and the jeep stop it: gently along them when they are met at a slant.
      let mx = s * next * STEP, mz = c * next * STEP; const go = Math.abs(next) * STEP, way = next < 0 ? b.heading + Math.PI : b.heading
      if (go) {
        const hit = ahead(p.x, p.y + 0.7, p.z, way, f.half + go)
        if (hit) {
          const { x: nx, z: nz } = hit.normal, dot = Math.sin(way) * nx - Math.cos(way) * nz, side = Math.cos(way) * nx + Math.sin(way) * nz
          if (Math.abs(dot) < 0.6 && next > 0.5) { b.heading += Math.sign(side) * 0.05; next *= 0.965 } else { next = 0; mx = mz = 0 }
        }
        body.setTranslation({ x: p.x, y: p.y + middle, z: p.z }); control.computeColliderMovement(body, { x: mx, y: 0, z: mz }, undefined, solid); const m = control.computedMovement(), real = Math.hypot(m.x, m.z); if (real < go * 0.98) next *= real / go; mx = m.x; mz = m.z
      }
      const x = p.x + mx, z = p.z + mz, r = f.base / 2, high = p.y + KNEE + go, front = physics.under(x + s * r, high, z + c * r), back = physics.under(x - s * r, high, z - c * r), end = next < 0 ? back : front, water = physics.water(x + s * r * Math.sign(next), z + c * r * Math.sign(next)), deep = end ? water.level - end.y : 0
      // Slower before land that is still on its way.
      b.waiting = next > 0 && ground.height(x + s * (12 + next * 1.5), z + c * (12 + next * 1.5)) === null
      const wall = !front || !back || (go > 0 && ((end!.y - p.y) / r > STEEP * 1.6 || (deep > DEEPEST && deep > b.deep)))
      if (wall) { b.speed = 0; if (!front || !back) return } else { p.x = x; p.z = z; b.speed = next }

      const floor = (front.y + back.y) / 2, slope = Math.atan2(front.y - back.y, f.base)
      if (!flies) {
        if (floor < p.y - 0.3 - go * 1.3) { flies = true; up = 0 }
        // With the slope at once, over small edges softly.
        else { const should = p.y + Math.tan(b.pitch) * (wall ? 0 : b.speed) * STEP; p.y = should + (floor - should) * 0.3; if (Math.abs(p.y - floor) > 0.12) p.y = floor + Math.sign(p.y - floor) * 0.12 }
      }
      if (flies) { up -= G * STEP; p.y += up * STEP; if (p.y <= floor) { p.y = floor; flies = false; up = 0 } } else b.pitch += (slope - b.pitch) * 0.2
      b.on = front.on === 'hard' || back.on === 'hard' ? 'hard' : 'earth'; const w = physics.water(p.x, p.z); b.deep = Math.max(w.level - p.y, 0)
      body.setTranslation({ x: p.x, y: p.y + middle, z: p.z })
    },
    shift(x, z) { for (const p of [b.at, b.before]) { p.x += x; p.z += z } },
    away() { b.speed = b.gas = 0; body.setTranslation({ x: 0, y: -1000, z: 0 }) },
    dispose() { world.removeCollider(body, false); world.removeCharacterController(control) },
  }
  return b
}
