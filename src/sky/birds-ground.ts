/**
 * Birds on the ground around the visitor: at most three small groups. They stand, peck, look about and walk a few steps. When somebody comes close they go aside, then up all together, circle, and settle further away.
 * Which birds, where and how many comes from the square and the day alone, so two visitors in the same place see the same ones. What they do then is chance.
 */
import type { Vector3 } from 'three'
import { COVER } from '../data/pack'
import { hash, seeded } from '../plants/random'
import type { Ground, Look } from '../world/parts'
import { birdOf, choose, living, numberOf, type Bird, type BirdName } from './birds-kinds'
import type { Flight } from './birds-shape'
import { createWhere, isTown, isVillage, type Around, type Where } from './birds-where'
import { clamp01, mix, ramp } from './numbers'

/** So many can be in the three groups. */
export const GROUPS = [9, 8, 8] as const
/** Metres: a cell in which there may be one group, where groups come in, and where they are left behind. */
const CELL = 60, COMES = 64, LEAVES = 84
const enum Does { stands, walks, runs, waits, flies, lands, swims }

interface Plan { a: number; b: number; day: number; kind: BirdName | null; x: number; z: number; many: number; swims: boolean; seed: number; /** Below this share of life they are there. */ lot: number; rest: number; age: number }
interface One {
  x: number; y: number; z: number; /** Where it looks, radians: 0 north, clockwise. */ turn: number; does: Does; wait: number; tx: number; ty: number; tz: number
  open: number; legs: number; stroke: number; strong: number; speed: number; lean: number; up: number; high: number
  yaw: number; yawTo: number; peck: number; pecks: number; step: number; size: number; tone: number; own: number; sx: number; sz: number; over: number; tail: number; kind: BirdName
}
interface Group { plan: Plan | null; kind: BirdName; bird: Bird; many: number; birds: One[]; shown: number; x: number; z: number; /** The middle of the circle in the air. */ cx: number; cz: number; high: number; side: number; air: number; up: boolean; aside: number }

