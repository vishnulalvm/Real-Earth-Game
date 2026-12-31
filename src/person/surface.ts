/** The roads as the feet and the wheels feel them: the same surface as in the picture, made in the worker, because it takes up to a tenth of a second for a town. */
import { SURFACE, type Pack } from '../data/pack'
import { surfaceIn } from '../built/lay'

/** The physics divides a square into so many parts along a side. */
export const PARTS = 8
export interface Surface { points: Float32Array; index: Uint32Array }
/** For each part, row by row from the north-west: the hard roads and those of earth. Metres from the corner of the square. */
export type RoadSurface = { hard: Surface; earth: Surface }[]
export function buildSurface(pack: Pack, side: number): { data: RoadSurface; transfer: Transferable[] } {
  const w = side / PARTS, data = Array.from({ length: PARTS * PARTS }, (_, k) => {
    // What reaches over the edge of the square belongs to the outermost parts.
    const i = k % PARTS, j = Math.floor(k / PARTS), x0 = i ? i * w : -1e5, z0 = j ? j * w : -1e5, x1 = i === PARTS - 1 ? 1e5 : (i + 1) * w, z1 = j === PARTS - 1 ? 1e5 : (j + 1) * w
    return { hard: surfaceIn(pack, side, x0, z0, x1, z1, (r) => r.surface !== SURFACE.earth), earth: surfaceIn(pack, side, x0, z0, x1, z1, (r) => r.surface === SURFACE.earth) }
  })
  return { data, transfer: data.flatMap((d) => [d.hard, d.earth].flatMap((s) => [s.points.buffer as ArrayBuffer, s.index.buffer as ArrayBuffer])) }
}
