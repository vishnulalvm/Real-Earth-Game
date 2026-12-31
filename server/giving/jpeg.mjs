// Looks at a JPEG: is it whole, how large is it, and what does it show, roughly. The baker makes the real picture out of it; here one point for 8 x 8 is enough.
import { no } from './limits.mjs'

const ZIG = [0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21, 28, 35, 42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55, 62, 63]
const COS = Array.from({ length: 64 }, (_, i) => Math.cos((2 * (i >> 3) + 1) * (i & 7) * Math.PI / 16) * (i & 7 ? 0.5 : Math.SQRT1_2 / 2))
const byte = v => v < 0 ? 0 : v > 255 ? 255 : v

/// {w, h, clean, small: {w, h, rgb}}: `clean` is the same picture without what a camera or phone wrote into it, such as the place and the name of its owner.
/// `full` reads every point instead of one for 8 x 8. Only for small pictures that are not progressive.
export function readJpeg(b, { most = 1 << 24, full = false } = {}) {
  const keep = [b.subarray(0, 2)], q = [], dc = [], ac = []; let at = 2, frame, every = 0, seen = false, adobe = -1, planes, first = true
  for (;;) {
    if (b[at] !== 0xff) throw Error('no mark where one must be'); while (b[at + 1] === 0xff) at++
    const mark = b[at + 1]; if (mark === undefined) throw Error('it ends too early'); if (mark === 0xd9) { keep.push(b.subarray(at, at + 2)); break }
    const n = b.readUInt16BE(at + 2), part = b.subarray(at, at + 2 + n), d = b.subarray(at + 4, at + 2 + n); if (n < 2 || part.length < 2 + n) throw Error('it ends too early')
    at += 2 + n
    if (mark === 0xee && d.length >= 12 && d.toString('latin1', 0, 5) === 'Adobe') { adobe = d[11]; keep.push(part); continue }
    if (mark >= 0xe0 && mark <= 0xef || mark === 0xfe) continue
    keep.push(part)
    if (mark === 0xdb) for (let o = 0; o < d.length;) { const wide = d[o] >> 4, id = d[o] & 15; o++; if (id > 3 || wide > 1 || o + 64 * (wide + 1) > d.length) throw Error('a wrong table'); q[id] = Array.from({ length: 64 }, (_, i) => wide ? d.readUInt16BE(o + i * 2) : d[o + i]); o += 64 * (wide + 1) }
    else if (mark === 0xc4) for (let o = 0; o < d.length;) { const cls = d[o] >> 4, id = d[o] & 15; if (cls > 1 || id > 3 || o + 17 > d.length) throw Error('a wrong table'); const count = d.subarray(o + 1, o + 17), all = count.reduce((a, c) => a + c, 0); o += 17; if (o + all > d.length || all > 256) throw Error('a wrong table'); (cls ? ac : dc)[id] = codes(count, d.subarray(o, o + all)); o += all }
    else if (mark === 0xdd) every = d.readUInt16BE(0)
    else if (mark >= 0xc0 && mark <= 0xcf && mark !== 0xc8 && mark !== 0xcc) {
      if (mark > 0xc2) throw no('This kind of JPEG cannot be read here. Save it as a normal JPEG.'); if (frame) throw Error('two pictures in one')
      const h = d.readUInt16BE(1), w = d.readUInt16BE(3), c = d[5]; if (d[0] !== 8 || c !== 1 && c !== 3) throw no('Save the JPEG in normal colours (RGB, 8 bits), not for printing (CMYK).')
      if (!w || !h || w > 16384 || h > 16384 || w * h > most) throw no(`The picture has ${w} x ${h} points. At most ${Math.floor(most / 1e6)} million are possible. Make it smaller or cut it into parts.`)
      const parts = Array.from({ length: c }, (_, i) => ({ id: d[6 + i * 3], h: d[7 + i * 3] >> 4, v: d[7 + i * 3] & 15, q: d[8 + i * 3] })); if (parts.some(p => !(p.h >= 1 && p.h <= 4 && p.v >= 1 && p.v <= 4 && p.q < 4))) throw Error('wrong parts')
      const H = Math.max(...parts.map(p => p.h)), V = Math.max(...parts.map(p => p.v)); frame = { w, h, parts, H, V, across: Math.ceil(w / 8 / H), down: Math.ceil(h / 8 / V), progressive: mark === 0xc2 }; const s = full && !frame.progressive ? 8 : 1
      for (const p of parts) { p.bw = frame.across * p.h; p.bh = frame.down * p.v; p.wide = Math.ceil(Math.ceil(w * p.h / H) / 8); p.high = Math.ceil(Math.ceil(h * p.v / V) / 8); p.s = s; p.out = new Uint8Array(p.bw * p.bh * s * s); p.done = false }
    } else if (mark === 0xda) {
      if (!frame) throw Error('no size'); const c = d[0], which = Array.from({ length: c }, (_, i) => ({ p: frame.parts.find(p => p.id === d[1 + i * 2]), dc: dc[d[2 + i * 2] >> 4], ac: ac[d[2 + i * 2] & 15] })), from = d[1 + c * 2], fine = d[3 + c * 2] >> 4, low = d[3 + c * 2] & 15
      if (!c || c > 4 || which.some(s => !s.p)) throw Error('a wrong scan')
      // Where the numbers of this scan end: at the next mark that is no zero and no restart.
      let end = at; while (end < b.length - 1 && !(b[end] === 0xff && b[end + 1] !== 0 && !(b[end + 1] >= 0xd0 && b[end + 1] <= 0xd7))) end++; if (end >= b.length - 1) throw Error('it ends too early')
      // A progressive picture brings the mean of each 8 x 8 first. The rest only makes it finer.
      if (!frame.progressive || from === 0 && fine === 0) { if (which.some(s => !s.dc || !q[s.p.q] || !frame.progressive && !s.ac)) throw Error('a table is missing'); scan(b, at, end, frame, which, every, q, low); seen = true }
      keep.push(b.subarray(at, end)); at = end
    }
  }
  if (!seen || frame.parts.some(p => !p.done)) throw Error('there is no picture in it')
  const { w, h, parts, H, V } = frame, s = parts[0].s, sw = Math.ceil(w * s / 8), sh = Math.ceil(h * s / 8), rgb = new Uint8Array(sw * sh * 3), plain = adobe === 0 || adobe < 0 && parts.length === 3 && parts.map(p => String.fromCharCode(p.id)).join('') === 'RGB'
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) { const [a, cb, cr] = parts.map(p => p.out[Math.floor(y * p.v / V) * p.bw * s + Math.floor(x * p.h / H)]), o = (y * sw + x) * 3
    if (parts.length === 1) rgb[o] = rgb[o + 1] = rgb[o + 2] = a; else if (plain) { rgb[o] = a; rgb[o + 1] = cb; rgb[o + 2] = cr } else { rgb[o] = byte(a + 1.402 * (cr - 128)); rgb[o + 1] = byte(a - 0.344136 * (cb - 128) - 0.714136 * (cr - 128)); rgb[o + 2] = byte(a + 1.772 * (cb - 128)) } }
  return { w, h, clean: Buffer.concat(keep), small: { w: sw, h: sh, rgb } }
}

