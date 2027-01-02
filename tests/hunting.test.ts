/** A whole hunt without a picture: what a shot does, the slow motion, bites, and waking up at the road. */
import { PerspectiveCamera, Scene, Vector3 } from 'three'
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest'
import type { Target } from '../src/animals/animals'
import { PREY, TAKES, type Part } from '../src/animals/hunt'
import type { Name } from '../src/animals/kinds'
import { add, NONE, type Deed } from '../src/saving/trophies'

const keys = new Set<(e: Event) => void>()
beforeAll(() => { vi.stubGlobal('localStorage', { getItem: () => null, setItem() {}, removeItem() {}, clear() {} }); vi.stubGlobal('matchMedia', () => ({ matches: false })); vi.stubGlobal('window', globalThis); vi.stubGlobal('KeyboardEvent', class extends Event { constructor(public code: string) { super('keydown') } }); vi.stubGlobal('addEventListener', (_: string, f: (e: Event) => void) => keys.add(f)); vi.stubGlobal('removeEventListener', (_: string, f: (e: Event) => void) => keys.delete(f)) })
afterAll(() => { vi.unstubAllGlobals() }); beforeEach(() => keys.clear())

async function set({ kind = 'bear' as Name, far = 40, calm = false, wall = false } = {}) {
  const { createHunting } = await import('../src/visit/hunting'), { ui } = await import('../src/ui/store'); ui.set({ attacks: true, life: null, faint: false, film: null, mark: null, hint: null, bites: 0 })
  const t: Target = { key: 'w1#0:1', kind, x: 0, y: 0, z: -far, yaw: Math.PI / 2, speed: 0, high: 1.1, long: 0.85, wide: 0.28, down: false, tall: 1, runs: false, head: { x: 0.8, y: 1.3, z: -far, r: 0.15 }, heart: { x: 0.3, y: 0.6, z: -far, r: 0.17 }, left: 1, angry: false }
  const camera = new PerspectiveCamera(50, 1.6), person = { place: new Vector3(), still: false, lies: false, power: 0, scope: vi.fn(), input: { look: vi.fn() } }, told: unknown[][] = [], deeds: Deed[] = [], sounds: string[] = []; let hurt = 0, all = NONE, woke = 0, calmed = 0, banged: unknown[] = []
  const animals = { targets: () => [t], calls: () => {}, calm: () => { calmed++; t.angry = false }, away: () => { calmed += 10 } }, alive = { bang: (...a: unknown[]) => { banged = a }, hit: () => { t.down = true; return true }, callers: () => [], wound: (_: string, points: number) => { hurt += points; t.left = Math.max(0, 1 - hurt / PREY[kind].life); t.angry = t.left > 0 && !!PREY[kind].fights; return { kind, name: PREY[kind].name, left: t.left, tall: 1 } } }
  const ground = { height: () => 0, trunks: () => [], onShift: () => () => {} }, physics = { free: (_: unknown, __: unknown, most: number) => (wall ? Math.min(most, 0.4) : most) }
  const h = createHunting({ scene: new Scene(), camera, ground: ground as never, animals: animals as never, alive: alive as never, together: { hit: (...a: unknown[]) => { told.push(a) } } as never, sound: { cry: () => { sounds.push('cry'); return 1 }, does: (n: string) => { sounds.push(n) } } as never, physics: () => physics as never, person: () => person as never, calm, tile: (v) => [v.x, v.z, v.y], tally: (d) => { deeds.push(d); return (all = add(all, d)) }, wake: () => { woke++; person.lies = false } })
  const shoot = (part: Part | null) => h.shot({ from: new Vector3(0, 1.5, 0), to: new Vector3(0, 1, -far), key: part && t.key, part } as never), run = (seconds: number) => { for (let s = 0; s < seconds; s += 1 / 60) { h.before(); camera.position.set(0, 2, 3); h.update(1 / 60, true) } }
  return { h, t, ui, camera, person, told, deeds, sounds, shoot, run, all: () => all, woke: () => woke, calmed: () => calmed, banged: () => banged }
}

