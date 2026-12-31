/** Where the sun and the moon stand. Good to about 0.1 degree for the sun, which is less than its own width. The Earth of the home page and the sky on the ground both use this. */
import type { Place } from '../world/geo'
const RAD = Math.PI / 180, turn = (d: number) => ((d % 360) + 360) % 360

const days = (at: Date) => at.getTime() / 864e5 - 10957.5
/** Right ascension and declination in degrees. */
function sunInSky(at: Date): { ra: number; dec: number } {
  const d = days(at), g = turn(357.529 + 0.98560028 * d) * RAD, q = turn(280.459 + 0.98564736 * d)
  const l = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD, e = (23.439 - 0.00000036 * d) * RAD
  return { ra: Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)) / RAD, dec: Math.asin(Math.sin(e) * Math.sin(l)) / RAD }
}
const sidereal = (at: Date) => turn(280.46061837 + 360.98564736629 * days(at))
/** The place on the Earth over which the sun stands. */
export function sunOver(at: Date): Place { const { ra, dec } = sunInSky(at); return { lat: dec, lon: turn(ra - sidereal(at) + 180) - 180 } }

/** The direction to the sun from a place: x east, y up, z south, of length 1. */
export function sunFrom(p: Place, at: Date): { x: number; y: number; z: number } {
  const s = sunOver(at), h = (s.lon - p.lon) * RAD, d = s.lat * RAD, a = p.lat * RAD
  return { x: Math.cos(d) * Math.sin(h), y: Math.sin(a) * Math.sin(d) + Math.cos(a) * Math.cos(d) * Math.cos(h), z: Math.sin(a) * Math.cos(d) * Math.cos(h) - Math.cos(a) * Math.sin(d) }
}
