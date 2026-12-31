import { expect, test } from 'vitest'
import { sunFrom, sunOver } from '../src/sky/sun'

const PALAKKAD = { lat: 10.77, lon: 76.65 }, indian = (h: number, m: number) => new Date(Date.UTC(2026, 11, 31, h, m) - 5.5 * 36e5)
test('the sun stands over the right place', () => {
  const june = sunOver(new Date('2026-06-21T12:00:00Z')); expect(june.lat).toBeCloseTo(23.4, 0); expect(Math.abs(june.lon)).toBeLessThan(1)
  const december = sunOver(new Date('2026-12-31T06:00:00Z')); expect(december.lat).toBeCloseTo(-23.1, 0); expect(december.lon).toBeGreaterThan(89.5); expect(december.lon).toBeLessThan(92)
})
test('in Palakkad on 31 December it rises at about 6:42 and stands highest at about 12:27', () => {
  const height = (d: Date) => (Math.asin(sunFrom(PALAKKAD, d).y) * 180) / Math.PI
  expect(Math.abs(height(indian(6, 42)) + 0.83)).toBeLessThan(0.6)
  let best = 0, at = 0; for (let m = 660; m < 840; m++) { const h = height(indian(0, m)); if (h > best) { best = h; at = m } }
  expect(Math.abs(at - 747)).toBeLessThanOrEqual(2)
})
test('it rises in the east and stands in the south there in winter', () => {
  expect(sunFrom(PALAKKAD, indian(8, 0)).x).toBeGreaterThan(0.5); expect(sunFrom(PALAKKAD, indian(12, 27)).z).toBeGreaterThan(0.4)
})
