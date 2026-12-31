/** What the worker hands over: only plain arrays. Places are metres of the square, y is the true height. All lists are sorted by block. */
export const BLOCKS = 4
/** Many of the same kind: block b has the numbers starts[b] .. starts[b + 1]. */
export interface Rows {
  starts: Uint32Array
  /** x, y, z, size for each. */
  place: Float32Array
  /** turn, colour from cool to warm, light, width (for tea: slope along the row), each 0..255. */
  more: Uint8Array
}
export interface PlantData {
  side: number
  plants: Rows & { /** Number in FORMS. */ form: Uint8Array }
  /** How many plants of each block are taller than a bush: they stand first in the block, so far away the others can be left out. */
  tall: Uint32Array
  tea: Rows
  /** Plots of rice with their earth walls, one carpet for each block. `field`: red, green, blue, water. `lift`: how high the plants stand there, in metres * 127. Both and `normal` have four numbers a point, for the graphics card. */
  fields: ({ position: Float32Array; normal: Int8Array; field: Uint8Array; lift: Uint8Array; index: Uint32Array } | null)[]
  /** x, z, radius of every trunk that stops a person, sorted by block, and where each block starts. */
  trunks: Float32Array
  trunkStarts: Uint32Array
  /** Lowest and highest point of each block. */
  high: Float32Array
}
