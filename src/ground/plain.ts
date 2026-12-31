/** The dark plain with the lines of light, for the time before any land has come: the same material, so nobody sees when a real square takes its place. */
import { BufferAttribute, BufferGeometry, Group, Mesh, type Material } from 'three'
import type { Look } from '../world/parts'
import { groundMaterial } from './material'

export interface Plain { group: Group; /** Takes one square away, given by its north-west corner in metres near zero: the real one is there. */ take: (x: number, z: number) => void; dispose: () => void }
/** 3 x 3 squares around the square with this north-west corner. Its height is that of setMakingBase, whatever the squares have. */
export function makingPlain(look: Look, side: number, x = 0, z = 0): Plain {
  const g = new BufferGeometry(), n = 9, at: number[] = [], up: number[] = [], uv: number[] = [], index: number[] = []
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    at.push((i / (n - 1)) * side, 0, (j / (n - 1)) * side); up.push(0, 1, 0); uv.push(i / (n - 1), j / (n - 1))
    if (i < n - 1 && j < n - 1) { const k = j * n + i; index.push(k, k + n, k + 1, k + 1, k + n, k + n + 1) }
  }
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(up), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); g.setIndex(index)
  const material: Material = groundMaterial({ picture: null, cover: null, side, detail: 'middle' }, look), group = new Group()
  // the height comes from the shader, so three.js does not know where the plain is: it must not decide that it is out of sight
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const m = new Mesh(g, material); m.position.set(x + i * side, 0, z + j * side); m.frustumCulled = false; group.add(m) }
  return {
    group, dispose: () => { group.removeFromParent(); g.dispose(); material.dispose() },
    take: (px, pz) => { for (const m of group.children) if (Math.abs(m.position.x - px) < 1 && Math.abs(m.position.z - pz) < 1) m.visible = false },
  }
}
