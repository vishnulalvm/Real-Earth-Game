/** All sounds that begin and end by themselves. One family of notes for all of them (D, F sharp, A, B), so that together they are one piece. */
import { brush, tone, type Kit } from './kit'
import { part01, sing, whichBird, type Bird } from './plan'

export type Part = 'grid' | 'heights' | 'picture' | 'water' | 'roads' | 'houses' | 'plants'
export type Ground = 'tar' | 'earth' | 'grass' | 'water' | 'wood'
export type Work = 'dig' | 'sow' | 'water' | 'cut' | 'load' | 'coins'
const D3 = 146.83, F3 = 185, A3 = 220, B3 = 246.94, D4 = 293.66, F4 = 369.99, A4 = 440, B4 = 493.88, D5 = 587.33, F5 = 739.99, A5 = 880
const soon = (k: Kit) => k.ctx.currentTime + 0.02
const about = (k: Kit, x: number, by = 0.15) => x * (1 + (k.random() * 2 - 1) * by)

const PARTS: Record<Part, (k: Kit, t: number) => void> = {
  grid(k, t) { const notes = [D5, A4, B4, F5, D5, A5, B4, D5, F5, A4]; let at = t; notes.forEach((f, i) => { tone(k, { t: at, from: f * 2, to: f * 1.96, peak: 0.032 * (1 - i * 0.05), attack: 0.004, release: 0.07, pan: -0.6 + i * 0.13, far: 0.5 }); at += 0.13 + 0.02 * Math.sin(i * 1.7) }) },
  heights(k, t) { for (const [f, to, p, w] of [[D3 / 2, D3, 0.075, 0], [A3 / 2, A3, 0.05, 0.12], [F3, F4, 0.026, 0.3]] as const) tone(k, { t: t + w, from: f, to, peak: p, attack: 1, hold: 0.3, release: 1.3, far: 0.3 }); brush(k, { t, noise: 'brown', type: 'lowpass', from: 120, to: 420, peak: 0.07, attack: 1, release: 1.4 }) },
  picture(k, t) { brush(k, { t, noise: 'pink', from: 500, to: 2400, q: 0.6, peak: 0.075, attack: 0.9, hold: 0.2, release: 1.4, pan: -0.5, panTo: 0.5, far: 0.4 }); [D4, F4, A4].forEach((f, i) => tone(k, { t: t + 0.25 + i * 0.18, from: f, peak: 0.017, attack: 0.6, release: 1.5, pan: i * 0.4 - 0.4, far: 0.6 })) },
  water(k, t) { const notes = [D5, F5, A5, B4, D5 * 2, A4, F5, A5, D5, B4, F5]; let at = t; for (const f of notes) { tone(k, { t: at, from: about(k, f, 0.01), to: f * 1.16, peak: 0.012 + 0.022 * k.random(), attack: 0.006, release: 0.1 + 0.08 * k.random(), pan: k.random() - 0.5, far: 0.5 }); at += 0.07 + 0.16 * k.random() } brush(k, { t, noise: 'bubbles', type: 'lowpass', from: 1600, peak: 0.05, attack: 0.4, hold: 0.7, release: 0.9, far: 0.2 }) },
  roads(k, t) { brush(k, { t, noise: 'pink', from: 900, to: 1500, q: 1.1, peak: 0.12, attack: 0.35, hold: 0.35, release: 0.7, pan: -0.8, panTo: 0.8, far: 0.3 }); tone(k, { t: t + 0.05, from: A3, peak: 0.03, attack: 0.4, hold: 0.2, release: 1, pan: -0.4, panTo: 0.4, far: 0.4 }) },
  houses(k, t) { const notes = [D4, A3, F4, B3, D4, A4, F3 * 2]; let at = t; for (const f of notes) { knock(k, at, f, 0.05 * (0.7 + 0.5 * k.random()), k.random() * 1.2 - 0.6); at += 0.12 + 0.11 * k.random() } },
  plants(k, t) { brush(k, { t, noise: 'white', type: 'bandpass', from: 2300, to: 3600, q: 0.6, peak: 0.055, attack: 0.5, hold: 0.4, release: 1.1, grains: 26, pan: 0.5, panTo: -0.4, far: 0.3 }); [A4, D5, F5].forEach((f, i) => tone(k, { t: t + 0.3 + i * 0.22, from: f, peak: 0.011, attack: 0.5, release: 1.3, pan: 0.4 - i * 0.4, far: 0.7 })) },
}
export const playPart = (k: Kit, name: Part): void => PARTS[name]?.(k, soon(k))
/** A soft tap on wood: a short tone that sinks a little, and the touch itself. */
function knock(k: Kit, t: number, f: number, peak: number, pan: number): void { tone(k, { t, from: f * 1.05, to: f * 0.98, peak, attack: 0.004, release: 0.11, pan, far: 0.4 }); tone(k, { t, from: f * 2.76, peak: peak * 0.22, attack: 0.003, release: 0.035, pan }); brush(k, { t, noise: 'pink', from: 900, q: 0.8, peak: peak * 1.1, attack: 0.003, release: 0.03, pan }) }

