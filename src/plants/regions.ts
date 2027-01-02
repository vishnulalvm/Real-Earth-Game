/** What grows where: one table for each kind of land on Earth. */
import { within, type Area } from '../commons/area'
import { COVER, type Pack } from '../data/pack'
import { placeAt } from '../world/geo'
import type { Kind } from './shapes'
import { clamp, hash } from './random'

export type RegionName = 'kerala' | 'hills' | 'warm' | 'dry' | 'mild' | 'cold'
type Covers = Partial<Record<keyof typeof COVER, number>>
/** One round of planting: a grid with a cell every so many metres, and in each cell at most one plant. */
export interface Round {
  kinds: Partial<Record<Kind, number>>
  every: number
  /** How likely a cell gets a plant, 0..1, by what covers the ground there. */
  on: Covers
  /** ... and at least this likely within 4..20 m of a house, beside a road, beside a canal or a pond. */
  house?: number; road?: number; bank?: number
  size: [number, number]
  /** Metres to every other plant with a trunk. */
  apart: number
}
export interface Region {
  name: RegionName
  /** Flat farmland is rice, too. */
  rice: boolean
  rounds: Round[]
  /** Grass: how dense, how high in metres, and its colour. */
  grass: { much: Covers; high: number; tone: readonly [number, number, number] }
}

