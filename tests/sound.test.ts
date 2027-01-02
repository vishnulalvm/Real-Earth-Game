import { expect, test } from 'vitest'
import { gearFor, gust, KINDS, levels, nextCall, sing, turns, whichBird, type Air, type Levels } from '../src/sound/plan'
import { createSound, type Ground, type Part, type Scene, type Work } from '../src/sound/sound'

const DAY: Air = { wind: 0.2, rain: 0, night: 0, trees: 0.7, warm: 0.9, water: 0, morning: 0 }
const at = (a: Partial<Air>): Levels => levels({ ...DAY, ...a }, 0.5, {} as Levels)
function chance(seed = 3) { return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 } }

test('birds by day, insects in warm nights', () => {
  expect(at({}).birds).toBeGreaterThan(4); expect(at({ morning: 1 }).birds).toBeGreaterThan(at({}).birds * 2); expect(at({ warm: 0 }).birds).toBeLessThan(at({}).birds / 3); expect(at({ rain: 0.8 }).birds).toBeLessThan(0.2); expect(at({ night: 1 }).birds).toBe(0)
  expect(at({}).insects).toBe(0); expect(at({ night: 1 }).insects).toBeGreaterThan(0.5); expect(at({ night: 1, warm: 0.1 }).insects).toBe(0); expect(at({ night: 1, rain: 1 }).insects).toBe(0)
})
test('rain: first drops, then a patter, then a roar. Leaves need trees', () => {
  const light = at({ rain: 0.1 }), heavy = at({ rain: 1 }); expect(light.drops).toBeGreaterThan(light.patter); expect(light.roar).toBe(0); expect(heavy.patter).toBeGreaterThan(heavy.drops); expect(heavy.roar).toBe(1); expect(at({}).drops + at({}).patter).toBe(0)
  expect(at({ wind: 1, trees: 0 }).leaves).toBe(0); expect(at({ wind: 1 }).leaves).toBeGreaterThan(at({ wind: 0.3 }).leaves); let last = -1; for (let r = 0; r <= 1; r += 0.05) { const p = at({ rain: r }).patter; expect(p).toBeGreaterThanOrEqual(last); last = p }
})
test('no number, however wrong, gets out of its limits', () => {
  for (const x of [NaN, -5, 1e9, Infinity]) for (const [k, v] of Object.entries(levels({ wind: x, rain: x, night: x, trees: x, warm: x, water: x, morning: x }, 1, {} as Levels))) { expect(v, k).toBeGreaterThanOrEqual(0); expect(v, k).toBeLessThanOrEqual(k === 'birds' ? 40 : 1) }
  for (let t = 0; t < 500; t += 0.7) { const g = gust(t); expect(g).toBeGreaterThanOrEqual(0); expect(g).toBeLessThanOrEqual(1) } expect(nextCall(0, Math.random)).toBe(Infinity); for (let i = 0; i < 200; i++) expect(nextCall(12, Math.random)).toBeGreaterThanOrEqual(0.7)
})
test('every bird sings in one line, not too high and not too long', () => {
  const r = chance(); for (const k of KINDS) for (let i = 0; i < 40; i++) { let end = 0; for (const n of sing(k, r)) { expect(n.at, k).toBeGreaterThanOrEqual(end - 1e-9); end = n.at + n.length; for (const f of [n.from, n.to]) { expect(f).toBeGreaterThan(350); expect(f).toBeLessThan(5000) } expect(n.loud).toBeLessThanOrEqual(1) } expect(end).toBeLessThan(8) }
  const heard = (warm: number) => { const s = new Set<string>(); for (let i = 0; i < 300; i++) s.add(whichBird(warm, r)); return s }; expect(heard(1).size).toBeGreaterThan(4); expect(heard(0).has('seesaw')).toBe(true)
})
test('the engine changes gear, does not hunt, and never screams', () => {
  let g = 0; const gears = new Set<number>(); for (let s = 0; s <= 1; s += 0.01) { g = gearFor(s, g); gears.add(g); const t = turns(s, 1, g); expect(t).toBeGreaterThanOrEqual(1); expect(t).toBeLessThanOrEqual(2.3) } expect([...gears]).toEqual([0, 1, 2, 3])
  const up = gearFor(0.39, 1); expect(up).toBe(2); expect(gearFor(0.36, up)).toBe(2); expect(gearFor(0.3, up)).toBe(1); expect(turns(0, 0, 0)).toBeCloseTo(1, 1)
})