let foot = 1
export function playStep(k: Kit, on: Ground, strength: number): void {
  const s = 0.35 + 0.65 * part01(strength), t = soon(k), v = s * about(k, 1, 0.22), pan = (foot = -foot) * 0.1 + (k.random() - 0.5) * 0.06, r = 0.88 + k.random() * 0.24
  const heel = (f: number, peak: number, release = 0.07) => brush(k, { t, noise: 'brown', type: 'lowpass', from: f * r * (0.8 + 0.3 * s), to: f * 0.5, peak: peak * v, attack: 0.006, release, pan })
  // The foot comes down first, and rolls over the ground a moment later.
  const sole = t + about(k, 0.055, 0.3)
  if (on === 'tar') { heel(420, 0.42); brush(k, { t: sole, noise: 'pink', from: 1500 * r, to: 950, q: 0.8, peak: 0.26 * v, attack: 0.012, release: 0.07, pan }) }
  else if (on === 'earth') { heel(300, 0.4, 0.09); brush(k, { t: sole - 0.02, noise: 'pink', from: 1000 * r, to: 700, q: 0.7, peak: 0.42 * v, attack: 0.015, release: 0.12, grains: 9, pan }) }
  else if (on === 'grass') { heel(210, 0.24, 0.09); brush(k, { t: t + 0.01, noise: 'white', from: 2900 * r, to: 2000, q: 0.6, peak: 0.24 * v, attack: 0.045, release: 0.17, grains: 11, pan }) }
  else if (on === 'wood') { heel(330, 0.42); tone(k, { t, from: 158 * r, to: 140 * r, peak: 0.1 * v, attack: 0.005, release: 0.1, pan }); tone(k, { t, from: 304 * r, peak: 0.035 * v, attack: 0.004, release: 0.06, pan }) }
  else { brush(k, { t, noise: 'pink', from: 480 * r, to: 1300 * r, q: 0.9, peak: 0.42 * v, attack: 0.035, release: 0.24, grains: 7, pan, far: 0.15 }); for (let i = 0; i < 3; i++) { const f = 600 + k.random() * 700; tone(k, { t: t + 0.07 + k.random() * 0.2, from: f, to: f * 1.35, peak: 0.022 * v, attack: 0.005, release: 0.05, pan: pan + k.random() * 0.4 - 0.2 }) } }
}

