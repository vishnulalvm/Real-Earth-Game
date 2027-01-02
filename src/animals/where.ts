/** Which animals live where, and the spots on which they may stand. Pure calculation: the same square and the same day give the same animals. */
import { COVER, heightIn, ROAD, SURFACE, WATER, type Pack } from '../data/pack'
import { Fields } from '../plants/fields'
import { hash, seeded } from '../plants/random'
import { regionOf } from '../plants/regions'
import type { Name } from './kinds'

/* ---------- the table ---------- */

/** Beside a road; in a field or a meadow; in the yard of a house; at the water; at the edge of a wood; on open land; far from everybody at the edge of a wood. */
export type At = 'road' | 'field' | 'house' | 'water' | 'wood' | 'open' | 'far'
export interface Rule {
  kind: Name; at: At[]; group: [number, number]
  /** How likely a piece of land of 150 x 150 m has such a group, 0..1. */
  chance: number
  /** Only where houses stand close together, or never there. Else: both. */
  town?: 'only' | 'never'
  /** In a loose line, one behind the other. */ line?: boolean
  /** Only on land without a tree and a field. */ bare?: boolean
}
/** Where on Earth: south, north, west, east, and from which height to which. The first that holds the place counts. */
interface Region { name: string; box: [number, number, number, number]; high?: [number, number]; rules: Rule[]; /** What is left when snow lies. Nothing given: only those that are at home in snow. */ snow?: Rule[] }
const r = (kind: Name, at: At[], group: [number, number], chance: number, more: Partial<Rule> = {}): Rule => ({ kind, at, group, chance, ...more })
const out = { town: 'never' } as const, inTown = { town: 'only' } as const
const DOG = r('dog', ['road', 'house'], [1, 2], 0.4), CAT = r('cat', ['house'], [1, 1], 0.35), TOWN_CAT = r('cat', ['house', 'road'], [1, 2], 0.42), DEER = r('deer', ['wood'], [2, 4], 0.32, out), SHEEP = r('sheep', ['field', 'open'], [4, 7], 0.5, out), COW = r('cow', ['field'], [3, 5], 0.4, out), HORSE = r('horse', ['field'], [1, 3], 0.14, out)
const ZEBU = r('zebu', ['road', 'field'], [1, 3], 0.5), GOATS = r('goat', ['road', 'field', 'house'], [2, 4], 0.38), BUFFALO = r('buffalo', ['water'], [1, 3], 0.42, out), REINDEER = r('reindeer', ['open', 'field', 'wood'], [3, 6], 0.5, out), SNOW_DEER = r('deer', ['wood', 'field'], [2, 3], 0.3, out)
/** The dangerous ones, and the deer and boars of their woods. They stand first in a list: only two groups have room on a piece of land. */
const one: [number, number] = [1, 1], SPOTTED = r('sika', ['wood'], [3, 5], 0.16, out), TIGER = r('tiger', ['wood', 'open'], one, 0.09, out), LEOPARD = r('leopard', ['wood', 'open'], one, 0.04, out), BEAR = r('bear', ['wood', 'open'], one, 0.08, out), BOAR = r('boar', ['wood', 'open'], [2, 4], 0.1, out), WOLVES = r('wolf', ['wood', 'open'], [2, 4], 0.06, out), LIONESS = r('lioness', ['open', 'field'], [2, 3], 0.08, out), LION = r('lion', ['open', 'field'], [1, 2], 0.05, out)
const CAPYBARA = r('capybara', ['water'], [2, 5], 0.45, out)
/** The inside of large cities with large parks, which would otherwise count as country with cows: south, north, west, east. */
const CITIES: [string, Region['box']][] = [
  ['Paris', [48.8, 48.92, 2.21, 2.48]], ['London', [51.42, 51.6, -0.28, 0.05]], ['Berlin', [52.44, 52.58, 13.24, 13.52]], ['Vienna', [48.17, 48.25, 16.3, 16.45]], ['Rome', [41.84, 41.96, 12.42, 12.56]],
  ['Madrid', [40.37, 40.48, -3.76, -3.64]], ['Moscow', [55.66, 55.84, 37.48, 37.76]], ['New York', [40.6, 40.88, -74.03, -73.85]], ['Tokyo', [35.6, 35.76, 139.66, 139.84]],
]
export const REGIONS: Region[] = [
  ...CITIES.map(([name, box]): Region => ({ name, box, rules: [TOWN_CAT, r('dog', ['road', 'house'], [1, 1], 0.2)], snow: [] })),
  // --- India ---
  { name: 'hills of south India', box: [8, 12.85, 74.8, 77.6], high: [900, 3000], rules: [r('elephant', ['far'], [2, 3], 0.1, out), TIGER, LEOPARD, SPOTTED, BOAR, r('zebu', ['road', 'field'], [1, 2], 0.25), r('goat', ['road', 'house'], [2, 3], 0.25), DOG, CAT] },
  { name: 'Sri Lanka', box: [5.5, 9.9, 79.6, 82.2], rules: [r('leopard', ['wood', 'open'], one, 0.06, out), BEAR, SPOTTED, BOAR, ZEBU, BUFFALO, GOATS, DOG, CAT] },
  // The only lions outside of Africa.
  { name: 'Gir', box: [20.85, 21.4, 70.3, 71.3], rules: [r('lioness', ['wood', 'open'], [2, 3], 0.08, out), r('lion', ['wood', 'open'], one, 0.06, out), LEOPARD, SPOTTED, ZEBU, BUFFALO, GOATS, DOG, CAT] },
  { name: 'south India', box: [5.5, 20.5, 72, 85], rules: [TIGER, LEOPARD, SPOTTED, BOAR, ZEBU, GOATS, BUFFALO, DOG, CAT] },
  { name: 'high Himalaya', box: [27, 37, 72, 97.5], high: [2300, 9000], rules: [r('goat', ['open', 'field'], [3, 6], 0.4, out), r('sheep', ['open', 'field'], [3, 6], 0.3, out), BEAR, WOLVES, DOG], snow: [r('ibex', ['open', 'field'], [2, 4], 0.25, out), WOLVES] },
  { name: 'desert of Thar', box: [24, 29.5, 68, 74], rules: [r('camel', ['open', 'road'], [2, 4], 0.4, { line: true, town: 'never' }), GOATS, r('zebu', ['road', 'field'], [1, 3], 0.4), DOG] },
  { name: 'India', box: [20.5, 32, 72, 97.5], rules: [TIGER, LEOPARD, r('bear', ['wood'], one, 0.03, out), SPOTTED, BOAR, ZEBU, BUFFALO, GOATS, DOG, CAT] },
  { name: 'Pakistan', box: [23.5, 37, 61, 76], rules: [GOATS, r('buffalo', ['water', 'field'], [2, 4], 0.4, out), CAT, r('camel', ['open'], [2, 3], 0.2, { ...out, bare: true })] },
  // --- the dry lands from Morocco to Iran. No dogs and no pigs ---
  { name: 'green Morocco and Algeria', box: [31.5, 37.4, -10, 11.5], rules: [r('goat', ['field', 'open', 'road'], [3, 6], 0.4, out), SHEEP, TOWN_CAT] },
  { name: 'Israel, Lebanon, Syria', box: [29.4, 37, 34, 42], rules: [r('goat', ['open', 'field'], [3, 6], 0.35, out), SHEEP, TOWN_CAT, r('camel', ['open'], [2, 3], 0.2, { ...out, bare: true })] },
  { name: 'Sahara and Arabia', box: [15.5, 33.5, -17.5, 60], rules: [r('camel', ['open', 'road'], [3, 5], 0.55, { line: true, town: 'never' }), r('goat', ['open', 'road', 'field'], [3, 5], 0.3, out), r('cat', ['house'], [1, 2], 0.42)] },
  { name: 'Turkey, Iraq, Iran', box: [24, 42, 26, 66], rules: [WOLVES, SHEEP, r('goat', ['open', 'field'], [3, 5], 0.3, out), TOWN_CAT] },
  // --- Africa ---
  { name: 'Sahel', box: [10, 15.5, -17.5, 40], rules: [r('zebu', ['field', 'open', 'road'], [2, 5], 0.45, out), GOATS, r('camel', ['open'], [1, 3], 0.15, { ...out, bare: true })] },
  { name: 'South Africa and Namibia, the dry west', box: [-35, -17, 11.5, 26], rules: [r('springbok', ['field', 'open'], [4, 7], 0.45, out), r('dog', ['road', 'house'], [1, 1], 0.32, inTown)] },
  { name: 'South Africa, Botswana, Zimbabwe', box: [-35, -15.5, 20, 33.2], rules: [LION, LIONESS, LEOPARD, r('zebra', ['field', 'open'], [3, 5], 0.3, out), r('springbok', ['field', 'open'], [4, 6], 0.25, out), r('goat', ['road', 'field'], [2, 4], 0.2, out), r('zebu', ['field', 'road'], [1, 3], 0.2, out), r('dog', ['road', 'house'], [1, 1], 0.32, inTown)] },
  { name: 'east Africa', box: [-16, 5, 28, 42], rules: [LION, LIONESS, LEOPARD, r('zebra', ['open', 'field'], [3, 5], 0.22, out), r('zebu', ['field', 'road'], [2, 4], 0.35, out), GOATS, DOG] },
  { name: 'Africa', box: [-27, 15.5, -17.5, 52], rules: [r('lion', ['open', 'field'], [1, 2], 0.03, out), LEOPARD, GOATS, r('zebu', ['field', 'road'], [1, 3], 0.25, out), DOG] },
  // --- Europe ---
  { name: 'Iceland', box: [63, 67, -25, -13], rules: [r('horse', ['field', 'open'], [2, 5], 0.4, out), SHEEP], snow: [r('horse', ['field', 'open'], [2, 4], 0.3, out)] },
  { name: 'the Alps, high', box: [43.8, 48.2, 5.5, 16.5], high: [1750, 5000], rules: [r('ibex', ['open', 'field'], [2, 4], 0.45, out), r('sheep', ['field', 'open'], [4, 7], 0.25, out)], snow: [r('ibex', ['open', 'field'], [2, 4], 0.4, out)] },
  { name: 'the Alps', box: [43.8, 48.2, 5.5, 16.5], high: [650, 1750], rules: [r('cow', ['field'], [3, 5], 0.6, out), r('sheep', ['field'], [3, 6], 0.22, out), DEER, BOAR, CAT], snow: [SNOW_DEER] },
  { name: 'Britain and Ireland', box: [49.9, 60.9, -11, 1.8], rules: [SHEEP, r('cow', ['field'], [2, 4], 0.22, out), DEER, TOWN_CAT, r('dog', ['house'], [1, 1], 0.08, inTown)], snow: [r('sheep', ['field'], [3, 6], 0.35, out), SNOW_DEER] },
  { name: 'south Europe', box: [35, 43.8, -10, 30], rules: [WOLVES, BOAR, r('goat', ['open', 'field'], [3, 5], 0.25, out), SHEEP, r('cat', ['house', 'road'], [1, 2], 0.45), r('dog', ['road'], [1, 1], 0.16, inTown)] },
  { name: 'far north of Europe and Siberia', box: [63, 82, 4, 180], rules: [REINDEER], snow: [REINDEER] },
  { name: 'Europe', box: [43.8, 63, -6, 45], rules: [WOLVES, BOAR, r('bear', ['wood'], one, 0.025, out), DEER, COW, r('sheep', ['field'], [3, 6], 0.16, out), HORSE, TOWN_CAT, r('dog', ['road', 'house'], [1, 1], 0.2, inTown)], snow: [WOLVES, SNOW_DEER] },
  // --- Asia ---
  { name: 'Nara', box: [34.66, 34.71, 135.82, 135.87], rules: [r('sika', ['field', 'wood', 'road', 'house'], [3, 6], 0.75)], snow: [r('sika', ['field', 'wood', 'road'], [2, 4], 0.5)] },
  { name: 'Japan', box: [30, 45.6, 129, 146.5], rules: [BEAR, BOAR, r('sika', ['wood'], [2, 4], 0.4, out), TOWN_CAT], snow: [r('sika', ['wood', 'field'], [2, 3], 0.3, out)] },
  { name: 'Tibet', box: [28, 38, 78, 103], high: [2800, 9000], rules: [WOLVES, r('bear', ['open', 'field'], one, 0.03, out), r('sheep', ['open', 'field'], [4, 7], 0.35, out), r('goat', ['open', 'field'], [3, 5], 0.3, out), r('horse', ['open', 'field'], [1, 3], 0.2, out)] },
  { name: 'steppe', box: [41, 53, 46, 120], rules: [WOLVES, r('horse', ['open', 'field'], [3, 6], 0.4, out), r('sheep', ['open', 'field'], [4, 7], 0.4, out), r('dog', ['road', 'house'], [1, 1], 0.2, inTown)], snow: [WOLVES, r('horse', ['open', 'field'], [2, 5], 0.3, out)] },
  { name: 'Malaysia and Indonesia', box: [-11, 7, 95, 125], rules: [TIGER, r('goat', ['road', 'field', 'house'], [2, 4], 0.3), r('buffalo', ['water'], [1, 2], 0.3, out), TOWN_CAT, r('zebu', ['field'], [1, 3], 0.2, out)] },
  { name: 'south-east Asia', box: [5, 27, 92, 127], rules: [TIGER, LEOPARD, BOAR, BUFFALO, r('zebu', ['field', 'road'], [1, 3], 0.3, out), DOG, CAT] },
  { name: 'China and Korea', box: [27, 54, 100, 135], rules: [r('bear', ['wood'], one, 0.03, out), BOAR, r('goat', ['field', 'open'], [2, 4], 0.2, out), DEER, TOWN_CAT, r('dog', ['road', 'house'], [1, 1], 0.2)], snow: [SNOW_DEER] },
  // --- Australia and the islands ---
  { name: 'New Zealand', box: [-48, -34, 166, 179], rules: [r('sheep', ['field', 'open'], [4, 8], 0.65, out), r('cow', ['field'], [2, 4], 0.2, out), CAT], snow: [r('sheep', ['field', 'open'], [3, 6], 0.3, out)] },
  { name: 'Australia', box: [-44, -10, 112, 154], rules: [r('sheep', ['field', 'open'], [3, 6], 0.35, out), r('cow', ['field', 'open'], [2, 4], 0.25, out), HORSE, r('dog', ['house'], [1, 1], 0.15, inTown), CAT] },
  // --- America ---
  { name: 'the Andes', box: [-40, 11, -81, -62], high: [2300, 7000], rules: [r('llama', ['open', 'field', 'road'], [2, 5], 0.5, out), r('sheep', ['field', 'open'], [3, 5], 0.2, out), DOG], snow: [r('llama', ['open', 'field'], [2, 4], 0.25, out)] },
  { name: 'Brazil and the north of South America', box: [-30, 11, -82, -34], rules: [CAPYBARA, r('zebu', ['field'], [2, 5], 0.35, out), DOG, r('cat', ['house'], [1, 1], 0.2)] },
  { name: 'the south of South America', box: [-56, -30, -76, -48], rules: [COW, SHEEP, r('horse', ['field', 'open'], [1, 3], 0.25, out), r('capybara', ['water'], [2, 4], 0.25, out), DOG], snow: [SNOW_DEER] },
  { name: 'Mexico, central America, the islands', box: [7, 27.5, -118, -59], rules: [r('goat', ['road', 'field'], [2, 4], 0.25, out), r('zebu', ['field'], [2, 4], 0.25, out), HORSE, DOG, CAT] },
  { name: 'Hawaii', box: [18.5, 22.5, -161, -154], rules: [r('goat', ['open', 'field'], [2, 5], 0.3, out), r('horse', ['field'], [1, 2], 0.15, out), CAT] },
  { name: 'far north of America', box: [59, 84, -170, -20], rules: [BEAR, WOLVES, REINDEER], snow: [REINDEER] },
  { name: 'North America', box: [27, 59, -170, -50], rules: [BEAR, WOLVES, DEER, COW, HORSE, r('cat', ['house'], [1, 1], 0.2), r('dog', ['house'], [1, 1], 0.12, inTown)], snow: [WOLVES, SNOW_DEER] },
]
/** Everywhere else: by the climate. */
const ELSE: [number, Rule[]][] = [[24, [r('goat', ['road', 'field', 'open'], [2, 4], 0.3), DOG]], [58, [SHEEP, DEER, CAT]], [84, [REINDEER]]]
/** Wild ones keep far from towns, also from the woods and parks inside of them. */
/** These attack. Nobody comes down beside one. */
export const FIERCE = new Set<Name>(['tiger', 'lion', 'lioness', 'leopard', 'bear', 'wolf', 'boar'])
const SHY = new Set<Name>(['deer', 'elephant', 'ibex', 'reindeer', 'zebra', 'springbok', ...FIERCE])
const SNOWY = new Set<Name>(['ibex', 'deer', 'reindeer', 'sika', 'wolf'])

