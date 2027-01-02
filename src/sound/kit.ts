/** The few tools all sounds are made with: noise that is made once, soft beginnings and ends, and layers that cost nothing while they are silent. */
/** What a motor sounds like, as a round of its strokes. 'ticks' is the free wheel of a bicycle. */
export type Turning = 'engine' | 'single' | 'buzz' | 'smooth' | 'heavy' | 'outboard' | 'rotor' | 'ticks'
export type Noise = 'white' | 'pink' | 'brown' | 'drops' | 'bubbles' | 'insects' | Turning
export interface Kit { ctx: BaseAudioContext; /** Where sound goes. */ out: AudioNode; /** The same, but heard from the open space around. */ far: AudioNode; random: () => number; noise: (name: Noise) => AudioBuffer; bird: PeriodicWave }
type Fill = (n: number, rate: number, r: () => number) => [Float32Array, Float32Array]

/** Noise that goes round without a seam: its end is melted into its beginning. */
const round = (make: (r: () => number) => () => number): Fill => (n, rate, r) => {
  const side = () => { const next = make(r), f = Math.floor(rate * 0.2), x = new Float32Array(n + f); for (let i = 0; i < x.length; i++) x[i] = next(); for (let i = 0; i < f; i++) x[i] = x[i]! * Math.sqrt(i / f) + x[n + i]! * Math.sqrt(1 - i / f); return x.subarray(0, n) as Float32Array }
  return [side(), side()]
}
/** Many small rings of a bell, water or an insect, laid over each other. What runs over the end goes on at the beginning. */
function ring(to: Float32Array[], rate: number, at: number, seconds: number, loud: number, pan: number, wave: (t: number) => number): void {
  const n = to[0]!.length, from = Math.floor(at * rate), len = Math.floor(seconds * rate), l = loud * Math.cos((pan + 1) * Math.PI / 4), r = loud * Math.sin((pan + 1) * Math.PI / 4)
  for (let i = 0; i < len; i++) { const v = wave(i / rate), k = (from + i) % n; to[0]![k]! += v * l; to[1]![k]! += v * r }
}
const TAU = Math.PI * 2
const rings = (fill: (to: Float32Array[], rate: number, seconds: number, r: () => number) => void): Fill => (n, rate, r) => { const to: [Float32Array, Float32Array] = [new Float32Array(n), new Float32Array(n)]; fill(to, rate, n / rate, r); return to }

/** `beats`: strokes in a second while it idles. `own`: the cylinders are not quite the same, and the round is long, so that the ear finds no loop. `rings`: what one stroke is made of, each with its hertz, its seconds and how loud it is. `hiss`: the breath after it: how loud, seconds, how bright. */
interface Motor { beats: number; strokes: number; own: number[]; rings: [hertz: number, seconds: number, loud: number][]; hiss: [loud: number, seconds: number, bright: number] }
const motor = ({ beats, strokes, own, rings: parts, hiss: [much, fades, bright] }: Motor) => ({ seconds: strokes / beats, rate: 24000, fill: rings((to, rate, _s, r) => {
  const long = Math.max(...parts.map((p) => p[1])) * 5, up = Math.min(0.004, long / 20)
  for (let i = 0; i < strokes; i++) { const k = own[i % own.length]! * (0.94 + r() * 0.12), at = i / beats + r() * 0.0012, pan = i % 2 ? 0.12 : -0.12; let low = 0
    // A fading wave, each point out of the two before it. So no sine has to be asked for.
    for (const [hertz, seconds, loud] of parts) { const w = TAU * hertz / rate, fade = Math.exp(-1 / (seconds * rate)), a = 2 * fade * Math.cos(w), b = -fade * fade; let last = -Math.sin(w) / fade, now = 0; ring(to, rate, at, long, k * loud, pan, (t) => { const v = now; now = a * now + b * last; last = v; return v * Math.min(1, t / up) }) }
    ring(to, rate, at + up, fades * 7, much * k, -pan, (t) => { low += (r() * 2 - 1 - low) * bright; return low * Math.min(1, t / 0.002) * Math.exp(-t / fades) }) }
}) })

