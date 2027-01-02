/** The thinking behind the sounds, without any sound: how loud what is, which bird calls when, which gear. So it can be tested in a moment. */
export interface Air { wind: number; rain: number; night: number; trees: number; warm: number; water: number; /** 1 in the first hours after sunrise: then the birds are busy. */ morning?: number; /** Houses not far away, 0..1: then dogs, cocks and crows are heard. */ homes?: number }
export interface Levels { open: number; leaves: number; drops: number; patter: number; roar: number; stream: number; insects: number; /** Calls in a minute. */ birds: number }

/** Also turns NaN into 0: a broken number must never reach the loudspeaker. */
export const part01 = (x: number | undefined): number => x! > 0 ? (x! < 1 ? x! : 1) : 0
const smooth = (a: number, b: number, x: number) => { const t = part01((x - a) / (b - a)); return t * t * (3 - 2 * t) }

/** Wind comes in waves that never repeat in the same way, 0..1. */
export const gust = (t: number): number => part01(0.5 + 0.24 * Math.sin(t * 0.61) + 0.17 * Math.sin(t * 0.237 + 1.3) + 0.12 * Math.sin(t * 1.37 + 4))

/** Writes into `out`, because it runs while one walks and should leave no garbage. */
export function levels(a: Air, blow: number, out: Levels): Levels {
  const wind = part01(a.wind), rain = part01(a.rain), night = part01(a.night), trees = part01(a.trees), warm = part01(a.warm), day = 1 - night
  out.open = (0.05 + 0.95 * wind ** 1.4) * (0.45 + 0.55 * blow)
  out.leaves = trees * wind ** 1.1 * (0.25 + 0.75 * blow * blow)
  // First single drops, then they melt into a patter, and only a real downpour roars.
  out.drops = rain > 0.01 ? Math.min(1, 0.25 + rain * 2.5) * (1 - 0.6 * rain) : 0
  out.patter = rain > 0.01 ? rain ** 0.9 * (0.9 + 0.1 * blow) : 0
  out.roar = smooth(0.35, 1, rain)
  out.stream = part01(a.water) ** 1.3
  out.insects = smooth(0.25, 0.9, night) * smooth(0.35, 0.8, warm) * (1 - rain) ** 2 * (0.4 + 0.6 * trees)
  out.birds = (2.5 + 13 * warm) * (0.3 + 0.7 * trees) * (0.6 + 1.6 * part01(a.morning)) * (1 - rain) ** 3 * day ** 2 * (1 - 0.6 * wind)
  return out
}
/** Seconds until the next call. Chance decides, so it never sounds like a clock. */
export const nextCall = (perMinute: number, random: () => number): number => perMinute < 0.2 ? Infinity : Math.min(60, Math.max(0.7, -Math.log(1 - random() * 0.98) * 60 / perMinute))

