/** How the ground looks. One material for each square, since each has its own picture. */
import { MeshLambertMaterial, type Material, type Texture } from 'three'
import type { Look } from '../world/parts'

export interface GroundSkin {
  /** The satellite picture of the square, row 0 in the north. Null: plain ground. */
  picture: Texture | null
  /** What covers the ground: one number of COVER for each cell, red channel, row 0 in the north. Null for land far away. */
  cover: Texture | null
  /** Width of what the material lies on, in metres. uv 0,0 is its north-west corner, 1,1 its south-east corner. */
  side: number
  detail: 'near' | 'middle' | 'far'
}
export function groundMaterial(skin: GroundSkin, _look: Look): Material {
  return new MeshLambertMaterial({ map: skin.picture, color: skin.picture ? '#ffffff' : '#6f7657' })
}
