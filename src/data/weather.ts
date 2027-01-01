/** The real weather of the place. The server is asked for the middle of the square, never for the exact place. No drawing here. */
import { sunFrom } from '../sky/sun'
import { placeAt, tileOf, type Place } from '../world/geo'

export interface Weather {
  /** Degrees Celsius. */
  temperature: number
  /** 0..100 */
  humidity: number
  /** mm in an hour: all that falls, snow counted as the water in it. */
  rain: number
  /** km/h, and where the wind comes from in degrees: 0 north, 90 east. */
  wind: number
  from: number
  /** 0 clear sky .. 1 all clouds. */
  clouds: number
  /** Only where it is known. cm of new snow in an hour, and metres of snow that lie at the height `elevation`. */
  snowfall?: number
  snowDepth?: number
  /** Metres above the sea: where the air is at 0 degrees, and the height for which the service worked out these values. */
  freezing?: number
  elevation?: number
  /** The clock of the place: so many minutes it is ahead of UTC, summer time counted. */
  zone?: number
  /** Shares of the sky, 0..1, all three or none: heaps and grey layers up to 2 km, those up to 6 km, and the thin ice clouds above. */
  low?: number
  middle?: number
  high?: number
  /** Metres that one can see. Less than 1000 is fog. */
  sight?: number
  /** km/h that the gusts of the wind reach. */
  gusts?: number
  /** Whether it thunders. Left out where nobody knows: then it follows from rain and wind. */
  thunder?: boolean
  /** mm of rain in each of the last hours, the oldest first: the ground can still be wet from it. */
  rained?: readonly number[]
}
export type WeatherSymbol = 'snow' | 'sun' | 'sunCloud' | 'cloud' | 'rain' | 'storm' | 'mist' | 'moon' | 'moonCloud'
export interface Reading {
  weather: Weather
  /** Nothing is known: `weather` is a friendly sunny day. */
  missing: boolean
  /** It was asked for and did not come. Before the first answer nothing is known either, but that is no failure. */
  failed: boolean
  /** Seconds since it was read. */
  age: number
  source: string
  /** For the page: a tiny picture, and "28 degrees, light rain". */
  symbol: WeatherSymbol
  words: string
}

export const FRIENDLY: Weather = { temperature: 29, humidity: 60, rain: 0, wind: 9, from: 290, clouds: 0.25 }
/** From this much rain (mm an hour) with this much wind (km/h) on, there is thunder. */
export const STORM = { rain: 7.5, wind: 25 }
export const isStorm = (w: Weather): boolean => w.thunder ?? (w.rain > STORM.rain && w.wind >= STORM.wind && snowShare(w) < 0.5)
/** How much of the sky is behind clouds that hide the sun. The thin ones high up do not. */
export const thickOf = (w: Weather): number => w.low === undefined ? w.clouds : 1 - (1 - w.low) * (1 - 0.8 * (w.middle ?? 0))

const ramp = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
/** How much of what falls is snow: 0 rain .. 1 snow, sleet in between. Below about 1 degree it is mostly flakes. Where the service says that it snows, big flakes can still come down at 3 degrees. */
export const snowShare = (w: Weather): number => {
  const cold = ramp(2.2, 0, w.temperature)
  // 10 mm of water are about 7 cm of new snow
  return w.snowfall === undefined || w.rain <= 0 ? cold : Math.max(cold, Math.min(1, w.snowfall / (w.rain * 0.7)) * ramp(4.5, 2, w.temperature))
}
/** The same weather for another height: higher up it is colder, 6.5 degrees in 1000 m. The service answers for a point some km away, which in the mountains can lie 1000 m higher. */
export function atHeight(w: Weather, metres: number): Weather {
  const up = w.elevation === undefined ? 0 : metres - w.elevation
  return Math.abs(up) < 25 ? w : { ...w, temperature: w.temperature - Math.min(16, Math.max(-16, up * 0.0065)) }
}
/** Metres that one sees, and how much mist that is. Less than 1000 m is called fog. */
const MIST = [[150, 1], [400, 0.8], [1000, 0.5], [2000, 0.22], [5000, 0.05], [10_000, 0]] as const
function mistFrom(sight: number): number {
  if (sight <= MIST[0][0]) return 1
  for (let i = 1; i < MIST.length; i++) { const [a, from] = MIST[i - 1]!, [b, to] = MIST[i]!; if (sight <= b) return from + ((to - from) * Math.log(sight / a)) / Math.log(b / a) }
  return 0
}
/** 0 clear air .. 1 thick fog. It follows from how far one sees; in rain and snow it is these that take the sight, not mist. Where nobody knows the sight: very damp air, and no wind that carries it away. The sun lifts that: `up` is the sine of the height of the sun. */
export const mistOf = (w: Weather, up = 0): number => w.sight !== undefined ? mistFrom(w.sight) * (1 - ramp(0.4, 4, w.rain))
  : ramp(93, 99, w.humidity) * (1 - ramp(6, 18, w.wind)) * (1 - 0.85 * ramp(0.3, 0.65, up)) * (1 - ramp(0.2, 3, w.rain))

