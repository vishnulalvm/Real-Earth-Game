// The blocks that a gift becomes for the baker: CHGT, CPIC and CMAP of contract.txt.
import { open, readFile } from 'node:fs/promises'
import { block } from '../baker.mjs'
import { boundsOf } from '../places.mjs'

/// `g.id` is the number of the gift: the baker says it when it has to leave the gift out.
const head = (tag, g, weight, more) => { const b = Buffer.alloc(tag === 'CHGT' ? 48 : 40); [g.west, g.south, g.east, g.north].forEach((v, i) => b.writeDoubleLE(v, i * 8)); if (tag === 'CHGT') { b.writeUInt32LE(g.w, 32); b.writeUInt32LE(g.h, 36); b.writeFloatLE(weight, 40); b.writeUInt32LE(g.id ?? 0, 44) } else { b.writeFloatLE(weight, 32); b.writeUInt32LE(g.id ?? 0, 36) } return block(tag, Buffer.concat([b, ...more])) }

/// Rows and columns that one square needs: itself and one whole square around, but at least 750 m, so that neighbours see the same where they meet. Far in the north squares are small. Null when nothing is there.
export function cut(g, x, y) {
  const here = boundsOf(x, y), n = Math.max(1, Math.ceil(750 / ((here.north - here.south) * 111320))), a = boundsOf(x - n, y - n), b = boundsOf(x + n, y + n), dx = (g.east - g.west) / g.w, dy = (g.north - g.south) / g.h, c0 = Math.max(0, Math.floor((a.west - g.west) / dx) - 1), c1 = Math.min(g.w, Math.ceil((b.east - g.west) / dx) + 1), r0 = Math.max(0, Math.floor((g.north - a.north) / dy) - 1), r1 = Math.min(g.h, Math.ceil((g.north - b.south) / dy) + 1)
  if (c1 <= c0 || r1 <= r0) return null
  // A whole edge keeps its own number: calculated again it could differ in the last digit.
  return { c0, c1, r0, r1, west: c0 ? g.west + c0 * dx : g.west, east: c1 < g.w ? g.west + c1 * dx : g.east, north: r0 ? g.north - r0 * dy : g.north, south: r1 < g.h ? g.north - r1 * dy : g.south, w: c1 - c0, h: r1 - r0 }
}
/// `rows(from, to)` gives the bytes of whole rows. Only what is needed is read: a whole degree has 50 MB.
export async function heightBlock(g, weight, x, y, rows) {
  const c = cut(g, x, y); if (!c) return null; c.id = g.id; const raw = await rows(c.r0, c.r1); if (c.w === g.w) return head('CHGT', c, weight, [raw])
  return head('CHGT', c, weight, Array.from({ length: c.h }, (_, i) => raw.subarray((i * g.w + c.c0) * 4, (i * g.w + c.c1) * 4)))
}
export const fromFile = (file, g) => async (from, to) => { const f = await open(file), b = Buffer.alloc((to - from) * g.w * 4); try { const { bytesRead } = await f.read(b, 0, b.length, from * g.w * 4); if (bytesRead !== b.length) throw Error('a gift on the disk is too short'); return b } finally { await f.close() } }
export const pictureBlock = async (g, weight, file) => head('CPIC', g, weight, [typeof file === 'string' ? await readFile(file) : file])
/// `list` is the text of the things of one square, already cleaned: features of GeoJSON with commas between them.
export const mapBlock = (weight, list, id = 0) => block('CMAP', Buffer.from(`{"gift":${id},"type":"FeatureCollection","weight":${weight},"features":[${list}]}`))
