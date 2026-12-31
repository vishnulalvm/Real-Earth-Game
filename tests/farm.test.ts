import { expect, test } from 'vitest'
import { can, day, forecast, newSeason, over, pass, sacks, summary, work, type Hour, type Season, type Work } from '../src/farm/season'
import { VALUES as V } from '../src/farm/values'

const random = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
/** A pretend monsoon: wet spells and dry ones, storms now and then. `wet` 0.5 a dry year, 1.5 a wet one. */
function year(seed: number, wet = 1): Hour[] {
  const r = random(seed); let spell = 0.5, wind = 10
  return Array.from({ length: V.days * 24 }, (_, i) => { const h = i % 24; if (h === 0) { spell = Math.min(1, Math.max(0, spell + (r() - 0.5) * 0.7)); wind = 6 + r() * 14 + (r() < 0.06 ? 18 : 0) } const rains = r() < spell * 0.45 * wet; return { temperature: 25 + 4.5 * Math.sin(((h - 9) / 24) * 2 * Math.PI) - (rains ? 1.5 : 0), humidity: rains ? 95 : 72 - 14 * Math.sin(((h - 9) / 24) * 2 * Math.PI), rain: rains ? r() * r() * 9 * wet : 0, wind: wind * (0.7 + r() * 0.5) } })
}
const good = (s: Season, ahead: Hour[]): Work | null => {
  if (s.stage === 'bare') return 'prepare'; if (s.stage === 'prepared') return 'sow'
  if (s.stage === 'growing') { const storm = ahead.slice(0, 48).some((w) => w.wind > V.storm.wind); if (s.growth > 0.985 || (s.growth > 0.93 && storm)) return 'harvest'; if (s.weeds > 0.3 && can(s, 'weed')) return 'weed'; return s.water > 95 ? 'out' : s.water < 25 ? 'in' : s.gate === 'out' && s.water > 45 ? null : s.gate === 'closed' ? null : s.water >= 58 || s.gate === 'out' ? 'closed' : null }
  if (s.stage === 'yard') return s.grain <= 0.142 || day(s) > 116 ? 'pack' : null; if (s.stage === 'sacks') return 'load'; return 'sell'
}
const play = (hours: Hour[], choose: (s: Season, ahead: Hour[]) => Work | null, money?: number) => { let s = newSeason(money); for (let i = 0; i < hours.length && !over(s); i++) { const w = i % 3 === 0 ? choose(s, hours.slice(i, i + 48)) : null; if (w) s = work(s, w); s = pass(s, hours[i], s.stage === 'sacks') } return s }

test('a careful player earns well in five different years, and the years differ', () => {
  const got = [0.4, 0.7, 1, 1.4, 1.9].map((wet, i) => summary(play(year(i + 1, wet), good)).profit)
  for (const g of got) expect(g).toBeGreaterThan(12_000)
  expect(Math.max(...got) - Math.min(...got)).toBeGreaterThan(300)
})
test('who only sows and cuts earns less, and who does nothing can start again', () => {
  const lazy = (s: Season): Work | null => (s.stage === 'bare' ? 'prepare' : s.stage === 'prepared' ? 'sow' : s.stage === 'growing' ? (day(s) > 112 && s.growth > 0.7 ? 'harvest' : null) : s.stage === 'yard' ? 'pack' : s.stage === 'sacks' ? 'load' : 'sell')
  for (const wet of [0.4, 1, 1.9]) { const h = year(9, wet); expect(play(h, lazy).money).toBeLessThan(play(h, good).money * 0.8) }
  const none = play(year(3), () => null); expect(none.earned).toBe(0); expect(none.money).toBe(V.money); const next = newSeason(0); expect(can(next, 'prepare')).toBe(true); expect(next.money).toBeGreaterThanOrEqual(V.cost.prepare + V.cost.sow)
})
test('with any weather and any choices all numbers stay in their limits, and money never comes from nothing', () => {
  const all: Work[] = ['prepare', 'sow', 'weed', 'harvest', 'pack', 'load', 'sell', 'in', 'out', 'closed']
  for (let seed = 1; seed <= 300; seed++) {
    const r = random(seed); let s = newSeason(r() * 9000), sold = 0; const begin = s.money
    for (let i = 0; i < V.days * 24; i++) {
      if (r() < 0.1) { const before = s, w = all[Math.floor(r() * all.length)]; s = work(s, w); if (s.money > before.money) { expect(w).toBe('sell'); sold++ } }
      s = pass(s, { temperature: -20 + r() * 80, humidity: r() * 100, rain: r() < 0.3 ? r() * 150 : 0, wind: r() * 160 }, r() < 0.5)
      for (const k of ['growth', 'health', 'weeds', 'flat', 'fallen', 'grain'] as const) if (!(s[k] >= 0 && s[k] <= 1)) throw Error(`seed ${seed}, hour ${i}: ${k} is ${s[k]}`)
      if (!(s.water >= 0 && s.water <= V.water.wall && s.kilos >= 0 && s.kilos <= V.best && Number.isFinite(s.money))) throw Error(`seed ${seed}, hour ${i}`)
    }
    expect(sold).toBeLessThanOrEqual(1); expect(s.money).toBe(begin - s.spent + s.earned); expect(s.earned).toBeLessThanOrEqual(V.best * V.price)
  }
})
test('the same choices with the same weather give the same result', () => { expect(play(year(5), good)).toEqual(play(year(5), good)) })
test('the forecast is right most of the time, and sometimes not', () => {
  const h = year(4); let right = 0, all = 0; for (let d = 0; d < 110; d++) { const real = h.slice((d + 1) * 24, (d + 2) * 24).reduce((a, b) => a + b.rain, 0), said = forecast(h, d * 24, 1)[0].rain; all++; if (real > 5 === said > 5) right++ }
  expect(right / all).toBeGreaterThan(0.75); expect(right / all).toBeLessThan(1); expect(forecast(h, 48, 1)).toEqual(forecast(h, 48, 1))
})
test('a season says what would have helped', () => { const s = play(year(2), good); expect(sacks(s)).toBeGreaterThan(14); expect(summary(s).help.length).toBeGreaterThan(10) })
test.skipIf(!process.env.EARTH_REAL)('real years in Palakkad: careful work pays in each of them', async () => {
  const rows: string[] = []
  for (const y of [2021, 2022, 2023, 2024, 2025]) {
    const r = await fetch(`${process.env.EARTH ?? 'http://localhost:8787'}/api/season?lat=10.77&lon=76.65&year=${y}`), { hours } = (await r.json()) as { hours: Hour[] }, s = play(hours, good), e = summary(s), lazy = play(hours, (q) => (q.stage === 'bare' ? 'prepare' : q.stage === 'prepared' ? 'sow' : q.stage === 'growing' ? (day(q) > 112 && q.growth > 0.7 ? 'harvest' : null) : q.stage === 'yard' ? 'pack' : q.stage === 'sacks' ? 'load' : 'sell'))
    rows.push(`${y}: rain ${hours.reduce((a, b) => a + b.rain, 0).toFixed(0)} mm, careful ${e.sacks} sacks, profit ${e.profit}, best help "${e.help}"; careless profit ${summary(lazy).profit}`); expect(e.profit).toBeGreaterThan(8000); expect(e.profit).toBeGreaterThan(summary(lazy).profit)
  }
  console.log(rows.join('\n'))
}, 60_000)
