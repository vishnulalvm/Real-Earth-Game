/** Every sound of the page, made in code. Quiet and natural. Nothing is built before the first tap, and what is silent costs nothing. */
import { flow, glide, layer, NOISES, noises, openSpace, type Kit, type Layer } from './kit'
import { gearFor, gust, levels, nextCall, part01, turns, type Air, type Levels } from './plan'
import { playBird, playClick, playGun, playHorn, playLanded, playPart, playStep, playThunder, playWork, type Ground, type Part, type Perch, type Work } from './shots'
export type { Air, Ground, Part, Work }

export type Scene = 'earth' | 'falling' | 'making' | 'ground'
/** `tone`: how high its engine sounds, 1 is the jeep. 0: it has none, only the wheels are heard. */
export interface Jeep { on: boolean; speed: number; gas: number; ground: 'tar' | 'earth'; tone?: number }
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
  horn: () => void
  /** A shot, so many metres away: 0 is in one's own hand. */
  gun: (metres: number) => void
  click: () => void
  landed: () => void
  work: (name: Work) => void
  dispose: () => void
}
/** `context` and `random` are only for the checks: they let a sound be calculated without a loudspeaker. */
export interface SoundOptions { context?: BaseAudioContext; random?: () => number }

/** Straight for quiet sounds, and bent so that nothing, however much comes together, gets louder than half. */
function bend(): Float32Array<ArrayBuffer> { const c = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const x = (i - 512) / 512, a = Math.abs(x); c[i] = Math.sign(x) * (a < 0.25 ? a : 0.25 + 0.22 * Math.tanh((a - 0.25) / 0.22)) } return c }

interface Engine { kit: Kit; volume: AudioParam; hush: AudioParam; tone: Layer; rush: Layer; air: Record<Exclude<keyof Levels, 'birds'>, Layer>; wind: (blow: number, now: number) => void; motor: Layer; tyres: Layer; drive: (rate: number, bright: number, rough: boolean, now: number) => void; close: () => void }
function build(ctx: BaseAudioContext, random: () => number): Engine {
  const out = ctx.createGain(), low = ctx.createBiquadFilter(), limit = ctx.createWaveShaper(), volume = ctx.createGain(), hush = ctx.createGain(), far = ctx.createGain(), space = ctx.createConvolver()
  low.type = 'highpass'; low.frequency.value = 32; low.Q.value = 0.5; limit.curve = bend(); space.buffer = openSpace(ctx, random); far.gain.value = 0.8; volume.gain.value = 0; hush.gain.value = 1
  out.connect(low); far.connect(space); space.connect(low); low.connect(limit); limit.connect(volume); volume.connect(hush); hush.connect(ctx.destination)
  const kit: Kit = { ctx, out, far, random, noise: noises(ctx, random), bird: ctx.createPeriodicWave(new Float32Array(4), new Float32Array([0, 1, 0.09, 0.03])) }
  const note = (f: number, loud: number, to: AudioNode) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f; g.gain.value = loud; o.connect(g); g.connect(to); o.start(); return o }
  /** A very slow wave that moves `p` up and down by `by`. */
  const wave = (hertz: number, by: number, p: AudioParam) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = hertz; g.gain.value = by; o.connect(g); g.connect(p); o.start(); return o }
  let leafy: AudioParam | null = null, open: AudioParam | null = null, motor: AudioBufferSourceNode | null = null, dark: AudioParam | null = null, tyre: AudioParam | null = null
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
    motor: layer(kit, (to) => { const a = flow(kit, 'engine', 1, [['lowpass', 700, 0.5]], to, 0.17); motor = a.source; dark = a.filters[0]!.frequency; return [a.source] }),
    tyres: layer(kit, (to) => { const a = flow(kit, 'pink', 0.9, [['bandpass', 650, 0.5]], to, 0.2); tyre = a.filters[0]!.frequency; return [a.source] }),
    drive(rate, bright, rough, now) { if (motor) glide(motor.playbackRate, rate, now, 0.6); if (dark) glide(dark, bright, now, 0.5); if (tyre) glide(tyre, rough ? 380 : 750, now, 0.6) },
    close() { hush.disconnect(); if (ctx instanceof AudioContext) void ctx.close().catch(() => {}) },
  }
}

