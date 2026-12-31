/**
 * Reads a land package, format 1: see LAND PACKAGE in contract.txt. It comes over the net, so nothing in it is believed before it is checked:
 * a bad package gives a PackError with a sentence, never anything else. Reading is lazy, so the same bytes can be read again in another thread for next to nothing.
 * Places in a package are shares of the square: 0,0 is its north-west corner, 1,1 its south-east corner. Heights and widths are metres.
 */
export class PackError extends Error { override name = 'PackError' }
const bad = (why: string): never => { throw new PackError(why) }

export const ROAD = { trunk: 0, primary: 1, secondary: 2, tertiary: 3, small: 4, service: 5, track: 6, path: 7, rail: 8 } as const
export const SURFACE = { tar: 0, concrete: 1, earth: 2, paving: 3 } as const
export const HOUSE = { house: 0, shop: 1, public: 2, religious: 3, industry: 4, shed: 5 } as const
export const ROOF = { flat: 0, tiles: 1, metal: 2 } as const
export const WATER = { river: 0, lake: 1, sea: 2, stream: 3, canal: 4, wetField: 5 } as const
export const COVER = { unknown: 0, farmland: 1, rice: 2, wood: 3, grass: 4, built: 5, sand: 6, rock: 7, water: 8, tea: 9, palms: 10, bare: 11, scrub: 12, road: 13 } as const

/** `points`: x, y, z one after another; x and z are shares of the square, y is metres. */
export interface Road { kind: number; surface: number; bridge: boolean; width: number; name: string; points: Float32Array }
/** `rings`: x, z one after another. The first is the outside, clockwise on the map; the others are holes. */
export interface House { kind: number; floors: number; roof: number; colour: number; floor: number; height: number; seed: number; rings: Float32Array[] }
/** `rings`: x, y, z one after another. A line has one ring that is not closed, and its width counts. */
export interface Water { kind: number; line: boolean; width: number; level: number; rings: Float32Array[] }
export interface Name { kind: number; x: number; z: number; text: string }
export interface Cover { n: number; cells: Uint8Array }
export interface Picture { width: number; height: number; rgb: Uint8Array }
export interface Source { layer: string; name: string; date?: string; credit: string; quality?: number }

export interface Pack {
  bytes: ArrayBuffer
  x: number; y: number; version: number
  /** 0..100 */
  quality: { height: number; picture: number; map: number; all: number }
  /** The true side in metres at its middle. For drawing take the one fixed side of the visit instead. */
  side: number
  /** Points of the heights along a side, 257, without the outer ring. */
  n: number
  /** Metres, (n + 2) x (n + 2), row by row from the north, with the outer ring that belongs to the neighbours: point (i, j) of the square is at (j + 1) * (n + 2) + i + 1. */
  heights: () => Float32Array
  picture: () => Picture | null
  roads: () => Road[]
  houses: () => House[]
  waters: () => Water[]
  cover: () => Cover | null
  names: () => Name[]
  sources: () => Source[]
}

/** Reads on from a place, and never beyond the end of its section. */
class Reader {
  private view: DataView
  constructor(private buffer: ArrayBuffer, private at: number, private end: number, private what: string) { this.view = new DataView(buffer) }
  private take(n: number): number { const a = this.at; if (n < 0 || a + n > this.end) bad(`the ${this.what} end too early`); this.at += n; return a }
  u8(): number { return this.view.getUint8(this.take(1)) }
  u16(): number { return this.view.getUint16(this.take(2), true) }
  u32(): number { return this.view.getUint32(this.take(4), true) }
  f32(): number { const v = this.view.getFloat32(this.take(4), true); return Number.isFinite(v) ? v : bad(`the ${this.what} have a wrong number`) }
  /** A list of so many things, each at least `least` bytes long: a wrong count must not take all memory. */
  count(n: number, least: number): number { return n * least > this.end - this.at ? bad(`the ${this.what} end too early`) : n }
  floats(n: number): Float32Array { this.count(n, 4); const out = new Float32Array(n); for (let i = 0; i < n; i++) out[i] = this.f32(); return out }
  bytes(n: number): Uint8Array { const a = this.take(n); return new Uint8Array(this.buffer, a, n) }
}

