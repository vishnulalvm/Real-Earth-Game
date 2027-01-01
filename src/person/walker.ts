/** How a person moves over the land: only rules and numbers, no pictures. It runs in the fixed steps of the physics. */
import { SETTINGS } from '../settings'
import { STEP, TOUCH, touches, type Physics, type Under } from './physics'
import type { Ground } from '../world/parts'

/** Where one wants to go: a direction in the world (x east, z south), at most 1 long. */
export interface Wish { x: number; z: number; run: boolean; jump: boolean }
export interface Walker {
  /** The feet: in the last step, and in the one before it. */
  at: { x: number; y: number; z: number }
  before: { x: number; y: number; z: number }
  /** Metres a second over the ground, and up. */
  vx: number; vz: number; up: number
  grounded: boolean
  /** How deep one stands in water, and where its surface is. */
  deep: number; level: number
  on: Under
  /** Makes everything faster, only for tests. */
  haste: number
  /** One lies on the belly and crawls: slowly, and without a jump. */
  lies: boolean
  /** The knees bend for a jump: one is off the ground a moment later. */
  readonly leaps: boolean
  tick: (wish: Wish) => void
  /** Puts the feet on the road or the ground there, or beside it, when there is a house or deep water. `near`: over or under a bridge, see `level` in the physics. False: no land yet. */
  stand: (x: number, z: number, near?: number) => boolean
  dispose: () => void
}

const RADIUS = 0.26, KNEE = 0.45, DEEPEST = 1.2, STEEP = Math.tan((SETTINGS.walk.steepest * Math.PI) / 180), GRAVITY = 9.81, JUMP = 3.1, /* seconds in which the knees bend before a jump, standing and running */ BEND = 0.085, QUICK = 0.035

