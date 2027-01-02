/**
 * The words with which an AI describes a plant of the game, and how a plant comes out of them. The server reads this file too (it checks the words and draws the pictures), so there is no three.js
 * and nothing of the browser in it. The forms are in contract.txt under THE THINGS OF THE GAME ITSELF.
 */
import { BUILT, CELL, formOf, leavesAt, stemAt, type Cell, type Cluster, type Form, type Grown, type Kind, type Shape, type Tone } from './shapes.ts'

export const GROWS = ['palm', 'banana', 'tree', 'fir', 'free'] as const
export type Grows = (typeof GROWS)[number]
/** The pictures of leaves, as an AI calls them. The last three are pale and take any colour. */
export const LEAF: Record<string, Cell> = { mango: 'mango', feather: 'rain', oak: 'oak', small: 'birch', fine_feather: 'acacia', oval: 'bush', needles: 'fir', twigs: 'twig', hibiscus: 'flower', palm_leaf: 'frond', banana_leaf: 'banana', pale: 'pale', narrow: 'blade', blossom: 'blossom' }
export const BARK: Record<string, Cell> = { rough: 'bark', rings: 'rings', smooth: 'white' }
/** The mean colour of each picture, linear. node tools/leaves.mjs says it. */
const MEAN: Record<Cell, Tone> = {
  frond: [0.084, 0.147, 0.024], banana: [0.114, 0.249, 0.03], mango: [0.088, 0.154, 0.026], rain: [0.115, 0.181, 0.034], oak: [0.095, 0.158, 0.029], birch: [0.145, 0.215, 0.04], fir: [0.033, 0.082, 0.026], acacia: [0.173, 0.211, 0.058], bush: [0.103, 0.186, 0.029],
  flower: [0.228, 0.097, 0.02], tea: [0.093, 0.163, 0.026], twig: [0.262, 0.228, 0.095], bark: [0.157, 0.115, 0.076], rings: [0.266, 0.22, 0.161], white: [1, 1, 1], blossom: [0.568, 0.556, 0.539], pale: [0.616, 0.615, 0.578], blade: [0.581, 0.58, 0.542],
}