const turnTo = (from: number, to: number, most: number) => { const d = ((((to - from) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI; return from + Math.min(most, Math.max(-most, d)) }
export interface Walkers {
  /** Writes its birds from this number on, and gives back the next free one. */
  update: (o: { n: number; focus: Vector3; dt: number; /** 0 nobody is out .. 1 all is well, and the same for those on water. */ like: number; swimLike: number; share: number; lat: number; lon: number; month: number; day: number }) => number
  moved: (x: number, z: number) => void
  where: Where; groups: readonly Group[]
}

export function createWalkers({ flight, ground, look, calm, random }: { flight: Flight; ground: Ground; look: Look; calm: boolean; random: () => number }): Walkers {
  const where = createWhere(ground), side = ground.frame.side, cells = Math.max(1, Math.round(side / CELL)), wide = side / cells, plans: Plan[] = [], around: Around = { houses: 0, shops: 0, wall: 0, cover: 0, rice: false, water: 0, sea: 0 }
  const groups: Group[] = GROUPS.map((n) => ({ plan: null, kind: 'crow', bird: birdOf('crow'), many: 0, birds: Array.from({ length: n }, () => ({ x: 0, y: 0, z: 0, turn: 0, does: Does.stands, wait: 0, tx: 0, ty: 0, tz: 0, open: 0, legs: 1, stroke: 0, strong: 0, speed: 0, lean: 0, up: 0, high: 0, yaw: 0, yawTo: 0, peck: 0, pecks: 0, step: 0, size: 1, tone: 1, own: 0, sx: 0, sz: 0, over: 0, tail: 0, kind: 'crow' as BirdName })), shown: 0, x: 0, z: 0, cx: 0, cz: 0, high: 12, side: 1, air: 0, up: false, aside: 0 }))
  let turn = 0, lastX = NaN, lastZ = 0, fast = 0, age = 0
  const whiteAt = (y: number) => clamp01((y - look.snow.value + 150) / 300)
  const spotIn = (x: number, z: number, lat: number, lon: number, month: number, high: number) => {
    where.around(x, z, around); const c = around.cover
    return living({ lat, lon, month, high, town: isTown(around, lat), village: isVillage(around, lat), rice: around.rice, water: around.water < 45, sea: around.sea < 60, dry: c === COVER.sand || c === COVER.bare || c === COVER.rock })
  }
  /** What the square and the day say about a cell. */
  const planFor = (a: number, b: number, x0: number, z0: number, lat: number, lon: number, month: number, day: number): Plan => {
    const seed = hash(a, b, day, 77), r = seeded(seed), lot = r(), p: Plan = { a, b, day, kind: null, x: 0, z: 0, many: 0, swims: false, seed, lot: 9, rest: 0, age }
    for (let tries = 0; tries < 12; tries++) {
      const x = x0 + (0.08 + 0.84 * r()) * wide, z = z0 + (0.08 + 0.84 * r()) * wide, which = r(), some = r(), y = ground.height(x, z); if (y === null) continue
      const wet = where.water(x, z) !== null; if (wet ? !where.afloat(x, z) : !where.free(x, z)) continue
      const all = spotIn(x, z, lat, lon, month, y), kind = choose(wet ? all.swim : all.ground, which); if (!kind) continue
      const bird = birdOf(kind), h = around.houses
      // hens stay at their house, and nobody else stands right at a wall
      if (kind === 'hen' ? around.wall > 16 : !wet && around.wall < 1.2) continue
      const often = wet ? 0.45 : around.rice ? 0.75 : around.sea < 60 ? 0.7 : h >= 1.5 ? 0.7 : 0.45
      Object.assign(p, { kind, x, z, swims: wet, many: bird.many[0] + Math.floor(some * (bird.many[1] - bird.many[0] + 0.999)), lot: lot / often }); break
    }
    return p
  }
  const fits = (p: Plan, x: number, z: number) => p.swims ? where.afloat(x, z) : where.free(x, z)
  /** Too close to another one of the group. Only those count that would come still closer. */
  const crowded = (g: Group, o: One, x: number, z: number, room: number) => { for (let i = 0; i < g.many; i++) { const q = g.birds[i]!; if (q === o || q.over > 1) continue; const d = (q.x - x) ** 2 + (q.z - z) ** 2; if (d < room * room && d < (q.x - o.x) ** 2 + (q.z - o.z) ** 2) return true } return false }
  const stand = (o: One, y: number) => { o.y = y; o.sx = ((ground.height(o.x + 0.3, o.z) ?? y) - y) / 0.3; o.sz = ((ground.height(o.x, o.z + 0.3) ?? y) - y) / 0.3; o.over = 0 }
  const start = (g: Group, p: Plan, share: number) => {
    const bird = birdOf(p.kind!), b_: Bird = bird, r = seeded(p.seed ^ 0x5bd1e995), cock = p.kind === 'hen' && r() < 0.55, snowy = whiteAt(ground.height(p.x, p.z) ?? 0) > 0.5
    g.plan = p; g.kind = p.kind!; g.bird = bird; g.x = p.x; g.z = p.z; g.up = false; g.shown = 0; g.many = 0; g.aside = 0
    const many = Math.min(g.birds.length, snowy ? Math.min(2, p.many) : Math.max(1, Math.round(p.many * (0.45 + 0.55 * share)))), room = 0.9 + Math.sqrt(p.many) * (0.35 + bird.body[0] * 2.4), look_ = r() * 6.28
    for (let i = 0; i < p.many && g.many < many; i++) {
      const o = g.birds[g.many]!; let good = false
      for (let t = 0; t < 6 && !good; t++) { const a = r() * 6.283, d = i || t ? room * (0.25 + 0.75 * Math.sqrt(r())) : 0; o.x = p.x + Math.sin(a) * d; o.z = p.z + Math.cos(a) * d; good = fits(p, o.x, o.z); for (let j = 0; j < g.many && good; j++) good = Math.hypot(g.birds[j]!.x - o.x, g.birds[j]!.z - o.z) > bird.body[0] * 1.7 }
      const vary = b_.varied ?? 0.1, size = 0.94 + 0.12 * r(), tone = 1 - vary + 2.2 * vary * r() ** 1.3, own = r(), turn_ = look_ + (r() - 0.5) * 4; if (!good) continue
      Object.assign(o, { kind: cock && !g.many ? 'rooster' : p.kind!, turn: turn_, does: p.swims ? Does.swims : Does.stands, wait: own * 3, open: 0, legs: p.swims ? 0 : 1, stroke: own * 6, strong: 0, speed: 0, lean: 0, up: 0, yaw: 0, yawTo: 0, peck: 0, pecks: 0, step: own * 6, size, tone, own, tail: 0 })
      stand(o, p.swims ? where.water(o.x, o.z)! : ground.height(o.x, o.z) ?? 0); g.many++
    }
    if (!g.many) { p.kind = null; g.plan = null }
  }
  /** Somewhere the group can go: `from`..`to` metres away, not towards the visitor. */
  const elsewhere = (g: Group, focus: Vector3, from: number, to: number): boolean => {
    const away = Math.atan2(g.x - focus.x, -(g.z - focus.z))
    for (let i = 0; i < 14; i++) {
      const a = away + (random() - 0.5) * (1.6 + i * 0.32), d = from + (to - from) * random(), x = g.x + Math.sin(a) * d, z = g.z - Math.cos(a) * d; if (Math.hypot(x - focus.x, z - focus.z) < Math.max(20, g.bird.shy * 2.4) || !where.free(x, z)) continue
      where.around(x, z, around); if (around.wall < 1) continue
      g.x = x; g.z = z; return true
    }
    return false
  }
  const landing = (g: Group, o: One) => { const room = 1 + Math.sqrt(g.many) * (0.4 + g.bird.body[0] * 2.4); o.tx = g.x; o.tz = g.z; for (let t = 0; t < 6; t++) { const a = random() * 6.283, d = room * Math.sqrt(random()), x = g.x + Math.sin(a) * d, z = g.z + Math.cos(a) * d; let room2 = true; for (const q of g.birds) if (q !== o && g.birds.indexOf(q) < g.many && Math.hypot(q.tx - x, q.tz - z) < g.bird.body[0] * 1.7) room2 = false; if (room2 && where.free(x, z)) { o.tx = x; o.tz = z; break } } o.ty = ground.height(o.tx, o.tz) ?? o.y }
  const goUp = (g: Group, focus: Vector3) => {
    const fromX = g.x, fromZ = g.z; g.up = true; g.air = (calm ? 1 : 5 + 6 * random()) + 0.12 * g.many; g.side = random() < 0.5 ? -1 : 1; const found = elsewhere(g, focus, 26, 58)
    if (!found) g.air = 1e9
    g.cx = found ? mix(fromX, g.x, 0.6) : fromX + (fromX - focus.x) * 3; g.cz = found ? mix(fromZ, g.z, 0.6) : fromZ + (fromZ - focus.z) * 3
    // higher than the houses around
    let top = 0; for (let i = 0; i < 8; i++) { const a = i * 0.785, h = where.house(g.cx + Math.sin(a) * 14, g.cz + Math.cos(a) * 14, 3); if (h > -1e8) top = Math.max(top, h - (ground.height(g.cx, g.cz) ?? h)) } g.high = Math.max(calm ? 4 : 7 + 6 * random(), Math.min(40, top + 3))
    for (let i = 0; i < g.many; i++) { const o = g.birds[i]!, d = Math.hypot(o.x - focus.x, o.z - focus.z); o.does = Does.waits; o.wait = calm ? 0.2 + i * 1.1 : (0.03 * Math.min(d, 9) + 0.28 * random()) * (fast > 4.6 ? 0.5 : 1); o.high = (random() - 0.5) * 3; o.peck = 0; o.pecks = 0; o.yawTo = 0; if (found) landing(g, o) }
  }

  const fly = (g: Group, o: One, dt: number, focus: Vector3) => {
    const b = g.bird, cruise = b.flies * (calm ? 0.55 : 0.72), dx = o.tx - o.x, dz = o.tz - o.z, far = Math.hypot(dx, dz), land = o.does === Does.lands; g.air -= dt / g.many
    let to: number, high: number, speed: number, quick = 2.1
    if (land) {
      to = Math.atan2(dx, -dz); high = o.ty + Math.max(0, far - 0.4) * 0.36; speed = Math.min(cruise, 1.1 + far * 0.75); quick = far < 9 ? 9 : 3.2
      if (far > 3) { const roof = where.house(o.x + Math.sin(o.turn) * 3, o.z - Math.cos(o.turn) * 3, 0.8); if (roof > high - 1) high = roof + 1.3 }
      if (far < 0.45 && o.y - o.ty < 0.22) { o.does = Does.stands; o.wait = 0.4 + random(); o.x = o.tx; o.z = o.tz; stand(o, ground.height(o.x, o.z) ?? o.ty); o.speed = 0; return }
    } else {
      // a wide circle. Whoever is too far out turns in more
      const x = o.x - g.cx, z = o.z - g.cz, r = Math.hypot(x, z) || 1, round = 15 + 5 * o.own, out = Math.max(-1, Math.min(1, (r - round) / 12)), tx = (-z * g.side) / r - (x / r) * out, tz = (x * g.side) / r - (z / r) * out; to = Math.atan2(tx, -tz)
      high = (ground.height(o.x, o.z) ?? o.ty) + g.high + o.high; speed = cruise
      // first away from what frightened them
      if (o.open < 1 || o.over < 2.5) to = Math.atan2(o.x - focus.x, -(o.z - focus.z)) + (o.own - 0.5) * 0.9
      if (g.air < 0 && o.over > 2 && (o.wait -= dt) < 0) o.does = Does.lands
    }
    o.speed += (speed - o.speed) * Math.min(1, dt * (land ? 2.6 : 1.5)); const was = o.turn; o.turn = turnTo(o.turn, to, quick * dt); const rate = dt > 0 ? (o.turn - was) / dt : 0; o.lean += (Math.max(-0.9, Math.min(0.9, (rate * o.speed) / 9.8)) - o.lean) * Math.min(1, dt * 5)
    const most = calm ? 1.5 : 2.2 + 12 * Math.max(0, 0.25 - b.wing[0]) + (b.body[0] < 0.25 ? 0.8 : 0), climb = Math.max(land && far < 4 ? -2.2 : -3.4, Math.min(most, (high - o.y) * 1.5)); o.up += (climb - o.up) * Math.min(1, dt * 4)
    let nx = o.x + Math.sin(o.turn) * o.speed * dt, nz = o.z - Math.cos(o.turn) * o.speed * dt; o.y += o.up * dt
    // never through a house: up along the wall, and over it
    const wall = where.house(nx, nz, 0.35); if (wall > o.y - 0.25) { nx = o.x; nz = o.z; o.y += 2.6 * dt; o.up = Math.max(o.up, 2); o.turn += g.side * 1.4 * dt }
    o.x = nx; o.z = nz; const y = ground.height(o.x, o.z); if (y !== null) { if (o.y < y + 0.02) o.y = y + 0.02; o.over = o.y - y }
    const near = land ? ramp(4, 0.6, far) : 0; o.open = Math.min(1, o.open + dt / 0.2); o.legs += ((land ? near : 0) - o.legs) * Math.min(1, dt * (land ? 5 : 3)); o.tail += (near - o.tail) * Math.min(1, dt * 5)
    // strong strokes while it climbs, then lighter ones, and still wings on the way down
    const hard = clamp01(0.35 + Math.max(0, o.up) * 0.32 + near * 0.6 - (land && far > 5 ? 0.55 : 0)), want = 0.12 + 0.75 * hard; o.strong += (want - o.strong) * Math.min(1, dt * 6); o.stroke = (o.stroke + dt * 6.283 * b.beats * (0.8 + 0.45 * hard) * (0.94 + 0.12 * o.own)) % 6283
  }

  const walk = (g: Group, o: One, dt: number, focus: Vector3) => {
    const b = g.bird, p = g.plan!, run = o.does === Does.runs, dx = o.tx - o.x, dz = o.tz - o.z, far = Math.hypot(dx, dz)
    o.wait -= dt; if (far < 0.06 || o.wait < 0) { o.does = p.swims ? Does.swims : Does.stands; o.wait = 0.4 + 2 * random(); o.speed = 0; return }
    const speed = p.swims ? (run ? 0.8 : 0.22) : run ? Math.min(3.2, b.walks * 5) : b.walks * (calm ? 0.8 : 1); o.speed += (speed - o.speed) * Math.min(1, dt * 5); o.turn = turnTo(o.turn, Math.atan2(dx, -dz), (run ? 9 : 4) * dt)
    // it goes where it looks, and nearly stands while it turns
    const right = Math.max(0, Math.cos(o.turn - Math.atan2(dx, -dz))), go = Math.min(far, o.speed * right * dt), nx = o.x + Math.sin(o.turn) * go, nz = o.z - Math.cos(o.turn) * go
    if (!fits(p, nx, nz) || crowded(g, o, nx, nz, b.body[0] * 1.35)) { o.wait = 0; return }
    o.x = nx; o.z = nz; o.step = (o.step + (go * Math.PI) / (1.04 * b.leg[0])) % 6283; stand(o, p.swims ? where.water(nx, nz)! : ground.height(nx, nz) ?? o.y)
    if (run && b.runs && Math.hypot(o.x - focus.x, o.z - focus.z) < b.shy * 0.8) o.open = Math.min(0.42, o.open + dt * 2)
  }
  /** A place a few steps away, away from the visitor when he is near. */
  const step = (g: Group, o: One, focus: Vector3, from: number, to: number, away: boolean): boolean => {
    for (let i = 0; i < 5; i++) {
      const a = away ? Math.atan2(o.x - focus.x, -(o.z - focus.z)) + (random() - 0.5) * (0.8 + i * 0.7) : random() * 6.283, d = from + (to - from) * random(), x = o.x + Math.sin(a) * d, z = o.z - Math.cos(a) * d
      if (!away && Math.hypot(x - g.x, z - g.z) > 2.2 + g.bird.body[0] * 6 + g.many * 0.25) continue
      if (!crowded(g, o, x, z, g.bird.body[0] * 1.8) && fits(g.plan!, x, z) && fits(g.plan!, (x + o.x) / 2, (z + o.z) / 2)) { o.tx = x; o.tz = z; return true }
    }
    return false
  }
  const idle = (g: Group, o: One, dt: number, focus: Vector3, alert: boolean) => {
    const b = g.bird, quiet = b.leg[0] > 0.2
    o.open = Math.max(0, o.open - dt / 0.32); o.legs += ((o.does === Does.swims ? 0 : 1) - o.legs) * Math.min(1, dt * 8); o.strong *= 1 - Math.min(1, dt * 6); o.lean *= 1 - Math.min(1, dt * 8); o.tail *= 1 - Math.min(1, dt * 4); o.up = 0; o.speed = 0
    if (o.pecks > 0) { o.pecks -= dt / (quiet ? 0.9 : 0.42); const t = o.pecks - Math.floor(o.pecks); o.peck = o.pecks > 0 ? ramp(0, 0.35, t) * ramp(1, 0.72, t) : 0; if (o.pecks <= 0) o.pecks = 0 } else o.peck = Math.max(0, o.peck - dt * 4)
    if (o.does === Does.swims) { o.turn += Math.sin(age * 0.3 + o.own * 40) * 0.08 * dt; o.sx = o.sz = 0 }
    // the head moves in jerks, and rests in between
    o.yaw += (o.yawTo - o.yaw) * Math.min(1, dt * 13)
    if ((o.wait -= dt) > 0) return
    if (alert) { o.yawTo = Math.max(-1.2, Math.min(1.2, turnTo(0, Math.atan2(focus.x - o.x, -(focus.z - o.z)) - o.turn, 9))); o.wait = 0.5 + random(); return }
    const lot = random(); o.yawTo = 0
    if (lot < (quiet ? 0.14 : 0.5)) { o.pecks = quiet ? 1 : 1 + Math.floor(3 * random()); o.wait = o.pecks * 0.45 + 0.3 + random() } else if (lot < 0.72) { o.yawTo = (random() - 0.5) * 2.4; o.wait = 0.6 + (quiet ? 4 : 1.6) * random() } else if (step(g, o, focus, 0.25, 1.5 + b.leg[0] * 5, false)) { o.does = Does.walks; o.wait = 8 } else o.wait = 1 + 2 * random()
  }

  return {
    where, groups,
    moved: (x, z) => { where.clear(); lastX += x; lastZ += z; for (const p of plans) { p.x += x; p.z += z } for (const g of groups) { g.x += x; g.z += z; g.cx += x; g.cz += z; for (const o of g.birds) { o.x += x; o.z += z; o.tx += x; o.tz += z } } },
    update: ({ n, focus, dt, like, swimLike, share, lat, lon, month, day }) => {
      age += dt; where.look(focus.x, focus.z); const gone = Number.isNaN(lastX) ? 0 : Math.hypot(focus.x - lastX, focus.z - lastZ); lastX = focus.x; lastZ = focus.z
      if (dt > 0) fast += (Math.min(40, gone / dt) - fast) * Math.min(1, dt * 4)

      /* one cell in a frame: what lives there? */
      if (where.ready() && share > 0 && like + swimLike > 0) {
        turn = (turn + 1) % 16; const cx = focus.x + ((turn % 4) - 1.5) * wide, cz = focus.z + (Math.floor(turn / 4) - 1.5) * wide
        for (const q of ground.pieces()) {
          if (cx < q.x || cz < q.z || cx >= q.x + side || cz >= q.z + side) continue
          const i = Math.floor((cx - q.x) / wide), j = Math.floor((cz - q.z) / wide), a = q.tile.x * cells + i, b = q.tile.y * cells + j, old = plans.find((p) => p.a === a && p.b === b && p.day === day); if (old) { old.age = age; break }
          const p = planFor(a, b, q.x + i * wide, q.z + j * wide, lat, lon, month, day)
          if (plans.length < 48) plans.push(p); else { let last = 0; for (let k = 1; k < plans.length; k++) if (plans[k]!.age < plans[last]!.age && !groups.some((g) => g.plan === plans[k])) last = k; plans[last] = p }
          break
        }
        /* the nearest ones come in */
        const free = groups.find((g) => !g.plan)
        if (free) {
          let best: Plan | null = null, least = COMES
          for (const p of plans) {
            if (!p.kind || p.day !== day || p.lot > 0.3 + 0.7 * share || p.rest > age || (p.swims ? swimLike : like) < 0.3 || groups.some((g) => g.plan === p)) continue
            const d = Math.hypot(p.x - focus.x, p.z - focus.z); if (d > least || (age > 6 && d < 22) || d < 5) continue
            // on snow only few are out
            const white = whiteAt(ground.height(p.x, p.z) ?? 0); if (white > 0.5 && !p.swims && (!birdOf(p.kind).snow || p.lot > 0.4)) continue
            best = p; least = d
          }
          if (best) start(free, best, share)
        }
      }

      for (const g of groups) {
        const p = g.plan; if (!p) continue
        let far = Infinity, near = Infinity; for (let i = 0; i < g.many; i++) { const o = g.birds[i]!, d = Math.hypot(o.x - focus.x, o.z - focus.z); near = Math.min(near, d); far = Math.min(far, d) }
        const well = (p.swims ? swimLike : like) > 0.15 && share > 0, stays = well && far < LEAVES
        g.shown = clamp01(g.shown + (stays ? dt / 1.6 : -dt / (well ? 1.2 : 5)))
        if ((g.shown <= 0 && !stays) || far > LEAVES + 60) { p.rest = age + (g.up ? 150 : far > LEAVES ? 0 : 20); g.plan = null; continue }
        const b = g.bird, jeep = fast > 4.6, /* a jeep is noticed as far away as it drives in more than a second */ shy = jeep ? b.shy * 1.7 + fast * 1.3 : b.shy * (fast > 2.4 ? 1.35 : fast < 0.3 ? 0.6 : 1), alert = near < shy * 1.9
        if (!g.up && b.walks > 0) {
          if (near < shy && !b.runs && !p.swims) goUp(g, focus)
          else if (near < shy * 1.45) for (let i = 0; i < g.many; i++) {
            const o = g.birds[i]!, d = Math.hypot(o.x - focus.x, o.z - focus.z), runs = d < shy && (b.runs || p.swims); if (o.does === Does.runs || d > shy * 1.45 || (o.does === Does.walks && !runs)) continue
            // first they only go aside. Hens and the like run, and do not fly
            if (step(g, o, focus, runs ? (jeep ? 5 : 2.5) : 0.8, runs ? (jeep ? 9 : 6) : 2.2, true)) { o.does = runs ? Does.runs : Does.walks; o.wait = 4; o.peck = 0; o.pecks = 0; o.yawTo = 0; if (runs) { g.x = mix(g.x, o.tx, 0.3); g.z = mix(g.z, o.tz, 0.3) } }
          }
        }
        let still = true
        for (let i = 0; i < g.many; i++) {
          const o = g.birds[i]!; let hop = 0, pitch = 0.05
          if (o.does === Does.waits) { o.yaw *= 0.8; if ((o.wait -= dt) <= 0) { o.does = Does.flies; o.speed = 1.2; o.up = 1.6; o.wait = 1.6 * random() + (calm ? i * 0.8 : 0); if (g.air > 1e8) o.wait = 1e9 } still = false }
          else if (o.does === Does.flies || o.does === Does.lands) { fly(g, o, dt, focus); still = false; pitch = 0.06 + 0.5 * (1 - ramp(0, 5, o.speed)) + 0.12 * Math.max(-1, Math.min(1.5, o.up * 0.5)) + 0.45 * o.tail }
          else if (o.does === Does.walks || o.does === Does.runs) { o.open = Math.max(0, o.open - dt); o.yaw *= 1 - Math.min(1, dt * 6); o.peck *= 1 - Math.min(1, dt * 8); walk(g, o, dt, focus); if (b.hops) hop = Math.abs(Math.sin(o.step * 0.3)) * b.leg[0] * 0.8 }
          else idle(g, o, dt, focus, alert)
          const k = n * 4, d = Math.hypot(o.x - focus.x, o.z - focus.z), walks = !p.swims && !b.hops && (o.does === Does.walks || o.does === Does.runs) ? Math.min(1, o.speed / (b.walks * 0.6)) : 0
          flight.place[k] = o.x; flight.place[k + 1] = o.y + hop; flight.place[k + 2] = o.z; flight.place[k + 3] = numberOf(o.kind)
          flight.way[k] = Math.sin(o.turn); flight.way[k + 1] = -Math.cos(o.turn); flight.way[k + 2] = o.lean; flight.way[k + 3] = pitch
          flight.wing[k] = o.open; flight.wing[k + 1] = o.stroke; flight.wing[k + 2] = o.strong; flight.wing[k + 3] = ramp(0, 1, g.shown) * ramp(LEAVES, LEAVES - 16, d)
          flight.act[k] = o.yaw; flight.act[k + 1] = o.peck; flight.act[k + 2] = o.step; flight.act[k + 3] = walks
          flight.spot[k] = o.sx; flight.spot[k + 1] = o.sz; flight.spot[k + 2] = o.over + hop; flight.spot[k + 3] = o.size
          flight.more[k] = o.legs; flight.more[k + 1] = o.tail; flight.more[k + 2] = p.swims && !g.up ? 1 : 0; flight.more[k + 3] = o.tone; n++
        }
        if (g.up && still) g.up = false
      }
      return n
    },
  }
}