/* words */
const rainWord = (mm: number) => (mm < 0.5 ? 'a few drops' : mm < 2.5 ? 'light rain' : mm < 7.6 ? 'rain' : mm < 50 ? 'heavy rain' : 'very heavy rain')
const snowWord = (mm: number, wind: number) => (wind >= 50 ? 'snow storm' : mm < 0.3 ? 'a few flakes' : mm < 1 ? 'light snow' : mm < 3 ? 'snow' : 'heavy snow')
const wetWord = (w: Weather) => { const s = snowShare(w); return s > 0.7 ? snowWord(w.rain, w.wind) : s > 0.25 ? 'sleet' : rainWord(w.rain) }
/** What takes the sight. Dry air with dust or smoke in it is not mist. */
const airWord = (w: Weather, up?: number) => { const m = mistOf(w, up), known = w.sight !== undefined; return m <= (known ? 0.2 : 0.5) ? '' : known && w.humidity < 75 ? 'haze' : known && m >= 0.5 ? 'fog' : 'mist' }
/** What one sees of the clouds: also a sky full of thin ones is not a grey day. */
const cloudy = (w: Weather) => Math.max(thickOf(w), 0.6 * (w.high ?? 0))
const skyWord = (w: Weather, night: boolean, up?: number) => isStorm(w) ? 'thunderstorm' : w.rain >= 0.1 ? wetWord(w) : airWord(w, up) || ((w.high ?? 0) > 0.5 && thickOf(w) <= 0.25 ? 'thin high clouds'
  : cloudy(w) > 0.85 ? 'cloudy' : cloudy(w) > 0.6 ? 'mostly cloudy' : cloudy(w) > 0.25 ? (night ? 'some clouds' : 'sun and clouds') : night ? 'clear night' : w.wind >= 30 ? 'sunny and windy' : 'sunny')
export const wordsFor = (w: Weather, night = false, up?: number): string => `${Math.round(w.temperature)} degrees, ${skyWord(w, night, up)}`
export const symbolFor = (w: Weather, night = false, up?: number): WeatherSymbol => isStorm(w) ? 'storm' : w.rain >= 0.1 ? (snowShare(w) > 0.5 ? 'snow' : 'rain') : airWord(w, up) ? 'mist'
  : cloudy(w) > 0.85 ? 'cloud' : cloudy(w) > 0.25 ? (night ? 'moonCloud' : 'sunCloud') : night ? 'moon' : 'sun'
const SIDES = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west']
/** "north-west": where the wind comes from. */
export const sideOf = (from: number): string => SIDES[((Math.round(from / 45) % 8) + 8) % 8]!
export const ageWords = (seconds: number): string => seconds < 90 ? 'just now' : seconds < 5400 ? `${Math.round(seconds / 60)} minutes ago` : `${Math.round(seconds / 3600)} hours ago`

