/** Where one stands after getting out of a vehicle: on free ground, not in a wall, a tree or deep water, and not behind a railing. */
import { TOUCH, touches, type Physics } from './physics'

export interface Spot { x: number; y: number; z: number; heading: number }
/** `first`: the places that are tried first, metres to the right and ahead. Then it goes in wider and wider circles, from `wide` metres on. */
export function outOf(physics: Physics, { x, y, z }: { x: number; y: number; z: number }, heading: number, first: [right: number, ahead: number][], wide = 2.4): Spot {
  const s = Math.sin(heading), c = Math.cos(heading), spot = (right: number, ahead: number) => ({ x: x + c * right + s * ahead, y, z: z + s * right - c * ahead, heading })
  const good = (p: { x: number; z: number }) => {
    const h = physics.level(p.x, p.z, y), dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz); if (h === null || Math.abs(h - y) > 1.2 || physics.inHouse(p.x, p.z, 0.5) || physics.water(p.x, p.z).level - h > 0.6) return false
    // Not through a wall either, and not over a railing.
    const way = { x: dx / d, y: 0, z: dz / d }; return physics.free({ x, y: y + 1, z }, way, d + 0.3) >= d + 0.25 && !physics.world.castRay(new physics.R.Ray({ x, y: y + 0.7, z }, way), d + 0.3, true, undefined, touches(0xffff, TOUCH.TRUNK))
  }
  for (const [r, a] of first) { const p = spot(r, a); if (good(p)) return p }
  for (let i = 0; i < 60; i++) { const p = spot(Math.sin(i * 2.4) * (wide + i * 0.12), Math.cos(i * 2.4) * (wide + 0.2 + i * 0.12)); if (good(p)) return p }
  return spot(...first[0])
}
/** From a boat to the nearest dry land, at most so far from its side. `dry` is false when there is none: then it is a place in the water beside the boat. */
export const LEAP = 7
export function ashore(physics: Physics, { x, y, z }: { x: number; y: number; z: number }, heading: number, { wide, front, back }: { wide: number; front: number; back: number }, most = LEAP): Spot & { dry: boolean } {
  const s = Math.sin(heading), c = Math.cos(heading), level = physics.water(x, z).level, spot = (right: number, ahead: number, up: number) => ({ x: x + c * right + s * ahead, y: up, z: z + s * right - c * ahead, heading })
  // Around the boat, every time a little farther from its sides.
  for (let d = 0.6; d <= most; d += d < LEAP ? 0.5 : 1.5) for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2, r = Math.sin(a), f = Math.cos(a), k = Math.max(Math.abs(r), Math.abs(f)), p = spot((r / k) * (wide + d), (f / k) * ((f < 0 ? back : front) + d), y), h = physics.level(p.x, p.z, y)
    if (h === null || h - Math.max(level, y) > 2.2 || physics.water(p.x, p.z).level - h > 0.25 || physics.inHouse(p.x, p.z, 0.5) || physics.atTrunk(p.x, p.z, 0.4)) continue
    const dx = p.x - x, dz = p.z - z, far = Math.hypot(dx, dz); if (physics.free({ x, y: Math.max(h, y) + 1, z }, { x: dx / far, y: 0, z: dz / far }, far + 0.3) >= far + 0.25) return { ...p, y: h, dry: true }
  }
  const p = spot(-wide - 0.6, 0, y); return { ...p, y: physics.level(p.x, p.z, y) ?? y, dry: false }
}
/** Out of something that is solid like a box: beside the seat, at the other side, farther along both sides, before and behind it, and then around it. */
export function outOfBox(physics: Physics, place: { x: number; y: number; z: number }, heading: number, { wide, front, back }: { wide: number; front: number; back: number }, [right, ahead]: [right: number, ahead: number]): Spot {
  const r = Math.sign(right || -1) * (wide + 0.6); return outOf(physics, place, heading, [[r, ahead], [r, ahead - 1], [-r, ahead], [-r, ahead - 1], [r, -ahead], [-r, -ahead], [r, front * 0.7], [-r, front * 0.7], [r, -back * 0.7], [-r, -back * 0.7], [0, front + 0.9], [0, -back - 0.9]], Math.hypot(wide, Math.max(front, back)) + 0.5)
}
