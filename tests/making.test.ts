import { describe, expect, it } from 'vitest'
import { createMaking, TIMES, type Arrived, type Making } from '../src/world/making'
import { LAYERS, MADE, type Layer } from '../src/world/parts'

const nothing: Arrived = { heights: false, picture: false, roads: 0, houses: 0, waters: 0, plants: 0, all: false, failed: false, waited: 0 }
const full: Arrived = { heights: true, picture: true, roads: 919, houses: 7502, waters: 12, plants: 3400, all: true, failed: false, waited: 0 }
/** Plays it, with what has arrived at each second. */
function play(arrived: (t: number) => Partial<Arrived>, { seconds = 60, calm = false, skipAt = Infinity, dt = 1 / 60 } = {}) {
  const making = createMaking({ calm }), seen: { t: number; m: Making }[] = []; let doneAt = Infinity, overAt = Infinity
  for (let k = 0; k * dt < seconds; k++) {
    const t = k * dt; if (t >= skipAt && t - dt < skipAt) making.skip()
    const m = making.update(dt, { ...nothing, waited: t, ...arrived(t) }); seen.push({ t, m: { ...m, made: { ...m.made } } })
    if (m.done && doneAt === Infinity) doneAt = t
    if (m.over) { overAt = t; break }
  }
  const texts = [...new Set(seen.map((s) => s.m.text))].filter((t) => t !== null)
  const began = (l: Layer) => seen.find((s) => s.m.made[l] > 0)?.t ?? Infinity
  return { seen, doneAt, overAt, texts, began, last: seen[seen.length - 1].m }
}
const grows = (p: ReturnType<typeof play>) => { for (const l of LAYERS) for (let i = 1; i < p.seen.length; i++) if (p.seen[i].m.made[l] < p.seen[i - 1].m.made[l] - 1e-6) throw Error(`${l} goes back at ${p.seen[i].t}`) }

describe('the making of the land', () => {
  it('takes about 4 seconds when everything is there at once', () => {
    const p = play(() => full); grows(p)
    expect(p.doneAt).toBeGreaterThan(3.6); expect(p.doneAt).toBeLessThan(4.3)
    expect(p.last.made).toEqual(Object.fromEntries(LAYERS.map((l) => [l, MADE]))); expect(p.last.text).toBeNull()
  })
  it('takes 6 to 7.5 seconds when the data come during the flight in', () => {
    const p = play((t) => (t < 0.8 ? {} : full)); grows(p)
    expect(p.doneAt).toBeGreaterThan(6); expect(p.doneAt).toBeLessThan(7.5)
  })
  it('keeps the order of the layers, and says the true numbers', () => {
    const p = play((t) => (t < 0.8 ? {} : full)), starts = LAYERS.map(p.began)
    expect(starts).toEqual([...starts].sort((a, b) => a - b))
    for (const t of ['Reading the heights', 'Drawing 919 roads', 'Building 7,502 houses', 'Planting 3,400 trees', 'Filling 12 rivers and ponds']) expect(p.texts).toContain(t)
  })
  it('never starts a layer before its data are there, in whatever order they come', () => {
    const at = { heights: 5, picture: 2, roads: 1, houses: 7, waters: 9, plants: 3 }
    const p = play((t) => ({ heights: t >= at.heights, picture: t >= at.picture, roads: t >= at.roads ? 5 : 0, houses: t >= at.houses ? 5 : 0, waters: t >= at.waters ? 5 : 0, plants: t >= at.plants ? 5 : 0, all: t >= 9 })); grows(p)
    expect(p.began('grid')).toBeLessThan(0.1); expect(p.began('heights')).toBeGreaterThanOrEqual(5); expect(p.began('picture')).toBeGreaterThan(5); expect(p.began('water')).toBeGreaterThanOrEqual(9)
    expect(p.began('roads')).toBeGreaterThan(p.began('water')); expect(p.doneAt).toBeLessThan(14)
  })
  it('leaves out what a place does not have, and never names a 0', () => {
    const p = play((t) => (t < 0.5 ? {} : { heights: true, picture: true, all: true }))
    expect(p.doneAt).toBeLessThan(5); expect(p.texts.some((t) => /\b0\b/.test(t!))).toBe(false); expect(p.texts.some((t) => /road|house|tree|pond/.test(t!))).toBe(false)
    expect(play(() => ({ ...full, roads: 1 })).texts).toContain('Drawing 1 road')
  })
  it('waits with the grid when nothing comes, says so after 20 seconds, and never ends', () => {
    const p = play(() => ({}), { seconds: 40 })
    expect(p.doneAt).toBe(Infinity); expect(p.last.slow).toBe(true); expect(p.seen.find((s) => s.m.slow)!.t).toBeCloseTo(20, 0)
    expect(p.last.made.grid).toBeCloseTo(TIMES.reach); expect(p.last.made.heights).toBe(0); expect(p.last.text).toBe('Reading the heights'); expect(p.last.camera).toBeLessThan(1)
  })
  it('lands with what is there when a part failed, but not without ground', () => {
    const p = play((t) => ({ heights: t > 1, picture: false, failed: t > 4 })); expect(p.doneAt).toBeLessThan(6); expect(p.last.made.picture).toBe(MADE)
    const lost = play(() => ({ failed: true }), { seconds: 10 }); expect(lost.doneAt).toBe(Infinity); expect(lost.last.slow).toBe(true); expect(lost.last.text).toMatch(/could not/)
  })
  it('skips to the landing at any time, as soon as there is ground', () => {
    for (const skipAt of [0.05, 0.6, 1.5, 2.5, 3.5]) { const p = play(() => full, { skipAt }); grows(p); expect(p.doneAt).toBeLessThan(skipAt + 1.1); expect(p.overAt - p.doneAt).toBeLessThan(1.6) }
    const late = play((t) => ({ heights: t >= 3 }), { skipAt: 0.5 }); expect(late.doneAt).toBeGreaterThanOrEqual(3); expect(late.doneAt).toBeLessThan(3.1)
  })
  it('fades instead of running when less movement is wished', () => {
    const p = play((t) => (t < 1 ? {} : full), { calm: true })
    expect(p.doneAt).toBeLessThan(2); for (const { m } of p.seen) for (const l of LAYERS) expect([0, MADE]).toContain(m.made[l])
    expect(p.seen.find((s) => s.t < 1 && s.m.veil !== 1)).toBeUndefined(); expect(p.last.veil).toBe(0)
  })
  it('is as long with few frames a second as with many', () => {
    expect(Math.abs(play(() => full, { dt: 1 / 15 }).doneAt - play(() => full, { dt: 1 / 120 }).doneAt)).toBeLessThan(0.3)
  })
})
