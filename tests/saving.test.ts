import { expect, test } from 'vitest'
import { readFarm, readPlace, upgrade, VERSION, type Steps } from '../src/saving/checks'
import { memoryShelf, type Shelf } from '../src/saving/shelf'
import { openSaves } from '../src/saving/saving'

const KOCHI = { name: 'Kochi', lat: 9.93123, lon: 76.26732 }
function trial(shelf: Shelf = memoryShelf()) { const t = { now: 1000 }; return { shelf, t, saves: openSaves({ shelf, clock: () => ++t.now }) } }

test('places are kept, the newest first, and forgotten', async () => {
  const { saves, shelf } = trial(), picture = new Blob(['x'], { type: 'image/jpeg' })
  const a = await saves.keepPlace({ ...KOCHI, picture }); await saves.keepPlace({ name: '  Munnar \n town ', lat: 10.09, lon: 77.06 })
  const again = await openSaves({ shelf }).places(); expect(again.map((p) => p.name)).toEqual(['Munnar town', 'Kochi']); expect(again[1]).toMatchObject(KOCHI); expect(again[1]!.picture).toBeInstanceOf(Blob)
  expect(await saves.forgetPlace(a!.id)).toBe(true); expect((await saves.places()).map((p) => p.name)).toEqual(['Munnar town']); expect(saves.trouble()).toBeNull()
})
test('the same spot is kept once, with its picture', async () => {
  const { saves } = trial(); await saves.keepPlace({ ...KOCHI, picture: new Blob(['x']) }); await saves.keepPlace({ ...KOCHI, name: 'Home', lat: KOCHI.lat + 0.00005 })
  const all = await saves.places(); expect(all).toHaveLength(1); expect(all[0]!.name).toBe('Home'); expect(all[0]!.picture).toBeInstanceOf(Blob)
})
test('a place that is not on the Earth is not kept, and it says so', async () => {
  const { saves } = trial(); for (const lat of [91, NaN, Infinity]) { expect(await saves.keepPlace({ ...KOCHI, lat })).toBeNull(); expect(saves.trouble()).toMatch(/not on the map/) } expect(await saves.places()).toEqual([])
})
test('the last place is kept only roughly, unless the visitor saved it', async () => {
  const { saves, shelf } = trial(); expect(await saves.last()).toBeNull(); await saves.setLast(KOCHI); expect(await saves.last()).toMatchObject({ name: 'Kochi', lat: 9.93, lon: 76.27 })
  expect(JSON.stringify(await shelf.all('more'))).not.toContain('9.931'); await saves.keepPlace(KOCHI); await saves.setLast(KOCHI); expect(await saves.last()).toMatchObject(KOCHI)
})
test('three farms, each in its slot', async () => {
  const { saves } = trial(); expect(await saves.farms()).toEqual([1, 2, 3].map((slot) => ({ slot, empty: true })))
  expect(await saves.saveFarm(2, { day: 14, money: 2300, data: { water: 0.4 } })).toBe(true); const all = await saves.farms(); expect(all[1]).toMatchObject({ slot: 2, empty: false, day: 14, money: 2300, data: { water: 0.4 } }); expect(all[0]!.empty && all[2]!.empty).toBe(true)
  expect(await saves.saveFarm(4 as 3, { day: 1, money: 1, data: {} })).toBe(false); expect(await saves.saveFarm(1, { day: NaN, money: 1, data: {} })).toBe(false); expect(saves.trouble()).toMatch(/could not be saved/)
})
test('a broken or newer save gives a sentence, and the good ones stay', async () => {
  const { saves, shelf } = trial(); await saves.keepPlace(KOCHI)
  for (const [i, bad] of [null, 7, 'x', [], {}, { v: 'a' }, { v: 0 }, { v: VERSION, id: 'q', lat: 'north', lon: 1 }].entries()) await shelf.put('places', `bad${i}`, bad)
  expect((await saves.places()).map((p) => p.name)).toEqual(['Kochi']); expect(saves.trouble()).toMatch(/damaged/)
  await shelf.put('places', 'new', { v: VERSION + 1, id: 'new' }); await saves.places(); expect(saves.trouble()).toMatch(/newer version/)
  await shelf.put('more', 'last', 'rubbish'); expect(await saves.last()).toBeNull()
  await shelf.put('farms', '1', { v: 1, slot: 1, day: 'x' }); await shelf.put('farms', '3', { v: VERSION + 5, slot: 3 }); const f = await saves.farms(); expect(f[0]).toMatchObject({ empty: true, trouble: expect.stringMatching(/damaged/) }); expect(f[2]).toMatchObject({ empty: true, trouble: expect.stringMatching(/newer/) })
  const farm = { day: 1, money: 5, data: {} }; expect(await saves.saveFarm(3, farm)).toBe(false); expect(saves.trouble()).toMatch(/newer/); expect(await saves.saveFarm(3, farm, true)).toBe(true); expect(await saves.saveFarm(1, farm)).toBe(true)
})
test('an old save goes up step by step', () => {
  // made-up steps, for there is only one version so far
  const steps: Steps = { 1: { place: ({ title, ...r }) => ({ ...r, name: title }) }, 2: { place: (r) => ({ ...r, lat: (r.where as number[])[0], lon: (r.where as number[])[1] }), farm: () => { throw Error('no') } } }
  expect(readPlace({ v: 1, id: 'a', title: 'Old', where: [10, 76] }, steps, 3)).toMatchObject({ ok: true, value: { name: 'Old', lat: 10, lon: 76 } }); expect(readPlace({ v: 2, id: 'a', name: 'Mid', where: [10, 76] }, steps, 3)).toMatchObject({ ok: true, value: { name: 'Mid' } })
  expect(upgrade('last', { v: 1, lat: 1 }, steps, 3)).toEqual({ ok: true, value: { v: 3, lat: 1 } }); expect(readFarm({ v: 1, slot: 1 }, steps, 3)).toEqual({ ok: false, why: 'broken' }); expect(readPlace({ v: 1, id: 'a' }, steps, 3)).toEqual({ ok: false, why: 'broken' }); expect(upgrade('place', { v: 4 }, steps, 3)).toEqual({ ok: false, why: 'newer' })
})
test('a store that fails never throws, and says why', async () => {
  const no = async () => { throw new DOMException('full', 'QuotaExceededError') }, { saves } = trial({ all: async () => [], get: async () => undefined, put: no, remove: async () => { throw Error('x') }, clear: async () => { throw Error('x') } })
  expect(await saves.keepPlace(KOCHI)).toBeNull(); expect(saves.trouble()).toMatch(/no room/); expect(await saves.saveFarm(1, { day: 1, money: 1, data: {} })).toBe(false); expect(await saves.forgetPlace('a')).toBe(false); expect(saves.trouble()).toMatch(/try again/); expect(await saves.forgetEverything()).toBe(false)
  const dead = async () => { throw Error('gone') }, d = trial({ all: dead, get: dead, put: dead, remove: dead, clear: dead }).saves; expect(await d.places()).toEqual([]); expect(await d.last()).toBeNull(); expect(await d.setLast(KOCHI)).toBe(false); expect(await d.farms()).toHaveLength(3); expect(d.trouble()).toMatch(/could not be read/)
})
test('without IndexedDB it works in memory and says so', async () => {
  const saves = openSaves(); expect(await saves.lasting()).toBe(false); expect(await saves.keepPlace(KOCHI)).toMatchObject(KOCHI); expect(saves.trouble()).toMatch(/until you close/); expect(await saves.places()).toHaveLength(1); expect(await saves.forgetEverything()).toBe(true); expect(await saves.places()).toEqual([])
})
