/** One animal: what it does, how it walks, where it looks. A foot that carries stands still on the ground; the body follows its feet. Nothing is made anew while it lives. */
import { PREY, type Fights } from './hunt'
import { clamp, mix, soft } from './net'
import type { Name } from './kinds'
import { newPose, type Frame, type Pose } from './pose'

export type Doing = 'graze' | 'stand' | 'lie' | 'side' | 'sit'
export interface Way {
  /** What it does by day, and how often. */
  does: Partial<Record<Doing, number>>
  /** From how many metres it looks up at somebody, and from how many it walks away. */
  aware: number; leave: number
  /** Metres a second for each root of its height: walking, running. */
  walk?: number; run?: number
  /** The steepest ground it stands on, metres up for a metre along. */
  steep?: number
  /** Runs instead of walking away: a wild one. */ wild?: boolean
  /** Rests and chews again. */ chews?: boolean
  /** Moves both legs of a side together. */ pace?: boolean
  /** How often it goes a few steps: seconds between. */ steps?: number
}
export const WAYS: Record<Name, Way> = {
  zebu: { does: { graze: 5, stand: 3, lie: 2 }, aware: 9, leave: 3.6, chews: true }, buffalo: { does: { graze: 4, stand: 3, lie: 4 }, aware: 10, leave: 4.5, chews: true },
  goat: { does: { graze: 6, stand: 3, lie: 1.4 }, aware: 9, leave: 3.6, chews: true, steep: 0.6, steps: 6 }, dog: { does: { lie: 3, side: 5, sit: 2, stand: 1.2 }, aware: 7, leave: 2.4, steps: 30 }, cat: { does: { sit: 4, lie: 4, stand: 1 }, aware: 6, leave: 3, steps: 26 },
  elephant: { does: { graze: 5, stand: 4 }, aware: 60, leave: 32, run: 0.95, steps: 16 }, camel: { does: { stand: 5, graze: 3, lie: 3 }, aware: 11, leave: 4, chews: true, pace: true, steps: 18 }, cow: { does: { graze: 6, stand: 2, lie: 3 }, aware: 9, leave: 3.6, chews: true },
  sheep: { does: { graze: 7, stand: 2, lie: 2 }, aware: 11, leave: 5, chews: true, steep: 0.6, steps: 7 }, ibex: { does: { graze: 3, stand: 5, lie: 2 }, aware: 45, leave: 17, steep: 0.95, wild: true, chews: true }, deer: { does: { graze: 6, stand: 4 }, aware: 48, leave: 20, wild: true, steep: 0.6 },
  sika: { does: { graze: 4, stand: 4, lie: 3 }, aware: 10, leave: 3, steep: 0.6 }, springbok: { does: { graze: 6, stand: 4 }, aware: 55, leave: 24, wild: true, steep: 0.6 }, zebra: { does: { graze: 6, stand: 4 }, aware: 45, leave: 20, wild: true, pace: false },
  horse: { does: { graze: 7, stand: 4 }, aware: 12, leave: 4 }, capybara: { does: { graze: 3, stand: 2, lie: 4, sit: 1 }, aware: 9, leave: 4 }, reindeer: { does: { graze: 6, stand: 3, lie: 2 }, aware: 22, leave: 9, chews: true, steep: 0.6 }, llama: { does: { stand: 5, graze: 4, lie: 2 }, aware: 11, leave: 4, steep: 0.6 },
  // Those who hunt do not walk away from somebody: they look, and keep looking.
  tiger: { does: { stand: 4, lie: 4, sit: 1.5 }, aware: 45, leave: 0, walk: 0.95, steep: 0.6, steps: 12 }, lion: { does: { stand: 2, lie: 7, sit: 1 }, aware: 38, leave: 0, walk: 0.9, steep: 0.5, steps: 24 }, lioness: { does: { stand: 3, lie: 5, sit: 2 }, aware: 42, leave: 0, walk: 0.95, steep: 0.5, steps: 16 },
  leopard: { does: { stand: 3, lie: 4, sit: 2 }, aware: 40, leave: 14, walk: 1, steep: 0.8, wild: true, steps: 14 }, bear: { does: { graze: 5, stand: 4, sit: 1.5, lie: 1 }, aware: 30, leave: 0, walk: 0.85, steep: 0.7, steps: 9 }, wolf: { does: { stand: 5, lie: 3, sit: 2 }, aware: 50, leave: 16, walk: 1.05, steep: 0.6, wild: true, steps: 8 },
  boar: { does: { graze: 7, stand: 3, side: 1 }, aware: 20, leave: 9, walk: 0.95, steep: 0.6, wild: true, steps: 6 },
}
/** What an animal has to know of the world at this moment. */
export interface Around {
  time: number; calm: boolean; night: number
  /** The visitor: eyes at `y`. */
  x: number; y: number; z: number
  /** Metres of the land, and whether an animal may be there. */
  height: (x: number, z: number) => number | null
  /** `rough`: only what stops also one that runs for its life. */
  free: (x: number, z: number, b: Beast, rough?: boolean) => boolean
  /** The visitor can be attacked now: on foot, awake, and they want it so. */ prey?: boolean
}
const TURN = 2 * Math.PI, wrap = (a: number) => a - TURN * Math.round(a / TURN), frac = (v: number) => v - Math.floor(v), ease = (now: number, to: number, rate: number, dt: number) => now + (to - now) * (1 - Math.exp(-rate * dt)), toward = (now: number, to: number, by: number) => (now < to ? Math.min(now + by, to) : Math.max(now - by, to))