const OUT = ['open', 'leaves', 'drops', 'patter', 'roar', 'stream', 'insects'] as const
export function createSound({ context, random = Math.random }: SoundOptions = {}): Sound {
  let e: Engine | null = null, broken = false, loud = 1, scene: Scene | null = null, nextAir = 0, nextJeep = 0, nextBird = Infinity, rate = 0, gear = 0, resting = 0, woke = -1e9, ready = 0
  const air: Required<Air> = { wind: 0, rain: 0, night: 0, trees: 0, warm: 0, water: 0, morning: 0 }, now: Levels = { open: 0, leaves: 0, drops: 0, patter: 0, roar: 0, stream: 0, insects: 0, birds: 0 }, perch: Perch = { kind: 'chips', pan: 0, far: 1, calls: 0 }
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
    if (scene !== 'ground') { for (const k of OUT) e.air[k].level(0, 1); e.motor.level(0, 0.8); e.tyres.level(0, 0.8); nextBird = Infinity } nextAir = 0
    if (scene !== 'earth' && !ready) prepare()
  }
  /** Not in front: fade out, and then let the computer rest. */
  function look(): void {
    const ctx = real(); if (!ctx || !e) return; clearTimeout(resting)
    if (hidden()) { glide(e.hush, 0, ctx.currentTime, 0.3); resting = window.setTimeout(() => { if (hidden()) void ctx.suspend().catch(() => {}) }, 500) }
    else { void ctx.resume().catch(() => {}); glide(e.hush, 1, ctx.currentTime, 0.4) }
  }
  if (!context && typeof document !== 'undefined') document.addEventListener('visibilitychange', look)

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
      nextAir = t + 0.2; air.wind = part01(a.wind); air.rain = part01(a.rain); air.night = part01(a.night); air.trees = part01(a.trees); air.warm = part01(a.warm); air.water = part01(a.water); air.morning = part01(a.morning ?? 0.25)
      const blow = gust(t); levels(air, blow, now); for (const k of OUT) e.air[k].level(now[k], 2.4); e.wind(blow, t)
      if (now.birds < 0.2) nextBird = Infinity; else if (nextBird === Infinity) nextBird = t + 0.5 + nextCall(now.birds, random) * 0.5
      if (t >= nextBird) { const more = perch.calls > 0; safely((e) => playBird(e.kit, air.warm, perch)); nextBird = t + (more ? 2.5 : 1) + nextCall(now.birds, random) }
    },
    thunder: (metres) => safely((e) => playThunder(e.kit, metres)),
    jeep(j) {
      if (!e) return; const t = e.kit.ctx.currentTime; if (t < nextJeep) return; nextJeep = t + 0.08
      const on = j.on && scene === 'ground', speed = part01(j.speed), gas = part01(j.gas), tone = Math.min(j.tone ?? 1, 2); if (!on && !e.motor.on && !e.tyres.on) return
      gear = gearFor(speed, gear); const want = turns(speed, gas, gear) * (tone || 1) * (1 + 0.018 * Math.sin(t * 2.3) + 0.012 * Math.sin(t * 5.1)); rate = Math.abs(want - rate) > 0.004 ? want : rate
      e.motor.level(on && tone ? (0.62 + 0.2 * speed + 0.18 * gas) * (tone > 1 ? 0.8 : 1) : 0, on ? 0.6 : 0.9); e.tyres.level(on && speed > 0.01 ? speed ** 1.2 * (j.ground === 'earth' ? 1 : 0.7) : 0, 0.6); e.drive(rate, (680 + 240 * speed + 380 * gas) * (tone || 1), j.ground === 'earth', t)
    },
    horn: () => safely((e) => playHorn(e.kit)), gun: (metres) => safely((e) => playGun(e.kit, metres)), click: () => safely((e) => playClick(e.kit)), landed: () => safely((e) => playLanded(e.kit)), work: (name) => safely((e) => playWork(e.kit, name)),
    dispose() { clearTimeout(resting); if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', look); try { e?.close() } catch { /* it is closed already */ } e = null; broken = true },
  }
}