/* asking */
/** Seconds. After the first failure it is asked for again soon: the real weather is what one came for. The server leaves a service that failed alone for a minute. */
export const AGAIN = 15 * 60, SOON = 65, AFTER_FAILURE = 5 * 60
/** The answer of the server, checked: a number that is missing or impossible takes the friendly one, so that nothing further on has to think of it. */
export function readWeather(raw: unknown): { weather: Weather; age: number; source: string } {
  const r = raw as Record<string, unknown> | null
  if (!r || typeof r !== 'object' || typeof r.temperature !== 'number') throw Error('This is not a weather.')
  const n = (key: 'temperature' | 'humidity' | 'rain' | 'wind' | 'from' | 'clouds', low: number, high: number) => { const v = r[key]; return typeof v === 'number' && Number.isFinite(v) ? Math.min(high, Math.max(low, v)) : FRIENDLY[key] }
  const more = (key: 'snowfall' | 'snowDepth' | 'freezing' | 'elevation' | 'zone' | 'low' | 'middle' | 'high' | 'sight' | 'gusts', low: number, high: number) => { const v = r[key]; return typeof v === 'number' && v >= low && v <= high ? { [key]: v } : {} }
  const layers = { ...more('low', 0, 1), ...more('middle', 0, 1), ...more('high', 0, 1) }, thunder = typeof r.thunder === 'boolean' ? { thunder: r.thunder } : {}
  // there is no thunder without its cloud, also when the shares of the clouds do not know of it
  if (r.thunder === true && typeof layers.low === 'number') layers.low = Math.max(layers.low, 0.8)
  const rained = Array.isArray(r.rained) && r.rained.length <= 24 && r.rained.every((v) => typeof v === 'number' && v >= 0 && v <= 400) ? { rained: r.rained as number[] } : {}
  return {
    weather: { ...Object.keys(layers).length === 3 ? layers : {}, ...more('sight', 0, 200_000), ...more('gusts', 0, 400), ...thunder, ...rained, ...more('snowfall', 0, 100), ...more('snowDepth', 0, 50), ...more('freezing', -5000, 9000), ...more('elevation', -500, 9000), ...more('zone', -840, 840), temperature: n('temperature', -90, 60), humidity: n('humidity', 0, 100), rain: n('rain', 0, 200), wind: n('wind', 0, 300), from: n('from', 0, 360), clouds: n('clouds', 0, 1) },
    age: typeof r.age === 'number' ? Math.max(0, r.age) : 0, source: typeof r.source === 'string' ? r.source : '',
  }
}
/** The middle of the square in which a place lies: all that the server may hear. */
export const middleOf = (p: Place): Place => { const t = tileOf(p), m = placeAt({ x: t.x + 0.5, y: t.y + 0.5 }); return { lat: +m.lat.toFixed(4), lon: +m.lon.toFixed(4) } }

export interface WeatherSource {
  /** Call it in each frame: it asks only when it is time. `height`: metres above the sea where the visitor is, so that the temperature fits; left out, it is that of the service. */
  update: (place: Place, dt: number, height?: number) => void
  now: () => Reading
  dispose: () => void
}
type Ask = (path: string, signal: AbortSignal) => Promise<unknown>
const askServer: Ask = async (path, signal) => { const r = await fetch(path, { signal }); if (!r.ok) throw Error(`weather: ${r.status}`); return r.json() }

export function createWeather({ ask = askServer, clock = Date.now }: { ask?: Ask; /** Milliseconds. */ clock?: () => number } = {}): WeatherSource {
  interface Known { weather: Weather; source: string; read: number }
  // each region of 0.1 degrees with its own times, so that somebody who walks along an edge does not ask at every step
  const next = new Map<string, number>(), known = new Map<string, Known>(), reading: Reading = { weather: FRIENDLY, missing: true, failed: false, age: 0, source: '', symbol: 'sun', words: '' }
  let fails = 0, region = '', square = '', shown: Known | null = null, high: number | null = null, going: AbortController | null = null, last: Place | null = null, since = 1e9
  const tell = () => {
    if (shown) { reading.weather = high === null ? shown.weather : atHeight(shown.weather, high); reading.source = shown.source; reading.missing = reading.failed = false }
    const up = last ? sunFrom(last, new Date(clock())).y : 1, night = up < -0.05
    reading.words = wordsFor(reading.weather, night, up); reading.symbol = symbolFor(reading.weather, night, up); since = 0
  }
  tell()
  return {
    now: () => { reading.age = shown ? Math.max(0, (clock() - shown.read) / 1000) : 0; return reading },
    dispose: () => { going?.abort(); going = null },
    update: (place, dt, height) => {
      // in steps, so that a walk uphill does not make a new weather at each stride
      if (height !== undefined && Number.isFinite(height) && (high === null || Math.abs(height - high) > 40)) { high = height; tell() }
      const now = clock(), t = tileOf(place), key = `${t.x}/${t.y}`
      if (key !== square) {
        square = key; last = middleOf(place); const here = `${Math.round(last.lat * 10)}/${Math.round(last.lon * 10)}`
        if (here !== region) {
          region = here; going?.abort(); going = null
          // what was read here a while ago is better than the weather of the last region
          const old = known.get(here); if (old) shown = old
          tell()
        }
      }
      // day becomes night, also in words
      if ((since += dt) > 60) tell()
      if (going || !last || now < (next.get(region) ?? 0)) return
      const own = going = new AbortController(), here = region, done = (wait: number) => { if (going === own) going = null; next.set(here, clock() + wait * 1000) }
      ask(`/api/weather?lat=${last.lat}&lon=${last.lon}`, own.signal).then(readWeather).then((r) => {
        if (own.signal.aborted) return
        if (known.size > 40) { known.clear(); next.clear() }
        fails = 0; done(AGAIN); shown = { weather: r.weather, source: r.source, read: clock() - r.age * 1000 }; known.set(here, shown); tell()
      }).catch(() => { if (!own.signal.aborted) { reading.failed = !shown; done(fails++ ? AFTER_FAILURE : SOON) } })
    },
  }
}

