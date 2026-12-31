// Reads PNG with 8 bits a colour. For the public tiles of heights, and to look at what somebody gave before the baker sees it.
import { inflateSync, crc32, deflateSync } from 'node:zlib'
import { no } from './limits.mjs'

const WAYS = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }, KEEP = ['IHDR', 'PLTE', 'tRNS', 'IDAT', 'IEND']
/// {w, h, ways, clean, row(fn)}: `clean` is the same picture without texts, dates and places that a camera wrote into it. `row` gives each line as RGBA.
export function readPng(b, most = 1 << 24) {
  const keep = [b.subarray(0, 8)], data = []; let at = 8, w, h, kind, table, clear, end = false
  while (!end) {
    const n = b.readUInt32BE(at), t = b.toString('latin1', at + 4, at + 8), part = b.subarray(at, at + 12 + n), d = b.subarray(at + 8, at + 8 + n); if (part.length < 12 + n) throw Error('it ends too early')
    if (KEEP.includes(t)) {
      if (crc32(part.subarray(4, 8 + n)) !== part.readUInt32BE(8 + n)) throw Error('a part is damaged')
      if (t === 'IHDR') { if (at !== 8 || n !== 13) throw Error('a wrong start'); w = d.readUInt32BE(0); h = d.readUInt32BE(4); kind = d[9]
        if (!w || !h || w > 16384 || h > 16384 || w * h > most) throw no(`The picture has ${w} x ${h} points. At most ${Math.floor(most / 1e6)} million are possible. Make it smaller or cut it into parts.`)
        if (d[8] !== 8 || !WAYS[kind]) throw no('Save the PNG with 8 bits for each colour.'); if (d[12]) throw no('Save the PNG without "interlace".') }
      else if (!w) throw Error('no start'); if (t === 'PLTE') table = d; if (t === 'tRNS') clear = d; if (t === 'IDAT') data.push(d); if (t === 'IEND') end = true
      keep.push(part)
    }
    at += 12 + n
  }
  const ways = WAYS[kind], long = w * ways, size = (long + 1) * h; if (kind === 3 && !(table?.length >= 3)) throw Error('no colours')
  // Never more than the size that the start of the file promised: a small file cannot fill the memory.
  const raw = inflateSync(Buffer.concat(data), { maxOutputLength: size + 1 }); if (raw.length !== size) throw Error('a wrong size')
  const row = fn => {
    let up = Buffer.alloc(long); const line = new Uint8Array(w * 4)
    for (let y = 0; y < h; y++) {
      const how = raw[y * (long + 1)], c = raw.subarray(y * (long + 1) + 1, (y + 1) * (long + 1)); if (how > 4) throw Error('a wrong line')
      for (let i = 0; i < long; i++) { const l = i >= ways ? c[i - ways] : 0, u = up[i]
        if (how === 1) c[i] += l; else if (how === 2) c[i] += u; else if (how === 3) c[i] += (l + u) >> 1
        else if (how === 4) { const q = i >= ways ? up[i - ways] : 0, p = l + u - q, pl = Math.abs(p - l), pu = Math.abs(p - u), pq = Math.abs(p - q); c[i] += pl <= pu && pl <= pq ? l : pu <= pq ? u : q } }
      up = c
      for (let x = 0; x < w; x++) { const o = x * 4, i = x * ways
        if (kind === 3) { const k = c[i] * 3; line[o] = table[k]; line[o + 1] = table[k + 1]; line[o + 2] = table[k + 2]; line[o + 3] = clear?.[c[i]] ?? 255 }
        else if (ways < 3) { line[o] = line[o + 1] = line[o + 2] = c[i]; line[o + 3] = ways === 2 ? c[i + 1] : 255 }
        else { line[o] = c[i]; line[o + 1] = c[i + 1]; line[o + 2] = c[i + 2]; line[o + 3] = ways === 4 ? c[i + 3] : 255 } }
      fn(y, line)
    }
  }
  return { w, h, clean: Buffer.concat(keep), row }
}

/// Writes RGB as PNG: for tests, and for tools.
export function writePng(w, h, rgb) {
  const part = (t, d) => { const n = Buffer.alloc(4), c = Buffer.alloc(4), x = Buffer.concat([Buffer.from(t), d]); n.writeUInt32BE(d.length); c.writeUInt32BE(crc32(x)); return Buffer.concat([n, x, c]) }, ways = rgb.length / w / h, head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head.set([8, ways === 4 ? 6 : 2, 0, 0, 0], 8)
  const raw = Buffer.alloc((w * ways + 1) * h); for (let y = 0; y < h; y++) raw.set(rgb.subarray(y * w * ways, (y + 1) * w * ways), y * (w * ways + 1) + 1)
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), part('IHDR', head), part('IDAT', deflateSync(raw)), part('IEND', Buffer.alloc(0))])
}
