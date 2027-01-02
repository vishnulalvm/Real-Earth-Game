import { expect, test } from 'vitest'
import { NAMES } from '../src/animals/kinds'
import { VEHICLES } from '../src/sound/motors'
import { gearFor, gust, hear, KINDS, levels, nextCall, passes, sing, turns, whichBird, type Air, type Heard, type Levels } from '../src/sound/plan'
import { createSound, type Animal, type Deed, type Ground, type Part, type Passing, type Scene, type Vehicle, type Work } from '../src/sound/sound'
import { often, size, village, voiceFor, voiceOf, whoCalls, WHO, type Caller, type Who } from '../src/sound/voices'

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

test('one hears from which side something comes, and how far it is', () => {
  const ear = { x: 10, y: 2, z: 20, yaw: 0 }, at = (x: number, z: number, yaw = 0, reach = 15): Heard => ({ ...hear({ ...ear, yaw }, 10 + x, 2, 20 + z, reach, {} as Heard) })
  // North is -z, so east is on the right of who looks north, and on the left of who looks south.
  expect(at(9, 0).pan).toBeGreaterThan(0.6); expect(at(-9, 0).pan).toBeLessThan(-0.6); expect(at(9, 0, Math.PI).pan).toBeLessThan(-0.6); expect(Math.abs(at(0, -9).pan)).toBeLessThan(0.01); expect(at(0, 9).dull).toBeGreaterThan(at(0, -9).dull); expect(Math.abs(at(0.1, 0).pan)).toBeLessThan(0.1)
  let last = 2; for (let d = 0; d < 90; d += 3) { const h = at(0, -d); expect(h.near).toBeLessThanOrEqual(last); expect(h.near).toBeGreaterThanOrEqual(0); last = h.near } expect(at(0, 0).near).toBeCloseTo(1); expect(at(0, -15).near).toBeCloseTo(0.5, 1); expect(at(0, -76).near).toBe(0); expect(at(NaN, 0)).toMatchObject({ near: 0, pan: 0 })
  expect(passes(-20)).toBeGreaterThan(1); expect(passes(20)).toBeLessThan(1); expect(passes(0)).toBe(1); for (const v of [NaN, 1e9, -1e9]) { expect(passes(v)).toBeGreaterThan(0.85); expect(passes(v)).toBeLessThan(1.2) }
})
test('every animal of the map has a voice, and every voice is one that a loudspeaker can make', () => {
  for (const n of NAMES) expect(WHO, n).toContain(n)
  const r = chance(); for (const w of WHO) for (const v of [voiceOf(w), voiceOf(w).or]) if (v) { expect(v.loud, w).toBeGreaterThan(0); for (let i = 0; i < 30; i++) { let end = 0; const all = v.say(r); expect(all.length, w).toBeGreaterThan(0); for (const c of all) { expect(c.at, w).toBeGreaterThanOrEqual(end - 1e-9); expect(c.length, w).toBeGreaterThan(0.04); end = c.at + c.length; for (const f of [c.from, c.mid, c.to]) { expect(f, w).toBeGreaterThan(30); expect(f, w).toBeLessThan(5200) } for (const x of [c.loud, c.breath]) { expect(x, w).toBeGreaterThanOrEqual(0); expect(x, w).toBeLessThanOrEqual(1) } } expect(end, w).toBeLessThan(4.5) } }
})
test('what somebody made gets its voice from its name, or else from what it is like', () => {
  const walks = { way: 'walks' as const, hunts: false, high: 1 }, as = (name: string, is: Parameters<typeof voiceFor>[1] = walks) => { const v = voiceFor(name, is); return v && WHO.find((w) => voiceOf(w) === v) }
  const names: [string, Who | null][] = [['Red dog', 'dog'], ['Pit bull', 'dog'], ['German Shepherd', 'dog'], ['Tusker elephant', 'elephant'], ['Ant', null], ['Giraffe', null], ['T-Rex', 'dino'], ['Triceratops dinosaur', 'dino'], ['Small dragon', 'dino'], ['Dragonfly', 'bee'], ['Woolly mammoth', 'dino'], ['Kingfisher', 'bird'], ['Goldfish', null], ['Mongoose', 'mouse'], ['White goose', 'duck'], ['Peahen', 'peacock'], ['Mother hen', 'hen'], ['Rooster', 'rooster'], ['Bengal tiger', 'lion'], ['Sea lion', 'dog'], ['Cattle', 'cow'], ['Bull', 'cow'], ['Caterpillar', null], ['Persian cat', 'cat'], ['Spider monkey', 'monkey'], ['Indian gaur', 'buffalo'], ['Sheepdog', 'dog'], ['Reindeer', 'reindeer'], ['Unicorn', 'horse'], ['Crowned crane', 'deer']]
  for (const [name, who] of names) expect(as(name), name).toBe(who)
  expect(as('Chuk', { way: 'flies', hunts: false, high: 0.1 })).toBe('bird'); expect(as('Chuk', { way: 'flies', hunts: false, high: 1 })).toBe('eagle'); expect(as('Chuk', { ...walks, high: 4 })).toBe('dino'); expect(as('Chuk', { ...walks, hunts: true })).toBe('lion'); expect(as('', { ...walks, high: 0.1 })).toBe('mouse')
  const cow = voiceOf('cow'); expect(size(cow, 0.5)).toBeGreaterThan(1.3); expect(size(cow, 4)).toBeLessThan(0.7); expect(size(cow, cow.tall)).toBe(1); for (const h of [0, NaN, -1, 1e9]) { expect(size(cow, h)).toBeGreaterThanOrEqual(0.5); expect(size(cow, h)).toBeLessThanOrEqual(1.9) }
})
test('animals call now and then, not all at once, and owls and dogs at night', () => {
  const r = chance(), herd = (w: Who, n: number, near = 0.6, runs = false): Caller[] => Array.from({ length: n }, (_, i) => ({ key: `${w}${i}`, voice: voiceOf(w), near, runs })), count = (all: Caller[], night = 0, minutes = 12) => { let n = 0; for (let i = 0; i < minutes * 300; i++) if (whoCalls(all, night, 0.2, r)) n++; return n / minutes }
  const one = count(herd('cow', 1)); expect(one).toBeGreaterThan(0.4); expect(one).toBeLessThan(3); expect(count(herd('cow', 40))).toBeLessThan(11); expect(count([])).toBe(0); expect(count(herd('cow', 5, 0.01))).toBe(0)
  expect(often(herd('cow', 1, 0.6, true)[0]!, 0)).toBeGreaterThan(often(herd('cow', 1)[0]!, 0) * 4); expect(often(herd('owl', 1)[0]!, 1)).toBeGreaterThan(often(herd('owl', 1)[0]!, 0) * 3); expect(often(herd('hen', 1)[0]!, 1)).toBeLessThan(often(herd('hen', 1)[0]!, 0) / 10)
  const heard = (a: Parameters<typeof village>[0]) => { const n: Partial<Record<Who, number>> = {}; for (let i = 0; i < 400; i++) { const w = village(a, r); n[w] = (n[w] ?? 0) + 1 } return n }, dawn = heard({ night: 0, morning: 1, warm: 1, rain: 0 }), dark = heard({ night: 1, morning: 0, warm: 1, rain: 0 }); expect(dawn.rooster).toBeGreaterThan(dawn.dog!); expect(dark.rooster ?? 0).toBe(0); expect(dark.dog).toBe(400)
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
  for (const m of [0, NaN, 100, 3000, 1e9]) { s.thunder(m); s.gun(m); s.gun(m, { x: m, y: 0, z: 3 }) } for (const v of [...VEHICLES, undefined, 'plane' as Vehicle]) s.horn(v); s.click();
  for (const d of ['jump', 'land', 'splash', 'lie', 'lamp', 'take', 'put', 'bag', 'nonsense'] as Deed[]) for (const x of [0, 1, NaN, 99]) for (const g of ['tar', 'earth', 'grass', 'water', 'wood'] as Ground[]) s.does(d, x, g)
  s.landed(); s.volume(NaN); s.volume(0.5)
  for (let i = 0; i < 900; i++) { p.ctx.currentTime += 0.1; const x = i % 90 === 0 ? NaN : 0.5 + 0.5 * Math.sin(i / 60); s.air({ wind: x, rain: x > 0.8 ? x : 0, night: 1 - x, trees: x, warm: x, water: 1 - x }); s.jeep({ on: i % 400 < 300, speed: x, gas: 1 - x, ground: i % 7 ? 'earth' : 'tar', kind: VEHICLES[Math.floor(i / 50) % VEHICLES.length]!, brakes: i % 20 < 9, slip: x }) }
  s.scene('earth'); s.dispose(); s.wake(); s.click(); expect(warned).toEqual([])
})
test('what is called in every frame builds nothing new while nothing changes', () => {
  const p = pretend(), s = createSound({ context: p.context, random: chance() }), night = { ...DAY, night: 1 }; s.wake(); s.scene('ground'); s.air(night); const jeep = { on: true, speed: 0.4, gas: 0.2, ground: 'tar' as const }; s.jeep(jeep); const before = p.made.nodes
  for (let i = 0; i < 3000; i++) { p.ctx.currentTime += 1 / 60; s.air(night); s.jeep(jeep) } expect(p.made.nodes).toBe(before); expect(p.made.sources).toBeLessThan(12)
})
const beast = (who: Who, more: Partial<Animal> = {}): Animal => ({ key: who, voice: voiceOf(who), x: 4, y: 0, z: -4, speed: 0, high: voiceOf(who).tall, pitch: 1, legs: 4, runs: false, ...more })
test('every animal can call, near or far, and says so once for each call', () => {
  const p = pretend(), s = createSound({ context: p.context, random: chance() }); s.wake(); s.ear({ x: 0, y: 1.6, z: 0 }, 0); expect(s.animals([beast('cow')])).toBeNull(); s.scene('ground'); const calls: { key: string; seconds: number }[] = []
  for (const who of WHO) { calls.length = 0; const all = [beast(who, { runs: true }), beast(who, { key: 'far', x: 30 }), beast(who, { key: 'nowhere', x: NaN }), beast(who, { key: 'mute', voice: null })]; for (let i = 0; i < 6000; i++) { p.ctx.currentTime += 1 / 30; const c = s.animals(all); if (c) calls.push(c) } expect(calls.length, who).toBeGreaterThan(2); for (const c of calls) { expect(['mute', 'nowhere']).not.toContain(c.key); expect(c.seconds).toBeGreaterThan(0.04); expect(c.seconds).toBeLessThan(5) } }
  expect(warned).toEqual([])
})
test('one hears the feet of heavy animals, and not those of small ones or of one that stands', () => {
  const feet = (a: Partial<Animal>) => { const p = pretend(), s = createSound({ context: p.context, random: chance() }); s.wake(); s.scene('ground'); s.ear({ x: 0, y: 1.6, z: 0 }, 0); const before = p.made.sources; for (let i = 0; i < 600; i++) { p.ctx.currentTime += 1 / 60; s.animals([beast('horse', { voice: null, ...a })]) } return p.made.sources - before }
  const walks = feet({ speed: 1.1 }), gallops = feet({ speed: 6.5 }); expect(walks).toBeGreaterThan(15); expect(walks).toBeLessThan(45); expect(gallops).toBeGreaterThan(walks * 1.4); expect(feet({ speed: 0 })).toBe(0); expect(feet({ speed: 3, high: 0.27 })).toBe(0); expect(feet({ speed: 3, x: 90 })).toBe(0); expect(feet({ speed: 3, legs: 0 })).toBe(0); expect(feet({ speed: 1.1, legs: 2 })).toBeLessThan(walks * 0.7)
})
test('what others drive is heard from three at most, builds nothing new, and is cleared away afterwards', () => {
  const p = pretend(), s = createSound({ context: p.context, random: chance() }); s.wake(); s.scene('ground'); s.ear({ x: 0, y: 1.6, z: 0 }, 0); const cars: Passing[] = VEHICLES.map((kind, key) => ({ key, kind, x: 5 + key, y: 0, z: 0, speed: 9 })); s.traffic(cars); const before = p.made.sources; expect(before).toBeGreaterThan(2); /* two for each, and the turbine of the helicopter */ expect(before).toBeLessThanOrEqual(8)
  for (let i = 0; i < 600; i++) { p.ctx.currentTime += 1 / 60; s.traffic(cars) } expect(p.made.sources).toBe(before)
  // They come and go, and change their kind while one looks.
  for (let i = 0; i < 900; i++) { p.ctx.currentTime += 1 / 30; s.traffic(i % 200 < 120 ? cars.map((c) => ({ ...c, x: c.x + i, kind: VEHICLES[(c.key + Math.floor(i / 60)) % VEHICLES.length]!, speed: i % 50 ? 20 : NaN })) : []) } s.scene('earth'); s.traffic(cars); expect(warned).toEqual([])
})
test('a motor starts once, and a parked one is silent', () => {
  const p = pretend(), s = createSound({ context: p.context, random: chance() }), now = (j: object, seconds: number) => { for (let i = 0; i < seconds * 30; i++) { p.ctx.currentTime += 1 / 30; s.jeep({ on: true, speed: 0, gas: 0, ground: 'tar', ...j }) } return p.made.sources }; s.wake(); s.scene('ground'); expect(now({ on: false }, 2)).toBe(0)
  const started = now({ kind: 'car' }, 2); expect(started).toBeGreaterThan(1); expect(now({ kind: 'car' }, 5)).toBe(started); const left = now({ kind: 'car', on: false }, 2); expect(now({ kind: 'car', on: false }, 5)).toBe(left)
})
test('without any sound on the computer nothing happens, and nothing breaks', () => { const s = createSound(); s.wake(); s.scene('ground'); s.air(DAY); s.click(); s.ear({ x: 0, y: 0, z: 0 }, 0); expect(s.animals([beast('cow')])).toBeNull(); s.traffic([]); s.does('jump'); s.jeep({ on: true, speed: 1, gas: 1, ground: 'tar' }); s.volume(1); s.dispose() })