export class Beast {
  name: Name = 'dog'; f!: Frame; way!: Way; readonly pose: Pose = newPose(); on = false
  /** How large it is against its kind. */ scale = 1
  x = 0; y = 0; z = 0; /** Radians, 0 north, clockwise. */ yaw = 0; speed = 0; private rate = 0
  /** Where it lives, and how far it goes from there. */ homeX = 0; homeZ = 0; roam = 7
  doing: Doing = 'stand'; private left = 9; private stepIn = 5; private goal = false; private gx = 0; private gz = 0; private hurry = 0; private grazing = 0
  /** Seconds that it still looks at the visitor, and how much it does. */ private watch = 0; private seen = 0; private calmed = 0; private looks = 0; private told = 0
  /** 0..1 how much of it is there, and how much it should be. */ shown = 0; there = true
  private phase = 0; private hold_ = 0; private slopeF = 0; private slopeS = 0; private still = false; private drive = 0; private curve = 0; private probe = 0
  /** For each foot: where it is, where it left, whether it is in the air, and whether its turn was on. */ readonly feet = new Float64Array(4 * 6); private readonly air = [false, false, false, false]; private readonly was = [false, false, false, false]; private readonly own = new Float32Array(4)
  /** Seconds since it fell, -1: it lives. */ fell = -1
  /** So many seconds it still calls. */ private calls = 0
  /** Points that shots took of it, and when the last one did. */ hurt = 0; hurtAt = 0; /** The foot that it spares, -1: none. */ lame = -1
  /** Runs from there until it is so far away; `start`: seconds until it does. */ private fromX = 0; private fromZ = 0; private until = 0; private start = 0
  /** It attacks the visitor for so many seconds more. First it growls and looks: `threat` seconds. */ rage = 0; threat = 0; private bit = 0; private round = 0; private way_ = 0; private jolt = 0; private lunge = 0; /** Seconds in which it does not begin a fight. */ private peace = 0
  /** It has bitten just now. Whoever reads it sets it back. */ bites = false
  get fights(): Fights | undefined { return PREY[this.name].fights }
  get angry(): boolean { return this.rage > 0 }
  private s = 1; private tailAt = 0; private tailFor = 0; private earAt = 0; private earOf = 0; private reachAt = 4; private own1 = 0
  /** How the ground rises to its right and to its front, metres for a metre. */ get slopeSide(): number { return Math.tan(this.slopeS) } get slopeAlong(): number { return Math.tan(this.slopeF) }
  /** Room that it needs around its middle. */ get wide(): number { return this.f.h * 0.72 * this.scale }
  /** Its own lots: always the same row for the same animal. */
  private lot(): number { this.s = (this.s + 0x6d2b79f5) | 0; let n = Math.imul(this.s ^ (this.s >>> 15), 1 | this.s); n = (n + Math.imul(n ^ (n >>> 7), 61 | n)) ^ n; return ((n ^ (n >>> 14)) >>> 0) / 4294967296 }

