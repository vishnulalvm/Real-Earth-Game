/** What the parts of the world promise each other. Change it only together with everybody who uses it. */
import type { Object3D, Color, Vector2, Vector3 } from 'three'
import type { Pack } from '../data/pack'
import type { Frame, Tile } from './geo'
import type { RoadSurface } from '../person/surface'

/** Numbers that all materials of the land share. Each is a uniform: put the very same object into the material, and it changes everywhere at once. */
export interface Look {
  /** Seconds, for things that move by themselves. */
  time: { value: number }
  /** Direction in which the wind blows (x east, y south), as long as its speed in metres a second. */
  wind: { value: Vector2 }
  /** 0 dry .. 1 wet ground, and 0 day .. 1 night. */
  wet: { value: number }
  night: { value: number }
  /** The height above the sea, in metres, at which snow lies half and half: 150 m lower there is none, 150 m higher everything is white. A very large number: no snow at all. */
  snow: { value: number }
  /** Direction to the sun (or moon at night), and the colour of the haze, into which all land goes over far away. */
  sun: { value: Vector3 }
  haze: { value: Color }
  /** Metres from the camera at which the haze begins and at which nothing else is seen. */
  hazeFrom: { value: number }
  hazeTo: { value: number }
  /** The farm: wild plants stay out of these two rectangles. Middle and direction of each, then their half sizes, in metres near zero. All zero: there is none. */
  bare: { value: number[] }
  /** The making of the land: the place it grows from, in metres near zero, and how far each layer has come, in metres from there. A very large number: it is all there. */
  from: { value: Vector2 }
  made: Record<Layer, { value: number }>
}
export type Layer = 'grid' | 'heights' | 'picture' | 'water' | 'roads' | 'houses' | 'plants'
export const LAYERS: Layer[] = ['grid', 'heights', 'picture', 'water', 'roads', 'houses', 'plants']
export const MADE = 1e6
export const NO_SNOW = 1e5

/**
 * One kind of thing on a near square: houses, roads, water, plants.
 * `build` runs in a worker and makes plain arrays out of the package. `draw` runs on the main thread, has to be quick, and makes no shapes of its own.
 * Places in the result are metres from the north-west corner of the square, y is the true height: whoever draws sets the position of the square.
 */
export interface Maker<Data> {
  build: (pack: Pack, side: number) => { data: Data; transfer: Transferable[] }
  draw: (data: Data, look: Look) => Drawn
}
export interface Drawn {
  /** 16 blocks, row by row from the north-west, 4 along a side. Null where there is nothing. Each has right bounds, so that what the camera does not see is not drawn. */
  blocks: (Object3D | null)[]
  /** What is drawn in place of the blocks when the whole square is far from the camera. Null: nothing, for something else shows it. Not said: the blocks stay. Only handhelds do this. */
  plain?: Object3D | null
  /** 0..1: the block grows out of the ground when it comes while walking. Every Drawn has its own. */
  born: { value: number }
  /** Called in each frame with the place of the camera in metres of the square, when something depends on it. */
  update?: (camera: Vector3) => void
  /** The trunks within `r` metres of a point, all in metres of the square. For the physics. */
  trunks?: (x: number, z: number, r: number) => Trunk[]
  dispose: () => void
}
export interface Trunk { x: number; z: number; radius: number }

/** A near square that is there: with physics, walls and everything. */
export interface Piece { tile: Tile; version: number; pack: Pack; /** Its north-west corner, in metres near zero. */ x: number; z: number }

/** The land, as the person, the jeep and the camera see it. */
export interface Ground {
  frame: Frame
  /** Metres at a point near zero, on the triangles that are drawn. Null where no land is yet. */
  height: (x: number, z: number) => number | null
  /** The near squares that are there now. */
  pieces: () => Piece[]
  /** Called when near squares came or went. Returns a function that ends it. */
  onPieces: (call: () => void) => () => void
  /** The trunks of the trees within `r` metres, in metres near zero. Not there on grounds without trees. */
  trunks?: (x: number, z: number, r: number) => Trunk[]
  /** The finished surface of the roads of a near square, for the physics. Null as long as it is not made. */
  roads?: (piece: Piece) => RoadSurface | null
  /** What houses and bridges have that can be bumped into, besides the walls: see src/built/solid.ts. Null as long as it is not made. */
  solids?: (piece: Piece) => Float32Array[] | null
  /** Called when the zero point moved: add these metres to every place you keep. */
  onShift: (call: (x: number, z: number) => void) => () => void
}
