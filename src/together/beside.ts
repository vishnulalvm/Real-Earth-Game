/** Where one comes down when somebody stands there already: beside each other along the road, and never inside of each other. Pure functions. */
export interface Point { x: number; z: number }
/** Metres between two of them along the road, and how near somebody has to be to take up a spot. */
const APART = 1.8, TAKES = 1.15
/** So many spots there are. The list of near people is not longer. */
export const SPOTS = 24

/** The n-th spot: first the one on the road, then to both sides of it, a little to the left and to the right. */
export function spotAt(n: number, at: Point, heading: number): Point {
  const on = (n % 2 ? 1 : -1) * Math.ceil(n / 2) * APART, out = n ? (n % 2 ? 0.7 : -0.5) : 0, s = Math.sin(heading), c = Math.cos(heading)
  return { x: at.x + s * on + c * out, z: at.z - c * on + s * out }
}
/** The free spots, the best one first. Somebody who is `coming` has said only where they want to go: when that is taken, they get the next one, and nobody else should. */
export function freeSpots(at: Point, heading: number, people: (Point & { coming: boolean })[]): Point[] {
  const all = Array.from({ length: SPOTS }, (_, n) => spotAt(n, at, heading)), taken = new Set<number>()
  for (const p of people) {
    const near = all.flatMap((s, n) => (Math.hypot(s.x - p.x, s.z - p.z) < TAKES ? [n] : []))
    if (p.coming && near.length && near.every((n) => taken.has(n))) { const n = all.findIndex((_, i) => !taken.has(i)); if (n >= 0) taken.add(n) } else for (const n of near) taken.add(n)
  }
  return all.filter((_, n) => !taken.has(n))
}
