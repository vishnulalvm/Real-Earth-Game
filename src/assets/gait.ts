/**
 * How a made animal holds itself: from where it is, how fast it goes and what it does, to each of its joints. A foot that carries stands still on the ground, and the knees and the body follow.
 * It does not know why it goes there (creature.ts), so the ones that another page moves walk in the same way. Pure numbers, nothing is made anew while it lives.
 */
import type { Frame, Leg, Wing } from './bones'
import type { Does, Three } from './life'

/** What it has to know of the animal at this moment. */
export interface Moves {
  x: number; y: number; z: number; /** Radians, 0 north, clockwise. */ yaw: number; speed: number; does: Does
  /** A flying one: leans into the bend (to the right is more), goes up, and how much it beats its wings, 0..1. */ bank: number; climb: number; flaps: number
  /** Whom it looks at, 0..1 how much, and how glad it is. */ looks: number; lookX: number; lookY: number; lookZ: number; joy: number
  /** So many seconds it still calls: its mouth is open. */ calls?: number
  /** On which side it falls. */ hand: number
}
/** The ground for somebody at this height. */
export type Floor = (x: number, z: number, y: number) => number | null
const TURN = 2 * Math.PI, wrap = (a: number) => a - TURN * Math.round(a / TURN), clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v), mix = (a: number, b: number, t: number) => a + (b - a) * t, frac = (v: number) => v - Math.floor(v)
const soft = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }, ease = (now: number, to: number, rate: number, dt: number) => now + (to - now) * (1 - Math.exp(-rate * dt)), toward = (now: number, to: number, by: number) => (now < to ? Math.min(now + by, to) : Math.max(now - by, to))
/** Metres a second of a calm walk, and metres from one step of a foot to its next, from the length of the legs: long legs go slower steps (after R. McNeill Alexander, who measured it on animals from mice to elephants). */
export const walkOf = (leg: number): number => 1.1 * Math.sqrt(Math.max(leg, 0.02))
export const strideOf = (reach: number, v: number): number => reach * Math.max(0.4, 2.3 * ((v * v) / (9.81 * reach)) ** 0.3)

const A = new Float64Array(9), B = new Float64Array(9)
/** Turned to the left by y, then its front up by x, then its right side up by z. */
function turned(o: Float64Array, x: number, y: number, z: number): Float64Array {
  const a = Math.cos(x), b = Math.sin(x), c = Math.cos(y), d = Math.sin(y), e = Math.cos(z), f = Math.sin(z)
  o[0] = c * e + d * b * f; o[1] = d * b * e - c * f; o[2] = d * a; o[3] = a * f; o[4] = a * e; o[5] = -b; o[6] = c * b * f - d * e; o[7] = d * f + c * b * e; o[8] = c * a; return o
}
function times(out: Float64Array, at: number, a: ArrayLike<number>, i: number, b: ArrayLike<number>, j = 0): void { for (let r = 0; r < 3; r++) { const x = a[i + r * 3], y = a[i + r * 3 + 1], z = a[i + r * 3 + 2]; for (let c = 0; c < 3; c++) out[at + r * 3 + c] = x * b[j + c] + y * b[j + 3 + c] + z * b[j + 6 + c] } }

