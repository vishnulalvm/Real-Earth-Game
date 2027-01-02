/** The rules of hunting: what an animal can take, where a shot hits it, and who fights back. Pure numbers, so that a test plays them. What is decided stands in step-12-hunting.md. */
import type { Name } from './kinds'

export type Part = 'head' | 'heart' | 'body' | 'leg'
/** What a shot takes. In the head and in the heart it is always enough. */
export const TAKES: Record<Part, number> = { head: 99, heart: 99, body: 1, leg: 0.5 }
export const perfect = (p: Part | null): boolean => p === 'head' || p === 'heart'
export const PART_WORDS: Record<Part, string> = { head: 'Head shot', heart: 'Heart shot', body: 'Body', leg: 'Leg' }

/** One that fights back. `bite`: what it takes of the 100 that the visitor has. `charge`: metres a second. `near`: it attacks also who only comes so near. `pack`: the others of its kind come too. */
export interface Fights { bite: number; charge: number; near?: number; pack?: boolean }
export interface Prey { name: string; /** So many shots in the body. */ life: number; /** For the collection: where one meets it. */ home: string; fights?: Fights }
export const PREY: Record<Name, Prey> = {
  tiger: { name: 'Tiger', life: 4, home: 'Forests of India and south-east Asia', fights: { bite: 40, charge: 6.6, near: 7 } },
  lion: { name: 'Lion', life: 4, home: 'Africa, and Gir in India', fights: { bite: 40, charge: 6.2, near: 7, pack: true } },
  lioness: { name: 'Lioness', life: 3, home: 'Africa, and Gir in India', fights: { bite: 34, charge: 6.8, near: 7, pack: true } },
  leopard: { name: 'Leopard', life: 2, home: 'India, Sri Lanka and Africa', fights: { bite: 28, charge: 6.8 } },
  bear: { name: 'Bear', life: 5, home: 'Himalaya, Japan, Europe, North America', fights: { bite: 45, charge: 5.8, near: 7 } },
  wolf: { name: 'Wolf', life: 2, home: 'Europe, the steppe, Himalaya, North America', fights: { bite: 16, charge: 6.4, pack: true } },
  boar: { name: 'Wild boar', life: 3, home: 'Forests of India, Europe and Japan', fights: { bite: 20, charge: 5.4 } },
  elephant: { name: 'Elephant', life: 8, home: 'Hills of south India', fights: { bite: 60, charge: 5.6 } },
  buffalo: { name: 'Buffalo', life: 4, home: 'India and south-east Asia', fights: { bite: 35, charge: 5.2 } },
  deer: { name: 'Deer', life: 2, home: 'Europe, China, North America' }, sika: { name: 'Spotted deer', life: 2, home: 'India and Japan' }, reindeer: { name: 'Reindeer', life: 3, home: 'The far north' }, ibex: { name: 'Ibex', life: 2, home: 'The Alps and the Himalaya' },
  springbok: { name: 'Springbok', life: 1, home: 'South Africa' }, zebra: { name: 'Zebra', life: 3, home: 'Africa' }, capybara: { name: 'Capybara', life: 1, home: 'South America' }, llama: { name: 'Llama', life: 2, home: 'The Andes' }, camel: { name: 'Camel', life: 4, home: 'Deserts' },
  horse: { name: 'Horse', life: 3, home: 'Europe, the steppe, America' }, cow: { name: 'Cow', life: 4, home: 'Europe and America' }, zebu: { name: 'Zebu', life: 3, home: 'India and Africa' }, sheep: { name: 'Sheep', life: 1, home: 'Nearly everywhere' }, goat: { name: 'Goat', life: 1, home: 'Nearly everywhere' }, dog: { name: 'Dog', life: 1, home: 'Nearly everywhere' }, cat: { name: 'Cat', life: 1, home: 'Nearly everywhere' },
}
/** The pictures of all of them in one file, in the order of PREY: tools/animal-pictures.mjs makes it. Whoever adds a kind or changes a body makes it anew, and counts the name up. */
export const PICTURES = { file: '/animals-1.webp', wide: 160, high: 128, columns: 6 }
/** What one that somebody made can take, by its height at the back in metres. */
export const lifeFor = (high: number): number => (high < 0.75 ? 1 : high < 1 ? 2 : high < 1.3 ? 3 : high < 1.9 ? 4 : high < 2.6 ? 6 : 8)
/** Seconds after which a wound is healed, when nothing new comes. */
export const HEALS = 180
/** Metres in which a shot is heard. And how far one runs from it: a wild one, and one that knows people. */
export const LOUD = 230, RUNS = { wild: 50, tame: 20 }