/** What can be met at a place. `snow`: it lies there now. */
export function animalsAt(lat: number, lon: number, high: number, snow = false): { name: string; rules: Rule[] } {
  if (lat < -58) return { name: 'ice', rules: [] }
  const g = REGIONS.find((g) => lat >= g.box[0] && lat <= g.box[1] && lon >= g.box[2] && lon <= g.box[3] && (!g.high || (high >= g.high[0] && high < g.high[1]))), rules = g?.rules ?? ELSE.find((e) => Math.abs(lat) < e[0])?.[1] ?? []
  return { name: g?.name ?? 'elsewhere', rules: snow ? g?.snow ?? rules.filter((q) => SNOWY.has(q.kind)) : rules }
}

/* ---------- the ground, once painted ---------- */

/** What a cell of about one metre is: nobody may be there; nobody may live there (a road of earth, a path); the edge of a road; the yard of a house; the shore; rows of tea or standing rice, which nobody lets them into; water and walls, where also one does not go that runs for its life or after somebody: a road and a field it crosses. */
export const SHUT = 1, WAY = 2, EDGE = 4, YARD = 8, SHORE = 16, CROP = 32, HARD = 64
/** Metres kept free: from the tar, from a wall (a porch and steps stand before it), from the water. */
export const KEEP = { tar: 0.7, wall: 2.6, water: 0.5 }
/** So near to a wall also an angry one does not come. */
const HIDES = 1.1
/** A square next to another: where its corner lies, in metres from the corner of the other. */
export interface Beside { pack: Pack; x: number; z: number }
export class Floor {
  readonly n: number; readonly cells: Uint8Array; readonly each: number; /** How much of it is covered with houses, and how many they are. */ houses = 0; done = false; private work: Generator<void>
  /** `x`, `z`: its corner in metres of the square; `w`: how wide. `beside`: the squares next to it: a house on the border is written in only one of them. */
  constructor(private pack: Pack, private side: number, readonly x: number, readonly z: number, readonly w: number, private beside: Beside[] = []) { this.n = Math.ceil(w); this.each = w / this.n; this.cells = new Uint8Array(this.n * this.n); this.work = this.paint() }
  /** Paints for so many milliseconds. True when it is ready. */
  go(ms: number): boolean { if (this.done) return true; const end = performance.now() + ms; do { if (this.work.next().done) { this.done = true; break } } while (performance.now() < end); return this.done }
  /** What is at a point, in metres of the square. Outside nobody may be. */
  at(x: number, z: number): number { const i = Math.floor((x - this.x) / this.each), j = Math.floor((z - this.z) / this.each); return i < 0 || j < 0 || i >= this.n || j >= this.n ? SHUT | HARD : this.cells[j * this.n + i] }
  private *paint(): Generator<void> {
    const s = this.side, reach = 12, x0 = this.x - reach, z0 = this.z - reach, x1 = this.x + this.w + reach, z1 = this.z + this.w + reach; let n = 0, ox = 0, oz = 0, part = 0
    /** Lines of a row of points, `each` numbers for one, as [metres from it, what it is there]. */
    const lines = (p: Float32Array, each: number, half: number, marks: [number, number][], closed: boolean) => { const last = p.length - each; for (let i = 0; i <= last; i += each) { const k = i === last ? 0 : i + each; if (i === last && !closed) break; const ax = p[i] * s + ox, az = p[i + each - 1] * s + oz, bx = p[k] * s + ox, bz = p[k + each - 1] * s + oz; if (Math.max(ax, bx) < x0 - half || Math.min(ax, bx) > x1 + half || Math.max(az, bz) < z0 - half || Math.min(az, bz) > z1 + half) continue; for (const [far, bit] of marks) this.stroke(ax, az, bx, bz, half + far, bit) } }
    const outside = (p: Float32Array, each: number) => { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (let i = 0; i < p.length; i += each) { const x = p[i] * s + ox, z = p[i + each - 1] * s + oz; if (x < a) a = x; if (x > b) b = x; if (z < c) c = z; if (z > d) d = z } return b < x0 || a > x1 || d < z0 || c > z1 }
    for (const one of [{ pack: this.pack, x: 0, z: 0 }, ...this.beside]) {
    ox = one.x; oz = one.z; if (ox > x1 || oz > z1 || ox + s < x0 || oz + s < z0) continue
    for (const w of one.pack.waters()) { if (++n % 8 === 0) yield; const each = 3; if (w.line) { for (const g of w.rings) lines(g, each, w.width / 2, [[KEEP.water, SHUT | HARD], [6, SHORE]], false) } else if (w.rings[0] && !outside(w.rings[0], each)) { this.fill(w.rings, each, w.kind === WATER.wetField ? SHUT : SHUT | HARD, ox, oz); if (w.kind !== WATER.wetField) for (const g of w.rings) lines(g, each, 0, [[KEEP.water, SHUT | HARD], [w.kind === WATER.sea ? 0 : 7, SHORE]], true) } }
    for (const q of one.pack.roads()) { if (++n % 8 === 0) yield; if (q.bridge) continue; const soft = q.surface === SURFACE.earth || q.kind === ROAD.path || q.kind === ROAD.track; lines(q.points, 3, q.width / 2, soft ? [[0.4, WAY], [4, EDGE]] : [[KEEP.tar, SHUT], [q.kind <= ROAD.primary || q.kind === ROAD.rail ? 0 : 5, EDGE]], false) }
    for (const h of one.pack.houses()) { if (++n % 6 === 0) yield; const g = h.rings[0]; if (!g || g.length < 6 || outside(g, 2)) continue; part += this.fill(h.rings.slice(0, 1), 2, SHUT | HARD, ox, oz); lines(g, 2, 0, [[KEEP.wall, SHUT], [HIDES, SHUT | HARD], [8, YARD]], true) }
    }
    this.houses = part / this.cells.length
    // Tea stands where the plants put it: their rows reach three metres out of their cover, and keep one metre from a road.
    const plants = plantsOn(this.pack, s), { n: many, each: e, cells } = this; for (let j = 0; j < many; j++) { if (j % 4 === 0) yield; const z = this.z + (j + 0.5) * e; for (let i = 0; i < many; i++) { const x = this.x + (i + 0.5) * e; if (!(cells[j * many + i] & SHUT) && plants.crop(x, z)) cells[j * many + i] |= CROP } }
  }
  private stroke(ax: number, az: number, bx: number, bz: number, r: number, bit: number): void {
    const { n, each: e, cells } = this; ax -= this.x; bx -= this.x; az -= this.z; bz -= this.z; r += e * 0.5; const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - r) / e)), i1 = Math.min(n - 1, Math.floor((Math.max(ax, bx) + r) / e)), j0 = Math.max(0, Math.floor((Math.min(az, bz) - r) / e)), j1 = Math.min(n - 1, Math.floor((Math.max(az, bz) + r) / e)), dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1e-9
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = (i + 0.5) * e - ax, z = (j + 0.5) * e - az, t = Math.min(1, Math.max(0, (x * dx + z * dz) / l2)), u = x - t * dx, v = z - t * dz; if (u * u + v * v <= r * r) cells[j * n + i] |= bit }
  }
  /** Everything inside of the rings, row by row. Returns how many cells. */
  private fill(rings: Float32Array[], step: number, bit: number, ox: number, oz: number): number {
    const { n, each: e, cells, side: s } = this, cuts: number[] = []; let sum = 0
    for (let j = 0; j < n; j++) {
      const z = this.z + (j + 0.5) * e; cuts.length = 0
      for (const p of rings) for (let i = 0, k = p.length - step; i < p.length; k = i, i += step) { const az = p[i + step - 1] * s + oz, bz = p[k + step - 1] * s + oz; if (az > z !== bz > z) cuts.push(p[i] * s + ox + ((z - az) / (bz - az)) * (p[k] - p[i]) * s) }
      cuts.sort((a, b) => a - b); for (let k = 0; k + 1 < cuts.length; k += 2) for (let i = Math.max(0, Math.ceil((cuts[k] - this.x) / e - 0.5)); i < n && (i + 0.5) * e + this.x < cuts[k + 1]; i++) { cells[j * n + i] |= bit; sum++ }
    }
    return sum
  }
}
/** Where tea and rice stand on a square, asked from the plants themselves. */
const STUBBLE = 3, known = new WeakMap<Pack, { crop: (x: number, z: number) => boolean }>()
function plantsOn(pack: Pack, side: number): { crop: (x: number, z: number) => boolean } {
  let k = known.get(pack); if (k) return k
  const cover = pack.cover(), region = regionOf(pack), hills = region.name === 'hills', some = new Set(cover?.cells), h = pack.heights(), rice = some.has(COVER.rice) || (region.rice && some.has(COVER.farmland)) ? new Fields(pack, side, region.rice) : null, leaves = some.has(COVER.tea) || (hills && some.has(COVER.farmland))
  const tea = (x: number, z: number) => { const c = coverAt(pack, x / side, z / side); return c === COVER.tea || (hills && c === COVER.farmland && heightIn(h, pack.n, x / side, z / side) > 1000) }
  k = { crop: (x, z) => { if (leaves && (tea(x, z) || tea(x - 3, z) || tea(x + 3, z) || tea(x, z - 3) || tea(x, z + 3))) return true; const f = rice?.at(x, z); return !!f && f.age !== STUBBLE } }
  known.set(pack, k); return k
}
export const coverAt = (pack: Pack, u: number, v: number): number => { const c = pack.cover(); if (!c || u < 0 || v < 0 || u >= 1 || v >= 1) return 0; return c.cells[Math.floor(v * c.n) * c.n + Math.floor(u * c.n)] }

