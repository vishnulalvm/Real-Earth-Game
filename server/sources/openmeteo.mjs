// Open-Meteo: the weather of now and of past years. Free only for games that earn nothing (no subscription, no advertising); with a key it asks the paid addresses.
import { get } from '../fetching.mjs'

export const openmeteo = { layer: 'weather', name: 'open-meteo', credit: 'Weather data by Open-Meteo.com, CC BY 4.0, changed', quality: 40, mayStore: true, mayMix: true,
  links: [{ words: 'Weather data by Open-Meteo.com', url: 'https://open-meteo.com/' }, { words: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/' }] }

const VALUES = ['temperature_2m', 'relative_humidity_2m', 'precipitation', 'wind_speed_10m', 'wind_direction_10m', 'cloud_cover']
/// Only asked for now, never for a season: snow that falls (cm in the interval), snow that lies (m), the height at which it freezes (m above the sea), the kinds of cloud (%), how far one sees (m), gusts (km/h), and a number for the kind of weather. Some places have none of them.
const MORE = { snowfall: 'snowfall', snowDepth: 'snow_depth', freezing: 'freezing_level_height', low: 'cloud_cover_low', middle: 'cloud_cover_mid', high: 'cloud_cover_high', sight: 'visibility', gusts: 'wind_gusts_10m', kind: 'weather_code' }
/// The numbers of the World Meteorological Organization for fog, and from where on they mean thunder. In fog one sees less than 1000 m.
const FOG = [45, 48], THUNDER = 95, FOGGY = 800
/// So many hours back it is asked how much rain fell.
const BACK = 6
/// What one question costs of the free calls: the service counts more than ten values as more than one call.
export const COST = Math.max(1, (VALUES.length + Object.keys(MORE).length + 1) / 10)
export const round = (v, n) => Math.round(v * 10 ** n) / 10 ** n
const address = (kind, path, key, params) => `https://${key ? 'customer-' : ''}${kind}.open-meteo.com/v1/${path}?${new URLSearchParams({ ...params, ...key ? { apikey: key } : {} })}`
/// One answer in our own words. `seconds` is the time in which the rain fell.
const words = ([temperature, humidity, rain, wind, from, clouds], seconds) => ({ temperature: round(temperature, 1), humidity: Math.round(humidity), rain: round(rain * 3600 / seconds, 2), wind: round(wind, 1), from: Math.round(from) % 360, clouds: round(clouds / 100, 2) })

/// mm of rain in each of the last hours up to now, the oldest first. The service gives full hours of the clock there (with one to come, for the clocks that stand half an hour aside): an hour that ends now takes a part of two of them.
function rainBefore(answer, rate) {
  const { time, precipitation: mm } = answer.hourly ?? {}, now = answer.current.time; if (!Array.isArray(time) || !Array.isArray(mm)) return null
  const last = time.findLastIndex(t => t <= now), part = (now - time[last]) / 3600, all = [...mm.slice(0, last + 1), rate].slice(-BACK - 1); if (last < 0 || part >= 1 || all.length !== BACK + 1 || !all.every(v => Number.isFinite(v) && v >= 0 && v <= 400)) return null
  return all.slice(1).map((v, i) => round(v * part + all[i] * (1 - part), 2))
}
/// What else is known: of the snow, the clouds, the air and the wind, the rain of the last hours, the height above the sea (m) that all the values are for, and the clock of the place. What is missing or wrong is left out: the weather is good without it.
function moreOf(answer, seconds, rate) {
  const c = answer.current, out = {}, take = (name, v, lo, hi, n) => { if (Number.isFinite(v) && v >= lo && v <= hi) out[name] = round(v, n) }
  take('snowfall', Number.isFinite(c[MORE.snowfall]) ? c[MORE.snowfall] * 3600 / seconds : NaN, 0, 100, 2); take('snowDepth', c[MORE.snowDepth], 0, 50, 2); take('freezing', c[MORE.freezing], -5000, 9000, 0); take('elevation', answer.elevation, -500, 9000, 0)
  // the clock of the place: minutes that it is ahead of UTC
  take('zone', Number.isFinite(answer.utc_offset_seconds) ? answer.utc_offset_seconds / 60 : NaN, -840, 840, 0)
  // the kinds of cloud only together: one alone would say that there are no others
  const layers = ['low', 'middle', 'high'].map(k => c[MORE[k]]); if (layers.every(v => Number.isFinite(v) && v >= 0 && v <= 100)) [out.low, out.middle, out.high] = layers.map(v => round(v / 100, 2))
  take('sight', c[MORE.sight], 0, 200000, 0); take('gusts', c[MORE.gusts], 0, 400, 1)
  const kind = c[MORE.kind]; if (Number.isInteger(kind) && kind >= 0 && kind <= 99) { out.thunder = kind >= THUNDER; if (FOG.includes(kind)) out.sight = Math.min(out.sight ?? FOGGY, FOGGY) }
  const rained = rainBefore(answer, rate); if (rained) out.rained = rained
  return out
}
/// Turns the answer for now into {temperature, humidity, rain, wind, from, clouds, time}, and what is known of {snowfall: cm an hour, snowDepth: m, freezing: m, elevation: m, zone: minutes, low, middle, high: 0..1, sight: m, gusts: km/h, thunder: true or false, rained: [mm in each of the last 6 hours]}. `rain` is all that falls, snow as water. The rain is the sum of the last `interval` seconds, so it becomes mm an hour here.
export function readNow(answer) {
  const c = answer?.current ?? {}, all = [...VALUES, 'time', 'interval']; for (const k of all) if (!Number.isFinite(c[k])) throw Error(`the weather came without ${k}`)
  if (c.interval <= 0) throw Error('the weather came with a wrong interval')
  const plain = words(VALUES.map(k => c[k]), c.interval); return { ...plain, ...moreOf(answer, c.interval, plain.rain), time: new Date(c.time * 1000).toISOString() }
}
export const now = async (lat, lon, { key, ...how } = {}) => readNow(JSON.parse(await get(address('api', 'forecast', key, { latitude: lat, longitude: lon, current: [...VALUES, ...Object.values(MORE)].join(), hourly: 'precipitation', past_hours: BACK, forecast_hours: 2, timeformat: 'unixtime', timezone: 'auto' }), { ms: 8000, tries: 2, ...how })))

export const HOURS = 120 * 24
/// Turns the answer for a season into its hours. A gap of a few hours takes the hour before it; more is an error, for the file is kept for ever.
export function readSeason(answer, year) {
  const h = answer?.hourly, times = h?.time; if (times?.length !== HOURS || times[0] !== `${year}-06-01T00:00`) throw Error('the season came with wrong hours')
  let last = null, gaps = 0; const hours = times.map((_, i) => { const v = VALUES.map(k => h[k]?.[i]); if (v.every(Number.isFinite)) last = words(v, 3600); else gaps++; return last })
  if (gaps > 12 || !hours[0]) throw Error(`the season has ${gaps} hours without weather`); return hours
}
/// 1 June to 28 September in the time of the place, so that hour 12 is noon there.
export const season = async (lat, lon, year, { key, ...how } = {}) => readSeason(JSON.parse(await get(address('archive-api', 'archive', key, { latitude: lat, longitude: lon, start_date: `${year}-06-01`, end_date: `${year}-09-28`, hourly: VALUES.join(), timezone: 'auto' }), { ms: 30000, tries: 2, ...how })), year)
