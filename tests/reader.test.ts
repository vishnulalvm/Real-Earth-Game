import { Scene } from 'three'
import { expect, test, vi } from 'vitest'

const reader = vi.hoisted(() => ({ fetched: 0 }))
vi.mock('three/addons/loaders/GLTFLoader.js', async (real) => { reader.fetched++; return real() })
import { createShared } from '../src/assets/world'

// When the game is made anew, the files of the old one are gone from the server. A page that was open and had not seen a thing until then showed none at all: only their dots on the map, and the people.
test('what reads 3D files is there as soon as one is on the ground, not with the first thing that comes near', async () => {
  const ground = { frame: { zero: { x: 0, y: 0 }, side: 1000 }, pieces: () => [], onPieces: () => () => {}, onShift: () => () => {}, height: () => 0 } as never
  expect(reader.fetched).toBe(0); const shared = createShared({ scene: new Scene(), ground, bare: { value: [] }, physics: () => null, calm: true, level: () => 0, file: () => Promise.reject(Error('nothing is near')), prepare: () => Promise.resolve(), moved: () => {} })
  await vi.waitFor(() => expect(reader.fetched).toBe(1)); shared.dispose()
})