/** How much of the land within 400 m (four steps) is town, 0..1: a park in the middle of a city is no place for cows. */
export function townAt(squares: Beside[], side: number, x: number, z: number, step = 100): number {
  let n = 0, built = 0; for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { const p = x + i * step, q = z + j * step, l = squares.find((o) => p >= o.x && q >= o.z && p < o.x + side && q < o.z + side); if (!l) continue; const c = coverAt(l.pack, (p - l.x) / side, (q - l.z) / side); n++; if (c === COVER.built || c === COVER.road) built++ }
  return n ? built / n : 0
}

/* ---------- who stands where ---------- */

const FIELD = new Set<number>([COVER.farmland, COVER.grass, COVER.scrub, COVER.bare, COVER.unknown, COVER.palms]), OPEN = new Set<number>([COVER.sand, COVER.bare, COVER.scrub, COVER.rock, COVER.grass, COVER.unknown]), NOT = new Set<number>([COVER.rice, COVER.water, COVER.tea])
/** One animal: metres of the square, its heading in radians, and a number of its own from which everything else of it follows. */
export interface Place { kind: Name; x: number; z: number; yaw: number; seed: number }
export interface Land {
  pack: Pack; side: number; floor: Floor
  /** Metres at a point of the square, trunks near it, and whether the farm lies there. */
  height: (x: number, z: number) => number | null; trunk: (x: number, z: number, r: number) => boolean; farm: (x: number, z: number) => boolean
  /** Where the visitor came down, in metres of the square: never closer than NEAREST to it, those that attack 70 m, elephants 130 m. */
  start?: { x: number; z: number } | null
  /** The squares next to it. */
  beside?: Beside[]
}
export const size = (k: Name): number => WIDE[k] ?? 1.1
const WIDE: Partial<Record<Name, number>> = { dog: 0.55, cat: 0.35, goat: 0.65, sheep: 0.7, capybara: 0.6, springbok: 0.8, sika: 0.9, ibex: 0.8, elephant: 2.6, camel: 1.7, leopard: 0.8, wolf: 0.8, boar: 0.8 }, STEEP: Partial<Record<Name, number>> = { goat: 0.55, sheep: 0.5, ibex: 0.9, deer: 0.5, sika: 0.5, llama: 0.5, reindeer: 0.5, dog: 0.4, cat: 0.4, tiger: 0.5, lion: 0.42, lioness: 0.42, leopard: 0.6, bear: 0.55, wolf: 0.5, boar: 0.5 }

