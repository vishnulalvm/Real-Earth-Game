// Draws a sign as an AI sees it. In the game the browser writes it with the letters of the visitor's own device, in every language; here are only Latin ones, and the others become grey blocks of the same size. The places of lines, art and picture are the same.
import { readJpeg } from '../giving/jpeg.mjs'
import { readPng } from '../giving/png.mjs'

/// Letters of 5 x 7 points from the space on: five columns each, the lowest bit is the top. Row 8 is for what goes below the line.
const FONT = '0000000000 00005f0000 0007000700 147f147f14 242a7f2a12 2313086462 3649562050 0008070300 001c224100 0041221c00 2a1c7f1c2a 08083e0808 0080703000 0808080808 0000606000 2010080402 3e5149453e 00427f4000 7249494946 2141494d33 1814127f10 2745454539 3c4a494931 4121110907 3649494936 464949291e 0000140000 0040340000 0008142241 1414141414 0041221408 0201590906 3e415d594e 7c1211127c 7f49494936 3e41414122 7f4141413e 7f49494941 7f09090901 3e41415173 7f0808087f 00417f4100 2040413f01 7f08142241 7f40404040 7f021c027f 7f0408107f 3e4141413e 7f09090906 3e4151215e 7f09192946 2649494932 03017f0103 3f4040403f 1f2040201f 3f4038403f 6314081463 0304780403 6159494d43 007f414141 0204081020 004141417f 0402010204 4040404040 0003070800 2054547840 7f28444438 3844444428 384444287f 3854545418 00087e0902 18a4a49c78 7f08040478 00447d4000 2040403d00 7f10284400 00417f4000 7c04780478 7c08040478 3844444438 fc18242418 18242418fc 7c08040408 4854545424 04043f4424 3c4040207c 1c2040201c 3c4030403c 4428102844 4c9090907c 4464544c44 0008364100 0000770000 0041360800 0201020402'.split(' ').map(g => [0, 2, 4, 6, 8].map(i => parseInt(g.slice(i, i + 2), 16)))
const linear = h => [1, 3, 5].map(i => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }), toLinear = Float32Array.from({ length: 256 }, (_, v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 })
/// A word as letters that can be drawn: accents go away, other writing stays one block for each letter.
const letters = t => [...new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(t)].map(({ segment: s }) => { const l = s.normalize('NFKD')[0].replace(/[‘’]/, "'").replace(/[“”]/, '"').replace(/[–—]/, '-').replace(/[•·]/, '-'), c = l.charCodeAt(0) - 32; return FONT[c] ?? null })
/// Is there writing in it that is not drawn here?
export const isForeign = t => letters(t).includes(null)