/* snow that lies */

/** By how far from the equator: the height in metres above which snow stays at the end of summer, and down to which it usually comes in winter. */
const SUMMER = [[0, 5000], [20, 5500], [30, 5300], [40, 4000], [46, 2900], [55, 1900], [62, 1400], [70, 800], [75, 300], [90, -200]] as const, WINTER = [[0, 4800], [15, 4900], [25, 4000], [30, 3000], [35, 1800], [40, 1200], [46, 700], [52, 300], [60, -300], [70, -800], [90, -1000]] as const
/** The south has more sea: cooler summers with much snow on the mountains, and milder winters. */
const SOUTH_SUMMER = [[25, 0], [40, -800], [46, -1000], [55, -900], [75, -300]] as const, SOUTH_WINTER = [[25, 0], [40, 250], [60, 250], [75, 0]] as const
const between = (table: readonly (readonly [number, number])[], x: number) => { let i = 1; while (i < table.length - 1 && x > table[i]![0]) i++; const [a, from] = table[i - 1]!, [b, to] = table[i]!; return from + (to - from) * Math.min(1, Math.max(0, (x - a) / (b - a))) }
/** Where the lower edge of the snow usually lies at a latitude on a day of the year. */
export function usualSnow(lat: number, date: Date): number {
  const day = (date.getTime() - Date.UTC(date.getUTCFullYear(), 0, 1)) / 864e5, far = Math.abs(lat), south = lat < 0
  // the snow is highest about 20 August in the north, and half a year later in the south
  const summer = (1 + Math.cos((2 * Math.PI * (day - (south ? 50 : 232))) / 365)) / 2
  return (between(SUMMER, far) + (south ? between(SOUTH_SUMMER, far) : 0)) * summer + (between(WINTER, far) + (south ? between(SOUTH_WINTER, far) : 0)) * (1 - summer)
}
/**
 * The height above the sea, in metres, at which snow lies half and half: 150 m lower there is none, 150 m higher all is white.
 * What lies at the place itself is measured, so it counts first. How it is on the mountains around follows from the latitude, the month, and where it freezes today.
 */
export function snowLine(w: Weather, lat: number, date: Date): number {
  let usual = usualSnow(lat, date); const { snowDepth: deep, elevation: here, freezing } = w
  if (freezing !== undefined) usual += Math.min(400, Math.max(-400, (freezing - 400 - usual) * 0.3))
  if (deep !== undefined && here !== undefined) {
    // less than a centimetre is not seen as snow. Bare ground tells that the snow begins well above it
    if (deep < 0.01) return Math.max(usual, here + 350)
    // 1 cm: patches. From about 5 cm on all is white here, and with more snow it reaches further down
    const much = Math.min(1, Math.log(deep / 0.01) / Math.log(30)), line = here + 60 - 760 * much
    return line + (Math.min(line, usual) - line) * much
  }
  // nobody measured it: in warm air there is none
  return Math.max(usual, (here ?? 0) + ((w.temperature - 10) / 6.5) * 800)
}
