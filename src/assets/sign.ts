/** Boards with writing on them: shop signs and billboards. The server writes no letters, so the 3D file says only what stands there (extras.sign, see SHOPS AND BILLBOARDS in contract.txt), and here it is written with the letters of this computer: in every language that it knows. */
import { CanvasTexture, Color, SRGBColorSpace, type Material, type Mesh, type MeshStandardMaterial, type Object3D, type Texture } from 'three'

export interface Line { text: string; /** Its share of the height. */ size: number; color: string; bold: boolean }
export interface SignText { wide: number; high: number; color: string; border: string | null; align: 'left' | 'center' | 'right'; lines: Line[]; art: { path: string; color: string }[]; picture: 'full' | 'left' | 'top' | null; lit: boolean }
export interface Box { x: number; y: number; w: number; h: number }

const COLOUR = /^#[\da-f]{6}$/i, PATH = /^[MmLlHhVvCcSsQqTtAaZz\d\s,.+\-eE]*$/, LINES = 6, ART = 40
const colour = (v: unknown, or: string): string => (typeof v === 'string' && COLOUR.test(v) ? v : or), number = (v: unknown, lo: number, hi: number, or: number): number => (typeof v === 'number' && v >= lo && v <= hi ? v : or)
/** What stands on a sign. Anything strange in it is left out. null: this is no sign. */
export function readSign(raw: unknown): SignText | null {
  const o = raw as Record<string, unknown> | null; if (!o || typeof o !== 'object' || typeof o.wide !== 'number' || typeof o.high !== 'number' || !(o.wide > 0.01) || !(o.high > 0.01) || o.wide > 100 || o.high > 100) return null
  const objects = (v: unknown, most: number) => (Array.isArray(v) ? v.slice(0, most) : []).filter((l): l is Record<string, unknown> => !!l && typeof l === 'object')
  return {
    wide: o.wide, high: o.high, color: colour(o.color, '#ffffff'), border: o.border === null || o.border === undefined ? null : colour(o.border, '#222222'), align: o.align === 'left' || o.align === 'right' ? o.align : 'center', lit: o.lit === true, picture: o.picture === 'full' || o.picture === 'left' || o.picture === 'top' ? o.picture : null,
    lines: objects(o.lines, LINES).flatMap((l) => (typeof l.text === 'string' && l.text.trim() ? [{ text: l.text.trim().slice(0, 160), size: number(l.size, 0.1, 10, 1), color: colour(l.color, '#1b1b1d'), bold: l.bold === true }] : [])),
    // Only what a path is made of gets to the browser.
    art: objects(o.art, ART).flatMap((a) => (typeof a.path === 'string' && a.path.length <= 6000 && PATH.test(a.path) ? [{ path: a.path, color: colour(a.color, '#1b1b1d') }] : [])),
  }
}

/** Where picture and writing go, in points. `has`: there is a picture, or something drawn in its place. */
export function parts(s: SignText, W: number, H: number, has: boolean): { picture: Box | null; words: Box } {
  const edge = Math.min(W, H) * (s.border ? 0.09 : 0.06), all = { x: edge, y: edge, w: W - edge * 2, h: H - edge * 2 }; if (!has) return { picture: null, words: all }
  if (s.picture === 'left') { const w = Math.min(all.h, all.w * (s.lines.length ? 0.45 : 1)); return { picture: { ...all, w: s.lines.length ? w : all.w }, words: { ...all, x: all.x + w + edge, w: all.w - w - edge } } }
  if (s.picture === 'top') { const h = s.lines.length ? all.h * 0.58 : all.h; return { picture: { ...all, h }, words: { ...all, y: all.y + h + edge * 0.6, h: all.h - h - edge * 0.6 } } }
  // Over the whole board: the writing stands in the lower part of it.
  return { picture: { x: 0, y: 0, w: W, h: H }, words: s.picture === 'full' && s.lines.length ? { ...all, y: H * 0.62, h: H * 0.38 - edge } : all }
}
/** How large each line can be: all of them fill the height, each by its share, and none is broader than its place. `measure`: how broad a line is with letters of 100 points. */
export function fit(lines: Line[], box: Box, measure: (l: Line) => number): { line: Line; size: number; y: number }[] {
  const all = lines.reduce((n, l) => n + l.size, 0); if (!all) return []
  const sizes = lines.map((l) => Math.min((box.h * l.size) / all / 1.22, (box.w / Math.max(measure(l), 1)) * 100)), high = sizes.reduce((n, s) => n + s * 1.22, 0), rest = Math.max(box.h - high, 0), gap = rest / (lines.length + 1)
  let y = box.y + Math.min(gap, rest / 2); if (lines.length === 1) y = box.y + rest / 2
  return lines.map((line, i) => { const at = y + (sizes[i] * 1.22) / 2; y += sizes[i] * 1.22 + (lines.length > 1 ? gap : 0); return { line, size: sizes[i], y: at } })
}

