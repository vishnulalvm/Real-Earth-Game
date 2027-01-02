/** Things that do something, as they come from the server and stand in the world: a parked car, a boat on the water, a gun, an animal that lives, and what others near tell of them. With a pretend land, and the samples that the server shows to the AI. */
import { Group, InstancedMesh, Matrix4, PerspectiveCamera, Scene, Vector3 } from 'three'
import { beforeAll, describe, expect, test } from 'vitest'
import type { Life, Row } from '../src/assets/life'
import type { Near, NearSpot, NearThing } from '../src/assets/mine'
import { createShared, type Living } from '../src/assets/world'
import type { Pack } from '../src/data/pack'
import { heightIn } from '../src/data/pack'
import { createPhysics } from '../src/person/physics'
import { buildSurface } from '../src/person/surface'
import type { Friend } from '../src/together/others'
import type { Heard, Together } from '../src/together/together'
import type { Hit } from '../src/together/wire'
import { createAlive } from '../src/visit/alive'
import { noBare } from '../src/world/bare'
import { toPlace } from '../src/world/geo'
import { makeLook } from '../src/world/look'
import type { Ground, Piece } from '../src/world/parts'

const SIDE = 1200, AT = { x: 600, z: 600 }, THING = 'AAAAAAAAAAAAAAAA', SPOT = 'BBBBBBBBBBBBBBBB', FAR_SPOT = 'CCCCCCCCCCCCCCCC'
function land(): Ground {
  const n = 257, heights = new Float32Array((n + 2) ** 2).fill(5), pack = { bytes: new ArrayBuffer(0), x: 23370, y: 15398, version: 1, side: SIDE, n, heights: () => heights, picture: () => null, roads: () => [], houses: () => [], waters: () => [], cover: () => null } as unknown as Pack, piece: Piece = { tile: { x: 0, y: 0 }, version: 1, pack, x: 0, z: 0 }, surface = buildSurface(pack, SIDE).data
  return { frame: { zero: { x: 23370, y: 15398 }, side: SIDE }, pieces: () => [piece], onPieces: () => () => {}, onShift: () => () => {}, height: (x, z) => (x >= 0 && z >= 0 && x < SIDE && z < SIDE ? heightIn(heights, n, x / SIDE, z / SIDE) : null), roads: () => surface, solids: () => [] }
}
type Made = { file: ArrayBuffer; facts: { size: [number, number, number]; triangles: number; life: Life } }
const made: Record<string, Made> = {}
beforeAll(async () => {
  const from = (p: string) => import(/* @vite-ignore */ new URL(`../server/mcp/${p}`, import.meta.url).href) as Promise<Record<string, never>>, { build } = (await from('build.mjs')) as unknown as { build: (r: unknown) => { glb: Uint8Array; facts: Made['facts'] } }, { readRecipe } = (await from('recipe.mjs')) as unknown as { readRecipe: (r: unknown) => unknown }, { EXAMPLES } = (await from('examples.mjs')) as unknown as { EXAMPLES: Record<string, unknown> }
  for (const name of ['car', 'boat', 'gun', 'animal', 'pet']) { const m = build(readRecipe(EXAMPLES[name])); made[name] = { file: Uint8Array.from(m.glb).buffer, facts: m.facts } }
}, 60_000)