export function readPack(bytes: ArrayBuffer): Pack {
  if (bytes.byteLength < 32) bad('this is no land package')
  const v = new DataView(bytes), text = (at: number) => String.fromCharCode(v.getUint8(at), v.getUint8(at + 1), v.getUint8(at + 2), v.getUint8(at + 3))
  if (text(0) !== 'REW1') bad('this is no land package')
  if (v.getUint16(4, true) !== 1) bad('the package has a form that this page does not know')
  const [z, x, y] = [v.getUint32(8, true), v.getUint32(12, true), v.getUint32(16, true)]
  if (z !== 15 || x >= 32768 || y >= 32768) bad('the package is for no square')
  const parts = new Map<string, [number, number]>()
  for (let i = 0; i < v.getUint16(6, true); i++) {
    const at = 32 + i * 16; if (at + 16 > bytes.byteLength) bad('the list of parts ends too early')
    const [from, long] = [v.getUint32(at + 4, true), v.getUint32(at + 8, true)]
    if (from + long > bytes.byteLength) bad('a part reaches beyond the end')
    parts.set(text(at), [from, from + long])
  }
  const read = (tag: string, what: string) => { const p = parts.get(tag); return p ? new Reader(bytes, p[0], p[1], what) : null }
  const side = v.getFloat32(28, true); if (!(side > 1 && side < 2000)) bad('the package has a wrong size')

  const h = read('HGT ', 'heights') ?? bad('the heights are missing')
  const n = h.u32(), base = h.f32(), step = h.f32(), wide = n + 2
  if (n < 2 || n > 1025 || (n - 1) & (n - 2) || !(step > 0 && step <= 10) || Math.abs(base) > 20_000) bad('the heights have a wrong scale')
  const raw = h.bytes(wide * wide * 2)
  const p = read('PIC ', 'picture'); let picture: Picture | null = null
  if (p) { const [w, hi] = [p.u32(), p.u32()]; if (!w || !hi || w > 4096 || hi > 4096) bad('the picture has a wrong size'); picture = { width: w, height: hi, rgb: p.bytes(w * hi * 3) } }

  const once = <T>(make: () => T) => { let made: { it: T } | null = null; return () => (made ??= { it: make() }).it }
  const names = once(() => {
    const r = read('NAME', 'names'), out: Name[] = []; if (!r) return out
    const words = new TextDecoder()
    for (let k = r.count(r.u32(), 12); k > 0; k--) { const kind = r.u8(); r.u8(); const long = r.u16(), at = { x: r.f32(), z: r.f32() }; out.push({ kind, ...at, text: words.decode(r.bytes(long)) }) }
    return out
  })
  const rings = (r: Reader, each: number) => { const out: Float32Array[] = []; const k = r.u16(); r.u16(); for (let i = 0; i < k; i++) { const points = r.u16(); r.u16(); out.push(r.floats(points * each)) } return out }
  return {
    bytes, x, y, version: v.getUint32(20, true), side, n,
    quality: { height: v.getUint8(24), picture: v.getUint8(25), map: v.getUint8(26), all: v.getUint8(27) },
    heights: once(() => { const out = new Float32Array(wide * wide); for (let i = 0; i < out.length; i++) out[i] = base + step * (raw[i * 2] | (raw[i * 2 + 1] << 8)); return out }),
    picture: () => picture,
    names,
    roads: once(() => {
      const r = read('ROAD', 'roads'), out: Road[] = []; if (!r) return out
      for (let k = r.count(r.u32(), 12); k > 0; k--) {
        const kind = r.u8(), surface = r.u8(), flags = r.u8(); r.u8(); const width = r.f32(), points = r.u16(), name = r.u16()
        out.push({ kind, surface, bridge: (flags & 1) === 1, width, name: names()[name]?.text ?? '', points: r.floats(points * 3) })
      }
      return out
    }),
    houses: once(() => {
      const r = read('BLDG', 'houses'), out: House[] = []; if (!r) return out
      for (let k = r.count(r.u32(), 20); k > 0; k--) { const kind = r.u8(), floors = r.u8(), roof = r.u8(), colour = r.u8(); out.push({ kind, floors, roof, colour, floor: r.f32(), height: r.f32(), seed: r.u32(), rings: rings(r, 2) }) }
      return out
    }),
    waters: once(() => {
      const r = read('WATR', 'waters'), out: Water[] = []; if (!r) return out
      for (let k = r.count(r.u32(), 16); k > 0; k--) { const kind = r.u8(), form = r.u8(); r.u16(); out.push({ kind, line: form === 1, width: r.f32(), level: r.f32(), rings: rings(r, 3) }) }
      return out
    }),
    cover: once(() => { const r = read('AREA', 'ground cover'); if (!r) return null; const k = r.u32(); if (k < 1 || k > 1024) bad('the ground cover has a wrong size'); return { n: k, cells: r.bytes(k * k) } }),
    sources: once(() => { const s = parts.get('SRC '); if (!s) return []; try { const l: unknown = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, s[0], s[1] - s[0]))); return Array.isArray(l) ? l as Source[] : [] } catch { return [] } }),
  }
}

/** The height at a share of the square, 0..1, on the very triangles that are drawn and walked on: each cell is parted from its north-east to its south-west corner. */
export function heightIn(heights: Float32Array, n: number, u: number, v: number): number {
  const m = n - 1, x = Math.min(Math.max(u, 0), 1) * m, y = Math.min(Math.max(v, 0), 1) * m
  const i = Math.min(Math.floor(x), m - 1), j = Math.min(Math.floor(y), m - 1), fu = x - i, fv = y - j
  const at = (j + 1) * (n + 2) + i + 1, a = heights[at], d = heights[at + 1], b = heights[at + n + 2], e = heights[at + n + 3]
  return fu + fv <= 1 ? a + (d - a) * fu + (b - a) * fv : e + (b - e) * (1 - fu) + (d - e) * (1 - fv)
}