test('a big one lives after a shot in the body, and falls when it has had enough', async () => {
  const s = await set(), { life } = PREY.bear; s.shoot('body'); expect(s.t.down).toBe(false); expect(s.banged()).toEqual([0, 0, 'w1#0:1']); expect(s.told[0]).toEqual([null, [0, 0, 1.5], [0, -40, 1], ['w1#0:1', TAKES.body]]); expect(s.ui.get().mark).toMatchObject({ part: 'body', name: 'Bear' }); expect(s.sounds).toContain('cry'); s.run(2); expect(s.ui.get().mark).toBe(null)
  for (let i = 1; i < life; i++) s.shoot('body'); expect(s.t.down).toBe(true); expect(s.told.at(-1)![0]).toBe('w1#0:1'); expect(s.h.busy).toBe(false); expect(s.all()).toMatchObject({ shots: life, hits: life, kills: 1, perfect: 0 }); expect(s.ui.get().hint?.text).toMatch(/^Bear, 40 m\. You are a Beginner now!/); s.h.dispose()
})
test('a shot past everything is heard, and counts as a shot', async () => { const s = await set(); s.shoot(null); expect(s.told).toEqual([[null, [0, 0, 1.5], [0, -40, 1]]]); expect(s.all()).toMatchObject({ shots: 1, hits: 0, kills: 0 }); s.h.dispose() })
test('a shot in the head begins the slow motion: it falls when the bullet arrives, and the camera comes back', async () => {
  const s = await set(); s.shoot('head'); expect(s.h.busy).toBe(true); expect(s.person.still).toBe(true); expect(s.t.down).toBe(false); expect(s.told[0]![0]).toBe('w1#0:1'); expect(s.ui.get().film).toEqual({ title: 'Head shot', line: 'Bear, 40 m' }); expect(s.h.pace).toBeLessThan(0.3)
  let near = 99; for (let i = 0; i < 75; i++) { s.run(1 / 60); near = Math.min(near, s.camera.position.distanceTo(new Vector3(0, 0.6, -40))); expect(Number.isFinite(s.camera.position.x + s.camera.quaternion.x)).toBe(true); expect(s.camera.position.y).toBeGreaterThan(0.25) } expect(s.t.down).toBe(true); expect(near).toBeLessThan(4); expect(s.camera.fov).toBeLessThan(45)
  s.run(4); expect(s.h.busy).toBe(false); expect(s.h.pace).toBe(1); expect(s.camera.fov).toBe(50); expect(s.camera.position.z).toBe(3); expect(s.person.still).toBe(false); expect(s.ui.get().film).toBe(null); expect(s.all()).toMatchObject({ kills: 1, perfect: 1, far: 40 }); expect(s.ui.get().hint?.text).toMatch(/head shot, 40 m/); s.h.dispose(); expect(keys.size).toBe(0)
})
test('a tap ends it, and with less movement or from near there is none', async () => {
  const s = await set(); s.shoot('heart'); for (const k of keys) k(new Event('pointerdown')); expect(s.h.busy).toBe(true); s.run(0.5); for (const k of keys) k(new Event('pointerdown')); expect(s.h.busy).toBe(false); expect(s.t.down).toBe(true); expect(s.camera.fov).toBe(50); expect(s.all().kills).toBe(1); s.h.dispose()
  for (const o of [{ calm: true }, { far: 8 }]) { const c = await set(o); c.shoot('head'); expect(c.h.busy).toBe(false); expect(c.t.down).toBe(true); expect(c.all().perfect).toBe(1); c.h.dispose() }
})
test('bites hurt, it gets better by itself, and who has nothing left wakes up at the road', async () => {
  const s = await set({ far: 1.4 }), bite = () => s.h.bite({ kind: 'bear', x: 0, y: 0, z: -1.4, tall: 1 }), { bite: takes } = PREY.bear.fights!; bite(); expect(s.ui.get().life).toBe(100 - takes); expect(s.ui.get().bites).toBe(1); s.run(0.3); expect(s.person.input.look).toHaveBeenCalled(); s.run(4); expect(s.ui.get().life).toBe(100 - takes); s.run(8); expect(s.ui.get().life).toBe(null)
  for (let i = 0; i < 9 && !s.ui.get().faint; i++) bite(); expect(s.ui.get().faint).toBe(true); expect(s.person).toMatchObject({ lies: true, still: true }); expect(s.calmed()).toBe(1); expect(s.h.busy).toBe(true); expect(s.h.prey).toBe(false); const n = s.ui.get().bites; bite(); expect(s.ui.get().bites).toBe(n); s.run(4); expect(s.woke()).toBe(1); expect(s.calmed()).toBe(11); expect(s.person.still).toBe(false); expect(s.ui.get()).toMatchObject({ faint: false, life: null }); expect(s.ui.get().hint?.text).toMatch(/bear was stronger.*nothing is lost/); expect(s.all().faints).toBe(1); s.h.dispose()
})
test('nothing bites through a wall, and nobody is attacked who does not want it', async () => { const s = await set({ far: 1.6, wall: true }); s.h.bite({ kind: 'bear', x: 0, y: 0, z: -1.6, tall: 1 }); expect(s.ui.get().life).toBe(null); expect(s.h.prey).toBe(true); s.ui.set({ attacks: false }); expect(s.h.prey).toBe(false); s.h.dispose() })