/** `n` a number, `i` a whole one, `c` a colour, `b` yes or no, or one of a list. `of`: for which ways of growing. */
export interface Word { is: 'n' | 'i' | 'c' | 'b' | readonly string[]; of: readonly Grows[]; from?: number; to?: number; say: string }
const ALL = GROWS, TREE = ['tree'] as const, PALM = ['palm'] as const
export const GROWTH: Record<string, Word> = {
  seed: { is: 'i', of: ALL, from: 0, to: 9999, say: 'Any whole number: another one gives another plant of the same kind.' },
  height: { is: 'n', of: ALL, from: 0.2, to: 45, say: 'Metres. palm: to the top of the trunk, the leaves go higher. banana: of the tallest stem without its leaves. Others: of the whole plant.' },
  lean: { is: 'n', of: PALM, from: 0, to: 8, say: 'palm: so many metres the top is beside the foot.' },
  stems: { is: 'i', of: ['banana'], from: 1, to: 6, say: 'banana: stems in the clump.' },
  trunk_radius: { is: 'n', of: ALL, from: 0.01, to: 2.5, say: 'Metres, half the thickness of the trunk. free: stops a person, 0.01 for none.' },
  trunk_color: { is: 'c', of: ['palm', 'banana', 'tree', 'fir'], say: 'Colour of the bark.' },
  bark: { is: Object.keys(BARK), of: ['palm', 'tree'], say: 'rough, rings (palms, birch) or smooth.' },
  fork: { is: 'n', of: TREE, from: 0, to: 30, say: 'tree: height in metres where the first branches leave the trunk. 0: a bush without a trunk.' },
  crown_width: { is: 'n', of: ['tree', 'fir', 'free'], from: 0.3, to: 36, say: 'Metres, the whole width of the crown.' },
  crown_height: { is: 'n', of: TREE, from: 0.2, to: 30, say: 'tree: metres from the lowest leaves to the top.' },
  flat: { is: 'b', of: TREE, say: 'tree: true for a thin roof of leaves on top, like an acacia or a flamboyant.' },
  clouds: { is: 'i', of: TREE, from: 1, to: 26, say: 'tree: clouds of leaves in the crown, each at the end of a branch.' },
  cloud_size: { is: 'n', of: TREE, from: 0.15, to: 1, say: 'tree: size of a cloud as a share of half the crown, 0.46 is usual. Smaller: one sees through the crown.' },
  cards: { is: 'i', of: TREE, from: 4, to: 110, say: 'tree: bunches of leaves in each cloud. clouds x cards x 2 are triangles.' },
  card_size: { is: 'n', of: TREE, from: 0.1, to: 4, say: 'tree: metres, how wide one bunch of leaves is. 1.5 for large trees, 0.6 for bushes.' },
  leaf: { is: Object.keys(LEAF), of: TREE, say: 'tree: which leaves. mango: long and dark. feather, fine_feather: small leaves on both sides of a stalk. oak: with lobes. small: light and round. oval: as on most bushes. needles. twigs: bare. hibiscus: with red flowers. pale (round), narrow (long, as on bamboo, willow or eucalyptus), blossom: pale, for any colour.' },
  leaf_color: { is: 'c', of: ['palm', 'banana', 'tree', 'fir'], say: 'Mean colour of the leaves as they are in real life, for example "#4a6b2a". Only pale, narrow and blossom take colours far from green.' },
  leaves: { is: 'i', of: ['palm', 'banana'], from: 2, to: 44, say: 'palm: leaves in the crown, 20 to 30. banana: on each stem, 7 to 11.' },
  leaf_length: { is: 'n', of: ['palm', 'banana'], from: 0.2, to: 9, say: 'Metres of one leaf.' },
  leaf_width: { is: 'n', of: ['palm', 'banana'], from: 0.05, to: 3, say: 'Metres of one leaf, across.' },
  old_leaves: { is: 'i', of: PALM, from: 0, to: 14, say: 'palm: dry brown leaves that hang down along the trunk.' },
  flowers: { is: 'n', of: TREE, from: 0, to: 0.9, say: 'tree: share of the outer bunches that are in flower, 0 to 0.9.' },
  flower_color: { is: 'c', of: TREE, say: 'tree: colour of the flowers. Left out: red hibiscus.' },
  fruits: { is: 'i', of: ['palm', 'tree'], from: 0, to: 60, say: 'Number of fruits. palm: under the leaves. tree: in the crown.' },
  fruit_size: { is: 'n', of: ['palm', 'tree'], from: 0.02, to: 0.8, say: 'Metres, how thick a fruit is: coconut 0.28, mango 0.1, jackfruit 0.35.' },
  fruit_long: { is: 'n', of: ['palm', 'tree'], from: 0.5, to: 5, say: 'How long a fruit is for its thickness: 1 a ball, 1.6 a jackfruit.' },
  fruit_color: { is: 'c', of: ['palm', 'tree'], say: 'Colour of the fruits. palm, left out: green and brown nuts.' },
  fruit_on_trunk: { is: 'b', of: TREE, say: 'tree: true when they grow out of the trunk, as on a jackfruit tree.' },
}
export type Value = number | string | boolean
/** What an AI wrote, after the server checked it. */
export interface PlantRecipe { grows: Grows; clusters?: Bunch[]; variants?: Record<string, Value>[]; [word: string]: unknown }
/** Leaves at any place. `size`: whole width, height and depth. */
export interface Bunch { at: [number, number, number]; size: [number, number, number]; leaf: string; color: string; cards: number; card_size: number; flutter?: number }
/** What the server made of the parts: see contract.txt. */
export interface Piece { p: string; n: string; c: string; i: string; g: [number, number][] }
export interface PlantMesh { fine: Piece; coarse: Piece }

const light = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), dark = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)
export const linearOf = (hex: string): [number, number, number] => [1, 3, 5].map((k) => light(parseInt(hex.slice(k, k + 2), 16) / 255)) as [number, number, number]
const toneOf = (hex: string, cell: Cell): Tone => linearOf(hex).map((v, k) => Math.min(2, v / MEAN[cell][k])) as [number, number, number]
const hexOf = (t: Tone, cell: Cell): string => `#${t.map((v, k) => Math.round(Math.min(1, dark(v * MEAN[cell][k])) * 255).toString(16).padStart(2, '0')).join('')}`
const round = (v: number) => Math.round(v * 1000) / 1000
const cellOf = (names: Record<string, Cell>, cell: Cell) => Object.keys(names).find((k) => names[k] === cell)!

