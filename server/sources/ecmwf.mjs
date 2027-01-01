// ECMWF: the clouds of the whole Earth, from its open forecast. Most of the weather on the ground follows the same forecast, so one finds below what one saw from space.
import { get } from '../fetching.mjs'
import { readField } from './grib.mjs'

export const ecmwf = { layer: 'clouds', name: 'ecmwf-open-data', credit: `Clouds from space: © ${new Date().getUTCFullYear()} ECMWF, CC BY 4.0, changed`, quality: 40, mayStore: true, mayMix: true,
  links: [{ words: 'ECMWF', url: 'https://www.ecmwf.int/' }, { words: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/' }] }

/// The service itself, and its public copy for when it is busy.
const HOMES = ['https://data.ecmwf.int/forecasts', 'https://ecmwf-forecasts.s3.eu-central-1.amazonaws.com']
/// A forecast starts every 6 hours and is there about 7 hours later. It has a picture of every third hour.
const HOUR = 3600e3, START = 6 * HOUR, STEP = 3 * HOUR, LATE = 6.5 * HOUR, RUNS = 5
const KINDS = { low: 'lcc', middle: 'mcc', high: 'hcc' }
/// The time of the picture that is nearest to now.
export const nearest = now => Math.round(now / STEP) * STEP

/// Where the three kinds of cloud lie in the large file, from its table of contents: one line of JSON for each field.
export function placesIn(index) {
  const lines = index.split('\n').filter(l => /"(lcc|mcc|hcc)"/.test(l)).map(l => JSON.parse(l)), out = {}
  for (const [k, param] of Object.entries(KINDS)) { const l = lines.find(l => l.param === param && l.levtype === 'sfc'); if (!(l?._offset >= 0 && l._length > 100 && l._length < 4 << 20)) throw Error(`the forecast has no ${param}`); out[k] = { from: l._offset, to: l._offset + l._length - 1 } }
  return out
}
/// The clouds at this time: {at, run, nx, ny, west, low, middle, high}, each kind as a field of readField. The newest forecast that is there counts.
export async function clouds(time, now, how = {}) {
  let why = Error('there is no forecast')
  for (const home of HOMES) try {
    for (let i = 0, run = Math.floor((now - LATE) / START) * START; i < RUNS; i++, run -= START) {
      const day = new Date(run).toISOString(), date = day.slice(0, 10).replaceAll('-', ''), file = `${home}/${date}/${day.slice(11, 13)}z/ifs/0p25/oper/${date}${day.slice(11, 13)}0000-${(time - run) / HOUR}h-oper-fc`
      let index; try { index = String(await get(`${file}.index`, { ms: 20000, tries: 2, ...how })) } catch (e) { if (e.missing) continue; throw e }
      const fields = await Promise.all(Object.entries(placesIn(index)).map(async ([k, { from, to }]) => [k, readField(await get(`${file}.grib2`, { ms: 40000, tries: 2, headers: { Range: `bytes=${from}-${to}` }, ...how }))])), { nx, ny, west, north } = fields[0][1]
      for (const [, f] of fields) if (f.nx !== nx || f.ny !== ny || f.west !== west || north !== 90 || f.at + f.hours * HOUR !== time) throw Error('the forecast came with other clouds')
      return { at: time, run, nx, ny, west, ...Object.fromEntries(fields) }
    }
  } catch (e) { why = e }
  throw why
}
