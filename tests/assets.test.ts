/** The visitor's own things, as they are read back from the browser's store. */
import { describe, expect, test } from 'vitest'
import { readAsset } from '../src/assets/shelf'

const file = new Blob(['x']), good = { v: 1, id: 'a-1', name: 'My motorbike', kind: 'photo', file, small: 'data:image/webp;base64,AA', wide: 2, high: 1.2, added: 5, at: { lat: 10.08, lon: 77.06, turn: 90 } }
describe('own things', () => {
  test('a whole one is read as it was written', () => { const { v, ...rest } = good; expect(v).toBe(1); expect(readAsset(good)).toEqual({ ...rest, ride: 'motorbike' }); expect(readAsset({ ...good, what: 'dog' })!.ride).toBeNull(); expect(readAsset({ ...good, at: null })!.at).toBeNull() })
  test('a damaged one, or one of a newer page, is left out', () => {
    for (const bad of [null, 5, 'x', {}, { ...good, v: 2 }, { ...good, id: '' }, { ...good, name: 7 }, { ...good, kind: 'film' }, { ...good, file: 'x' }, { ...good, wide: 0 }, { ...good, wide: Number.NaN }, { ...good, high: 900 }]) expect(readAsset(bad)).toBeNull()
  })
  test('a wrong place or picture alone does not lose the thing', () => {
    expect(readAsset({ ...good, at: { lat: 99, lon: 0, turn: 0 } })!.at).toBeNull(); expect(readAsset({ ...good, at: 'here' })!.at).toBeNull(); expect(readAsset({ ...good, small: 'https://example.org/a.png' })!.small).toBeNull(); expect(readAsset({ ...good, name: 'x'.repeat(90) })!.name).toHaveLength(40)
  })
})
