/** What comes from the visitor's AI, as the page reads it before it keeps anything. */
import { expect, test } from 'vitest'
import { isGlb, newKey, readWaits } from '../src/assets/link'
import { readAsset } from '../src/assets/shelf'

const thing = { id: 'red-bicycle-1a2b', rev: 2, name: 'Red bicycle', what: 'bicycle', wide: 1.76, high: 1.05, small: 'data:image/png;base64,AAAA', rider: { seat: 0.9, hands: [0.25, 1.03, -0.25], feet: null }, bytes: 5000 }
test('a key is 192 bits of chance, in letters that an address can have', () => { const all = new Set(Array.from({ length: 200 }, newKey)); expect(all.size).toBe(200); for (const k of all) expect(k).toMatch(/^[\w-]{32}$/) })
test('only whole things are taken from the answer of the server', () => {
  const r = readWaits({ used: 1200, who: 'Claude', things: [thing], gone: ['old-1', '../x', 5] }); expect(r).toEqual({ used: 1200, who: 'Claude', things: [{ ...thing, lib: null }], gone: ['old-1'], wear: null, world: 0 })
  for (const bad of [null, 5, 'x', { ...thing, id: '../../x' }, { ...thing, id: 'A B' }, { ...thing, rev: 1.5 }, { ...thing, name: '' }, { ...thing, wide: 900 }, { ...thing, high: '1' }, { ...thing, bytes: 0 }]) expect(readWaits({ things: [bad] }).things).toEqual([])
  expect(readWaits({ things: [{ ...thing, small: 'https://example.org/a.png' }] }).things[0].small).toBeNull(); for (const bad of [null, 5, [], { things: 'x', gone: 1, used: -5, who: 7 }]) expect(readWaits(bad)).toEqual({ used: null, who: null, things: [], gone: [], wear: null, world: 0 })
  const lib = 'Ab-_0123456789xy'; expect(readWaits({ things: [{ ...thing, lib }, { ...thing, lib: '../x' }], wear: `a-${lib}.3`, world: 7 })).toMatchObject({ things: [{ lib }, { lib: null }], wear: `a-${lib}.3`, world: 7 }); expect(readWaits({ wear: 'a-../../x.1', world: 'x' })).toMatchObject({ wear: null, world: 0 })
})
test('a file must be a whole GLB', () => {
  const b = new ArrayBuffer(28), v = new DataView(b); v.setUint32(0, 0x46546c67, true); v.setUint32(4, 2, true); v.setUint32(8, 28, true); expect(isGlb(b)).toBe(true); expect(isGlb(b.slice(0, 24))).toBe(false); expect(isGlb(new ArrayBuffer(0))).toBe(false); v.setUint32(4, 1, true); expect(isGlb(b)).toBe(false)
})
test('how one sits is read from the store, and left out when it makes no sense', () => {
  const kept = { v: 1, id: 'ai-x', name: 'Red bicycle', what: 'bicycle', kind: 'model', file: new Blob(['x']), small: null, wide: 1.76, high: 1, added: 1, at: null, ai: true }; expect(readAsset({ ...kept, rider: thing.rider })!.rider).toEqual(thing.rider); expect(readAsset({ ...kept, rider: { seat: 0.9, hands: [1, 'a', 2], feet: [9, 9, 9] } })!.rider).toEqual({ seat: 0.9, hands: null, feet: null })
  for (const rider of [undefined, null, 5, { seat: 99 }, { seat: 'x' }]) expect(readAsset({ ...kept, rider })!).not.toHaveProperty('rider')
})