export class Gait {
  /** For each joint: how it is turned, and where it is, seen from the animal. */ readonly R: Float64Array; readonly P: Float64Array
  /** For each foot: where it stands in the world, and where it left. */ readonly feet: Float64Array; private readonly air: boolean[]; private readonly was: boolean[]; private readonly own: Float32Array; private readonly off: number[][]
  private phase = 0; private go = 0; private hold_ = 0; private rate = 0; private last = 0; private lx = 0; private lz = 0; private first = true; private curve = 0
  /** How the ground rises to its front and to its right, radians. */ slopeF = 0; slopeS = 0; private rise = 0; private askX = 1e9; private askZ = 0; private tF = 0; private tS = 0; private tR = 0
  private lie = 0; private sit = 0; private eat = 0; private fly = 0; private dead = 0; private looks = 0; private yaw_ = 0; private pitch_ = 0; private bites = 9; private wing = 0; private beatAt = 0; private fold = 1; private gait4 = 0
  private readonly span: number; private readonly D: number; private readonly zc: number; private readonly hips: Three
  constructor(readonly f: Frame, private seed = 0) {
    const n = f.joints.length, m = f.legs.length; this.R = new Float64Array(n * 9); this.P = new Float64Array(n * 3); this.feet = new Float64Array(m * 6); this.air = Array(m).fill(false); this.was = Array(m).fill(false); this.own = Float32Array.from({ length: m }, (_, i) => (frac(Math.sin((seed + i + 1) * 91.7) * 4375.5) - 0.5) * 0.12 * f.leg)
    const z = f.legs.map((l) => f.joints[l.joints[0]].at[2]), a = Math.min(...z), b = Math.max(...z); this.D = m ? b - a : 0; this.zc = m ? (a + b) / 2 : 0; this.span = m > 2 ? Math.max(this.D / 2, 0.3 * f.leg) : Math.max(f.life.long * 0.2, 0.05); this.hips = f.joints[f.body[0]].at
    // When each foot has its turn: walking, trotting, running. Four legs: hind left, front left, hind right, front right; then the crossing pairs; then the hind ones and the front ones.
    const rows = [...new Set(f.legs.map((l) => l.order))].sort((p, q) => p - q); this.off = f.legs.map((l) => { const k = rows.indexOf(l.order), r = l.side > 0 ? 1 : 0; if (rows.length === 1) return [r * 0.5, r * 0.5, r * 0.5]; if (rows.length === 2) { const hind = k === 1; return hind ? [r * 0.5, r * 0.5, r * 0.13] : [0.25 + r * 0.5, 0.5 + r * 0.5, 0.45 + r * 0.13] } const o = frac(((k + r) % 2) * 0.5 + k * 0.06); return [o, o, o] })
  }
  /** It is suddenly somewhere else: all feet are put down anew. */
  put(c: Moves, floor: Floor): void {
    this.last = c.yaw; this.lx = c.x; this.lz = c.z; this.rate = 0; this.askX = 1e9; for (let n = 0; n < this.f.legs.length; n++) { this.air[n] = this.was[n] = false; this.home(n, 0, c); const o = n * 6; this.feet[o] = hx; this.feet[o + 1] = (c.does === 'flies' ? null : floor(hx, hz, c.y)) ?? c.y; this.feet[o + 2] = hz }
  }
  /** Where a foot belongs when the body is `ahead` seconds further. Into hx, hz. */
  private home(n: number, ahead: number, c: Moves): void {
    const l = this.f.legs[n], L = this.f.leg, hind = this.f.legs.length > 2 && this.f.joints[l.joints[0]].at[2] > this.zc, down = this.lie * (1 - this.sit), x = l.sole[0] + Math.sign(l.sole[0]) * 0.16 * L * down; let z = mix(l.sole[2] + this.own[n], this.f.joints[l.joints[0]].at[2] + Math.sign(l.pole[2]) * 0.8 * (l.a + l.b), this.f.legs.length > 4 ? 0 : down); if (this.sit > 0 && this.f.legs.length > 2) z += this.sit * (hind ? -0.35 * L : this.D * (1 - Math.cos(this.leans())))
    const w = c.yaw + this.rate * ahead, half = c.yaw + this.rate * ahead * 0.5, a = Math.cos(w), b = Math.sin(w); hx = c.x + Math.sin(half) * c.speed * ahead + x * a - z * b; hz = c.z - Math.cos(half) * c.speed * ahead + x * b + z * a
  }
  /** How far a sitting one leans back: so far that the front legs are straight. */
  private leans(): number { const f = this.f; if (f.legs.length < 3) return 0.1; const front = f.joints[f.legs[0].joints[0]].at[1]; return Math.asin(clamp((front * 0.97 - (this.hips[1] - this.sinks())) / Math.max(this.D, 0.05), 0, 0.72)) }
  /** How deep it has to go so that its feet reach so far to the front and back. Legs that are bent already reach far. */
  private deep(reach: number): number { const { legs, joints } = this.f; let sum = 0; for (const l of legs) { const h = joints[l.joints[0]].at[1] - joints[l.joints[2]].at[1], all = (l.a + l.b) * 0.985; sum += Math.max(0, h - Math.sqrt(Math.max(all * all - reach * reach, 0.2 * h * h))) } return sum / (legs.length || 1) }
  private sinks(): number { return Math.min(0.62 * this.f.leg, this.f.belly * 0.95) }

