/** How one looks at the Earth, as pure calculation: from the screen to a place and back. The Earth has the radius 1, y is its axis, x points to 0° north 0° east. Degrees. */
import type { Place } from '../world/geo'
export type Vec = [number, number, number]
export type Quat = [number, number, number, number]
/** The camera stands over a place and looks straight down. `heading`: what the top of the screen points to, 0 = north, 90 = east. `height` above the ground in Earth radii. */
export interface View extends Place { heading: number; height: number }
/** Half the height and half the width of the picture at distance 1. */
export interface Lens { up: number; side: number }
export const RADIUS_KM = 6371
const RAD = Math.PI / 180
export const wrap = (lon: number) => ((((lon + 180) % 360) + 360) % 360) - 180
export const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v))
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/** The point of the Earth's surface at a place. */
export function spot({ lat, lon }: Place): Vec { const c = Math.cos(lat * RAD); return [c * Math.cos(lon * RAD), Math.sin(lat * RAD), -c * Math.sin(lon * RAD)] }
export const placeOf = ([x, y, z]: Vec): Place => ({ lat: Math.atan2(y, Math.hypot(x, z)) / RAD, lon: Math.atan2(-z, x) / RAD })
/** Degrees between two places. */
export function apart(a: Place, b: Place): number { const p = spot(a), q = spot(b), c = Math.hypot(p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]); return Math.atan2(c, dot(p, q)) / RAD }

export const times = (a: Quat, b: Quat): Quat => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]]
export function turned(q: Quat, v: Vec): Vec { const r = times(times(q, [...v, 0]), [-q[0], -q[1], -q[2], q[3]]); return [r[0], r[1], r[2]] }
/** How the camera is turned over a place. */
export function stand({ lat, lon, heading }: Omit<View, 'height'>): Quat {
  const a = (lon + 90) * RAD / 2, b = -lat * RAD / 2, c = -heading * RAD / 2
  return times(times([0, Math.sin(a), 0, Math.cos(a)], [Math.sin(b), 0, 0, Math.cos(b)]), [0, 0, Math.sin(c), Math.cos(c)])
}
/** ... and back: over which place it stands, and where the top points. */
export function standing(q: Quat): Omit<View, 'height'> {
  const p = placeOf(turned(q, [0, 0, 1])), up = turned(q, [0, 1, 0]), sa = Math.sin(p.lat * RAD), so = Math.sin(p.lon * RAD), co = Math.cos(p.lon * RAD)
  return { ...p, heading: Math.atan2(dot(up, [-so, 0, -co]), dot(up, [-sa * co, Math.cos(p.lat * RAD), sa * so])) / RAD }
}
/** The turn between two, on the shortest way. */
export function between(a: Quat, b: Quat, t: number): Quat {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]; const s = d < 0 ? -1 : 1; d = Math.min(1, d * s)
  const w = Math.acos(d), n = Math.sin(w), p = n < 1e-7 ? 1 - t : Math.sin((1 - t) * w) / n, q = (n < 1e-7 ? t : Math.sin(t * w) / n) * s
  const r = a.map((v, i) => v * p + b[i] * q), l = Math.hypot(...r); return r.map((v) => v / l) as Quat
}

/** Where a place is on the screen: x and y from -1 to 1, y up. `front`: it is on the side one sees. */
export function onScreen(v: View, lens: Lens, p: Place): { x: number; y: number; front: boolean } {
  const q = stand(v), c = turned([-q[0], -q[1], -q[2], q[3]], spot(p)), away = 1 + v.height - c[2]
  return { x: c[0] / away / lens.side, y: c[1] / away / lens.up, front: c[2] > 1 / (1 + v.height) }
}
/** The point of the Earth under a point of the screen, seen from the camera. Beside the Earth: null, or with `edge` the nearest point of its edge. */
function hit(v: View, lens: Lens, x: number, y: number, edge: boolean): Vec | null {
  const l = Math.hypot(x * lens.side, y * lens.up, 1), d: Vec = [x * lens.side / l, y * lens.up / l, -1 / l], far = 1 + v.height, b = -d[2] * far, q: Vec = [d[0] * b, d[1] * b, far + d[2] * b], r = dot(q, q)
  if (r >= 1) { if (!edge) return null; const n = Math.sqrt(r); return [q[0] / n, q[1] / n, q[2] / n] }
  const t = Math.sqrt(1 - r); return [q[0] - d[0] * t, q[1] - d[1] * t, q[2] - d[2] * t]
}
export function under(v: View, lens: Lens, x: number, y: number, edge = false): Place | null { const c = hit(v, lens, x, y, edge); return c && placeOf(turned(stand(v), c)) }
/** The view in which a place lies under a point of the screen, without turning the top of the screen away: so the Earth stays under the finger and north stays up. */
export function hold(v: View, lens: Lens, p: Place, x: number, y: number): Place {
  const c = hit(v, lens, x, y, true)!, a = v.heading * RAD, cx = c[0] * Math.cos(a) + c[1] * Math.sin(a), cy = -c[0] * Math.sin(a) + c[1] * Math.cos(a), P = spot(p), A = Math.hypot(cy, c[2])
  const f = Math.atan2(c[2], cy), w = Math.acos(clamp(P[1] / (A || 1e-9), -1, 1)), one = (f - w) / RAD, two = (f + w) / RAD, near = (d: number) => Math.abs(wrap(d - v.lat))
  const lat = clamp(near(one) < near(two) ? one : two, -88, 88), z = -cy * Math.sin(lat * RAD) + c[2] * Math.cos(lat * RAD)
  return { lat, lon: wrap((Math.atan2(P[0], P[2]) - Math.atan2(cx, z)) / RAD - 90) }
}
