// The weather of now and of past years. `ways` are [method, pattern, (match, query, request) => answer] as in main.mjs; an answer is an object, a Buffer, or null for "nothing new".
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { put } from './fetching.mjs'
import { gate } from './visitors.mjs'
import * as openMeteo from './sources/openmeteo.mjs'
import { forLand } from './sources/rules.mjs'

const { round } = openMeteo, no = (status, why) => Object.assign(Error(why), { status })
/// Milliseconds: how long an answer is new, how long an old one is better than none, and how long a service that failed is left alone.
const FRESH = 15 * 60e3, USABLE = 6 * 3600e3, PAUSE = 60e3
/// Places kept in memory, and the calls an hour that the free service allows us (10000 a day; a season counts as 9, and the weather of now as its source says).
const PLACES = 2000, FREE = 400, SEASON = 9
/// Stations: how old a reading may be, and in km up to where it counts fully and from where it does not count.
const RECENT = 90 * 60e3, NEAR = 3, FAR = 25
const LIMITS = { temperature: [-60, 60], humidity: [0, 100], rain: [0, 400], wind: [0, 400], from: [0, 360] }

const km = (a, b) => { const r = Math.PI / 180, s = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2; return 12742 * Math.asin(Math.sqrt(Math.min(1, s))) }
/// Puts what stations measured over the public weather. Near a station its value counts, 25 km away nothing of it, and in between it fades, so that nothing jumps while somebody drives.
export function blend(weather, readings, at, now) {
  const near = readings.map(s => ({ ...s, share: Math.min(1, (FAR - km(at, s)) / (FAR - NEAR)), age: now - new Date(s.time) }))
    .filter(s => s.share > 0 && s.quality > 0 && s.age < RECENT && s.age > -5 * 60e3)
  const out = { ...weather }, used = new Set()
  for (const [k, [lo, hi]] of Object.entries(LIMITS)) {
    const have = near.filter(s => Number.isFinite(s[k]) && s[k] >= lo && s[k] <= hi); if (!have.length) continue
    // The nearest one decides how much the public weather still counts. Between the stations, nearness and quality count.
    const share = Math.max(...have.map(s => s.share)), all = have.reduce((n, s) => n + s.share * s.quality, 0), mean = f => have.reduce((n, s) => n + f(s[k]) * s.share * s.quality, 0) / all * share + f(weather[k]) * (1 - share)
    // Directions are mixed as arrows: between 350 and 10 degrees lies 0, not 180.
    if (k === 'from') { const r = Math.PI / 180, x = mean(v => Math.sin(v * r)), y = mean(v => Math.cos(v * r)); if (Math.hypot(x, y) > 0.05) out.from = Math.round(Math.atan2(x, y) / r + 360) % 360 }
    else out[k] = round(mean(v => v), k === 'rain' ? 2 : k === 'humidity' ? 0 : 1)
    have.forEach(s => used.add(s))
  }
  // The gusts go with the wind that a station measured.
  if (Number.isFinite(weather.gusts)) out.gusts = round(Math.max(out.wind, weather.gusts + out.wind - weather.wind), 1)
  return { ...out, source: used.size ? `Open-Meteo and ${used.size} weather station${used.size > 1 ? 's' : ''} of players nearby` : 'Open-Meteo' }
}

export function openWeather({ root, stations = async (lat, lon) => [], key = process.env.OPEN_METEO_KEY, now = Date.now, ask } = {}) {
  forLand(openMeteo.openmeteo) // Seasons are stored, and stations are mixed in: only a source that allows both may be used here.
  const how = { key, ...ask ? { fetch: ask } : {} }, places = new Map(), seasons = new Map(), calls = [], open = gate(60, { now })
  // Nothing of the address may get into a log, for the key is in it.
  const log = e => console.error('weather:', key ? String(e.message).replaceAll(key, '***') : e.message)
  const spend = n => { if (key) return; const t = now(); while (calls.length && calls[0].t <= t - 3600e3) calls.shift(); if (calls.reduce((sum, c) => sum + c.n, n) > FREE + 1e-6) throw Error('the free calls of this hour are used up'); calls.push({ t, n }) }

  const number = (q, name, most) => { const t = q.get(name)?.trim(), v = t ? +t : NaN; if (!(Math.abs(v) <= most)) throw no(400, `"${name}" must be a number from -${most} to ${most}.`); return v }
  const check = (q, req) => { if (!open(req)) throw no(429, 'That was more than 60 questions in a minute. Wait a little.'); return { lat: number(q, 'lat', 90), lon: number(q, 'lon', 180) } }
  // 0.1 degree is about 11 km: enough for the weather, many players share one call, and the service never learns where somebody really is.
  const coarse = v => round(v, 1) + 0

  /// The public weather of a place: {weather, at}. Many who ask at once make one call, and after a failure the last known one is better than none.
  async function publicly(lat, lon) {
    const name = `${lat},${lon}`; let p = places.get(name)
    if (!p) { for (const [k, o] of places) { if (places.size < PLACES) break; if (!o.under) places.delete(k) } places.set(name, p = { at: -Infinity, again: 0 }) }
    if (now() - p.at >= FRESH && now() >= p.again) await (p.under ??= (async () => { spend(openMeteo.COST); p.weather = await openMeteo.now(lat, lon, how); p.at = now() })().catch(e => { p.again = now() + PAUSE; log(e) }).finally(() => { p.under = null }))
    if (now() - p.at > USABLE) throw no(503, 'The weather is not available just now. Try again in a few minutes.')
    return p
  }
  async function weather({ lat, lon }) {
    // Whoever gives readings from home should not be found by asking from many places. So the distance is only as exact as 0.01 degree, about 1 km.
    const at = { lat: round(lat, 2), lon: round(lon, 2) }
    const [p, readings] = await Promise.all([publicly(coarse(lat), coarse(lon)), Promise.resolve().then(() => stations(at.lat, at.lon)).catch(e => { log(e); return [] })])
    return { ...blend(p.weather, readings ?? [], at, now()), age: Math.max(0, Math.round((now() - p.at) / 1000)) }
  }

  /// A season of a past year. The past does not change, so its file is kept for ever.
  function season({ lat, lon }, year) {
    const file = join(root, 'raw', 'season', `${coarse(lat)}_${coarse(lon)}`, `${year}.json`)
    if (!seasons.has(file)) seasons.set(file, (async () => {
      const old = await readFile(file, 'utf8').catch(() => null); if (old) return JSON.parse(old)
      try { spend(SEASON); const made = { year, source: 'Open-Meteo', hours: await openMeteo.season(coarse(lat), coarse(lon), year, how) }; await put(file, JSON.stringify(made)); return made }
      catch (e) { log(e); throw no(503, 'The weather of that year is not available just now. Try again in a few minutes.') }
    })().finally(() => seasons.delete(file)))
    return seasons.get(file)
  }
  const past = q => { const t = q.get('year') ?? '', last = new Date(now()).getUTCFullYear() - 1; if (!/^\d{4}$/.test(t) || +t < 1950 || +t > last) throw no(400, `"year" must be a year from 1950 to ${last}.`); return +t }

  return { close() {}, ways: [
    ['GET', /^\/api\/weather$/, (m, q, req) => weather(check(q, req))],
    ['GET', /^\/api\/season$/, (m, q, req) => season(check(q, req), past(q))],
  ] }
}