export interface Note { at: number; length: number; from: number; to: number; loud: number }
export type Bird = 'cuckoo' | 'tuk' | 'bubbler' | 'chips' | 'dove' | 'seesaw' | 'warbler' | 'twonote'
/** Made up, after the manner of real birds. `warm`: how much each one likes the heat, `cold`: the cold. */
const BIRDS: Record<Bird, { warm: number; cold: number; sing: (r: () => number) => Note[] }> = {
  // rises from call to call, like the one that everybody in Kerala knows
  cuckoo: { warm: 1, cold: 0, sing: (r) => { const out: Note[] = [], n = 3 + Math.floor(r() * 4), f = 780 + r() * 120; for (let i = 0; i < n; i++) { const k = f * (1 + i * 0.045), t = i * 0.95; out.push({ at: t, length: 0.2, from: k, to: k * 1.12, loud: 0.5 + i * 0.06 }, { at: t + 0.24, length: 0.36, from: k * 1.22, to: k * 1.5, loud: 0.62 + i * 0.06 }) } return out } },
  tuk: { warm: 0.9, cold: 0, sing: (r) => { const n = 6 + Math.floor(r() * 9), f = 720 + r() * 160, gap = 0.42 + r() * 0.12; return Array.from({ length: n }, (_, i) => ({ at: i * gap, length: 0.09, from: f, to: f * 0.96, loud: 0.6 * Math.min(1, 0.4 + i * 0.2) })) } },
  bubbler: { warm: 1, cold: 0.15, sing: (r) => { let t = 0; return Array.from({ length: 4 + Math.floor(r() * 3) }, () => { const f = 1700 + r() * 900, length = 0.07 + r() * 0.08, at = t; t += length + 0.03 + r() * 0.05; return { at, length, from: f, to: f * (0.8 + r() * 0.45), loud: 0.5 + r() * 0.3 } }) } },
  chips: { warm: 0.7, cold: 0.5, sing: (r) => { let t = 0; return Array.from({ length: 2 + Math.floor(r() * 5) }, () => { const f = 3300 + r() * 700, at = t; t += 0.14 + r() * 0.2; return { at, length: 0.05, from: f * 1.15, to: f * 0.85, loud: 0.3 + r() * 0.15 } }) } },
  dove: { warm: 0.6, cold: 0.4, sing: (r) => { const f = 470 + r() * 70, n = 1 + Math.floor(r() * 3), out: Note[] = []; for (let i = 0; i < n; i++) { const t = i * 1.55; out.push({ at: t, length: 0.22, from: f, to: f * 1.04, loud: 0.5 }, { at: t + 0.32, length: 0.5, from: f * 1.13, to: f * 1.02, loud: 0.75 }, { at: t + 0.93, length: 0.3, from: f, to: f * 0.96, loud: 0.45 }) } return out } },
  seesaw: { warm: 0, cold: 1, sing: (r) => { const f = 3000 + r() * 350, n = 3 + Math.floor(r() * 3), out: Note[] = []; for (let i = 0; i < n; i++) out.push({ at: i * 0.36, length: 0.13, from: f * 1.28, to: f * 1.26, loud: 0.34 }, { at: i * 0.36 + 0.17, length: 0.13, from: f, to: f * 0.99, loud: 0.34 }); return out } },
  warbler: { warm: 0.25, cold: 0.8, sing: (r) => { let t = 0, f = 1500 + r() * 500; return Array.from({ length: 5 + Math.floor(r() * 4) }, () => { const to = 1400 + r() * 1300, n = { at: t, length: 0.1 + r() * 0.14, from: f, to, loud: 0.45 + r() * 0.2 }; t += n.length + 0.02 + r() * 0.06; f = to * (0.9 + r() * 0.2); return n }) } },
  twonote: { warm: 0.5, cold: 0.3, sing: (r) => { const f = 1900 + r() * 400; return [{ at: 0, length: 0.2, from: f * 1.02, to: f, loud: 0.5 }, { at: 0.27, length: 0.38, from: f * 0.84, to: f * 0.8, loud: 0.55 }] } },
}
export const KINDS = Object.keys(BIRDS) as Bird[]
export function whichBird(warm: number, random: () => number): Bird {
  const w = part01(warm), much = (k: Bird) => BIRDS[k].warm * w * w + BIRDS[k].cold * (1 - w) ** 2 + 0.02
  let left = random() * KINDS.reduce((s, k) => s + much(k), 0); for (const k of KINDS) { left -= much(k); if (left <= 0) return k } return 'chips'
}
export const sing = (kind: Bird, random: () => number): Note[] => BIRDS[kind].sing(random)

const GEARS = [0, 0.17, 0.38, 0.64, 1.01]
/** Which gear, 0..3. It goes down later than it went up, or it would change to and fro at one speed. */
export function gearFor(speed: number, last: number): number { const s = part01(speed); let g = Math.min(3, Math.max(0, last | 0)); while (g < 3 && s > GEARS[g + 1]!) g++; while (g > 0 && s < GEARS[g]! - 0.045) g--; return g }
/** How fast the engine turns: 1 is idling. An old diesel never screams, so 2.3 is the end. */
export function turns(speed: number, gas: number, gear: number): number { const s = part01(speed), from = GEARS[gear]!, idle = 1 + 0.3 * part01(gas); return Math.max(idle, Math.min(2.3, 1 + 0.12 * gear + 0.85 * part01((s - from * 0.55) / (GEARS[gear + 1]! - from * 0.55)) + 0.12 * part01(gas))) }

/** Where the ears are, and to which side they look: radians, 0 north, clockwise. */
export interface Ear { x: number; y: number; z: number; yaw: number }
/** How something is heard: -1 left .. 1 right, 0..1 how much of it arrives, 0..1 how dull it has become on the way, and how far it is. */
export interface Heard { pan: number; near: number; dull: number; far: number }
/** `reach`: after so many metres half of it is left, and after five times as many nothing. */
export function hear(e: Ear, x: number, y: number, z: number, reach: number, out: Heard): Heard {
  const dx = x - e.x, dy = y - e.y, dz = z - e.z, far = Math.hypot(dx, dy, dz), s = Math.sin(e.yaw), c = Math.cos(e.yaw); if (!Number.isFinite(far)) return Object.assign(out, { pan: 0, near: 0, dull: 1, far: 1e6 })
  const side = (dx * c + dz * s) / Math.max(far, 0.5), front = (dx * s - dz * c) / Math.max(far, 0.5); out.far = far
  // What is very near is heard with both ears, and what is behind sounds a little duller.
  out.pan = 0.85 * side * smooth(0, 4, far); out.near = smooth(5 * reach, 2.5 * reach, far) / (1 + (far / reach) ** 1.5); out.dull = part01(0.75 * smooth(0, 5 * reach, far) + 0.16 * part01(-front) * smooth(0, 4, far)); return out
}
/** What a listener hears of something that comes nearer or goes away with `away` metres a second: higher or lower. */
export const passes = (away: number): number => 343 / (343 + Math.max(-45, Math.min(45, Number.isFinite(away) ? away : 0)))
