// Sends each gift to a thread that reads and checks it, and gives that thread the public data it asks for.
import { Worker } from 'node:worker_threads'
import { get } from '../fetching.mjs'
import { TIME, no } from './limits.mjs'

const DAY = 864e5, HOUR = 3600e3
/// The public weather of some past days, hour by hour, to compare a station with. Places are only told to 0.1 degree, about 11 km, so that nobody learns where the station is. At most 60 questions an hour, for the service is a gift.
export function openPast({ key = process.env.OPEN_METEO_KEY, now = Date.now, ask = get } = {}) {
  const kept = new Map(), asked = []
  return async ({ lat, lon, from, to }) => {
    const day = t => new Date(t).toISOString().slice(0, 10), old = from < now() - 85 * DAY, a = day(from), b = day(Math.min(to, old ? now() - 6 * DAY : now())); if (a > b) return null
    const where = `latitude=${lat.toFixed(1)}&longitude=${lon.toFixed(1)}&start_date=${a}&end_date=${b}`, had = kept.get(where); if (had && now() - had.at < HOUR / 2) return had.value
    while (asked.length && asked[0] < now() - HOUR) asked.shift(); if (asked.length >= 60) return null; asked.push(now())
    const h = JSON.parse(await ask(`https://${key ? 'customer-' : ''}${old ? 'archive-api' : 'api'}.open-meteo.com/v1/${old ? 'archive' : 'forecast'}?${where}&hourly=temperature_2m,relative_humidity_2m,wind_speed_10m&timeformat=unixtime${key ? `&apikey=${encodeURIComponent(key)}` : ''}`, { ms: 8000, tries: 2 })).hourly
    const value = { time: h.time.map(t => t * 1000), temperature: h.temperature_2m, humidity: h.relative_humidity_2m, wind: h.wind_speed_10m }; if (kept.size > 200) kept.clear(); kept.set(where, { at: now(), value }); return value
  }
}

export function openDesk({ root, sources, weather, time = TIME, most = 2 }) {
  let running = 0; const line = [], threads = new Set()
  const isTile = q => [q.z, q.x, q.y].every(Number.isInteger) && q.z >= 0 && q.z <= 15 && q.x >= 0 && q.y >= 0 && q.x < 2 ** q.z && q.y < 2 ** q.z
  // The thread may only ask for tiles and weather, by numbers. So even a thread that somebody took over gets nothing else.
  const answer = async q => { if (q.layer === 'weather') return weather(q); const s = { height: sources.heights, picture: sources.picture, map: sources.map }[q.layer]; if (!s || !isTile(q)) throw Error('a wrong question'); return s.read(root, q.z, q.x, q.y) }
  const work = (kind, what, bytes, now) => new Promise((ok, bad) => {
    const t = new Worker(new URL('./worker.mjs', import.meta.url), { workerData: { kind, what, bytes, now }, env: {}, resourceLimits: { maxOldGenerationSizeMb: 512, stackSizeMb: 4 } }); threads.add(t)
    const end = (fn, v) => { clearTimeout(clock); threads.delete(t); t.removeAllListeners(); t.on('error', () => {}); t.terminate(); fn(v) }, clock = setTimeout(() => end(bad, no('It took too long to read this file. Make it smaller or cut it into parts.')), time)
    t.on('message', m => { if (m.done) end(ok, m.done); else if (m.bad) end(bad, no(m.bad, m.status)); else if (m.broken) { console.error('gifts:', m.broken); end(bad, no('This file cannot be read here. Please try another form of it.')) } else answer(m).then(v => t.postMessage({ answer: m.ask, bytes: v }), () => t.postMessage({ answer: m.ask, lost: true })) })
    t.on('error', e => { console.error('gifts:', e.message); end(bad, no('This file is too large or too tangled to be read here. Make it smaller or cut it into parts.')) }); t.on('exit', () => end(bad, no('This file cannot be read here.')))
  })
  return {
    /// Two at a time, some more wait. Who comes when the line is full is asked to come again.
    async check(kind, what, bytes, now) { if (line.length >= 8) throw no('Many people give something just now. Please try again in some minutes.', 503); if (running >= most) await new Promise(go => line.push(go)); else running++; try { return await work(kind, what, bytes, now) } finally { const next = line.shift(); if (next) next(); else running-- } },
    close() { for (const t of threads) t.terminate() } }
}