/** Whether this kind may stand there. `at`: the kind of spot it needs; none: only that nothing is in its way. */
export function fits(l: Land, k: Name, x: number, z: number, at?: At): boolean {
  const { floor: f, side: s } = l; if (x < 1 || z < 1 || x > s - 1 || z > s - 1) return false
  const bits = f.at(x, z), w = size(k); if (bits & (at ? SHUT | WAY | CROP : SHUT | CROP)) return false
  for (let i = 0; i < 4; i++) if (f.at(x + (i & 1 ? w : -w) * 0.8, z + (i & 2 ? w : -w) * 0.8) & (SHUT | CROP)) return false
  const c = coverAt(l.pack, x / s, z / s); if (NOT.has(c) && !(bits & (EDGE | YARD | SHORE))) return false
  if (at === 'road' && !(bits & EDGE)) return false
  if (at === 'house' && !(bits & YARD)) return false
  if (at === 'water' && !(bits & SHORE)) return false
  if (at === 'field' && (!FIELD.has(c) || bits & YARD)) return false
  if (at === 'open' && (!OPEN.has(c) || bits & YARD)) return false
  if ((at === 'wood' || at === 'far') && (bits & (YARD | EDGE) || c === COVER.built)) return false
  if (at === 'wood' || at === 'far') { const near = at === 'far' ? 22 : 14; let trees = c === COVER.wood ? 1 : 0, free = c === COVER.wood ? 0 : 1; for (let i = 0; i < 8; i++) { const q = coverAt(l.pack, (x + Math.cos(i * 0.785) * near) / s, (z + Math.sin(i * 0.785) * near) / s); if (q === COVER.wood) trees++; else free++ } if (trees < 2 || free < 2) return false }
  if (l.start) { const d = Math.hypot(x - l.start.x, z - l.start.z); if (d < (at === 'far' ? 130 : FIERCE.has(k) ? 70 : NEAREST)) return false }
  if (l.farm(x, z)) return false
  const d = 0.9 + w * 0.6, a = l.height(x - d, z), b = l.height(x + d, z), e = l.height(x, z - d), g = l.height(x, z + d); if (a === null || b === null || e === null || g === null || Math.hypot(b - a, g - e) / (2 * d) > (STEEP[k] ?? 0.32)) return false
  return !l.trunk(x, z, w * 0.75 + 0.25)
}