const GREEN: Covers = { farmland: 0.35, wood: 0.5, grass: 0.95, built: 0.34, palms: 0.72, scrub: 0.6, tea: 0.1, bare: 0.16, sand: 0.02, unknown: 0.5 }
export const REGIONS: Record<RegionName, Region> = {
  kerala: {
    name: 'kerala', rice: true, grass: { much: GREEN, high: 0.34, tone: [0.13, 0.25, 0.045] },
    rounds: [
      // trees over the roads first, since they need the most room
      { kinds: { broad: 1 }, every: 13, on: { wood: 0.35, palms: 0.13, built: 0.07, scrub: 0.12, grass: 0.06, farmland: 0.05 }, road: 0.3, house: 0.12, size: [0.75, 1.25], apart: 7 },
      { kinds: { coconut: 1 }, every: 7.5, on: { palms: 0.62, built: 0.3, farmland: 0.1, grass: 0.06, scrub: 0.1, sand: 0.12, wood: 0.05 }, house: 0.62, road: 0.16, bank: 0.42, size: [0.75, 1.15], apart: 3.6 },
      { kinds: { broad: 0.75, slim: 0.25 }, every: 7, on: { wood: 0.85 }, size: [0.6, 1.15], apart: 4.2 },
      { kinds: { areca: 1 }, every: 5, on: { palms: 0.13, built: 0.05 }, house: 0.12, size: [0.7, 1.1], apart: 2 },
      { kinds: { banana: 1 }, every: 5.5, on: { palms: 0.16, built: 0.07, farmland: 0.12, scrub: 0.03 }, house: 0.24, bank: 0.12, size: [0.75, 1.2], apart: 2.4 },
      { kinds: { bush: 0.8, hedge: 0.2 }, every: 5, on: { palms: 0.14, built: 0.08, scrub: 0.4, wood: 0.35, grass: 0.06, bare: 0.05, farmland: 0.03 }, house: 0.2, road: 0.1, size: [0.55, 1.2], apart: 1.6 },
    ],
  },
  // the Western Ghats above 1,000 m: tea with slim shade trees, and dark woods in the folds. No palms
  hills: {
    name: 'hills', rice: true, grass: { much: { ...GREEN, tea: 0.05 }, high: 0.26, tone: [0.15, 0.25, 0.05] },
    rounds: [
      { kinds: { slim: 1 }, every: 15, on: { tea: 0.5, built: 0.12, grass: 0.06, farmland: 0.2, scrub: 0.12 }, road: 0.3, house: 0.2, size: [0.7, 1.2], apart: 7 },
      { kinds: { broad: 0.8, slim: 0.2 }, every: 6.5, on: { wood: 0.88, scrub: 0.14, built: 0.06, palms: 0.3, grass: 0.04, bare: 0.02 }, house: 0.12, size: [0.55, 1.1], apart: 4 },
      { kinds: { bush: 0.93, hedge: 0.07 }, every: 5.5, on: { scrub: 0.45, wood: 0.3, grass: 0.06, bare: 0.1, built: 0.08, farmland: 0.05 }, house: 0.14, road: 0.08, size: [0.55, 1.2], apart: 1.6 },
    ],
  },
  warm: {
    name: 'warm', rice: false, grass: { much: GREEN, high: 0.36, tone: [0.14, 0.25, 0.05] },
    rounds: [
      { kinds: { broad: 0.8, acacia: 0.2 }, every: 11, on: { wood: 0.6, palms: 0.25, built: 0.12, scrub: 0.16, grass: 0.06, farmland: 0.03, unknown: 0.08 }, road: 0.2, house: 0.2, size: [0.65, 1.2], apart: 5.5 },
      { kinds: { broad: 0.8, slim: 0.2 }, every: 7, on: { wood: 0.8 }, size: [0.6, 1.1], apart: 4.2 },
      { kinds: { coconut: 0.7, banana: 0.3 }, every: 9, on: { palms: 0.6, built: 0.08, sand: 0.05 }, house: 0.1, size: [0.75, 1.1], apart: 4 },
      { kinds: { bush: 1 }, every: 6, on: { scrub: 0.4, wood: 0.3, built: 0.06, palms: 0.1, grass: 0.04, bare: 0.05, farmland: 0.015 }, house: 0.12, size: [0.6, 1.2], apart: 1.6 },
    ],
  },
  dry: {
    name: 'dry', rice: false, grass: { much: { farmland: 0.05, wood: 0.25, grass: 0.35, built: 0.05, palms: 0.2, scrub: 0.12, bare: 0.03, unknown: 0.05 }, high: 0.26, tone: [0.36, 0.3, 0.13] },
    rounds: [
      { kinds: { acacia: 1 }, every: 15, on: { wood: 0.7, palms: 0.4, built: 0.1, grass: 0.14, scrub: 0.05, farmland: 0.012, bare: 0.006, unknown: 0.01 }, road: 0.05, house: 0.12, size: [0.6, 1.15], apart: 7 },
      { kinds: { coconut: 1 }, every: 10, on: { palms: 0.5 }, size: [0.7, 1], apart: 4 },
      { kinds: { scrub: 0.9, bush: 0.1 }, every: 7, on: { scrub: 0.4, wood: 0.4, grass: 0.22, built: 0.05, farmland: 0.045, bare: 0.05, rock: 0.05, sand: 0.02, unknown: 0.06 }, size: [0.6, 1.5], apart: 1.5 },
    ],
  },
  mild: {
    name: 'mild', rice: false, grass: { much: { ...GREEN, built: 0.2 }, high: 0.28, tone: [0.13, 0.23, 0.05] },
    rounds: [
      { kinds: { leafy: 0.85, birch: 0.15 }, every: 10, on: { wood: 0.55, palms: 0.4, built: 0.1, scrub: 0.2, grass: 0.24, farmland: 0.012, unknown: 0.08 }, road: 0.5, house: 0.2, bank: 0.3, size: [0.65, 1.2], apart: 5.5 },
      { kinds: { leafy: 0.7, birch: 0.15, fir: 0.15 }, every: 6.5, on: { wood: 0.85 }, size: [0.65, 1.15], apart: 4 },
      { kinds: { bush: 1 }, every: 6, on: { scrub: 0.4, wood: 0.25, built: 0.08, grass: 0.03, farmland: 0.006 }, house: 0.12, size: [0.55, 1.2], apart: 1.6 },
    ],
  },
  cold: {
    name: 'cold', rice: false, grass: { much: { grass: 0.7, wood: 0.4, scrub: 0.5, farmland: 0.4, built: 0.15, bare: 0.1, rock: 0.05, unknown: 0.3 }, high: 0.16, tone: [0.2, 0.22, 0.07] },
    rounds: [
      { kinds: { fir: 0.55, birch: 0.45 }, every: 7, on: { wood: 0.8, scrub: 0.16, built: 0.06, grass: 0.05, farmland: 0.01, unknown: 0.04 }, house: 0.1, road: 0.05, size: [0.5, 1], apart: 3.4 },
      { kinds: { bush: 0.7, scrub: 0.3 }, every: 6, on: { scrub: 0.35, wood: 0.2, grass: 0.05, built: 0.05, bare: 0.04 }, size: [0.4, 0.9], apart: 1.4 },
    ],
  },
}
/* ---------- what people added ---------- */