async function standing(name: string, over: { spot?: Partial<NearSpot>; out?: () => ReadonlySet<string>; moves?: () => boolean } = {}) {
  const ground = land(), physics = await createPhysics(ground), scene = new Scene(), given: string[] = [], taken: string[] = [], { file, facts } = made[name]
  const living: Living = { add: (key) => given.push(key), remove: (key) => taken.push(key), moves: over.moves ?? (() => false) }
  const shared = createShared({ scene, ground, bare: { value: noBare() }, physics: () => physics, calm: true, level: (x, z) => ground.height(x, z), file: () => Promise.resolve(file.slice(0)), prepare: () => Promise.resolve(), moved: () => {}, living, out: over.out, floats: (_x, _z, draft) => 9 - draft })
  const [w, h, d] = facts.size, thing: NearThing = { rev: 1, name, what: name, wide: Math.max(w, d), high: h, size: facts.size, triangles: facts.triangles, bytes: 9, rider: null, inside: false, life: facts.life, card: null }, spot: NearSpot = { id: SPOT, thing: THING, ...toPlace(ground.frame, AT.x, AT.z), turn: 0, lift: 0, low: false, hides: false, mine: false, ...over.spot }, near: Near = { n: 1, owner: false, things: new Map([[THING, thing]]), spots: [spot] }
  const run = async (seconds: number, focus: { x: number; y: number; z: number } = { x: AT.x + 7, y: 5, z: AT.z }) => { for (let t = 0; t < seconds; t += 0.1) { shared.update(focus, 0.1, { night: 0, amount: 2, big: false }); await new Promise((f) => setTimeout(f, 0)) } }
  /** How many of it are drawn, and how high the first one stands. */
  const drawn = () => { let n = 0, y = NaN; const m = new Matrix4(), v = new Vector3(); scene.traverse((o) => { if (o instanceof InstancedMesh && o.visible && o.count) { n = Math.max(n, o.count); o.getMatrixAt(0, m); y = Math.min(Number.isNaN(y) ? Infinity : y, v.setFromMatrixPosition(m).y) } }); return { n, y } }
  shared.show(near); await run(2); return { shared, physics, run, drawn, given, taken, end() { shared.dispose(); physics.dispose() } }
}

describe('a thing that does something, standing in the world', () => {
  test('a parked car is solid, and one gets in from its side', async () => {
    const s = await standing('car'); expect(s.shared.numbers()).toMatchObject({ 'solid things': 1 }); expect(s.shared.near(AT.x + 2, AT.z)).toMatchObject({ id: SPOT, kind: 'car' }); expect(s.shared.near(AT.x + 7, AT.z)).toBeNull()
    const t = s.shared.take(SPOT)!; expect(t).toMatchObject({ kind: 'car', thing: THING, rev: 1, spot: SPOT, life: { is: 'drive' } }); await s.run(0.5); expect(s.shared.numbers()).toMatchObject({ 'solid things': 0 }); expect(s.drawn().n).toBe(0); expect(s.shared.back(SPOT, 0, 0, 0, false)).toBe('goes'); s.end()
  })
  test('what somebody near drives does not stand there as well', async () => {
    let away = new Set([SPOT]); const s = await standing('car', { out: () => away }); expect(s.drawn().n).toBe(0); expect(s.shared.near(AT.x + 2, AT.z)).toBeNull(); expect(s.shared.take(SPOT)).toBeNull(); expect(s.shared.spots()).toEqual([])
    away = new Set(); await s.run(1.5); expect(s.drawn().n).toBe(1); expect(s.shared.near(AT.x + 2, AT.z)?.id).toBe(SPOT); s.end()
  })
  test('a boat lies on the water and not on the ground under it', async () => { const s = await standing('boat'); expect(s.drawn().y).toBeGreaterThan(8); expect(s.shared.near(AT.x + 4, AT.z)?.kind).toBe('boat'); s.end() })
  test('a gun is taken from near, and not with a full hand', async () => {
    const s = await standing('gun'); expect(s.shared.near(AT.x + 2, AT.z)).toMatchObject({ kind: 'gun' }); expect(s.shared.near(AT.x + 2, AT.z, true)).toBeNull(); expect(s.shared.near(AT.x + 3, AT.z)).toBeNull(); expect(s.shared.take(SPOT)).toMatchObject({ kind: 'gun', life: { is: 'gun' } }); s.end()
  })
  test('an animal is given to what makes it live once, and the still one goes when it moves', async () => {
    let moves = false; const s = await standing('animal', { moves: () => moves }); expect(s.given).toEqual([SPOT]); expect(s.drawn().n).toBe(1); moves = true; await s.run(0.5); expect(s.drawn().n).toBe(0); expect(s.shared.spots()).toEqual([]); expect(s.shared.numbers()).toMatchObject({ 'solid things': 0 }); expect(s.shared.lives(SPOT)).toBe(true)
    await s.run(1, { x: AT.x + 500, y: 5, z: AT.z }); expect(s.taken).toEqual([SPOT]); expect(s.shared.lives(SPOT)).toBe(false); s.end()
  })
  test('the visitor\'s own pet comes along by another way, and not from here', async () => { const s = await standing('pet', { spot: { mine: true } }); expect(s.given).toEqual([]); expect(s.shared.lives(SPOT)).toBe(true); s.end(); const other = await standing('pet'); expect(other.given).toEqual([SPOT]); other.end() })
})

