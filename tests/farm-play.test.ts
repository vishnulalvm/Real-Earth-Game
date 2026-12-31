import { setFlagsFromString } from 'node:v8'
import { runInNewContext } from 'node:vm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPlay, PACE, type Play, type PlayOptions, type Where } from '../src/farm/play'
import { KEY, kept, readSave, type Shelf } from '../src/farm/save'
import { readSeason, seasonOf } from '../src/farm/farm'
import { newSeason, over, type Hour, type Work } from '../src/farm/season'
import { VALUES } from '../src/farm/values'

// The panel brings its style along; here nobody sees it.
vi.mock('../src/farm/farm.css', () => ({}))

const PLACES: Record<Where, { x: number; z: number }> = { field: { x: 0, z: 0 }, gate: { x: 30, z: 0 }, yard: { x: 0, z: 60 }, market: { x: 900, z: 0 } }
const at = (w: Where, x: number, z: number) => Math.hypot(x - PLACES[w].x, z - PLACES[w].z) < 10
const shelf = (): Shelf & { box: Map<string, string> } => { const box = new Map<string, string>(); return { box, getItem: (k) => box.get(k) ?? null, setItem: (k, v) => { box.set(k, v) }, removeItem: (k) => { box.delete(k) } } }
const fine = (days: number): (Hour & { from: number; clouds: number })[] => Array.from({ length: days * 24 }, (_, i) => ({ temperature: 28 + 4 * Math.sin(((i % 24) - 9) * 0.26), humidity: 68, rain: i % 24 === 15 ? 3 : 0, wind: 9, from: 250, clouds: 0.4 }))
const open = (more: Partial<PlayOptions> = {}) => { const s = shelf(), said: (string | null)[] = []; return { said, box: s, play: createPlay({ hours: fine(VALUES.days), year: 2025, shelf: s, say: (t) => { said.push(t) }, at, ...more }) } }
/** Somebody who walks to where something has to be done, and presses E. */
function go(p: Play, until: () => boolean, each?: () => void): Work[] {
  const did: Work[] = []; let person = PLACES.field
  for (let i = 0; i < 400_000 && !until(); i++) {
    const s = p.season; person = s.stage === 'growing' && s.gate === 'closed' && s.water < 20 ? PLACES.gate : s.stage === 'yard' || s.stage === 'sacks' ? PLACES.yard : s.stage === 'loaded' ? PLACES.market : PLACES.field
    p.update(0.05, person); if (p.shown.night) p.skipNight()
    const o = p.offer(person.x, person.z); if (o?.can && !(o.work === 'harvest' && s.growth < 0.98) && !(o.work === 'pack' && s.grain > 0.142)) { if (p.act()) did.push(o.work) } each?.()
  }
  return did
}
const real = { ...VALUES }
const short = () => Object.assign(VALUES, { days: 5, ripe: 60 })
afterEach(() => { Object.assign(VALUES, real) })

describe('one short season of 5 days', () => {
  beforeEach(short)
  it('goes from sowing to selling', () => {
    const { play, said, box } = open(); expect(play.season.hour).toBe(PACE.morning); expect(said).toEqual([]); const begin = play.shown.money
    const did = go(play, () => !!play.shown.end)
    expect(did.filter((w) => w !== 'weed' && w !== 'in' && w !== 'closed')).toEqual(['prepare', 'sow', 'harvest', 'pack', 'load', 'sell'])
    expect(play.season.stage).toBe('sold'); expect(play.shown.end!.sacks).toBeGreaterThan(14); expect(play.shown.end!.profit).toBeGreaterThan(10_000); expect(play.shown.money).toBe(begin + play.shown.end!.profit)
    expect(said[0]).toContain('prepare'); expect(said.filter((t) => t && /!|points|score/i.test(t))).toEqual([]); expect(kept(box)!.season.stage).toBe('sold'); expect(kept(box)!.sold).toBe(1)
    // Another one: the money stays, the hints do not come again.
    const money = play.season.money, before = said.length; play.again(fine(5), 2024); expect(play.shown.end).toBeNull(); expect(play.season.money).toBe(money); play.update(0.1, PLACES.field); expect(said.length).toBe(before); expect(play.shown.offer!.work).toBe('prepare')
  })
  it('names the button where there are no keys', () => { const { play } = open({ touch: true }); expect(play.shown.hint).toBe('Go to the field and tap the button to prepare it.') })
  it('goes on at the same day after the page was closed', () => {
    const a = open(); go(a.play, () => a.play.season.hour >= 2 * 24 + 15); const text = a.box.box.get(KEY)!, saved = kept(a.box)!; expect(saved.season.hour).toBe(2 * 24 + PACE.morning)
    const b = open({ season: saved.season, sold: saved.sold, shelf: a.box }); expect(b.play.shown.day).toBe(3); expect(b.play.shown.day).toBe(a.play.shown.day); expect(b.play.season).toEqual(readSave(text)!.season)
    go(b.play, () => !!b.play.shown.end); expect(b.play.season.stage).toBe('sold')
  })
  it('needs the jeep for loading and selling, when there is one', () => {
    let jeep: { x: number; z: number } | null = null; const { play } = open({ jeep: () => jeep }); go(play, () => play.season.stage === 'sacks'); for (let i = 0; i < 35; i++) play.update(0.1, PLACES.yard); expect(play.act()).toBe(false); expect(play.season.stage).toBe('sacks')
    expect(play.offer(PLACES.yard.x, PLACES.yard.z)).toMatchObject({ can: false, words: 'Bring the jeep to the yard' }); jeep = { ...PLACES.yard }; expect(play.offer(PLACES.yard.x, PLACES.yard.z)!.can).toBe(true)
  })
  it('takes some seconds for each work, and does only one at a time', () => {
    const { play } = open(); play.update(0.1, PLACES.field); expect(play.act()).toBe(true); expect(play.act()).toBe(false); expect(play.shown.doing).toBe('Preparing the field'); expect(play.shown.offer).toBeNull(); for (let i = 0; i < 39; i++) play.update(0.1, PLACES.field); expect(play.doing).not.toBeNull(); play.update(0.2, PLACES.field); expect(play.doing).toBeNull()
    play.update(0.1, { x: 500, z: 500 }); expect(play.act()).toBe(false); expect(play.shown.offer).toBeNull()
  })
})
it('a day takes a minute, and a night can be skipped', () => {
  const { play } = open(); for (let i = 0; i < 600; i++) play.update(0.1, PLACES.gate); expect(play.time).toBeCloseTo(30, 1); expect(play.shown.night).toBe(false); play.skipNight(); play.update(0.1, PLACES.gate); expect(play.time).toBeLessThan(31)
  while (!play.shown.night) play.update(0.1, PLACES.gate); play.skipNight(); let s = 0; while (play.time % 24 !== PACE.morning && s < 5) { play.update(0.05, PLACES.gate); s += 0.05 } expect(s).toBeLessThan(1.2); expect(play.time).toBeCloseTo(54, 3); expect(play.shown.night).toBe(false)
})
it('who does nothing comes to the end, and can begin again', () => { Object.assign(VALUES, { days: 5 }); const { play } = open(); for (let i = 0; i < 4000 && !play.shown.end; i++) play.update(0.1, PLACES.market); expect(play.shown.end!.earned).toBe(0); play.again(fine(5), 2025); play.update(0.1, PLACES.field); expect(play.act()).toBe(true) })

