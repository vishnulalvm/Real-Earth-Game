/** How a bike, a car, a bus or a boat drives, and how something small flies: only rules and numbers, no pictures. It runs in the fixed steps of the physics, so it can be tested without a page. It cannot fall over: this is a quiet world. */
import { Euler, Quaternion, Vector3 } from 'three'
import type { DriveLife } from '../assets/life'
import type { Ground } from '../world/parts'
import { feelOf, measures, type BikeKind, type Feel } from './bike-feel'
import type { Drive } from './jeep-rules'
import { STEP, TOUCH, touches, type Physics } from './physics'

export interface BikeRules {
  kind: BikeKind; /** Its measures. null: a bike, or the old bus. */ drive: DriveLife | null
  /** The middle between the wheels, on the ground: in the last step and in the one before. */
  at: { x: number; y: number; z: number }; before: { x: number; y: number; z: number }
  /** Radians: 0 = north, clockwise; leaning to the right; nose up; and the handlebar to the right. */
  heading: number; lean: number; pitch: number; bar: number
  headingBefore: number; leanBefore: number
  /** Metres a second, backwards below zero. */
  speed: number; gas: number; braking: boolean
  on: 'hard' | 'earth'; deep: number
  /** Only what flies: metres over what lies below it. 0: it stands. And is that a place where one can get out: no water and no roof? */
  high: number; firm: boolean; /** It should go down, but a tree or a house is in its way. */ caught: boolean
  /** The land ahead is not there yet. */
  waiting: boolean
  /** Puts it there, looking to `heading`, or to the next side that is free. `near`: over or under a bridge, see `level` in the physics. What is caught in something comes to the next free place, and a boat to the next water that is deep enough. False: no land, or no such water. */
  put: (kind: BikeKind, x: number, z: number, heading: number, near?: number, drive?: DriveLife | null) => boolean
  tick: (want: Drive, wet: number) => void
  shift: (x: number, z: number) => void
  /** Out of the world. */
  away: () => void
  dispose: () => void
}
const G = 9.81, KNEE = 0.45, STEEP = Math.tan((36 * Math.PI) / 180), DEEPEST = 0.45, RADIUS = 0.24
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)
/** Metres from where a boat is put up to where water is looked for. */
const SHORE = 24
/** So high over the land nobody gets, in metres: there the land is still sharp, and one sees far. */
export const CEILING = 260
/** How high the lowest point of a boat is at x, z: it floats, or it lies on the ground where the water is too shallow for it. null: there it is dry. */
export function floatsAt(physics: Pick<Physics, 'water'>, x: number, z: number, draft = 0.3): number | null { const { deep, level } = physics.water(x, z); return deep > 0.05 ? level - Math.min(draft, deep) : null }

