import { expect, test } from 'vitest'
import { FAR, squareKey, Stream, type Job } from '../src/world/stream'

const set = { near: 1, middle: 4, far: 12.5, margin: 0.3, asks: 8 }
/** Everything asked for comes after `slow` steps. */
function world(slow = 1) {
  const s = new Stream(set), way: { job: Job; at: number }[] = [], loads: string[] = [], last = new Map<string, string>(); let now = 0, twice = 0
  return { s, loads, way, get twice() { return twice }, step(u: number, v: number, du = 0, dv = 0, speed = 0, ms = 100) {
    now += ms; const gone = s.look(u, v, du, dv, speed)
    for (const g of gone) { const i = way.findIndex((w) => w.job.key === g.key); expect(i >= 0).toBe(g.asked); last.delete(g.key); if (i >= 0) way.splice(i, 1) }
    for (let j = s.next(now); j; j = s.next(now)) { loads.push(`${j.key} ${j.detail}`); if (last.get(j.key) === j.detail) twice++; last.set(j.key, j.detail); way.push({ job: j, at: now + slow * ms }) }
    expect(way.length).toBeLessThanOrEqual(set.asks)
    for (const w of way.filter((q) => q.at <= now)) { s.done(w.job.key, w.job.detail, 1); way.splice(way.indexOf(w), 1) }
    return gone
  } }
}
const settle = (w: ReturnType<typeof world>, u: number, v: number) => { for (let i = 0; i < 100; i++) w.step(u, v) }

test('50 km: the amount of land stays the same, the ground is always there, nothing is loaded twice', () => {
  // 10 m a step, 0.1 s each: 100 m a second. Each thing needs a second to come.
  const w = world(10), size = 1200; let u = 23369.4, v = 15397.6, turn = 0.6; settle(w, u, v); w.loads.length = 0
  const most: number[] = []
  for (let i = 0; i < 5000; i++) {
    if (i % 900 === 0) turn += 0.7
    const [dx, dy] = [Math.cos(turn), Math.sin(turn)]; u += dx * 10 / size; v += dy * 10 / size; w.step(u, v, dx, dy, 100)
    expect(w.s.shown(squareKey(Math.floor(u), Math.floor(v)))).toBe('near'); const c = w.s.count(); most.push(c.near + c.middle + c.far)
  }
  expect(Math.max(...most)).toBeLessThan(81 + 9 + 9 + 1 + 40); expect(Math.min(...most.slice(100))).toBeGreaterThan(81)
  // Ahead a square is a middle one, then a near one, then a middle one again. Never the same twice in a row.
  expect(w.twice).toBe(0); expect(w.loads.length).toBeLessThan(5000 * 10 / size * (9 * 2 + 3 * 1.5) + 200)
})
test('under the person first, then ahead, then the rest', () => {
  const s = new Stream(set), order: string[] = []; s.look(100.5, 100.5, 1, 0, 100)
  for (let i = 0; i < 9; i++) { const j = s.next(0)!; order.push(j.key); s.done(j.key, j.detail) }
  expect(order[0]).toBe('s100/100'); expect(order[1]).toBe('s101/100'); expect(order.slice(2, 4).sort()).toEqual(['s101/101', 's101/99']); expect(order[8]).toMatch(/^s99\//)
  expect(s.next(0)!.far).toBe(true)
})
test('to and fro on an edge loads nothing again', () => {
  const w = world(); settle(w, 100.5, 100.5); settle(w, 101.05, 100.5); w.loads.length = 0
  for (let i = 0; i < 200; i++) w.step(i % 2 ? 100.95 : 101.05, 100.5); expect(w.loads).toEqual([])
})
test('what is not needed any more goes, and its question is stopped', () => {
  const w = world(1000); w.step(100.5, 100.5); expect(w.way.length).toBe(8); const gone = w.step(200.5, 100.5); expect(gone.filter((g) => g.asked).length).toBeGreaterThan(5); expect(w.s.waiting()).toBe(8); expect(w.way.every((q) => q.job.far || q.job.x > 190)).toBe(true)
})
test('some questions are kept free for the squares next to the person', () => {
  const w = world(1000); for (let i = 0; i < 9; i++) { const s = w.s; s.look(100.5, 100.5); const j = s.next(1); if (j) s.done(j.key, j.detail) }
  w.step(100.5, 100.5); expect(w.s.waiting()).toBe(6); w.step(101.6, 100.5); expect(w.way.filter((q) => q.job.detail === 'near').length).toBe(2)
})
test('nobody answers: one question at a time, with longer and longer pauses, and kept land comes all the same', () => {
  const s = new Stream(set); s.look(100.5, 100.5); const all = Array.from({ length: 8 }, () => s.next(0)!); for (const j of all) s.failed(j.key, 'offline', 0); expect(s.offline()).toBe(true); expect(s.next(100)).toBeNull()
  const j = s.next(10_000)!; expect(j.key).toBe('s100/100'); expect(s.next(10_000)).toBeNull(); const old = s.next(10_000, (x) => x === 99)!; expect(old.x).toBe(99); s.done(old.key, old.detail); s.failed(j.key, 'offline', 10_000); expect(s.next(10_100)).toBeNull(); s.wake(); expect(s.next(10_100)).not.toBeNull(); s.heard(); expect(s.next(10_100)).not.toBeNull()
})
test('a square that cannot be made is tried again later and later, and does not stop the others', () => {
  const s = new Stream(set); s.look(100.5, 100.5); const times: number[] = []
  for (let now = 0; now < 200_000; now += 500) for (let j = s.next(now); j; j = s.next(now)) if (j.key === 's100/100') { times.push(now); s.failed(j.key, 'refused', now) } else s.done(j.key, j.detail)
  const gaps = times.slice(1).map((t, i) => t - times[i]); expect(gaps.slice(0, 5)).toEqual([2000, 4000, 8000, 16_000, 32_000]); expect(s.count()).toMatchObject({ near: 8, middle: 72 }); expect(s.round()[4].failed).toBe(true)
  const no = new Stream(set); no.look(100.5, 100.5); no.failed(no.next(0)!.key, 'never', 0); expect(no.next(1e9)!.key).not.toBe('s100/100')
})
test('better land is loaded once, also when it got better on its way', () => {
  const w = world(); settle(w, 100.5, 100.5); w.loads.length = 0; w.s.better(100, 100, 5); const j = w.s.next(1e6)!; expect(j.key).toBe('s100/100'); expect(w.s.shown(j.key)).toBe('near')
  w.s.better(100, 100, 6); w.s.done(j.key, 'near', 5, 1e6); expect(w.s.next(1e6)).toBeNull(); expect(w.s.next(1e6 + 3000)!.key).toBe('s100/100'); w.s.done(j.key, 'near', 6, 1e6); expect(w.s.next(2e6)).toBeNull(); w.s.better(100, 100, 6); expect(w.s.next(2e6)).toBeNull()
})
test('far land reaches as far as it should, on all sides', () => {
  const w = world(); settle(w, 100.5, 100.5); const has = (u: number, v: number) => w.s.shown(`f${Math.floor(u / FAR)}/${Math.floor(v / FAR)}`) === 'far'
  for (let a = 0; a < 6.28; a += 0.1) { expect(has(100.5 + 12.4 * Math.cos(a), 100.5 + 12.4 * Math.sin(a))).toBe(true); expect(has(100.5 + 25 * Math.cos(a), 100.5 + 25 * Math.sin(a))).toBe(false) }
})
