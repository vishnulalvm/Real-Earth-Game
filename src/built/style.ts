/** How houses look in each part of the world, as plain tables, and the words with which an AI changes them. Colours are sRGB. The server reads this file too, so nothing of the browser is in it. */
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
  /** Rails are 1.676 m apart, as in India. */
  broad?: boolean
}
export const kerala: Region = {
  name: 'kerala',
  walls: ['#f1ead9', '#ece0c2', '#f3f1ea', '#e6d3a4', '#dfe5dc', '#f0dcc6', '#d8e2e4', '#eedfd2', '#e9c9a8', '#cfdcc4', '#f4efe0', '#e3cfc4', '#d9d2c0', '#e8dfa9', '#c9d8dc', '#e7b99b'],
  tiles: ['#8a5340', '#935c45', '#7b4a3a', '#6d463a'], metal: ['#8f9a9e', '#7b4038', '#4d6a80', '#a4a9a6'], flat: '#a7a298', foot: '#7a6152', frame: '#5b3d2a', wood: '#4c3628',
  over: 0.7, steep: 0.52, porch: 0.75, tank: 0.6, rim: 0.75, shade: true, bars: true, tall: false, mansard: false, tower: 7, earth: '#8c7156', broad: true,
}
export const india: Region = { ...kerala, name: 'india', walls: ['#e6dcc6', '#dccaa8', '#ece7dc', '#d9bf97', '#d5d8cf', '#e3cdb8', '#cbd6da', '#e2d2c6', '#cfa987', '#c5cfba', '#e9e2d2', '#c9b3a6', '#cdc5b3', '#dcd09f', '#b9c8ce', '#b98a6c'], tiles: ['#84564a', '#8d6150', '#754c40', '#7c6154'], over: 0.4, steep: 0.42, porch: 0.3, tank: 0.7, rim: 0.9, earth: '#a07f5c' }
export const europe: Region = {
  name: 'europe',
  walls: ['#ddd3bf', '#d6cab2', '#e2dccd', '#cfc2a9', '#d8d3c8', '#e0d5c4', '#c9c0ae', '#d9cdb8', '#bfb29b', '#d3cbbb', '#e6e0d3', '#cbbca6', '#c4beb2', '#ddd0b4', '#cdc9c0', '#b58f78'],
  tiles: ['#5d646c', '#686f76', '#555b62', '#737a80'], metal: ['#8b9298', '#7f868b', '#989da0', '#767e85'], flat: '#96979a', foot: '#a89f8e', frame: '#e8e6e0', wood: '#5a5650',
  over: 0.12, steep: 0.75, porch: 0, tank: 0, rim: 0.35, shade: false, bars: false, tall: true, mansard: true, tower: 10, earth: '#9a8a70',
}
export const south: Region = { ...europe, name: 'south', tower: 9, tiles: ['#a8674a', '#b27354', '#98593f', '#a57a5f'], steep: 0.38, over: 0.3, mansard: false, walls: ['#eadfc8', '#e4d2b0', '#f0ebdf', '#dcc39a', '#e2ddd2', '#ead7c2', '#d8cdb8', '#e5d6c4', '#d1b08c', '#ddd6c4', '#f1ece0', '#d5bfa9', '#cec7b8', '#e6d5ad', '#d9d5cb', '#c98f6d'] }
export const north: Region = { ...europe, name: 'north', tower: 8, tiles: ['#5a5450', '#6b5a50', '#4c4a4a', '#7a5648'], steep: 0.85, over: 0.35, mansard: false, tall: false, walls: ['#c9bfae', '#a5715a', '#dcd8ce', '#98654f', '#cfcac0', '#d8cfc0', '#b7ada0', '#8f5e4b', '#c2b59f', '#d0cbc0', '#e2ded5', '#a87f69', '#bdb8ad', '#d6c9ae', '#c6c4bd', '#8a6552'] }
export const plain: Region = { ...europe, name: 'elsewhere', tower: 7, tiles: ['#74665c', '#6a6059', '#84705f', '#5f5b58'], steep: 0.45, over: 0.4, mansard: false, tall: false, rim: 0.5, tank: 0.1, walls: ['#d9d2c4', '#cfc5b2', '#e0dcd2', '#c8b99f', '#d2d0c9', '#dacfc0', '#c5c3bc', '#d5cabb', '#bda68c', '#c9cabd', '#e2ddd1', '#c0b0a1', '#bfbab0', '#d7cba9', '#c2c8ca', '#ab8d78'] }

