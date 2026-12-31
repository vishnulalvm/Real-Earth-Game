// The public raw data of one square, as blocks for the baker: see INTO THE BAKER in contract.txt.
import { gunzipSync } from 'node:zlib'
import { block } from './baker.mjs'
import { Z, isTile } from './places.mjs'

/// Map tiles come packed sometimes. A tile larger than this is a mistake.
const plain = b => b?.[0] === 0x1f && b[1] === 0x8b ? gunzipSync(b, { maxOutputLength: 8 << 20 }) : b

/// `lost` is called for everything that a service refused, and gives null. Without the heights of the square itself there is no land.
export async function publicBlocks(root, x, y, sources, lost = () => null) {
  const near = [], maps = [], u = x >> 1, v = y >> 1; for (let b = 0; b < 3; b++) for (let a = 0; a < 3; a++) near.push([a, b])
  // A map tile holds four squares. The roads of all eight neighbours form the edge of this square, so the three tiles next to its corner come too.
  for (const b of [1, y & 1 ? 2 : 0]) for (const a of [1, x & 1 ? 2 : 0]) if (isTile(u + a - 1, v + b - 1, 14)) maps.push([a, b])
  const [tiles, pic, map] = await Promise.all([
    Promise.all(near.map(([a, b]) => isTile(x + a - 1, y + b - 1) ? sources.heights.read(root, Z, x + a - 1, y + b - 1).catch(e => { if (a === 1 && b === 1) throw e; return lost() }) : null)),
    sources.picture.read(root, 14, u, v).catch(lost), Promise.all(maps.map(([a, b]) => sources.map.read(root, 14, u + a - 1, v + b - 1).then(plain).catch(lost)))])
  if (!tiles[4]) throw Object.assign(Error('there are no heights for this place'), { status: 404 })
  return [...near.flatMap(([a, b], i) => tiles[i] ? [block(`H${a}${b} `, tiles[i])] : []), ...pic ? [block('PIC ', pic)] : [], ...maps.flatMap(([a, b], i) => map[i] ? [block(a === 1 && b === 1 ? 'MAP ' : `M${a}${b} `, map[i])] : [])]
}
