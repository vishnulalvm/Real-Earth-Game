/** Every sound of the page, made in code. Quiet and natural. Nothing is built before the first tap, and what is silent costs nothing. */
import { flow, glide, layer, NOISES, noises, openSpace, type Kit, type Layer } from './kit'
import { playCry, playHoof } from './cries'
import { createMotor, flies, hasHorn, placeIn, playHorn, reachOf, type Motor, type Place, type Vehicle } from './motors'
import { gust, hear, levels, nextCall, part01, passes, type Air, type Ear, type Heard, type Levels } from './plan'
import { playBird, playClick, playDeed, playGun, playLanded, playPart, playStep, playThunder, playWork, type Deed, type Ground, type Part, type Perch, type Work } from './shots'
import { village, voiceOf, whoCalls, type Caller, type Voice } from './voices'
export { flies, hasHorn }
export type { Air, Deed, Ground, Part, Vehicle, Voice, Work }

export type Scene = 'earth' | 'falling' | 'making' | 'ground'
/** What one drives or sits in. Without a `kind` it is the jeep. `slip`: 0..1, how much the wheels slide. */
export interface Jeep { on: boolean; speed: number; gas: number; ground: 'tar' | 'earth'; kind?: Vehicle; brakes?: boolean; slip?: number }
/** An animal near by. `pitch`: how much higher it sounds than others of its kind. `high`: metres, for how heavy its feet are. `legs`: 0, and one never hears them. */
export interface Animal { key: string; voice: Voice | null; x: number; y: number; z: number; speed: number; high: number; pitch: number; legs: number; /** It runs away from something. */ runs: boolean }
/** What somebody else drives near by, at so many metres a second. */
export interface Passing { key: number; kind: Vehicle; x: number; y: number; z: number; speed: number }
type Spot = { readonly x: number; readonly y: number; readonly z: number }
export interface Sound {
  /** Call it at every pointerdown and keydown. Only the first one does something, or one after the browser stopped the sound. */
  wake: () => void
  /** 0..1, for the settings. */
  volume: (v: number) => void
  scene: (name: Scene) => void
  part: (name: Part) => void
  step: (on: Ground, strength: number) => void
  /** Call it in every frame while somebody is on the ground. It copies the numbers and does little more. */
  air: (a: Air) => void
  /** At the moment it should be heard, as the sky calls it. */
  thunder: (metres: number) => void
  jeep: (j: Jeep) => void
  horn: (kind?: Vehicle) => void
  /** Where the ears are. In every frame, before what is around is told. */
  ear: (at: Spot, yaw: number) => void
  /** The animals near by, in every frame: it looks at them five times in a second. Who begins to call now, and for how many seconds: then its mouth can open. */
  animals: (list: readonly Animal[], hard?: boolean) => { key: string; seconds: number } | null
  /** One animal calls at once, because it was hit or attacks. For so many seconds: 0, one does not hear it. */
  cry: (voice: Voice | null, at: Spot, pitch?: number) => number
  /** What others drive near by, in every frame. */
  traffic: (list: readonly Passing[]) => void
  /** What the visitor does. `strength` 0..1. */
  does: (name: Deed, strength?: number, on?: Ground) => void
  /** A shot, so many metres away: 0 is in one's own hand. */
  gun: (metres: number, from?: Spot) => void
  click: () => void
  landed: () => void
  work: (name: Work) => void
  dispose: () => void
}
/** `context` and `random` are only for the checks: they let a sound be calculated without a loudspeaker. */
export interface SoundOptions { context?: BaseAudioContext; random?: () => number }

/** Straight for quiet sounds, and bent so that nothing, however much comes together, gets louder than half. */
function bend(): Float32Array<ArrayBuffer> { const c = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const x = (i - 512) / 512, a = Math.abs(x); c[i] = Math.sign(x) * (a < 0.25 ? a : 0.25 + 0.22 * Math.tanh((a - 0.25) / 0.22)) } return c }

