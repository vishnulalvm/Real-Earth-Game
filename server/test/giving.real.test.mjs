// Gifts against the real public data around Palakkad. The gifts are invented from these data. The raw files are borrowed from store/, everything else goes into a folder that is deleted again.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { serve } from '../main.mjs'
import * as open from '../sources/public.mjs'
import { openKnown } from '../giving/known.mjs'
import { inside } from '../giving/maps.mjs'
import { X, Y, TOKEN, asc, box, drone, edges, file, house, inSquare } from './makers.mjs'

const store = fileURLToPath(new URL('../../store/raw', import.meta.url)); mkdirSync(store, { recursive: true }); const root = mkdtempSync(join(tmpdir(), 'gifts-real-')); symlinkSync(store, join(root, 'raw'))
const s = await serve({ port: 0, root, game: root, gifts: { token: TOKEN, review: true } }), at = `http://127.0.0.1:${s.port}`; test.after(async () => { await s.close(); rmSync(root, { recursive: true, force: true }) })
const known = openKnown(q => ({ height: open.heights, picture: open.picture, map: open.map })[q.layer].read(root, q.z, q.x, q.y)), say = g => g.findings.map(f => `${f.mark}: ${f.say}`).join('\n')
const give = async (kind, body, more = {}) => { const r = await fetch(`${at}/api/contributions?${new URLSearchParams({ kind, rights: 'yes', ...more })}`, { method: 'POST', body }), g = await r.json(); assert.equal(r.status, 200, JSON.stringify(g)); console.log(`${kind}, trust ${g.trust}\n${say(g)}`); return g }
const b = inSquare(0.1, 0.1, 0.9, 0.9)

test('a survey that follows the real land is trusted, one with the zero of a GPS receiver is not', async () => {
  const land = (await known.over('height', b, 15)).at, wave = (a, c) => 0.8 * Math.sin(a * 3e4) + 0.5 * Math.cos(c * 2e4); const g = await give('height', asc(b, 5e-5, (a, c) => land(a, c) - 2 + wave(a, c))); assert(g.trust > 0.9); const low = await give('height', asc(b, 5e-5, (a, c) => land(a, c) - 94)); assert(low.trust < 0.2); assert.match(say(low), /another zero/)
})
test('a picture of the real place is known again, one of another place is not', async () => {
  const p = (await known.over('picture', b, 14)).at, bright = c => c.map(v => Math.min(255, Math.round(v * 1.6 + 12))); const g = await give('picture', drone(b, 500, { at: (a, c) => bright(p(a, c)) }), edges(b)); assert(g.trust > 0.9); const w = b.east - b.west, other = await give('picture', drone(b, 500, { at: (a, c) => bright(p(2 * b.north - (b.north - b.south) - a, b.west + b.east - c)) }), edges(b)); assert(other.trust < 0.8); assert(w > 0)
})
test('houses in the real water of a real map are found', async () => {
  const t = await known.get('map', 14, X >> 1, Y >> 1), n = 2 ** 14, place = ([u, v]) => [((X >> 1) + u) / n * 360 - 180, Math.atan(Math.sinh(Math.PI * (1 - 2 * ((Y >> 1) + v) / n))) * 180 / Math.PI], middle = r => [0, 1].map(i => (Math.min(...r.map(q => q[i])) + Math.max(...r.map(q => q[i]))) / 2), m = t.water.filter(q => q.kind === 3 && q.points.length > 3).map(q => [middle(q.points), q.points]).find(([c, r]) => c.every(v => v > 0.05 && v < 0.95) && inside(c, r))[0], old = t.building[20].points
  const g = await give('map', file(house(place(old[0])), ...Array.from({ length: 30 }, (_, i) => house(place([0.4 + i % 6 * 0.004, 0.4 + Math.floor(i / 6) * 0.004]))), house(place(m)))); assert.match(say(g), /1 of 32 houses stands in water/); assert.match(say(g), /1 of 32 houses is on the public map already/); assert(g.trust > 0.5)
})
test('a weather station beside the real weather of today, and in /api/weather once it is accepted', async () => {
  const q = await (await fetch(`${at}/api/weather?lat=10.77&lon=76.74`)).json(); assert(Number.isFinite(q.temperature), JSON.stringify(q)); const g = await give('weather', JSON.stringify({ lat: 10.77, lon: 76.74, readings: [0, 10, 20].map(m => ({ time: Date.now() - m * 6e4, temperature: q.temperature + 1.5, humidity: q.humidity, rain: 0, wind: q.wind })) })); assert(g.trust > 0.6)
  const r = await fetch(`${at}/api/contributions/${g.id}`, { method: 'POST', headers: { Authorization: `Bearer ${TOKEN}` }, body: '{"do":"accept"}' }); assert.equal(r.status, 200); const now = await (await fetch(`${at}/api/weather?lat=10.77&lon=76.74`)).json(); console.log(now.source, q.temperature, '->', now.temperature); assert.match(now.source, /1 weather station of players/); assert(Math.abs(now.temperature - q.temperature - 1.5) < 0.2)
})