// ---- where a shot hits
type Point = { x: number; y: number; z: number }
export interface Ball extends Point { r: number }
/** What of an animal a shot has to know. `yaw`: where it looks, radians. `high`: of its back now, `tall`: when it stands. `long` and `wide`: half of it. */
export interface Body extends Point { yaw: number; high: number; tall: number; long: number; wide: number; head: Ball; heart: Ball }

/** Metres to a box around zero, or Infinity: three directions, each with half of its size. */
export function slab(x: number, y: number, z: number, dx: number, dy: number, dz: number, a: number, b: number, c: number): number {
  let t0 = 0, t1 = Infinity; for (let i = 0; i < 3; i++) { const o = i ? (i > 1 ? z : y) : x, d = i ? (i > 1 ? dz : dy) : dx, h = i ? (i > 1 ? c : b) : a; if (Math.abs(d) < 1e-9) { if (Math.abs(o) > h) return Infinity; continue } const p = (-h - o) / d, q = (h - o) / d; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)) } return t0 <= t1 ? t0 : Infinity
}
/** Metres to a ball, or Infinity. `dir` has the length 1. */
export function ball(from: Point, dir: Point, b: Ball): number {
  const x = b.x - from.x, y = b.y - from.y, z = b.z - from.z, along = x * dir.x + y * dir.y + z * dir.z, off = x * x + y * y + z * z - along * along, r2 = b.r * b.r
  return along > 0 && off < r2 ? Math.max(along - Math.sqrt(r2 - off), 0) : Infinity
}
/** Where a ray hits this animal, and which part of it. null: it goes past. */
export function strike(from: Point, dir: Point, far: number, t: Body): { far: number; part: Part } | null {
  const s = Math.sin(t.yaw), c = -Math.cos(t.yaw), ox = from.x - t.x, oz = from.z - t.z, a = ox * s + oz * c, b = oz * s - ox * c, da = dir.x * s + dir.z * c, db = dir.z * s - dir.x * c, head = ball(from, dir, t.head)
  // The round middle of the body: what comes through that first does not reach the head.
  const ra = t.tall * 0.58, rh = t.high * 0.3, rb = t.wide * 1.02, mid = t.high * 0.66, pa = a / ra, pb = b / rb, ph = (from.y - t.y - mid) / rh, va = da / ra, vb = db / rb, vh = dir.y / rh, A = va * va + vb * vb + vh * vh, B = pa * va + pb * vb + ph * vh, C = pa * pa + pb * pb + ph * ph - 1, D = B * B - A * C, trunk = D > 0 && -B - Math.sqrt(D) > 0 ? (-B - Math.sqrt(D)) / A : Infinity
  if (head <= far && head <= trunk) return { far: head, part: 'head' }
  const top = t.high * 1.12, box = slab(a, from.y - t.y - top / 2, b, da, dir.y, db, t.long, top / 2, t.wide + 0.05); if (box > far) return null
  // Straight from behind, everything else of it lies before the heart.
  if (da < 0.8 && trunk < Infinity && ball(from, dir, t.heart) < Infinity) return { far: Math.min(trunk, far), part: 'heart' }
  const at = trunk < Infinity ? trunk : box, y = from.y + dir.y * at - t.y; return { far: Math.min(at, far), part: trunk === Infinity && y < t.tall * 0.45 && t.high > t.tall * 0.8 ? 'leg' : 'body' }
}
/** The same for one that somebody made: nobody knows its inside, only its box. `u`: 0 at its front .. 1 at its back, `v`: 0 at the ground .. 1 at its top. `along`: how much the shot goes the way it looks. */
export const partOf = (u: number, v: number, along: number, legs: number): Part => (u < 0.2 && v > 0.45 ? 'head' : u > 0.22 && u < 0.42 && v > 0.4 && v < 0.68 && along < 0.8 ? 'heart' : legs > 0 && v < 0.3 ? 'leg' : 'body')

// ---- what one is called
/** From so many animals on. */
export const TITLES: [number, string][] = [[1, 'Beginner'], [10, 'Hunter'], [25, 'Good shot'], [50, 'Sharpshooter'], [100, 'Best shooter'], [250, 'Master hunter'], [500, 'Legend']]
export const titleFor = (kills: number): string | null => TITLES.findLast(([n]) => kills >= n)?.[1] ?? null
export const nextTitle = (kills: number): [number, string] | null => TITLES.find(([n]) => kills < n) ?? null
