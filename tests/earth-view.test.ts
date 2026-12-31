import { describe, expect, it } from 'vitest'
import { apart, hold, onScreen, stand, standing, under, type Lens, type View } from '../src/earth/view'
const lens: Lens = { up: Math.tan(20 * Math.PI / 180), side: Math.tan(20 * Math.PI / 180) * 16 / 9 }
const places = { kerala: { lat: 10.5, lon: 76.3 }, 'new zealand': { lat: -41, lon: 174.5 }, 'near the north pole': { lat: 88.5, lon: -40 }, 'on the date line': { lat: 5, lon: 179.95 } }
const views: View[] = [{ lat: 20, lon: 60, heading: 0, height: 2.4 }, { lat: -30, lon: -170, heading: 0, height: 2.4 }, { lat: 70, lon: 10, heading: 35, height: 1.2 }, { lat: 25, lon: 120, heading: -140, height: 3 }]

describe('a tap on the Earth', () => {
  for (const [name, p] of Object.entries(places)) it(`gives the right place: ${name}`, () => {
    let seen = 0
    for (const v of [...views, { ...p, lat: Math.min(p.lat, 80), heading: 10, height: 0.05 * 20 }]) { const s = onScreen(v, lens, p); if (!s.front) continue; seen++; expect(apart(under(v, lens, s.x, s.y)!, p)).toBeLessThan(0.01) }
    expect(seen).toBeGreaterThan(0)
  })
  it('beside the Earth there is no place', () => { expect(under(views[0], lens, 0.99, 0.99)).toBeNull(); expect(under(views[0], lens, 0.99, 0.99, true)).not.toBeNull() })
  it('north is up and east is right', () => { const v = { lat: 0, lon: 0, heading: 0, height: 2.4 }; expect(onScreen(v, lens, { lat: 10, lon: 0 }).y).toBeGreaterThan(0.05); expect(onScreen(v, lens, { lat: 0, lon: 10 }).x).toBeGreaterThan(0.03); expect(onScreen({ ...v, heading: 90 }, lens, { lat: 0, lon: 10 }).y).toBeGreaterThan(0.05) })
})
describe('turning by hand', () => {
  it('keeps the place under the finger, and a tap after it is still right', () => {
    for (const v of views) for (const [x, y] of [[0.1, 0.2], [-0.2, 0.1], [0.05, -0.3]]) {
      const p = under(v, lens, x * 0.5, y * -0.4)!, now = { ...v, ...hold(v, lens, p, x, y) }, s = onScreen(now, lens, p)
      if (Math.abs(now.lat) < 87.9) { expect(s.x).toBeCloseTo(x, 4); expect(s.y).toBeCloseTo(y, 4) }
      const k = onScreen(now, lens, places.kerala); if (k.front) expect(apart(under(now, lens, k.x, k.y)!, places.kerala)).toBeLessThan(0.5)
    }
  })
  it('a view turned into a rotation and back is the same', () => { for (const v of views) { const r = standing(stand(v)); expect(r.lat).toBeCloseTo(v.lat, 8); expect(r.lon).toBeCloseTo(v.lon, 8); expect(r.heading).toBeCloseTo(v.heading, 8) } })
})
