// How files and answers go out: packed once, kept packed, and with the right word about how long a browser may keep them.
import { createHash } from 'node:crypto'
import { readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { brotliCompress, constants as C, gzip } from 'node:zlib'
import { promisify } from 'node:util'

const br = promisify(brotliCompress), gz = promisify(gzip)
const brotli = (b, how) => br(b, { params: { [C.BROTLI_PARAM_QUALITY]: how, [C.BROTLI_PARAM_SIZE_HINT]: b.length } }), zip = (b, how) => gz(b, { level: how })
/// What a picture, a font or a 3D file is made of is packed already.
const loose = (type, size) => size > 1000 && !/image\/(?!svg)|font|model/.test(type)
/// Which packing this browser takes. Brotli is a fifth smaller, but browsers want it only over https and on this computer.
const way = accept => /\bbr\b/.test(accept) ? 'br' : /\bgzip\b/.test(accept) ? 'gzip' : null

/// Vite writes a sum of the content into the name: such a file never changes, so a browser never has to ask for it again.
export const forever = path => /^\/assets\/[^/]+-[\w-]{8}\.\w+$/.test(path)
/// The pictures of the Earth have plain names and hardly ever change: after a week the browser asks whether they are still the same. The page itself is asked for every time, or nobody would see a new version.
export const keeps = (path, type) => forever(path) ? 'public, max-age=31536000, immutable' : /^image/.test(type) ? 'public, max-age=604800' : 'no-cache'

/// Bytes of packed answers that stay in memory: about 400 squares of land.
const MOST = 48e6
export function openSending(game, { most = MOST, later = 15e3 } = {}) {
  const kept = new Map(), files = new Map(); let bytes = 0
  const keep = (key, b) => { const old = kept.get(key); if (old) bytes -= old.length; kept.delete(key); kept.set(key, b); bytes += b.length; for (const [k, v] of kept) { if (bytes <= most || k === key) break; kept.delete(k); bytes -= v.length } return b }
  /// An answer, packed. `key`: the same key always means the same bytes (a square with its version), so it is packed once for all visitors.
  async function pack(body, type, accept = '', key) {
    const how = loose(type, body.length) ? way(accept) : null; if (!how) return { body }
    const k = key && `${how} ${key}`, old = k && kept.get(k); if (old) { keep(k, old); return { body: old, how } }
    const b = await (how === 'br' ? brotli(body, 5) : zip(body, 6)); return { body: k ? keep(k, b) : b, how }
  }
  /// A file of the finished page, or null. The best packing takes seconds for the physics program: first a quick one goes out, and the best one is made a little later, when the first visitor has all he waits for.
  async function file(path, type, accept = '') {
    const full = join(game, path), s = await stat(full).catch(() => null); if (!s?.isFile()) return null
    const mark = `${s.mtimeMs} ${s.size}`; let f = files.get(path)
    if (f?.mark !== mark) { const raw = await readFile(full).catch(() => null); if (!raw) return null; f = { mark, tag: `W/"${createHash('sha256').update(raw).digest('base64url').slice(0, 22)}"`, packed: {} }; files.set(path, f) }
    const how = loose(type, s.size) ? way(accept) : null; if (!how) return { body: await readFile(full), tag: f.tag }
    const [quick, best] = how === 'br' ? [b => brotli(b, 5), b => brotli(b, 11)] : [b => zip(b, 6), b => zip(b, 9)]
    f.packed[how] ??= (async () => { const raw = await readFile(full), b = await quick(raw); setTimeout(() => best(raw).then(v => { f.packed[how] = v }, () => {}), later).unref(); return b })()
    return { body: await f.packed[how], how, tag: f.tag }
  }
  return { pack, file }
}
