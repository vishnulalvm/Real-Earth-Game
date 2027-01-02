import { describe, expect, it } from 'vitest'
import { Beast, WAYS, type Around } from '../src/animals/beast'
import { FAR_SIZE, NEAR_SIZE } from '../src/animals/bodies'
import { B, bodyOf, type Body } from '../src/animals/body'
import { NAMES, SPECS, type Name } from '../src/animals/kinds'
import { LOOKS } from '../src/animals/looks'
import { frameOf } from '../src/animals/pose'

// Their bodies and how they move. Where they live and what they do on the land is in animals.test.ts.
const made = new Map<string, Body>(), body = (n: Name, size: number) => { const k = n + size; let b = made.get(k); if (!b) made.set(k, (b = bodyOf(SPECS[n], size))); return b }
describe('their bodies', () => {
  it.each(NAMES)('%s stands on the ground, in its true size, with joints for every point', (n) => {
    const b = body(n, NEAR_SIZE), far = body(n, FAR_SIZE), h = SPECS[n].h; let low = 9, back = 0
    for (let i = 0; i < b.position.length; i += 3) { low = Math.min(low, b.position[i + 1]); if (Math.abs(b.position[i + 2] - SPECS[n].front.j[0][1] * h) < 0.06 * h && Math.abs(b.position[i]) < 0.05 * h) back = Math.max(back, b.position[i + 1]); if (!Number.isFinite(b.position[i])) low = NaN }
    expect(low).toBeGreaterThan(-0.02 * h); expect(low).toBeLessThan(0.02 * h); expect(back / h).toBeGreaterThan(0.85); expect(back / h).toBeLessThan(1.45)
    let odd = 0; for (let i = 0; i < b.weights.length; i += 4) if (b.weights[i] + b.weights[i + 1] + b.weights[i + 2] + b.weights[i + 3] !== 255) odd++; expect(odd).toBe(0)
    expect(b.index.length / 3).toBeLessThan(9500); expect(far.index.length / 3).toBeLessThan(2900); expect(LOOKS[n].length).toBeGreaterThan(0); expect(B.head).toBe(5)
  })
})

describe('how one moves', () => {
  const plain = (up = 0): Around => ({ time: 0, calm: false, night: 0, x: 1e4, y: 1.6, z: 0, height: (x) => x * up, free: () => true })
  it.each(NAMES)('the feet of a %s do not slide, on level ground and on a slope', (n) => {
    for (const up of [0, 0.2]) {
      const a = plain(up), b = new Beast(), was = new Float64Array(8); b.put(n, frameOf(SPECS[n]), 5, 0, 0, 0.7, 'stand', a); b.go(14, -9, 0); let way = 0, slid = 0, off = 0, steps = 0
      for (let i = 0; i < 60 * 9; i++) {
        const x = b.x, z = b.z, stood = [0, 1, 2, 3].map((k) => b.planted(k)); for (let k = 0; k < 4; k++) { was[k * 2] = b.feet[k * 6]; was[k * 2 + 1] = b.feet[k * 6 + 2] }
        a.time += 1 / 60; b.update(1 / 60, a); way += Math.hypot(b.x - x, b.z - z)
        for (let k = 0; k < 4; k++) if (b.planted(k)) { if (stood[k]) slid = Math.max(slid, Math.hypot(b.feet[k * 6] - was[k * 2], b.feet[k * 6 + 2] - was[k * 2 + 1])); else steps++; off = Math.max(off, Math.abs(b.feet[k * 6 + 1] - a.height(b.feet[k * 6], b.feet[k * 6 + 2])!)) }
      }
      expect(way).toBeGreaterThan(2); expect(steps).toBeGreaterThan(8); expect(slid).toBeLessThan(1e-9); expect(off).toBeLessThan(1e-6)
      for (const v of b.pose.feet) expect(Number.isFinite(v)).toBe(true)
    }
  })
  it('gets up and goes away when somebody comes close, and stops again', () => {
    for (const n of ['zebu', 'goat', 'dog', 'cat', 'sheep', 'camel'] as Name[]) {
      const a = plain(), b = new Beast(); b.put(n, frameOf(SPECS[n]), 9, 0, 0, 1, n === 'dog' ? 'side' : 'lie', a); a.x = WAYS[n].leave * 0.6; a.z = 0
      for (let i = 0; i < 60 * 14; i++) { a.time += 1 / 60; b.update(1 / 60, a) } const d = Math.hypot(b.x - a.x, b.z); expect(d, n).toBeGreaterThan(WAYS[n].leave); expect(d, n).toBeLessThan(WAYS[n].leave + 16); expect(Math.max(b.pose.lie, b.pose.side), n).toBeLessThan(1)
    }
  })
})
