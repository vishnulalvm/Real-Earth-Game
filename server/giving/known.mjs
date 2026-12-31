// What we know already about a place, to compare a gift with it. Runs beside the reader: every tile is asked for with `ask`, which the server answers from its store or from the public services.
import { readPng } from './png.mjs'
import { readJpeg } from './jpeg.mjs'
import { readTile } from './mvt.mjs'

const RAD = Math.PI / 180
export const xOf = (lon, z) => (lon + 180) / 360 * 2 ** z, yOf = (lat, z) => (1 - Math.asinh(Math.tan(lat * RAD)) / Math.PI) / 2 * 2 ** z
export const lonOf = (x, z) => x / 2 ** z * 360 - 180, latOf = (y, z) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / 2 ** z))) / RAD

export function openKnown(ask) {
  const kept = new Map(), tile = (layer, z, x, y, read) => { const k = `${layer} ${z}/${x}/${y}`; if (!kept.has(k)) kept.set(k, ask({ layer, z, x, y }).then(b => b && read(Buffer.from(b)))); return kept.get(k) }
  const heights = b => { const v = new Float32Array(65536), p = readPng(b); if (p.w !== 256 || p.h !== 256) throw Error('a wrong tile'); p.row((y, l) => { for (let x = 0; x < 256; x++) v[y * 256 + x] = l[x * 4] * 256 + l[x * 4 + 1] + l[x * 4 + 2] / 256 - 32768 }); return v }
  const colours = b => { if (b[0] === 0xff) { const { small } = readJpeg(b, { full: true }); return small } const p = readPng(b), rgb = new Uint8Array(p.w * p.h * 3); p.row((y, l) => { for (let x = 0; x < p.w; x++) for (let c = 0; c < 3; c++) rgb[(y * p.w + x) * 3 + c] = l[x * 4 + c] }); return { w: p.w, h: p.h, rgb } }
  const read = { height: heights, picture: colours, map: b => readTile(b) }
  /// One tile, read; null when there is nothing or the service does not answer now.
  const get = (layer, z, x, y) => tile(layer, z, x, y, read[layer]).catch(() => null)
  /// A function (lat, lon) => value for a box, from at most `most` tiles as fine as that allows. Null where nothing came.
  async function over(layer, box, finest, most = 4) {
    let z = finest; const span = () => [Math.floor(xOf(box.west, z)), Math.floor(xOf(box.east, z)), Math.floor(yOf(box.north, z)), Math.floor(yOf(box.south, z))]; let s = span(); while (z > 0 && (s[1] - s[0] + 1) * (s[3] - s[2] + 1) > most) { z--; s = span() }
    const all = new Map(); await Promise.all(Array.from({ length: (s[1] - s[0] + 1) * (s[3] - s[2] + 1) }, async (_, i) => { const x = s[0] + i % (s[1] - s[0] + 1), y = s[2] + Math.floor(i / (s[1] - s[0] + 1)); all.set(`${x}/${y}`, await get(layer, z, x, y)) }))
    const at = (lat, lon) => { const x = xOf(lon, z), y = yOf(lat, z), t = all.get(`${Math.floor(x)}/${Math.floor(y)}`); if (!t) return null; const [u, v] = [x % 1, y % 1]
      if (layer === 'height') return t[Math.min(255, Math.floor(v * 256)) * 256 + Math.min(255, Math.floor(u * 256))]
      const o = (Math.min(t.h - 1, Math.floor(v * t.h)) * t.w + Math.min(t.w - 1, Math.floor(u * t.w))) * 3; return [t.rgb[o], t.rgb[o + 1], t.rgb[o + 2]] }
    return { at, any: [...all.values()].some(Boolean) }
  }
  return { get, over, weather: q => ask({ layer: 'weather', ...q }).catch(() => null) }
}