/** Where an added plant belongs, in the words of contract.txt. */
export interface Where { places: Area[]; low?: number; high?: number; on?: string[]; how_often?: string; size?: [number, number]; apart?: number }
/** A round for one plant that somebody added. It is sown before those of the region, so the plants of the region leave room for it. */
export interface AddedRound { round: Round; forms: number[]; seed: number; weight: number; places: Area[]; low: number; high: number }
export const ADDED: AddedRound[] = []
/** Plants on a hectare, for a tree five metres wide. Small ones stand twice as thick, large ones half as thick. A garden of Kerala has some 110 coconut palms on it. */
const OFTEN: Record<string, number> = { few: 3, some: 12, many: 45 }
const ON: Record<string, Covers> = { village: { built: 1 }, 'palm gardens': { palms: 1 }, forest: { wood: 1 }, fields: { farmland: 1 }, meadow: { grass: 1, unknown: 0.6 }, scrub: { scrub: 1, bare: 0.5 }, sand: { sand: 1 }, tea: { tea: 1 } }
/** `id` decides the chances: so a new plant does not move the others about. */
export function roundFor(id: string, w: Where, forms: number[], wide: number): AddedRound {
  const on: Covers = {}, apart = w.apart ?? Math.max(1.4, wide * 0.9), every = Math.min(40, Math.max(3, apart * 1.2)), weight = (OFTEN[w.how_often ?? 'some'] ?? OFTEN.some) * clamp(5 / Math.max(wide, 0.1), 0.5, 2), p = Math.min(0.5, (weight * every * every) / 10_000), has = (k: string) => (w.on ?? ['near houses', 'village']).includes(k)
  for (const k of w.on ?? ['near houses', 'village']) for (const [c, share] of Object.entries(ON[k] ?? {})) on[c as keyof Covers] = Math.max(on[c as keyof Covers] ?? 0, share * p)
  let seed = 7; for (let k = 0; k < id.length; k++) seed = hash(seed, id.charCodeAt(k), k)
  return { forms, seed, weight, places: w.places, low: w.low ?? -500, high: w.high ?? 9000, round: { kinds: {}, every, on, ...(has('near houses') && { house: Math.min(0.8, p * 1.7) }), ...(has('roads') && { road: p }), ...(has('water') && { bank: p * 1.4 }), size: w.size ?? [0.8, 1.15], apart } }
}
/** All that were added here together are at most so many on a hectare, or nothing of the region would be left. */
const ENOUGH = 60
/** Those for this square, and how much each of them is thinned out. */
export function addedAt(lat: number, lon: number): { a: AddedRound; share: number }[] {
  const all = ADDED.flatMap((a) => { const share = a.places.reduce((m, p) => Math.max(m, within(p, lat, lon)), 0); return share > 0 ? [{ a, share }] : [] }), sum = all.reduce((n, o) => n + o.a.weight * o.share, 0), less = Math.min(1, ENOUGH / Math.max(sum, 1e-6))
  return all.map((o) => ({ a: o.a, share: o.share * less }))
}

const names = Object.keys(COVER) as (keyof typeof COVER)[]
/** The table by the numbers of COVER. */
export const byNumber = (c: Covers): Float32Array => { const out = new Float32Array(names.length); for (const k of names) out[COVER[k]] = c[k] ?? 0; return out }

/** How green the picture is there, about -0.05 (sand, snow, grey) to 0.15 (meadow), and how bright, 0..1. */
export function pictureAt(pack: Pack, u: number, v: number): { r: number; g: number; b: number; green: number; bright: number } | null {
  const p = pack.picture(); if (!p) return null
  const i = Math.min(p.width - 1, Math.max(0, Math.floor(u * p.width))), j = Math.min(p.height - 1, Math.max(0, Math.floor(v * p.height))), k = (j * p.width + i) * 3, [r, g, b] = [p.rgb[k], p.rgb[k + 1], p.rgb[k + 2]], sum = r + g + b + 1
  return { r, g, b, green: (2 * g - r - b) / sum, bright: sum / 766 }
}
/** Above this height no tree grows: 4,000 m in the warm lands, down to the sea in the far north. */
export const treeLine = (lat: number): number => Math.max(0, 4100 - Math.max(0, Math.abs(lat) - 25) * 84)

export function regionOf(pack: Pack): Region {
  const { lat, lon } = placeAt({ x: pack.x + 0.5, y: pack.y + 0.5 }), far = Math.abs(lat), h = pack.heights(), mid = h[(h.length / 2) | 0]
  if (lat > 8 && lat < 12.85 && lon > 74.8 && lon < 77.45 && mid < 2400) return mid > 950 ? REGIONS.hills : REGIONS.kerala
  let green = 0, bright = 0, n = 0; for (let v = 0.05; v < 1; v += 0.1) for (let u = 0.05; u < 1; u += 0.1) { const p = pictureAt(pack, u, v); if (p) { green += p.green; bright += p.bright; n++ } }
  if (n) { green /= n; bright /= n }
  if (far > 58 || mid > treeLine(lat) - 500) return REGIONS.cold
  if (n && far < 48 && (bright > 0.82 || (green < 0.012 && bright > clamp(0.5 + (far - 35) * 0.02, 0.5, 0.8)))) return REGIONS.dry
  return far < 27 ? REGIONS.warm : REGIONS.mild
}