  put(name: Name, f: Frame, seed: number, x: number, z: number, yaw: number, doing: Doing, a: Around): void {
    Object.assign(this.pose, { sink: 0, pitch: 0, roll: 0, shift: 0, bend: 0, neck: 0, neckYaw: 0, head: 0, headYaw: 0, headRoll: 0, jaw: 0, ears: 0, earL: 0, earR: 0, tail: 0, tailUp: 0, breath: 0, lie: 0, side: 0, sit: 0, curl: 0, curlSide: 0 })
    this.name = name; this.f = f; this.way = WAYS[name]; this.s = seed | 0; this.x = this.homeX = x; this.z = this.homeZ = z; this.yaw = yaw; this.y = a.height(x, z) ?? 0; this.speed = this.rate = this.watch = this.looks = this.hurry = this.calmed = this.seen = this.told = 0; this.calls = 0; this.goal = false; this.shown = 0; this.there = true; this.on = true; this.phase = 0; this.grazing = 0; this.still = false; this.roam = 6; this.fell = -1; this.lame = -1; this.hurt = this.until = this.start = this.rage = this.threat = this.bit = this.round = this.jolt = this.lunge = this.peace = 0; this.bites = false
    this.doing = doing; this.left = 14 + 50 * this.lot(); this.stepIn = (this.way.steps ?? 10) * (0.3 + this.lot()); this.pose.hand = this.lot() < 0.5 ? -1 : 1; this.pose[doing === 'lie' || doing === 'side' || doing === 'sit' ? doing : 'sink'] = doing === 'graze' || doing === 'stand' ? 0 : 1; if (doing === 'graze') this.grazing = 1; this.own1 = this.lot(); this.tailAt = a.time + 3 * this.lot(); this.earAt = a.time + 4 * this.lot(); this.reachAt = a.time + 6 * this.lot()
    // Nobody stands with all four feet in line.
    for (let n = 0; n < 4; n++) { this.own[n] = (this.lot() - 0.5) * 0.13 * f.h * (name === 'elephant' ? 1.6 : 1); this.air[n] = this.was[n] = false; this.home(n, 0); const o = n * 6; this.feet[o] = hx; this.feet[o + 1] = a.height(hx, hz) ?? this.y; this.feet[o + 2] = hz }
    this.lean(a)
    if (doing === 'graze') { this.pose.neck = f.low; this.pose.head = f.lowHead }
  }
  /** Where a foot belongs when the body is `ahead` seconds further. Into hx, hz. */
  private home(n: number, ahead: number): void {
    const [a, b] = this.f.foot[n >> 1], x = (n & 1 ? a : -a) * this.scale, z = (b + this.own[n]) * this.scale, w = this.yaw + this.rate * ahead, c = Math.cos(w), s = Math.sin(w); hx = this.x + Math.sin(this.yaw + this.rate * ahead * 0.5) * this.speed * ahead + x * c - z * s; hz = this.z - Math.cos(this.yaw + this.rate * ahead * 0.5) * this.speed * ahead + x * s + z * c
  }
  /** The ground under it: its height in the middle, and how it rises to the front and to the right. */
  private lean(a: Around): void {
    const l = this.f.h * 0.42, w = this.f.h * 0.2, s = Math.sin(this.yaw), c = Math.cos(this.yaw), y = this.y, front = a.height(this.x + s * l, this.z - c * l) ?? y, back = a.height(this.x - s * l, this.z + c * l) ?? y, right = a.height(this.x + c * w, this.z + s * w) ?? y, left = a.height(this.x - c * w, this.z - s * w) ?? y
    this.y = (front + back) / 2; this.slopeF = Math.atan2(front - back, 2 * l); this.slopeS = Math.atan2(right - left, 2 * w)
  }
  /** Goes there. `hurry`: 0 calm .. 1 as fast as it can. */
  go(x: number, z: number, hurry = 0): void { this.gx = x; this.gz = z; this.goal = true; this.hurry = hurry; this.left = Math.max(this.left, 6) }
  get going(): boolean { return this.goal }
  get fast(): boolean { return (this.goal && this.hurry > 0.5) || this.start > 0 }
  /** Away from a point, or along a direction, to a place where it may be. */
  leave(fromX: number, fromZ: number, far: number, hurry: number, a: Around): boolean {
    const base = Math.atan2(this.x - fromX, -(this.z - fromZ))
    for (let i = 0; i < 9; i++) { const w = base + ((i & 1 ? 1 : -1) * Math.ceil(i / 2) * 0.42), s = Math.sin(w), c = -Math.cos(w); let ok = true; for (const t of THIRDS) if (!a.free(this.x + s * far * t, this.z + c * far * t, this, hurry > 0.5 && t < 1)) { ok = false; break } if (ok) { this.go(this.x + s * far, this.z + c * far, hurry); return true } }
    return false
  }
  /** Something loud or strange: it looks there for a while. */
  startle(seconds: number): void { this.watch = Math.max(this.watch, seconds); this.told = 1 }

