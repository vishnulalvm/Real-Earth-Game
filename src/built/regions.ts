/** Which style the houses of a place have: the tables are in style.ts, the places are rough boxes. */
import { within, type Area } from '../commons/area'
import { HOUSE, type House } from '../data/pack'
import { placeAt } from '../world/geo'
import { europe, india, kerala, north, plain, south, STYLES, type Region } from './style'
export type { Region }

/** South, north, west, east. The first box that holds the place counts. */
const BOXES: [number, number, number, number, Region][] = [
  [8.1, 12.85, 74.8, 77.35, kerala], [5.5, 36, 66, 97.4, india],
  [35, 43.8, -10, 30, south], [43.8, 45.5, 7, 20, south], [42, 51.2, -5, 8, europe], [36, 72, -11, 45, north],
  [24, 72, -170, -50, north],
]
/** By number. Behind the first six come the styles that people added: taken.ts puts them there. */
export const REGIONS: Region[] = STYLES.map((s) => s.look)
/** Where the added ones are, the smallest place first. */
export const ADDED: { at: number; place: Area }[] = []
/** Without the added ones: what an added style takes its other words from. */
export const builtAt = (lat: number, lon: number): number => { const b = BOXES.find(([s, n, w, e]) => lat >= s && lat <= n && lon >= w && lon <= e); return STYLES.findIndex((s) => s.look === (b ? b[4] : plain)) }
export function regionAt(lat: number, lon: number): number { const own = ADDED.find((a) => within(a.place, lat, lon) > 0); return own ? own.at : builtAt(lat, lon) }
export const regionOf = (tile: { x: number; y: number }): number => { const p = placeAt({ x: tile.x + 0.5, y: tile.y + 0.5 }); return regionAt(p.lat, p.lon) }
/** The package takes large towers for halls, so those count as well when they are high enough. */
export const isTower = (h: House, region: number): boolean => h.kind !== HOUSE.religious && h.floors >= REGIONS[region].tower + (h.kind > HOUSE.religious ? 3 : 0)