/** It comes at the moment the thunder arrives. Near: a tearing, then rolling. Far: only a long, dark rolling. */
export function playThunder(k: Kit, metres: number): void {
  const d = Math.min(15000, Math.max(150, metres > 0 ? metres : 3000)), near = 1 - Math.min(1, d / 9000), t = soon(k), long = 5 + 4 * (1 - near) + k.random() * 1.5, pan = k.random() * 1.2 - 0.6
  const b = k.ctx.createBufferSource(), f = k.ctx.createBiquadFilter(), g = k.ctx.createGain(), p = k.ctx.createStereoPanner(), e = k.ctx.createGain(), loud = 0.22 + 0.83 * near ** 1.5
  b.buffer = k.noise('brown'); b.loop = true; b.playbackRate.value = 0.75 + 0.2 * near; f.type = 'lowpass'; f.Q.value = 0.5; f.frequency.setValueAtTime(220 + 700 * near ** 2, t); f.frequency.exponentialRampToValueAtTime(85, t + long); g.gain.value = 0; g.gain.setValueAtTime(0, t)
  let at = t + 0.06 + 0.7 * (1 - near); g.gain.linearRampToValueAtTime(loud * 0.8, at)
  while (at < t + long * 0.72) { const left = 1 - (at - t) / long; at += 0.22 + k.random() * 0.45; g.gain.linearRampToValueAtTime(loud * left ** 1.3 * (0.35 + 0.65 * k.random()), at) }
  g.gain.linearRampToValueAtTime(0, t + long); p.pan.setValueAtTime(pan, t); p.pan.linearRampToValueAtTime(-pan * 0.5, t + long); e.gain.value = 0.5
  b.connect(f); f.connect(g); g.connect(p); p.connect(k.out); p.connect(e); e.connect(k.far); b.start(t, k.random() * 5); b.stop(t + long + 0.02); b.onended = () => { for (const n of [b, f, g, p, e]) n.disconnect() }
  if (d < 2500) brush(k, { t, noise: 'pink', from: 1500, to: 260, q: 0.4, peak: 0.55 * (1 - d / 2500) + 0.05, attack: 0.02, hold: 0.04, release: 0.9, grains: 14, pan, far: 0.4 })
}

/** Where a bird sits. It stays there for some calls, as birds do. */
export interface Perch { kind: Bird; pan: number; far: number; calls: number }
export function playBird(k: Kit, warm: number, perch: Perch): void {
  if (perch.calls <= 0) { perch.kind = whichBird(warm, k.random); perch.pan = k.random() * 1.8 - 0.9; perch.far = k.random() ** 0.7; perch.calls = 1 + Math.floor(k.random() * 4) } perch.calls--
  const notes = sing(perch.kind, k.random), { ctx } = k, t = soon(k), o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter(), p = ctx.createStereoPanner(), e = ctx.createGain(), loud = 0.055 * (1 - 0.8 * perch.far) * about(k, 1, 0.2); let end = t
  o.setPeriodicWave(k.bird); g.gain.value = 0; g.gain.setValueAtTime(0, t); f.type = 'lowpass'; f.Q.value = 0.3; f.frequency.value = 7500 - 4500 * perch.far; p.pan.value = perch.pan; e.gain.value = 0.35 + 0.5 * perch.far
  for (const n of notes) { const a = t + n.at, z = a + n.length, up = Math.min(0.045, n.length * 0.3), down = Math.min(0.12, n.length * 0.6); o.frequency.setValueAtTime(n.from, a); o.frequency.exponentialRampToValueAtTime(n.to, z); g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(n.loud * loud, a + up); g.gain.setValueAtTime(n.loud * loud, Math.max(a + up, z - down)); g.gain.linearRampToValueAtTime(0, z); end = z }
  o.connect(f); f.connect(g); g.connect(p); p.connect(k.out); g.connect(e); e.connect(k.far); o.start(t); o.stop(end + 0.03); o.onended = () => { for (const n of [o, f, g, p, e]) n.disconnect() }
}

/** A dry shot, and never so loud that somebody is startled. Far away it is only a dull knock, and it comes later, as it really does. */
export function playGun(k: Kit, metres: number, side?: number): void {
  const d = Math.min(1500, Math.max(0, metres > 0 ? metres : 0)), near = 1 / (1 + d / 28), t = soon(k) + d / 343, pan = d < 2 ? 0.06 : side ?? k.random() * 0.8 - 0.4, r = about(k, 1, 0.06); if (near < 0.03) return
  brush(k, { t, noise: 'white', type: 'lowpass', from: (900 + 4200 * near) * r, to: 320, q: 0.4, peak: 0.65 * near * (0.35 + 0.65 * near), attack: 0.002, release: 0.055, pan })
  brush(k, { t: t + 0.004, noise: 'pink', from: (420 + 700 * near) * r, to: 190, q: 0.6, peak: 0.95 * near ** 0.8, attack: 0.003, hold: 0.008, release: 0.12 + 0.1 * (1 - near), pan, far: 0.3 + 0.5 * (1 - near) })
  tone(k, { t, from: 165 * r, to: 62, peak: 0.3 * near ** 0.8, attack: 0.003, release: 0.1, pan })
}
export function playClick(k: Kit): void { const t = soon(k); tone(k, { t, from: A5, to: A5 * 0.94, peak: 0.03, attack: 0.004, release: 0.045 }); brush(k, { t, noise: 'pink', from: 1800, peak: 0.05, attack: 0.003, release: 0.02 }) }
export function playLanded(k: Kit): void { const t = soon(k); tone(k, { t, from: 82, to: 55, peak: 0.13, attack: 0.02, release: 0.4 }); brush(k, { t, noise: 'pink', type: 'lowpass', from: 1100, to: 300, peak: 0.12, attack: 0.04, release: 0.8, far: 0.4 }); [D3, A3, D4, F4].forEach((f, i) => tone(k, { t: t + 0.1 + i * 0.07, from: f, peak: 0.02, attack: 0.5, release: 2, pan: i * 0.3 - 0.45, far: 0.6 })) }

