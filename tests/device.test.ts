/** What a phone begins with, and how it goes up and down its steps. All machines here are pretended. */
import { afterEach, expect, test, vi } from 'vitest'
import type { WebGLRenderer } from 'three'
import { amountsFor, cardPower, CHOSEN, HANDHELD, startFor, STEPS } from '../src/visit/device'
import { createLadder, createSizes } from '../src/visit/sizes'
import { morePieces } from '../src/earth/clouds'

afterEach(() => vi.unstubAllGlobals())
const CARDS: [string, 0 | 1 | 2][] = [
  ['ANGLE (Qualcomm, Adreno (TM) 619, OpenGL ES 3.2)', 0], ['Adreno (TM) 710', 1], ['Adreno (TM) 740', 2], ['Adreno (TM) 830', 2],
  ['ANGLE (ARM, Mali-G52 MC2, OpenGL ES 3.2)', 0], ['Mali-G57 MC2', 0], ['Mali-G610 MC4', 1], ['Mali-G715', 2], ['Mali-T830', 0], ['PowerVR Rogue GE8320', 0],
  ['Apple GPU', 2], ['Samsung Xclipse 920', 2], ['SwiftShader', 0], ['a card that nobody knows', 1],
]
test.each(CARDS)('%s has the power %i', (card, power) => expect(cardPower(card)).toBe(power))

test('a computer with a mouse begins with everything, and nothing is left out', () => {
  expect(HANDHELD).toBe(false); expect(startFor({ handheld: false, memory: 2, card: 'Mali-T830' })).toBeNull()
  expect(amountsFor(false, 2)).toMatchObject({ plain: Infinity, net: 1, middle: 4, plants: 2048, heaps: [3072, 512] })
})
test('the stronger the card, the higher the start, and little memory begins lower', () => {
  const at = (card: string, memory?: number) => startFor({ handheld: true, memory, card })!
  expect(at('Adreno (TM) 619').ground).toBeLessThan(at('Adreno (TM) 710').ground); expect(at('Adreno (TM) 710').ground).toBeLessThan(at('Apple GPU').ground)
  expect(at('Adreno (TM) 619', 2).ground).toBe(at('Adreno (TM) 619', 8).ground - 1)
  // Nobody begins with 60 pictures on the ground: that has to be earned. And nobody below the first step.
  for (const [card] of CARDS) for (const memory of [1, 2, 4, 8, undefined]) { const s = at(card, memory); expect(STEPS.ground[s.ground].pace).toBe(30); expect(STEPS.earth[s.earth]).toBeDefined() }
  const small = amountsFor(true, 2), large = amountsFor(true, 8); expect(small.heaps[0]).toBeLessThan(large.heaps[0]); expect(small.kept).toBeLessThan(large.kept); expect(amountsFor(true)).toEqual(large)
})
test('each step costs more than the one before, and what one chooses in the settings are steps that exist', () => {
  for (const steps of [STEPS.earth, STEPS.ground]) steps.slice(1).forEach((s, i) => { const b = steps[i]; expect(s.dots * s.pace).toBeGreaterThan(b.dots * b.pace); expect(s.level).toBeGreaterThanOrEqual(b.level); expect(s.pace).toBeGreaterThanOrEqual(b.pace) })
  for (const where of ['earth', 'ground'] as const) { const { low, medium, high } = CHOSEN[where]; expect(STEPS[where][high]).toBeDefined(); expect(low).toBeLessThan(medium); expect(medium).toBeLessThan(high) }
})