export function createBikeRules(ground: Ground, physics: Physics): BikeRules {
  const { R, world } = physics, solid = touches(0xffff, TOUCH.WALL | TOUCH.TRUNK | TOUCH.MOVES | TOUCH.STOP), half = 0.3, middle = KNEE + RADIUS + half
  const body = world.createCollider(R.ColliderDesc.capsule(half, RADIUS).setTranslation(0, -1000, 0).setCollisionGroups(touches(TOUCH.PERSON)))
  const control = world.createCharacterController(0.02); control.setSlideEnabled(true); control.disableAutostep(); control.disableSnapToGround()
  let up = 0, flies = false, steer = 0, laid = 0, /* how far the ground goes down to the right */ aslant = 0, f: Feel = feelOf('motorbike', null)
  /** A box: is there nothing where it would stand? `end`: look only at its front (1) or its back (-1). */
  const e = new Euler(0, 0, 0, 'YXZ'), q = new Quaternion(), v = new Vector3()
  function fits({ wide, front, back, low, high }: NonNullable<Feel['box']>, x: number, y: number, z: number, heading: number, pitch: number, end = 0): boolean {
    const half = end ? 0.4 : (front + back) / 2, mid = end > 0 ? half - front : end < 0 ? back - half : (back - front) / 2
    q.setFromEuler(e.set(pitch, -heading, 0)); v.set(0, (low + high) / 2, mid).applyQuaternion(q); return !world.intersectionWithShape({ x: x + v.x, y: y + v.y, z: z + v.z }, q, new R.Cuboid(wide, (high - low) / 2, half), undefined, solid, body)
  }
  /** The way out for a box that is caught: metres to the nearest place where it is free, behind it first. Something can have come to where it stood. */
  function loose(box: NonNullable<Feel['box']>, x: number, y: number, z: number, heading: number, pitch: number): { x: number; z: number } | null {
    for (const d of [0.06, 0.15, 0.3, 0.5, 0.8, 1.2, 1.8, 2.6]) for (let i = 0; i < 12; i++) { const a = heading + Math.PI + ((i % 2 ? i + 1 : -i) / 12) * Math.PI, o = { x: Math.sin(a) * d, z: -Math.cos(a) * d }; if (fits(box, x + o.x, y, z + o.z, heading, pitch)) return o }
    return null
  }
  /** A ray from the middle to the front or the back: how far it is free, and which way the wall looks. */
  const ahead = (x: number, y: number, z: number, heading: number, far: number) => world.castRayAndGetNormal(new R.Ray({ x, y, z }, { x: Math.sin(heading), y: 0, z: -Math.cos(heading) }), far, true, undefined, solid)

  // ---- A boat
  /** How fast it slides to the right, how fast it turns (radians a second), its own clock, how far the water ahead is deep enough, and how high it floats without the small waves. */
  let slide = 0, spin = 0, clock = 0, room = 0, float = 0, count = 0; const SPOTS = 7, was = new Float32Array(SPOTS), now = new Float32Array(SPOTS)
  /** The water under the tip, the shoulders, the sides and the corners behind. */
  function soundings({ wide, front, back }: NonNullable<Feel['box']>, x: number, z: number, heading: number, out: Float32Array): Float32Array {
    const s = Math.sin(heading), c = -Math.cos(heading); let i = 0; for (const [r, a] of [[0, front * 0.94], [-wide * 0.7, front * 0.55], [wide * 0.7, front * 0.55], [-wide * 0.9, 0], [wide * 0.9, 0], [-wide * 0.9, -back * 0.92], [wide * 0.9, -back * 0.92]]) out[i++] = physics.water(x + s * a - c * r, z + c * a + s * r).deep; return out
  }
  /** Is it deep enough everywhere, or at least nowhere shallower than where it is? So it always gets away from the shore again. */
  const carries = (next: Float32Array, old?: Float32Array) => { for (let i = 0; i < SPOTS; i++) if (next[i] < f.needs! && !(old && next[i] > 0.02 && next[i] >= old[i] - 1e-4)) return false; return true }
  function launch(x: number, z: number, heading: number): { x: number; z: number; heading: number } | null {
    for (let d = 0; d <= SHORE; d += 1.5) for (let i = 0; i < (d ? 12 : 1); i++) { const a = heading + (i / 12) * Math.PI * 2, px = x + Math.sin(a) * d, pz = z - Math.cos(a) * d, w = physics.water(px, pz); if (w.deep < f.needs!) continue; for (const turn of [0, 0.8, -0.8, 1.57]) { const h = heading + turn; if (carries(soundings(f.box!, px, pz, h, was)) && fits(f.box!, px, w.level - f.draft!, pz, h, 0)) return { x: px, z: pz, heading: h } } }
    return null
  }
  function sail(want: Drive): void {
    const p = b.at, box = f.box!, v = b.speed, way = v < 0 ? -1 : 1, gas = clamp(want.gas, -1, 1), s = Math.sin(b.heading), c = -Math.cos(b.heading), draft = f.draft!; b.before = { ...p }; b.headingBefore = b.heading; b.leanBefore = b.lean; clock += STEP
    b.gas = Math.abs(gas); b.braking = want.brake || (gas < -0.05 && v > 0.3); soundings(box, p.x, p.z, b.heading, was)
    // A few times a second it looks how far it can go on like this: to the shore, or to what stands in the water.
    if (count++ % 5 === 0) {
      b.waiting = v > 0 && ground.height(p.x + s * (12 + v * 1.5), p.z + c * (12 + v * 1.5)) === null; const long = way > 0 ? box.front : box.back, far = 2.5 + (v * v) / 4; room = 0
      while (room < far && physics.water(p.x + s * way * (long + room + 1), p.z + c * way * (long + room + 1)).deep >= f.needs!) room += 1
      const hit = world.castRay(new R.Ray({ x: p.x, y: p.y + box.low + 0.2, z: p.z }, { x: s * way, y: 0, z: c * way }), long + far, true, undefined, solid); if (hit) room = Math.min(room, Math.max(hit.timeOfImpact - long, 0))
    }
    // The motor pushes, the water holds it back, and there are no brakes: only the motor can turn around.
    const top = f.top * (b.waiting ? 0.15 : 1), drag = f.roll * Math.min(Math.abs(v) * 4, 1) + v * v * 0.012; let push = -way * drag
    if (want.brake) push -= way * f.stop; else if (gas > 0) push += v < 0 ? f.stop * gas : (f.go * Math.max(1 - (v / top) ** 2, 0) + (v < top ? drag : 0)) * gas; else if (gas < 0) push += v > 0.1 ? f.stop * gas : v > -f.back ? f.go * 0.6 * gas : 0
    let next = v + push * STEP; if ((want.brake || !gas) && (Math.sign(next) !== Math.sign(v) || Math.abs(next) < 0.01)) next = 0
    // Softly to a stop before the shore.
    const most = 0.3 + Math.sqrt(4 * Math.max(room - 0.4, 0)); if (Math.abs(next) > most) next = Math.sign(next) * Math.max(most, Math.abs(next) - 7 * STEP); room -= Math.abs(next) * STEP

    // The rudder needs water that flows over it: from its own way, or a little from the motor.
    steer += (clamp(want.steer, -1, 1) - steer) * (1 - Math.exp(-STEP * 4)); const flows = next + 0.6 * gas * (Math.abs(next) < 1.5 ? 1 : 0), bend = f.bend / Math.max(Math.abs(next), 1)
    spin += (steer * clamp(flows / f.circle, -bend, bend) - spin) * (1 - Math.exp(-STEP * 1.5)); if (!next && !gas && Math.abs(spin) < 0.004) spin = 0; b.bar = steer * 0.5
    // It turns, but goes on the old way for a while: so it slides to the outside of the bend.
    const d = spin * STEP, on = next * Math.cos(d) + slide * Math.sin(d), to = b.heading + d; slide = (slide * Math.cos(d) - next * Math.sin(d)) * Math.exp(-STEP * 1.7); if (Math.abs(slide) < 0.004) slide = 0; next = on
    const ss = Math.sin(to), cc = -Math.cos(to), mx = (ss * next - cc * slide) * STEP, mz = (cc * next + ss * slide) * STEP, free = (x: number, z: number, h: number) => carries(soundings(box, p.x + x, p.z + z, h, now), was) && (fits(box, p.x + x, p.y, p.z + z, h, 0) || !fits(box, p.x, p.y, p.z, b.headingBefore, 0))
    if (mx || mz || d) {
      if (free(mx, mz, to)) { b.heading = to; p.x += mx; p.z += mz; b.speed = next }
      else if ((mx || mz) && free(s * next * STEP, c * next * STEP, b.heading)) { p.x += s * next * STEP; p.z += c * next * STEP; b.speed = next; slide = 0; spin *= 0.5 }
      else { b.speed = slide = 0; if (d && free(0, 0, to)) b.heading = to; else spin = 0 }
    } else b.speed = next

    // Small waves, smaller for a long one, and so small that no water comes over its floor. In a bend it leans into it, and with much gas its nose comes up.
    const { level } = physics.water(p.x, p.z), k = clamp(4.5 / (box.front + box.back), 0.35, 1), ease = 1 - Math.exp(-STEP * 3); if (level !== -Infinity) float = Math.abs(float - level) > 1 ? level : float + (level - float) * 0.1
    p.y = float - draft + k * (0.015 * Math.sin(clock * 1.25) + 0.008 * Math.sin(clock * 2.1 + 1)); b.lean += (Math.atan((next * spin) / G) * 0.3 + k * 0.016 * Math.sin(clock * 0.95) - b.lean) * ease; b.pitch += (0.012 * clamp(next / f.top, 0, 1) * (0.4 + 0.6 * Math.max(gas, 0)) + k * 0.008 * Math.sin(clock * 1.1 + 2) - b.pitch) * ease; b.deep = 0; b.on = 'hard'
  }

  // ---- Something small that flies
  /** Metres a second up. */
  let climb = 0
  /** What it can stand on there: the land, a road, a roof, or the water. null: no land yet. */
  const below = (x: number, y: number, z: number): number | null => { const u = physics.under(x, y + 0.6, z); return u ? Math.max(u.y, physics.water(x, z).level) : null }
  function fly(want: Drive): void {
    const p = b.at, box = f.box!, air = f.air!, v = b.speed, gas = clamp(want.gas, -1, 1), rise = clamp(want.rise ?? 0, -1, 1), s = Math.sin(b.heading), c = -Math.cos(b.heading), near = (from: number, to: number, by: number) => from + clamp(to - from, -by * STEP, by * STEP)
    b.before = { ...p }; b.headingBefore = b.heading; b.leanBefore = b.lean; clock += STEP; const floor = below(p.x, p.y, p.z); if (floor === null) { b.speed = climb = 0; return }
    const over = p.y - floor, down = over < 0.03; b.waiting = v > 0 && ground.height(p.x + s * (20 + v * 2), p.z + c * (20 + v * 2)) === null; const top = f.top * (b.waiting ? 0.15 : 1)
    let next: number, goes: number
    if (!air.lift) {
      // It goes up, stays in the air, and comes down. Who only pushes forward on the ground wants to fly: then it goes up by itself first.
      const wish = rise || (gas && over < 2.5 ? 0.6 : 0), goal = over < 0.5 ? 0 : gas > 0 ? top * gas : f.back * gas; goes = wish * (wish < 0 ? air.down : air.up); next = near(v, goal, Math.abs(goal) > Math.abs(v) ? f.go : down ? f.stop * 2 : f.stop)
    } else if (down) {
      // With wings it first needs a way to roll. Then it leaves the ground by itself.
      next = gas > 0 ? near(v, top * gas, f.go) : gas < 0 ? near(v, v > 0.1 ? 0 : -f.back, f.stop) : near(v, 0, f.roll); goes = next >= air.lift && rise >= 0 && (gas > 0 || rise > 0) ? air.up * 0.6 : 0
    } else {
      // In the air it never gets too slow. Without gas it sinks slowly, and lands.
      next = near(v, gas > 0 ? Math.max(top * gas, air.lift) : gas < 0 ? air.lift * 0.85 : air.lift * 1.1, gas > 0 ? f.go * 0.6 : 1.5); goes = rise ? rise * (rise > 0 ? air.up : air.down) : gas > 0 ? (over < 8 ? air.up * 0.6 : 0) : gas < 0 ? -2 : -1.1
    }
    climb += (goes - climb) * (1 - Math.exp(-STEP * 2.4)); const stays = down && goes <= 0; /* it follows the ground that it stands on, also downhill */ if (stays) climb = -over / STEP
    // Softly onto the ground, and not higher than the ceiling.
    climb = clamp(climb, -(0.5 + (stays ? Math.abs(v) * 0.4 : over * 0.9)), Math.max(CEILING - (p.y - (ground.height(p.x, p.z) ?? floor)), -2) * 0.6)

    steer += (clamp(want.steer, -1, 1) - steer) * (1 - Math.exp(-STEP * 5)); const round = air.lift ? (down ? clamp(next / f.circle, -1, 1) : Math.min(air.turn, f.bend / Math.max(next, 6))) : over < 0.2 ? 0 : air.turn
    spin += (steer * round - spin) * (1 - Math.exp(-STEP * 4)); const to = b.heading + spin * STEP, x = p.x + Math.sin(to) * next * STEP, z = p.z - Math.cos(to) * next * STEP, under = ground.height(x, z) === null ? null : below(x, Math.max(p.y, p.y + climb * STEP), z), free = (x: number, y: number, z: number, h: number) => fits(box, x, y, z, h, 0)
    const y = Math.max(p.y + climb * STEP, under ?? floor), here = Math.max(p.y + climb * STEP, floor)
    // Houses and trees stop it, softly. It can always go up and away from them. Who is caught already gets out.
    if (under !== null && (free(x, y, z, to) || !free(p.x, p.y, p.z, b.heading))) { p.x = x; p.y = y; p.z = z; b.heading = to; b.speed = next }
    else if (free(p.x, here, p.z, to)) { p.y = here; b.heading = to; b.speed = air.lift && !down ? -Math.min(next, 3) : 0 }
    else { if (under !== null && free(x, p.y, z, to)) { p.x = x; p.z = z; b.heading = to; b.speed = next } else b.speed = spin = 0; climb = 0 }

    const now = below(p.x, p.y, p.z) ?? floor, land = physics.level(p.x, p.z, now) ?? now; b.caught = goes < 0 && over > 0.3 && p.y > b.before.y - 1e-4; b.high = Math.max(p.y - now, 0); if (b.high < 0.01) b.high = 0; b.firm = Math.abs(now - land) < 0.8 && physics.water(p.x, p.z).deep < 0.3; /* for the sound: how much a helicopter pushes, whether the flame of a balloon burns, and the motor of a glider */ b.gas = f.top < 10 ? (goes > 0 ? 1 : 0) : air.lift ? Math.max(gas, rise, 0) : Math.max(Math.abs(gas), rise, b.high ? 0.45 : 0.1); b.braking = false; b.deep = 0; b.on = 'hard'; b.bar = steer * 0.35
    // It leans into the bend, its nose goes down when it gets faster, and in the air it is never quite still.
    const ease = 1 - Math.exp(-STEP * 3), sways = b.high > 0.3 ? 1 : 0; b.lean += (sways * (Math.atan((b.speed * spin) / G) * 0.8 + 0.012 * Math.sin(clock * 0.9)) - b.lean) * ease
    b.pitch += (sways * (air.lift ? Math.atan2(climb, Math.max(b.speed, 6)) * 0.75 : f.top > 10 ? clamp(-b.speed / f.top, -1, 0.4) * 0.17 : 0) + sways * 0.008 * Math.sin(clock * 1.1 + 2) - b.pitch) * ease
    body.setTranslation({ x: p.x, y: p.y + middle, z: p.z })
  }

  const b: BikeRules = {
    kind: 'motorbike', drive: null, at: { x: 0, y: 0, z: 0 }, before: { x: 0, y: 0, z: 0 }, heading: 0, lean: 0, pitch: 0, bar: 0, headingBefore: 0, leanBefore: 0, speed: 0, gas: 0, braking: false, on: 'hard', deep: 0, high: 0, firm: true, caught: false, waiting: false,
    put(kind, x, z, heading, near, drive = null) {
      physics.around([{ x, z }], true); let y = physics.level(x, z, near), to = heading; if (y === null) return false
      const last = f, feel = (f = feelOf(kind, drive)), long = feel.half + 0.5
      if (feel.draft) { const w = launch(x, z, heading); if (!w) { f = last; return false } ({ x, z, heading: to } = w); float = physics.water(x, z).level; y = float - feel.draft; slide = spin = clock = count = room = 0 }
      else if (feel.box && measures(kind, drive) && !fits(feel.box, x, y, z, heading, 0)) { const o = loose(feel.box, x, y, z, heading, 0); if (o) { x += o.x; z += o.z; y = physics.level(x, z, near ?? y) ?? y } }
      b.kind = kind; b.drive = measures(kind, drive); laid = physics.laid
      // Where one looks, if there is room; else to the side with the most of it.
      let most = -1; if (!feel.box) for (const turn of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4, Math.PI]) { const room = Math.min(ahead(x, y + 0.7, z, heading + turn, 6)?.timeOfImpact ?? 6, turn === 0 ? 6 : 5.9); if (turn === 0 && room > long + 1) { to = heading; break } if (room > most) { most = room; to = heading + turn } }
      b.at = { x, y, z }; b.before = { ...b.at }; b.heading = b.headingBefore = to; b.lean = b.leanBefore = b.pitch = b.bar = b.speed = b.gas = up = steer = aslant = b.high = climb = 0; b.firm = true; if (feel.air) { spin = clock = 0; b.at.y = b.before.y = Math.max(y, physics.water(x, z).level) } flies = b.waiting = b.braking = false; body.setTranslation({ x, y: y + middle, z }); return true
    },
    tick(want, wet) {
      if (f.draft) return sail(want); if (f.air) return fly(want); const p = b.at; if (laid !== physics.laid) { laid = physics.laid; if (!flies) p.y += physics.over(p.x, p.y, p.z) }
      b.before = { ...p }; b.headingBefore = b.heading; b.leanBefore = b.lean
      const v = b.speed, s = Math.sin(b.heading), c = -Math.cos(b.heading), grip = (b.on === 'hard' ? 1 : 0.65) * (1 - 0.35 * clamp(wet, 0, 1)), tall = Math.abs(Math.sin(b.pitch)) > 0.02 ? Math.sin(b.pitch) : 0

      // Faster and slower. Uphill takes strength.
      const top = f.top * (b.on === 'hard' ? 1 : f.rough) * (b.deep > 0.05 ? 0.4 : 1) * (b.waiting ? 0.15 : 1), gas = clamp(want.gas, -1, 1); b.gas = Math.max(gas, 0); b.braking = want.brake || (gas < -0.05 && v > 0.3)
      let push = -Math.sign(v) * f.roll - v * Math.abs(v) * 0.004 - G * tall * 0.75
      if (want.brake) push -= Math.sign(v) * f.stop * grip; else if (gas > 0) push += v < 0 ? f.stop * 0.5 : (f.go * grip * Math.max(1 - (v / top) ** 2, 0) + (v < top ? f.roll + v * v * 0.004 : 0)) * gas + Math.max(G * tall * 0.75, 0) * 0.8; else if (gas < 0) push += v > 0.1 ? f.stop * 0.85 * gas * grip : v > -f.back ? 1.8 * gas + /* backwards out of a ditch */ (b.drive ? Math.min(G * tall * 0.75, 0) * -0.85 * gas : 0) : 0
      if (v > top) push -= (v - top) * 1.5
      let next = v + push * STEP
      // Brakes and rolling only slow down, they never turn it around. And on a slope the feet hold it.
      if ((want.brake || !gas) && (Math.sign(next) !== Math.sign(v) || Math.abs(next) < 0.12)) next = 0
      if (v > 0 && next < 0) next = 0

      // The bend: at low speed the handlebar decides, at high speed how far one dares to lean.
      steer += (clamp(want.steer, -1, 1) - steer) * (1 - Math.exp(-STEP * (3 + 5 / (1 + Math.abs(v) * 0.25)))); const curve = steer * Math.min(1 / f.circle, (f.bend * grip) / (next * next + 0.01))
      b.heading += next * curve * STEP; b.bar = Math.atan(f.base * curve) + steer * 0.12 * Math.max(1 - Math.abs(next) / 3, 0)
      // What has four wheels sways to the outside instead, only a little. And it lies as the ground does.
      b.lean += (Math.atan((next * next * curve) / G) * (f.box ? -0.14 : 1) + aslant - b.lean) * (1 - Math.exp(-STEP * 7))

      // The way of this step. Walls, trees and the jeep stop it: gently along them when they are met at a slant.
      // The back wheels of a car or a bus follow without sliding, so its middle goes a little to the side.
      const slip = f.box ? b.headingBefore + Math.asin(clamp((curve * f.base) / 2, -0.6, 0.6)) : 0; let mx = (f.box ? Math.sin(slip) : s) * next * STEP, mz = (f.box ? -Math.cos(slip) : c) * next * STEP; const go = Math.abs(next) * STEP, way = next < 0 ? b.heading + Math.PI : b.heading
      if (go && f.box) {
        // What stands in the way stops it, whichever side meets it. Who is caught already may creep out, but not with the end that is caught.
        if (!fits(f.box, p.x + mx, p.y, p.z + mz, b.heading, b.pitch) && (Math.abs(next) > 1.5 || fits(f.box, p.x, p.y, p.z, b.headingBefore, b.pitch) || !fits(f.box, p.x + mx, p.y, p.z + mz, b.heading, b.pitch, Math.sign(next)))) {
          const caught = b.drive && !fits(f.box, p.x, p.y, p.z, b.headingBefore, b.pitch), sx = s * next * STEP, sz = c * next * STEP; b.heading = b.headingBefore
          // With its side at something it can still go straight on or back, and along a wall that it meets at a slant. And what is caught from both ends gets out slowly.
          const along = b.drive && !caught ? [0, 1, -1].find((k) => fits(f.box!, p.x + sx - c * k * go * 0.35, p.y, p.z + sz + s * k * go * 0.35, b.heading, b.pitch)) : undefined
          if (along !== undefined) { mx = sx - c * along * go * 0.35; mz = sz + s * along * go * 0.35; if (along) next *= 0.97 }
          else { next = mx = mz = 0; const o = caught && gas ? loose(f.box, p.x, p.y, p.z, b.heading, b.pitch) : null; if (o) { const k = Math.min((0.7 * STEP) / Math.hypot(o.x, o.z), 1); mx = o.x * k; mz = o.z * k } }
        }
      } else if (go) {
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
      if (f.track) { const wide = f.track, top = p.y + KNEE, l = physics.under(p.x + c * wide, top, p.z - s * wide), m = physics.under(p.x - c * wide, top, p.z + s * wide); aslant = l && m && !flies ? clamp(Math.atan2(l.y - m.y, 2 * wide), -0.35, 0.35) : 0 }
      b.on = front.on === 'hard' || back.on === 'hard' ? 'hard' : 'earth'; const w = physics.water(p.x, p.z); b.deep = Math.max(w.level - p.y, 0)
      body.setTranslation({ x: p.x, y: p.y + middle, z: p.z })
    },
    shift(x, z) { for (const p of [b.at, b.before]) { p.x += x; p.z += z } },
    away() { b.speed = b.gas = 0; body.setTranslation({ x: 0, y: -1000, z: 0 }) },
    dispose() { world.removeCollider(body, false); world.removeCharacterController(control) },
  }
  return b
}