export function createWalker(ground: Ground, physics: Physics): Walker {
  const { R, world } = physics
  // The capsule begins at the knees: the ground is felt by a ray under the feet, so only walls and the jeep can stop it, never a small edge.
  const half = (1.74 - KNEE - 2 * RADIUS) / 2, middle = KNEE + RADIUS + half
  const body = world.createCollider(R.ColliderDesc.capsule(half, RADIUS).setTranslation(0, -1000, 0).setCollisionGroups(touches(TOUCH.PERSON)))
  const control = world.createCharacterController(0.02); control.setSlideEnabled(true); control.disableAutostep(); control.disableSnapToGround()
  let slope = 0, laid = 0, leap = 0
  const top = (x: number, z: number, y: number) => physics.under(x, y + KNEE, z)?.y ?? y
  /** How much the ground rises to the east and to the south. */
  const rise = (x: number, y: number, z: number) => { const d = 0.4; return { x: (top(x + d, z, y) - top(x - d, z, y)) / (2 * d), z: (top(x, z + d, y) - top(x, z - d, y)) / (2 * d) } }
  const shape = new R.Capsule(half, RADIUS), still = { x: 0, y: 0, z: 0, w: 1 }
  const good = (x: number, z: number, near?: number) => { const h = physics.level(x, z, near); if (h === null || physics.inHouse(x, z, 0.6) || physics.atTrunk(x, z, 0.45) || physics.water(x, z).level - h > 0.6) return false
    // Not in a porch or a railing either.
    if (world.intersectionWithShape({ x, y: h + middle, z }, still, shape, undefined, touches(0xffff, TOUCH.WALL | TOUCH.TRUNK))) return false; const r = rise(x, h + 0.3, z); return Math.hypot(r.x, r.z) < STEEP }

  const w: Walker = {
    at: { x: 0, y: 0, z: 0 }, before: { x: 0, y: 0, z: 0 }, vx: 0, vz: 0, up: 0, grounded: true, deep: 0, level: -Infinity, on: 'earth', haste: 1, lies: false, get leaps() { return leap > 0 },
    tick(wish) {
      const p = w.at; if (laid !== physics.laid) { laid = physics.laid; if (w.grounded) p.y += physics.over(p.x, p.y, p.z) }
      w.before = { ...p }
      const r = rise(p.x, p.y, p.z), steep = Math.hypot(r.x, r.z), long = Math.min(Math.hypot(wish.x, wish.z), 1), wl = Math.hypot(wish.x, wish.z) || 1, dx = wish.x / wl, dz = wish.z / wl
      slope += ((r.x * dx + r.z * dz) - slope) * 0.15
      // Uphill takes strength, steep downhill takes care, and water holds the legs.
      const pace = (w.lies ? SETTINGS.walk.crawl : wish.run ? SETTINGS.walk.fast : SETTINGS.walk.slow) * long * w.haste / (1 + (slope > 0 ? 1.7 * slope : Math.max(-slope - 0.25, 0))) * (1 - 0.6 * Math.min(w.deep / DEEPEST, 1))
      let tx = dx * pace, tz = dz * pace
      if (w.grounded && steep > STEEP) {
        // Too steep: nothing goes up any more, and one slides down slowly.
        const ux = r.x / steep, uz = r.z / steep, up = Math.max(tx * ux + tz * uz, 0); tx -= ux * (up + 1.4); tz -= uz * (up + 1.4)
      }
      const hold = 1 - Math.exp(-STEP * (w.grounded ? (wish.run ? 7 : 9) : 1.2)); w.vx += (tx - w.vx) * hold; w.vz += (tz - w.vz) * hold
      if (Math.hypot(w.vx, w.vz) < 0.01 && !long) w.vx = w.vz = 0
      const may = !w.lies && w.grounded && w.deep < 0.5 && steep < STEEP; if (!may) leap = 0; else if (leap > 0) { leap -= STEP; if (leap <= 1e-6) { leap = 0; w.up = JUMP; w.grounded = false } } else if (wish.jump) leap = Math.hypot(w.vx, w.vz) > 2 ? QUICK : BEND

      let mx = w.vx * STEP, mz = w.vz * STEP
      if (mx || mz) {
        body.setTranslation({ x: p.x, y: p.y + middle, z: p.z })
        control.computeColliderMovement(body, { x: mx, y: 0, z: mz }, undefined, touches(0xffff, TOUCH.WALL | TOUCH.TRUNK | TOUCH.MOVES))
        const m = control.computedMovement(); mx = m.x; mz = m.z
      }
      const go = Math.hypot(mx, mz)
      /** Is there ground, not too deep under water, and no wall of earth? */
      const free = (x: number, z: number) => {
        const s = physics.under(x, p.y + KNEE + go, z); if (!s) return false
        if (s.y - p.y > KNEE + go * STEEP) return false
        const water = physics.water(x, z), deep = water.level - s.y
        return deep <= DEEPEST || deep <= w.deep
      }
      if (go && !free(p.x + mx, p.z + mz)) { if (free(p.x + mx, p.z)) mz = 0; else if (free(p.x, p.z + mz)) mx = 0; else mx = mz = 0 }
      p.x += mx; p.z += mz
      if (go && Math.hypot(mx, mz) < go * 0.98) { w.vx = mx / STEP; w.vz = mz / STEP }

      const s = physics.under(p.x, p.y + KNEE + go, p.z)
      if (s) {
        if (w.grounded) { if (s.y >= p.y - 0.25 - go * 1.3) p.y = s.y; else { w.grounded = false; w.up = 0 } }
        if (!w.grounded) { w.up -= GRAVITY * STEP; p.y += w.up * STEP; if (p.y <= s.y) { p.y = s.y; w.up = 0; w.grounded = true } }
        w.on = s.on
      }
      // Whatever happens, never below the land.
      const land = ground.height(p.x, p.z); if (land !== null && p.y < land) { p.y = land; w.up = 0; w.grounded = true }
      const water = physics.water(p.x, p.z); w.level = water.level; w.deep = Math.max(water.level - p.y, 0)
      body.setTranslation({ x: p.x, y: p.y + middle, z: p.z })
    },
    stand(x, z, near) {
      physics.around([{ x, z }], true); if (ground.height(x, z) === null) return false
      let at = { x, z }
      // A wider and wider spiral, until a place is free.
      for (let i = 0; i < 1600; i++) { const a = i * 2.39996, d = 0.7 * Math.sqrt(i), q = { x: x + Math.sin(a) * d, z: z + Math.cos(a) * d }; if (good(q.x, q.z, near)) { at = q; break } }
      const h = physics.level(at.x, at.z, near)!, y = physics.under(at.x, h + 0.5, at.z)?.y ?? h
      w.at = { ...at, y }; w.before = { ...w.at }; w.vx = w.vz = w.up = slope = leap = 0; w.grounded = true
      const water = physics.water(at.x, at.z); w.level = water.level; w.deep = Math.max(water.level - y, 0)
      body.setTranslation({ x: at.x, y: y + middle, z: at.z }); return true
    },
    dispose() { world.removeCollider(body, false); world.removeCharacterController(control) },
  }
  return w
}
