/** The place to sit before the door: a floor, two or three posts, a roof of its own, and steps where the ground is low. It is decided here once, for the picture (houses.build.ts) and for the solid world (src/person/physics.ts), so that both have the same. Pure calculation. */
import { chance } from './shape'
import { SOLID, solid, type P3 } from './solid'

/** Half the width of a post. */
export const POST = 0.12
/** Steps before a high porch: none is higher, so deep and so wide is each. */
const RISE = 0.2, TREAD = 0.3, WIDE = 1.3
/** Metres from the corner of the square. */
export interface Porch {
  /** Where the wall and the middle of the porch meet; the way along the wall; out of the wall is (ez, -ex). */
  x: number; z: number; ex: number; ez: number
  /** Half its width along the wall, and how far it stands out of it. */
  half: number; deep: number
  /** Under side and top of the floor, and the edge of the roof. */
  low: number; foot: number; roof: number
  /** Before it, in the middle between two posts: how many, how high each, and where along the wall their middle is. */
  steps: number; rise: number; at: number
}
/** What a house tells about its front wall: its corner, its direction, its width, the height of a storey, and the free metres to the street. */
export interface Front { x: number; z: number; ex: number; ez: number; wide: number; floor: number; foot: number; each: number; free: number; seed: number; ground: (x: number, z: number) => number }
/** A place `t` metres along the wall from the middle and `q` metres out of it. */
export const onPorch = (p: { x: number; z: number; ex: number; ez: number }, t: number, q: number): [number, number] => [p.x + p.ex * t + p.ez * q, p.z + p.ez * t - p.ex * q]

export function porchOf(f: Front): Porch {
  const deep = Math.min(2, f.free - 0.9), half = Math.min(f.wide * (0.3 + 0.2 * chance(f.seed, 12)), 3.4), mid = Math.min(Math.max(f.wide / 2, half), f.wide - half), { ex, ez } = f, o = { x: f.x + ex * mid, z: f.z + ez * mid, ex, ez }, at = three(half) ? half / 2 : 0
  // Only as many steps as there is room for before the street, and none where one gets up without.
  const drop = f.foot - f.ground(...onPorch(o, at, deep + 0.4)), most = Math.floor((f.free - deep - 0.4) / TREAD); let steps = drop > 0.42 ? Math.ceil(drop / RISE) - 1 : 0; if (steps > most) steps = drop / (most + 1) < 0.4 ? most : 0
  return { ...o, half, deep, low: f.floor - 0.6, foot: f.foot, roof: f.foot + Math.min(2.5, f.each - 0.25), steps, rise: drop / (steps + 1), at }
}
const three = (half: number) => half > 2.3
/** The middles of its posts. */
export const postsOf = (p: Porch): [number, number][] => (three(p.half) ? [-p.half + 0.16, 0, p.half - 0.16] : [-p.half + 0.16, p.half - 0.16]).map((t) => onPorch(p, t, p.deep - 0.18))
/** The middle of each step, half its depth and half its width, from the floor downwards, and how high it is. */
export const stepsOf = (p: Porch): { x: number; z: number; top: number }[] => Array.from({ length: p.steps }, (_, i) => { const [x, z] = onPorch(p, p.at, p.deep + TREAD * (i + 0.5)); return { x, z, top: p.foot - p.rise * (i + 1) } })
export const STAIR = { deep: TREAD / 2, wide: WIDE / 2 } as const

/** What of it is solid. Under the roof nobody has to bend down, so that is not: it would only push the camera about. */
export function solidPorch(p: Porch, to: number[]): void {
  const line = (t: number, q: number, half: number, y: number): [P3, P3] => { const [ax, az] = onPorch(p, t - half, q), [bx, bz] = onPorch(p, t + half, q); return [[ax, y, az], [bx, y, bz]] }
  solid(to, SOLID.floor, ...line(0, p.deep / 2, p.half, p.low), p.deep / 2, p.foot - p.low)
  // A wheel would climb the floor and go in between the posts.
  solid(to, SOLID.stop, ...line(0, p.deep / 2, p.half, p.foot), p.deep / 2, 1)
  for (const [x, z] of postsOf(p)) solid(to, SOLID.post, [x - p.ex * POST, p.foot, z - p.ez * POST], [x + p.ex * POST, p.foot, z + p.ez * POST], POST, p.roof - p.foot)
  stepsOf(p).forEach(({ top }, i) => solid(to, SOLID.floor, ...line(p.at, p.deep + TREAD * (i + 0.5), WIDE / 2, p.foot - p.rise * (p.steps + 1) - 0.4), TREAD / 2, top - (p.foot - p.rise * (p.steps + 1) - 0.4)))
}