/** `seconds` of pictures, each `gap` after the one before. */
const run = (l: ReturnType<typeof createLadder>, seconds: number, gap: number, easy: boolean) => { const seen = [l.step()]; for (let t = 0; t < seconds; t += gap) if (l.felt(gap, easy)) seen.push(l.step()); return seen }
test('pictures that come too late lead down step by step, to the lowest and not below', () => { const l = createLadder(STEPS.ground, 3); expect(run(l, 30, 1 / 20, false)).toEqual([3, 2, 1, 0]); expect(run(l, 30, 1 / 20, false)).toEqual([0]) })
test('steady pictures change nothing, and single late ones neither', () => {
  const l = createLadder(STEPS.ground, 3); expect(run(l, 300, 1 / 30, false)).toEqual([3])
  for (let i = 0; i < 3000; i++) l.felt(i % 12 ? 1 / 30 : 0.09, false); expect(l.step()).toBe(3)
})
test('only after a long easy time it goes up', () => { const l = createLadder(STEPS.ground, 3); expect(run(l, 10, 1 / 30, true)).toEqual([3]); expect(run(l, 5, 1 / 30, true)).toEqual([3, 4]) })
test('what was too much a moment ago is not tried again', () => {
  const l = createLadder(STEPS.ground, 3); run(l, 14, 1 / 30, true); expect(l.step()).toBe(4); run(l, 2, 1 / 15, false); expect(l.step()).toBe(3)
  expect(run(l, 600, 1 / 30, true)).toEqual([3]); expect(l.more()).toBe(false)
})
test('a pause is no slow picture', () => { const l = createLadder(STEPS.ground, 3); for (let i = 0; i < 200; i++) { l.felt(2, false); l.felt(1 / 30, false) } expect(l.step()).toBe(3) })
test('after the card gave up it draws much less, and never so much again', () => { const l = createLadder(STEPS.ground, 4); l.broke(); expect(l.step()).toBe(2); expect(run(l, 300, 1 / 30, true)).toEqual([2]); l.broke(); l.broke(); expect(l.step()).toBe(0) })

function phone(start = { earth: 1, ground: 2 }) {
  vi.stubGlobal('devicePixelRatio', 3); vi.stubGlobal('innerWidth', 844); vi.stubGlobal('innerHeight', 390); vi.stubGlobal('addEventListener', () => {}); vi.stubGlobal('document', { hidden: false })
  let ratio = 0; const s = createSizes({ setPixelRatio: (r: number) => { ratio = r }, setSize: () => {}, getContext: () => ({}) } as unknown as WebGLRenderer, () => {}, start); s.apply()
  return { s, dots: () => (ratio * ratio * 844 * 390) / 1e6 }
}
test('a phone draws as many points as its step says, whatever the screen has', () => {
  const { s, dots } = phone(); expect(dots()).toBeCloseTo(STEPS.earth[1].dots, 2); s.view('ground'); expect(dots()).toBeCloseTo(STEPS.ground[2].dots, 2); expect(s.level()).toBe(STEPS.ground[2].level)
})
test('what the visitor chose wins over what the page measures', () => {
  const { s, dots } = phone(); s.view('ground'); s.set('high'); expect(dots()).toBeCloseTo(STEPS.ground[CHOSEN.ground.high].dots, 1)
  for (let i = 0; i < 600; i++) s.felt(1 / 10); expect(dots()).toBeCloseTo(STEPS.ground[CHOSEN.ground.high].dots, 1); s.set('auto'); expect(dots()).toBeCloseTo(STEPS.ground[2].dots, 2)
})
test('30 steady pictures on a screen of 60, 90 or 120, and about 20 while nothing moves', () => {
  for (const hz of [60, 90, 120]) for (const [calm, most] of [[false, 30], [true, 23]] as const) { const { s } = phone(); s.view('ground'); let n = 0; for (let i = 0; i < hz * 10; i++) if (s.due((i * 1000) / hz, calm)) n++; expect(n / 10).toBeLessThanOrEqual(most + 0.1); expect(n / 10).toBeGreaterThan(calm ? 17 : 29) }
})
test('a computer draws every picture that the screen can show', () => { vi.stubGlobal('devicePixelRatio', 2); vi.stubGlobal('innerWidth', 800); vi.stubGlobal('innerHeight', 600); vi.stubGlobal('addEventListener', () => {}); const s = createSizes({ setPixelRatio: () => {}, setSize: () => {} } as unknown as WebGLRenderer, () => {}); for (let i = 0; i < 100; i++) expect(s.due(i * 8.3, true)).toBe(true) })
test('the clouds are painted in more pieces while the card is quick, and in fewer when it is not', () => { let n = 1; for (let i = 0; i < 10; i++) n = morePieces(n, 1); expect(n).toBe(64); expect(morePieces(20, 3)).toBe(20); expect(morePieces(20, 12)).toBe(5); expect(morePieces(1, 200)).toBe(1) })
