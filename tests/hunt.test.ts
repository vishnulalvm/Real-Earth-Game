import { describe, expect, test } from 'vitest'
import { lifeFor, nextTitle, partOf, perfect, PREY, strike, TAKES, titleFor, TITLES, type Body } from '../src/animals/hunt'
import { NAMES, SPECS } from '../src/animals/kinds'
import { FIERCE, REGIONS } from '../src/animals/where'
import { openSaves } from '../src/saving/saving'
import { memoryShelf } from '../src/saving/shelf'
import { add, checkHunt, NONE, rate, type Deed } from '../src/saving/trophies'

describe('how much one takes', () => {
  test('small ones fall at once, big ones need several shots, and the head or the heart is always enough', () => {
    for (const n of NAMES) { const p = PREY[n]; expect(p.life, n).toBeGreaterThan(0); expect(p.home.length, n).toBeGreaterThan(3); expect(TAKES.head, n).toBeGreaterThan(p.life); expect(TAKES.heart).toBeGreaterThan(p.life); if (SPECS[n].h < 0.5) expect(p.life, n).toBeLessThanOrEqual(1); if (SPECS[n].h > 1.3) expect(p.life, n).toBeGreaterThanOrEqual(3) }
    expect(PREY.elephant.life).toBeGreaterThan(PREY.bear.life); expect(PREY.bear.life).toBeGreaterThan(PREY.deer.life); let last = 0; for (const h of [0.3, 0.9, 1.2, 1.7, 2.3, 4]) { expect(lifeFor(h)).toBeGreaterThan(last); last = lifeFor(h) }
  })
  test('those that fight live somewhere, bite less than all that one has, and are never the first that one meets', () => {
    for (const n of ['tiger', 'lion', 'bear', 'leopard', 'wolf', 'boar'] as const) { expect(PREY[n].fights, n).toBeDefined(); expect(REGIONS.some((r) => [...r.rules, ...(r.snow ?? [])].some((q) => q.kind === n)), n).toBe(true) }
    for (const n of FIERCE) { expect(PREY[n].fights!.bite, n).toBeLessThan(100); expect(PREY[n].fights!.bite, n).toBeGreaterThan(5) }
  })
})

describe('where a shot hits', () => {
  // It looks to the north, and one stands 20 m east of it.
  const deer: Body = { x: 0, y: 0, z: 0, yaw: 0, high: 1.12, tall: 1, long: 0.85, wide: 0.28, head: { x: 0, y: 1.3, z: -0.85, r: 0.14 }, heart: { x: 0, y: 0.63, z: -0.35, r: 0.17 } }
  const at = (y: number, z: number, from = { x: 20, y: 1.2, z: 0 }, far = 100) => { const x = -from.x, dy = y - from.y, dz = z - from.z, l = Math.hypot(x, dy, dz); return strike(from, { x: x / l, y: dy / l, z: dz / l }, far, deer) }
  test('head, heart, body and legs from the side, and past it', () => {
    expect(at(1.3, -0.85)?.part).toBe('head'); expect(at(0.63, -0.35)?.part).toBe('heart'); expect(at(0.75, 0.3)?.part).toBe('body'); expect(at(0.18, 0.5)?.part).toBe('leg'); expect(at(2.4, 0)).toBe(null); expect(at(0.8, 3)).toBe(null)
    expect(at(0.75, 0.3)!.far).toBeGreaterThan(19); expect(at(0.75, 0.3)!.far).toBeLessThan(20.1); expect(at(0.75, 0.3, undefined, 12)).toBe(null)
  })
  test('from behind, the body covers the heart', () => { const behind = strike({ x: 0, y: 0.7, z: 20 }, { x: 0, y: 0, z: -1 }, 100, deer); expect(behind?.part).toBe('body'); const front = strike({ x: 0, y: 1.3, z: -20 }, { x: 0, y: 0, z: 1 }, 100, deer); expect(front?.part).toBe('head') })
  test('one that somebody made has a head, a heart and legs by its box', () => { expect(partOf(0.1, 0.8, 0, 4)).toBe('head'); expect(partOf(0.3, 0.55, 0, 4)).toBe('heart'); expect(partOf(0.7, 0.6, 0, 4)).toBe('body'); expect(partOf(0.7, 0.1, 0, 4)).toBe('leg'); expect(partOf(0.7, 0.1, 0, 0)).toBe('body'); expect(['head', 'heart', 'body', 'leg', null].map((p) => perfect(p as 'head'))).toEqual([true, true, false, false, false]) })
})

describe('what is kept of it', () => {
  const kill = (kind: string, part: 'head' | 'body', far: number, at = 5): Deed => ({ kill: { kind, part, far, name: kind }, at })
  test('it counts shots, kills, the best ones and the longest', () => {
    const t = [{ shot: false }, { shot: true }, kill('deer', 'body', 40.4, 7), { shot: true }, kill('deer', 'head', 121.6, 9), { shot: true }, kill('bear', 'head', 60, 11), { faint: true } as const].reduce(add, NONE)
    expect(t).toEqual({ shots: 4, hits: 3, kills: 3, perfect: 2, far: 122, farName: 'deer', faints: 1, kinds: { deer: { n: 2, perfect: 1, far: 122, first: 7 }, bear: { n: 1, perfect: 1, far: 60, first: 11 } } }); expect(rate(t)).toBe(75); expect(rate(NONE)).toBe(0); expect(NONE.kinds).toEqual({})
  })
  test('the titles come one after the other, and with a hundred one is the best shooter', () => { expect(titleFor(0)).toBe(null); expect(titleFor(1)).toBe('Beginner'); expect(titleFor(99)).toBe('Sharpshooter'); expect(titleFor(100)).toBe('Best shooter'); expect(titleFor(9999)).toBe('Legend'); expect(nextTitle(99)).toEqual([100, 'Best shooter']); expect(nextTitle(500)).toBe(null); expect([...TITLES].sort((a, b) => a[0] - b[0])).toEqual(TITLES) })
  test('what is broken is made good or left out', () => {
    expect(checkHunt({})).toBe(null); expect(checkHunt({ kinds: [] })).toBe(null)
    expect(checkHunt({ shots: 1, hits: 'x', kills: 900, perfect: 900, far: -3, farName: 7, kinds: { deer: { n: 3, perfect: 8, far: 5e9, first: 1 }, '<b>': { n: 9 }, cow: { n: NaN }, goat: null } })).toEqual({ shots: 3, hits: 3, kills: 3, perfect: 3, far: 0, farName: '', faints: 0, kinds: { deer: { n: 3, perfect: 3, far: 0, first: 1 } } })
  })
  test('the browser keeps it, two pages both count, and it is forgotten with everything else', async () => {
    const shelf = memoryShelf(), a = openSaves({ shelf }), b = openSaves({ shelf }); expect(await a.hunt()).toEqual(NONE); await a.hunt([{ shot: true }, kill('deer', 'head', 30)]); await b.hunt([{ shot: true }, kill('boar', 'body', 20)]); expect(await openSaves({ shelf }).hunt()).toMatchObject({ shots: 2, kills: 2, perfect: 1, far: 30, kinds: { deer: { n: 1 }, boar: { n: 1 } } })
    await shelf.put('more', 'hunt', { v: 99, kinds: {} }); expect(await a.hunt([{ shot: true }])).toBe(null); expect(await shelf.get('more', 'hunt')).toEqual({ v: 99, kinds: {} }); await a.forgetEverything(); expect(await a.hunt()).toEqual(NONE)
  })
})
