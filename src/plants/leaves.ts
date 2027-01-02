/** One picture with the leaves and the bark of all plants, drawn once by code. The places of its parts are in shapes.ts. */
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace } from 'three'
import { CELL, type Cell } from './shapes'
import { seeded } from './random'
import { given } from '../visit/given'

const SIZE = 1024
type C = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
type RGB = [number, number, number]
const css = (c: RGB, k = 1) => `rgb(${c.map((v) => Math.min(255, Math.round(v * k))).join()})`
const between = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

/** One leaf from its stalk at x, y. `lobes`: like an oak. */
function leaf(c: C, x: number, y: number, long: number, wide: number, turn: number, colour: RGB, light: number, lobes = 0) {
  c.save(); c.translate(x, y); c.rotate(turn); c.beginPath(); c.moveTo(0, 0)
  if (lobes) for (const s of [1, -1]) for (let k = s > 0 ? 0 : lobes * 2; s > 0 ? k <= lobes * 2 : k >= 0; k -= -s) { const t = k / (lobes * 2); c.lineTo(t * long, s * wide * Math.sin(Math.min(t * 1.15 + 0.08, 1) * Math.PI) ** 0.7 * (k % 2 ? 1 : 0.62)) }
  else { c.quadraticCurveTo(long * 0.35, wide, long, 0); c.quadraticCurveTo(long * 0.35, -wide, 0, 0) }
  c.closePath(); c.fillStyle = css(colour, light); c.fill()
  // the half that is turned to the light, and the middle rib
  c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(long * 0.35, wide, long, 0); c.closePath(); c.fillStyle = css(colour, light * 1.16); if (!lobes) c.fill()
  c.strokeStyle = css(between(colour, [225, 230, 150], 0.35), light); c.lineWidth = Math.max(0.7, wide * 0.09); c.beginPath(); c.moveTo(0, 0); c.lineTo(long * 0.92, 0); c.stroke(); c.restore()
}

interface Bunch { seed: number; many: number; long: number; wide: number; dark: RGB; bright: RGB; twigs?: RGB; lobes?: number; reach?: number; droop?: number; pairs?: number }
/** A bunch of leaves on thin twigs: dark ones behind, bright ones in front, loose at the edge. */
function bunch(c: C, b: Bunch) {
  const r = seeded(b.seed), reach = b.reach ?? 108
  c.strokeStyle = css(b.twigs ?? [84, 70, 48]); c.lineCap = 'round'
  const tips: [number, number, number][] = []
  for (let k = 0; k < 11; k++) { const a = k * 2.4 + r(), d = reach * (0.55 + 0.35 * r()), x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d; c.lineWidth = 2.2; c.beginPath(); c.moveTo(128, 128); c.quadraticCurveTo(128 + Math.cos(a + 0.4) * d * 0.5, 128 + Math.sin(a + 0.4) * d * 0.5, x, y); c.stroke(); tips.push([x, y, a]) }
  for (let k = 0; k < b.many; k++) {
    const t = k / b.many, a = r() * 6.2832, d = reach * Math.sqrt(r()) * (0.98 - 0.25 * t), x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d, turn = a + (r() - 0.5) * 1.9 + (b.droop ?? 0) * Math.cos(a), long = Math.min(b.long * (0.7 + r() * 0.6), Math.max(8, 122 - d)), light = 0.55 + 0.5 * t + r() * 0.16, colour = between(b.dark, b.bright, Math.min(1, t * 0.75 + r() * 0.35))
    if (b.pairs) {
      // a feathered leaf: small leaves on both sides of a thin stalk
      const cs = Math.cos(turn), sn = Math.sin(turn), l = Math.min(b.long * (0.7 + r() * 0.6), 124 - d); if (l < 10) continue
      c.lineWidth = 1; c.strokeStyle = css(colour, light * 0.8); c.beginPath(); c.moveTo(x, y); c.lineTo(x + cs * l, y + sn * l); c.stroke()
      for (let p = 0; p < b.pairs; p++) for (const s of [1, -1]) leaf(c, x + cs * l * ((p + 0.5) / b.pairs), y + sn * l * ((p + 0.5) / b.pairs), b.wide * 2.6 * Math.sin(((p + 1) / (b.pairs + 1)) * 2.6 + 0.4), b.wide * 0.75, turn + s * 1.05, colour, light * (s > 0 ? 1.08 : 0.94))
    } else leaf(c, x, y, long, b.wide * (0.8 + r() * 0.4), turn, colour, light, b.lobes)
  }
}