/// An SVG path as lines of points. Throws when it is none.
export function pathOf(d) {
  const all = d.match(/[a-z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? [], out = []; let i = 0, how = null, x = 0, y = 0, sx = 0, sy = 0, line = null, last = null; const num = () => { const v = Number(all[i++]); if (!Number.isFinite(v)) throw Error('a number is missing'); return v }, go = (a, b) => { line ??= (out.push(line = [[x, y]]), line); line.push([a, b]); x = a; y = b }, curve = (p, n = 10) => { const [ax, ay] = [x, y]; for (let k = 1; k <= n; k++) { const t = k / n, u = 1 - t; go(...[0, 1].map(j => p.length === 3 ? u ** 3 * [ax, ay][j] + 3 * u * u * t * p[0][j] + 3 * u * t * t * p[1][j] + t ** 3 * p[2][j] : u * u * [ax, ay][j] + 2 * u * t * p[0][j] + t * t * p[1][j])) } }
  if (!/^[Mm]/.test(all[0] ?? '')) throw Error('it must begin with M')
  while (i < all.length) {
    if (/[a-z]/i.test(all[i])) how = all[i++]; else if (!how || /z/i.test(how)) throw Error('a letter is missing'); const k = how.toUpperCase(), r = how !== k, at = () => { const a = num(), b = num(); return r ? [x + a, y + b] : [a, b] }; let keep = null
    if (k === 'M') { [x, y] = at(); sx = x; sy = y; line = null; how = r ? 'l' : 'L' } else if (k === 'Z') { if (line) line.push([sx, sy]); x = sx; y = sy; line = null }
    else if (k === 'L') go(...at()); else if (k === 'H') { const v = num(); go(r ? x + v : v, y) } else if (k === 'V') { const v = num(); go(x, r ? y + v : v) }
    else if (k === 'C') { const p = [at(), at(), at()]; curve(p); keep = ['C', p[1]] } else if (k === 'S') { const a = last?.[0] === 'C' ? [2 * x - last[1][0], 2 * y - last[1][1]] : [x, y], p = [a, at(), at()]; curve(p); keep = ['C', p[1]] }
    else if (k === 'Q') { const p = [at(), at()]; curve(p); keep = ['Q', p[0]] } else if (k === 'T') { const a = last?.[0] === 'Q' ? [2 * x - last[1][0], 2 * y - last[1][1]] : [x, y]; curve([a, at()]); keep = ['Q', a] }
    else if (k === 'A') { const rx = Math.abs(num()), ry = Math.abs(num()), tilt = num() * Math.PI / 180, large = num(), sweep = num(), to = at(); arc(rx, ry, tilt, large, sweep, to) } else throw Error(`"${how}" is no command of a path`)
    last = keep; if (out.length > 300 || (line?.length ?? 0) > 4000) throw Error('it is too long')
  }
  function arc(rx, ry, tilt, large, sweep, [bx, by]) {
    const [ax, ay] = [x, y], c = Math.cos(tilt), s = Math.sin(tilt), dx = (ax - bx) / 2, dy = (ay - by) / 2, u = c * dx + s * dy, v = c * dy - s * dx; if (!rx || !ry || !(dx || dy)) return go(bx, by); const grow = Math.sqrt(Math.max(1, (u / rx) ** 2 + (v / ry) ** 2)); rx *= grow; ry *= grow
    const f = Math.sqrt(Math.max(0, (rx * rx * ry * ry - rx * rx * v * v - ry * ry * u * u) / (rx * rx * v * v + ry * ry * u * u))) * (!!large === !!sweep ? -1 : 1), cu = f * rx * v / ry, cv = -f * ry * u / rx, mx = c * cu - s * cv + (ax + bx) / 2, my = s * cu + c * cv + (ay + by) / 2, from = Math.atan2((v - cv) / ry, (u - cu) / rx); let turn = Math.atan2((-v - cv) / ry, (-u - cu) / rx) - from; if (sweep && turn < 0) turn += Math.PI * 2; if (!sweep && turn > 0) turn -= Math.PI * 2
    const n = Math.max(3, Math.ceil(Math.abs(turn) / 0.25)); for (let k = 1; k <= n; k++) { const a = from + turn * k / n, p = rx * Math.cos(a), q = ry * Math.sin(a); if (k === n) go(bx, by); else go(c * p - s * q + mx, s * p + c * q + my) }
  }
  return out
}

/// Where picture and writing go on a sign of W x H points, as in src/assets/sign.ts: {picture: [x, y, w, h] or null, lines: [{x, w, y (its middle), size (height of the letters with all around them)}]}. `broad(text)`: how broad it is for a size of 1.
function layout(sign, W, H, has, broad) {
  const edge = Math.min(W, H) * (sign.border ? 0.09 : 0.06), n = sign.lines.length, [x, y, w, h] = [edge, edge, W - edge * 2, H - edge * 2]; let picture = null, words = [x, y, w, h]
  if (has && sign.picture === 'left') { const p = n ? Math.min(h, w * 0.45) : w; picture = [x, y, p, h]; words = [x + p + edge, y, w - p - edge, h] }
  else if (has && sign.picture === 'top') { const p = n ? h * 0.58 : h; picture = [x, y, w, p]; words = [x, y + p + edge * 0.6, w, h - p - edge * 0.6] }
  else if (has) { picture = [0, 0, W, H]; if (sign.picture === 'full' && n) words = [x, H * 0.62, w, H * 0.38 - edge] }
  const all = sign.lines.reduce((s, l) => s + l.size, 0) || 1, sizes = sign.lines.map(l => Math.min(words[3] * l.size / all / 1.22, words[2] / Math.max(broad(l.text), 0.01))), rest = Math.max(words[3] - sizes.reduce((s, v) => s + v * 1.22, 0), 0), gap = rest / (n + 1); let at = words[1] + (n === 1 ? rest / 2 : Math.min(gap, rest / 2))
  return { picture, words, lines: sizes.map(size => { const mid = at + size * 0.61; at += size * 1.22 + (n > 1 ? gap : 0); return { x: words[0], w: words[2], y: mid, size } }) }
}
/// A sign as a picture: {w, h, rgb} in linear light. `bytes`: the picture that was put on it, or null.
export function letter(sign, bytes = null, most = 480) {
  const k = most / Math.max(sign.wide, sign.high), W = Math.max(8, Math.round(sign.wide * k)), H = Math.max(8, Math.round(sign.high * k)), back = linear(sign.color), rgb = new Float32Array(W * H * 3); for (let i = 0; i < W * H; i++) rgb.set(back, i * 3)
  const dot = (x, y, c, a = 1) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const o = (y * W + x) * 3; for (let j = 0; j < 3; j++) rgb[o + j] += (c[j] - rgb[o + j]) * a }, { picture, words, lines } = layout(sign, W, H, !!bytes || sign.art.length > 0 || !!sign.picture, t => letters(t).length * 0.62)
  if (picture && bytes) { const p = decode(bytes), [x0, y0, w, h] = picture, f = (sign.picture === 'full' ? Math.max : Math.min)(w / p.w, h / p.h); for (let y = Math.floor(y0); y < y0 + h; y++) for (let x = Math.floor(x0); x < x0 + w; x++) { const u = Math.floor((x - x0 - w / 2) / f + p.w / 2), v = Math.floor((y - y0 - h / 2) / f + p.h / 2), o = (v * p.w + u) * 3; if (u < 0 || v < 0 || u >= p.w || v >= p.h) continue; dot(x, y, [toLinear[p.rgb[o]], toLinear[p.rgb[o + 1]], toLinear[p.rgb[o + 2]]]) } }
  else if (picture && sign.art.length) { const [x0, y0, w, h] = picture, s = Math.min(w, h) / 100, ox = x0 + w / 2 - 50 * s, oy = y0 + h / 2 - 50 * s; for (const a of sign.art) { const c = linear(a.color), rings = pathOf(a.path).map(l => l.map(([x, y]) => [ox + x * s, oy + y * s])); for (let y = 0; y < H; y++) { const cuts = []; for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [p, q] = [r[j], r[i]]; if (p[1] > y + 0.5 !== q[1] > y + 0.5) cuts.push([p[0] + (y + 0.5 - p[1]) / (q[1] - p[1]) * (q[0] - p[0]), q[1] > p[1] ? 1 : -1]) } cuts.sort((p, q) => p[0] - q[0]); for (let i = 0, n = 0; i + 1 < cuts.length; i++) { n += cuts[i][1]; if (n) for (let x = Math.max(0, Math.round(cuts[i][0])); x < Math.min(W, Math.round(cuts[i + 1][0])); x++) dot(x, y, c) } } } }
  else if (picture && sign.picture) { const [x0, y0, w, h] = picture.map(Math.round), c = linear('#8d949a'); for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) if ((x + y) % 24 < 3) dot(x, y, c, 0.5) }
  // Writing on a picture needs a quiet ground.
  if (sign.picture === 'full' && bytes && sign.lines.length) for (let y = Math.floor(words[1] - H * 0.03); y < H; y++) for (let x = 0; x < W; x++) dot(x, y, back, 0.8)
  sign.lines.forEach((l, n) => { const b = lines[n], list = letters(l.text), c = linear(l.color), long = list.length * 6 - 1, s = b.size / 9.7, w = long * s, x0 = sign.align === 'left' ? b.x : sign.align === 'right' ? b.x + b.w - w : b.x + (b.w - w) / 2, y0 = b.y - 3.6 * s
    for (let y = Math.floor(y0); y < y0 + 8 * s; y++) for (let x = Math.floor(x0); x < x0 + w; x++) { const u = (x + 0.5 - x0) / s, v = (y + 0.5 - y0) / s, g = list[Math.floor(u / 6)]; if (g === undefined) continue; if (g === null) { if (u % 6 < 5 && v > 0.8 && v < 7) dot(x, y, c, 0.6); continue }
      // Between the points of a letter it is rounded, so that large letters have no steps.
      const at = (i, j) => i >= 0 && i < 5 && j >= 0 && j < 8 && g[i] >> j & 1, a = u % 6 - 0.5, e = v - 0.5, i = Math.floor(a), j = Math.floor(e), p = a - i, q = e - j, f = (at(i, j) * (1 - p) + at(i + 1, j) * p) * (1 - q) + (at(i, j + 1) * (1 - p) + at(i + 1, j + 1) * p) * q; if (f > (l.bold ? 0.38 : 0.5)) dot(x, y, c) } })
  if (sign.border) { const c = linear(sign.border), t = Math.max(1, Math.round(Math.min(W, H) * 0.03)), g = Math.round(t * 0.5); for (let y = g; y < H - g; y++) for (let x = g; x < W - g; x++) if (x < g + t || y < g + t || x >= W - g - t || y >= H - g - t) dot(x, y, c) }
  return { w: W, h: H, rgb }
}
/// A JPEG or PNG as points. A JPEG that comes in several rounds is read only roughly.
function decode(b) {
  if (b[0] === 0x89) { const p = readPng(b), rgb = new Uint8Array(p.w * p.h * 3); p.row((y, l) => { for (let x = 0; x < p.w; x++) for (let j = 0; j < 3; j++) rgb[(y * p.w + x) * 3 + j] = l[x * 4 + j] * l[x * 4 + 3] / 255 + 255 - l[x * 4 + 3] }); return { w: p.w, h: p.h, rgb } }
  let j; try { j = readJpeg(b, { full: true }) } catch { j = readJpeg(b) } return j.small
}
/// The same picture without what a camera wrote into it, or a sentence about what is wrong: {bytes, w, h, type}.
export function cleanPicture(b, no, most = 2048) {
  const png = b.length > 24 && b.readUInt32BE(0) === 0x89504e47, jpeg = b[0] === 0xff && b[1] === 0xd8; if (!png && !jpeg) throw no('This is not a JPEG or PNG picture.', 422)
  let p; try { p = png ? readPng(b) : readJpeg(b) } catch (e) { throw e.status ? e : no(`This picture is damaged (${e.message}).`, 422) } if (Math.max(p.w, p.h) > most) throw no(`The picture has ${p.w} x ${p.h} points. At most ${most} a side are possible. Make it smaller.`, 422); return { bytes: Buffer.from(p.clean), w: p.w, h: p.h, type: png ? 'image/png' : 'image/jpeg' }
}