interface Engine { kit: Kit; volume: AudioParam; hush: AudioParam; tone: Layer; rush: Layer; air: Record<Exclude<keyof Levels, 'birds'>, Layer>; wind: (blow: number, now: number) => void; motor: Motor; close: () => void }
function build(ctx: BaseAudioContext, random: () => number): Engine {
  const out = ctx.createGain(), low = ctx.createBiquadFilter(), limit = ctx.createWaveShaper(), volume = ctx.createGain(), hush = ctx.createGain(), far = ctx.createGain(), space = ctx.createConvolver()
  low.type = 'highpass'; low.frequency.value = 32; low.Q.value = 0.5; limit.curve = bend(); space.buffer = openSpace(ctx, random); far.gain.value = 0.8; volume.gain.value = 0; hush.gain.value = 1
  out.connect(low); far.connect(space); space.connect(low); low.connect(limit); limit.connect(volume); volume.connect(hush); hush.connect(ctx.destination)
  const kit: Kit = { ctx, out, far, random, noise: noises(ctx, random), bird: ctx.createPeriodicWave(new Float32Array(4), new Float32Array([0, 1, 0.09, 0.03])) }
  const note = (f: number, loud: number, to: AudioNode) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f; g.gain.value = loud; o.connect(g); g.connect(to); o.start(); return o }
  /** A very slow wave that moves `p` up and down by `by`. */
  const wave = (hertz: number, by: number, p: AudioParam) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = hertz; g.gain.value = by; o.connect(g); g.connect(p); o.start(); return o }
  let leafy: AudioParam | null = null, open: AudioParam | null = null
  return {
    kit, volume: volume.gain, hush: hush.gain,
    // D and A, very low, with pairs that are almost the same: they float. It breathes once in 12 seconds.
    tone: layer(kit, (to) => { const breath = ctx.createGain(); breath.gain.value = 0.7; breath.connect(to); return [note(73.42, 0.03, breath), note(73.55, 0.02, breath), note(110, 0.016, breath), note(146.7, 0.011, breath), note(146.98, 0.011, breath), note(220.1, 0.005, breath), wave(0.083, 0.3, breath.gain)] }),
    rush: layer(kit, (to) => { const a = flow(kit, 'pink', 1, [['bandpass', 380, 0.5], ['lowpass', 2400, 0.4]], to, 0.17), b = flow(kit, 'brown', 1, [['lowpass', 230]], to, 0.1), f = a.filters[0]!.frequency; f.setValueAtTime(380, ctx.currentTime); f.linearRampToValueAtTime(820, ctx.currentTime + 6); return [a.source, b.source, wave(0.21, 90, f)] }),
    air: {
      open: layer(kit, (to) => { const a = flow(kit, 'brown', 1, [['lowpass', 320, 0.5]], to, 0.2), b = flow(kit, 'pink', 0.8, [['bandpass', 480, 0.6]], to, 0.07); open = b.filters[0]!.frequency; return [a.source, b.source] }),
      leaves: layer(kit, (to) => { const a = flow(kit, 'pink', 1, [['bandpass', 2600, 0.45], ['lowpass', 5500, 0.4]], to, 0.24); leafy = a.filters[0]!.frequency; return [a.source] }),
      // The same drops twice, at two speeds: so they never come round in the same way.
      drops: layer(kit, (to) => [flow(kit, 'drops', 1, [['lowpass', 4200, 0.4]], to, 0.034).source, flow(kit, 'drops', 0.73, [['lowpass', 3000, 0.4]], to, 0.034).source]),
      patter: layer(kit, (to) => [flow(kit, 'pink', 1.1, [['highpass', 700, 0.4], ['lowpass', 5200, 0.4]], to, 0.19).source]),
      roar: layer(kit, (to) => [flow(kit, 'pink', 0.9, [['lowpass', 1500, 0.3]], to, 0.13).source]),
      stream: layer(kit, (to) => [flow(kit, 'bubbles', 1, [['lowpass', 1500, 0.4]], to, 0.032).source, flow(kit, 'bubbles', 0.71, [['lowpass', 1100, 0.4]], to, 0.032).source, flow(kit, 'pink', 1, [['bandpass', 620, 0.6]], to, 0.065).source]),
      insects: layer(kit, (to) => [flow(kit, 'insects', 1, [['lowpass', 5000, 0.4]], to, 0.023).source]),
    },
    wind(blow, now) { if (leafy) glide(leafy, 2100 + 1300 * blow, now, 1.5); if (open) glide(open, 380 + 260 * blow, now, 1.5) },
    motor: createMotor(kit, true),
    close() { hush.disconnect(); if (ctx instanceof AudioContext) void ctx.close().catch(() => {}) },
  }
}