const WORK: Record<Work, (k: Kit, t: number) => void> = {
  dig(k, t) { brush(k, { t, noise: 'brown', type: 'lowpass', from: 360, to: 130, peak: 0.7, attack: 0.008, release: 0.16 }); brush(k, { t: t + 0.07, noise: 'pink', from: 900, to: 1500, peak: 0.42, attack: 0.05, release: 0.3, grains: 13, pan: 0.1 }); brush(k, { t: t + 0.42, noise: 'pink', from: 700, peak: 0.24, attack: 0.05, release: 0.25, grains: 15, pan: 0.25 }) },
  sow(k, t) { brush(k, { t, noise: 'white', from: 2100, to: 3000, peak: 0.06, attack: 0.09, release: 0.3, grains: 16, pan: -0.3, panTo: 0.3 }); brush(k, { t: t + 0.2, noise: 'drops', type: 'lowpass', from: 3200, peak: 0.06, attack: 0.1, hold: 0.1, release: 0.4, pan: 0.2 }) },
  water(k, t) { brush(k, { t, noise: 'bubbles', type: 'lowpass', from: 1500, peak: 0.085, attack: 0.3, hold: 1, release: 0.7, far: 0.15 }); brush(k, { t, noise: 'pink', from: 700, to: 1000, q: 0.7, peak: 0.16, attack: 0.35, hold: 0.9, release: 0.7 }) },
  cut(k, t) { for (const [at, pan] of [[0, -0.2], [0.42, 0.2]] as const) { brush(k, { t: t + at, noise: 'white', from: 1700, to: 3800, q: 0.9, peak: 0.12, attack: 0.09, release: 0.12, pan: -pan, panTo: pan }); brush(k, { t: t + at + 0.12, noise: 'pink', from: 1300, peak: 0.26, attack: 0.012, release: 0.16, grains: 8, pan }) } },
  load(k, t) { brush(k, { t, noise: 'brown', type: 'lowpass', from: 260, to: 90, peak: 0.85, attack: 0.012, release: 0.24 }); brush(k, { t: t + 0.02, noise: 'pink', from: 650, peak: 0.3, attack: 0.03, release: 0.28, grains: 7 }); knock(k, t + 0.09, 128, 0.05, 0.1) },
  coins(k, t) { let at = t; for (let i = 0; i < 4; i++) { const f = about(k, 2150, 0.07); tone(k, { t: at, from: f, peak: 0.026, attack: 0.003, release: 0.16, pan: 0.1, far: 0.2 }); tone(k, { t: at, from: f * 1.71, peak: 0.012, attack: 0.003, release: 0.09, pan: 0.1 }); at += 0.07 + k.random() * 0.09 } },
}
export const playWork = (k: Kit, name: Work): void => WORK[name]?.(k, soon(k))

