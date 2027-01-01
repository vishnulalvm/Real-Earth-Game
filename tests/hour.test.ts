import { expect, test } from 'vitest'
import { clockAt, createHour, isNight, morning, sunHigh } from '../src/visit/hour'
const PLACES = [{ lat: 10.77, lon: 76.65 }, { lat: 48.85, lon: 2.35 }, { lat: -33.9, lon: 151.2 }, { lat: 21.3, lon: -157.8 }, { lat: 0, lon: 179.9 }, { lat: 0, lon: -179.9 }]
test('at every hour of the day the morning is bright and less than a day away', () => {
  for (const p of PLACES) for (let h = 0; h < 48; h++) { const now = Date.UTC(2026, 11, 31, h, 17), m = morning(p, now); expect(sunHigh(p, m)).toBeGreaterThan(0.15); expect(Math.abs(m - now)).toBeLessThan(864e5) }
})
test('night is told from day, and the winter at the pole is not called a night that can be changed', () => {
  const now = Date.UTC(2026, 11, 31, 14); expect(isNight(PLACES[0], now)).toBe(true); expect(isNight(PLACES[1], now)).toBe(false); expect(isNight({ lat: 80, lon: 15 }, now)).toBe(false)
})
test('the sun glides over, and comes back to the real time', () => {
  const hour = createHour(false), p = PLACES[0], now = Date.UTC(2026, 11, 31, 14); expect(hour.at(p, now, false, 0.1, false).getTime()).toBe(now)
  let last = now; for (let i = 0; i < 40; i++) { const t = hour.at(p, now, true, 0.1, false).getTime(); expect(t).toBeLessThanOrEqual(last); last = t } expect(last).toBe(morning(p, now))
  for (let i = 0; i < 40; i++) last = hour.at(p, now, false, 0.1, false).getTime(); expect(last).toBe(now); expect(hour.at(p, now, true, 0.01, true).getTime()).toBe(morning(p, now))
})
test('the clock is that of the place, not that of the computer', () => {
  const now = Date.UTC(2027, 0, 1, 13, 12), plain = (t: string) => t.replace(/\s/g, ' ')
  for (const [zone, text] of [[330, '6:42 PM'], [540, '10:12 PM'], [0, '1:12 PM'], [-600, '3:12 AM'], [345, '6:57 PM'], [765, '1:57 AM']] as const) expect(plain(clockAt(zone, now, 'en-US'))).toBe(text)
  expect(clockAt(330, now, 'de-DE')).toBe('18:42')
})
