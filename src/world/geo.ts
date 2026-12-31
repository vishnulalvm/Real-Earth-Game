/** Places on the Earth, map tiles, and metres near zero. x = east, y = up, z = south. Pure functions. */
export const ZOOM = 15
/** The length of the equator. */
export const EQUATOR = 40_075_016.686
const RAD = Math.PI / 180

export interface Place { lat: number; lon: number }
/** A square of land is a map tile of zoom 15: x to the east, y to the south. */
export interface Tile { x: number; y: number }

/** Where a place lies among the tiles, with the part behind the comma. */
export function tileAt({ lat, lon }: Place, zoom = ZOOM): Tile {
  const n = 2 ** zoom
  return { x: ((lon + 180) / 360) * n, y: ((1 - Math.asinh(Math.tan(lat * RAD)) / Math.PI) / 2) * n }
}
export const tileOf = (p: Place, zoom = ZOOM): Tile => { const t = tileAt(p, zoom); return { x: Math.floor(t.x), y: Math.floor(t.y) } }
export function placeAt({ x, y }: Tile, zoom = ZOOM): Place {
  const n = 2 ** zoom
  return { lat: Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n))) / RAD, lon: (x / n) * 360 - 180 }
}

/**
 * How places become metres in one visit. Zero is the north-west corner of the tile `zero`. `side` is the width of every square in metres:
 * it is fixed at the place of landing, so that squares always meet. When the person walks far, `zero` moves by whole tiles and `side` stays.
 */
export interface Frame { zero: Tile; side: number }
export const frameAt = (p: Place): Frame => ({ zero: tileOf(p), side: (EQUATOR / 2 ** ZOOM) * Math.cos(p.lat * RAD) })
export function toMetres(f: Frame, p: Place): { x: number; z: number } {
  const t = tileAt(p)
  return { x: (t.x - f.zero.x) * f.side, z: (t.y - f.zero.y) * f.side }
}
export const toPlace = (f: Frame, x: number, z: number): Place => placeAt({ x: f.zero.x + x / f.side, y: f.zero.y + z / f.side })
/** The square under a point. */
export const squareAt = (f: Frame, x: number, z: number): Tile => ({ x: f.zero.x + Math.floor(x / f.side), y: f.zero.y + Math.floor(z / f.side) })
/** The north-west corner of a square, in metres near zero. */
export const cornerOf = (f: Frame, t: Tile): { x: number; z: number } => ({ x: (t.x - f.zero.x) * f.side, z: (t.y - f.zero.y) * f.side })

/** "10.089,77.06" from the part of the address behind #at=. That part never leaves the browser. */
export function placeFrom(hash: string): Place | null {
  const m = /[#&]at=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/.exec(hash)
  if (!m) return null
  const [lat, lon] = [Number(m[1]), Number(m[2])]
  return Math.abs(lat) <= 85 && Math.abs(lon) <= 180 ? { lat, lon } : null
}