/** A context that makes no sound, but refuses what a real one would refuse. */
function pretend() {
  const made = { nodes: 0, sources: 0 }, ok = (...x: number[]) => { for (const v of x) if (!Number.isFinite(v)) throw Error(`not a number: ${v}`) }
  const param = () => ({ value: 0, setValueAtTime: (v: number, t: number) => ok(v, t), linearRampToValueAtTime: (v: number, t: number) => ok(v, t), exponentialRampToValueAtTime: (v: number, t: number) => { ok(v, t); if (v <= 0) throw Error('zero') }, setTargetAtTime: (v: number, t: number, c: number) => { ok(v, t, c); if (c < 0) throw Error('time') } })
  const node = () => { made.nodes++; return { connect: () => {}, disconnect: () => {}, gain: param(), frequency: param(), Q: param(), pan: param(), playbackRate: param() } }
  const source = () => { made.sources++; let on = false; return { ...node(), setPeriodicWave: () => {}, start: (t = 0) => { ok(t); on = true }, stop: (t = 0) => { ok(t); if (!on) throw Error('not started') } } }
  const ctx = { currentTime: 0, sampleRate: 48000, state: 'suspended', destination: {}, createGain: node, createBiquadFilter: node, createStereoPanner: node, createConvolver: node, createWaveShaper: node, createOscillator: source, createBufferSource: source, createPeriodicWave: () => ({}), createBuffer: (c: number, n: number, rate: number) => { const x = Array.from({ length: c }, () => new Float32Array(n)); return { duration: n / rate, getChannelData: (i: number) => x[i]! } } }
  return { ctx, made, context: ctx as unknown as BaseAudioContext }
}
const warned: unknown[] = []; const warn = console.warn; console.warn = (...x: unknown[]) => { if (x[0] === 'sound') warned.push(x[1]); else warn(...x) }
test('every sound can be asked for, at any time, with any number', () => {
  const p = pretend(), s = createSound({ context: p.context, random: chance() }); s.scene('earth'); s.step('tar', 1); s.air(DAY); expect(p.made.nodes).toBe(0)
  s.wake()
  for (const n of ['earth', 'falling', 'making', 'ground'] as Scene[]) { p.ctx.currentTime += 1; s.scene(n) }
  for (const n of ['grid', 'heights', 'picture', 'water', 'roads', 'houses', 'plants', 'nonsense'] as Part[]) s.part(n)
  for (const g of ['tar', 'earth', 'grass', 'water', 'wood'] as Ground[]) for (const x of [0, 1, NaN, 99]) s.step(g, x)
  for (const n of ['dig', 'sow', 'water', 'cut', 'load', 'coins'] as Work[]) s.work(n)
  for (const m of [0, NaN, 100, 3000, 1e9]) { s.thunder(m); s.gun(m) } s.horn(); s.click(); s.landed(); s.volume(NaN); s.volume(0.5)
  for (let i = 0; i < 900; i++) { p.ctx.currentTime += 0.1; const x = i % 90 === 0 ? NaN : 0.5 + 0.5 * Math.sin(i / 60); s.air({ wind: x, rain: x > 0.8 ? x : 0, night: 1 - x, trees: x, warm: x, water: 1 - x }); s.jeep({ on: i % 400 < 300, speed: x, gas: 1 - x, ground: 'earth' }) }
  s.scene('earth'); s.dispose(); s.wake(); s.click(); expect(warned).toEqual([])
})
test('what is called in every frame builds nothing new while nothing changes', () => {
  const p = pretend(), s = createSound({ context: p.context, random: chance() }), night = { ...DAY, night: 1 }; s.wake(); s.scene('ground'); s.air(night); const jeep = { on: true, speed: 0.4, gas: 0.2, ground: 'tar' as const }; s.jeep(jeep); const before = p.made.nodes
  for (let i = 0; i < 3000; i++) { p.ctx.currentTime += 1 / 60; s.air(night); s.jeep(jeep) } expect(p.made.nodes).toBe(before); expect(p.made.sources).toBeLessThan(12)
})
test('without any sound on the computer nothing happens, and nothing breaks', () => { const s = createSound(); s.wake(); s.scene('ground'); s.air(DAY); s.click(); s.jeep({ on: true, speed: 1, gas: 1, ground: 'tar' }); s.volume(1); s.dispose() })
