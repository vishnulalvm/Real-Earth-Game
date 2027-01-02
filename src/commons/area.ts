/** Places on the map where something of the game belongs: a circle or a box, in degrees. The server reads this file too. */
export type Area = { lat: number; lon: number; km: number } | { south: number; north: number; west: number; east: number }
/** Kilometres of one degree of latitude. */
const DEGREE = 111.2
/** Longitudes go round the Earth: from a to b on the short way. */
const turn = (a: number, b: number) => ((((b - a) % 360) + 540) % 360) - 180

/** 1 inside, 0 outside. Near the edge it grows less and less, so that no straight line is seen in the land. */
export function within(a: Area, lat: number, lon: number): number {
  if ('km' in a) { const d = Math.hypot((lat - a.lat) * DEGREE, turn(a.lon, lon) * DEGREE * Math.cos((lat * Math.PI) / 180)); return Math.min(1, Math.max(0, (a.km - d) / Math.min(a.km * 0.12, 15))) }
  const wide = a.east > a.west ? a.east - a.west : a.east + 360 - a.west, x = (((lon - a.west) % 360) + 360) % 360, edge = Math.min((a.north - a.south) * 0.08, wide * 0.08, 0.15)
  return x > wide ? 0 : Math.min(1, Math.max(0, Math.min(lat - a.south, a.north - lat, x, wide - x) / edge))
}
export const withinAny = (list: Area[], lat: number, lon: number): number => list.reduce((m, a) => Math.max(m, within(a, lat, lon)), 0)
/** How large it is, in square kilometres: of two that hold a place the smaller one knows it better. */
export const sizeOf = (a: Area): number => ('km' in a ? Math.PI * a.km ** 2 : (a.north - a.south) * DEGREE * (a.east > a.west ? a.east - a.west : a.east + 360 - a.west) * DEGREE * Math.cos((((a.south + a.north) / 2) * Math.PI) / 180))
/** Is a place in it, or at most `km` away? */
export function near(a: Area, lat: number, lon: number, km: number): boolean {
  const cos = Math.max(0.05, Math.cos((lat * Math.PI) / 180)); if ('km' in a) return Math.hypot((lat - a.lat) * DEGREE, turn(a.lon, lon) * DEGREE * cos) < a.km + km
  const up = Math.max(a.south - lat, lat - a.north, 0) * DEGREE, wide = a.east > a.west ? a.east - a.west : a.east + 360 - a.west, x = (((lon - a.west) % 360) + 360) % 360, side = x <= wide ? 0 : Math.min(x - wide, 360 - x) * DEGREE * cos; return Math.hypot(up, side) < km
}