const FONT = `-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Noto Sans', 'Noto Sans Malayalam', 'Noto Sans Devanagari', 'Noto Sans Tamil', 'Noto Sans Arabic', sans-serif`
const fontOf = (l: Line, size: number) => `${l.bold ? 700 : 500} ${size}px ${FONT}`
type Picture = CanvasImageSource & { width: number; height: number }
/** `cover`: it fills its place and is cut, else all of it is seen. */
function lay(c: CanvasRenderingContext2D, p: Picture, b: Box, cover: boolean): void {
  const k = (cover ? Math.max : Math.min)(b.w / p.width, b.h / p.height), w = p.width * k, h = p.height * k; c.save(); c.beginPath(); c.rect(b.x, b.y, b.w, b.h); c.clip(); c.drawImage(p, b.x + (b.w - w) / 2, b.y + (b.h - h) / 2, w, h); c.restore()
}
export function write(c: CanvasRenderingContext2D, s: SignText, W: number, H: number, picture: Picture | null): void {
  const { picture: at, words } = parts(s, W, H, !!picture || s.art.length > 0); c.fillStyle = s.color; c.fillRect(0, 0, W, H)
  if (at) {
    if (picture) lay(c, picture, at, s.picture === 'full')
    else { const side = Math.min(at.w, at.h); c.save(); c.translate(at.x + (at.w - side) / 2, at.y + (at.h - side) / 2); c.scale(side / 100, side / 100); c.beginPath(); c.rect(0, 0, 100, 100); c.clip(); for (const a of s.art) { c.fillStyle = a.color; c.fill(new Path2D(a.path)) } c.restore() }
    // On a picture the writing needs a quiet ground.
    if (picture && s.picture === 'full' && s.lines.length) { c.globalAlpha = 0.8; c.fillStyle = s.color; c.fillRect(0, words.y - H * 0.03, W, H - words.y + H * 0.03); c.globalAlpha = 1 }
  }
  c.textBaseline = 'middle'; c.textAlign = s.align
  const x = s.align === 'left' ? words.x : s.align === 'right' ? words.x + words.w : words.x + words.w / 2
  for (const { line, size, y } of fit(s.lines, words, (l) => { c.font = fontOf(l, 100); return c.measureText(l.text).width })) { c.font = fontOf(line, size); c.fillStyle = line.color; c.fillText(line.text, x, y) }
  if (s.border) { const w = Math.min(W, H) * 0.03; c.strokeStyle = s.border; c.lineWidth = w; c.strokeRect(w, w, W - w * 2, H - w * 2) }
}

/** Points for a metre, and the most and least on the long side: it can be read while one drives by, and a phone can hold several. */
const FINE = 256, MOST = 1024, LEAST = 192
/** By day a sign shines so much by itself: most of them hang under a roof, and in its shade nobody could read them. */
const SHADE = 0.24
export interface Signs { /** 0 day .. 1 night: then only those with a light shine. */ night: (v: number) => void; free: () => void; readonly many: number }
/** Writes on all signs of a thing that was just read from its file. */
export function writeSigns(thing: Object3D): Signs {
  const made: Texture[] = [], paints: { paint: MeshStandardMaterial; lit: boolean }[] = [], seen = new Set<Material>()
  thing.traverse((o) => { const m = o as Mesh; if (!m.isMesh) return; for (const k of Array.isArray(m.material) ? m.material : [m.material]) {
    if (seen.has(k)) continue; seen.add(k); const s = readSign(k.userData.sign), paint = k as MeshStandardMaterial; if (!s) continue
    const long = Math.max(s.wide, s.high), points = Math.min(Math.max(long * FINE, LEAST), MOST) / long, canvas = document.createElement('canvas'); canvas.width = Math.max(8, Math.round(s.wide * points)); canvas.height = Math.max(8, Math.round(s.high * points))
    const c = canvas.getContext('2d'); if (!c) continue; const old = paint.map, image = old?.image as Picture | undefined
    write(c, s, canvas.width, canvas.height, s.picture && image?.width ? image : null)
    // As in every 3D file of this kind, 0,0 is the upper left corner.
    const map = new CanvasTexture(canvas); map.flipY = false; map.colorSpace = SRGBColorSpace; map.anisotropy = 8; made.push(map); paint.map = map; paint.color = new Color('#ffffff'); paint.vertexColors = false; old?.dispose()
    if (paint.emissive) { paint.emissive = new Color('#ffffff'); paint.emissiveMap = map; paint.emissiveIntensity = SHADE; paints.push({ paint, lit: s.lit }) } paint.needsUpdate = true
  } })
  let was = -1; return { many: made.length, night(v) { if (Math.abs(v - was) < 0.01) return; was = v; for (const { paint, lit } of paints) paint.emissiveIntensity = SHADE + ((lit ? 0.85 : 0.02) - SHADE) * v }, free() { for (const t of made) t.dispose() } }
}
