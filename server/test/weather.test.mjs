// The weather without the internet: a made-up Open-Meteo answers.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { blend, openWeather } from '../weather.mjs'
import { COST, readNow, readSeason, HOURS } from '../sources/openmeteo.mjs'
import { gate, visitor } from '../visitors.mjs'
import { serve } from '../main.mjs'

const NOW = Date.UTC(2026, 11, 31, 10), current = (over = {}) => ({ current: { time: NOW / 1000, interval: 900, temperature_2m: 31.24, relative_humidity_2m: 60, precipitation: 0.5, wind_speed_10m: 10, wind_direction_10m: 90, cloud_cover: 40, ...over } })
const year = (y, over = {}) => { const at = i => new Date(Date.UTC(y, 5, 1, i)).toISOString().slice(0, 16), of = v => Array(HOURS).fill(v); return { hourly: { time: of(0).map((_, i) => at(i)), temperature_2m: of(27), relative_humidity_2m: of(88), precipitation: of(0.4), wind_speed_10m: of(8), wind_direction_10m: of(360), cloud_cover: of(75), ...over } } }
/// A server with made-up weather. `state.asked` are the addresses that were asked.
function world(t, over = {}) {
  const root = mkdtempSync(join(tmpdir(), 'weather-')), state = { asked: [], fail: false, time: NOW, answer: current() }, said = []
  const ask = async url => { state.asked.push(String(url)); await new Promise(f => setTimeout(f, 5)); if (state.fail) throw TypeError(`fetch failed ${url}`); const u = new URL(url); return Response.json(u.pathname.endsWith('archive') ? year(+u.searchParams.get('start_date').slice(0, 4)) : state.answer) }
  const open = () => openWeather({ root, key: '', now: () => state.time, ask, ...over }); let w = open(); t.mock.method(console, 'error', (...a) => said.push(a.join(' '))); t.after(() => rmSync(root, { recursive: true }))
  const go = async (path, from = '1.2.3.4') => { const u = new URL(path, 'http://x'), way = w.ways.find(v => v[1].test(u.pathname)); return JSON.parse(JSON.stringify(await way[2](way[1].exec(u.pathname), u.searchParams, { socket: { remoteAddress: from }, headers: {} }))) }
  return { state, said, root, go, restart: () => { w = open() } }
}
const HERE = '/api/weather?lat=10.77&lon=76.74', refused = status => e => e.status === status && /^[A-Z"].*\.$/.test(e.message)

test('the rain becomes mm an hour with the interval of the answer', () => {
  assert.equal(readNow(current()).rain, 2); assert.equal(readNow(current({ interval: 3600 })).rain, 0.5); assert.equal(readNow(current({ interval: 1800 })).rain, 1)
  for (const bad of [{}, null, current({ interval: 0 }), current({ interval: undefined }), current({ temperature_2m: null })]) assert.throws(() => readNow(bad))
})
test('the answer has the form of the contract', async t => { const { go } = world(t); assert.deepEqual(await go(HERE), { temperature: 31.2, humidity: 60, rain: 2, wind: 10, from: 90, clouds: 0.4, time: '2026-12-31T10:00:00.000Z', source: 'Open-Meteo', age: 0 }) })
const snow = (over = {}, elevation = 1641) => ({ ...current({ temperature_2m: -3.2, snowfall: 0.35, snow_depth: 0.42, freezing_level_height: 1610, ...over }), elevation })
test('snow comes beside the rain: what falls in an hour, what lies, where it freezes, and for which height all of it is', async t => {
  const w = readNow(snow()); assert.equal(w.snowfall, 1.4); assert.equal(w.snowDepth, 0.42); assert.equal(w.freezing, 1610); assert.equal(w.elevation, 1641); assert.equal(w.rain, 2, 'rain stays all that falls, as water')
  assert.equal(readNow(snow({ freezing_level_height: -930 }, -2)).freezing, -930); assert.equal(readNow(snow({}, -2)).elevation, -2)
  const { go, state } = world(t); state.answer = snow(); const got = await go('/api/weather?lat=46.02&lon=7.75'); assert.deepEqual([got.snowfall, got.snowDepth, got.freezing, got.elevation], [1.4, 0.42, 1610, 1641]); assert.match(decodeURIComponent(state.asked[0]), /cloud_cover,snowfall,snow_depth,freezing_level_height,cloud_cover_low,cloud_cover_mid,cloud_cover_high,visibility,wind_gusts_10m,weather_code&hourly=precipitation&past_hours=6&/)
})
test('missing or impossible snow is left out and never stops the weather', () => {
  for (const [bad, elevation] of [[{ snowfall: null, snow_depth: null, freezing_level_height: null }, null], [{ snowfall: undefined, snow_depth: 'much', freezing_level_height: NaN }, 'high'], [{ snowfall: -1, snow_depth: -0.1, freezing_level_height: 99999 }, 1e6]]) {
    const w = readNow(snow(bad, elevation)); assert.equal(w.temperature, -3.2); for (const k of ['snowfall', 'snowDepth', 'freezing', 'elevation']) assert(!(k in w), k)
  }
  const some = readNow(snow({ snowfall: null })); assert(!('snowfall' in some)); assert.equal(some.snowDepth, 0.42)
})
test('the clock of the place comes along, also half hours and beside a station, and a wrong one is left out', async t => {
  for (const [seconds, zone] of [[19800, 330], [0, 0], [-34200, -570], [45900, 765]]) assert.equal(readNow({ ...current(), utc_offset_seconds: seconds }).zone, zone)
  for (const bad of [undefined, null, '19800', NaN, 1e6]) assert(!('zone' in readNow({ ...current(), utc_offset_seconds: bad })))
  const { go, state } = world(t); state.answer = { ...current(), utc_offset_seconds: 19800 }; const got = await go(HERE); assert.equal(got.zone, 330); assert.equal(got.time, '2026-12-31T10:00:00.000Z', 'the time itself stays universal'); assert.match(state.asked[0], /timezone=auto/)
  assert.equal(blend({ ...open, zone: 330 }, [station(1, { temperature: 20 })], AT, NOW).zone, 330)
})
const kinds = (over = {}) => current({ cloud_cover_low: 14, cloud_cover_mid: 12, cloud_cover_high: 99, visibility: 7460, wind_gusts_10m: 18.7, weather_code: 51, ...over })
test('the kinds of cloud, the sight, the gusts and the thunder come along, and what is missing or wrong is left out', () => {
  const w = readNow(kinds()); assert.deepEqual([w.low, w.middle, w.high, w.sight, w.gusts, w.thunder], [0.14, 0.12, 0.99, 7460, 18.7, false])
  for (const code of [95, 96, 99]) assert.equal(readNow(kinds({ weather_code: code })).thunder, true); assert.equal(readNow(kinds({ weather_code: 45 })).sight, 800, 'in fog nobody sees 7 km'); assert.equal(readNow(kinds({ weather_code: 48, visibility: 120 })).sight, 120); assert.equal(readNow(kinds({ weather_code: 45, visibility: null })).sight, 800)
  const none = readNow(kinds({ cloud_cover_mid: null, visibility: -5, wind_gusts_10m: 'much', weather_code: null })); for (const k of ['low', 'middle', 'high', 'sight', 'gusts', 'thunder', 'rained']) assert(!(k in none), k); assert.equal(none.clouds, 0.4)
})
test('the rain of the last hours: full hours of the clock become hours up to now', () => {
  const T = NOW / 1000, at = (past, mm, over = {}) => readNow({ ...current(over), hourly: { time: mm.map((_, i) => T - past + (i - 7) * 3600 + 3600), precipitation: mm } }).rained
  // The last value belongs to the hour that comes. On the full hour the hours are as they are, and at half past one takes half of two.
  assert.deepEqual(at(0, [9, 1, 2, 3, 4, 5, 6, 99]), [1, 2, 3, 4, 5, 6]); assert.deepEqual(at(1800, [0, 0, 0, 0, 0, 0, 4, 99], { precipitation: 0 }), [0, 0, 0, 0, 2, 2])
  for (const bad of [undefined, {}, { time: [], precipitation: [] }, { time: [T], precipitation: [1] }, { time: Array.from({ length: 8 }, (_, i) => T + (i - 6) * 3600), precipitation: [0, 0, null, 0, 0, 0, 0, 0] }]) assert(!('rained' in readNow({ ...current(), hourly: bad })))
})
test('where a station measures more wind, the gusts grow with it', () => { const w = blend({ ...open, wind: 10, gusts: 24 }, [station(1, { wind: 18 })], AT, NOW); assert.equal(w.wind, 18); assert.equal(w.gusts, 32); assert.equal(blend({ ...open, wind: 20, gusts: 22 }, [station(1, { wind: 4 })], AT, NOW).gusts, 6); assert(!('gusts' in blend(open, [station(1, { wind: 4 })], AT, NOW))) })
test('a station nearby does not take the snow away', () => { const w = blend({ ...open, snowDepth: 0.3, elevation: 900, freezing: 700 }, [station(1, { temperature: -4 })], AT, NOW); assert.equal(w.temperature, -4); assert.equal(w.snowDepth, 0.3); assert.equal(w.elevation, 900) })
test('many who ask at one place make one call, for 15 minutes', async t => {
  const { go, state } = world(t); await Promise.all(Array.from({ length: 20 }, (_, i) => go(i % 2 ? HERE : '/api/weather?lat=10.81&lon=76.7'))); assert.equal(state.asked.length, 1); assert.match(state.asked[0], /^https:\/\/api\.open-meteo\.com\/v1\/forecast\?latitude=10\.8&longitude=76\.7&/)
  state.time += 14 * 60e3; assert.equal((await go(HERE)).age, 840); assert.equal(state.asked.length, 1); state.time += 60e3; assert.equal((await go(HERE)).age, 0); assert.equal(state.asked.length, 2)
  await go('/api/weather?lat=11.2&lon=76.74'); assert.equal(state.asked.length, 3)
})
test('wrong input is refused with a sentence, and nobody is asked', async t => {
  const { go, state } = world(t); for (const q of ['', '?lat=10', '?lat=&lon=', '?lat=91&lon=0', '?lat=0&lon=181', '?lat=NaN&lon=1', '?lat=Infinity&lon=1', '?lat=1%27&lon=1']) await assert.rejects(go(`/api/weather${q}`), refused(400), q)
  for (const y of ['', '1949', '2026', '2027', '25', '2025.5', 'x']) await assert.rejects(go(`/api/season?lat=10&lon=76&year=${y}`), refused(400), y); assert.equal(state.asked.length, 0)
})
test('one visitor gets 60 answers a minute, another one is not held up', async t => {
  const { go, state } = world(t); for (let i = 0; i < 60; i++) await go(HERE); await assert.rejects(go(HERE), refused(429)); await go(HERE, '5.6.7.8'); state.time += 60e3; await go(HERE)
})
test('when Open-Meteo fails, the last weather is given with its age, and after hours or without one a sentence', async t => {
  const { go, state } = world(t); await go(HERE); state.fail = true; state.time += 40 * 60e3
  const old = await go(HERE); assert.equal(old.age, 2400); assert.equal(old.temperature, 31.2); const n = state.asked.length; await go(HERE); assert.equal(state.asked.length, n, 'a service that failed is left alone for a minute')
  await assert.rejects(go('/api/weather?lat=50&lon=8'), refused(503)); state.time += 6 * 3600e3; await assert.rejects(go(HERE), refused(503)); state.fail = false; state.time += 61e3; assert.equal((await go(HERE)).age, 0)
})
test('the key is used, and never gets into an answer or a log', async t => {
  const { go, state, said } = world(t, { key: 'SECRET' }), all = []; all.push(await go(HERE), await go('/api/season?lat=10.77&lon=76.74&year=2025')); state.fail = true
  for (const p of ['/api/weather?lat=1&lon=1', '/api/season?lat=1&lon=1&year=2025']) all.push(await go(p).catch(e => e.message))
  assert.match(state.asked[0], /^https:\/\/customer-api\.open-meteo\.com\/.*apikey=SECRET/); assert.match(state.asked[1], /^https:\/\/customer-archive-api\.open-meteo\.com\/.*apikey=SECRET/); assert(said.length >= 2); assert(!/SECRET/.test(JSON.stringify([all, said])))
})
test('the free service is not asked more often than it allows', async t => {
  const { go, state } = world(t); let bad = 0; for (let i = 0; i < 450; i++) await go(`/api/weather?lat=${(i % 60) + 1}&lon=${i / 10}`, `9.9.${i >> 5}.1`).catch(() => bad++); assert.equal(state.asked.length, Math.floor(400 / COST)); assert.equal(bad, 450 - Math.floor(400 / COST))
})
test('a season has 120 days, is asked for once, and is kept as a file', async t => {
  const { go, state, root, restart } = world(t), q = '/api/season?lat=10.77&lon=76.74&year=2025', [a] = await Promise.all([go(q), go(q), go(q)])
  assert(!/snow|freezing|cloud_cover_|visibility|gusts|weather_code/.test(state.asked[0]), 'a season is asked for as ever'); assert.equal(a.hours.length, 2880); assert.deepEqual(a.hours[0], { temperature: 27, humidity: 88, rain: 0.4, wind: 8, from: 0, clouds: 0.75 }); assert.equal(state.asked.length, 1); assert.match(state.asked[0], /start_date=2025-06-01&end_date=2025-09-28&.*timezone=auto/)
  restart(); state.fail = true; assert.deepEqual(await go(q), a); assert.equal(state.asked.length, 1); assert.deepEqual(readdirSync(join(root, 'raw/season/10.8_76.7')), ['2025.json'])
  await assert.rejects(go('/api/season?lat=10.77&lon=76.74&year=2024'), refused(503)); assert.equal(readdirSync(join(root, 'raw/season/10.8_76.7')).length, 1)
})
test('a season with small gaps is filled, with large ones refused', () => {
  const holes = n => { const temperature_2m = Array(HOURS).fill(27); temperature_2m.fill(null, 5, 5 + n); return year(2020, { temperature_2m }) }; assert.equal(readSeason(holes(3), 2020)[6].temperature, 27)
  assert.throws(() => readSeason(holes(100), 2020)); assert.throws(() => readSeason(year(2019), 2020)); assert.throws(() => readSeason({}, 2020))
})

const AT = { lat: 10.77, lon: 76.74 }, open = { temperature: 30, humidity: 60, rain: 0, wind: 10, from: 350, clouds: 0.5 }
/// A made-up station some km to the north.
const station = (km, over = {}) => ({ lat: AT.lat + km / 111.19, lon: AT.lon, time: NOW - 10 * 60e3, quality: 50, ...over })
const mixed = (...s) => blend(open, s, AT, NOW)
test('a near station counts fully, a far one fades out, and one beyond 25 km not at all', () => {
  assert.equal(mixed(station(2, { temperature: 20 })).temperature, 20); assert.equal(mixed(station(14, { temperature: 20 })).temperature, 25); assert.equal(mixed(station(24.9, { temperature: 20 })).temperature, 30)
  const far = mixed(station(26, { temperature: 20 })); assert.equal(far.temperature, 30); assert.equal(far.source, 'Open-Meteo')
})
test('only what a station measured is changed, and the source says so', () => { const w = mixed(station(1, { rain: 12.5 }), station(2, { rain: 12.5 })); assert.deepEqual(w, { ...open, rain: 12.5, source: 'Open-Meteo and 2 weather stations of players nearby' }) })
test('the better station counts more', () => assert.equal(mixed(station(1, { temperature: 20, quality: 90 }), station(1, { temperature: 30, quality: 10 })).temperature, 21))
test('directions are mixed around north', () => { const f = mixed(station(14, { from: 10 })).from; assert(f === 0, `${f}`) })
test('old, future, worthless and impossible readings do not count', () => { for (const bad of [{ time: NOW - 91 * 60e3 }, { time: NOW + 20 * 60e3 }, { time: 'yesterday' }, { quality: 0 }, { temperature: 900 }, { temperature: '20' }, { temperature: NaN }, { lat: undefined }]) assert.equal(mixed(station(1, { temperature: 20, ...bad })).temperature, 30, JSON.stringify(bad)) })
test('stations come in through the option, with a coarse place, and their failure does not stop the weather', async t => {
  const asked = [], a = world(t, { stations: async (lat, lon) => { asked.push([lat, lon]); return [{ ...station(1), time: new Date(NOW).toISOString(), temperature: 22 }] } })
  const w = await a.go('/api/weather?lat=10.77123&lon=76.74321'); assert.equal(w.temperature, 22); assert.equal(w.source, 'Open-Meteo and 1 weather station of players nearby'); assert.deepEqual(asked, [[10.77, 76.74]])
  const b = world(t, { stations: async () => { throw Error('no table') } }); assert.equal((await b.go(HERE)).source, 'Open-Meteo')
})
test('visitors are told apart', () => {
  const of = (remoteAddress, f) => ({ socket: { remoteAddress }, headers: f ? { 'x-forwarded-for': f } : {} })
  assert.equal(visitor(of('::ffff:1.2.3.4')), '1.2.3.4'); assert.equal(visitor(of('2001:db8:1:2:3:4:5:6')), visitor(of('2001:db8:1:2::9'))); assert.notEqual(visitor(of('2001:db8:1:3::9')), visitor(of('2001:db8:1:2::9')))
  assert.equal(visitor(of('10.0.0.1', '6.6.6.6, 7.7.7.7'), false), '10.0.0.1'); assert.equal(visitor(of('10.0.0.1', '6.6.6.6, 7.7.7.7'), true), '7.7.7.7')
  let t = 0; const g = gate(2, { now: () => t }); assert(g(of('a')) && g(of('a')) && !g(of('a')) && g(of('b'))); t = 60e3; assert(g(of('a')))
})
test('the server gives the weather and the seasons at their addresses', async t => {
  const root = mkdtempSync(join(tmpdir(), 'weather-')), s = await serve({ port: 0, root, google: { on: false } }); t.after(async () => { await s.close(); rmSync(root, { recursive: true }) })
  for (const p of ['weather?lat=95&lon=1', 'season?lat=1&lon=1&year=1900']) { const r = await fetch(`http://127.0.0.1:${s.port}/api/${p}`); assert.equal(r.status, 400); assert((await r.json()).error) }
})
