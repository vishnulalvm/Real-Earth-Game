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