const MADE: Record<Noise, { seconds: number; rate: number; fill: Fill }> = {
  white: { seconds: 3, rate: 32000, fill: round((r) => () => r() * 2 - 1) },
  pink: { seconds: 5, rate: 32000, fill: round((r) => { let a = 0, b = 0, c = 0; return () => { const w = r() * 2 - 1; a = 0.99765 * a + w * 0.099046; b = 0.963 * b + w * 0.2965164; c = 0.57 * c + w * 1.0526913; return a + b + c + w * 0.1848 } }) },
  brown: { seconds: 7, rate: 16000, fill: round((r) => { let y = 0; return () => { y = y * 0.985 + (r() * 2 - 1); return y } }) },
  drops: { seconds: 5, rate: 32000, fill: rings((to, rate, s, r) => { for (let i = 0; i < s * 60; i++) { const f = 900 * 4.5 ** r(), d = 0.002 + r() * 0.006; ring(to, rate, r() * s, d * 7, 0.3 + 0.7 * r() ** 3, r() * 1.8 - 0.9, (t) => Math.sin(TAU * f * t) * Math.exp(-t / d)) } }) },
  // A drop that falls into water sings a little upwards.
  bubbles: { seconds: 6, rate: 24000, fill: rings((to, rate, s, r) => { for (let i = 0; i < s * 17; i++) { const f = 330 * 3.4 ** r(), up = 0.8 + r() * 3, d = 0.012 + r() * 0.03; ring(to, rate, r() * s, d * 7, 0.3 + 0.5 * r() ** 2, r() * 1.4 - 0.7, (t) => Math.sin(TAU * f * (t + up * t * t)) * Math.min(1, t / 0.003) * Math.exp(-t / d)) } }) },
  insects: { seconds: 8, rate: 24000, fill: rings((to, rate, s, r) => {
    for (let c = 0; c < 14; c++) { const f = 3300 + r() * 900, n = Math.round(s * (0.9 + r() * 1.3)), loud = 0.35 + 0.25 * r(), pan = r() * 1.8 - 0.9, first = r() * s, pulses = 2 + Math.floor(r() * 3); for (let i = 0; i < n; i++) for (let p = 0; p < pulses; p++) ring(to, rate, first + (i + r() * 0.05) * s / n + p * 0.031, 0.024, loud, pan, (t) => Math.sin(TAU * f * t) * Math.sin(Math.PI * t / 0.024) ** 2) }
    // one that never stops, far away: 25 beats a second, a whole number of times in the round
    ring(to, rate, 0, s, 0.1, 0.4, (t) => Math.sin(TAU * 2750 * t) * (0.6 + 0.4 * Math.sin(TAU * 25 * t))); ring(to, rate, 0, s, 0.08, -0.6, (t) => Math.sin(TAU * 3125 * t) * (0.6 + 0.4 * Math.sin(TAU * 19 * t)))
  }) },
  // Four cylinders of an old diesel: 24 beats a second is idling.
  engine: motor({ beats: 24, strokes: 32, own: [1, 0.8, 0.94, 0.86], rings: [[52, 0.032, 1], [97, 0.022, 0.95], [188, 0.014, 0.8], [331, 0.009, 0.3]], hiss: [1.1, 0.007, 0.3] }),
  // One large cylinder of a motorbike: single thumps.
  single: motor({ beats: 13, strokes: 18, own: [1, 0.93, 0.97], rings: [[62, 0.036, 1], [128, 0.026, 0.95], [255, 0.015, 0.7], [510, 0.008, 0.4], [940, 0.004, 0.16]], hiss: [0.9, 0.009, 0.4] }),
  // The little motor of an auto: thin, and it rattles.
  buzz: motor({ beats: 21, strokes: 30, own: [1, 0.68, 0.9, 0.78, 0.95], rings: [[108, 0.016, 0.7], [236, 0.012, 1], [470, 0.008, 0.75], [930, 0.005, 0.4]], hiss: [1.3, 0.005, 0.6] }),
  // A car of today: the strokes melt into a hum.
  smooth: motor({ beats: 26, strokes: 36, own: [1, 0.94, 0.98, 0.91], rings: [[54, 0.045, 0.9], [110, 0.036, 0.8], [218, 0.022, 0.45], [430, 0.01, 0.16]], hiss: [0.5, 0.012, 0.25] }),
  // Six large cylinders of a truck or a bus: deep, with a hard knock on top.
  heavy: motor({ beats: 25, strokes: 36, own: [1, 0.84, 0.95, 0.8, 0.98, 0.88], rings: [[38, 0.05, 1], [77, 0.036, 0.9], [152, 0.02, 0.62], [430, 0.006, 0.42], [1180, 0.003, 0.22]], hiss: [0.9, 0.005, 0.5] }),
  // It breathes out under the water.
  outboard: motor({ beats: 23, strokes: 30, own: [1, 0.76, 0.9], rings: [[84, 0.028, 1], [172, 0.02, 0.8], [350, 0.011, 0.5]], hiss: [1.6, 0.018, 0.25] }),
  // The two blades of a helicopter beat the air: one feels it more than one hears it, and after each beat it swishes.
  rotor: motor({ beats: 11, strokes: 16, own: [1, 0.9], rings: [[34, 0.045, 0.8], [66, 0.032, 1], [124, 0.02, 0.8], [246, 0.014, 0.7], [520, 0.008, 0.5]], hiss: [3.2, 0.022, 0.5] }),
  ticks: motor({ beats: 11, strokes: 14, own: [1, 0.8, 0.92], rings: [[3100, 0.0016, 1], [4700, 0.001, 0.5]], hiss: [0.8, 0.0012, 0.9] }),
}
/** In the order in which a visitor needs them. */
export const NOISES: Noise[] = ['pink', 'brown', 'white', 'bubbles', 'drops', 'insects', 'engine', 'single', 'smooth', 'heavy', 'buzz', 'ticks', 'outboard', 'rotor']
/** Each one is made when it is needed for the first time, all equally loud. */
export function noises(ctx: BaseAudioContext, random: () => number): (name: Noise) => AudioBuffer {
  const have = new Map<Noise, AudioBuffer>()
  return (name) => {
    const old = have.get(name); if (old) return old
    const { seconds, rate, fill } = MADE[name], n = Math.round(seconds * rate), b = ctx.createBuffer(2, n, rate), sides = fill(n, rate, random)
    let sum = 0, mean = [0, 0]; sides.forEach((x, c) => { for (const v of x) mean[c]! += v / n; for (const v of x) sum += (v - mean[c]!) ** 2 }); const k = 0.2 / Math.sqrt(sum / (2 * n))
    sides.forEach((x, c) => { const to = b.getChannelData(c), m = mean[c]!; for (let i = 0; i < n; i++) to[i] = (x[i]! - m) * k }); have.set(name, b); return b
  }
}
/** The answer of open land with trees: short, soft, darker towards the end. */
export function openSpace(ctx: BaseAudioContext, random: () => number): AudioBuffer {
  const n = Math.floor(ctx.sampleRate * 1.3), b = ctx.createBuffer(2, n, ctx.sampleRate)
  for (let c = 0; c < 2; c++) { const x = b.getChannelData(c); let y = 0; for (let i = 0; i < n; i++) { const t = i / n; y += (random() * 2 - 1 - y) * (0.5 - 0.42 * t); x[i] = y * Math.min(1, i / 900) * Math.exp(-4.5 * t) * (1 - t) } } return b
}