/** Is there no house between two points, in metres of the square? */
function open(l: Land, ax: number, az: number, bx: number, bz: number): boolean {
  const s = l.side, cross = (px: number, pz: number, qx: number, qz: number, x: number, z: number) => (qx - px) * (z - pz) - (qz - pz) * (x - px)
  for (const one of [{ pack: l.pack, x: 0, z: 0 }, ...(l.beside ?? [])]) for (const h of one.pack.houses()) {
    const g = h.rings[0]; if (!g) continue
    for (let i = 0; i < g.length; i += 2) {
      const k = (i + 2) % g.length, cx = g[i] * s + one.x, cz = g[i + 1] * s + one.z, dx = g[k] * s + one.x, dz = g[k + 1] * s + one.z
      if (cross(ax, az, bx, bz, cx, cz) > 0 !== cross(ax, az, bx, bz, dx, dz) > 0 && cross(cx, cz, dx, dz, ax, az) > 0 !== cross(cx, cz, dx, dz, bx, bz) > 0) return false
    }
  }
  return true
}
/** Metres from where the visitor comes down to the nearest animal. */
export const NEAREST = 9
/** Finds the groups of one piece of land, a few tries at a time. */
export class Finder {
  readonly places: Place[] = []; done = false; private i = 0; private tries = 0; private groups = 0; private lots: () => number; private left = 0; private rule: Rule | null = null; private at: At = 'field'; private cx = 0; private cz = 0; private yaw = 0; private misses = 0; private readonly town: boolean; private readonly wild: boolean; private readonly lonely: boolean
  /** `seed`: of the square, the piece and the day. `ring`: only so near to and so far from a point: for a first group that one sees on coming down. */
  constructor(private l: Land, private rules: Rule[], private seed: number, private most = 2, private ring?: { x: number; z: number; from: number; to: number; /** Where the visitor looks. */ yaw: number }) { this.lots = seeded(seed); const f = l.floor, all = [{ pack: l.pack, x: 0, z: 0 }, ...(l.beside ?? [])], mx = f.x + f.w / 2, mz = f.z + f.w / 2, around = townAt(all, l.side, mx, mz); this.town = f.houses > 0.13 || around > 0.42; this.wild = f.houses < 0.07 && around < 0.3; this.lonely = f.houses < 0.03 && around < 0.12 && townAt(all, l.side, mx, mz, 230) < 0.2; if (ring) this.rules = this.usual() }
  /** For the first group: the kinds in an order by lot, the likely ones first, and all of them wanted. Each is there twice, see step(). */
  private usual(): Rule[] { const all = this.rules.filter((q) => q.kind !== 'elephant' && !FIERCE.has(q.kind) && this.may(q)).map((q) => ({ q, l: this.lots() ** (1 / Math.max(q.chance, 0.01)) })).sort((a, b) => b.l - a.l).map(({ q }) => ({ ...q, chance: 1 })); return [...all, ...all] }
  private may(q: Rule): boolean { return q.town === 'only' ? this.town : q.town === 'never' ? (SHY.has(q.kind) ? this.lonely : this.wild) : true }
  /** One try. True when all is found. */
  step(): boolean {
    if (this.done) return true
    const { l, lots } = this, f = l.floor
    if (!this.rule) {
      if (this.i >= this.rules.length || this.groups >= this.most) return (this.done = true)
      const q = this.rules[this.i++]; this.lots = seeded(hash(this.seed, this.i, 7)); const wanted = this.lots() < q.chance, other = !this.may(q), far = q.at[0] === 'far' && f.houses > 0.004; if (!wanted || other || far) return false
      this.rule = q; this.tries = 0; this.left = 0; return false
    }
    const q = this.rule
    if (!this.left) {
      // The middle of the group.
      // The first group: at first every kind is tried where the visitor sees it at once, near and to one side, so that the person does not stand before it, and with no house between; then anywhere around.
      const ring = this.ring, seen = !!ring && this.i <= this.rules.length / 2, n = ++this.tries; if (n > (ring ? 90 : 44)) { this.rule = null; return false }
      this.at = q.at[n % q.at.length]; const aside = lots() - 0.5, a = ring ? ring.yaw - Math.PI / 2 + (seen ? aside + Math.sign(aside) * 0.13 : aside * (n < 40 ? 2.6 : 6.283)) : 0, d = ring ? ring.from + (ring.to - ring.from) * lots() * (seen && n < 60 ? 0.45 : 1) : 0
      const x = ring ? ring.x + Math.cos(a) * d : f.x + lots() * f.w, z = ring ? ring.z + Math.sin(a) * d : f.z + lots() * f.w
      if (q.bare && !OPEN.has(coverAt(l.pack, x / l.side, z / l.side))) return false
      if (!fits(l, q.kind, x, z, this.at) || (seen && !open(l, ring!.x, ring!.z, x, z))) return false
      this.cx = x; this.cz = z; this.yaw = lots() * 6.283; this.left = q.group[0] + Math.floor(lots() * (q.group[1] - q.group[0] + 1)); this.misses = 0; this.groups++; this.put(q.kind, x, z); return false
    }
    // The others around it, or one behind the other.
    const n = this.places.length, w = size(q.kind), a = lots() * 6.283, d = w * (2.4 + lots() * (2.5 + this.misses * 0.2)), last = this.places[n - 1], x = q.line ? last.x + Math.sin(this.yaw) * (w * 2.7 + lots() * 2) + (lots() - 0.5) * w : this.cx + Math.cos(a) * d * 1.25, z = q.line ? last.z - Math.cos(this.yaw) * (w * 2.7 + lots() * 2) + (lots() - 0.5) * w : this.cz + Math.sin(a) * d * 1.25
    if (fits(l, q.kind, x, z, q.at.length > 1 && !q.line ? undefined : q.line ? undefined : this.at) && !this.places.some((p) => Math.hypot(p.x - x, p.z - z) < w + size(p.kind) + 0.4)) { this.put(q.kind, x, z); return false }
    if (++this.misses > 18) { this.left = 0; this.rule = null }
    return false
  }
  private put(kind: Name, x: number, z: number): void { const { lots } = this, line = this.rule!.line; this.places.push({ kind, x, z, yaw: line ? this.yaw + (lots() - 0.5) * 0.35 : lots() * 6.283, seed: (lots() * 4294967296) >>> 0 }); if (--this.left <= 0) { this.left = 0; this.rule = null } }
}
/** The day, as a number: animals stand somewhere else tomorrow. */
export const dayOf = (at: Date): number => Math.floor(at.getTime() / 864e5)