  update(dt: number, c: Moves, floor: Floor, time: number, calm = false): void {
    const f = this.f, L = f.leg, root = Math.sqrt(L), walk = walkOf(L), v = c.does === 'flies' || c.does === 'dead' ? 0 : c.speed, q = v / walk, step = Math.hypot(c.x - this.lx, c.z - this.lz)
    if (this.first || step > Math.max(1.5, c.speed * dt * 3 + 1)) { this.put(c, floor); this.first = false } this.lx = c.x; this.lz = c.z
    if (dt > 0) this.rate = ease(this.rate, clamp(wrap(c.yaw - this.last) / dt, -7, 7), 9, dt); this.last = c.yaw; if (Math.abs(this.rate) < 1e-4) this.rate = 0; this.curve = ease(this.curve, this.rate, 4, dt)
    const slow = dt / (0.45 + 0.45 * root), is = (d: Does) => (c.does === d ? 1 : 0); this.lie = toward(this.lie, is('lies'), slow); this.sit = toward(this.sit, is('sits'), slow * 1.2); this.eat = ease(this.eat, is('eats'), 2.6 / Math.max(root, 0.6), dt); this.fly = toward(this.fly, is('flies'), dt * 2.4); this.fold = toward(this.fold, c.does === 'flies' ? 0 : 1, dt * 2.2); this.dead = c.does === 'dead' ? Math.min(1, this.dead + dt / 0.75) : 0; this.bites = c.does === 'bites' ? (this.bites > 5 ? 0 : this.bites + dt) : 9
    this.ground(dt, c, floor); if (f.legs.length) this.steps(dt, c, floor, v, walk); else { this.go += v * dt; this.phase = frac(this.phase + (v / strideOf(Math.max(f.life.high, 0.05), Math.max(v, 0.05))) * dt) }
    this.looks = ease(this.looks, c.looks * (1 - this.eat) * (1 - 0.7 * this.fly) * (q > 1.5 ? 0.4 : 1), 3, dt); const far = Math.hypot(c.lookX - c.x, c.lookZ - c.z), to = wrap(Math.atan2(c.lookX - c.x, c.z - c.lookZ) - c.yaw), less = calm ? 0.3 : 1
    this.yaw_ = ease(this.yaw_, this.looks > 0.01 ? clamp(to, -1.35, 1.35) * (Math.abs(to) > 2.4 ? 0.4 : 1) : 0, 5, dt); this.pitch_ = ease(this.pitch_, this.looks > 0.01 ? clamp(Math.atan2(c.lookY - c.y - f.top * 0.85, Math.max(far, 0.3)), -0.6, 0.6) : 0, 5, dt)
    this.hold(dt, c, v, q, time + this.seed * 7.3, less)
  }
  /** How the ground lies under it. Asked again only when it went on. */
  private ground(dt: number, c: Moves, floor: Floor): void {
    if (c.does === 'flies') { this.tF = this.tS = this.tR = 0; this.askX = 1e9 } else if (Math.abs(c.x - this.askX) + Math.abs(c.z - this.askZ) > 0.05 + 0.04 * this.f.leg) {
      const s = Math.sin(c.yaw), k = Math.cos(c.yaw), l = this.span, w = Math.max(this.f.half * 0.8, 0.04), up = (x: number, z: number) => { const y = floor(c.x + x, c.z + z, c.y); return y === null || Math.abs(y - c.y) > 0.9 * Math.hypot(x, z) + 0.3 ? c.y : y }
      const a = up(s * l, -k * l), b = up(-s * l, k * l), r = up(k * w, s * w), e = up(-k * w, -s * w); this.tF = Math.atan2(a - b, 2 * l); this.tS = Math.atan2(r - e, 2 * w); this.tR = (a + b) / 2 - c.y; if (this.askX > 1e8) { this.slopeF = this.tF; this.slopeS = this.tS; this.rise = this.tR } this.askX = c.x; this.askZ = c.z
    }
    this.slopeF = ease(this.slopeF, this.tF, 8, dt); this.slopeS = ease(this.slopeS, this.tS, 8, dt); this.rise = ease(this.rise, this.tR, 8, dt)
  }

