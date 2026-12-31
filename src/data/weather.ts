/** The real weather of the place. The server is asked for the middle of the square, never for the exact place. No drawing here. */
import { sunFrom } from '../sky/sun'
import { placeAt, tileOf, type Place } from '../world/geo'

export interface Weather {
  /** Degrees Celsius. */
  temperature: number
  /** 0..100 */
  humidity: number
  /** mm in an hour. */
  rain: number
  /** km/h, and where the wind comes from in degrees: 0 north, 90 east. */
  wind: number
  from: number
  /** 0 clear sky .. 1 all clouds. */
  clouds: number
}
export type WeatherSymbol = 'sun' | 'sunCloud' | 'cloud' | 'rain' | 'storm' | 'mist' | 'moon' | 'moonCloud'
export interface Reading {
  weather: Weather
  /** Nothing is known: `weather` is a friendly sunny day. */
  missing: boolean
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
export const isStorm = (w: Weather): boolean => w.rain > STORM.rain && w.wind >= STORM.wind

const ramp = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
/** 0 clear air .. 1 thick mist: very damp air, and no wind that carries it away. The sun lifts it: `up` is the sine of the height of the sun. */
export const mistOf = (w: Weather, up = 0): number => ramp(93, 99, w.humidity) * (1 - ramp(6, 18, w.wind)) * (1 - 0.85 * ramp(0.3, 0.65, up)) * (1 - ramp(0.2, 3, w.rain))

/* words */
const rainWord = (mm: number) => (mm < 0.5 ? 'a few drops' : mm < 2.5 ? 'light rain' : mm < 7.6 ? 'rain' : mm < 50 ? 'heavy rain' : 'very heavy rain')
const skyWord = (w: Weather, night: boolean, up?: number) => isStorm(w) ? 'thunderstorm' : w.rain >= 0.1 ? rainWord(w.rain) : mistOf(w, up) > 0.5 ? 'mist'
  : w.clouds > 0.85 ? 'cloudy' : w.clouds > 0.6 ? 'mostly cloudy' : w.clouds > 0.25 ? (night ? 'some clouds' : 'sun and clouds') : night ? 'clear night' : w.wind >= 30 ? 'sunny and windy' : 'sunny'
export const wordsFor = (w: Weather, night = false, up?: number): string => `${Math.round(w.temperature)} degrees, ${skyWord(w, night, up)}`
export const symbolFor = (w: Weather, night = false, up?: number): WeatherSymbol => isStorm(w) ? 'storm' : w.rain >= 0.1 ? 'rain' : mistOf(w, up) > 0.5 ? 'mist'
  : w.clouds > 0.85 ? 'cloud' : w.clouds > 0.25 ? (night ? 'moonCloud' : 'sunCloud') : night ? 'moon' : 'sun'
const SIDES = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west']
/** "north-west": where the wind comes from. */
export const sideOf = (from: number): string => SIDES[((Math.round(from / 45) % 8) + 8) % 8]!
export const ageWords = (seconds: number): string => seconds < 90 ? 'just now' : seconds < 5400 ? `${Math.round(seconds / 60)} minutes ago` : `${Math.round(seconds / 3600)} hours ago`

/* asking */
export const AGAIN = 15 * 60, AFTER_FAILURE = 5 * 60
/** The answer of the server, checked: a number that is missing or impossible takes the friendly one, so that nothing further on has to think of it. */
export function readWeather(raw: unknown): { weather: Weather; age: number; source: string } {
  const r = raw as Record<string, unknown> | null
  if (!r || typeof r !== 'object' || typeof r.temperature !== 'number') throw Error('This is not a weather.')
  const n = (key: keyof Weather, low: number, high: number) => { const v = r[key]; return typeof v === 'number' && Number.isFinite(v) ? Math.min(high, Math.max(low, v)) : FRIENDLY[key] }
  return {
    weather: { temperature: n('temperature', -90, 60), humidity: n('humidity', 0, 100), rain: n('rain', 0, 200), wind: n('wind', 0, 300), from: n('from', 0, 360), clouds: n('clouds', 0, 1) },
    age: typeof r.age === 'number' ? Math.max(0, r.age) : 0, source: typeof r.source === 'string' ? r.source : '',
  }
}
/** The middle of the square in which a place lies: all that the server may hear. */
export const middleOf = (p: Place): Place => { const t = tileOf(p), m = placeAt({ x: t.x + 0.5, y: t.y + 0.5 }); return { lat: +m.lat.toFixed(4), lon: +m.lon.toFixed(4) } }

export interface WeatherSource {
  /** Call it in each frame: it asks only when it is time. */
  update: (place: Place, dt: number) => void
  now: () => Reading
  dispose: () => void
}
type Ask = (path: string, signal: AbortSignal) => Promise<unknown>
const askServer: Ask = async (path, signal) => { const r = await fetch(path, { signal }); if (!r.ok) throw Error(`weather: ${r.status}`); return r.json() }

export function createWeather({ ask = askServer, clock = Date.now }: { ask?: Ask; /** Milliseconds. */ clock?: () => number } = {}): WeatherSource {
  interface Known { weather: Weather; source: string; read: number }
  // each region of 0.1 degrees with its own times, so that somebody who walks along an edge does not ask at every step
  const next = new Map<string, number>(), known = new Map<string, Known>(), reading: Reading = { weather: FRIENDLY, missing: true, age: 0, source: '', symbol: 'sun', words: '' }
  let region = '', square = '', shown: Known | null = null, going: AbortController | null = null, last: Place | null = null, since = 1e9
  const tell = () => {
    if (shown) { reading.weather = shown.weather; reading.source = shown.source; reading.missing = false }
    const up = last ? sunFrom(last, new Date(clock())).y : 1, night = up < -0.05
    reading.words = wordsFor(reading.weather, night, up); reading.symbol = symbolFor(reading.weather, night, up); since = 0
  }
  tell()
  return {
    now: () => { reading.age = shown ? Math.max(0, (clock() - shown.read) / 1000) : 0; return reading },
    dispose: () => { going?.abort(); going = null },
    update: (place, dt) => {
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
        done(AGAIN); shown = { weather: r.weather, source: r.source, read: clock() - r.age * 1000 }; known.set(here, shown); tell()
      }).catch(() => { if (!own.signal.aborted) done(AFTER_FAILURE) })
    },
  }
}