  /** Something terrible there: it runs until it is `far` metres away. `wait`: not all of them start in the same moment. */
  flee(x: number, z: number, far: number, wait = 0): void { if (this.fell >= 0 || this.rage > 0) return; this.fromX = x; this.fromZ = z; if (this.until <= 0) this.start = Math.max(wait, 0.01); this.until = far; this.startle(4) }
  /** It attacks. `growls`: so long it only threatens. */
  attack(seconds: number, growls: number): void { if (this.fell >= 0 || !this.fights) return; if (this.rage <= 0) { this.threat = growls; this.bit = this.round = 0 } this.rage = Math.max(this.rage, seconds); this.until = this.start = 0 }
  /** It has enough, or there is nobody any more: it walks away. */
  calm(a: Around): void { if (this.rage <= 0) return; this.rage = this.threat = 0; this.goal = false; this.hurry = 0; this.peace = 14; this.leave(a.x, a.z, 16, 0.3, a) }
  /** A shot hit it, and it lives. */
  flinch(leg: boolean): void { this.jolt = 1; if (leg && this.lame < 0) this.lame = Math.min(3, Math.floor(this.lot() * 4)) }
  /** What an angry one does: it comes, around what stands in its way, and bites. */
  private hunt(dt: number, a: Around, far: number): void {
    this.rage -= dt; this.bit -= dt; this.doing = 'stand'; this.left = Math.max(this.left, 8); this.watch = 2; this.told = 1
    if (!a.prey || far > (this.hurt ? 180 : 95) || this.rage <= 0 || (this.threat > 0 && !this.hurt && far > 14)) { this.calm(a); return }
    this.hurry = 1; this.gx = a.x; this.gz = a.z; this.goal = true; const h = this.f.h * this.scale
    if (this.threat > 0) { this.threat -= dt; this.hurry = 0; return }
    if (far < 0.75 + h * 1.05) {
      // Near enough: it turns to them, jumps and bites.
      this.round = 0; const off = Math.abs(wrap(Math.atan2(a.x - this.x, -(a.z - this.z)) - this.yaw)); if (this.bit <= 0 && off < 0.8) { this.bit = 1.7; this.lunge = 0.55; this.bites = true }
      return
    }
    // Something stands before it: the nearest way past, for a moment.
    if ((this.round -= dt) <= 0) {
      const to = Math.atan2(a.x - this.x, -(a.z - this.z)), look = Math.min(far, 2.4 + this.speed * 0.35); this.way_ = 0; this.round = 0.16
      for (let i = 0; i < 9; i++) { const w = (i & 1 ? 1 : -1) * Math.ceil(i / 2) * 0.4; if (a.free(this.x + Math.sin(to + w) * look, this.z - Math.cos(to + w) * look, this, true)) { this.way_ = w; if (i) this.round = 0.45; break } if (i === 8) { this.rage -= 1.2; this.way_ = 9 } }
    }
    if (this.way_ === 9) this.goal = false; else if (this.way_) { const to = Math.atan2(a.x - this.x, -(a.z - this.z)) + this.way_; this.gx = this.x + Math.sin(to) * 6; this.gz = this.z - Math.cos(to) * 6 }
  }

  /** It calls: it lifts its head from the grass and opens its mouth. */
  call(seconds: number): void { this.calls = seconds }

  /** It falls on its side and lies there. After a while it is gone. */
  fall(): void { if (this.fell >= 0) return; this.fell = 0; this.rage = this.threat = this.until = this.start = 0; this.bites = false; this.goal = false; this.hurry = this.watch = this.looks = this.told = 0; this.doing = 'side' }
  private lying(dt: number): void {
    const p = this.pose; this.fell += dt; if (this.fell > LIES) this.there = false; this.shown = toward(this.shown, this.there ? 1 : 0, dt / 1.4); this.speed = ease(this.speed, 0, 9, dt); this.rate = 0
    p.side = Math.min(1, p.side + dt * (0.7 + 3.4 * p.side)); p.lie = toward(p.lie, 0, dt * 2); p.sit = toward(p.sit, 0, dt * 2); p.pitch = this.slopeF; p.roll = this.slopeS * p.side
    for (const k of LOOSE) p[k] = ease(p[k], k === 'neck' ? -0.3 : k === 'head' ? -0.12 : k === 'jaw' ? 0.1 : 0, 5, dt); for (let n = 0; n < 4; n++) p.feet[n * 5 + 3] = p.feet[n * 5 + 4] = 0
  }

