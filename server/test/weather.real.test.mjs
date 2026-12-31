// The real Open-Meteo. It asks for the weather of now once; the season of 2025 is kept in store/ after the first time.
import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { openWeather } from '../weather.mjs'
const w = openWeather({ root: fileURLToPath(new URL('../../store', import.meta.url)), key: '' }), ask = (i, q) => w.ways[i][2](null, new URLSearchParams(q), {})
test('the weather in Palakkad now', async () => {
  const w = await ask(0, 'lat=10.77&lon=76.74'); console.log(JSON.stringify(w))
  assert(w.temperature > 5 && w.temperature < 50 && w.humidity > 5 && w.humidity <= 100 && w.rain >= 0 && w.rain < 300 && w.wind >= 0 && w.from >= 0 && w.from < 360 && w.clouds >= 0 && w.clouds <= 1); assert(Math.abs(Date.now() - new Date(w.time)) < 3600e3); assert.equal(w.source, 'Open-Meteo')
})
test('the weather in Zermatt tells its height and where it freezes', async () => {
  const w = await ask(0, 'lat=46.02&lon=7.75'); console.log(JSON.stringify(w)); assert(w.elevation > 1200 && w.elevation < 4500); assert(w.freezing > -3000 && w.freezing < 6000); assert(w.snowDepth >= 0); assert(w.snowfall >= 0)
})
test('the season of 2025 has 120 days and the monsoon', async () => {
  const a = await ask(1, 'lat=10.77&lon=76.74&year=2025'); assert.equal(a.hours.length, 2880); const rain = a.hours.reduce((n, h) => n + h.rain, 0), mean = k => a.hours.filter((_, i) => i % 24 === k).reduce((n, h) => n + h.temperature, 0) / 120
  console.log('rain', rain.toFixed(0), 'mm, mean at 5:00', mean(5).toFixed(1), 'at 14:00', mean(14).toFixed(1)); assert(rain > 700 && rain < 1600); assert(mean(14) > mean(5) + 1, 'hours are in the time of the place')
})