const DRAW: Record<Cell, (c: C) => void> = {
  frond: (c) => {
    // 512 x 256: the middle rib lies along x, the small leaves point to the tip
    const r = seeded(1)
    for (const s of [-1, 1]) for (let x = 12; x < 500; x += 8.2) {
      const t = x / 512, long = 126 * (0.6 + 0.45 * Math.sin(Math.min(1, t * 1.5 + 0.25) * Math.PI * 0.5)) * (0.8 + r() * 0.26) * (1 - 0.8 * Math.max(0, (t - 0.72) / 0.28) ** 1.6), slant = 30 + 34 * t + r() * 16, tone = between([44, 74, 26], [104, 134, 52], 0.25 + r() * 0.6), ex = Math.min(x + slant, 510), ey = 128 + s * Math.min(long, 125)
      c.beginPath(); c.moveTo(x - 2, 128); c.quadraticCurveTo(x + slant * 0.25, 128 + s * long * 0.5, ex, ey); c.quadraticCurveTo(x + slant * 0.36 + 4.2, 128 + s * long * 0.5, x + 3, 128); c.closePath(); c.fillStyle = css(tone, s > 0 ? 1.06 : 0.94); c.fill()
      c.strokeStyle = css(tone, 0.7); c.lineWidth = 0.7; c.beginPath(); c.moveTo(x, 128); c.quadraticCurveTo(x + slant * 0.33, 128 + s * long * 0.5, ex, ey); c.stroke()
    }
    c.fillStyle = css([158, 160, 84]); c.beginPath(); c.moveTo(0, 122); c.lineTo(511, 127); c.lineTo(511, 129); c.lineTo(0, 134); c.closePath(); c.fill()
  },
  banana: (c) => {
    const r = seeded(2); c.beginPath(); c.moveTo(0, 122); c.bezierCurveTo(30, 6, 120, 4, 280, 6); c.bezierCurveTo(400, 10, 480, 60, 511, 128); c.bezierCurveTo(480, 196, 400, 246, 280, 250); c.bezierCurveTo(120, 252, 30, 250, 0, 134); c.closePath()
    const g = c.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, css([92, 138, 44])); g.addColorStop(0.49, css([70, 116, 36])); g.addColorStop(0.51, css([104, 150, 52])); g.addColorStop(1, css([84, 128, 42])); c.fillStyle = g; c.fill()
    for (let x = 6; x < 505; x += 4) for (const s of [-1, 1]) { c.strokeStyle = r() < 0.5 ? 'rgba(40,80,20,.22)' : 'rgba(170,200,100,.2)'; c.lineWidth = 1; c.beginPath(); c.moveTo(x, 128); c.quadraticCurveTo(x + 8, 128 + s * 60, x + 22, 128 + s * 128); c.stroke() }
    // the wind tears it from the edge to the rib
    c.globalCompositeOperation = 'destination-out'
    for (let k = 0; k < 26; k++) { const x = 40 + r() * 440, s = k % 2 ? 1 : -1, deep = 12 + r() * 60, w = 2 + r() * 5; c.beginPath(); c.moveTo(x + 14 - w, 128 + s * 128); c.lineTo(x, 128 + s * deep); c.lineTo(x + 14 + w, 128 + s * 128); c.closePath(); c.fill() }
    c.globalCompositeOperation = 'source-over'; c.fillStyle = css([176, 190, 104]); c.beginPath(); c.moveTo(0, 121); c.lineTo(508, 127); c.lineTo(508, 129); c.lineTo(0, 135); c.closePath(); c.fill()
  },
  mango: (c) => bunch(c, { seed: 3, many: 190, long: 40, wide: 9, dark: [30, 52, 20], bright: [96, 126, 48], droop: 0.3 }),
  rain: (c) => bunch(c, { seed: 4, many: 62, long: 46, wide: 6.5, pairs: 6, dark: [38, 60, 24], bright: [112, 140, 58] }),
  oak: (c) => bunch(c, { seed: 5, many: 170, long: 34, wide: 12, lobes: 3, dark: [38, 60, 24], bright: [104, 132, 54] }),
  birch: (c) => bunch(c, { seed: 6, many: 130, long: 21, wide: 9, dark: [58, 84, 34], bright: [132, 156, 66], twigs: [70, 52, 44] }),
  fir: (c) => {
    const r = seeded(7); c.lineCap = 'round'
    const twig = (x: number, y: number, a: number, l: number, deep: number) => {
      const ex = x + Math.cos(a) * l, ey = y + Math.sin(a) * l; c.strokeStyle = css([82, 64, 44]); c.lineWidth = deep ? 1.6 : 4; c.beginPath(); c.moveTo(x, y); c.lineTo(ex, ey); c.stroke()
      if (!deep) for (let t = 0.03; t < 0.97; t += 0.052) for (const s of [-1, 1]) twig(x + (ex - x) * t, y + (ey - y) * t, a + s * (0.95 - t * 0.35), Math.min(114, 116 * Math.sin(Math.min(1, (1 - t) * 1.15 + 0.12) * 1.57) * (0.8 + r() * 0.3) + 8), 1)
      for (let d = 2; d < l; d += 2.1) for (const s of [-1, 1]) { const t = d / l; c.strokeStyle = css(between([22, 48, 28], [78, 112, 62], r() * 0.65 + t * 0.35)); c.lineWidth = 1.7; c.beginPath(); c.moveTo(x + (ex - x) * t, y + (ey - y) * t); c.lineTo(x + (ex - x) * t + Math.cos(a + s * 0.75) * 9, y + (ey - y) * t + Math.sin(a + s * 0.75) * 9); c.stroke() }
    }
    twig(2, 128, 0, 246, 0)
  },
  acacia: (c) => bunch(c, { seed: 8, many: 90, long: 34, wide: 3.6, pairs: 9, dark: [62, 80, 38], bright: [138, 150, 78], twigs: [96, 80, 60] }),
  bush: (c) => bunch(c, { seed: 9, many: 230, long: 26, wide: 9.5, dark: [36, 60, 22], bright: [110, 146, 54] }),
  flower: (c) => {
    bunch(c, { seed: 10, many: 150, long: 27, wide: 11, dark: [32, 60, 24], bright: [88, 126, 46] }); const r = seeded(11)
    for (let k = 0; k < 6; k++) { const x = 60 + r() * 136, y = 60 + r() * 136, a = r() * 6; for (let p = 0; p < 5; p++) { c.save(); c.translate(x, y); c.rotate(a + p * 1.2566); c.beginPath(); c.ellipse(13, 0, 13.5, 9.5, 0, 0, 7); c.fillStyle = css([206, 24, 34], 0.8 + 0.25 * r()); c.fill(); c.restore() } c.fillStyle = css([240, 200, 70]); c.beginPath(); c.arc(x, y, 3, 0, 7); c.fill() }
  },
  tea: (c) => { c.fillStyle = css([34, 56, 22]); c.fillRect(0, 0, 256, 256); const r = seeded(12); for (let k = 0; k < 1500; k++) { const t = k / 1500; leaf(c, r() * 256, r() * 256, 13 + r() * 8, 4.5, r() * 6.28, between([44, 72, 26], [128, 162, 62], t * 0.7 + r() * 0.3), 0.7 + 0.35 * t) } },
  twig: (c) => {
    const r = seeded(13); c.lineCap = 'round'
    for (let k = 0; k < 46; k++) { let x = 128 + (r() - 0.5) * 30, y = 236, a = -1.57 + (r() - 0.5) * 2; c.strokeStyle = css(between([112, 92, 66], [178, 158, 120], r())); for (let s = 0; s < 6; s++) { const l = 22 + r() * 18, ex = Math.min(250, Math.max(6, x + Math.cos(a) * l)), ey = Math.max(6, y + Math.sin(a) * l); c.lineWidth = 3 - s * 0.36; c.beginPath(); c.moveTo(x, y); c.lineTo(ex, ey); c.stroke(); x = ex; y = ey; a += (r() - 0.5) * 1.1; if (s > 1) for (let q = 0; q < 5; q++) leaf(c, x + (r() - 0.5) * 16, y + (r() - 0.5) * 16, 9 + r() * 5, 3, r() * 6.28, between([104, 108, 62], [164, 158, 98], r()), 0.9) } }
  },
  bark: (c) => { c.fillStyle = css([112, 96, 78]); c.fillRect(0, 0, 128, 256); const r = seeded(14); for (let k = 0; k < 420; k++) { const x = r() * 128, y = r() * 256, l = 14 + r() * 46; c.strokeStyle = r() < 0.55 ? `rgba(48,38,30,${0.2 + r() * 0.4})` : `rgba(176,160,136,${0.15 + r() * 0.35})`; c.lineWidth = 0.8 + r() * 2.4; c.beginPath(); c.moveTo(x, y); c.bezierCurveTo(x + (r() - 0.5) * 10, y + l * 0.3, x + (r() - 0.5) * 10, y + l * 0.7, x + (r() - 0.5) * 8, y + l); c.stroke() } },
  rings: (c) => { c.fillStyle = css([142, 130, 112]); c.fillRect(0, 0, 128, 256); const r = seeded(15); for (let y = 0; y < 256; y += 64) { c.fillStyle = 'rgba(66,56,44,.55)'; c.fillRect(0, y + r() * 4, 128, 9); c.fillStyle = 'rgba(200,190,170,.35)'; c.fillRect(0, y + 14, 128, 12) } for (let k = 0; k < 220; k++) { c.strokeStyle = r() < 0.5 ? 'rgba(60,50,40,.28)' : 'rgba(206,198,180,.24)'; c.lineWidth = 0.8 + r() * 1.6; const x = r() * 128, y = r() * 256; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (r() - 0.5) * 22, y + (r() - 0.5) * 8); c.stroke() } },
  white: (c) => { c.fillStyle = '#fff'; c.fillRect(0, 0, 256, 256) },
  // these three are a quarter as large, and pale, since the colour is given to them later
  blossom: (c) => {
    c.scale(0.5, 0.5); const r = seeded(16)
    for (let k = 0; k < 30; k++) { const a = r() * 6.2832, d = 100 * Math.sqrt(r()), x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d, turn = r() * 6, light = 0.72 + 0.28 * (k / 30); for (let p = 0; p < 5; p++) { c.save(); c.translate(x, y); c.rotate(turn + p * 1.2566); c.beginPath(); c.ellipse(13, 0, 13.5, 9, 0, 0, 7); c.fillStyle = css([236, 234, 232], light * (0.9 + 0.1 * r())); c.fill(); c.restore() } c.fillStyle = css([214, 200, 150], light); c.beginPath(); c.arc(x, y, 4, 0, 7); c.fill() }
  },
  pale: (c) => { c.scale(0.5, 0.5); bunch(c, { seed: 17, many: 120, long: 40, wide: 13, dark: [150, 150, 148], bright: [238, 238, 234], twigs: [150, 140, 126] }) },
  blade: (c) => { c.scale(0.5, 0.5); bunch(c, { seed: 18, many: 110, long: 70, wide: 6.5, dark: [150, 150, 148], bright: [238, 238, 234], twigs: [150, 140, 126], droop: 0.5 }) },
}

