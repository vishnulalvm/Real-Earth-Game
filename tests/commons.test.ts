import { afterEach, describe, expect, it } from 'vitest'
import { ADDED as STYLED, builtAt, REGIONS as LOOKS, regionAt } from '../src/built/regions'
import { lookOf, STYLE, STYLES, styleOf, styleWords } from '../src/built/style'
import { near, sizeOf, within, type Area } from '../src/commons/area'
import { builtForms, take, type PlantTold, type Taken } from '../src/commons/taken'
import { COVER, type Pack } from '../src/data/pack'
import { formsFrom, recipeOf, type PlantRecipe } from '../src/plants/recipe'
import { ADDED, roundFor } from '../src/plants/regions'
import { BUILT, FORMS } from '../src/plants/shapes'
import { plantsOf } from '../src/plants/where'
import { tileOf } from '../src/world/geo'

const KERALA = { lat: 10.77, lon: 76.74 }, COUNT = FORMS.length, FIRST = [...FORMS], NEW = COUNT
/** A square with a road and one house, all of it garden land with palms. */
function square(lat: number, lon: number, cover: number = COVER.palms, height = 50): Pack {
  const n = 257, t = tileOf({ lat, lon }), heights = new Float32Array((n + 2) ** 2).fill(height), cells = new Uint8Array(64 * 64).fill(cover), pic = new Uint8Array(16 * 16 * 3).map((_, i) => [120, 140, 100][i % 3])
  return {
    bytes: new ArrayBuffer(0), ...t, version: 1, quality: { height: 0, picture: 0, map: 0, all: 0 }, side: 1200, n, heights: () => heights, picture: () => ({ width: 16, height: 16, rgb: pic }), cover: () => ({ n: 64, cells }), names: () => [], sources: () => [], waters: () => [],
    roads: () => [{ kind: 4, surface: 0, bridge: false, width: 5, name: '', points: new Float32Array([0, height, 0.5, 1, height, 0.52]) }],
    houses: () => [{ kind: 0, floors: 1, roof: 1, colour: 0, floor: height, height: 3, seed: 1, rings: [new Float32Array([0.3, 0.3, 0.31, 0.3, 0.31, 0.31, 0.3, 0.31])] }],
  }
}
const papaya = (rev = 1, more: Partial<PlantTold & { at: number[] }> = {}): PlantTold & { at: number[] } => ({ id: 'papaya', rev, recipe: { ...recipeOf('areca-palm'), height: 4, variants: undefined } as PlantRecipe, mesh: null, where: { places: [{ ...KERALA, km: 100 }], on: ['near houses', 'palm gardens'], how_often: 'some', high: 900 }, at: [NEW], ...more })
const told = (t: Partial<Taken> = {}): Taken => ({ plants: [], styles: [], ...t }), ofForm = (d: ReturnType<typeof plantsOf>, form: number) => d.plants.form.reduce((n, f) => n + (f === form ? 1 : 0), 0)
afterEach(() => { take(told()) })

describe('the words of a plant', () => {
  it('make the same plant as the game had before', () => {
    for (const b of BUILT) {
      const now = formsFrom(recipeOf(b.id)!, null, b.kind), old = builtForms(b.id).map((k) => FIRST[k]); expect(now.length, b.id).toBe(old.length)
      for (const [k, f] of now.entries()) for (const fine of [true, false]) { const p = f.make(fine).position, q = old[k].make(fine).position; expect(p.length, b.id).toBe(q.length); let far = 0; for (let i = 0; i < p.length; i++) far = Math.max(far, Math.abs(p[i] - q[i])); expect(far, b.id).toBeLessThan(0.002); expect(f.trunk).toBeCloseTo(old[k].trunk, 2); expect(f.low, b.id).toBe(old[k].low) }
    }
  })
})

describe('places', () => {
  it('have a soft edge, and go over the line where the days change', () => {
    const c: Area = { lat: 10, lon: 76, km: 100 }, fiji: Area = { south: -20, north: -15, west: 176, east: -178 }
    expect(within(c, 10, 76)).toBe(1); expect(within(c, 10.85, 76)).toBeGreaterThan(0); expect(within(c, 10.85, 76)).toBeLessThan(1); expect(within(c, 11, 76)).toBe(0)
    expect(within(fiji, -17.5, 179)).toBe(1); expect(within(fiji, -17.5, -179)).toBe(1); expect(within(fiji, -17.5, 170)).toBe(0); expect(sizeOf(fiji)).toBeGreaterThan(300_000); expect(sizeOf(fiji)).toBeLessThan(400_000)
    expect(near(c, 12, 76, 130)).toBe(true); expect(near(c, 13, 76, 130)).toBe(false); expect(near(fiji, -17.5, -177.5, 100)).toBe(true); expect(near(fiji, -17.5, 10, 100)).toBe(false)
  })
})