  private duty = 0.62; private fast = 0; private says = 0; private readonly turns = new Float32Array(LEGS)
  /** Each foot stands where it came down until it is its turn; then it goes to where the body will need it. */
  private steps(dt: number, c: Moves, floor: Floor, v: number, walk: number): void {
    const f = this.f, L = f.leg, F = this.feet, q = v / walk, stride = strideOf(f.reach, v), fast = (this.fast = clamp((q - 1.5) / 1.6)), duty = (this.duty = clamp((0.86 * f.reach) / stride, 0.24, 0.66)), beat = Math.max(v / stride, 0.66 / Math.sqrt(f.reach)); this.gait4 = soft(2.6, 3.8, q)
    if (c.does === 'flies' || c.does === 'dead') { for (let n = 0; n < f.legs.length; n++) { this.home(n, 0, c); F[n * 6] = hx; F[n * 6 + 2] = hz; F[n * 6 + 1] = c.y; this.air[n] = false; this.turns[n] = 0 } return }
    let need = v > 0.02 * Math.max(walk, 0.2); if (!need) for (let n = 0; n < f.legs.length; n++) { this.home(n, 0, c); if (this.air[n] || Math.hypot(hx - F[n * 6], hz - F[n * 6 + 2]) > 0.1 * f.reach) { need = true; break } } const goes = v > 0.02 * Math.max(walk, 0.2)
    if (need) { if (this.hold_ <= 0) this.phase = duty - 0.02; this.hold_ = 0.3; this.phase = frac(this.phase + beat * dt) } else this.hold_ -= dt
    for (let n = 0; n < f.legs.length; n++) {
      const [a, b, e] = this.off[n], off = mix(mix(a, b, clamp((q - 1.3) / 1.2)), e, this.gait4), at = frac(this.phase - off), on = at >= duty, o = n * 6
      if (on && !this.was[n] && need && !this.air[n]) { this.home(n, 0, c); if (goes || Math.hypot(hx - F[o], hz - F[o + 2]) > 0.05 * f.reach) { this.air[n] = true; F[o + 3] = F[o]; F[o + 4] = F[o + 1]; F[o + 5] = F[o + 2] } }
      this.was[n] = on; let turn = 0
      if (this.air[n]) {
        const s = on ? (at - duty) / (1 - duty) : 1, rest = ((1 - s) * (1 - duty)) / beat; this.home(n, rest + (goes ? (duty / beat) * 0.5 : 0), c); const y = floor(hx, hz, c.y) ?? c.y, e_ = s * s * (3 - 2 * s), hop = Math.sin(Math.PI * Math.min(s * 1.05, 1)), high = L * (0.06 + 0.05 * Math.min(q, 1) + 0.1 * fast)
        F[o] = mix(F[o + 3], hx, e_); F[o + 2] = mix(F[o + 5], hz, e_); F[o + 1] = mix(F[o + 4], Math.abs(y - c.y) < L ? y : c.y, e_) + hop * high; turn = -0.7 * hop - 0.4 * soft(0.35, 0, s); if (!on) { F[o] = hx; F[o + 1] = Math.abs(y - c.y) < L ? y : c.y; F[o + 2] = hz; this.air[n] = false; turn = 0 }
      } else if (goes) turn = -0.4 * soft(0.72, 1, at / duty)
      this.turns[n] = turn
    }
  }
  /** The foot stands on the ground. */ planted(n: number): boolean { return !this.air[n] }

