/**
 * The mind of a made animal: where it wants to go, whom it avoids, what it hunts, whom it follows. Pure numbers, no three.js: a test plays it.
 * It never goes where it may not be, and it is never stuck: what blocks its way is passed on one side, and after some seconds it wants something else.
 */
import type { AnimalLife, Does } from './life'
import { walkOf, type Moves } from './gait'

/** Another animal: one of the map, or a made one. `r`: the room around its middle. */
export interface Other { key: string; x: number; y: number; z: number; r: number; high: number; speed: number; hunts: boolean; /** It belongs to somebody. */ pet: boolean; flies: boolean; dead: boolean }
export interface Person { x: number; y: number; z: number; speed: number }
/** The visitor, for their pets. `heading`: where they go, or look. */
export interface Owner extends Person { heading: number; drives: boolean }
/** Half of its width, and of its length. */
export interface Car { x: number; z: number; heading: number; speed: number; wide: number; long: number }
/** What it has to know of the world at this moment. */
export interface World {
  time: number; night: number; calm: boolean
  /** Metres of the land, a road or a bridge, for somebody at this height. null: no land. */ floor: (x: number, z: number, y: number) => number | null
  /** Something so wide can be there: no house, no tree, no deep water. */ open: (x: number, z: number, r: number, y: number, high: number) => boolean
  /** Metres that are free of walls and other solid things in a direction. */ clear: (x: number, y: number, z: number, dx: number, dz: number, far: number, by: Creature) => number
  /** The highest roof near a line, or -Infinity. */ roof: (x0: number, z0: number, x1: number, z1: number, more: number) => number
  /** The camera sees this point. */ seen: (x: number, y: number, z: number) => boolean
  people: readonly Person[]; cars: readonly Car[]; others: readonly Other[]; owner: Owner | null
  /** It has caught something. */ bite: (by: Creature, key: string) => void
}
const TURN = 2 * Math.PI, wrap = (a: number) => a - TURN * Math.round(a / TURN), clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v), toward = (now: number, to: number, by: number) => (now < to ? Math.min(now + by, to) : Math.max(now - by, to)), ease = (now: number, to: number, rate: number, dt: number) => now + (to - now) * (1 - Math.exp(-rate * dt))
/** Seconds: a fallen one lies so long, needs this to fade, and is back at its home after so many. */
export const LIES = 20, FADE = 1.5, BACK = 120
/** Metres: so far a hunter looks for something, and farther than this from its owner a pet is lost. */
export const SCENT = 60, LOST = 40
/** Where else it can go when the straight way is not free, radians. */
const WAYS = [0.35, 0.7, 1.1, 1.55, 2.05, 2.6]

export class Creature implements Moves {
  x = 0; y = 0; z = 0; yaw = 0; speed = 0; does: Does = 'stands'; bank = 0; climb = 0; flaps = 0; looks = 0; lookX = 0; lookY = 0; lookZ = 0; joy = 0; hand = 1; calls = 0
  /** 0..1: how much of it is there. */ shown = 1; /** Counts up when it is suddenly somewhere else. */ jumps = 0
  readonly walk: number; readonly run: number; /** Room around its middle, metres from the middle to its mouth, and so far it goes from its home. */ readonly r: number; readonly front: number; readonly roam: number
  /** Metres a second in the air, how high it circles, and how wide. */ readonly air: number; readonly over: number; readonly round: number
  homeX = 0; homeZ = 0; homeYaw = 0; private s: number; private readonly root: number; private readonly steep: number
  // ---- its way
  private going = false; private gx = 0; private gz = 0; private top = 1; private close = 0.3; private hurry = false; private aim = NaN; private probe = 0; private best = 1e9; private stuck = 0; private tries = 0; private side = 1; private okX = 0; private okZ = 0; private rise = 0
  // ---- what it does
  private left = 3; private alarm = 0; private bored = 0; private stare = 0; private think = 0
  /** For a hunter: whom it is after, since when, and seconds until it is hungry. */ prey: string | null = null; private mood: 'calm' | 'stalks' | 'chases' | 'bites' | 'eats' = 'calm'; private since = 0; private hungry: number; private gap = 1e9; /** What it caught lies there. */ private foodX = 0; private foodZ = 0
  /** For one that flies. */ private flight: 'down' | 'up' | 'round' | 'lands' = 'down'; private vy = 0; private way = 1; private roofs = -Infinity; private ground = 0; private glide = false; private sees = 1e9
  /** For a pet. */ private stood = 0; private apart = 0; private readonly place: number; private waits = false
  /** Seconds since it fell, -1: it lives. */ fell = -1
  /** A shot sounded, or hit it: so many seconds it runs from there. */ panic = 0; private panicX = 0; private panicZ = 0

