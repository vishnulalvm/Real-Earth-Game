import { describe, expect, it } from 'vitest'
import { FLIGHT, planFlight, planRise } from '../src/earth/flight'
import { apart, RADIUS_KM, type View } from '../src/earth/view'
const home = 2.4, ways: [string, View, { lat: number; lon: number }][] = [
  ['Africa to Palakkad', { lat: 10, lon: 20, heading: 0, height: home }, { lat: 10.77, lon: 76.74 }],
  ['across the date line', { lat: -10, lon: 150, heading: 0, height: home }, { lat: 20, lon: -157 }],
  ['near the North Pole', { lat: 60, lon: 20, heading: 0, height: home }, { lat: 84.9, lon: -170 }],
  ['near the South Pole', { lat: 60, lon: 20, heading: 0, height: home }, { lat: -84.9, lon: 100 }],
  ['the other side', { lat: 48.9, lon: 2.3, heading: 20, height: home }, { lat: -36.85, lon: 174.76 }],
  ['a short way from low', { lat: 48.9, lon: 2.3, heading: 0, height: 0.03 }, { lat: 50.1, lon: 8.7 }],
  ['already there', { lat: 10.77, lon: 76.74, heading: 0, height: home }, { lat: 10.77, lon: 76.74 }],
]
describe('the flight', () => {
  for (const [name, from, to] of ways) it(name, () => {
    const f = planFlight(from, to, home), end = f.at(f.seconds), start = f.at(0)
    expect(apart(start, from)).toBeLessThan(1e-6); expect(start.height).toBeCloseTo(from.height, 6)
    expect(end).toEqual({ ...to, heading: 0, height: end.height }); expect(end.height * RADIUS_KM).toBeCloseTo(FLIGHT.end, 6); expect(f.veil(f.seconds)).toBe(1); expect(f.veil(0)).toBe(0)
    expect(apart(f.at(f.seconds - 0.001), to)).toBeLessThan(0.001); expect(f.seconds).toBeLessThan(6.5)
    // No jump, no detour, and nothing is not a number.
    let last = start, way = 0
    for (let t = 0; t <= f.seconds; t += 1 / 60) { const v = f.at(t), s = apart(last, v); expect(Number.isFinite(v.lat + v.lon + v.heading + v.height)).toBe(true); expect(s).toBeLessThan(4); expect(Math.abs(Math.log(v.height / last.height))).toBeLessThan(0.12); way += s; last = v }
    expect(way).toBeLessThan(apart(from, to) * 1.6 + 0.01)
  })
  it('comes up again over the same place', () => { const f = planRise({ lat: 10, lon: 76 }, home); expect(f.veil(0)).toBeGreaterThan(0.9); expect(f.veil(f.seconds)).toBe(0); expect(f.at(f.seconds)).toMatchObject({ lat: 10, lon: 76, heading: 0 }); expect(f.at(f.seconds).height).toBeCloseTo(home, 6) })
})