  /** P and R of a joint from those of the one that it hangs on, turned by `by`. */
  private hang(j: number, by: Float64Array): void { const { R, P } = this, q = this.f.joints[j], u = q.up, a = this.f.joints[u].at, x = q.at[0] - a[0], y = q.at[1] - a[1], z = q.at[2] - a[2], o = u * 9; P[j * 3] = P[u * 3] + R[o] * x + R[o + 1] * y + R[o + 2] * z; P[j * 3 + 1] = P[u * 3 + 1] + R[o + 3] * x + R[o + 4] * y + R[o + 5] * z; P[j * 3 + 2] = P[u * 3 + 2] + R[o + 6] * x + R[o + 7] * y + R[o + 8] * z; times(R, j * 9, R, o, by) }
  private hold(dt: number, c: Moves, v: number, q: number, t: number, less: number): void {
    const { f, R, P } = this, L = f.leg, four = f.legs.length > 2, two = f.legs.length === 2, beat = this.phase * TURN, w = Math.min(q, 1), fast = this.fast, fly = soft(0, 1, this.fly), lie = soft(0, 1, this.lie), sit = soft(0, 1, this.sit), eat = this.eat, size = clamp(1 / Math.sqrt(Math.max(f.top, 0.1)), 0.35, 2), breath = Math.sin(t * 2.1 * size)
    // ---- The body: down when it lies or sits or makes long steps, up and down while it goes, and as the ground lies.
    const low = f.legs.length ? this.deep(Math.min((this.duty * strideOf(f.reach, v)) / 2, 0.5 * f.reach) * 0.84) * w + 0.02 * L * w : 0, rock = four ? 0.085 * this.gait4 * Math.sin(beat + 0.6) : 0, still = !f.legs.length, hop = still ? f.life.high : L
    const sink = low + hop * (two ? 0.022 : still ? 0 : 0.011) * w * Math.cos(beat * 2) + lie * Math.max(f.belly - 0.015 * f.top, 0) * (1 - sit) + sit * this.sinks() - (still ? hop * 0.07 * w * Math.abs(Math.sin(beat)) : 0) - 0.006 * f.top * breath * less, lean = sit * this.leans(), bow = -f.bow * eat - (this.bites < 5 ? 0.16 * Math.sin(Math.min(this.bites / 0.55, 1) * Math.PI) : 0)
    const pitch = this.slopeF * (four || still ? 1 : 0.3) * (1 - fly) + c.climb * fly + (still ? 0.03 * w * Math.sin(beat * 2) : 0), roll = (this.slopeS * (lie * 0.8 + (still ? 0.8 : 0)) + (two ? 0.035 : still ? 0.06 : 0.018) * w * (1 - 0.5 * fast) * Math.sin(beat)) * (1 - fly) - c.bank * fly, shift = (two ? 0.045 : 0.012) * L * w * (1 - fast) * Math.sin(beat), bend = clamp(-this.curve * 0.13, -0.3, 0.3), wings = f.wings.length ? Math.sin(this.wing * TURN) * c.flaps * fly : 0
    const h = this.hips, b0 = f.body[0]; turned(A, pitch, 0, roll); const y = h[1], z = h[2] - this.zc; P[b0 * 3] = shift + A[1] * y + A[2] * z; P[b0 * 3 + 1] = A[4] * y + A[5] * z + this.rise - sink - wings * 0.05 * f.top; P[b0 * 3 + 2] = this.zc + A[7] * y + A[8] * z - (this.bites < 5 ? 0.12 * L * Math.sin(Math.min(this.bites / 0.55, 1) * Math.PI) : 0)
    turned(B, lean + rock + bow, four ? -0.05 * w * (1 - fast) * Math.sin(beat) : -0.06 * w * Math.sin(beat), 0); times(R, b0 * 9, A, 0, B)
    if (f.body.length > 2) this.winds(pitch)
    else if (f.body.length === 2) this.hang(f.body[1], turned(A, -rock * 1.9 * (four ? 1 : 0), bend + (four ? 0.07 : 0.05) * w * (1 - fast) * Math.sin(beat), 0))

    // ---- Neck, head and mouth. The head stays level, whatever the back does.
    const bite = this.bites < 5 ? Math.sin(Math.min(this.bites / 0.55, 1) * Math.PI) : 0, chew = eat * (0.5 + 0.5 * Math.sin(t * 7 * size)), level = -(pitch * (1 - fly) * 0.75 + lean * 0.92 + rock * -0.9), look = this.looks, idle = (Math.sin(t * 0.31) + 0.6 * Math.sin(t * 0.53 + 2)) * 0.28 * (1 - look) * (1 - w) * (1 - eat) * (1 - fly) * less, tug = eat * 0.14 * Math.sin(t * 1.7) * Math.max(0, Math.sin(t * 0.9))
    const up = -f.graze * eat + this.pitch_ * look * 0.8 + level + 0.05 * w * (1 - fast) * Math.sin(beat * 2 + 0.9) - 0.1 * fast - bite * 0.3 + 0.05 * eat * Math.sin(t * 5 * size) + lie * -0.08 + 0.02 * Math.sin(t * 0.8) * less - c.climb * fly * 0.5, side = -this.yaw_ * look + idle + bend * 1.3 + tug
    for (const r of f.heads) { const n = r.joints.length; for (const j of r.joints) this.hang(j, turned(A, up / n, side / n, (-side * 0.12 + (c.bank * fly) * 0.6) / n)) }
    const open = Math.max(bite * 0.62, chew * 0.2, c.joy * 0.14 * (0.6 + 0.4 * Math.sin(t * 9)), fast * 0.08, (this.says = ease(this.says, (c.calls ?? 0) > 0 ? 0.5 : 0, 13, dt))); for (const j of f.jaws) this.hang(j, turned(A, -open, 0, 0))

    // ---- Tail: it swings after the hips, and a glad one wags.
    const wag = c.joy * 0.42 * Math.sin(t * 13) * (1 - fast) * less; for (const r of f.tails) r.joints.forEach((j, k) => { const n = r.joints.length; this.hang(j, turned(A, (k ? 0 : -lean * 1.05 - lie * 0.05 + pitch * fly * 0.4 - bow * 0.7) + (0.05 * fast + 0.03 * Math.sin(t * 0.7 - k)) / n, ((0.13 * Math.sin(t * 0.9 * size - k * 0.9) * less * (1 - 0.5 * lie) + 0.16 * w * Math.sin(beat - k * 1.1) + wag * (1 + 0.5 * k)) * 1.6) / n - bend * 0.9, 0)) })
    for (const r of f.arms) for (const j of r.joints) this.hang(j, turned(A, (two ? 0.4 : 0.12) * w * Math.sin(beat + (r.side > 0 ? 0 : Math.PI)) + 0.04 * Math.sin(t * 1.3 + r.side) - 0.25 * bite, 0, 0))
    if (f.wings.length) this.wingsAt(dt, c, t)

    // ---- Legs, from where the feet stand.
    const s = Math.sin(c.yaw), k = Math.cos(c.yaw), loose = Math.max(fly, this.dead > 0 ? soft(0, 0.5, this.dead) : 0), F = this.feet; turned(FLAT, this.slopeF, 0, this.slopeS)
    for (let n = 0; n < f.legs.length; n++) {
      const l = f.legs[n], [thigh, shin, foot] = l.joints, H = f.joints[thigh].at, K = f.joints[shin].at, E = f.joints[foot].at, o = n * 6; this.hang(thigh, ONE); const u = f.joints[thigh].up * 9, hx_ = P[thigh * 3], hy_ = P[thigh * 3 + 1], hz_ = P[thigh * 3 + 2]
      let px = 0, py = 0, pz = 0; const spin = this.turns[n]
      if (loose < 1) { const dx = F[o] - c.x, dz = F[o + 2] - c.z, tx = l.toe[0] - l.sole[0], tz = l.toe[2] - l.sole[2], ex = E[0] - l.toe[0], ey = E[1] - l.toe[1], ez = E[2] - l.toe[2]; turned(B, this.slopeF + spin, 0, this.slopeS); px = dx * k + dz * s + FLAT[0] * tx + FLAT[2] * tz + B[0] * ex + B[1] * ey + B[2] * ez; py = F[o + 1] - c.y + FLAT[3] * tx + FLAT[5] * tz + B[3] * ex + B[4] * ey + B[5] * ez; pz = dz * k - dx * s + FLAT[6] * tx + FLAT[8] * tz + B[6] * ex + B[7] * ey + B[8] * ez }
      if (loose > 0) {
        // In the air they are drawn up to the back; a fallen one lets them go.
        const all = l.a + l.b, rx = (E[0] - H[0]) * (f.legs.length > 4 ? 0.5 : 1), ry = mix((E[1] - H[1]) * 0.94, -0.4 * all, fly), rz = mix((E[2] - H[2]) * 0.94 - l.pole[2] * 0.12 * all, 0.5 * all, fly), ax = hx_ + R[u] * rx + R[u + 1] * ry + R[u + 2] * rz, ay = hy_ + R[u + 3] * rx + R[u + 4] * ry + R[u + 5] * rz, az = hz_ + R[u + 6] * rx + R[u + 7] * ry + R[u + 8] * rz; px = mix(px, ax, loose); py = mix(py, ay, loose); pz = mix(pz, az, loose)
      }
      this.leg(l, this.dead > 0 && f.legs.length > 4 ? -loose /* drawn in */ : lie * (1 - sit) * (1 - loose), u, px, py, pz, H, K, E); turned(A, mix(this.slopeF + spin, pitch - 1.05 * fly, loose), 0, mix(this.slopeS, roll, loose)); for (let i = 0; i < 9; i++) R[foot * 9 + i] = A[i]
    }
    if (this.dead > 0) this.falls(c.hand)
  }
  /** Thigh and shin so that the ankle comes to a point: two sides of a triangle. Where the leg is too short, the foot comes along: it never comes off. */
  private leg(l: Leg, lie: number, u: number, x: number, y: number, z: number, H: Three, K: Three, E: Three): void {
    const { R, P } = this, [thigh, shin, foot] = l.joints, { a, b, pole } = l, hx_ = P[thigh * 3], hy_ = P[thigh * 3 + 1], hz_ = P[thigh * 3 + 2]; let dx = x - hx_, dy = y - hy_, dz = z - hz_; const d0 = Math.hypot(dx, dy, dz) || 1e-6, d = clamp(d0, Math.abs(a - b) + 0.03 * (a + b), (a + b) * 0.9995); dx /= d0; dy /= d0; dz /= d0
    const wx = R[u] * pole[0] + R[u + 1] * pole[1] + R[u + 2] * pole[2] + l.side * 0.5 * lie, wy = R[u + 3] * pole[0] + R[u + 4] * pole[1] + R[u + 5] * pole[2] + 1.5 * lie, wz = R[u + 6] * pole[0] + R[u + 7] * pole[1] + R[u + 8] * pole[2], p = wx * dx + wy * dy + wz * dz; let qx = wx - p * dx, qy = wy - p * dy, qz = wz - p * dz; const ql = Math.hypot(qx, qy, qz) || 1; qx /= ql; qy /= ql; qz /= ql
    const t = (a * a - b * b + d * d) / (2 * d), side = Math.sqrt(Math.max(a * a - t * t, 0)), kx = hx_ + dx * t + qx * side, ky = hy_ + dy * t + qy * side, kz = hz_ + dz * t + qz * side, ex = hx_ + dx * d, ey = hy_ + dy * d, ez = hz_ + dz * d
    P[shin * 3] = kx; P[shin * 3 + 1] = ky; P[shin * 3 + 2] = kz; P[foot * 3] = ex; P[foot * 3 + 1] = ey; P[foot * 3 + 2] = ez
    aim(R, thigh * 9, K[0] - H[0], K[1] - H[1], K[2] - H[2], pole[0], pole[1], pole[2], kx - hx_, ky - hy_, kz - hz_, wx, wy, wz); aim(R, shin * 9, E[0] - K[0], E[1] - K[1], E[2] - K[2], pole[0], pole[1], pole[2], ex - kx, ey - ky, ez - kz, wx, wy, wz)
  }
  private wingsAt(dt: number, c: Moves, t: number): void {
    const f = this.f, fold = soft(0, 1, this.fold), long = Math.abs(f.wings[0].end[0] - f.joints[f.wings[0].joints[0]].at[0]) + Math.abs(f.wings[0].end[2] - f.joints[f.wings[0].joints[0]].at[2]), often = clamp(4.2 * (2 * Math.max(long, 0.05)) ** -0.75, 0.8, 11); this.wing = frac(this.wing + often * dt); this.beatAt = ease(this.beatAt, c.flaps, 5, dt)
    for (const w of f.wings) { const p = (this.wing + w.order * 0.5) * TURN, much = 0.72 * this.beatAt, rest = 0.03 * Math.sin(t * 1.9 + w.side); this.one(w, fold, w.side * (0.13 + rest + much * Math.sin(p)), w.side * (-0.07 + rest + much * 0.62 * Math.sin(p - 0.95)), much * 0.25 * Math.cos(p)) }
  }
  private one(w: Wing, fold: number, up: number, tip: number, twist: number): void {
    turned(A, 0, mix(w.open, w.shut, fold), 0); turned(B, 0, 0, mix(w.flat, 0, fold)); times(C, 0, B, 0, A) /* from as it was made to spread or shut, flat */; turned(A, twist * (1 - fold), 0, mix(up, w.hug, fold)); if (w.flat) { turned(B, 0, mix(w.open, w.shut, fold), 0); turned(D, 0, 0, mix(w.flat, 0, fold)); times(C, 0, B, 0, D) } times(B, 0, A, 0, C); if (w.hug) { /* as if it were folded in the middle */ const k = mix(1, 0.56, fold); for (let i = 0; i < 9; i++) B[i] *= k } this.hang(w.joints[0], B); this.hang(w.joints[1], turned(A, 0, 0, tip * (1 - fold)))
  }
  /** What has no legs and is long winds along: each part goes where the one before it was. */
  private winds(pitch: number): void {
    const { f, R, P } = this, k = (1.35 * TURN) / Math.max(f.life.long, 0.05), wide = Math.min(0.085 * f.life.long, 1.2), at = this.go * k; turned(A, pitch, 0, 0)
    for (const j of f.body) { const z = f.joints[j].at[2], a = (z - this.zc) * k - at, x = wide * Math.sin(a), turn = Math.atan(wide * k * Math.cos(a)); P[j * 3] = x; P[j * 3 + 1] = f.mid * A[4] + (z - this.zc) * A[5] + this.rise; P[j * 3 + 2] = this.zc + (z - this.zc) * A[8]; turned(B, 0, turn, 0); times(R, j * 9, A, 0, B) }
  }
  /** It falls on its side, as a whole. What has many legs falls on its back. */
  private falls(hand: number): void {
    const { f, R, P } = this, k = this.dead * this.dead, m = f.mid, side = hand < 0 ? -1 : 1, back = f.legs.length > 4; turned(A, 0, 0, -side * (back ? 2.95 : 1.52) * k)
    for (let j = 0; j < f.joints.length; j++) { const x = P[j * 3], y = P[j * 3 + 1] - m, o = j * 9; P[j * 3] = A[0] * x + A[1] * y + side * m * 0.5 * k; P[j * 3 + 1] = A[3] * x + A[4] * y + mix(m, back ? f.top - m : Math.max(f.half * 0.9, 0.02), k); for (let i = 0; i < 9; i++) B[i] = R[o + i]; times(R, o, A, 0, B) }
  }
  /** Into the table of the skin: 16 numbers for each joint. */
  write(out: Float32Array): void {
    const { R, P } = this, J = this.f.joints; for (let j = 0; j < J.length; j++) { const a = J[j].at, r = j * 9, o = j * 16, p = j * 3; for (let i = 0; i < 3; i++) { const x = R[r + i * 3], y = R[r + i * 3 + 1], z = R[r + i * 3 + 2]; out[o + i] = x; out[o + 4 + i] = y; out[o + 8 + i] = z; out[o + 12 + i] = P[p + i] - x * a[0] - y * a[1] - z * a[2] } out[o + 3] = out[o + 7] = out[o + 11] = 0; out[o + 15] = 1 }
  }
  /** The zero point of the land moved. */
  moved(x: number, z: number): void { this.lx += x; this.lz += z; this.askX += x; this.askZ += z; for (let o = 0; o < this.feet.length; o += 6) { this.feet[o] += x; this.feet[o + 3] += x; this.feet[o + 2] += z; this.feet[o + 5] += z } }
}
/** A turn that brings one direction to another, and keeps the knee on its side. */
function aim(R: Float64Array, o: number, ax: number, ay: number, az: number, px: number, py: number, pz: number, bx: number, by: number, bz: number, wx: number, wy: number, wz: number): void {
  basis(C, ax, ay, az, px, py, pz); basis(D, bx, by, bz, wx, wy, wz); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) R[o + i * 3 + j] = D[i] * C[j] + D[3 + i] * C[3 + j] + D[6 + i] * C[6 + j]
}
/** Three directions in rows: along a, to the side of p, and across. */
function basis(o: Float64Array, ax: number, ay: number, az: number, px: number, py: number, pz: number): void {
  const l = Math.hypot(ax, ay, az) || 1e-9; ax /= l; ay /= l; az /= l; const d = ax * px + ay * py + az * pz; px -= d * ax; py -= d * ay; pz -= d * az; let m = Math.hypot(px, py, pz); if (m < 1e-6) { px = 0; py = -az; pz = ay; m = Math.hypot(py, pz) || 1 } px /= m; py /= m; pz /= m
  o[0] = ax; o[1] = ay; o[2] = az; o[3] = px; o[4] = py; o[5] = pz; o[6] = ay * pz - az * py; o[7] = az * px - ax * pz; o[8] = ax * py - ay * px
}
const C = new Float64Array(9), D = new Float64Array(9), FLAT = new Float64Array(9), ONE = new Float64Array([1, 0, 0, 0, 1, 0, 0, 0, 1]), LEGS = 12
let hx = 0, hz = 0
