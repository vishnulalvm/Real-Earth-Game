import { BLOCKS, type PlantData } from './data'

export interface Trunk { x: number; z: number; radius: number }
/** The trunks within `r` metres of a point of the square, for the physics. All in metres of the square. */
export function trunksNear(data: Pick<PlantData, 'side' | 'trunks' | 'trunkStarts'>, x: number, z: number, r: number): Trunk[] {
  const out: Trunk[] = [], w = data.side / BLOCKS, near = (v: number) => Math.min(BLOCKS - 1, Math.max(0, Math.floor(v / w)))
  for (let j = near(z - r); j <= near(z + r); j++) for (let i = near(x - r); i <= near(x + r); i++) for (let k = data.trunkStarts[j * BLOCKS + i]; k < data.trunkStarts[j * BLOCKS + i + 1]; k++) {
    const [a, b, radius] = data.trunks.subarray(k * 3, k * 3 + 3); if (Math.hypot(a - x, b - z) <= r + radius) out.push({ x: a, z: b, radius })
  }
  return out
}
