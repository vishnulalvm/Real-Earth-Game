/**
 * Each square brings its own picture and its own cells, cut off at its edge. Drawn side by side one would see the cut: half a point of the picture (5 m) or half a cell (9 m) on each side
 * belongs to nobody. So two squares that meet get the same outermost row: of the picture the middle of both, of the cover that of the north or west one. Pure, so it can be tested.
 */
export interface Sheet { width: number; height: number; /** Numbers for each point. */ each: number; data: Uint8Array }
export type Edge = 'north' | 'east' | 'south' | 'west'
export const EDGES: Edge[] = ['north', 'east', 'south', 'west']
export const across: Record<Edge, Edge> = { north: 'south', south: 'north', east: 'west', west: 'east' }

/** Where point k of an edge lies in the list. */
function at(s: Sheet, edge: Edge, k: number): number {
  const x = edge === 'west' ? 0 : edge === 'east' ? s.width - 1 : k, y = edge === 'north' ? 0 : edge === 'south' ? s.height - 1 : k
  return (y * s.width + x) * s.each
}
/** The sheet with its outermost rows made equal to those of its neighbours. All are the untouched ones, so doing it again gives the same. */
export function meet(own: Sheet, beside: Partial<Record<Edge, Sheet | null>>, how: 'mean' | 'pick'): Uint8Array {
  const out = own.data.slice()
  for (const edge of EDGES) {
    const other = beside[edge]; if (!other || other.each !== own.each) continue
    const up = edge === 'north' || edge === 'south', n = up ? own.width : own.height, m = up ? other.width : other.height
    for (let k = 0; k < n; k++) {
      const a = at(own, edge, k), b = at(other, across[edge], Math.min(m - 1, Math.floor(((k + 0.5) * m) / n)))
      for (let c = 0; c < own.each; c++) {
        if (how === 'mean') out[a + c] = (own.data[a + c] + other.data[b + c] + 1) >> 1
        else if (edge === 'north' || edge === 'west') out[a + c] = other.data[b + c]
      }
    }
  }
  return out
}
