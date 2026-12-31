/** The roads as the feet and the wheels feel them: the same triangles as in the picture, made in the worker, because it takes up to a tenth of a second for a town. */
import { SURFACE, type Pack } from '../data/pack'
import { layRoads } from '../built/lay'
import { SEVEN } from '../built/skin'

/** The physics divides a square into so many parts along a side. */
export const PARTS = 8
export interface Surface { points: Float32Array; index: Uint32Array }
/** For each part, row by row from the north-west: the hard roads and those of earth. Metres from the corner of the square. */
export type RoadSurface = { hard: Surface; earth: Surface }[]
export function buildSurface(pack: Pack, side: number): { data: RoadSurface; transfer: Transferable[] } {
  // What reaches over the edge of the square belongs to the outermost parts.
  const of = (v: number) => Math.min(PARTS - 1, Math.max(0, Math.floor((v / side) * PARTS))), parts = Array.from({ length: PARTS * PARTS }, () => [0, 1].map(() => ({ points: [] as number[], index: [] as number[] })))
  for (const { road, skin } of layRoads(pack, side).roads) {
    const { corners: c, index } = skin, earth = road.surface === SURFACE.earth ? 1 : 0
    // Its corners may be needed in more than one part.
    let last = -1, to = new Map<number, number>()
    for (let i = 0; i < skin.solid; i += 3) {
      const a = index[i] * SEVEN, b = index[i + 1] * SEVEN, d = index[i + 2] * SEVEN, k = of((c[a + 2] + c[b + 2] + c[d + 2]) / 3) * PARTS + of((c[a] + c[b] + c[d]) / 3), s = parts[k][earth]; if (k !== last) { last = k; to = new Map() }
      for (const q of [a, b, d]) { let n = to.get(q); if (n === undefined) { to.set(q, n = s.points.length / 3); s.points.push(c[q], c[q + 1], c[q + 2]) } s.index.push(n) }
    }
  }
  const data = parts.map(([hard, earth]) => ({ hard: { points: Float32Array.from(hard.points), index: Uint32Array.from(hard.index) }, earth: { points: Float32Array.from(earth.points), index: Uint32Array.from(earth.index) } }))
  return { data, transfer: data.flatMap((d) => [d.hard, d.earth].flatMap((s) => [s.points.buffer as ArrayBuffer, s.index.buffer as ArrayBuffer])) }
}
