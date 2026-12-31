/** How houses look in each part of the world: one table for each region, found by rough boxes. Colours are sRGB. */
import { HOUSE, type House } from '../data/pack'
import { placeAt } from '../world/geo'

export interface Region {
  name: string
  /** Paint of the walls. A house has a colour from 0 to 15. */
  walls: string[]
  /** Colours of sloped roofs, of sheet metal, and of level ones. */
  tiles: string[]; metal: string[]; flat: string
  /** Foot of the walls, frames of windows and doors, wood under the roof. */
  foot: string; frame: string; wood: string
  /** Metres that a sloped roof hangs over, and how steep it is (metres up for one metre in). */
  over: number; steep: number
  /** Share of houses with a porch, with a tank on a flat roof, and height of the wall around it. */
  porch: number; tank: number; rim: number
  /** Sunshades over the windows; bars before them; tall windows with shutters; steep slate with windows below a flat top. */
  shade: boolean; bars: boolean; tall: boolean; mansard: boolean
  /** From so many floors on a house is a tower with glass on every floor. Old stone houses in Europe are high as well. */
  tower: number
  /** Earth on roads and paths. */
  earth: string
}
const kerala: Region = {
  name: 'kerala',
  walls: ['#f1ead9', '#ece0c2', '#f3f1ea', '#e6d3a4', '#dfe5dc', '#f0dcc6', '#d8e2e4', '#eedfd2', '#e9c9a8', '#cfdcc4', '#f4efe0', '#e3cfc4', '#d9d2c0', '#e8dfa9', '#c9d8dc', '#e7b99b'],
  tiles: ['#8a5340', '#935c45', '#7b4a3a', '#6d463a'], metal: ['#8f9a9e', '#7b4038', '#4d6a80', '#a4a9a6'], flat: '#a7a298', foot: '#7a6152', frame: '#5b3d2a', wood: '#4c3628',
  over: 0.7, steep: 0.52, porch: 0.75, tank: 0.6, rim: 0.75, shade: true, bars: true, tall: false, mansard: false, tower: 7, earth: '#8c7156',
}
const india: Region = { ...kerala, name: 'india', walls: ['#e6dcc6', '#dccaa8', '#ece7dc', '#d9bf97', '#d5d8cf', '#e3cdb8', '#cbd6da', '#e2d2c6', '#cfa987', '#c5cfba', '#e9e2d2', '#c9b3a6', '#cdc5b3', '#dcd09f', '#b9c8ce', '#b98a6c'], tiles: ['#84564a', '#8d6150', '#754c40', '#7c6154'], over: 0.4, steep: 0.42, porch: 0.3, tank: 0.7, rim: 0.9, earth: '#a07f5c' }
const europe: Region = {
  name: 'europe',
  walls: ['#ddd3bf', '#d6cab2', '#e2dccd', '#cfc2a9', '#d8d3c8', '#e0d5c4', '#c9c0ae', '#d9cdb8', '#bfb29b', '#d3cbbb', '#e6e0d3', '#cbbca6', '#c4beb2', '#ddd0b4', '#cdc9c0', '#b58f78'],
  tiles: ['#5d646c', '#686f76', '#555b62', '#737a80'], metal: ['#8b9298', '#7f868b', '#989da0', '#767e85'], flat: '#96979a', foot: '#a89f8e', frame: '#e8e6e0', wood: '#5a5650',
  over: 0.12, steep: 0.75, porch: 0, tank: 0, rim: 0.35, shade: false, bars: false, tall: true, mansard: true, tower: 10, earth: '#9a8a70',
}
const south: Region = { ...europe, name: 'south', tower: 9, tiles: ['#a8674a', '#b27354', '#98593f', '#a57a5f'], steep: 0.38, over: 0.3, mansard: false, walls: ['#eadfc8', '#e4d2b0', '#f0ebdf', '#dcc39a', '#e2ddd2', '#ead7c2', '#d8cdb8', '#e5d6c4', '#d1b08c', '#ddd6c4', '#f1ece0', '#d5bfa9', '#cec7b8', '#e6d5ad', '#d9d5cb', '#c98f6d'] }
const north: Region = { ...europe, name: 'north', tower: 8, tiles: ['#5a5450', '#6b5a50', '#4c4a4a', '#7a5648'], steep: 0.85, over: 0.35, mansard: false, tall: false, walls: ['#c9bfae', '#a5715a', '#dcd8ce', '#98654f', '#cfcac0', '#d8cfc0', '#b7ada0', '#8f5e4b', '#c2b59f', '#d0cbc0', '#e2ded5', '#a87f69', '#bdb8ad', '#d6c9ae', '#c6c4bd', '#8a6552'] }
const plain: Region = { ...europe, name: 'elsewhere', tower: 7, tiles: ['#74665c', '#6a6059', '#84705f', '#5f5b58'], steep: 0.45, over: 0.4, mansard: false, tall: false, rim: 0.5, tank: 0.1, walls: ['#d9d2c4', '#cfc5b2', '#e0dcd2', '#c8b99f', '#d2d0c9', '#dacfc0', '#c5c3bc', '#d5cabb', '#bda68c', '#c9cabd', '#e2ddd1', '#c0b0a1', '#bfbab0', '#d7cba9', '#c2c8ca', '#ab8d78'] }

/** South, north, west, east. The first box that holds the place counts. */
const BOXES: [number, number, number, number, Region][] = [
  [8.1, 12.85, 74.8, 77.35, kerala], [5.5, 36, 66, 97.4, india],
  [35, 43.8, -10, 30, south], [43.8, 45.5, 7, 20, south], [42, 51.2, -5, 8, europe], [36, 72, -11, 45, north],
  [24, 72, -170, -50, north],
]
export const REGIONS = [kerala, india, europe, south, north, plain]
export function regionAt(lat: number, lon: number): number { const b = BOXES.find(([s, n, w, e]) => lat >= s && lat <= n && lon >= w && lon <= e); return REGIONS.indexOf(b ? b[4] : plain) }
export const regionOf = (tile: { x: number; y: number }): number => { const p = placeAt({ x: tile.x + 0.5, y: tile.y + 0.5 }); return regionAt(p.lat, p.lon) }
/** The package takes large towers for halls, so those count as well when they are high enough. */
export const isTower = (h: House, region: number): boolean => h.kind !== HOUSE.religious && h.floors >= REGIONS[region].tower + (h.kind > HOUSE.religious ? 3 : 0)
