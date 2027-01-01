// The list of sources and its locks: what may only be shown never gets into the store.
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { all, free, forLand, listed, openSources } from '../sources/index.mjs'
import * as land from '../sources/public.mjs'
import { google } from '../sources/google.mjs'
import { mapbox } from '../sources/mapbox.mjs'
import { get, kept } from '../fetching.mjs'
import { openSquares } from '../squares.mjs'
const folder = t => { const f = mkdtempSync(join(tmpdir(), 'sources-')); t.after(() => rmSync(f, { recursive: true })); return f }

test('every source says all about itself, and a forgotten mark is refused', () => {
  assert.equal(all.length, free.length + 2); for (const s of [google, mapbox]) assert.deepEqual([s.mayStore, s.mayMix], [false, false])
  const good = { layer: 'x', name: 'x', credit: 'Made by X', quality: 5, mayStore: true, mayMix: true }; listed([good])
  for (const bad of [{ mayStore: undefined }, { mayMix: 'yes' }, { credit: '' }, { layer: undefined }, { quality: 101 }, { links: [{ words: 'Y', url: 'https://y' }] }]) assert.throws(() => listed([{ ...good, ...bad }]), JSON.stringify(bad)); assert.throws(() => listed([good, good]))
})
test('land is never made from a source that may not be stored or mixed', t => {
  for (const layer of ['heights', 'picture', 'map']) for (const mark of [{ mayStore: false }, { mayMix: false }]) {
    const root = join(folder(t), 'store'); assert.throws(() => openSquares(root, { sources: { ...land, [layer]: { ...land[layer], ...mark } } }), /may only be shown/); assert(!existsSync(root))
  }
  for (const s of [google, mapbox]) assert.throws(() => forLand(s), /may only be shown/); assert.equal(forLand(land.map), land.map)
})
test('nothing of Google or Mapbox is written to the disk, even when a source is marked wrongly', async t => {
  const root = folder(t), ask = async () => { throw Error('asked') }
  for (const url of ['https://tile.googleapis.com/v1/2dtiles/1/1/1', () => 'https://mt1.google.com/vt?x=1', async () => 'https://LH3.googleusercontent.com/a', 'https://api.mapbox.com/v4/mapbox.satellite/17/1/1@2x.jpg90']) await assert.rejects(kept(root, 'picture/a.jpg', url, { fetch: ask }), /nothing of Google/); assert.deepEqual(readdirSync(root), [])
})
test('the world gives the public key of Mapbox and its words, and never a secret key', t => {
  const was = console.warn, said = []; console.warn = w => said.push(w); t.after(() => { console.warn = was }); const world = token => openSources({ google: { on: false }, mapbox: { token } }).world
  const w = world(' pk.abc.d-e_f '); assert.equal(w.sharp.token, 'pk.abc.d-e_f'); assert.deepEqual(w.sharp.credit.links.map(l => w.sharp.credit.text.includes(l.words)), [true, true, true, true]); assert(!w.credits.some(c => /Mapbox/.test(c.text))); assert.deepEqual(said, [])
  for (const bad of ['', 'sk.abc.def', 'pk.abc', 'pk.a.b&x=1', 'AIzaSy']) { const o = world(bad); assert(!('sharp' in o), bad); assert(!bad || !JSON.stringify(o).includes(bad)) } assert.equal(said.length, 4); assert(!said.join().includes('sk.abc'))
})
test('the world names every source in use, with links', () => {
  const w = openSources({ google: { on: false } }).world; assert.equal(w.mode, 'public'); assert.deepEqual(w.credits.map(c => c.layer), ['height', 'picture', 'map', 'weather', 'clouds'])
  const c = w.credits.at(-1); assert.match(c.text, /© \d{4} ECMWF, CC BY 4\.0, changed/); assert.equal(c.links.length, 2); const o = w.credits.find(c => c.layer === 'weather'); assert(o.links.some(l => l.url === 'https://open-meteo.com/' && o.text.includes(l.words)))
})
test('each service has its own line: a slow one does not hold up another, and none gets too many at once', async () => {
  const at = {}, most = {}, ask = async url => { const { host } = new URL(url); at[host] = (at[host] ?? 0) + 1; most[host] = Math.max(most[host] ?? 0, at[host]); await new Promise(f => setTimeout(f, host === 'slow.test' ? 40 : 1)); at[host]--; return new Response('ok') }
  let left = 12; const slow = Array.from({ length: 12 }, () => get('https://slow.test/', { fetch: ask }).then(() => left--)); await get('https://quick.test/', { fetch: ask }); assert.equal(left, 12); await Promise.all(slow); assert.equal(most['slow.test'], 4)
})