/** What the visitor does with the body and with small things. */
export type Deed = 'jump' | 'land' | 'splash' | 'lie' | 'lamp' | 'take' | 'put' | 'bag'
const DEEDS: Record<Deed, (k: Kit, t: number, s: number, on: Ground) => void> = {
  // The clothes, and the foot that pushes off.
  jump(k, t) { brush(k, { t, noise: 'white', from: 1500, to: 2600, q: 0.6, peak: 0.07, attack: 0.05, release: 0.16 }); brush(k, { t, noise: 'brown', type: 'lowpass', from: 330, to: 170, peak: 0.24, attack: 0.008, release: 0.07 }) },
  land(k, t, s, on) { playStep(k, on, 1); brush(k, { t, noise: 'brown', type: 'lowpass', from: 300, to: 85, peak: 0.3 + 0.55 * s, attack: 0.006, release: 0.13 + 0.1 * s }); brush(k, { t: t + 0.03, noise: 'white', from: 2100, to: 1300, q: 0.5, peak: 0.05 + 0.05 * s, attack: 0.02, release: 0.14 }); if (s > 0.25) setFoot(k, on, t + 0.05) },
  splash(k, t, s) { brush(k, { t, noise: 'pink', from: 420, to: 1500, q: 0.5, peak: 0.34 + 0.4 * s, attack: 0.02, hold: 0.04, release: 0.45 + 0.3 * s, grains: 12, far: 0.2 }); brush(k, { t: t + 0.05, noise: 'white', type: 'highpass', from: 2600, peak: 0.05 + 0.07 * s, attack: 0.05, release: 0.5, grains: 15, far: 0.25 }); brush(k, { t: t + 0.18, noise: 'bubbles', type: 'lowpass', from: 1500, peak: 0.1, attack: 0.1, hold: 0.25, release: 0.7 }) },
  lie(k, t, _s, on) { const soft = on === 'grass' || on === 'earth'; brush(k, { t, noise: 'white', from: soft ? 2400 : 1700, to: soft ? 1800 : 1200, q: 0.5, peak: soft ? 0.13 : 0.08, attack: 0.1, hold: 0.12, release: 0.4, grains: 17 }); brush(k, { t: t + 0.24, noise: 'brown', type: 'lowpass', from: 260, to: 100, peak: 0.34, attack: 0.02, release: 0.16 }) },
  lamp(k, t) { for (const [at, f] of [[0, 2300], [0.045, 1750]] as const) { brush(k, { t: t + at, noise: 'pink', from: f, q: 1.4, peak: 0.11, attack: 0.002, release: 0.02 }); tone(k, { t: t + at, from: f * 1.3, peak: 0.012, attack: 0.002, release: 0.02 }) } },
  // Metal on metal, twice.
  take(k, t) { for (const [at, f, much] of [[0.05, 1500, 0.7], [0.2, 1950, 1]] as const) { brush(k, { t: t + at, noise: 'pink', from: f, to: f * 0.8, q: 1.6, peak: 0.2 * much, attack: 0.002, release: 0.045, pan: 0.15 }); tone(k, { t: t + at, from: f * 1.63, peak: 0.02 * much, attack: 0.002, release: 0.07, pan: 0.15, far: 0.15 }); tone(k, { t: t + at, from: f * 2.37, peak: 0.009 * much, attack: 0.002, release: 0.04, pan: 0.15 }) } },
  put(k, t) { knock(k, t, 176, 0.06, 0.15); brush(k, { t: t + 0.03, noise: 'white', from: 2000, q: 0.6, peak: 0.07, attack: 0.02, release: 0.16, grains: 8, pan: 0.15 }) },
  // Cloth, then the zip.
  bag(k, t) { brush(k, { t, noise: 'white', from: 1700, to: 1200, q: 0.5, peak: 0.09, attack: 0.05, hold: 0.05, release: 0.18, grains: 13, pan: 0.15 }); brush(k, { t: t + 0.24, noise: 'white', from: 2300, to: 4200, q: 2.2, peak: 0.09, attack: 0.03, hold: 0.16, release: 0.05, grains: 70, pan: 0.15 }) },
}
/** The other foot comes down just after the first. */
function setFoot(k: Kit, on: Ground, t: number): void { brush(k, { t, noise: on === 'water' ? 'pink' : 'brown', type: 'lowpass', from: on === 'water' ? 900 : 380, to: 150, peak: 0.28, attack: 0.006, release: 0.09, pan: 0.1 }) }
export const playDeed = (k: Kit, name: Deed, strength: number, on: Ground): void => DEEDS[name]?.(k, soon(k), part01(strength), on)
