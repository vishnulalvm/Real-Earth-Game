/** Sharp ground: which live pictures are asked for, where they go, and that nobody is asked before the visitor wants it. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Vector2 } from 'three'
import { createSharp, DOTS, sharpCorner, sharpFar, sharpFrom, sharpLook, sharpProgram, sharpReach, SPLIT } from '../src/ground/sharp'
import { frameAt, tileAt } from '../src/world/geo'

const PLACE = { lat: 10.7756, lon: 76.6547 }
const settle = () => new Promise((f) => setTimeout(f, 0))
function world({ many = 6 as 4 | 6, answer = () => new Response(new Blob(['x'])) as Response | Promise<Response>, token = 'pk.a.b' as string | null } = {}) {
  const asked: string[] = [], put: [number, number][] = [], stops: AbortSignal[] = [], frame = frameAt(PLACE), time = { now: 0 }
  const renderer = { copyTextureToTexture: (_a: unknown, _b: unknown, _c: unknown, at: Vector2) => { put.push([at.x, at.y]) } } as never
  const sharp = createSharp({ renderer, frame, token, many, clock: () => time.now, ask: async (url, stop) => { asked.push(url); stops.push(stop); return answer() } })
  const run = async (x: number, z: number, frames: number, on = true) => { for (let i = 0; i < frames; i++) { sharp.update(x, z, 0.05, on); await settle(); await settle() } }
  return { asked, put, stops, frame, time, sharp, run }
}
beforeEach(() => { sharpProgram.ready = true; vi.stubGlobal('createImageBitmap', async () => ({ width: DOTS, height: DOTS, close() {} })) })
afterEach(() => { vi.unstubAllGlobals(); sharpProgram.ready = false })

describe('sharp ground', () => {
  it('has a picture on every side, wherever one stands', () => {
    for (const many of [4, 6]) for (let i = 0; i < 400; i++) {
      const x = 90_000 + i * 0.137, y = 60_000 + i * 0.291, a = sharpFrom(x, y, many), reach = sharpReach(many)
      expect(x - reach).toBeGreaterThanOrEqual(a.x); expect(x + reach).toBeLessThanOrEqual(a.x + many); expect(y - reach).toBeGreaterThanOrEqual(a.y); expect(y + reach).toBeLessThanOrEqual(a.y + many)
    }
  })
  it('puts a picture where the ground looks for it, also west of zero', () => {
    for (const many of [4, 6]) for (const x of [-7, -1, 0, 1, 23_364, 23_365, 32_767]) for (let k = 0; k < SPLIT; k++) { const at = (((x * SPLIT + k) % many) + many) % many, c = sharpCorner({ x, y: x }); expect((c.x + k) % many).toBe(at); expect((c.y + k) % many).toBe(at); expect(c.x).toBeLessThan(12) }
  })
  it('asks nobody while it is off, or without a key', async () => {
    const a = world(); await a.run(100, 100, 5, false); expect(a.asked).toEqual([]); expect(sharpLook.uSharp.value).toBeNull()
    const b = world({ token: null }); await b.run(100, 100, 5); expect(b.asked).toEqual([]); a.sharp.dispose(); b.sharp.dispose()
  })
  it('asks Mapbox itself, the nearest picture first, each one once, and not for the corners', async () => {
    const w = world(), x = 300, z = 500; await w.run(x, z, 80)
    const at = { x: w.frame.zero.x * SPLIT + x / (w.frame.side / SPLIT), y: w.frame.zero.y * SPLIT + z / (w.frame.side / SPLIT) }
    const tiles = w.asked.map((u) => { const m = /^https:\/\/api\.mapbox\.com\/v4\/mapbox\.satellite\/17\/(\d+)\/(\d+)@2x\.jpg90\?access_token=pk\.a\.b$/.exec(u)!; return { x: +m[1], y: +m[2] } })
    expect(tiles[0]).toEqual({ x: Math.floor(at.x), y: Math.floor(at.y) }); expect(new Set(w.asked).size).toBe(w.asked.length); expect(w.asked.length).toBeGreaterThan(20); expect(w.asked.length).toBeLessThanOrEqual(36)
    const far = tiles.map((t) => sharpFar(at.x, at.y, t)); expect(Math.max(...far)).toBeLessThan(2.5); expect(far).toEqual(far.toSorted((a, b) => a - b))
    const real = tileAt(PLACE, 17); expect(Math.abs(tiles[0].x - real.x)).toBeLessThan(5); expect(Math.abs(tiles[0].y - real.y)).toBeLessThan(5)
    expect(w.put.length).toBe(w.asked.length); w.put.forEach(([px, py], i) => expect([px, py]).toEqual([(tiles[i].x % 6) * DOTS, (tiles[i].y % 6) * DOTS]))
    expect(sharpLook.uSharpOn.value).toBe(1); w.sharp.dispose(); expect(sharpLook.uSharp.value).toBeNull(); expect(sharpProgram.wanted).toBe(false)
  })
  it('asks only for what is new when one walks on, also when the zero point moves', async () => {
    const w = world(); await w.run(0, 0, 80); const before = w.asked.length, step = w.frame.side / SPLIT
    await w.run(step, 0, 40); const fresh = w.asked.length - before; expect(fresh).toBeGreaterThan(2); expect(fresh).toBeLessThanOrEqual(8)
    w.frame.zero = { x: w.frame.zero.x + 1, y: w.frame.zero.y }; await w.run(step - w.frame.side, 0, 20); expect(w.asked.length - before).toBe(fresh); w.sharp.dispose()
  })
  it('gives the graphics card no picture while it still translates the program', async () => {
    sharpProgram.ready = false; const w = world(); await w.run(0, 0, 40); expect(w.asked.length).toBeGreaterThan(20); expect(w.put).toEqual([]); expect(sharpLook.uSharpOn.value).toBe(0)
    sharpProgram.ready = true; await w.run(0, 0, 50); expect(w.put.length).toBe(w.asked.length); expect(sharpLook.uSharpOn.value).toBe(1); w.sharp.dispose()
  })
  it('goes away softly and stops what is on its way', async () => {
    const w = world({ answer: () => new Promise<Response>(() => {}) }); await w.run(0, 0, 20); expect(w.asked.length).toBe(6); expect(sharpLook.uSharpOn.value).toBeGreaterThan(0.5)
    await w.run(0, 0, 2, false); expect(sharpLook.uSharpOn.value).toBeGreaterThan(0); await w.run(0, 0, 40, false); expect(sharpLook.uSharpOn.value).toBe(0); expect(w.stops.every((s) => s.aborted)).toBe(true); w.sharp.dispose()
  })
  it('says so when the key is refused, and does not ask again', async () => {
    const w = world({ answer: () => new Response('', { status: 403 }) }); await w.run(0, 0, 60); expect(w.sharp.trouble()).toMatch(/does not accept the key/); expect(w.sharp.trouble()).not.toContain('pk.'); expect(w.asked.length).toBeLessThanOrEqual(6); w.sharp.dispose()
  })
  it('waits before it asks again when Mapbox is silent', async () => {
    const w = world({ answer: () => new Response('', { status: 503 }) }); await w.run(0, 0, 80); const first = w.asked.length; expect(first).toBe(new Set(w.asked).size); expect(w.sharp.trouble()).toBeNull()
    w.time.now = 16_000; await w.run(0, 0, 10); expect(w.asked.length).toBeGreaterThan(first); w.sharp.dispose()
  })
})
