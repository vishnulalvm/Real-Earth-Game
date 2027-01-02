/** Animals, as sound: a throat that trembles, and a mouth that lets some of it through. And the feet of the heavy ones. */
import { brush, tone, type Kit } from './kit'
import { part01, type Heard } from './plan'
import type { Cry, Voice } from './voices'

const soon = (k: Kit) => k.ctx.currentTime + 0.02
/** One call. `high`: how much higher it is than others of its kind. Returns how many seconds it lasts. */
export function playCry(k: Kit, v: Voice, cries: Cry[], high: number, h: Heard, loud = 1): number {
  const { ctx } = k, end = Math.max(...cries.map((c) => c.at + c.length)); if (!(h.near > 0.012) || !(end > 0)) return 0
  const t = soon(k), all: AudioNode[] = [], gain = (value: number) => { const g = ctx.createGain(); g.gain.value = value; all.push(g); return g }, filter = (type: BiquadFilterType, f: number, q: number) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = Math.min(f, 9000); b.Q.value = q; all.push(b); return b }
  const o = ctx.createOscillator(), air = ctx.createBufferSource(), voiced = gain(0), breath = gain(0), mouth = gain(0), out = gain(0.5 * (v.loud ?? 1) * loud * h.near), dull = filter('lowpass', 9000 * 0.05 ** h.dull, 0.4), pan = ctx.createStereoPanner(), space = gain(0.18 + 0.5 * part01(h.far / 60))
  if (v.clear) o.setPeriodicWave(k.bird); else o.type = 'sawtooth'; air.buffer = k.noise('pink'); air.loop = true; pan.pan.value = h.pan; all.push(o, air, pan)
  // A large animal has a long throat too.
  const long = high ** 0.7; o.connect(voiced); air.connect(breath)
  // A clear voice is a tone already. A rough one becomes a voice only by the throat.
  if (v.clear) { const a = filter('lowpass', 6500, 0.3), b = filter('bandpass', v.throat[0] * long, 0.8); voiced.connect(a); a.connect(mouth); breath.connect(b); b.connect(mouth) }
  else { for (const [i, share] of [1, 0.62, 0.3].entries()) { const f = filter('bandpass', v.throat[i]! * long, 3.4 + i * 0.8), g = gain(share * 1.5); voiced.connect(f); breath.connect(f); f.connect(g); g.connect(mouth) } const chest = filter('lowpass', v.throat[0] * long * 0.8, 0.5), g = gain(0.34); voiced.connect(chest); chest.connect(g); g.connect(mouth) }
  const level = mouth.gain, p = o.frequency; level.setValueAtTime(0, t); let mean = 0
  for (const c of cries) {
    const a = t + c.at, z = a + c.length, mid = a + c.length * 0.42, up = Math.min(0.07, c.length * 0.22), down = Math.min(0.3, c.length * 0.45), air01 = part01(c.breath), top = c.loud * (v.clear ? 0.5 : 1); mean += (c.mid * high) / cries.length
    p.setValueAtTime(c.from * high, a); p.exponentialRampToValueAtTime(c.mid * high, mid); p.exponentialRampToValueAtTime(c.to * high, z)
    voiced.gain.setValueAtTime(1 - air01, a); breath.gain.setValueAtTime(3.2 * air01, a)
    level.setValueAtTime(0, a); level.linearRampToValueAtTime(top * 0.8, a + up); level.linearRampToValueAtTime(top, Math.max(mid, a + up + 0.001)); level.setValueAtTime(top, Math.max(mid + 0.001, z - down)); level.linearRampToValueAtTime(0, z)
  }
  if (v.shakes) {
    const w = ctx.createOscillator(), deep = gain(mean * v.shakes[1]), beat = gain(Math.min(0.38, v.shakes[1] * 4)), trembles = gain(0.8), from = mouth; w.frequency.value = v.shakes[0] * (0.94 + 0.12 * k.random()); all.push(w)
    w.connect(deep); deep.connect(p); w.connect(beat); beat.connect(trembles.gain); from.connect(trembles); trembles.connect(dull); w.start(t); w.stop(t + end + 0.05)
  } else mouth.connect(dull)
  dull.connect(out); out.connect(pan); pan.connect(k.out); pan.connect(space); space.connect(k.far)
  o.start(t); air.start(t, k.random() * 4); air.stop(t + end + 0.05); o.stop(t + end + 0.05); o.onended = () => { for (const n of all) n.disconnect() }
  return end
}

/** One foot of a heavy animal comes down, `wait` seconds from now. */
export function playHoof(k: Kit, wait: number, high: number, hard: boolean, strength: number, h: Heard): void {
  const loud = part01(high / 1.5) ** 1.3 * (0.4 + 0.6 * part01(strength)) * h.near * (0.44 + 0.22 * k.random()); if (loud < 0.012) return
  const t = soon(k) + Math.max(0, wait), deep = 210 / Math.max(0.7, Math.sqrt(high))
  brush(k, { t, noise: 'brown', type: 'lowpass', from: deep * (hard ? 1.5 : 1.1), to: deep * 0.45, peak: 0.85 * loud, attack: 0.006, release: 0.07 + 0.045 * high, pan: h.pan })
  // On a road one hears the hoof itself.
  if (hard && high < 2 && h.near > 0.3) tone(k, { t, from: 720 + 260 * k.random(), to: 520, peak: 0.06 * loud, attack: 0.002, release: 0.035, pan: h.pan, far: 0.2 })
}