/** A plant of the game in the words of an AI: that is what it begins with. */
function wordsOf(g: Grown): Record<string, Value> {
  if (g.grows === 'palm') { const f = g.f, bark = f.barkCell ?? 'rings'; return { seed: f.seed, height: f.high, lean: f.lean, trunk_radius: f.thick, trunk_color: hexOf(f.bark ?? [1.05, 1, 0.93], bark), bark: cellOf(BARK, bark), leaves: f.fronds, leaf_length: f.long, leaf_width: f.wide ?? 0.66, leaf_color: hexOf(f.green ?? [0.95, 1, 0.9], 'frond'), old_leaves: 0, fruits: f.nuts, fruit_size: 0.28, fruit_long: 1.2 } }
  if (g.grows === 'banana') { const f = g.f; return { seed: f.seed, stems: f.stems, height: f.high ?? 2.3, trunk_radius: f.thick ?? 0.15, trunk_color: hexOf([0.31, 0.38, 0.14], 'white'), leaves: f.leaves ?? 9, leaf_length: f.long ?? 2.2, leaf_width: (f.wide ?? 0.34) * 2, leaf_color: hexOf([0.92, 1, 0.8], 'banana') } }
  if (g.grows === 'fir') { const f = g.f; return { seed: f.seed, height: f.high, trunk_radius: f.thick ?? 0.2, trunk_color: hexOf(f.bark ?? [0.7, 0.6, 0.52], 'bark'), crown_width: f.wide * 2, leaf_color: hexOf(f.tone ?? [1, 1.02, 0.98], 'fir') } }
  if (g.grows === 'free') return { seed: g.f.seed, height: g.f.high, trunk_radius: g.f.thick, crown_width: g.f.wide * 2 }
  const f = g.f, bark = f.barkCell ?? 'bark'
  return { seed: f.seed, height: f.high, fork: f.fork, ...(f.fork > 0.4 && { trunk_radius: f.thick, trunk_color: hexOf(f.bark ?? [0.95, 0.9, 0.84], bark), bark: cellOf(BARK, bark) }), crown_width: f.wide * 2, crown_height: f.deep * 2, flat: !!f.roof, clouds: f.clouds, cloud_size: f.cloud ?? 0.46, cards: f.cards, card_size: round(f.card * 2), leaf: cellOf(LEAF, f.cell), leaf_color: hexOf(f.tone, f.cell), flowers: f.flowers ?? 0, fruits: 0 }
}
/** The recipe of a plant of BUILT, version 0. */
export function recipeOf(id: string): PlantRecipe | null {
  const b = BUILT.find((o) => o.id === id); if (!b) return null
  const [first, ...others] = b.grown.map(wordsOf), variants = others.map((o) => Object.fromEntries(Object.entries(o).filter(([k, v]) => v !== first[k])))
  return { grows: b.grown[0].grows, ...first, ...(variants.length && { variants }) }
}

/** And back: the numbers that the growers take. */
function grownBy(w: Record<string, unknown>, grows: Grows): Grown {
  const n = (k: string, or: number) => (typeof w[k] === 'number' ? (w[k] as number) : or), c = (k: string, cell: Cell, or?: Tone) => (typeof w[k] === 'string' ? toneOf(w[k] as string, cell) : or), seed = n('seed', 1), high = n('height', 8)
  const fruit = { nut: c('fruit_color', 'white'), size: n('fruit_size', 0), long: n('fruit_long', 1.2) }, bark = BARK[w.bark as string]
  if (grows === 'palm') return { grows, f: { seed, high, lean: n('lean', 0.5), fronds: n('leaves', 22), long: n('leaf_length', 5), thick: n('trunk_radius', 0.17), nuts: n('fruits', 0), wide: n('leaf_width', 0.66), green: c('leaf_color', 'frond'), tinted: true, old: n('old_leaves', 0), bark: c('trunk_color', bark ?? 'rings'), barkCell: bark ?? 'rings', nut: fruit.nut, ...(fruit.size && { nutSize: fruit.size / 2 }), nutLong: fruit.long } }
  if (grows === 'banana') return { grows, f: { seed, stems: n('stems', 3), high: n('height', 2.3), leaves: n('leaves', 9), long: n('leaf_length', 2.2), wide: n('leaf_width', 0.68) / 2, thick: n('trunk_radius', 0.15), green: c('leaf_color', 'banana'), bark: c('trunk_color', 'white') } }
  if (grows === 'fir') return { grows, f: { seed, high, wide: n('crown_width', 5) / 2, thick: n('trunk_radius', 0.2), tone: c('leaf_color', 'fir'), bark: c('trunk_color', 'bark') } }
  if (grows === 'free') return { grows, f: { seed, high, thick: n('trunk_radius', 0) > 0.02 ? n('trunk_radius', 0) : 0, wide: n('crown_width', 1) / 2 } }
  const cell = LEAF[w.leaf as string] ?? 'mango', fork = Math.min(n('fork', 2.5), high * 0.95)
  return { grows: 'tree', f: {
    seed, high, fork, thick: n('trunk_radius', 0.3), wide: n('crown_width', 8) / 2, deep: Math.min(n('crown_height', 7), high * 1.6) / 2, clouds: n('clouds', 11), cards: n('cards', 50), card: n('card_size', 1.5) / 2, cell, tone: c('leaf_color', cell, [1, 1, 1])!, bark: c('trunk_color', bark ?? 'bark'), barkCell: bark ?? 'bark',
    roof: w.flat ? 1 : 0, cloud: n('cloud_size', 0.46), flowers: n('flowers', 0), ...(w.flower_color !== undefined && { flowerCell: 'blossom' as const, flowerTone: c('flower_color', 'blossom') }), fruits: n('fruits', 0), fruit: (fruit.size || 0.1) / 2, fruitLong: fruit.long, fruitTone: fruit.nut, fruitOnTrunk: !!w.fruit_on_trunk,
  } }
}
/** One way of growing for each variant, the first one as it is written. */
export const grownOf = (r: PlantRecipe): Grown[] => [r, ...(r.variants ?? []).map((v) => ({ ...r, ...v }))].map((w) => grownBy(w, r.grows))