/** The points of the picture. It can be drawn in a worker as well: on a phone it takes half a second. */
export function leafBytes(): Uint8Array<ArrayBuffer> {
  const canvas = typeof document === 'undefined' ? new OffscreenCanvas(SIZE, SIZE) : document.createElement('canvas'); canvas.width = canvas.height = SIZE
  const c = canvas.getContext('2d', { willReadFrequently: true }) as C
  for (const k of Object.keys(CELL) as Cell[]) {
    const [x, y, w, h] = CELL[k].map((v) => v * SIZE); c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.translate(x, y); DRAW[k](c); c.restore()
  }
  const all = c.getImageData(0, 0, SIZE, SIZE).data, data = new Uint8Array(all.buffer)
  // where nothing is drawn stands the mean colour of the leaves, or the edges would get dark in the small sizes of the picture
  for (const k of Object.keys(CELL) as Cell[]) {
    const [x, y, w, h] = CELL[k].map((v) => v * SIZE), sum = [0, 0, 0, 0]
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) { const a = (j * SIZE + i) * 4; if (data[a + 3] > 128) { sum[0] += data[a]; sum[1] += data[a + 1]; sum[2] += data[a + 2]; sum[3]++ } }
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) { const a = (j * SIZE + i) * 4; if (data[a + 3] < 24) for (let q = 0; q < 3; q++) data[a + q] = sum[q] / sum[3] }
  }
  return data
}

let made: DataTexture | null = null
/** The picture stays for the whole visit, since every place needs it. */
export function leafPicture(): DataTexture {
  if (made) return made
  made = new DataTexture((given.leaves ?? leafBytes()) as Uint8Array<ArrayBuffer>, SIZE, SIZE); made.colorSpace = SRGBColorSpace; made.magFilter = LinearFilter; made.minFilter = LinearMipmapLinearFilter; made.generateMipmaps = true; made.anisotropy = 4; made.needsUpdate = true
  return made
}