/// Codes of up to 16 bits: for each length the first code, and where its values start.
function codes(count, values) { const min = [], max = [], from = []; let code = 0, k = 0; for (let i = 0; i < 16; i++) { min.push(code); from.push(k); code += count[i]; k += count[i]; max.push(count[i] ? code - 1 : -1); if (code > 2 << i) throw Error('a wrong table'); code <<= 1 } return { min, max, from, values } }

function scan(b, at, end, frame, which, every, q, low) {
  let have = 0, bits = 0
  const bit = () => { if (!bits) { if (at >= end) { have = 0; bits = 8 } else { have = b[at++]; bits = 8; if (have === 0xff) { if (b[at] === 0) at++; else { at--; have = 0; if (++over > 64) throw Error('its numbers end too early') } } } if (at >= end && ++over > 4096) throw Error('its numbers end too early') } bits--; return have >> bits & 1 }
  let over = 0
  const value = t => { let c = 0; for (let i = 0; i < 16; i++) { c = c << 1 | bit(); if (t.max[i] >= 0 && c <= t.max[i] && c >= t.min[i]) return t.values[t.from[i] + c - t.min[i]] } throw Error('a wrong code') }
  const number = n => { let v = 0; for (let i = 0; i < n; i++) v = v << 1 | bit(); return n && v < 1 << (n - 1) ? v - (1 << n) + 1 : v }
  const last = new Map(which.map(s => [s, 0])), co = new Float32Array(64), mid = new Float32Array(64)
  const blockAt = (s, x, y) => {
    const { p } = s, n = value(s.dc), t = q[p.q]; if (n > 15) throw Error('a wrong number'); last.set(s, last.get(s) + number(n)); const mean = last.get(s) * (frame.progressive ? 1 << low : 1) * t[0], full = p.s === 8
    if (full) { co.fill(0); co[0] = mean }
    if (!frame.progressive) for (let k = 1; k < 64;) { const v = value(s.ac), run = v >> 4, size = v & 15; if (!size) { if (run < 15) break; k += 16; continue } k += run; if (k > 63) throw Error('a wrong number'); const c = number(size); if (full) co[ZIG[k]] = c * t[k]; k++ }
    p.done = true
    if (!full) { p.out[y * p.bw + x] = byte(mean / 8 + 128.5); return }
    for (let v = 0; v < 8; v++) for (let i = 0; i < 8; i++) { let m = 0; for (let u = 0; u < 8; u++) m += co[v * 8 + u] * COS[i * 8 + u]; mid[v * 8 + i] = m }
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { let m = 0; for (let v = 0; v < 8; v++) m += mid[v * 8 + i] * COS[j * 8 + v]; p.out[(y * 8 + j) * p.bw * 8 + x * 8 + i] = byte(m + 128.5) }
  }
  // One part alone is not mixed: then only the blocks that hold something of the picture are there.
  const alone = which.length === 1, p0 = which[0].p, wide = alone ? p0.wide : frame.across, high = alone ? p0.high : frame.down
  for (let i = 0, n = wide * high; i < n; i++) {
    if (every && i && i % every === 0) { bits = 0; while (at < end && !(b[at] === 0xff && b[at + 1] >= 0xd0 && b[at + 1] <= 0xd7)) at++; at += 2; for (const s of which) last.set(s, 0) }
    const x = i % wide, y = Math.floor(i / wide)
    if (alone) blockAt(which[0], x, y); else for (const s of which) for (let v = 0; v < s.p.v; v++) for (let u = 0; u < s.p.h; u++) blockAt(s, x * s.p.h + u, y * s.p.v + v)
  }
}
