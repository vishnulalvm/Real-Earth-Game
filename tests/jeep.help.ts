/** What both tests of the jeep need: land from pieces, a run of the physics, and a careful driver. */
import { expect } from 'vitest'
import { heightIn } from '../src/data/pack'
import { squareAt } from '../src/world/geo'
import type { Ground, Piece } from '../src/world/parts'
import { createPhysics, STEP, type Physics } from '../src/person/physics'
import { createRules, type Drive, type Rules } from '../src/person/jeep-rules'
import { SIZE } from '../src/person/jeep-feel'

export interface Land extends Ground { move: (x: number, z: number) => void }
export function landOf(pieces: Piece[], frame: Ground['frame']): Land {
  const side = frame.side, shifts = new Set<(x: number, z: number) => void>()
  return {
    frame, pieces: () => pieces, onPieces: () => () => {}, onShift: (c) => { shifts.add(c); return () => shifts.delete(c) },
    height: (x, z) => { const t = squareAt(frame, x, z), p = pieces.find((q) => q.tile.x === t.x && q.tile.y === t.y); return p ? heightIn(p.pack.heights(), p.pack.n, (x - p.x) / side, (z - p.z) / side) : null },
    move: (x, z) => { frame.zero = { x: frame.zero.x - Math.round(x / side), y: frame.zero.y - Math.round(z / side) }; for (const p of pieces) { p.x += x; p.z += z } for (const c of shifts) c(x, z) },
  }
}
export const none: Drive = { gas: 0, steer: 0, brake: false }, gas: Drive = { gas: 1, steer: 0, brake: false }
export const up = (r: Rules) => 1 - 2 * (r.q.x ** 2 + r.q.z ** 2)
export async function start(land: Land, x: number, z: number, heading: number) { const physics = await createPhysics(land), jeep = createRules(land, physics); land.onShift((a, b) => jeep.shift(a, b)); expect(jeep.put(x, z, heading)).toBe(true); return { land, physics, jeep } }
export function run(physics: Physics, jeep: Rules, want: Drive | (() => Drive), seconds: number, after?: () => void) { for (let t = 0; t < seconds - 1e-9; t += STEP) { physics.around([jeep.at]); physics.step(STEP, () => jeep.tick(typeof want === 'function' ? want() : want, 0)); after?.() } }

/** Follows a line of points like a careful driver: looks ahead, and slows down before curves. */
export function follow(jeep: Rules, line: [number, number][], most: number) {
  let i = 0
  return { get done() { return i >= line.length - 3 }, want(): Drive {
    const p = jeep.at, v = Math.max(jeep.speed, 0); while (i < line.length - 2 && Math.hypot(line[i + 1][0] - p.x, line[i + 1][1] - p.z) <= Math.hypot(line[i][0] - p.x, line[i][1] - p.z)) i++
    let k = i, way = 0; const reach = 5 + v * 0.55; while (k < line.length - 1 && way < reach) { way += Math.hypot(line[k + 1][0] - line[k][0], line[k + 1][1] - line[k][1]); k++ }
    let fast = most; for (let a = i + 1, d = 0; a < line.length - 2 && d < 90; a++) { const [x0, z0] = line[a - 1], [x1, z1] = line[a], [x2, z2] = line[a + 1], l1 = Math.hypot(x1 - x0, z1 - z0), l2 = Math.hypot(x2 - x1, z2 - z1); d += l1; const b = Math.abs(Math.atan2((x1 - x0) * (z2 - z1) - (z1 - z0) * (x2 - x1), (x1 - x0) * (x2 - x1) + (z1 - z0) * (z2 - z1))) / Math.max((l1 + l2) / 2, 3); fast = Math.min(fast, Math.sqrt((3 / Math.max(b, 1e-4)) + 2 * 3 * Math.max(d - 8, 0))) }
    const to = Math.atan2(line[k][0] - p.x, -(line[k][1] - p.z)), off = Math.atan2(Math.sin(to - jeep.heading()), Math.cos(to - jeep.heading())), need = Math.atan((2 * 2 * SIZE.axle * Math.sin(off)) / reach), can = Math.min(0.6, Math.atan((2 * SIZE.axle * 5.6) / Math.max(v * v, 0.01)))
    return { gas: Math.min(Math.max((fast - v) * 0.6 + (v > fast - 1 ? 0.25 : 0), -1), 1), steer: Math.min(Math.max(need / can, -1), 1), brake: false }
  } }
}