/** The styles that the game has from the beginning, by the ids under which people make them better. The order is that of REGIONS in regions.ts. */
export const STYLES: { id: string; name: string; region: string; look: Region }[] = [
  { id: 'houses-kerala', name: 'Houses of Kerala', region: 'Kerala', look: kerala }, { id: 'houses-india', name: 'Houses of India', region: 'India, Sri Lanka, Nepal, Bangladesh', look: india },
  { id: 'houses-france', name: 'Houses of France', region: 'France and its neighbours', look: europe }, { id: 'houses-south-europe', name: 'Houses of southern Europe', region: 'Spain, Italy, Greece', look: south },
  { id: 'houses-north', name: 'Houses of the north', region: 'Northern Europe, North America', look: north }, { id: 'houses-elsewhere', name: 'Houses elsewhere', region: 'All other lands', look: plain },
]

/** `n` a number, `i` a whole one, `c` a colour, `b` yes or no, `l` a list of colours. */
export interface StyleWord { is: 'n' | 'i' | 'c' | 'b' | 'l'; key: keyof Region; from?: number; to?: number; say: string }
export const STYLE: Record<string, StyleWord> = {
  walls: { is: 'l', key: 'walls', to: 16, say: 'Up to 16 colours of painted walls, each house takes one of them. A colour that stands twice is twice as frequent.' },
  tile_roofs: { is: 'l', key: 'tiles', to: 4, say: 'Up to 4 colours of sloped roofs with tiles or slate.' },
  metal_roofs: { is: 'l', key: 'metal', to: 4, say: 'Up to 4 colours of roofs of sheet metal.' },
  flat_roof: { is: 'c', key: 'flat', say: 'Colour of level roofs.' },
  foot: { is: 'c', key: 'foot', say: 'The lowest part of the walls, where rain splashes.' },
  frames: { is: 'c', key: 'frame', say: 'Doors, window frames and shutters.' },
  wood: { is: 'c', key: 'wood', say: 'Beams and boards under the roof.' },
  roof_overhang: { is: 'n', key: 'over', from: 0, to: 1.6, say: 'Metres that a sloped roof hangs over the walls.' },
  roof_steepness: { is: 'n', key: 'steep', from: 0.1, to: 1.6, say: 'Metres up for one metre in: 0.3 is gentle, 1 is steep.' },
  porches: { is: 'n', key: 'porch', from: 0, to: 1, say: 'Share of the houses with a porch before the door, 0 to 1.' },
  water_tanks: { is: 'n', key: 'tank', from: 0, to: 1, say: 'Share of the flat roofs with a black water tank, 0 to 1.' },
  roof_wall: { is: 'n', key: 'rim', from: 0.1, to: 1.8, say: 'Metres, height of the low wall around a flat roof.' },
  sunshades: { is: 'b', key: 'shade', say: 'Concrete shades over the windows, as in India.' },
  window_bars: { is: 'b', key: 'bars', say: 'Iron bars before the windows.' },
  tall_windows: { is: 'b', key: 'tall', say: 'Tall windows with shutters, as in France and Italy.' },
  mansard: { is: 'b', key: 'mansard', say: 'High houses get a steep slate roof with windows in it, as in Paris.' },
  tower_floors: { is: 'i', key: 'tower', from: 4, to: 40, say: 'From so many floors on a house is a modern tower with glass.' },
  earth: { is: 'c', key: 'earth', say: 'Colour of the earth on unpaved roads and yards.' },
}
export type StyleRecipe = Record<string, string | number | boolean | string[]>
/** A style in the words of an AI: that is what it begins with. */
export const styleWords = (r: Region): StyleRecipe => Object.fromEntries(Object.entries(STYLE).map(([w, { key }]) => [w, structuredClone(r[key]) as string]))
export const styleOf = (id: string): StyleRecipe | null => { const s = STYLES.find((o) => o.id === id); return s ? styleWords(s.look) : null }
/** And back: the table for the drawing. What is not said stays as in `base`. */
export function lookOf(recipe: StyleRecipe, base: Region, name = base.name): Region {
  const out = { ...base, name } as Record<string, unknown>
  for (const [w, { key, is }] of Object.entries(STYLE)) { const v = recipe[w]; if (v === undefined) continue; const long = key === 'walls' ? 16 : 4; out[key] = is === 'l' ? Array.from({ length: long }, (_, k) => (v as string[])[k % (v as string[]).length]) : v }
  return out as unknown as Region
}
