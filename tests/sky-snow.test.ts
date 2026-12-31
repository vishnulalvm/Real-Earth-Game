import { expect, test } from 'vitest'
import { snowLine, usualSnow, type Weather } from '../src/data/weather'
import { createSlow, skyNumbers, wetAfter } from '../src/sky/numbers'
import { DROPS, dropsFor, flakesFor } from '../src/sky/rain'
import { freshLine } from '../src/sky/sky'
import { PLACES } from '../src/ui/places'

const DAY: Weather = { temperature: 15, humidity: 60, rain: 0, wind: 8, from: 270, clouds: 0.3 }, JANUARY = new Date('2027-01-20T12:00:00Z'), AUGUST = new Date('2026-08-20T12:00:00Z')
const at = (name: string) => PLACES.find((p) => p.name === name)!
/** Height of the ground, and of the highest mountain that one sees from there. */
const LAND: Record<string, [number, number]> = { Palakkad: [86, 1500], Munnar: [1500, 2695], Varkala: [20, 300], 'Fort Kochi': [3, 50], Paris: [35, 130], Zermatt: [1613, 4478], 'Cape Town': [60, 1085], Kyoto: [50, 850], 'Rio de Janeiro': [10, 1020], Queenstown: [318, 2343] }
/** 0 no snow at this height .. 1 all white. */
const white = (height: number, line: number) => Math.min(1, Math.max(0, (height - line + 150) / 300))

test('every place of the list has a height here', () => { for (const p of PLACES) expect(LAND[p.name], p.name).toBeDefined() })
test('where the service finds no snow there is none, in summer and in winter, with or without the freezing height', () => {
  for (const p of PLACES) for (const date of [JANUARY, AUGUST]) for (const freezing of [undefined, 500, 3000, 5400]) { const here = LAND[p.name]![0]; expect(white(here, snowLine({ ...DAY, snowDepth: 0, elevation: here, freezing }, p.lat, date)), `${p.name} ${date.getUTCMonth() + 1} ${freezing}`).toBe(0) }
})
test('nothing is ever white in Kerala, Rio, the Sahara and Cape Town, also when nothing is known', () => {
  for (const [lat, top] of [[at('Munnar').lat, 2695], [at('Palakkad').lat, 1500], [at('Rio de Janeiro').lat, 1020], [at('Cape Town').lat, 1085], [23.3, 2908], [25, 500]] as const) for (const date of [JANUARY, AUGUST]) for (const more of [{}, { snowDepth: 0, elevation: 100, freezing: 3500 }]) expect(white(top, snowLine({ ...DAY, ...more }, lat, date)), `${lat} ${top}`).toBe(0)
})
test('the high mountains around Zermatt and Queenstown are white in their summer too, and their valleys are green', () => {
  const zermatt = snowLine({ ...DAY, snowDepth: 0, elevation: 1613, freezing: 4200 }, at('Zermatt').lat, AUGUST), queenstown = snowLine({ ...DAY, snowDepth: 0, elevation: 318, freezing: 3080 }, at('Queenstown').lat, JANUARY)
  expect(white(4478, zermatt)).toBe(1); expect(white(1613, zermatt)).toBe(0); expect(zermatt).toBeGreaterThan(2500); expect(zermatt).toBeLessThan(3400); expect(white(2343, queenstown)).toBeGreaterThan(0.7); expect(white(1000, queenstown)).toBe(0)
  // also when the service answered for a glacier in the neighbourhood
  expect(white(1613, snowLine({ ...DAY, snowDepth: 3, elevation: 3800, freezing: 4000 }, 46, AUGUST))).toBe(0)
})
test('the snow that lies in Zermatt now: from a thin patchy one to deep', () => {
  const of = (snowDepth: number) => white(1613, snowLine({ ...DAY, temperature: -3, snowDepth, elevation: 1613, freezing: 1610 }, at('Zermatt').lat, JANUARY)); expect(of(0)).toBe(0); expect(of(0.01)).toBeGreaterThan(0.1); expect(of(0.01)).toBeLessThan(0.5); expect(of(0.06)).toBe(1); expect(of(0.42)).toBe(1)
  let before = 0; for (const d of [0.01, 0.015, 0.02, 0.03, 0.05, 0.1, 0.3, 1]) { expect(of(d)).toBeGreaterThanOrEqual(before); before = of(d) }
  expect(snowLine({ ...DAY, snowDepth: 1.09, elevation: 2380, freezing: 1840 }, 46, JANUARY)).toBeLessThan(1400)
})
test('what is usual follows the latitude and the month, softly and in both halves of the Earth', () => {
  expect(usualSnow(0, AUGUST)).toBeGreaterThan(4700); expect(usualSnow(46, AUGUST)).toBeCloseTo(2900, -2); expect(usualSnow(75, AUGUST)).toBeCloseTo(300, -2); expect(usualSnow(46, JANUARY)).toBeLessThan(1000); expect(usualSnow(-45, JANUARY)).toBeGreaterThan(usualSnow(-45, AUGUST) + 600)
  for (let lat = -84; lat < 84; lat++) for (const d of [JANUARY, AUGUST]) expect(Math.abs(usualSnow(lat + 1, d) - usualSnow(lat, d))).toBeLessThan(320)
  for (const lat of [46, -45, 65]) for (let d = 0; d < 365; d += 5) expect(Math.abs(usualSnow(lat, new Date(Date.UTC(2026, 0, 1 + d))) - usualSnow(lat, new Date(Date.UTC(2026, 0, 6 + d))))).toBeLessThan(140)
})
test('new snow lies around the person after a while, and more of it reaches further down', () => { expect(freshLine(0, 500)).toBe(Infinity); expect(white(500, freshLine(0.05, 500))).toBe(0); expect(white(500, freshLine(1.5, 500))).toBe(1); expect(freshLine(10, 500)).toBeLessThan(freshLine(1, 500)) })
test('snow: brighter than rain, seen less far, and the ground stays dry', () => {
  const rain = skyNumbers({ ...DAY, temperature: 8, rain: 3, clouds: 1 }, 0.5), snow = skyNumbers({ ...DAY, temperature: -4, rain: 3, clouds: 1 }, 0.5); expect(snow.dark).toBeLessThan(rain.dark); expect(snow.fill).toBeGreaterThan(rain.fill); expect(snow.hazeTo).toBeLessThan(rain.hazeTo * 0.7); expect(snow.snow).toBe(1); expect(rain.snow).toBe(0)
  let wet = 0; for (let i = 0; i < 300; i++) wet = wetAfter(wet, { ...DAY, temperature: -4, rain: 3 }, 1); expect(wet).toBe(0); wet = 1; for (let i = 0; i < 300; i++) wet = wetAfter(wet, { ...DAY, temperature: -4 }, 1); expect(wet).toBeLessThan(0.1)
})
test('there are more flakes than drops for the same water, and never too many', () => { for (const mm of [0.1, 0.5, 2, 8]) expect(flakesFor(mm)).toBeGreaterThan(dropsFor(mm)); expect(flakesFor(0)).toBe(0); expect(flakesFor(90)).toBe(DROPS) })
test('what is known of the snow goes over with the weather and can be missing again', () => {
  const s = createSlow({ ...DAY, snowDepth: 0.4, elevation: 1600 }); expect(s.set({ ...DAY, snowDepth: 0.4, elevation: 1600 }, 5)).toBe(false); expect(s.set({ ...DAY, snowDepth: 0.5, elevation: 1600 }, 5)).toBe(true); expect(s.now.snowDepth).toBe(0.5); s.set(DAY, 5); expect(s.now.snowDepth).toBeUndefined()
})
