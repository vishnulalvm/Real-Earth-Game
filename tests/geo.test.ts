import { expect, test } from 'vitest'
import { cornerOf, frameAt, placeFrom, squareAt, tileOf, toMetres, toPlace, EQUATOR } from '../src/world/geo'

const places = [[10.77, 76.74], [10.089, 77.06], [48.8566, 2.3522], [-33.92, 18.42], [64.1, -21.9], [0, 0], [-45, 179.99]].map(([lat, lon]) => ({ lat, lon }))
test('a place turned into metres and back is right to 1 cm', () => {
  for (const home of places) for (const [dx, dz] of [[0, 0], [1234.5, -987.6], [-20_000, 15_000]]) {
    const f = frameAt(home), m = toMetres(f, home), p = toPlace(f, m.x + dx, m.z + dz), back = toMetres(f, p)
    expect(Math.hypot(back.x - m.x - dx, back.z - m.z - dz)).toBeLessThan(0.01)
  }
})
test('metres are true metres near the place of landing', () => {
  for (const home of places) { const f = frameAt(home), a = toMetres(f, home), b = toMetres(f, { lat: home.lat + 0.001, lon: home.lon }); expect(Math.abs(a.z - b.z) / (EQUATOR / 360_000)).toBeCloseTo(1, 2) }
})
test('squares meet, and the zero point moves by whole ones', () => {
  const f = frameAt(places[0]), t = tileOf(places[0]), c = cornerOf(f, { x: t.x + 1, y: t.y + 2 })
  expect(c).toEqual({ x: f.side, z: 2 * f.side }); expect(squareAt(f, c.x + 1, c.z - 1)).toEqual({ x: t.x + 1, y: t.y + 1 }); expect(squareAt(f, -0.5, 0.5)).toEqual({ x: t.x - 1, y: t.y })
  const g = { zero: { x: t.x + 3, y: t.y - 2 }, side: f.side }, a = toMetres(f, places[0]), b = toMetres(g, places[0]); expect(b.x - a.x).toBeCloseTo(-3 * f.side, 6); expect(b.z - a.z).toBeCloseTo(2 * f.side, 6)
})
test('the place in the address', () => {
  expect(placeFrom('#at=10.089,77.06')).toEqual({ lat: 10.089, lon: 77.06 }); expect(placeFrom('#x&at=-3,-4.5&cam=1,2,3')).toEqual({ lat: -3, lon: -4.5 })
  for (const bad of ['', '#at=', '#at=91,0', '#at=10', '#at=1,999']) expect(placeFrom(bad)).toBeNull()
})
