import { expect, test } from 'vitest'
import { createWeather, FRIENDLY, isStorm, middleOf, readWeather, symbolFor, wordsFor, type Weather } from '../src/data/weather'
import { tileOf } from '../src/world/geo'

const PLACE = { lat: 10.772345, lon: 76.741234 }, ANSWER = { temperature: 28.4, humidity: 90, rain: 1.2, wind: 12, from: 250, clouds: 0.9, time: '2026-12-31T10:00:00.000Z', source: 'Open-Meteo', age: 60 }
const later = () => new Promise((f) => setTimeout(f, 0))
function trial(answer: () => unknown = () => ANSWER) {
  const asked: string[] = [], t = { now: Date.UTC(2026, 11, 31, 6) }, w = createWeather({ clock: () => t.now, ask: async (path) => { asked.push(path); return answer() } })
  return { asked, w, t, pass: async (seconds: number, place = PLACE) => { for (let s = 0; s < seconds; s += 10) { t.now += 10_000; w.update(place, 10); await later() } } }
}
test('it never tells the exact place, only the middle of the square', async () => {
  const { asked, pass } = trial(); await pass(10); expect(asked).toHaveLength(1)
  expect(asked[0]).not.toContain('10.7723'); expect(asked[0]).not.toContain('76.7412')
  const q = new URL(asked[0]!, 'http://x').searchParams, told = { lat: Number(q.get('lat')), lon: Number(q.get('lon')) }; expect(told).toEqual(middleOf(PLACE)); expect(tileOf(told)).toEqual(tileOf(PLACE)); expect([...q.keys()]).toEqual(['lat', 'lon'])
  // two people in one square cannot be told apart
  const other = { lat: PLACE.lat + 0.0007, lon: PLACE.lon - 0.0009 }; expect(tileOf(other)).toEqual(tileOf(PLACE)); expect(middleOf(other)).toEqual(middleOf(PLACE))
})
test('it asks again after 15 minutes, and after a failure in 5', async () => {
  const good = trial(); await good.pass(890); expect(good.asked).toHaveLength(1); await good.pass(40); expect(good.asked).toHaveLength(2)
  const bad = trial(() => { throw Error('503') }); await bad.pass(290); expect(bad.asked).toHaveLength(1); expect(bad.w.now().missing).toBe(true); expect(bad.w.now().weather).toEqual(FRIENDLY); await bad.pass(40); expect(bad.asked).toHaveLength(2)
})
test('it asks at once in another region, but not at every step along its edge', async () => {
  const { asked, pass } = trial(), far = { lat: 10.95, lon: 76.74 }; await pass(20); await pass(20, far); expect(asked).toHaveLength(2)
  for (let i = 0; i < 10; i++) { await pass(10); await pass(10, far) } expect(asked).toHaveLength(2)
})
test('a failure later on keeps the last weather, which gets older', async () => {
  let ok = true; const { w, pass } = trial(() => { if (!ok) throw Error('503'); return ANSWER }); await pass(10); expect(w.now()).toMatchObject({ missing: false, words: '28 degrees, light rain', symbol: 'rain' }); expect(w.now().age).toBeCloseTo(60, 0)
  ok = false; await pass(1200); expect(w.now().missing).toBe(false); expect(w.now().age).toBeGreaterThan(1200)
})
test('words and symbols', () => {
  const w: Weather = { temperature: 28, humidity: 60, rain: 0, wind: 8, from: 0, clouds: 0.1 }
  expect(wordsFor(w)).toBe('28 degrees, sunny'); expect(wordsFor(w, true)).toBe('28 degrees, clear night'); expect(symbolFor(w)).toBe('sun'); expect(symbolFor(w, true)).toBe('moon'); expect(symbolFor({ ...w, clouds: 0.5 })).toBe('sunCloud'); expect(symbolFor({ ...w, clouds: 0.5 }, true)).toBe('moonCloud')
  expect(symbolFor({ ...w, clouds: 1 })).toBe('cloud'); expect(symbolFor({ ...w, humidity: 99, wind: 2 })).toBe('mist'); expect(symbolFor({ ...w, rain: 20, wind: 45 })).toBe('storm'); expect(isStorm({ ...w, rain: 20, wind: 5 })).toBe(false); expect(wordsFor({ ...w, rain: 12 })).toBe('28 degrees, heavy rain')
})
test('a strange answer does no harm', () => {
  expect(() => readWeather({ error: 'no' })).toThrow(); expect(() => readWeather(null)).toThrow()
  expect(readWeather({ temperature: 20, humidity: 400, rain: -3, wind: NaN, from: 90 }).weather).toEqual({ temperature: 20, humidity: 100, rain: 0, wind: FRIENDLY.wind, from: 90, clouds: FRIENDLY.clouds })
})
