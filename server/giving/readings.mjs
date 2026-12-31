// Reads what a weather station measured: CSV or JSON, one line for each time.
import { ROWS, SIDE, no } from './limits.mjs'
import { METRE } from './heights.mjs'
import { columns, pick, text } from './texts.mjs'

/// What can be: degrees Celsius, percent, mm in an hour, km/h, degrees from north.
export const POSSIBLE = { temperature: [-60, 60], humidity: [0, 100], rain: [0, 400], wind: [0, 400], from: [0, 360] }
const NAMES = { time: ['time', 'date', 'datetime', 'timestamp', 'date_time'], lat: ['lat', 'latitude'], lon: ['lon', 'lng', 'long', 'longitude'], temperature: ['temperature', 'temp', 't', 'air_temperature', 'temperature_c', 'temp_c'], humidity: ['humidity', 'rh', 'relative_humidity', 'hum'], rain: ['rain', 'precipitation', 'rain_mm', 'rainfall', 'rain_rate'], wind: ['wind', 'wind_speed', 'windspeed', 'wind_kmh'], from: ['from', 'wind_direction', 'wind_dir', 'winddirection', 'direction'] }

/// Milliseconds. A time without a zone is only read when the giver said which zone it has: a wrong guess would be hours wrong.
export function timeOf(v, zone) {
  if (typeof v === 'number' || /^\d{9,13}$/.test(v)) { const n = +v; return n > 1e11 ? n : n * 1000 }
  const m = /^(\d{4})-(\d\d)-(\d\d)(?:[T ](\d\d):(\d\d)(?::(\d\d)(?:\.\d+)?)?)?\s*(Z|[+-]\d\d:?\d\d)?$/i.exec(String(v).slice(0, 40).trim()); if (!m) return NaN
  const [, y, mo, d, h = '0', mi = '0', s = '0', z] = m, t = Date.UTC(+y, mo - 1, +d, +h, +mi, +s), back = new Date(t); if (back.getUTCDate() !== +d || +h > 23 || +mi > 59 || +s > 59) return NaN
  const off = !z ? zone : /z/i.test(z) ? 0 : (z[0] === '-' ? -1 : 1) * (+z.slice(1, 3) * 60 + +z.slice(-2)); if (!Number.isFinite(off)) throw no('The times in this file do not say their time zone. Write them like 2026-12-31T14:30+05:30, or choose the zone on the page.'); return t - off * 60e3
}

/// {rows, west, ..., impossible}: rows [{time, temperature?, humidity?, rain?, wind?, from?}], the newest last, all of one place.
export function readReadings(b, { lat, lon, zone, now }) {
  let list, get, factor = {}; const start = b.toString('latin1', 0, 100).trim()
  if (/^[[{]/.test(start)) {
    let j; try { j = JSON.parse(text(b)) } catch (e) { if (e.status) throw e; throw no('This is not a whole JSON file.') }
    list = Array.isArray(j) ? j : Array.isArray(j?.readings) ? j.readings : j && typeof j === 'object' ? [j] : []; if (!Array.isArray(j) && j) { lat ??= j.lat; lon ??= j.lon }
    get = (r, k) => { if (r && typeof r === 'object') for (const n of NAMES[k]) if (Object.hasOwn(r, n)) return r[n] }
  } else {
    if (start[0] === '<') throw no('Weather can only be read as CSV or JSON here.')
    const c = columns(b), at = Object.fromEntries(Object.entries(NAMES).map(([k, n]) => [k, c.find(...n)])); if (at.time < 0 || Object.keys(POSSIBLE).every(k => at[k] < 0)) throw no('The first line must name the columns, for example: time,lat,lon,temperature,humidity,rain,wind,from')
    if (at.wind >= 0 && /m\/s|mps/.test(c.names[at.wind])) factor.wind = 3.6; if (at.temperature >= 0 && /[(\s°]f\)?$/.test(c.names[at.temperature])) factor.temperature = 'f'
    list = c.rows(); get = (r, k) => at[k] < 0 ? undefined : k === 'time' ? r[at[k]] : pick(r[at[k]])
  }
  const rows = new Map(), places = []; let impossible = 0, lines = 0, wrongTime = 0
  for (const r of list) {
    if (++lines > ROWS) throw no(`At most ${ROWS / 1000} thousand readings are possible in one file.`)
    const time = timeOf(get(r, 'time') ?? '', zone); if (!Number.isFinite(time)) { wrongTime++; continue }
    if (time > now + 10 * 60e3) throw no('Some of these times are still to come. Look at the clock of the station and at the time zone.'); if (time < Date.UTC(1950)) { wrongTime++; continue }
    const la = +(get(r, 'lat') ?? NaN), lo = +(get(r, 'lon') ?? NaN); if (Number.isFinite(la) && Number.isFinite(lo)) places.push([la, lo])
    const row = { time }; let any = false
    for (const [k, [lowest, highest]] of Object.entries(POSSIBLE)) { let v = get(r, k); if (v === undefined || v === null || v === '') continue; v = typeof v === 'number' ? v : typeof v === 'string' && v.length < 30 ? +v : NaN; if (Number.isNaN(v)) continue; if (factor[k] === 'f') v = (v - 32) / 1.8; else if (factor[k]) v *= factor[k]; if (!(v >= lowest && v <= highest)) { impossible++; continue } row[k] = Math.round(v * 100) / 100; any = true }
    if (any) rows.set(time, row)
  }
  if (!rows.size) throw no(wrongTime ? 'The times in this file cannot be read. Write them like 2026-12-31T14:30+05:30.' : impossible ? 'None of these values is possible. Temperature must be in degrees Celsius, wind in km/h, rain in mm an hour.' : 'There are no readings in this file.')
  if (places.length) { const m = i => places.map(p => p[i]).sort((a, b) => a - b)[places.length >> 1]; [lat, lon] = [m(0), m(1)] }
  if (!(typeof lat === 'number' && typeof lon === 'number' && Math.abs(lat) <= 85 && Math.abs(lon) <= 180)) throw no('Say where the station is: with columns lat and lon, or in the two fields on the page.')
  if (places.some(p => Math.hypot(p[0] - lat, (p[1] - lon) * Math.cos(lat * Math.PI / 180)) / METRE > SIDE.weather * 1000)) throw no('These readings come from several places. Give each weather station by itself.')
  // Four places after the point are 11 metres: enough for the weather, and not quite the garden of somebody.
  lat = Math.round(lat * 1e4) / 1e4; lon = Math.round(lon * 1e4) / 1e4; return { west: lon, east: lon, south: lat, north: lat, rows: [...rows.values()].sort((a, b) => a.time - b.time), impossible }
}
