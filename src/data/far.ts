/** Land far away: tiles of heights and pictures, zoom 2 to 12, as our server passes them on. Works in a worker and on the main thread. */
import { ask } from './squares'

const SIZE = 256
/** The satellite picture of 2016 is dark. The baker makes the squares brighter with this curve, so the same one makes far land fit to near land. */
export const BRIGHTER = Uint8Array.from({ length: 256 }, (_, v) => Math.round((1 - (1 - v / 255) ** 1.75) * 255))
const round = (x: number, z: number) => { const n = 2 ** z; return ((x % n) + n) % n }

/** The points of a picture exactly as they are in the file: the browser may not adapt their colours, for in the heights each one is a number. */
async function points(bytes: ArrayBuffer): Promise<Uint8ClampedArray> {
  const image = await createImageBitmap(new Blob([bytes]), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
  const canvas = new OffscreenCanvas(SIZE, SIZE), pen = canvas.getContext('2d', { willReadFrequently: true })!
  pen.drawImage(image, 0, 0, SIZE, SIZE); image.close()
  return pen.getImageData(0, 0, SIZE, SIZE).data
}
/** Metres, 256 x 256, row by row from the north. Each belongs to the middle of its point. */
export async function farHeights(server: string, z: number, x: number, y: number, signal?: AbortSignal): Promise<Float32Array> {
  const p = await points((await ask(`${server}/api/far/heights/${z}/${round(x, z)}/${y}`, signal)).body), out = new Float32Array(SIZE * SIZE)
  for (let i = 0; i < out.length; i++) { const h = p[i * 4] * 256 + p[i * 4 + 1] + p[i * 4 + 2] / 256 - 32768; out[i] = h > -12_000 && h < 9000 ? h : 0 }
  return out
}
/** RGBA, 256 x 256, as bright as the squares. */
export async function farPicture(server: string, z: number, x: number, y: number, signal?: AbortSignal): Promise<Uint8Array> {
  const p = await points((await ask(`${server}/api/far/picture/${z}/${round(x, z)}/${y}`, signal)).body), out = new Uint8Array(p.length)
  for (let i = 0; i < p.length; i += 4) { out[i] = BRIGHTER[p[i]]; out[i + 1] = BRIGHTER[p[i + 1]]; out[i + 2] = BRIGHTER[p[i + 2]]; out[i + 3] = 255 }
  return out
}
/** Tiles of heights that were read lately: neighbours need each other's points, so each is asked for up to four times. */
export function heightTiles(server: string, z: number, most = 24) {
  const all = new Map<string, Promise<Float32Array | null>>()
  return (x: number, y: number): Promise<Float32Array | null> => {
    if (y < 0 || y >= 2 ** z) return Promise.resolve(null)
    const key = `${round(x, z)}/${y}`, old = all.get(key); all.delete(key)
    const it = old ?? farHeights(server, z, x, y); all.set(key, it); if (!old) it.catch(() => all.delete(key))
    if (all.size > most) all.delete(all.keys().next().value!)
    return it
  }
}
/**
 * Metres at the corner between four points, counted over the whole Earth: the mean of the four. So neighbours have the same heights on their edge. Between corners the height goes evenly from one to the next.
 * `own` is the tile that must be there; where another one is missing, its nearest points stand in.
 */
export function heightsAround(tiles: Map<string, Float32Array | null>, own: { x: number; y: number }): (px: number, py: number) => number {
  const at = (px: number, py: number): number => {
    let tx = Math.floor(px / SIZE), ty = Math.floor(py / SIZE), t = tiles.get(`${tx}/${ty}`)
    if (!t) { px = Math.min(Math.max(px, own.x * SIZE), own.x * SIZE + SIZE - 1); py = Math.min(Math.max(py, own.y * SIZE), own.y * SIZE + SIZE - 1); tx = own.x; ty = own.y; t = tiles.get(`${tx}/${ty}`)! }
    return t[(py - ty * SIZE) * SIZE + px - tx * SIZE]
  }
  const corner = (px: number, py: number) => (at(px - 1, py - 1) + at(px, py - 1) + at(px - 1, py) + at(px, py)) / 4
  // A phone takes coarser tiles, so some points of the land lie between two corners: there the height is between theirs.
  return (px, py) => {
    const x = Math.floor(px), y = Math.floor(py), u = px - x, v = py - y; if (!u && !v) return corner(x, y)
    const north = u ? corner(x, y) * (1 - u) + corner(x + 1, y) * u : corner(x, y); return v ? north * (1 - v) + (u ? corner(x, y + 1) * (1 - u) + corner(x + 1, y + 1) * u : corner(x, y + 1)) * v : north
  }
}
