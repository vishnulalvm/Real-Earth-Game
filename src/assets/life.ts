/**
 * What a thing can do in the game: be driven, live, or be held in the hand. The server works it out from the parts (server/mcp/life.mjs) and writes it into the file, as extras.life of the first node, and beside it into the lists of things. So it is the same for everybody who sees the thing.
 * The form is in contract.txt under LIFE. Everything that comes is read with care: what is not whole is left out, and then the thing only stands there.
 */
import type { Object3D } from 'three'

export type Three = [number, number, number]
export type DriveKind = 'car' | 'auto' | 'truck' | 'van' | 'bus' | 'boat' | AirKind
/** What flies. 'glider': a small one with wings and a motor. */
export type AirKind = 'helicopter' | 'balloon' | 'glider'
/** Only small ones fly, decided by the owner on 2 January 2027. The largest, in metres: from front to back, from side to side, and high, with rotor, wings and balloon. What is larger only stands there. */
export const AIR: Record<AirKind, { long: number; wide: number; high: number }> = { helicopter: { long: 13, wide: 12, high: 5 }, balloon: { long: 18, wide: 18, high: 25 }, glider: { long: 9, wide: 16, high: 5 } }
export const flies = (kind: unknown): kind is AirKind => typeof kind === 'string' && Object.hasOwn(AIR, kind)
/** Lengths in metres. Zero is the middle between the front and the back wheels, on the ground (a boat: the middle of its length, at the lowest point). Front is -z, the driver looks there. */
export interface DriveLife {
  is: 'drive'; kind: DriveKind
  /** From the front axle to the back one (the middle of several). The size of the wheels, and half of the way between the left and the right ones. A boat: 0.6 of its length, 0, and half of its width. */
  base: number; wheel: number; half: number
  /** What bumps into things, from zero: half of the width without the mirrors, to the front, to the back, and how high. */
  box: { wide: number; front: number; back: number; high: number }
  /** The hips of the driver, and how high the floor is under the feet. */
  seat: Three; floor: number
  /** What the hands hold: the middle of the steering wheel, how far it lies back (radians), and its radius. `bars`: a handlebar, then the last number is half of its width. */
  helm: [x: number, y: number, z: number, rake: number, round: number]; bars: boolean
  /** The hips of who rides along, at most 7, the best seat first. `turn`: radians, clockwise, 0 looks ahead. */
  seats: [x: number, y: number, z: number, turn: number][]
  /** Only a boat: so deep it lies in the water. */
  draft?: number
  /** Only what flies: half of its whole width and its whole height, with rotor, wings and balloon. `box` is without them: it is what bumps into things. */
  air?: { wide: number; high: number }
}
/** Something that lives. Zero is under its middle, on the ground. */
export interface AnimalLife {
  is: 'animal'; way: 'walks' | 'flies'
  /** It hunts other animals. It belongs to somebody and follows them. */
  hunts: boolean; pet: boolean
  /** The height of its hips or shoulders, its length, and half of its width. */
  high: number; long: number; wide: number
  /** How many legs there are: 0 (a snake, a fish), 2 or 4, or more. */
  legs: number
}
/** Something for the right hand, as it lies in the file: the barrel to -z. Where the hand holds it, where the left one does (or null), and where the shot comes out. */
export interface GunLife { is: 'gun'; grip: Three; hand2: Three | null; muzzle: Three }
export type Life = DriveLife | AnimalLife | GunLife

/**
 * What moves on something that lives: nodes with extras.bone. Their corners are in the space of the whole thing, the node itself stands at zero, and `at` is the joint around which it turns.
 * `side`: -1 left, 1 right, 0 the middle. `order`: legs from the front to the back, 0 first; the same for wings.
 */
export type BoneName = 'head' | 'jaw' | 'leg' | 'arm' | 'tail' | 'wing'
export interface Bone { bone: BoneName; side: -1 | 0 | 1; order: number; at: Three }
const BONES: readonly string[] = ['head', 'jaw', 'leg', 'arm', 'tail', 'wing']

const num = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && v >= lo && v <= hi
const three = (v: unknown, far = 30): Three | null => (Array.isArray(v) && v.length === 3 && v.every((n) => num(n, -far, far)) ? [v[0], v[1], v[2]] : null)
export const DRIVEN: readonly DriveKind[] = ['car', 'auto', 'truck', 'van', 'bus', 'boat', 'helicopter', 'balloon', 'glider']
export const isDriven = (v: unknown): v is DriveKind => DRIVEN.includes(v as DriveKind)

