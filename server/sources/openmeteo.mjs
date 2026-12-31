// Open-Meteo: the weather of now and of past years. Free only for games that earn nothing (no subscription, no advertising); with a key it asks the paid addresses.
import { get } from '../fetching.mjs'

export const openmeteo = { layer: 'weather', name: 'open-meteo', credit: 'Weather data by Open-Meteo.com, CC BY 4.0, changed', quality: 40, mayStore: true, mayMix: true,
  links: [{ words: 'Weather data by Open-Meteo.com', url: 'https://open-meteo.com/' }, { words: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/' }] }

const VALUES = ['temperature_2m', 'relative_humidity_2m', 'precipitation', 'wind_speed_10m', 'wind_direction_10m', 'cloud_cover']
export const round = (v, n) => Math.round(v * 10 ** n) / 10 ** n
const address = (kind, path, key, params) => `https://${key ? 'customer-' : ''}${kind}.open-meteo.com/v1/${path}?${new URLSearchParams({ ...params, ...key ? { apikey: key } : {} })}`
/// One answer in our own words. `seconds` is the time in which the rain fell.
const words = ([temperature, humidity, rain, wind, from, clouds], seconds) => ({ temperature: round(temperature, 1), humidity: Math.round(humidity), rain: round(rain * 3600 / seconds, 2), wind: round(wind, 1), from: Math.round(from) % 360, clouds: round(clouds / 100, 2) })

/// Turns the answer for now into {temperature, humidity, rain, wind, from, clouds, time}. The rain is the sum of the last `interval` seconds, so it becomes mm an hour here.
export function readNow(answer) {
  const c = answer?.current ?? {}, all = [...VALUES, 'time', 'interval']; for (const k of all) if (!Number.isFinite(c[k])) throw Error(`the weather came without ${k}`)
  if (c.interval <= 0) throw Error('the weather came with a wrong interval')
  return { ...words(VALUES.map(k => c[k]), c.interval), time: new Date(c.time * 1000).toISOString() }
}
export const now = async (lat, lon, { key, ...how } = {}) => readNow(JSON.parse(await get(address('api', 'forecast', key, { latitude: lat, longitude: lon, current: VALUES.join(), timeformat: 'unixtime' }), { ms: 8000, tries: 2, ...how })))

export const HOURS = 120 * 24
/// Turns the answer for a season into its hours. A gap of a few hours takes the hour before it; more is an error, for the file is kept for ever.
export function readSeason(answer, year) {
  const h = answer?.hourly, times = h?.time; if (times?.length !== HOURS || times[0] !== `${year}-06-01T00:00`) throw Error('the season came with wrong hours')
  let last = null, gaps = 0; const hours = times.map((_, i) => { const v = VALUES.map(k => h[k]?.[i]); if (v.every(Number.isFinite)) last = words(v, 3600); else gaps++; return last })
  if (gaps > 12 || !hours[0]) throw Error(`the season has ${gaps} hours without weather`); return hours
}
/// 1 June to 28 September in the time of the place, so that hour 12 is noon there.
export const season = async (lat, lon, year, { key, ...how } = {}) => readSeason(JSON.parse(await get(address('archive-api', 'archive', key, { latitude: lat, longitude: lon, start_date: `${year}-06-01`, end_date: `${year}-09-28`, hourly: VALUES.join(), timezone: 'auto' }), { ms: 30000, tries: 2, ...how })), year)
