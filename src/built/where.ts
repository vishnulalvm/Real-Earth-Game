/** Where one stands on the land, and what it is called there. Pure calculation. */
import { ROAD, type Road } from '../data/pack'
import { toPlace, type Frame } from '../world/geo'
import type { Piece } from '../world/parts'

/** Countries that drive on the left, as rough boxes: south, north, west, east. */
const LEFT: [number, number, number, number][] = [
  [5.5, 37, 61, 92.6], [22, 29.5, 88, 97.3], // Pakistan, India, Nepal, Bhutan, Bangladesh, Sri Lanka
  [49.9, 61, -11, 0.4], [50.7, 61, 0.4, 1.5], [51.5, 53.2, 1.4, 1.9], [35.7, 36.1, 14.1, 14.6], [34.5, 35.8, 32.2, 34.7], // Great Britain, Ireland, Malta, Cyprus
  [30, 46, 129, 146.5], [24, 30, 122.9, 131.4], [22.1, 22.56, 113.8, 114.5], // Japan, Hong Kong
  [5.6, 20.5, 97.3, 105.7], [-11, 7.5, 95, 141.1], [-12, -0.5, 141, 156], // Thailand, Malaysia, Singapore, Indonesia, Papua
  [-44, -10, 112, 154], [-48, -34, 166, 179], [-20, -16, 176, 180], // Australia, New Zealand, Fiji
  [-35, -17, 11.5, 41], [-18, -8.2, 22, 41], [-12, 4.6, 29.6, 42], // the south and the east of Africa
  [17.6, 18.6, -78.5, -76], [20.9, 27.3, -79.5, -72.7], [9.9, 13.4, -61.95, -59.4], [0.9, 8.6, -61.4, -54], // Jamaica, Bahamas, Trinidad and Barbados, Guyana and Suriname
]
export const drivesLeft = (lat: number, lon: number): boolean => LEFT.some(([s, n, w, e]) => lat >= s && lat <= n && lon >= w && lon <= e)

interface Near { road: Road; piece: Piece; i: number; t: number; x: number; z: number; far: number }
/** The nearest point of each road that is wanted, on all pieces. */
function* nearest(pieces: Piece[], side: number, x: number, z: number, reach: number, wanted: (r: Road) => boolean): Generator<Near> {
  for (const piece of pieces) {
    if (x < piece.x - reach || z < piece.z - reach || x > piece.x + side + reach || z > piece.z + side + reach) continue
    const lx = (x - piece.x) / side, lz = (z - piece.z) / side
    for (const road of piece.pack.roads()) {
      if (!wanted(road)) continue
      const p = road.points; let best = Infinity, at = 0, t = 0
      for (let i = 0; i + 5 < p.length; i += 3) { const dx = p[i + 3] - p[i], dz = p[i + 5] - p[i + 2], u = Math.min(1, Math.max(0, ((lx - p[i]) * dx + (lz - p[i + 2]) * dz) / (dx * dx + dz * dz || 1))), d = (p[i] + dx * u - lx) ** 2 + (p[i + 2] + dz * u - lz) ** 2; if (d < best) { best = d; at = i; t = u } }
      const far = Math.sqrt(best) * side; if (far <= reach) yield { road, piece, i: at, t, x: piece.x + (p[at] + (p[at + 3] - p[at]) * t) * side, z: piece.z + (p[at + 2] + (p[at + 5] - p[at + 2]) * t) * side, far }
    }
  }
}

/**
 * The best place to stand near a point: at the edge of the nearest road that one can walk on, on the side where people drive, looking along it to where one sees more.
 * Streets within 150 m are better than a path or a highway next door. The heading is in radians, 0 north, clockwise. Null: no road here.
 */
export function standOnRoad(pieces: Piece[], frame: Frame, x: number, z: number): { x: number; z: number; heading: number } | null {
  const side = frame.side; let best: Near | null = null, least = Infinity
  for (const n of nearest(pieces, side, x, z, side * 3, (r) => r.kind !== ROAD.rail && !r.bridge && r.points.length >= 6)) {
    const good = n.road.kind >= ROAD.primary && n.road.kind <= ROAD.service && n.far < 150, bad = good ? 0 : 150 + (n.road.kind === ROAD.trunk ? 60 : 0)
    if (n.far + bad < least) { least = n.far + bad; best = n }
  }
  if (!best) return null
  const { road, i, t } = best, p = road.points, dx = (p[i + 3] - p[i]) * side, dz = (p[i + 5] - p[i + 2]) * side, l = Math.hypot(dx, dz) || 1, gx = dx / l, gz = dz / l
  /** How far one sees along the road before it turns away, goes over a hill, or ends. */
  const view = (g: number) => {
    let far = 0; const x0 = p[i] * side + dx * t, z0 = p[i + 2] * side + dz * t, y0 = p[i + 1] + (p[i + 4] - p[i + 1]) * t + 1.6
    for (let k = g > 0 ? i + 3 : i; k >= 0 && k < p.length; k += 3 * g) { const ax = p[k] * side - x0, az = p[k + 2] * side - z0, ahead = (ax * gx + az * gz) * g, beside = Math.abs(ax * gz - az * gx); if (beside > road.width / 2 + 4 + ahead * 0.06 || p[k + 1] > y0 + ahead * 0.12 + 1) break; far = Math.max(far, ahead) }
    return far
  }
  const way = view(1) >= view(-1) ? 1 : -1, hx = gx * way, hz = gz * way, here = toPlace(frame, best.x, best.z), left = drivesLeft(here.lat, here.lon) ? 1 : -1
  // Left of the way one looks is (hz, -hx).
  const off = Math.max(0, road.width / 2 - (road.width > 5 ? 0.9 : 0.6)) * left
  return { x: best.x + hz * off, z: best.z - hx * off, heading: Math.atan2(hx, -hz) }
}

/** The name of the road under one's feet, or else of the place around. Null: it has none. */
export function nameAt(pieces: Piece[], frame: Frame, x: number, z: number): string | null {
  let name: string | null = null, least = Infinity
  for (const n of nearest(pieces, frame.side, x, z, 30, (r) => r.name !== '')) { const over = n.far - n.road.width / 2; if (over < 6 && over < least) { least = over; name = n.road.name } }
  if (name) return name
  least = 700
  for (const p of pieces) { if (x < p.x - least || z < p.z - least || x > p.x + frame.side + least || z > p.z + frame.side + least) continue; for (const n of p.pack.names()) { if (n.kind !== 0) continue; const d = Math.hypot(p.x + n.x * frame.side - x, p.z + n.z * frame.side - z); if (d < least) { least = d; name = n.text } } }
  return name
}