export function readLife(raw: unknown): Life | null {
  const o = raw as Record<string, unknown> | null; if (!o || typeof o !== 'object') return null
  if (o.is === 'drive') {
    const b = o.box as Record<string, unknown> | null, seat = three(o.seat), h = o.helm; if (!isDriven(o.kind) || !num(o.base, 0.3, 30) || !num(o.wheel, 0, 3) || !num(o.half, 0, 6) || !b || typeof b !== 'object' || !num(b.wide, 0.2, 8) || !num(b.front, 0.2, 30) || !num(b.back, 0.2, 30) || !num(b.high, 0.2, 20) || !seat || !num(o.floor, 0, 10) || !Array.isArray(h) || h.length !== 5 || !h.every((n) => num(n, -30, 30))) return null
    const sky = flies(o.kind) ? AIR[o.kind] : null, all = o.air as Record<string, unknown> | undefined, air = sky && all && typeof all === 'object' && num(all.wide, 0.2, sky.wide / 2 + 0.01) && num(all.high, 0.3, sky.high + 0.01) ? { wide: all.wide, high: all.high } : null; if (sky && !air) return null
    const seats = (Array.isArray(o.seats) ? o.seats : []).filter((s): s is [number, number, number, number] => Array.isArray(s) && s.length === 4 && s.every((n) => num(n, -30, 30))).slice(0, 7).map((s): [number, number, number, number] => [s[0], s[1], s[2], s[3]])
    return { is: 'drive', kind: o.kind, base: o.base, wheel: o.wheel, half: o.half, box: { wide: b.wide, front: b.front, back: b.back, high: b.high }, seat, floor: o.floor, helm: [h[0], h[1], h[2], h[3], h[4]], bars: o.bars === true, seats, ...(num(o.draft, 0, 5) && { draft: o.draft }), ...(air && { air }) }
  }
  if (o.is === 'animal') return (o.way === 'walks' || o.way === 'flies') && num(o.high, 0.01, 40) && num(o.long, 0.02, 60) && num(o.wide, 0.005, 30) && num(o.legs, 0, 100) ? { is: 'animal', way: o.way, hunts: o.hunts === true, pet: o.pet === true, high: o.high, long: o.long, wide: o.wide, legs: Math.round(o.legs) } : null
  if (o.is === 'gun') { const grip = three(o.grip, 3), muzzle = three(o.muzzle, 3); return grip && muzzle ? { is: 'gun', grip, hand2: three(o.hand2, 3), muzzle } : null }
  return null
}
/** What is written in the file itself. null: an older thing, or one that only stands there. */
export function lifeOf(thing: Object3D): Life | null { let life: Life | null = null; thing.traverse((o) => { life ??= readLife(o.userData.life) }); return life }
export function readBone(raw: unknown): Bone | null { const o = raw as Record<string, unknown> | null, at = o && typeof o === 'object' ? three(o.at, 60) : null; return o && at && BONES.includes(o.bone as string) && (o.side === -1 || o.side === 0 || o.side === 1) && num(o.order, 0, 99) ? { bone: o.bone as BoneName, side: o.side, order: Math.round(o.order), at } : null }

/** What something that lives does now, as pages tell it to each other: by its number in this list. */
export const DOES = ['stands', 'walks', 'runs', 'lies', 'sits', 'eats', 'bites', 'dead', 'flies'] as const
export type Does = (typeof DOES)[number]
/** Where one of them is. `key`: the id of its spot in the world. `x`, `y`: map tiles of zoom 15 as in together/wire.ts, `high`: metres over the sea, `heading`: radians. `pet`: it is with its owner, who sends this. */
export interface Row { key: string; thing: string; rev: number; x: number; y: number; high: number; heading: number; speed: number; does: Does; pet: boolean }
const cut = (v: number, n: number) => Math.round(v * 10 ** n) / 10 ** n
export const writeRow = (r: Row): (string | number)[] => [r.key, r.thing, r.rev, cut(r.x, 7), cut(r.y, 7), cut(r.high, 2), cut(r.heading, 2), cut(r.speed, 2), DOES.indexOf(r.does), r.pet ? 1 : 0]
export function readRow(v: unknown): Row | null {
  if (!Array.isArray(v) || v.length !== 10) return null; const [key, thing, rev, x, y, high, heading, speed, does, pet] = v as unknown[], id = /^[\w-]{16}$/
  return typeof key === 'string' && id.test(key) && typeof thing === 'string' && id.test(thing) && num(rev, 1, 1e9) && num(x, 0, 32768) && num(y, 0, 32768) && num(high, -12000, 20000) && num(heading, -7, 7) && num(speed, 0, 60) && num(does, 0, DOES.length - 1) ? { key, thing, rev: Math.round(rev), x, y, high, heading, speed, does: DOES[Math.round(does)], pet: pet === 1 } : null
}