describe('saving', () => {
  it('takes nothing that is broken', () => {
    const good = JSON.stringify({ version: 1, season: newSeason(), sold: 0, year: 2025 }); expect(readSave(good)).not.toBeNull()
    for (const bad of [null, '', '{', '7', '[]', 'null', '{"version":1}', good.replace('"version":1', '"version":9'), good.replace('"stage":"bare"', '"stage":"gone"'), good.replace('"hour":0', '"hour":"x"'), good.replace('"hour":0', '"hour":1.5'), good.replace('"water":0', '"water":1e99'), good.replace('"days":[]', '"days":[null]'), good.replace('"days":[]', '"days":{}'), good.replace(/"lost":\{[^}]*\}/, '"lost":3'), good.replace('"growth":0', '"growth":-1')]) expect(readSave(bad), String(bad)).toBeNull()
    expect(readSave(good.replace('"hour":0', '"hour":0,"more":{"a":1}'))!.season).toEqual(newSeason())
  })
  it('never breaks the page when nothing can be kept', () => { const no: Shelf = { getItem: () => { throw Error('no') }, setItem: () => { throw Error('full') }, removeItem: () => {} }; expect(kept(no)).toBeNull(); const { play } = open({ shelf: no }); expect(() => play.save()).not.toThrow() })
})
it('50 days leave nothing behind in the memory', () => {
  setFlagsFromString('--expose_gc'); const gc = runInNewContext('gc') as () => void, { play, box } = open(); const heap = () => { gc(); gc(); return process.memoryUsage().heapUsed }
  go(play, () => play.season.hour >= 24 * 5); const before = heap(); let told = 0; play.on(() => { told++ }); go(play, () => play.season.hour >= 24 * 55); const grown = heap() - before
  expect(play.season.hour).toBeGreaterThanOrEqual(24 * 55); expect(over(play.season)).toBe(false); expect(told).toBeGreaterThan(50); expect(grown).toBeLessThan(400_000); expect([...box.box.keys()]).toEqual([KEY]); expect(box.box.get(KEY)!.length).toBeLessThan(4000); console.log(`50 days: ${(grown / 1000).toFixed(0)} KB more, the save has ${box.box.get(KEY)!.length} letters`)
}, 30_000)
it('the weather of a season is checked, and asks for the middle of the square only', async () => {
  const hours = readSeason({ hours: Array.from({ length: 30 }, (_, i) => (i === 3 ? null : { temperature: i === 4 ? 'x' : 25, humidity: 400, rain: -1, wind: 5, from: 10, clouds: 0.5 })) }); expect(hours).toHaveLength(30); expect(hours[4]).toEqual({ temperature: 25, humidity: 100, rain: 0, wind: 5, from: 10, clouds: 0.5 }); expect(() => readSeason({ error: 'no' })).toThrow()
  const asked: string[] = [], old = globalThis.fetch; globalThis.fetch = (async (u: string) => { asked.push(u); return new Response(JSON.stringify({ hours })) }) as typeof fetch
  try { await seasonOf({ lat: 10.7712345, lon: 76.7412345 }, 2025); await seasonOf({ lat: 10.7731, lon: 76.7455 }, 2025) } finally { globalThis.fetch = old } expect(asked[0]).toBe(asked[1]); expect(asked[0]).not.toContain('10.7712')
})