/* ---------- what is put on it ---------- */

const bytes = (text: string): ArrayBuffer => { const t = atob(text), b = new Uint8Array(t.length); for (let k = 0; k < t.length; k++) b[k] = t.charCodeAt(k); return b.buffer }
/** In another variant the trunk is higher or leans to another side: what was put on it goes along with the place of the trunk beside it. */
const along = (g: Grown, base: Grown, y: number): [number, number, number] => { if (g === base) return [0, 0, 0]; const high = base.f.high ?? 2.3, t = y / high, k = Math.min(Math.max(t, 0), 1), a = stemAt(g, k), b = stemAt(base, k); return [a[0] - b[0], a[1] - b[1], a[2] - b[2]] }
function partsOn(piece: Piece, g: Grown, base: Grown): Shape {
  const p = new Int16Array(bytes(piece.p)), n = new Int8Array(bytes(piece.n)), c = new Uint8Array(bytes(piece.c)), many = p.length / 3, [u, v, w, h] = CELL.white
  const out: Shape = { position: new Float32Array(many * 3), normal: new Float32Array(many * 3), uv: new Float32Array(many * 2), tone: new Uint8Array(many * 4), index: new Uint16Array(bytes(piece.i)) }; let k = 0
  for (const [points, middle] of piece.g) { const by = along(g, base, middle / 1000); for (const end = k + points; k < end; k++) { for (let q = 0; q < 3; q++) { out.position[k * 3 + q] = p[k * 3 + q] * 0.002 + by[q]; out.normal[k * 3 + q] = n[k * 3 + q] / 127; out.tone[k * 4 + q] = c[k * 3 + q] >> 1 } out.uv[k * 2] = u + w / 2; out.uv[k * 2 + 1] = v + h / 2 } }
  return out
}
const clustersOn = (list: Bunch[], g: Grown, base: Grown): Cluster[] => list.map((b) => { const by = along(g, base, b.at[1]), cell = LEAF[b.leaf] ?? 'bush'; return { at: [b.at[0] + by[0], b.at[1] + by[1], b.at[2] + by[2]], size: [b.size[0] / 2, b.size[1] / 2, b.size[2] / 2], cell, tone: toneOf(b.color, cell), cards: b.cards, card: b.card_size / 2, flutter: b.flutter ?? 0.8 } })

/** The forms that the game draws for a recipe: one for each variant. `kind`: that of the plant it makes better, or "added". */
export function formsFrom(r: PlantRecipe, mesh: PlantMesh | null, kind: Kind): Form[] {
  const all = grownOf(r), base = all[0], leaf = r.grows === 'tree' ? LEAF[r.leaf as string] : null, snow = r.grows === 'fir' || leaf === 'fir' ? 1 : leaf && !['twig', 'pale', 'blade', 'blossom', 'frond', 'banana'].includes(leaf) ? 2 : 0
  return all.map((g) => formOf(g, kind, snow, r.clusters?.length || mesh ? (fine) => [...(r.clusters?.length ? [leavesAt(clustersOn(r.clusters, g, base), fine)] : []), ...(mesh ? [partsOn(fine ? mesh.fine : mesh.coarse, g, base)] : [])] : undefined))
}
/** Most triangles of one plant, near and a little farther away. Hundreds of them stand in one picture, also on a phone. */
export const MOST_FINE = 5000, MOST_COARSE = 1200
export const trianglesOf = (f: Form): { fine: number; coarse: number } => ({ fine: f.make(true).index.length / 3, coarse: f.make(false).index.length / 3 })
