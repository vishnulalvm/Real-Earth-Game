/** Where the moon and the stars stand. The moon is good to about one degree, twice its own width: enough for a sky, not for an almanac. */
import type { Place } from '../world/geo'
const RAD = Math.PI / 180
const days = (at: Date) => at.getTime() / 864e5 - 10957.5
/** How far the sky has turned over a place, in radians. */
const turned = (p: Place, at: Date) => (((280.46061837 + 360.98564736629 * days(at) + p.lon) % 360) + 360) % 360 * RAD

/** The direction to the moon from a place: x east, y up, z south, of length 1. */
export function moonFrom(p: Place, at: Date): { x: number; y: number; z: number } {
  const d = days(at), m = (134.963 + 13.064993 * d) * RAD, f = (93.272 + 13.22935 * d) * RAD, e = 23.439 * RAD, D = (297.85 + 12.190749 * d) * RAD, s = (357.529 + 0.98560028 * d) * RAD
  const l = (218.316 + 13.176396 * d + 6.289 * Math.sin(m) + 1.274 * Math.sin(2 * D - m) + 0.658 * Math.sin(2 * D) - 0.186 * Math.sin(s)) * RAD, b = 5.128 * Math.sin(f) * RAD
  const X = Math.cos(b) * Math.cos(l), Y = Math.cos(e) * Math.cos(b) * Math.sin(l) - Math.sin(e) * Math.sin(b), Z = Math.sin(e) * Math.cos(b) * Math.sin(l) + Math.cos(e) * Math.sin(b)
  return fromStars(p, at, X, Y, Z)
}
function fromStars(p: Place, at: Date, X: number, Y: number, Z: number) {
  const t = turned(p, at), a = p.lat * RAD, south = X * Math.cos(t) + Y * Math.sin(t)
  return { x: Y * Math.cos(t) - X * Math.sin(t), y: Math.cos(a) * south + Math.sin(a) * Z, z: Math.sin(a) * south - Math.cos(a) * Z }
}
/** Nine numbers, column by column, that turn a direction of the sky here into one among the stars: so the stars rise in the east and turn around the pole. */
export function starsFrom(p: Place, at: Date): number[] {
  // turning is undone by the transposed matrix: its columns are the rows of the one that comes from the stars
  const [a, b, c] = [fromStars(p, at, 1, 0, 0), fromStars(p, at, 0, 1, 0), fromStars(p, at, 0, 0, 1)]
  return [a.x, b.x, c.x, a.y, b.y, c.y, a.z, b.z, c.z]
}