describe('what people added', () => {
  it('grows in its region, at the same places each time, and nowhere else', () => {
    const before = plantsOf(square(KERALA.lat, KERALA.lon), 1200); take(told({ plants: [papaya()] })); expect(FORMS.length).toBeGreaterThan(NEW); expect(FORMS[NEW].kind).toBe('added')
    const a = plantsOf(square(KERALA.lat, KERALA.lon), 1200), b = plantsOf(square(KERALA.lat, KERALA.lon), 1200), many = ofForm(a, NEW); expect(many).toBeGreaterThan(50); expect(many).toBeLessThan(a.plants.form.length * 0.35); expect([...a.plants.place]).toEqual([...b.plants.place])
    // The old plants are still there, most of them.
    expect(a.plants.form.length - many).toBeGreaterThan(before.plants.form.length * 0.7)
    expect(ofForm(plantsOf(square(48.8, 2.3), 1200), NEW)).toBe(0); expect(ofForm(plantsOf(square(KERALA.lat, KERALA.lon, COVER.palms, 1000), 1200), NEW), 'too high above the sea').toBe(0)
    take(told()); expect([...plantsOf(square(KERALA.lat, KERALA.lon), 1200).plants.place]).toEqual([...before.plants.place])
  })
  it('leaves room for the plants of the region, however many are added', () => {
    const all = Array.from({ length: 12 }, (_, k) => papaya(1, { id: `plant-${k}`, at: [NEW + k], where: { places: [{ ...KERALA, km: 100 }], on: ['near houses', 'palm gardens'], how_often: 'many' } })); take(told({ plants: all })); expect(ADDED.length).toBe(12)
    const d = plantsOf(square(KERALA.lat, KERALA.lon), 1200), old = d.plants.form.reduce((n, f) => n + (f < COUNT ? 1 : 0), 0); expect(old).toBeGreaterThan(d.plants.form.length * 0.25)
  })
  it('a better plant takes the place of the old one, and goes back again', () => {
    const at = builtForms('coconut-palm'), tall = (f: number) => { const p = FORMS[f].make(true).position; let y = 0; for (let i = 1; i < p.length; i += 3) y = Math.max(y, p[i]); return y }, before = tall(at[0])
    const r = take(told({ plants: [{ ...papaya(3), id: 'coconut-palm', recipe: { ...recipeOf('coconut-palm')!, height: 20 }, where: null, at }] })); expect(r.forms).toEqual(at); expect(tall(at[0])).toBeGreaterThan(before + 5); expect(FORMS[at[0]].kind).toBe('coconut'); expect(ADDED.length).toBe(0)
    expect(take(told({ plants: [{ ...papaya(3), id: 'coconut-palm', recipe: recipeOf('coconut-palm')!, where: null, at }] })).forms, 'the same version is not made twice').toEqual([])
    expect(take(told()).forms.sort()).toEqual([...at].sort()); expect(FORMS[at[0]]).toBe(FIRST[at[0]])
  })
  it('one damaged entry does not take the others with it', () => {
    const warn = console.warn; console.warn = () => {}; try { take(told({ plants: [papaya(1, { id: 'broken', recipe: null as unknown as PlantRecipe, at: [NEW + 20] }), papaya(7)] })); expect(ADDED.map((a) => a.forms)).toContainEqual([NEW]) } finally { console.warn = warn }
  })
  it('chances of one plant do not depend on the others', () => { const w = papaya().where!; expect(roundFor('papaya', w, [1], 2).seed).toBe(roundFor('papaya', w, [5], 2).seed); expect(roundFor('papaya', w, [1], 2).seed).not.toBe(roundFor('jackfruit', w, [1], 2).seed) })
})

describe('styles of houses', () => {
  it('are the same after they went through the words of an AI', () => { for (const s of STYLES) expect(lookOf(styleOf(s.id)!, s.look)).toEqual(s.look); expect(Object.keys(styleWords(STYLES[0].look))).toEqual(Object.keys(STYLE)) })
  it('change for a whole land, and a town has its own: the smallest place counts', () => {
    const was = builtAt(KERALA.lat, KERALA.lon), style = (id: string, at: number, km: number, red: string) => ({ id, rev: 1, recipe: { ...styleOf('houses-india')!, walls: [red] }, where: { places: [{ ...KERALA, km }] }, at })
    take(told({ styles: [style('land', 6, 200, '#111111'), style('town', 7, 5, '#222222'), { id: 'houses-kerala', rev: 2, recipe: { ...styleOf('houses-kerala')!, porches: 0 }, where: null, at: was }] }))
    expect(LOOKS[regionAt(KERALA.lat, KERALA.lon)].walls[15]).toBe('#222222'); expect(LOOKS[regionAt(KERALA.lat + 0.5, KERALA.lon)].walls[0]).toBe('#111111'); expect(regionAt(48.8, 2.3)).toBe(builtAt(48.8, 2.3)); expect(LOOKS[was].porch).toBe(0); expect(LOOKS[was].broad).toBe(true)
    take(told()); expect(STYLED.length).toBe(0); expect(regionAt(KERALA.lat, KERALA.lon)).toBe(was); expect(LOOKS[was]).toBe(STYLES[was].look)
  })
})
