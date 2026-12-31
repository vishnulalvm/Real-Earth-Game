// The baker with the real Earth: a village, the town of Palakkad and Munnar. The raw files are kept in store/, so it asks each address once.
import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { bake, square } from '../baker.mjs'
import { publicBlocks } from '../raw.mjs'
import * as sources from '../sources/public.mjs'
import { readPackage } from './reading.mjs'
import { edges, roads } from './looking.mjs'
const root = process.env.STORE ?? fileURLToPath(new URL('../../store', import.meta.url)), times = []
const block = async (x0, y0) => { const m = new Map(); for (let y = y0; y < y0 + 2; y++) for (let x = x0; x < x0 + 2; x++) { const input = [square(15, x, y, 1), ...await publicBlocks(root, x, y, sources)], t = performance.now(), b = bake(input); times.push(performance.now() - t); m.set(`${x} ${y}`, readPackage(b)) } return m }
for (const [name, x, y, houses, km] of [['a village east of Palakkad', 23368, 15396, 900, 20], ['Palakkad town', 23360, 15396, 5000, 70], ['Munnar', 23398, 15460, 250, 25]]) test(name, async () => {
  const m = await block(x, y), all = [...m.values()], e = edges(m), r = all.map(roads), n = all.reduce((s, p) => s + p.buildings.length, 0), long = r.reduce((s, v) => s + v.metres, 0) / 1000
  console.log(name, { ...e, houses: n, roadKm: +long.toFixed(1), groundOverRoad: +Math.max(...r.map(v => v.most)).toFixed(2), quality: all[0].quality }); assert.equal(e.wrong, 0); assert.equal(e.open, 0); assert(e.roads > 5)
  assert(n > houses && long > km); for (const v of r) { assert(v.most < .4); assert(v.over < .001) }
  for (const p of all) { assert(p.water.length && p.names.length && p.sources.length === 3 && p.picture && !p.sections.NOTE); const kinds = new Set(p.area.at); assert(kinds.has(5)); if (name === 'Munnar') assert(kinds.has(9)); else assert(kinds.has(2) || kinds.has(10)) }
})
test('fast enough', () => { times.sort((a, b) => a - b); console.log('ms for one square:', times.map(t => t.toFixed(0)).join(' ')); assert(times[0] < 400) })