/** Goes to a new value within about `seconds`, from wherever it is. */
export const glide = (p: AudioParam, to: number, now: number, seconds: number): void => { p.setTargetAtTime(to, now, Math.max(0.004, seconds / 3)) }
/** Up, stay, and down to nothing. Returns the end. */
export function swell(p: AudioParam, t: number, peak: number, attack: number, hold: number, release: number): number {
  const top = Math.max(1e-5, peak), end = t + attack + hold + release
  p.setValueAtTime(0, t); p.linearRampToValueAtTime(top, t + attack); if (hold > 0) p.setValueAtTime(top, t + attack + hold); p.exponentialRampToValueAtTime(top * 0.002, end); p.linearRampToValueAtTime(0, end + 0.012); return end + 0.012
}
interface Shot { t: number; peak: number; attack?: number; hold?: number; release?: number; pan?: number; panTo?: number; /** 0..1: how much of it comes back from the open space. */ far?: number; from: number; to?: number }
function send(k: Kit, last: AudioNode, s: Shot, source: AudioScheduledSourceNode, end: number, more: AudioNode[]): void {
  const pan = k.ctx.createStereoPanner(), all: AudioNode[] = [source, last, pan, ...more]; pan.pan.setValueAtTime(Math.max(-1, Math.min(1, s.pan ?? 0)), s.t); if (s.panTo !== undefined) pan.pan.linearRampToValueAtTime(s.panTo, end)
  last.connect(pan); pan.connect(k.out); if (s.far) { const g = k.ctx.createGain(); g.gain.value = s.far; pan.connect(g); g.connect(k.far); all.push(g) }
  source.stop(end + 0.01); source.onended = () => { for (const n of all) n.disconnect() }
}
/** One soft tone. */
export function tone(k: Kit, s: Shot & { type?: OscillatorType }): void {
  const o = k.ctx.createOscillator(), g = k.ctx.createGain(); g.gain.value = 0; o.type = s.type ?? 'sine'
  const end = swell(g.gain, s.t, s.peak, s.attack ?? 0.008, s.hold ?? 0, s.release ?? 0.2); o.frequency.setValueAtTime(s.from, s.t); if (s.to) o.frequency.exponentialRampToValueAtTime(s.to, end)
  o.connect(g); o.start(s.t); send(k, g, s, o, end, [])
}
/** One stroke of noise through a filter. `grains`: it crackles instead of flowing. */
export function brush(k: Kit, s: Shot & { noise: Noise; type?: BiquadFilterType; q?: number; rate?: number; grains?: number }): void {
  const b = k.ctx.createBufferSource(), f = k.ctx.createBiquadFilter(), g = k.ctx.createGain(), more: AudioNode[] = [f]; let last: AudioNode = g; g.gain.value = 0
  b.buffer = k.noise(s.noise); b.loop = true; b.playbackRate.value = s.rate ?? 0.9 + k.random() * 0.2; f.type = s.type ?? 'bandpass'; f.Q.value = s.q ?? 0.7
  const end = swell(g.gain, s.t, s.peak, s.attack ?? 0.01, s.hold ?? 0, s.release ?? 0.15); f.frequency.setValueAtTime(s.from, s.t); if (s.to) f.frequency.exponentialRampToValueAtTime(s.to, end)
  b.connect(f); f.connect(g)
  if (s.grains) { const c = k.ctx.createGain(), n = s.grains; c.gain.setValueAtTime(0.3, s.t); for (let i = 1; i <= n; i++) c.gain.linearRampToValueAtTime(i % 2 ? 0.35 + 0.65 * k.random() : 0.08 + 0.2 * k.random(), s.t + (end - s.t) * (i - 0.3 + 0.6 * (k.random() - 0.5)) / n); g.connect(c); more.push(g); last = c }
  b.start(s.t, k.random() * b.buffer.duration * 0.9); send(k, last, s, b, end, more)
}