describe('what the others tell', () => {
  async function set() {
    const ground = land(), physics = await createPhysics(ground), scene = new Scene(), camera = new PerspectiveCamera(); camera.position.set(AT.x, 7, AT.z + 12); camera.lookAt(AT.x, 5, AT.z); camera.updateMatrixWorld()
    const ears = new Set<Heard>(), hits: (string | null)[] = [], shots: number[] = [], heard: number[] = []; let told: Row[] = [], now = 0
    const together: Pick<Together, 'beasts' | 'hit' | 'listen'> = { beasts(rows) { told = typeof rows === 'function' ? rows() : rows }, hit: (key) => { hits.push(key) }, listen(h) { ears.add(h); return () => { ears.delete(h) } } }
    const alive = createAlive({ scene, camera, look: makeLook(), ground, animals: { targets: () => [], fall: () => false, fear: () => {}, bang: (x) => { heard.push(Math.round(x)) }, wound: () => null }, physics: () => physics, calm: false, file: () => Promise.resolve(made.pet.file.slice(0)), prepare: () => Promise.resolve(), together, here: () => AT, known: () => false, shots: (who, from) => { shots.push(who, Math.round(from.x)) } })
    const f = { id: 3 } as Friend, hear = (rows: Row[]) => { for (const e of ears) e.beasts?.(f, rows) }, shot = (h: Hit) => { for (const e of ears) e.hit?.(f, h) }
    const run = async (seconds: number, each: () => void = () => {}) => { physics.around([AT]); for (let t = 0; t < seconds; t += 0.05) { now++; if (now % 5 === 0) each(); alive.update(0.05, { focus: { ...AT, y: 5 }, night: 0, owner: { ...AT, y: 5, speed: 0, heading: 0, drives: false }, vehicle: null }, true); await new Promise((r) => setTimeout(r, 0)) } }
    return { alive, ears, hear, shot, run, hits, shots, heard, rows: () => told, ground, end() { alive.dispose(); physics.dispose() } }
  }
  test('the pet of somebody else is fetched, seen where they say, and never hit', async () => {
    const s = await set(), { zero } = s.ground.frame, row = (): Row => ({ key: FAR_SPOT, thing: THING, rev: 1, x: zero.x + (AT.x + 3) / SIDE, y: zero.y + AT.z / SIDE, high: 5, heading: 0, speed: 0, does: 'stands', pet: true }); await s.run(3, () => s.hear([row()]))
    const at = s.alive.spots().find((p) => p.key === FAR_SPOT)!; expect(at.x).toBeCloseTo(AT.x + 3, 0); expect(at.z).toBeCloseTo(AT.z, 0); expect(s.rows()).toEqual([]); expect(s.alive.hit(FAR_SPOT)).toBe(false); s.end(); expect(s.ears.size).toBe(0)
  })
  test('one\'s own pet comes, and the others are told of it', async () => {
    const s = await set(); s.alive.pets([{ spot: SPOT, thing: THING, rev: 1 }]); await s.run(3); expect(s.rows()).toMatchObject([{ key: SPOT, thing: THING, pet: true }]); expect(s.alive.hit(SPOT)).toBe(false); expect(Math.hypot(s.alive.spots()[0].x - AT.x, s.alive.spots()[0].z - AT.z)).toBeLessThan(6); s.end()
  })
  test('a shot of somebody else fells the animal here too, and one sees where it went', async () => {
    const s = await set(), life = made.animal.facts.life; if (life.is !== 'animal') throw Error('no animal'); const { readModel } = await import('../src/assets/model'), m = await readModel(made.animal.file.slice(0), { wide: null }); s.alive.living.add(SPOT, { model: m.thing ?? new Group(), life, thing: THING, rev: 1, x: AT.x, z: AT.z - 5, turn: 0, low: false, pet: false }); await s.run(2); expect(s.rows()).toMatchObject([{ key: SPOT, pet: false }])
    const { zero } = s.ground.frame; s.shot({ key: SPOT, from: [zero.x + AT.x / SIDE, zero.y + AT.z / SIDE, 6], to: [zero.x + AT.x / SIDE, zero.y + (AT.z - 5) / SIDE, 6] }); await s.run(0.5); expect(s.shots).toEqual([3, AT.x]); expect(s.heard).toEqual([AT.x]); expect(s.rows()).toMatchObject([{ key: SPOT, does: 'dead' }]); expect(s.alive.spots()).toEqual([]); s.end()
  })
})