  constructor(readonly key: string, readonly life: AnimalLife, /** It belongs to the visitor and follows them. */ public pet: boolean) {
    let h = 2166136261; for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619); this.s = h
    const L = Math.max(life.high, 0.02), long = Math.max(life.long, 0.03); this.root = Math.max(Math.sqrt(L), 0.35); this.walk = walkOf(L); this.run = Math.min((life.hunts ? 3.4 : 2.7) + (life.hunts ? 2.9 : 2.3) * Math.sqrt(L), 16 * L + 0.35); if (pet && L > 0.12) this.run = Math.max(this.run, 6.3)
    this.r = clamp(Math.max(life.wide, long * 0.28), 0.06, 4); this.front = long * 0.5; this.roam = clamp(11 + 9.2 * Math.sqrt(long), 15, 40); this.steep = pet ? 1 : life.legs > 2 || L < 0.5 ? 0.62 : 0.5
    this.air = clamp(4 + 4.4 * Math.sqrt(long * 1.2), 4.5, 13); this.over = clamp(7.5 + 9 * Math.sqrt(long), 8, 25); this.round = clamp((this.air * this.air) / 4.6, 9, 30); this.place = 2.1 + 0.5 * this.lot(); this.side = this.lot() < 0.5 ? -1 : 1; this.hand = this.side; this.hungry = 6 + 14 * this.lot(); this.left = 1 + 4 * this.lot(); this.way = this.side
  }
  /** Its own lots: always the same row for the same one. */
  private lot(): number { this.s = (this.s + 0x6d2b79f5) | 0; let n = Math.imul(this.s ^ (this.s >>> 15), 1 | this.s); n = (n + Math.imul(n ^ (n >>> 7), 61 | n)) ^ n; return ((n ^ (n >>> 14)) >>> 0) / 4294967296 }
  get flies(): boolean { return this.does === 'flies' }
  get alive(): boolean { return this.fell < 0 }
  /** It is after something, and others had better go. */
  get wild(): boolean { return this.life.hunts && !this.pet && !this.life.pet && this.alive && (this.mood === 'chases' || this.mood === 'stalks') }

  put(x: number, z: number, yaw: number, y: number): void { this.x = this.homeX = this.okX = x; this.z = this.homeZ = this.okZ = z; this.yaw = this.homeYaw = wrap(yaw); this.y = this.ground = y; this.speed = 0; this.does = 'stands'; this.going = false }
  /** Its home stands somewhere else now. */
  home(x: number, z: number, yaw: number): void { this.homeX = x; this.homeZ = z; this.homeYaw = wrap(yaw) }
  /** From now on this page moves it: it goes on from where it is, with what it does. */
  takeOver(): void { this.okX = this.x; this.okZ = this.z; this.going = false; this.hurry = false; this.mood = 'calm'; this.prey = null; this.vy = 0; this.left = 1 + 3 * this.lot(); this.hungry = Math.max(this.hungry, 8); this.stood = this.apart = this.alarm = 0; this.ground = this.y; if (this.does === 'flies') { this.flight = 'round'; this.ground = this.y - this.over } else { this.flight = 'down'; if (this.does !== 'dead') { if (this.does !== 'lies' && this.does !== 'sits') this.does = 'stands' } else if (this.fell < 0) this.fell = 0 } }
  /** It runs from a point for so many seconds. A pet stays with its owner. */
  scare(x: number, z: number, seconds: number): void { if (this.pet || this.life.pet || this.fell >= 0) return; this.panicX = x; this.panicZ = z; if (this.panic <= 0) this.think = 0; this.panic = Math.max(this.panic, seconds); this.mood = 'calm'; this.prey = null; this.hungry = Math.max(this.hungry, 20) }
  /** It falls down. A pet never does. */
  fall(): boolean { if (this.pet || this.life.pet || this.fell >= 0) return false; this.drop(); return true }
  /** Another page says so. */
  drop(): void { this.fell = 0; this.does = 'dead'; this.vy = 0; this.going = false; this.prey = null; this.mood = 'calm'; this.hand = this.lot() < 0.5 ? -1 : 1 }
  /** It lies there for a while, and then it fades. `y`: the ground. */
  age(dt: number, y: number | null): void {
    this.fell += dt; this.does = 'dead'; this.speed = ease(this.speed, 0, 5, dt); this.looks = this.bank = this.climb = this.flaps = this.joy = 0; if (y !== null) { if (this.y > y + 0.3) { this.vy -= 9.8 * dt; this.y = Math.max(y, this.y + this.vy * dt) } else this.y = ease(this.y, y, 10, dt) }
    this.shown = this.fell < LIES ? this.shown : Math.min(this.shown, clamp(1 - (this.fell - LIES) / FADE, 0, 1))
  }
  /** It goes on as the same one before it, which was `ago` seconds ago. */
  like(o: Creature, ago: number): void { this.put(o.x, o.z, o.yaw, o.y); this.home(o.homeX, o.homeZ, o.homeYaw); this.does = o.does; this.fell = o.fell < 0 ? -1 : o.fell + ago; this.shown = o.fell < 0 ? 1 : o.shown; this.hungry = o.hungry; if (this.fell >= BACK) this.fell = -1; this.takeOver() }
  /** How a flying one holds itself: from how fast it turns and goes up. */
  leans(rate: number, up: number, dt: number): void { this.bank = ease(this.bank, clamp(Math.atan2(this.speed * rate, 9.8), -0.85, 0.85), 4, dt); this.climb = ease(this.climb, clamp(Math.atan2(up, Math.max(this.speed, 2)) * 0.8, -0.5, 0.7), 4, dt); this.flaps = ease(this.flaps, up > 0.25 || this.speed < this.air * 0.72 ? 1 : up < -0.3 ? 0.04 : 0.6, 4, dt) }
  /** The zero point of the land moved. */
  moved(x: number, z: number): void { this.x += x; this.z += z; this.homeX += x; this.homeZ += z; this.gx += x; this.gz += z; this.okX += x; this.okZ += z; this.lookX += x; this.lookZ += z; this.foodX += x; this.foodZ += z; this.panicX += x; this.panicZ += z }

  // ---------- going ----------

  /** May it be there? Its feet reach the ground, and nobody else is there. */
  private may(x: number, z: number, w: World): boolean {
    if (!w.open(x, z, this.r, this.y, this.life.high)) return false; const d = Math.hypot(x - this.x, z - this.z), y = w.floor(x, z, this.y); if (y === null || Math.abs(y - this.y) > Math.max(0.16, 0.4 * this.life.high) + this.steep * d) return false
    for (const o of w.others) { if (o.key === this.key || o.key === this.prey || o.dead || (o.flies && o.y > this.y + this.life.high + 1)) continue; const room = (o.r + this.r) * 0.85, e = Math.hypot(o.x - x, o.z - z); if (e < room && e < Math.hypot(o.x - this.x, o.z - this.z)) return false }
    for (const p of w.people) { const e = Math.hypot(p.x - x, p.z - z); if (Math.abs(p.y - this.y) < this.life.high + 2 && e < this.r + 0.4 && e < Math.hypot(p.x - this.x, p.z - this.z)) return false }
    return true
  }
  /** Metres that it can go in a direction, up to `far`. */
  private ways(head: number, far: number, w: World): number {
    const s = Math.sin(head), c = -Math.cos(head), each = Math.max(0.3, this.r * 0.7), start = Math.min(each, far); for (let d = start; ; d = Math.min(d + each, far)) { if (!this.may(this.x + s * d, this.z + c * d, w)) return d - each; if (d >= far) break }
    const high = this.y + clamp(this.life.high * 0.7, 0.12, 1.4), nose = Math.max(this.r, this.front * 0.85), reach = far + nose; let free = w.clear(this.x, high, this.z, s, c, reach, this); if (this.r > 0.35) for (const q of [-0.8, 0.8]) free = Math.min(free, w.clear(this.x - c * q * this.r, high, this.z + s * q * this.r, s, c, reach, this)); return free < reach - 1e-3 ? free - nose : far
  }
  /** The direction in which it really goes: the nearest free one. NaN: none. */
  private find(w: World): number {
    const dx = this.gx - this.x, dz = this.gz - this.z, d = Math.hypot(dx, dz), to = Math.atan2(dx, -dz), far = Math.min(Math.max(d - this.close * 0.5, 0.05), this.r + 0.5 + this.speed * 0.75)
    // It stands where it may not be: a house or a tree came to it. The nearest free spot, straight away.
    if (!w.open(this.x, this.z, this.r * 0.9, this.y, this.life.high)) { for (let r = 0.5; r < 8; r += 0.75) for (let i = 0; i < 12; i++) { const a = to + (i * TURN) / 12; if (w.open(this.x + Math.sin(a) * r, this.z - Math.cos(a) * r, this.r, this.y, this.life.high)) { this.out = true; return a } } return NaN } this.out = false
    if (this.ways(to, far, w) >= far - 1e-3) return to
    // First on the side on which it began to go around.
    for (const q of WAYS) for (const k of [this.side, -this.side]) if (this.ways(to + q * k, far, w) >= far - 1e-3) { this.side = k; return to + q * k }
    return this.ways(to + Math.PI, Math.min(far, this.r + 0.4), w) > 0.1 ? to + Math.PI : NaN
  }
  private out = false
  private go(x: number, z: number, top: number, close: number, hurry = false): void { const far = !this.going || Math.hypot(x - this.gx, z - this.gz) > 1.5; this.gx = x; this.gz = z; this.top = top; this.close = close; this.hurry = hurry; if (far) { this.best = 1e9; this.stuck = 0; this.probe = 0 } if (!this.going && (this.does === 'lies' || this.does === 'sits')) this.rise = this.alarm > 0 ? 0.12 : 0.3 + 0.35 * this.root; this.going = true }
  private stop(): void { this.going = false; this.hurry = false }
  /** A step on its way. */
  private goes(dt: number, w: World): void {
    let want = 0, turn = 0; const dx = this.gx - this.x, dz = this.gz - this.z, d = Math.hypot(dx, dz)
    if (this.going && (this.rise -= dt) <= 0) {
      if (d < this.close + (this.hurry ? 0 : this.speed * 0.15)) { this.stop(); this.tries = 0 }
      else {
        if ((this.probe -= dt) <= 0) { this.probe = 0.13; this.aim = this.find(w) } if (d < this.best - 0.25) { this.best = d; this.stuck = 0 } else this.stuck += dt
        if (this.aim === this.aim) { const off = wrap(this.aim - this.yaw); turn = clamp(off * 3.2, -1, 1) * ((this.hurry ? 3.6 : 1.9) / Math.max(this.root, 0.55)); want = Math.min(this.top, this.hurry ? this.top : 0.35 * this.walk + (d - this.close) * 1.5) * clamp(1.3 - Math.abs(off) * 0.95, 0.06, 1) }
      }
    }
    this.speed = toward(this.speed, want, dt * this.root * (want < this.speed ? 9 : this.hurry ? 7 : 2.4)); if (this.speed < 1e-3) this.speed = 0; this.yaw = wrap(this.yaw + turn * dt); const s = Math.sin(this.yaw), c = -Math.cos(this.yaw), x = this.x + s * this.speed * dt, z = this.z + c * this.speed * dt
    // The next 10 cm are looked at once more, for it can turn while it goes.
    if (this.speed > 0) { if (!this.out && Math.hypot(x - this.okX, z - this.okZ) > 0.1) { if (this.may(x, z, w)) { this.okX = x; this.okZ = z } else { this.x = this.okX; this.z = this.okZ; this.speed = 0; this.probe = 0; this.stuck += dt * 2; return this.stands(dt, w) } } else if (this.out) { this.okX = x; this.okZ = z } this.x = x; this.z = z }
    this.stands(dt, w)
  }
  private stands(dt: number, w: World): void { const y = w.floor(this.x, this.z, this.y); if (y !== null) { this.ground = y; this.y = Math.abs(y - this.y) > 2.5 ? y : ease(this.y, y, 10 + this.speed * 4, dt) } }
  /** What one sees of a way: walking or running. */
  private gaits(): void { if (this.speed > 0.03 * this.walk || this.going) this.does = this.speed > this.walk * 1.75 ? 'runs' : 'walks'; else if (this.does === 'walks' || this.does === 'runs') this.does = 'stands' }

  // ---------- what comes first ----------

  /** Out of the way of what drives, in time. */
  private dodge(w: World): boolean {
    for (const c of w.cars) {
      if (Math.abs(c.speed) < 0.8) continue; const k = Math.sign(c.speed), dx = Math.sin(c.heading) * k, dz = -Math.cos(c.heading) * k, x = this.x - c.x, z = this.z - c.z, a = x * dx + z * dz, b = z * dx - x * dz, v = Math.abs(c.speed); if (a < -c.long || a > c.long + 5 + v * 2.4 + this.r || Math.abs(b) > c.wide + this.r + 0.9) continue
      // The side on which it is already, or the other one when a wall stands there.
      const first = b >= 0 ? 1 : -1, way = Math.atan2(dx, -dz); for (const s of [first, -first]) { const head = way + (s * Math.PI) / 2, far = c.wide + this.r + 2 - b * s; if (this.ways(head, Math.min(far, this.r + 1.2), w) < Math.min(far, this.r + 1.2) * 0.9) continue; this.alarm = 1.1; this.go(this.x + Math.sin(head) * far, this.z - Math.cos(head) * far, this.run, 0.25, true); this.probe = 0; return true }
      this.alarm = 0.6; this.go(this.x + dx * 9, this.z + dz * 9, this.run, 0.5, true); return true
    }
    return false
  }
  /** Away from a point, to where it is free. */
  private leave(x: number, z: number, far: number, top: number, hurry: boolean, w: World): void { const a = Math.atan2(this.x - x, z - this.z), near = Math.min(far, this.r + 1.5); for (const q of [0, 0.5, -0.5, 1, -1, 1.5, -1.5]) if (this.ways(a + q * this.side, near, w) >= near - 1e-3) { const h = a + q * this.side; return this.go(this.x + Math.sin(h) * far, this.z - Math.cos(h) * far, top, 0.4, hurry) } this.go(this.x + Math.sin(a) * far, this.z - Math.cos(a) * far, top, 0.4, hurry) }
  private nearest(w: World): { p: Person | null; far: number } { let p: Person | null = null, far = 1e9; for (const q of w.people) { const d = Math.hypot(q.x - this.x, q.z - this.z); if (d < far && Math.abs(q.y - this.y) < 12) { far = d; p = q } } return { p, far } }
  private look(p: { x: number; y: number; z: number } | null, up = 1.55): void { this.looks = p ? 1 : 0; if (p) { this.lookX = p.x; this.lookY = p.y + up; this.lookZ = p.z } }

  /** One moment of its life, when this page moves it. */
  update(dt: number, w: World): void {
    if (this.fell >= 0) return this.lying(dt, w); this.shown = Math.min(1, this.shown + dt / 0.5); this.alarm -= dt; this.panic -= dt; this.joy = ease(this.joy, 0, 3, dt)
    if (this.life.way === 'flies') return this.pet ? this.petAir(dt, w) : this.bird(dt, w)
    if (this.alarm <= 0) { if (!this.dodge(w)) { if (this.pet) this.follow(dt, w); else this.wilds(dt, w) } } else if (this.alarm < 0.5) this.dodge(w)
    this.goes(dt, w); this.gaits(); this.bank = this.climb = this.flaps = 0
  }
  /** Fallen: it lies, fades, and is at its home again after a while. */
  private lying(dt: number, w: World): void {
    this.age(dt, w.floor(this.x, this.z, this.y)); if (this.fell >= BACK) this.revive(w.floor(this.homeX, this.homeZ, this.y) ?? this.y)
  }
  /** It is back at its home. */
  revive(y: number): void { this.fell = -1; this.put(this.homeX, this.homeZ, this.homeYaw, y); this.shown = 0; this.jumps++; this.flight = 'down'; this.left = 4 + 4 * this.lot(); this.hungry = 30 + 30 * this.lot(); this.mood = 'calm' }

  // ---------- at home in the world ----------

  private wilds(dt: number, w: World): void {
    const fear = this.panic > 0 ? { x: this.panicX, y: this.y, z: this.panicZ, high: 1 } : this.life.hunts ? null : this.hunter(w); if (fear) { if (!this.hurry || (this.think -= dt) < 0) { this.think = 0.7; this.leave(fear.x, fear.z, 13 + 4 * this.lot(), this.run, true, w) } this.look(fear, fear.high * 0.5); this.left = 2; return }
    const { p, far } = this.nearest(w); if (this.life.hunts && !this.life.pet && this.hunts(dt, w)) return
    this.notices(dt, p, far); if (p && far < this.r + 1 && !this.hurry) { if (!this.going || Math.hypot(this.gx - p.x, this.gz - p.z) < this.r + 1.4) this.leave(p.x, p.z, this.r + 2 - far + 0.8, this.walk * 1.15, false, w); return }
    this.idles(dt, w, p, far)
  }
  /** It looks at who comes, for a while, and then it is used to them. */
  private notices(dt: number, p: Person | null, far: number): void { const near = 6 + 2.2 * this.r; this.bored -= dt; this.stare -= dt; if (p && far < near && this.bored <= 0) { this.stare = 2.5 + 3 * this.lot(); this.bored = this.stare + 5 + 9 * this.lot() } this.look(p && far < near * 1.3 && this.stare > 0 ? p : null) }
  private hunter(w: World): Other | null { let best: Other | null = null, least = 15; for (const o of w.others) { if (!o.hunts || o.pet || o.dead || o.key === this.key || o.high < this.life.high * 0.4) continue; const d = Math.hypot(o.x - this.x, o.z - this.z) - o.r; if (d < (o.speed > 1.2 ? least : Math.min(least, 5))) { least = d; best = o } } return best }
  private idles(dt: number, w: World, p: Person | null = null, far = 1e9): void {
    if (this.going) { if (this.stuck > 3.5) { this.stop(); this.tries++; this.left = this.tries % 3 ? 0 : 3; this.side = -this.side; /* Something was built around it. */ if (this.tries > 7) { this.tries = 0; this.revive(w.floor(this.homeX, this.homeZ, this.y) ?? this.y) } } return } this.left -= dt; if (this.left > 0) return
    const home = Math.hypot(this.homeX - this.x, this.homeZ - this.z), sleepy = w.night > 0.6 && this.lot() < 0.7, lot = this.lot(), up = this.does === 'lies' || this.does === 'sits'
    if (w.calm) { this.does = lot < 0.5 ? 'stands' : lot < 0.75 && !this.life.hunts ? 'eats' : 'lies'; this.left = 20 + 20 * this.lot(); return }
    if (sleepy && home < this.roam) { this.does = 'lies'; this.left = 30 + 40 * this.lot(); return }
    if (!up && lot < 0.09) { this.does = this.life.legs > 2 && this.lot() < 0.4 ? 'sits' : 'lies'; this.left = 12 + 16 * this.lot(); return } if (lot > 0.78) { this.does = 'stands'; this.left = 2 + 4 * this.lot(); return }
    if (!this.life.hunts && lot > 0.55 && !up) { this.does = 'eats'; this.left = 4 + 7 * this.lot(); return }
    // A few steps. Back home when it has gone far. A hunter may come a little nearer to who stands there, and no more than that.
    const size = 2.5 + 3.5 * this.root, d = size * (0.7 + 1.6 * this.lot()); let a = this.yaw + (this.lot() - 0.5) * 2.4, l = d; if (home > this.roam * 0.7) { a = Math.atan2(this.homeX - this.x, this.z - this.homeZ) + (this.lot() - 0.5) * 0.7; l = Math.min(Math.max(d, home * 0.5), home) } else if (this.life.hunts && p && far < 20 && far > this.r + 6 && lot < 0.14) { a = Math.atan2(p.x - this.x, this.z - p.z); l = Math.min(d, far - this.r - 4.5) }
    for (const q of [0, 0.7, -0.7, 1.5, -1.5, 2.3, -2.3, Math.PI]) { const h = a + q, x = this.x + Math.sin(h) * l, z = this.z - Math.cos(h) * l; if (Math.hypot(x - this.homeX, z - this.homeZ) > Math.max(this.roam, home) || (p && Math.hypot(x - p.x, z - p.z) < this.r + 1.6) || this.ways(h, Math.min(l, this.r + 1.6), w) < Math.min(l, this.r + 1.6) - 1e-3 || !w.open(x, z, this.r, this.y, this.life.high)) continue; this.go(x, z, this.walk * (0.85 + 0.3 * this.lot()), 0.3); this.left = this.lot() < 0.45 ? 0.2 : 1.5 + 3 * this.lot(); return } this.does = 'stands'; this.left = 1.5
  }

  // ---------- a hunter ----------

  /** True: it is busy with that. People and pets are never chosen. */
  private hunts(dt: number, w: World): boolean {
    this.since += dt; const end = (hungry: number) => { this.mood = 'calm'; this.prey = null; this.hungry = hungry; this.stop(); this.left = 1; return false }
    if (this.mood === 'calm') {
      if (w.calm || (this.hungry -= dt) > 0) return false; this.hungry = 1.5; let least = SCENT, found: Other | null = null
      for (const o of w.others) { if (o.hunts || o.pet || o.dead || o.flies || o.key === this.key || o.high > this.life.high * 2.4 || Math.hypot(o.x - this.homeX, o.z - this.homeZ) > SCENT + this.roam) continue; const d = Math.hypot(o.x - this.x, o.z - this.z); if (d < least) { least = d; found = o } }
      if (!found) return false; this.prey = found.key; this.mood = 'stalks'; this.since = 0; this.gap = 1e9
    }
    // It stands with its mouth over what it caught.
    const turn = () => { this.yaw = wrap(this.yaw + clamp(wrap(Math.atan2(this.foodX - this.x, this.z - this.foodZ) - this.yaw) * 3, -1.4, 1.4) * dt) }
    if (this.mood === 'eats') { this.looks = 0; if (this.since < 2.5 && Math.hypot(this.foodX - this.x, this.foodZ - this.z) > this.front * 0.95 + 0.1) { this.go(this.foodX, this.foodZ, this.walk, this.front * 0.85); return true } this.stop(); this.does = 'eats'; turn(); if (this.since < 14) return true; end(70 + 50 * this.lot()); this.does = 'lies'; this.left = 22 + 18 * this.lot(); return true }
    const o = this.prey ? w.others.find((q) => q.key === this.prey) : undefined
    if (this.mood === 'bites') { this.looks = 0; this.stop(); this.does = 'bites'; turn(); if (o) { this.foodX = o.x; this.foodZ = o.z } if (this.since > 0.28 && this.prey) { const key = this.prey; this.prey = null; if (o && !o.dead && !o.pet) w.bite(this, key) } if (this.since > 0.6) { this.mood = 'eats'; this.since = 0 } return true }
    if (!o || o.dead || o.pet || o.flies) return end(8)
    const d = Math.hypot(o.x - this.x, o.z - this.z), reach = this.front * 0.95 + o.r * 0.3 + 0.1, near = d - reach; this.look(o, o.high * 0.6)
    if (this.mood === 'stalks') { if (near < 5 + 2.5 * this.root || o.speed > 1.6 || this.since > 20) { this.mood = 'chases'; this.since = 0; this.gap = 1e9 } else { this.go(o.x, o.z, this.walk * 1.25, reach); if (this.stuck > 4) return end(20); return true } }
    if (near < 0) { const to = Math.atan2(o.x - this.x, this.z - o.z); if (Math.abs(wrap(to - this.yaw)) < 0.5) { this.mood = 'bites'; this.since = 0; this.foodX = o.x; this.foodZ = o.z; this.stop(); this.speed = 0; return true } }
    if (d < this.gap - 1) { this.gap = d; this.since = Math.min(this.since, 3) } if (this.since > 11 || d > SCENT * 1.4 || this.stuck > 4 || Math.hypot(this.x - this.homeX, this.z - this.homeZ) > SCENT + this.roam * 1.5) return end(15 + 15 * this.lot())
    const lead = Math.min(d / this.run, 1) * o.speed * 0.5, a = Math.atan2(o.x - this.x, this.z - o.z); this.go(o.x + Math.sin(a) * lead, o.z - Math.cos(a) * lead, this.run, Math.min(reach * 0.7, d * 0.9), true); return true
  }

  // ---------- a pet ----------

  /** So far it stays from its owner. */ get keeps(): number { return clamp(1.25 + this.r * 1.2 + this.front * 0.45, 1.5, 9) }
  /** A spot beside the owner that is free: if it can be, one that the camera does not see. */
  private beside(o: Owner, w: World, up = 0): { x: number; y: number; z: number } | null {
    const D = this.keeps; let best: { x: number; y: number; z: number } | null = null, least = 1e9
    for (let i = 0; i < 16; i++) for (const k of [1, 1.7]) {
      const a = o.heading + Math.PI + (i & 1 ? 1 : -1) * Math.ceil(i / 2) * 0.39, x = o.x + Math.sin(a) * D * k, z = o.z - Math.cos(a) * D * k, y = w.floor(x, z, o.y); if (y === null || Math.abs(y - o.y) > 1.2 + 0.5 * D || !w.open(x, z, this.r, y, this.life.high)) continue
      const s = Math.sin(a), c = -Math.cos(a); if (w.clear(o.x, o.y + 0.9, o.z, s, c, D * k, this) < D * k - 0.05) continue; const bad = (w.seen(x, y + this.life.high * 0.6, z) ? 20 : 0) + i + k; if (bad < least) { least = bad; best = { x, y: y + up, z } }
    }
    return best
  }
  private comes(o: Owner, w: World, up = 0): boolean { const at = this.beside(o, w, up); if (!at) return false; this.x = this.okX = at.x; this.y = at.y; this.z = this.okZ = at.z; this.yaw = wrap(Math.atan2(o.x - at.x, at.z - o.z)); this.speed = 0; this.vy = 0; this.stop(); this.does = up ? 'flies' : 'stands'; this.shown = 0; this.jumps++; this.apart = this.stuck = this.stood = 0; return true }
  private follow(dt: number, w: World): void {
    const o = w.owner; if (!o) { this.look(null); return this.idles(dt, w) } const dx = o.x - this.x, dz = o.z - this.z, d = Math.hypot(dx, dz), D = this.keeps, fast = Math.abs(o.speed) > 0.25; this.look(o); this.looks = d < 14 ? 1 : 0
    // Lost, or behind a wall: it is beside them again. Not while they drive faster than it can run.
    const away = o.drives && Math.abs(o.speed) > 2.5, wall = d > 0.5 && w.clear(this.x, this.y + Math.max(this.life.high, 0.35), this.z, dx / d, dz / d, d, this) < d - 0.4; this.apart = d > LOST ? 9 : (wall && d > D) || Math.abs(o.y - this.y) > 2.2 + 0.25 * d || (this.going && this.stuck > 2.2 && d > D + 1.5) ? this.apart + dt : Math.max(0, this.apart - 2 * dt)
    if (this.apart > 3.5 && !away && this.comes(o, w)) return
    if (d > D * 2.2 || fast) this.stood = 0; else this.stood += dt
    if (!fast && d < D + 1.1 && !(this.going && d > D + 0.4)) {
      // They stand: it stands, and then it sits down and looks at them.
      if (d < Math.min(0.75 + this.r, D * 0.7)) { if (!this.going) this.leave(o.x, o.z, D - d + 0.3, this.walk, false, w); return } this.stop(); this.waits = true; const glad = this.stood < 9 || Math.sin(w.time * 0.21 + this.place) > 0.7; this.joy = ease(this.joy, glad ? 1 : 0, 4, dt); if (this.stood < 0.3) { const turn = wrap(Math.atan2(dx, -dz) - this.yaw); this.yaw = wrap(this.yaw + clamp(turn, -1, 1) * dt * 2.2) }
      if (this.speed < 0.05) this.does = this.stood > 55 ? 'lies' : this.stood > 3 ? 'sits' : 'stands'; return
    }
    if (this.waits && d < D + 1.3 && Math.abs(o.speed) < 0.6) return; this.waits = false
    // Behind them and to one side, and with more distance to a car.
    const a = o.heading + this.place * this.side * (d > D * 3 ? 1.25 : 1), far = D + (o.drives ? 2 : 0), v = Math.abs(o.speed), x = o.x + (fast ? Math.sin(a) * far : (-dx / d) * D), z = o.z - (fast ? Math.cos(a) * far : (dz / d) * D), e = Math.hypot(x - this.x, z - this.z), top = clamp(v * 1.02 + (e - 0.5) * 1.3, this.walk * 0.7, this.run)
    if (fast && e < 0.45 && v < 0.8) return; this.go(x + Math.sin(o.heading) * v * 0.45, z - Math.cos(o.heading) * v * 0.45, top, fast ? 0.1 : 0.35, top > this.walk * 1.8)
  }
  /** A pet that flies: after them through the air, and beside them on the ground when they stand for a while. */
  private petAir(dt: number, w: World): void {
    const o = w.owner; if (!o) return this.bird(dt, w); const dx = o.x - this.x, dz = o.z - this.z, d = Math.hypot(dx, dz), D = this.keeps, v = Math.abs(o.speed), away = o.drives && v > this.air; this.look(d < 14 ? o : null)
    if (this.does !== 'flies') {
      this.stood = v > 0.3 || d > D + 3 ? 0 : this.stood + dt; if (v > 1 || d > D + 3.2 || this.dodge(w) || this.hunter(w)) { this.does = 'flies'; this.stop(); this.vy = 1.5; this.stood = 0 } else { if (d < 0.7 + this.r && !this.going) this.leave(o.x, o.z, D - d + 0.3, this.walk, false, w); this.goes(dt, w); this.gaits(); if (!this.going && this.stood > 3) this.does = 'sits'; this.joy = ease(this.joy, this.stood < 8 ? 1 : 0, 4, dt); this.bank = this.climb = this.flaps = 0; return }
    }
    this.apart = d > LOST ? this.apart + dt * 2 : 0; if (this.apart > 2 && !away && this.comes(o, w, 2)) return; this.stood = v < 0.3 && d < D + 4 ? this.stood + dt : 0
    // Beside their shoulder; when they stand for some seconds it comes down.
    const down = this.stood > 4 && !o.drives, a = o.heading + this.place * this.side + (v < 0.3 && !down ? Math.sin(w.time * 0.5) * 0.9 : 0), far = D + (o.drives ? 1.5 : 0), x = o.x + Math.sin(a) * far, z = o.z - Math.cos(a) * far, free = !down || w.open(x, z, this.r, this.y, this.life.high), y = (down && free ? (w.floor(x, z, o.y) ?? o.y) - 0.05 : o.y + 1.9 + this.r + 0.15 * Math.sin(w.time * 1.3)) - this.y
    const most = Math.max(this.air, Math.min(v * 1.25, 16)), ex = x - this.x, ez = z - this.z, e = Math.hypot(ex, ez), want = Math.min(e * 1.7 + v * 0.95, most), head = e > 0.35 || v > 0.5 ? Math.atan2(ex + Math.sin(o.heading) * v, -ez + Math.cos(o.heading) * v) : this.yaw
    this.sees = down ? e : 1e9; this.air_(dt, w, head, want, clamp(y * 1.8, -3, 4), 4.2); if (down && free && e < 0.6 && this.y < this.ground + 0.12) this.lands()
  }

  // ---------- a bird ----------

  /** One step through the air: to a direction, with so many metres a second, up by `up`. It never goes into a house: then it only goes up. */
  private air_(dt: number, w: World, head: number, want: number, up: number, quick: number): void {
    this.does = 'flies'; this.speed = toward(this.speed, want, dt * (want < this.speed ? 7 : 5.5)); const off = wrap(head - this.yaw), rate = clamp(off * 2.4, -quick, quick); this.yaw = wrap(this.yaw + rate * dt); let x = this.x + Math.sin(this.yaw) * this.speed * dt, z = this.z - Math.cos(this.yaw) * this.speed * dt
    if ((this.probe -= dt) <= 0) { this.probe = 0.2; const see = Math.min(this.speed * 2.2, this.sees), near = Math.min(this.speed * 1.2 + 1, this.sees); this.roofs = w.roof(this.x, this.z, this.x + Math.sin(this.yaw) * see, this.z - Math.cos(this.yaw) * see, 1.5 + this.life.wide); if (w.clear(this.x, this.y + this.life.high, this.z, Math.sin(this.yaw), -Math.cos(this.yaw), near, this) < near - 0.05) this.roofs = Math.max(this.roofs, this.y + 2) }
    const low = this.roofs + 1.6 + this.life.high; if (this.y < low) { up = Math.max(up, 4.5); if (this.y < low - 1.2 && w.roof(x, z, x + Math.sin(this.yaw) * 2, z - Math.cos(this.yaw) * 2, 0.9 + this.life.wide) > this.y - 0.3) { x = this.x; z = this.z; this.speed *= 0.9 } }
    this.vy = ease(this.vy, up, 3.2, dt); this.x = this.okX = x; this.z = this.okZ = z; this.ground = w.floor(x, z, this.y) ?? this.ground; this.y = Math.max(this.y + this.vy * dt, this.ground)
    this.bank = ease(this.bank, clamp(Math.atan2(this.speed * rate, 9.8), -0.85, 0.85), 4, dt); this.climb = ease(this.climb, clamp(Math.atan2(this.vy, Math.max(this.speed, 2)) * 0.8, -0.5, 0.7), 4, dt); this.flaps = ease(this.flaps, this.vy > 0.25 || this.speed < this.air * 0.72 ? 1 : this.glide ? 0.04 : 0.75, 5, dt)
  }
  private lands(): void { this.does = 'stands'; this.flight = 'down'; this.speed = 0; this.vy = 0; this.y = this.ground; this.going = false; this.left = 12 + 24 * this.lot(); this.stood = 0; this.think = 2 }
  private bird(dt: number, w: World): void {
    const night = w.night > 0.6; this.sees = 1e9; if (this.flight === 'down' && this.does === 'flies') this.flight = 'round'
    if (this.flight === 'down') {
      // On the ground it hops about and picks. Who comes near makes it fly up, away from them.
      const { p, far } = this.nearest(w); let from: { x: number; z: number } | null = p && (far < 3.6 + this.r * 1.5 || (p.speed > 2.5 && far < 8)) ? p : null; from ??= this.panic > 0 ? { x: this.panicX, z: this.panicZ } : this.hunter(w); for (const c of w.cars) if (!from && Math.abs(c.speed) > 1 && Math.hypot(c.x - this.x, c.z - this.z) < 9 + Math.abs(c.speed)) from = c
      this.think -= dt; if (from || (this.think < -6 && !night && !w.calm && (this.left -= dt * 0.9) < 0)) { const a = from ? Math.atan2(this.x - from.x, from.z - this.z) : this.yaw; let head = a; for (const q of [0, 0.7, -0.7, 1.4, -1.4, 2.2, -2.2]) { head = a + q; if (w.roof(this.x + Math.sin(head) * 2, this.z - Math.cos(head) * 2, this.x + Math.sin(head) * 14, this.z - Math.cos(head) * 14, 2) < this.y && w.clear(this.x, this.y + 0.6, this.z, Math.sin(head), -Math.cos(head), 8, this) > 7.9) break } this.flight = 'up'; this.yaw = wrap(from ? this.yaw + wrap(head - this.yaw) * 0.6 : this.yaw); this.gx = head; this.stop(); this.vy = 2; this.does = 'flies'; this.left = 30 + 45 * this.lot(); this.probe = 0; return }
      this.notices(dt, p, far); if (!this.going) { this.hop -= dt; if (this.hop < 0) { const lot = this.lot(); this.hop = 1.2 + 3 * this.lot(); if (night || w.calm) { this.does = lot < 0.6 ? 'lies' : 'stands'; this.hop = 15 } else if (lot < 0.5) { const a = this.yaw + (this.lot() - 0.5) * 3, l = (0.5 + 1.5 * this.lot()) * (0.4 + this.root); if (this.ways(a, l, w) >= l - 1e-3) this.go(this.x + Math.sin(a) * l, this.z - Math.cos(a) * l, this.walk * 1.1, 0.1) } else this.does = lot < 0.85 ? 'eats' : 'stands' } } else if (this.stuck > 2) this.stop()
      this.goes(dt, w); this.gaits(); this.bank = this.climb = this.flaps = 0; return
    }
    const dx = this.x - this.homeX, dz = this.z - this.homeZ, d = Math.hypot(dx, dz), over = this.y - this.ground
    if (this.flight === 'up') { this.glide = false; this.air_(dt, w, d > this.roam ? Math.atan2(-dx, dz) : this.gx, this.air * clamp(0.3 + over * 0.25, 0.3, 1), 3.4, 1.6); if (over > this.over * 0.55) { this.flight = 'round'; this.way = wrap(Math.atan2(dx, -dz) - this.yaw) > 0 ? -1 : 1 } return }
    if (this.flight === 'round') {
      // A wide circle around its home. It beats its wings until it is high enough, and then it glides down a little.
      const out = Math.atan2(dx, -dz), to = out + this.way * (Math.PI / 2 + clamp((d - this.round) / this.round, -0.9, 1) * 1.15), base = Math.max(this.ground + this.over, this.roofs + 4 + this.life.high), miss = base - this.y; if (miss > 1.1) this.glide = false; else if (miss < -1.1) this.glide = true
      this.air_(dt, w, to, this.air, this.glide ? -0.62 : clamp(0.5 + miss * 0.5, 0.35, 3), 1.15); this.left -= dt
      if ((this.left < 0 || night || w.calm) && (this.think -= dt) < 0) { this.think = 0.5; const a = this.lot() * TURN, r = this.lot() * this.round * 0.8, x = this.homeX + Math.sin(a) * r, z = this.homeZ + Math.cos(a) * r, e = Math.hypot(x - this.x, z - this.z), y = w.floor(x, z, 1e4); if (y !== null && e > 9 && e < 42 && w.open(x, z, this.r + 0.5, y, this.life.high) && w.roof(x + ((this.x - x) / e) * 14, z + ((this.z - z) / e) * 14, x, z, 2.5) < y && w.people.every((p) => Math.hypot(p.x - x, p.z - z) > 9) && w.cars.every((c) => Math.hypot(c.x - x, c.z - z) > 12)) { const was = this.y; this.y = y; const ok = this.may(x, z, w); this.y = was; if (ok) { this.flight = 'lands'; this.gx = x; this.gz = z; this.since = 0 } } }
      return
    }
    // Down to a spot: slower and slower, and with quick wings at the end.
    const ex = this.gx - this.x, ez = this.gz - this.z, e = Math.hypot(ex, ez), goal = w.floor(this.gx, this.gz, this.y) ?? this.ground, h = this.y - goal; this.since += dt; this.glide = h > 3; if (this.since > 20 || w.people.some((p) => Math.hypot(p.x - this.gx, p.z - this.gz) < 4)) { this.flight = 'round'; this.left = 15; return }
    this.sees = e; this.air_(dt, w, Math.atan2(ex, -ez), Math.min(this.air, 0.5 + Math.max(e, 0) * 0.85 + Math.max(h - 1, 0) * 0.3), h < 0.5 && e > 1.5 ? 0.2 : clamp(-(h + 0.15) * (this.speed + 0.6) / Math.max(e, 0.5), -4.5, 1), 3.4); if (this.y <= this.ground + 0.06 && e < 1.2) this.lands(); else if (e < 0.4) this.vy = Math.min(this.vy, -0.8)
  }
  private hop = 2
}