export interface Layer { level: (to: number, seconds: number) => void; readonly on: boolean }
/** A sound that goes on. It is built when it is wanted and thrown away when it has faded out, so silence costs nothing. */
export function layer(k: Kit, build: (to: AudioNode) => AudioScheduledSourceNode[]): Layer {
  let gain: GainNode | null = null, sources: AudioScheduledSourceNode[] = [], was = 0
  return {
    get on() { return gain !== null },
    level(to, seconds) {
      const now = k.ctx.currentTime, want = to > 0.002 ? to : 0
      if (!gain) { if (!want) return; gain = k.ctx.createGain(); gain.gain.value = 0; gain.gain.setValueAtTime(0, now); sources = build(gain); gain.connect(k.out); was = 0 }
      if (want === was || (want && Math.abs(want - was) < was * 0.015)) return
      glide(gain.gain, want, now, seconds); was = want
      if (!want) { const g = gain; sources.forEach((s, i) => { s.stop(now + seconds * 2.6); if (!i) s.onended = () => g.disconnect() }); gain = null; sources = [] }
    },
  }
}
/** Noise that runs on, through filters, into `to`. */
export function flow(k: Kit, name: Noise, rate: number, filters: [BiquadFilterType, number, number?][], to: AudioNode, loud = 1): { source: AudioBufferSourceNode; filters: BiquadFilterNode[] } {
  const source = k.ctx.createBufferSource(), g = k.ctx.createGain(); source.buffer = k.noise(name); source.loop = true; source.playbackRate.value = rate; g.gain.value = loud
  let last: AudioNode = source; const made = filters.map(([type, f, q]) => { const b = k.ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q ?? 0.6; last.connect(b); last = b; return b })
  last.connect(g); g.connect(to); source.start(k.ctx.currentTime, k.random() * source.buffer.duration * 0.9); return { source, filters: made }
}