  update(dt: number, a: Around): void {
    if (this.fell >= 0) return this.lying(dt)
    const { f, way, pose: p } = this, h = f.h, root = Math.sqrt(h), dx = a.x - this.x, dz = a.z - this.z, far = Math.hypot(dx, dz), down = Math.max(p.lie, p.side, p.sit), asleep = this.doing === 'side' || (a.night > 0.6 && this.doing === 'lie')
    this.shown = toward(this.shown, this.there ? 1 : 0, dt / 1.4)
    // ---- what it notices ----
    this.calmed -= dt; const aware = way.aware * (asleep ? 0.55 : 1)
    if (far < aware && this.calmed <= 0) { this.watch = 3 + 5 * this.lot(); this.calmed = this.watch + 5 + 9 * this.lot(); this.told = 1 }
    if (far < aware * 0.45 && far < this.seen - 1) { this.watch = Math.max(this.watch, 2.5) } this.seen = far < this.seen ? far : ease(this.seen, far, 0.4, dt)
    this.watch -= dt; const leave = way.leave * (asleep ? 0.7 : 1), fights = this.fights
    if (fights?.near && a.prey && this.rage <= 0 && far < fights.near && this.until <= 0 && (this.peace -= dt) <= 0) this.attack(14, 1.5)
    if (this.rage > 0) this.hunt(dt, a, far)
    else if (this.start > 0) { if ((this.start -= dt) <= 0 && !this.leave(this.fromX, this.fromZ, Math.min(Math.max(this.until * 0.55, 9), 26), 1, a) && !this.leave(this.fromX, this.fromZ, 8, 1, a)) this.until = 0 }
    else if (this.until > 0 && !this.goal) { if (Math.hypot(this.x - this.fromX, this.z - this.fromZ) >= this.until) { this.until = 0; this.homeX = this.x; this.homeZ = this.z; this.watch = 5 } else if (!this.leave(this.fromX, this.fromZ, 14, 1, a) && !this.leave(this.fromX, this.fromZ, 6, 1, a)) this.until = 0 }
    if (far < leave && !this.goal && this.rage <= 0) { this.watch = 2; this.told = 1; if (down > 0) { this.doing = 'stand'; this.left = 15 + 25 * this.lot() } this.leave(a.x, a.z, way.wild ? 22 + 8 * this.lot() : 4.5 + 2 * this.lot(), way.wild ? 1 : far < leave * 0.4 ? 0.35 : 0.12, a) }
    // ---- what it does next ----
    this.left -= dt; this.stepIn -= dt
    if (this.left < 0 && !this.goal && this.watch < 0) { this.doing = choose(this.name, a.night, this.lot()); this.left = (this.doing === 'lie' || this.doing === 'side' ? 70 : 24) * (0.6 + 1.2 * this.lot()) }
    if (this.stepIn < 0 && !this.goal && down < 0.05 && this.watch < 0) {
      this.stepIn = (way.steps ?? 10) * (0.5 + this.lot()); const back = Math.hypot(this.homeX - this.x, this.homeZ - this.z) > this.roam, w = back ? Math.atan2(this.homeX - this.x, this.z - this.homeZ) : this.yaw + (this.lot() - 0.5) * 2.2, l = h * (0.7 + 2 * this.lot()) + 0.3, x = this.x + Math.sin(w) * l, z = this.z - Math.cos(w) * l; if (!a.calm && a.free(x, z, this)) this.go(x, z)
    }
    // ---- getting up and lying down ----
    const up = this.goal || this.fast || this.rage > 0 || (far < leave && !asleep), slow = (this.fast || this.rage > 0 ? 2.4 : 1) / (0.9 + 0.8 * root), rests = this.speed < 0.02 && !this.air.includes(true)
    p.lie = toward(p.lie, !up && rests && this.doing === 'lie' ? 1 : 0, dt * slow); p.sit = toward(p.sit, !up && rests && this.doing === 'sit' ? 1 : 0, dt * slow * 1.3); p.side = toward(p.side, !up && rests && this.doing === 'side' && (p.side > 0 || p.lie < 0.02) ? 1 : 0, dt * slow * 0.8)
    const lie = soft(0, 1, p.lie)
    // ---- the way ----
    let want = 0, turn = 0; const walk = (way.walk ?? 0.86) * root * (0.92 + 0.16 * this.own1), mad = this.rage > 0 && this.threat <= 0, hale = this.lame >= 0 ? 0.62 : this.hurt > 0 ? 0.86 : 1, run = hale * (mad ? this.fights!.charge : (way.run ?? (way.wild ? 4.6 : 3.1)) * root)
    if (this.goal && down < 0.12) {
      const ex = this.gx - this.x, ez = this.gz - this.z, d = Math.hypot(ex, ez), err = wrap(Math.atan2(ex, -ez) - this.yaw)
      if (this.rage > 0) { const near = far < 0.55 + h * 0.95; want = near ? 0 : (this.threat > 0 ? 0.3 * walk : run) * clamp(1.35 - Math.abs(err) * 0.8, 0.15, 1); turn = clamp(err * 2.6, -1, 1) * (3 / Math.max(root, 0.6)) }
      else if (d < h * 0.22 + this.speed * 0.25) { this.goal = false; this.hurry = 0 }
      else { const top = this.hurry > 0.05 ? mix(walk, run, this.hurry) : walk * (this.doing === 'graze' ? 0.62 : 1); want = Math.min(top, 0.25 * walk + d * 1.1) * clamp(1.25 - Math.abs(err) * 0.95, 0.12, 1); turn = clamp(err * 2.2, -1, 1) * ((this.hurry > 0.3 ? 2.6 : 1.15) / Math.max(root, 0.6)) }
      if (want > 0 && this.rage <= 0 && (this.probe -= dt) < 0 && (this.probe = 0.2) && !a.free(this.x + Math.sin(this.yaw) * (h * 0.5 + this.speed * 0.4), this.z - Math.cos(this.yaw) * (h * 0.5 + this.speed * 0.4), this, this.hurry > 0.5) && Math.abs(err) < 0.6) { this.goal = false; want = 0 }
    }
    this.speed = toward(this.speed, want, dt * root * (this.hurry > 0.3 ? 4.5 : 1.3)); this.rate = ease(this.rate, turn * clamp(this.speed / (0.3 * walk), this.rage > 0 && this.goal ? 0.5 : 0, 1), 5, dt); if (Math.abs(this.rate) < 1e-4) this.rate = 0
    this.yaw = wrap(this.yaw + this.rate * dt); this.x += Math.sin(this.yaw) * this.speed * dt; this.z -= Math.cos(this.yaw) * this.speed * dt
    this.steps(dt, a, walk)
    // ---- how it holds itself ----
    const q = clamp(this.speed / walk, 0, 1), fast = soft(1.3, 2.6, this.speed / walk), beat = this.phase * TURN, t = a.time + this.own1 * 40, less = a.calm ? 0.35 : 1
    p.sink = f.h * (0.008 * q * Math.cos(beat * 2) + fast * (0.03 + 0.02 * Math.cos(beat * 2 + 0.6))); p.shift = f.h * 0.012 * q * (1 - fast) * Math.sin(beat); this.curve = ease(this.curve, clamp(-this.rate * 0.5, -0.45, 0.45), 4, dt); p.bend = this.curve + 0.04 * q * (1 - fast) * Math.sin(beat)
    this.calls -= dt; this.grazing = ease(this.grazing, this.doing === 'graze' && this.watch < 0 && this.calls <= 0 && !this.fast && down < 0.1 ? (this.goal ? 0.86 : 1) : 0, this.hurry > 0.3 ? 5 : 1.9 / root, dt)
    const g = soft(0, 1, this.grazing), looking = this.watch > 0 && down < 1.01 ? 1 : 0; this.looks = ease(this.looks, looking * (this.speed > walk * 1.3 ? 0.2 : 1), 2.6 / root ** 0.5, dt)
    p.pitch = this.slopeF * (1 - 0.15 * (1 - lie)) - (f.bow / h) * 1.15 * g; p.sink += f.bow * 0.5 * g; p.roll = this.slopeS * Math.max(p.lie, p.side, p.sit * 0.7)
    // Where the visitor is, seen from its head.
    const to = wrap(Math.atan2(dx, -dz) - this.yaw), turned = -clamp(to, -1.75, 1.75) * this.looks * (Math.abs(to) > 2.5 ? 0.5 : 1) * (1 - p.side * 0.85), lift = clamp(Math.atan2(a.y - this.y - h * 1.1, far), -0.35, 0.5) * this.looks
    const idle = (Math.sin(t * 0.23) + 0.6 * Math.sin(t * 0.41 + 2)) * 0.28 * (1 - this.looks) * less, sleepy = asleep && this.looks < 0.3 ? 1 : 0; this.drive = ease(this.drive, sleepy, 0.8, dt)
    const alert = this.looks * 0.16 + (this.told ? this.looks * 0.06 : 0), nod = 0.045 * q * (1 - fast) * Math.sin(beat * 2 + 0.9) - fast * (0.12 + 0.05 * Math.sin(beat * 2)), low = -0.2 * lie * this.drive - 0.06 * q
    p.neck = mix(alert + nod + low + 0.02 * Math.sin(t * 0.9) * less, f.low * (this.goal ? 0.94 : 1) + 0.03 * Math.sin(t * 2.1) * less, g) - p.side * (0.3 - 0.42 * this.looks) - p.sit * 0.12
    p.head = mix(lift + 0.35 * nod - 0.12 * this.drive * lie + p.neck * 0.25, f.lowHead + 0.07 * Math.sin(t * 5.2) * less * (this.goal ? 0.2 : 1), g) - p.side * 0.12
    p.neckYaw = ease(p.neckYaw, (turned * 0.62 + idle * 0.55) * (1 - g * 0.55) + g * 0.22 * Math.sin(t * 0.7) - p.side * p.hand * (0.1 - 0.28 * this.looks), 5, dt); p.headYaw = ease(p.headYaw, turned * 0.42 + idle * 0.45 * (1 - g), 6, dt); p.headRoll = p.headYaw * 0.12
    // Chewing: bites while it grazes, and round and round while it rests.
    const chew = g > 0.7 ? Math.max(0, Math.sin(t * 9)) * 0.13 : way.chews && this.looks < 0.6 && this.speed < 0.1 && Math.sin(t * 0.31) > -0.4 ? (0.5 + 0.5 * Math.sin(t * 6.4)) * 0.12 : 0; p.jaw = ease(p.jaw, this.calls > 0 ? 0.3 : chew * less + fast * 0.06, 14, dt)
    // Ears turn to what it looks at, and flick at flies.
    if (a.time > this.earAt) { this.earAt = a.time + 0.7 + 5 * this.lot(); this.earOf = this.lot() < 0.5 ? 0 : 1 } const flick = Math.max(0, 1 - Math.abs(this.earAt - a.time - 0.35) / 0.16) * (Math.sin(t * 40) * 0.5 + 0.5) * less * (1 - this.drive * 0.6)
    p.earL = ease(p.earL, this.earOf ? 0 : -flick, 30, dt); p.earR = ease(p.earR, this.earOf ? -flick : 0, 30, dt); p.ears = ease(p.ears, this.name === 'elephant' ? -0.35 + 0.75 * Math.sin(t * 1.5) * less : this.looks * 0.8 - fast * 1.2 - this.drive * 0.3, 5, dt)
    // The tail: against flies, or for joy.
    if (a.time > this.tailAt) { this.tailFor = 1.2 + 2.4 * this.lot(); this.tailAt = a.time + this.tailFor + 1.5 + 7 * this.lot() } this.tailFor -= dt
    const paws = f.spec.foot === 'paw', short = h < 1 || this.name === 'reindeer', wag = this.name === 'dog' ? this.looks * (far < 6 ? 0.55 : 0.15) * Math.sin(t * 17) * (1 - p.side * 0.7) : this.name === 'cat' ? 0.35 * Math.sin(t * 1.3) : this.tailFor > 0 ? clamp(this.tailFor * 2, 0, 1) * Math.sin(t * (short ? 22 : 5.4)) * (short ? 0.4 : 0.85) : 0.05 * Math.sin(t * 1.1)
    p.tail = ease(p.tail, wag * less * (1 - lie * (paws ? 0.3 : 0.75)), 16, dt); p.tailUp = ease(p.tailUp, fast * (paws ? -0.3 : 0.75) - (paws ? 0.9 * p.side + 0.22 * p.sit * (this.name === 'cat' ? 0 : 1) : 0), 4, dt)
    p.breath = (0.012 + 0.012 * lie + 0.022 * p.side + 0.02 * fast) * Math.sin(t * (1.9 + 3 * fast) / Math.max(root, 0.55))
    if (f.spec.hose) {
      // The trunk of an elephant feels over the ground, takes something up and brings it to the mouth.
      if (a.time > this.reachAt + 5) this.reachAt = a.time + 5 * this.lot(); const r = a.time - this.reachAt, bring = this.doing === 'graze' && r > 0 ? soft(0, 1.6, r) * soft(4.6, 3.2, r) : 0; p.curl = ease(p.curl, bring * 1.75 + 0.1 + 0.1 * Math.sin(t * 0.8) - this.looks * 0.25, 4, dt); p.curlSide = ease(p.curlSide, (1 - bring) * 0.22 * Math.sin(t * 0.6) * less, 3, dt); this.pose.head = lift * 0.4 + nod * 0.6 - 0.08 * g; this.pose.neck = alert * 0.6 + nod - 0.1 * g; p.pitch = this.slopeF; p.sink -= f.bow * 0.5 * g
    }
    if (this.watch < 0) this.told = 0
    // Hurt: it starts when a shot hits it, and dips on the leg that it spares. Angry: ears back, teeth, and a jump to bite.
    if (this.jolt > 0) { this.jolt = Math.max(0, this.jolt - dt * 3.2); const j = Math.sin(this.jolt * Math.PI) * h; p.sink += 0.05 * j; p.bend += 0.12 * Math.sin(this.jolt * 9) * this.jolt; p.neck += 0.25 * this.jolt }
    if (this.lame >= 0 && q > 0.05) { const dip = Math.max(0, Math.sin(beat + (this.lame & 1 ? 0 : Math.PI))) * q; p.sink += 0.035 * h * dip; p.pitch += (this.lame < 2 ? -0.07 : 0.05) * dip; p.roll += (this.lame & 1 ? 0.07 : -0.07) * dip }
    if (this.rage > 0) { p.ears = ease(p.ears, -1.1, 9, dt); p.jaw = Math.max(p.jaw, this.threat > 0 ? 0.2 : 0.1); if (this.threat > 0) { p.neck -= 0.16; p.sink += 0.03 * h } }
    if (this.lunge > 0) { this.lunge -= dt; const l = Math.sin(clamp(1 - this.lunge / 0.55, 0, 1) * Math.PI); p.pitch += 0.3 * l; p.sink -= 0.07 * h * l; p.neck += 0.1 * l; p.jaw = Math.max(p.jaw, 0.42 * l) }
    if (rests && !this.goal) { if (!this.still) { this.lean(a); this.still = true } } else { this.still = false; this.lean(a) }
    // The feet as the body sees them.
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw)
    for (let n = 0; n < 4; n++) { const o = n * 6, x = this.feet[o] - this.x, z = this.feet[o + 2] - this.z; p.feet[n * 5] = (x * c + z * s) / this.scale; p.feet[n * 5 + 1] = (this.feet[o + 1] - this.y) / this.scale; p.feet[n * 5 + 2] = (z * c - x * s) / this.scale }
  }
  /** The feet: each stands where it came down until it is its turn; then it goes to where the body will need it. */
  private steps(dt: number, a: Around, walk: number): void {
    const { f, pose: p } = this, h = f.h, v = this.speed, fast = clamp((v / walk - 1.3) / 1.4, 0, 1), duty = mix(0.66, 0.44, fast), per = v / (h * (0.62 + 0.4 * Math.min(v / walk, 1) + 0.33 * Math.max(0, v / walk - 1))), beat = Math.max(per, 0.62 / Math.sqrt(h)), stiff = f.spec.foot === 'column' ? 0.3 : f.spec.foot === 'pad' ? 0.55 : 1
    let need = v > 0.02; if (!need) for (let n = 0; n < 4; n++) { this.home(n, 0); if (this.air[n] || Math.hypot(hx - this.feet[n * 6], hz - this.feet[n * 6 + 2]) > 0.09 * h) { need = true; break } }
    if (need) { if (this.hold_ <= 0) this.phase = duty - 0.02; this.hold_ = 0.3; this.phase = frac(this.phase + beat * dt) } else this.hold_ -= dt
    for (let n = 0; n < 4; n++) {
      // Hind left, front left, hind right, front right. Faster: the crossing pairs together.
      const off = n === 2 ? 0 : n === 0 ? mix(this.way.pace ? 0.12 : 0.25, 0.5, fast) : n === 3 ? 0.5 : mix(this.way.pace ? 0.62 : 0.75, 1, fast), at = frac(this.phase - off), turnOn = at >= duty, o = n * 6, F = this.feet
      if (turnOn && !this.was[n] && need && !this.air[n]) { this.home(n, 0); if (v > 0.02 || Math.hypot(hx - F[o], hz - F[o + 2]) > 0.05 * h) { this.air[n] = true; F[o + 3] = F[o]; F[o + 4] = F[o + 1]; F[o + 5] = F[o + 2] } }
      this.was[n] = turnOn; let flex = 0, turn = 0
      if (this.air[n]) {
        const s = turnOn ? (at - duty) / (1 - duty) : 1, rest = ((1 - s) * (1 - duty)) / beat; this.home(n, rest + (v > 0.02 ? (duty / beat) * 0.5 : 0)); const y = a.height(hx, hz) ?? this.y, e = s * s * (3 - 2 * s), hop = Math.sin(Math.PI * Math.min(s * 1.06, 1)), high = h * (0.055 + 0.03 * clamp(v / walk, 0, 1) + 0.06 * fast) * (f.spec.foot === 'column' ? 0.8 : 1)
        F[o] = mix(F[o + 3], hx, e); F[o + 2] = mix(F[o + 5], hz, e); F[o + 1] = mix(F[o + 4], y, e) + hop * high; flex = hop * (n < 2 ? 0.75 + 0.6 * fast : 0.25 + 0.5 * fast) * mix(1, stiff, 0.6); turn = -hop * (n < 2 ? 1.15 : 0.8) * stiff - 0.45 * stiff * soft(0.35, 0, s)
        if (!turnOn) { F[o] = hx; F[o + 1] = y; F[o + 2] = hz; this.air[n] = false; flex = turn = 0 }
      } else if (v > 0.05) turn = -0.45 * stiff * soft(0.72, 1, at / duty)
      p.feet[n * 5 + 3] = flex; p.feet[n * 5 + 4] = turn
    }
  }
  /** The foot stands on the ground. */ planted(n: number): boolean { return !this.air[n] }
  /** The zero point of the land moved. */
  moved(x: number, z: number): void { this.x += x; this.z += z; this.homeX += x; this.homeZ += z; this.fromX += x; this.fromZ += z; this.gx += x; this.gz += z; for (let o = 0; o < 24; o += 6) { this.feet[o] += x; this.feet[o + 3] += x; this.feet[o + 2] += z; this.feet[o + 5] += z } }
  /** Closer to the camera than this it blocks the way. Metres from a point to its body. */
  gap(x: number, z: number): number { const s = Math.sin(this.yaw), c = -Math.cos(this.yaw), dx = x - this.x, dz = z - this.z, l = this.f.h * 0.5 * this.scale, k = clamp(dx * s + dz * c, -l, l); return Math.hypot(dx - s * k, dz - c * k) - this.f.h * 0.22 * this.scale }
}
/** What it does, by a lot from 0 to 1. At night most of them lie. */
export function choose(name: Name, night: number, lot: number): Doing {
  const d = WAYS[name].does, by = (k: Doing) => (d[k] ?? 0) * (night > 0.5 ? (k === 'lie' || k === 'side' ? 6 : 0.4) : 1); let sum = 0; for (const k of ALL) sum += by(k)
  lot *= sum; for (const k of ALL) { lot -= by(k); if (lot < 0) return k } return 'stand'
}
let hx = 0, hz = 0
/** Seconds that a fallen one lies there. */
export const LIES = 20
const LOOSE = ['sink', 'shift', 'bend', 'neck', 'neckYaw', 'head', 'headYaw', 'headRoll', 'jaw', 'ears', 'earL', 'earR', 'tail', 'tailUp', 'breath', 'curl', 'curlSide'] as const
const THIRDS = [0.3, 0.62, 1], ALL: Doing[] = ['graze', 'stand', 'lie', 'side', 'sit']