/** A vehicle of somebody else, as long as it is heard. */
interface Passes { key: number; kind: Vehicle; place: Place; motor: Motor; speed: number; gas: number; y: number; far: number; away: number; gone: number }
/** So many vehicles of others are heard at the same time. */
const PASSING = 3
const OUT = ['open', 'leaves', 'drops', 'patter', 'roar', 'stream', 'insects'] as const
export function createSound({ context, random = Math.random }: SoundOptions = {}): Sound {
  let e: Engine | null = null, broken = false, loud = 1, scene: Scene | null = null, nextAir = 0, nextJeep = 0, nextBird = Infinity, nextFar = Infinity, nextLook = 0, nextPass = 0, looked = 0, quiet = 0, resting = 0, woke = -1e9, ready = 0
  const air: Required<Air> = { wind: 0, rain: 0, night: 0, trees: 0, warm: 0, water: 0, morning: 0, homes: 0 }, now: Levels = { open: 0, leaves: 0, drops: 0, patter: 0, roar: 0, stream: 0, insects: 0, birds: 0 }, perch: Perch = { kind: 'chips', pan: 0, far: 1, calls: 0 }
  const ear: Ear = { x: 0, y: 0, z: 0, yaw: 0 }, heard: Heard = { pan: 0, near: 0, dull: 0, far: 0 }, callers: (Caller & { of: Animal })[] = [], pool: (Caller & { of: Animal })[] = [], gaits = new Map<string, number>(), passing: Passes[] = []; let answer: { at: number; voice: Voice; not: string } | null = null
  const real = () => e && !context ? e.kit.ctx as AudioContext : null, hidden = () => typeof document !== 'undefined' && document.hidden
  /** A sound that fails must never stop the page. Just after the first tap the browser still needs a moment to start: what is asked for then waits. Later nothing may pile up. */
  const safely = (f: (e: Engine) => void) => { if (!e || (!context && e.kit.ctx.state !== 'running' && performance.now() - woke > 800)) return; try { f(e) } catch (x) { console.warn('sound', x) } }

  /** On the way down the noises are made, one at a time when the computer has a moment. All together at the landing would be a jerk of 50 ms. */
  function prepare(): void {
    if (context || !e || ready >= NOISES.length) return; const one = () => { const name = NOISES[ready++]; if (e && name) { e.kit.noise(name); prepare() } }
    if (typeof requestIdleCallback === 'function') requestIdleCallback(one, { timeout: 1500 }); else setTimeout(one, 120)
  }
  function setScene(): void {
    if (!e || !scene) return
    e.tone.level(scene === 'earth' ? 1 : scene === 'making' ? 0.4 : 0, scene === 'earth' ? 3 : 1.6); e.rush.level(scene === 'falling' ? 1 : 0, scene === 'falling' ? 1.6 : 1)
    if (scene !== 'ground') { for (const k of OUT) e.air[k].level(0, 1); e.motor.set(null); for (const p of passing) if (!p.gone) { p.motor.set(null); p.gone = e.kit.ctx.currentTime } answer = null; nextBird = nextFar = Infinity } nextAir = 0
    if (scene !== 'earth' && !ready) prepare()
  }
  /** Not in front: fade out, and then let the computer rest. */
  function look(): void {
    const ctx = real(); if (!ctx || !e) return; clearTimeout(resting)
    if (hidden()) { glide(e.hush, 0, ctx.currentTime, 0.3); resting = window.setTimeout(() => { if (hidden()) void ctx.suspend().catch(() => {}) }, 500) }
    else { void ctx.resume().catch(() => {}); glide(e.hush, 1, ctx.currentTime, 0.4) }
  }
  if (!context && typeof document !== 'undefined') document.addEventListener('visibilitychange', look)
  /** When each foot comes down, in shares of one round of all feet. */
  const WALKS = [0, 0.25, 0.5, 0.75], RUNS = [0, 0.13, 0.27, 0.42], TWO = [0, 0.5]
  function feet(k: Kit, a: Animal, dt: number, hard: boolean): void {
    const walk = 0.86 * Math.sqrt(a.high), q = a.speed / walk, per = a.speed / (a.high * (0.62 + 0.4 * Math.min(q, 1) + 0.33 * Math.max(0, q - 1))), from = gaits.get(a.key) ?? 0, h = hear(ear, a.x, a.y, a.z, 5 + 4 * a.high, heard); gaits.set(a.key, (from + per * dt) % 1)
    for (const foot of a.legs === 2 ? TWO : q > 2.2 ? RUNS : WALKS) for (let way = (foot - from + 1) % 1; way < per * dt; way++) playHoof(k, way / per, a.high, hard, 0.35 + 0.25 * q, h)
  }

  return {
    wake() {
      if (broken) return
      if (e) { const ctx = real(); if (ctx && ctx.state !== 'running' && !hidden()) { woke = performance.now(); void ctx.resume().catch(() => {}) } return }
      try {
        woke = performance.now()
        const ctx = context ?? new AudioContext({ latencyHint: 'balanced' }); e = build(ctx, random); if (!context) void (ctx as AudioContext).resume().catch(() => {})
        e.volume.setValueAtTime(0, ctx.currentTime); glide(e.volume, loud, ctx.currentTime, 0.4); setScene()
      } catch (x) { broken = true; e = null; console.warn('No sound on this computer.', x) }
    },
    // The ear hears differences the more, the quieter it is: so the square.
    volume(v) { loud = part01(v) ** 2; if (e) glide(e.volume, loud, e.kit.ctx.currentTime, 0.3) },
    scene(name) { if (name !== scene) { scene = name; setScene() } },
    part: (name) => safely((e) => playPart(e.kit, name)),
    step: (on, strength) => safely((e) => playStep(e.kit, on, strength)),
    air(a) {
      if (!e || scene !== 'ground') return
      const t = e.kit.ctx.currentTime; if (t < nextAir) return
      nextAir = t + 0.2; air.wind = part01(a.wind); air.rain = part01(a.rain); air.night = part01(a.night); air.trees = part01(a.trees); air.warm = part01(a.warm); air.water = part01(a.water); air.morning = part01(a.morning ?? 0.25); air.homes = part01(a.homes)
      const blow = gust(t); levels(air, blow, now); for (const k of OUT) e.air[k].level(now[k], 2.4); e.wind(blow, t)
      if (now.birds < 0.2) nextBird = Infinity; else if (nextBird === Infinity) nextBird = t + 0.5 + nextCall(now.birds, random) * 0.5
      if (t >= nextBird) { const more = perch.calls > 0; safely((e) => playBird(e.kit, air.warm, perch)); nextBird = t + (more ? 2.5 : 1) + nextCall(now.birds, random) }
      // From a village near by: a cock, a dog, crows.
      const homes = 3.4 * air.homes * (1 - air.rain) ** 2; if (homes < 0.2) nextFar = Infinity; else if (nextFar === Infinity) nextFar = t + 2 + nextCall(homes, random)
      if (t >= nextFar) { const who = village(air, random), far = 0.35 + 0.65 * random(); let long = 0; safely((e) => { const v = voiceOf(who); long = playCry(e.kit, v, v.say(random), 0.94 + 0.12 * random(), { pan: random() * 1.6 - 0.8, near: 0.26 - 0.17 * far, dull: 0.45 + 0.35 * far, far: 90 }) }); nextFar = t + long + (who === 'dog' && random() < 0.5 ? 1 + 2 * random() : 2 + nextCall(homes, random)) }
    },
    thunder: (metres) => safely((e) => playThunder(e.kit, metres)),
    jeep(j) {
      if (!e) return; const t = e.kit.ctx.currentTime; if (t < nextJeep) return; nextJeep = t + 0.08
      safely((e) => e.motor.set(j.on && scene === 'ground' ? { kind: j.kind ?? 'jeep', speed: part01(j.speed), gas: part01(j.gas), rough: j.ground === 'earth', brakes: !!j.brakes, slip: part01(j.slip) } : null))
    },
    ear(at, yaw) { ear.x = at.x; ear.y = at.y; ear.z = at.z; ear.yaw = yaw },
    animals(list, hard = false) {
      if (!e || scene !== 'ground') return null; const t = e.kit.ctx.currentTime; if (t < nextLook) return null
      const dt = Math.min(0.4, Math.max(t - looked, 0)); looked = t; nextLook = t + 0.2; callers.length = 0; let said: { key: string; seconds: number } | null = null
      for (const a of list) if (a.voice) { const c = (pool[callers.length] ??= { key: '', voice: a.voice, near: 0, runs: false, of: a }); c.key = a.key; c.voice = a.voice; c.of = a; c.runs = a.runs; c.near = hear(ear, a.x, a.y, a.z, a.voice.reach, heard).near; callers.push(c) }
      safely((e) => {
        if (t > quiet) {
          const due = answer && t >= answer.at ? answer : null, other = due && callers.filter((c) => c.voice === due.voice && c.key !== due.not && c.near > 0.05), c = other ? other[Math.floor(random() * other.length)] ?? null : answer ? null : whoCalls(callers, air.night, dt, random); if (due) answer = null
          if (c) {
            const a = c.of, v = c.voice.or && random() < 0.5 ? c.voice.or : c.voice, seconds = playCry(e.kit, v, v.say(random), a.pitch * (0.95 + 0.1 * random()), hear(ear, a.x, a.y + a.high * 0.9, a.z, v.reach, heard)); if (seconds > 0) { said = { key: c.key, seconds }; quiet = t + seconds + 0.5 }
            // Another one of its kind answers.
            if (!due && random() < 0.35) answer = { at: t + seconds + 0.6 + 1.6 * random(), voice: c.voice, not: c.key }
          }
        }
        // The feet of the two that are heard best. Until the next look, each step at its own moment.
        let one: Animal | null = null, two: Animal | null = null, far1 = 26, far2 = 26; for (const a of list) { if (!a.legs || a.high < 0.5 || a.speed < 0.25) continue; const d = Math.hypot(a.x - ear.x, a.y - ear.y, a.z - ear.z); if (d < far1) { two = one; far2 = far1; one = a; far1 = d } else if (d < far2) { two = a; far2 = d } }
        if (gaits.size > 24) gaits.clear(); for (const a of [one, two]) if (a) feet(e.kit, a, dt, hard)
      }); return said
    },
    cry(voice, at, pitch = 1) { let long = 0; if (voice && scene === 'ground') safely((e) => { long = playCry(e.kit, voice, voice.say(random), pitch * (0.95 + 0.1 * random()), hear(ear, at.x, at.y, at.z, voice.reach * 1.5, heard), 1.25); quiet = Math.max(quiet, e.kit.ctx.currentTime + long + 0.3) }); return long },
    traffic(list) {
      if (!e || (!list.length && !passing.length) || scene !== 'ground') return; const t = e.kit.ctx.currentTime; if (t < nextPass) return; const dt = Math.min(0.5, Math.max(0.02, t - (nextPass - 0.1))); nextPass = t + 0.1
      safely((e) => {
        const near = list.map((v) => ({ v, near: hear(ear, v.x, v.y, v.z, reachOf(v.kind), heard).near * (passing.some((p) => p.key === v.key && !p.gone) ? 1.3 : 1) })).filter((o) => o.near > 0.015).sort((a, b) => b.near - a.near).slice(0, PASSING)
        for (let i = passing.length - 1; i >= 0; i--) { const p = passing[i]!; if (!p.gone && !near.some(({ v }) => v.key === p.key && v.kind === p.kind)) { p.motor.set(null); p.gone = t } else if (p.gone && t - p.gone > 2.5) { p.place.free(); passing.splice(i, 1) } }
        for (const { v } of near) {
          hear(ear, v.x, v.y + 0.8, v.z, reachOf(v.kind), heard); let p = passing.find((o) => o.key === v.key && !o.gone); const speed = Math.abs(v.speed)
          if (!p) { const place = placeIn(e.kit); passing.push((p = { key: v.key, kind: v.kind, place, motor: createMotor(place.kit, false), speed, gas: 0, y: v.y, far: heard.far, away: 0, gone: 0 })) }
          // Nobody tells how much gas others give. One hears it from how they get faster, or higher.
          p.gas += (part01(0.2 * part01(speed / 8) * (v.kind === 'balloon' ? 0 : 1) + (speed - p.speed) / dt / 3 + (flies(v.kind) ? (v.y - p.y) / dt / 1.5 : 0)) - p.gas) * Math.min(1, dt * 2.5); p.away += ((heard.far - p.far) / dt - p.away) * Math.min(1, dt * 5); p.speed = speed; p.y = v.y; p.far = heard.far
          p.place.put(heard); p.motor.set({ kind: v.kind, speed: speed / 27, gas: p.gas, rough: false, brakes: false, slip: 0 }, heard.near, passes(p.away))
        }
      })
    },
    does: (name, strength = 0.5, on = 'earth') => safely((e) => playDeed(e.kit, name, strength, on)),
    horn: (kind = 'jeep') => safely((e) => playHorn(e.kit, kind)), gun: (metres, from) => safely((e) => playGun(e.kit, metres, from && hear(ear, from.x, from.y, from.z, 60, heard).pan)), click: () => safely((e) => playClick(e.kit)), landed: () => safely((e) => playLanded(e.kit)), work: (name) => safely((e) => playWork(e.kit, name)),
    dispose() { clearTimeout(resting); if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', look); try { e?.close() } catch { /* it is closed already */ } e = null; broken = true },
  }
}
