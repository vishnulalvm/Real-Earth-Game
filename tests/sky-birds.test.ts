import { PerspectiveCamera, Scene, Vector3, type InstancedBufferAttribute, type Mesh } from 'three'
import { expect, test } from 'vitest'
import { COVER, ROAD, WATER, type House, type Pack, type Road, type Water } from '../src/data/pack'
import type { Weather } from '../src/data/weather'
import { BIRDS, choose, living, NAMES, type BirdName, type Spot } from '../src/sky/birds-kinds'
import { buildWater } from '../src/built/water.build'
import { createWhere, isTown, isVillage } from '../src/sky/birds-where'
import { createLife, MOST } from '../src/sky/life'
import { PLACES } from '../src/ui/places'
import { makeLook } from '../src/world/look'
import type { Ground, Piece } from '../src/world/parts'

const FINE: Weather = { temperature: 27, humidity: 60, rain: 0, wind: 8, from: 270, clouds: 0.2 }, SIDE = 1200
const all = (s: Spot) => { const l = living(s); return new Set<BirdName>([l.flock, l.circle, l.ground, l.swim].flatMap((c) => (Object.keys(c) as BirdName[]).filter((k) => c[k]! > 0))) }
const place = (name: string) => PLACES.find((p) => p.name === name)!
const HIGH: Record<string, number> = { Palakkad: 86, Munnar: 1500, Varkala: 20, 'Fort Kochi': 3, Paris: 35, Zermatt: 1613, 'Cape Town': 60, Kyoto: 50, 'Rio de Janeiro': 10, Queenstown: 318 }

/* ---------- who lives where ---------- */

test('the right birds live at each place of the list', () => {
  const of = (name: string, month: number, more: Partial<Spot> = {}) => all({ ...place(name), high: HIGH[name]!, month, ...more })
  for (const k of ['egret', 'blackKite', 'myna', 'houseCrow', 'hen', 'peacock'] as const) expect(of('Palakkad', 12, { village: true, rice: true }).has(k), k).toBe(true)
  expect(of('Varkala', 12, { sea: true }).has('brahminyKite')).toBe(true); expect(of('Fort Kochi', 6, { town: true }).has('pigeon')).toBe(true)
  for (const m of [1, 7]) { expect(of('Zermatt', m).has('chough')).toBe(true); expect(of('Zermatt', m).has('goldenEagle')).toBe(true) }
  expect(of('Paris', 6, { town: true }).has('swift')).toBe(true); expect(of('Paris', 1, { town: true }).has('swift')).toBe(false); expect(of('Paris', 1, { town: true }).has('crow')).toBe(true); expect(of('Paris', 1, { town: true }).has('pigeon')).toBe(true); expect(of('Paris', 6, { town: true }).has('blackKite')).toBe(false)
  expect(of('Cape Town', 1, { sea: true }).has('kelpGull')).toBe(true); expect(of('Cape Town', 1).has('guineafowl')).toBe(true); expect(of('Kyoto', 5).has('blackKite')).toBe(true)
  expect(of('Rio de Janeiro', 6, { sea: true }).has('frigatebird')).toBe(true); expect(of('Rio de Janeiro', 6).has('blackVulture')).toBe(true); expect(of('Queenstown', 1).has('kea')).toBe(true)
})
test('nobody is where he does not belong', () => {
  const months = [1, 4, 7, 10], kinds = [{}, { town: true }, { village: true }, { rice: true, water: true }, { sea: true }, { dry: true }]
  for (const p of PLACES) for (const month of months) for (const k of kinds) { const s = all({ ...p, high: HIGH[p.name]!, month, ...k }); if (p.name !== 'Queenstown') expect(s.has('kea'), p.name).toBe(false); if (p.name !== 'Rio de Janeiro') { expect(s.has('frigatebird')).toBe(false); expect(s.has('blackVulture')).toBe(false) } if (p.lat > 20 || p.lon < 60) { expect(s.has('myna'), p.name).toBe(false); expect(s.has('peacock'), p.name).toBe(false) } if (p.name !== 'Zermatt') expect(s.has('chough')).toBe(false) }
  for (const month of months) { expect(all({ lat: 25, lon: 5, month, high: 500, dry: true }).has('egyptianVulture')).toBe(true); expect(all({ lat: 25, lon: 5, month, high: 500, dry: true }).has('egret')).toBe(false) }
  // geese go north for the summer, and come south for the winter
  expect(all({ lat: 66, lon: 25, month: 6, high: 100 }).has('goose')).toBe(true); expect(all({ lat: 66, lon: 25, month: 1, high: 100 }).has('goose')).toBe(false); expect(all({ lat: 52, lon: 10, month: 11, high: 100 }).has('goose')).toBe(true); expect(all({ lat: 52, lon: 10, month: 6, high: 100 }).has('goose')).toBe(false)
  expect(all({ lat: -75, lon: 20, month: 7, high: 2000 }).size).toBe(0)
  for (const p of PLACES) expect(living({ ...p, high: 3, month: 12, sea: true, water: true }).swim.duck, p.name).toBeUndefined(); expect(living({ ...place('Kyoto'), high: 50, month: 5, water: true }).swim.duck).toBeGreaterThan(0)
})
test('everywhere on Earth the table gives known birds and good numbers', () => {
  for (let lat = -80; lat <= 80; lat += 8) for (let lon = -180; lon < 180; lon += 12) for (const month of [1, 7]) for (const o of [{ village: true }, { town: true, sea: true }, { dry: true }, { rice: true }]) { const l = living({ lat, lon, month, high: 200, ...o }); for (const c of Object.values(l)) for (const [k, v] of Object.entries(c)) { expect(NAMES).toContain(k); expect(v).toBeGreaterThanOrEqual(0) } }
})
test('chosen by a number: the likelier ones more often, and nobody from nothing', () => {
  expect(choose({}, 0.5)).toBeNull(); expect(choose({ crow: 0 }, 0.5)).toBeNull(); let crows = 0; for (let i = 0; i < 100; i++) if (choose({ crow: 3, hen: 1 }, i / 100) === 'crow') crows++; expect(crows).toBeGreaterThan(70); expect(crows).toBeLessThan(80); expect(choose({ crow: 3, hen: 1 }, 1)).toBe('hen')
})
test('all birds have their real size, and can walk or fly', () => {
  for (const n of NAMES) { const b = BIRDS[n]; expect(b.wing[0] * 2, n).toBeGreaterThan(0.2); expect(b.wing[0] * 2, n).toBeLessThan(2.8); expect(b.body[0]).toBeLessThan(b.wing[0] * 1.2); expect(b.many[1]).toBeLessThanOrEqual(12) } expect(MOST).toBeLessThanOrEqual(40)
})

/* ---------- on the ground ---------- */

const ring = (x: number, z: number, w: number, d: number) => new Float32Array([x, z, x + w, z, x + w, z + d, x, z + d].map((v) => v / SIDE))
/** A flat village: rows of houses 10 x 8 m on both sides of a road that runs from west to east, with a pond. */
function village({ houses = true, pond = true, cover = COVER.palms as number } = {}) {
  const home: House[] = []; if (houses) for (let x = 20; x < 1180; x += 34) for (const z of [570, 622, 660]) home.push({ kind: 0, floors: 1, roof: 1, colour: 0, floor: 50, height: 3.4, seed: x, rings: [ring(x, z, 10, 8)] })
  const road: Road = { kind: ROAD.small, surface: 0, bridge: false, width: 5, name: '', points: new Float32Array([0, 50, 0.5, 1, 50, 0.5]) }, water: Water = { kind: WATER.lake, line: false, width: 0, level: 49.8, rings: [new Float32Array([500, 49.8, 520, 560, 49.8, 520, 560, 49.8, 560, 500, 49.8, 560].map((v, i) => (i % 3 === 1 ? v : v / SIDE)))] }
  const pack = { side: SIDE, n: 257, houses: () => home, roads: () => [road], waters: () => (pond ? [water] : []), cover: () => ({ n: 4, cells: new Uint8Array(16).fill(cover) }) } as unknown as Pack, piece: Piece = { tile: { x: 23369, y: 15402 }, version: 1, pack, x: 0, z: 0 }
  const height = (x: number, z: number) => (x >= 0 && z >= 0 && x < SIDE && z < SIDE ? (pond && x > 500 && x < 560 && z > 520 && z < 560 ? 48.6 : 50) : null)
  return { ground: { frame: { zero: piece.tile, side: SIDE }, height, pieces: () => [piece], onPieces: () => () => {}, onShift: () => () => {}, trunks: () => [] } satisfies Ground, home }
}
const chance = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
function world({ calm = false, seed = 7, lat = 10.77, lon = 76.74, date = '2026-12-24T06:00:00Z', at = [600, 604], snow = 1e5, amount = 1, land = village() } = {}) {
  const scene = new Scene(), look = makeLook(), camera = new PerspectiveCamera(), focus = new Vector3(at[0], 50, at[1]); look.snow.value = snow
  const life = createLife({ scene, look, calm, height: land.ground.height, ground: land.ground, region: () => ({ lat, lon, green: 0.8, date: new Date(date) }), random: chance(seed), clock: () => 1.7e9 }); life.amount(amount)
  const run = (seconds: number, each?: () => void, w = FINE, sun = 0.6) => { for (let t = 0; t < seconds; t += 1 / 30) { life.update(camera, focus, 1 / 30, w, sun); each?.() } }
  const array = (n: string) => ((scene.getObjectByName('birds') as Mesh).geometry.getAttribute(n) as InstancedBufferAttribute).array as Float32Array
  /** The birds on the ground, or just started from there. */
  const birds = () => { const from = life.count.flock + life.count.circling, p = array('place'), w = array('wing'); return Array.from({ length: life.count.ground }, (_, i) => { const k = (from + i) * 4; return { kind: NAMES[p[k + 3]!]!, x: p[k]!, y: p[k + 1]!, z: p[k + 2]!, open: w[k]!, shown: w[k + 3]! } }) }
  return { scene, life, focus, run, birds, look }
}
/** Goes through the village until somebody of the wanted kind is near. */
function find(want: (k: BirdName) => boolean, o: Parameters<typeof world>[0] = {}) {
  for (let i = 0; i < 40; i++) { const w = world({ ...o, at: [100 + i * 26, 604], date: `2026-12-${String(1 + (i % 28)).padStart(2, '0')}T06:00:00Z` }); w.run(4); if (w.birds().some((b) => want(b.kind as BirdName))) return w }
  throw new Error('nobody came')
}

test('a village and a town are told apart, and hens at their houses count as village', () => { const a = { houses: 30, shops: 0, wall: 3, cover: 0, rice: false, water: 99, sea: 99 }; expect(isVillage(a, 10)).toBe(true); expect(isTown(a, 48)).toBe(true); expect(isTown({ ...a, houses: 80 }, 10)).toBe(true); expect(isVillage({ ...a, houses: 0 }, 10)).toBe(false) })
test('where they may stand: not in a house, on the road or in the pond', () => {
  const { ground } = village(), w = createWhere(ground); for (let i = 0; i < 5; i++) w.look(600, 604); expect(w.ready()).toBe(true); expect(w.free(600, 612)).toBe(true); expect(w.free(604, 574)).toBe(false); expect(w.house(604, 574, 0)).toBeGreaterThan(53); expect(w.house(604, 560, 0)).toBe(-Infinity); expect(w.free(600, 601)).toBe(false); expect(w.road(600, 601, 0)).toBe(true); expect(w.road(600, 610, 0)).toBe(false); expect(w.free(530, 540)).toBe(false); expect(w.afloat(530, 540)).toBe(true); expect(w.water(530, 540)).toBeCloseTo(49.8, 3); expect(w.free(-5, 600)).toBe(false)
})
test('swimming birds lie on the water as it is drawn, also where a river falls along its shore', () => {
  // a bent river whose shore falls by 0.6 m; the one level it carries is right only in its middle
  const { ground } = village(), corners = [[500, 50, 520], [560, 49.9, 512], [640, 49.6, 530], [700, 49.4, 520], [700, 49.4, 550], [640, 49.6, 562], [560, 49.9, 545], [500, 50, 555]], river: Water = { kind: WATER.river, line: false, width: 0, level: 49.7, rings: [new Float32Array(corners.flatMap(([x, y, z]) => [x! / SIDE, y!, z! / SIDE]))] }
  const pack = { ...ground.pieces()[0]!.pack, n: 9, waters: () => [river], heights: () => new Float32Array(11 * 11).fill(48) } as unknown as Pack, where = createWhere({ ...ground, height: () => 48, pieces: () => [{ ...ground.pieces()[0]!, pack }] }); where.look(600, 560)
  const part = buildWater(pack, SIDE).data.parts[0]!, at = (i: number) => [0, 1, 2].map((k) => part.shorts[part.index[i]! * 4 + k]! * part.scale + part.at[k]!) as [number, number, number]; let n = 0
  for (let i = 0; i < part.index.length; i += 3) { const [a, b, c] = [at(i), at(i + 1), at(i + 2)], m = [0, 1, 2].map((k) => a[k]! * 0.5 + b[k]! * 0.3 + c[k]! * 0.2) as [number, number, number]; expect(Math.abs(where.water(m[0], m[2])! - m[1])).toBeLessThan(0.02); expect(where.afloat(m[0], m[2])).toBe(true); n++ }
  expect(n).toBeGreaterThan(3); expect(where.water(450, 535)).toBeNull()
  // where it runs down a slope nobody swims
  const fall = corners.map(([x, y, z]) => [x! / SIDE, 50 + (y! - 50) * 12, z! / SIDE]), wild = createWhere({ ...ground, height: () => 40, pieces: () => [{ ...ground.pieces()[0]!, pack: { ...pack, waters: () => [{ ...river, rings: [new Float32Array(fall.flat())] }] } as unknown as Pack }] }); wild.look(600, 560); expect(wild.water(600, 535)).not.toBeNull(); expect(wild.afloat(600, 535)).toBe(false)
})
test('in the air they keep above the roofs, and never cross a place of towers', { timeout: 40_000 }, () => {
  const town = (tall: number) => { const land = village({ pond: false }); for (const h of land.home) h.height = tall; return land }
  const fly = (tall: number) => {
    let seen = 0
    for (let i = 0; i < 8; i++) {
      const land = town(tall), w = world({ land, seed: 3 + i, date: `2026-12-${10 + i}T06:00:00Z` }), P = ((w.scene.getObjectByName('birds') as Mesh).geometry.getAttribute('place') as InstancedBufferAttribute).array
      w.run(260, () => { const n = w.life.count.flock + w.life.count.circling; for (let k = 0; k < n; k++) { const x = P[k * 4]!, z = P[k * 4 + 2]!; for (const h of land.home) { const r = h.rings[0]!; if (x > r[0]! * SIDE && x < r[2]! * SIDE && z > r[1]! * SIDE && z < r[5]! * SIDE) { seen++; expect(P[k * 4 + 1]).toBeGreaterThan(50 + tall) } } } })
    }
    return seen
  }
  expect(fly(45)).toBeGreaterThan(500); expect(fly(120)).toBe(0)
})
test('two visitors see the same birds in the same places, and on another day others', { timeout: 40_000 }, () => {
  const list = (seed: number, date?: string) => { const w = world({ seed, ...(date ? { date } : {}) }); w.run(3); return w.life.who() }; let other = 0
  expect(list(1)).toEqual(list(99)); for (let d = 1; d < 9; d++) if (JSON.stringify(list(1, `2026-11-0${d}T06:00:00Z`)) !== JSON.stringify(list(1))) other++; expect(other).toBeGreaterThan(6)
})
test('few: never more than forty, at most three groups, and nobody in a house, on the road or under water while one walks for ten minutes', { timeout: 40_000 }, () => {
  const w = world(), check = createWhere(village().ground); let a = 1, most = 0, some = 0, steps = 0
  w.run(600, () => { a += 0.002; w.focus.x = 600 + 260 * Math.sin(a * 0.7); w.focus.z = 604 + 60 * Math.sin(a * 1.9); if (steps++ % 15) return; check.look(w.focus.x, w.focus.z); const b = w.birds(), c = w.life.count; most = Math.max(most, c.flock + c.circling + c.ground); if (b.length) some++
    for (const q of b) { expect(Number.isFinite(q.x + q.y + q.z)).toBe(true); expect(q.y).toBeGreaterThan(48.5); expect(check.house(q.x, q.z, 0) > q.y + 0.1, `${q.kind} in a house`).toBe(false); if (q.y < 50.2) { expect(check.road(q.x, q.z, 0), `${q.kind} on the road`).toBe(false); if (q.kind !== 'duck') expect(check.water(q.x, q.z), `${q.kind} in the pond`).toBeNull() } } })
  expect(most).toBeLessThanOrEqual(MOST); expect(some / (steps / 15)).toBeGreaterThan(0.2)
})
test('they come in softly and not right in front of somebody who has been there for a while', { timeout: 40_000 }, () => {
  const w = world(); let last = new Map<string, number>(); w.run(120, () => { w.focus.x += 1.4 / 30; const now = new Map<string, number>(); for (const [i, b] of w.birds().entries()) now.set(`${i} ${b.kind}`, b.shown); for (const [k, v] of now) { const before = last.get(k); if (before !== undefined) expect(v - before).toBeLessThan(0.08) } last = now })
})
test('when one comes close they fly up, keep over the ground, and settle again further away', { timeout: 40_000 }, () => {
  const w = find((k) => k === 'myna' || k === 'houseCrow'), b = w.birds().find((q) => q.kind === 'myna' || q.kind === 'houseCrow')!, at = { x: b.x, z: b.z }; let top = 0, flew = 0
  const mine = () => w.birds().filter((q) => q.kind === b.kind); w.focus.set(at.x + 7, 50, at.z)
  w.run(5, () => { if (Math.abs(w.focus.x - at.x) > 0.3) w.focus.x -= 1.4 / 30; for (const q of mine()) { top = Math.max(top, q.y); if (q.open > 0.9) flew++ } }); expect(top).toBeGreaterThan(53); expect(flew).toBeGreaterThan(10)
  w.run(60); const down = mine().filter((q) => q.y < 50.1); if (mine().length) { expect(down.length).toBe(mine().length); for (const q of down) { expect(q.open).toBeLessThan(0.02); expect(Math.hypot(q.x - w.focus.x, q.z - w.focus.z)).toBeGreaterThan(12) } }
})
test('they notice a jeep from further away than a person', { timeout: 40_000 }, () => {
  const [walked, driven] = [1.4, 12].map((speed) => { const w = find((k) => k === 'myna'), b = w.birds().find((q) => q.kind === 'myna')!, z = b.z; w.focus.set(b.x + 40, 50, z); let far = 0; w.run(40 / speed, () => { w.focus.x -= speed / 30; const up = w.birds().filter((q) => q.kind === 'myna' && q.y > 50.4); if (!far && up.length) far = Math.min(...up.map((q) => Math.hypot(q.x - w.focus.x, q.z - w.focus.z))) }); return far })
  expect(walked).toBeGreaterThan(1); expect(driven).toBeGreaterThan(walked! + 1.5)
})
test('hens run and do not fly', { timeout: 40_000 }, () => {
  const w = find((k) => k === 'hen' || k === 'rooster'), b = w.birds().find((q) => q.kind === 'hen')!; let most = 0; w.focus.set(b.x + 4, 50, b.z); w.run(8, () => { const h = w.birds().filter((q) => q.kind === 'hen')[0]; if (h && Math.hypot(h.x - w.focus.x, h.z - w.focus.z) > 1) { const d = Math.hypot(h.x - w.focus.x, h.z - w.focus.z); w.focus.x += ((h.x - w.focus.x) / d) * 1.4 / 30; w.focus.z += ((h.z - w.focus.z) / d) * 1.4 / 30 } for (const q of w.birds()) if (q.kind === 'hen' || q.kind === 'rooster') most = Math.max(most, q.y) }); expect(most).toBeLessThan(50.3)
})
test('calm: no swarm, they start one after another', { timeout: 40_000 }, () => {
  const both = [false, true].map((calm) => { const w = find((k) => k === 'myna' || k === 'houseCrow', { calm }), b = w.birds().find((q) => q.kind === 'myna' || q.kind === 'houseCrow')!; w.focus.set(b.x + 5, 50, b.z); let most = 0; w.run(1.6, () => { w.focus.x -= 1.4 / 30; most = Math.max(most, w.birds().filter((q) => q.y > 50.3).length) }); return most }); expect(both[1]).toBeLessThanOrEqual(2); expect(both[1]).toBeLessThanOrEqual(both[0]!)
})
test('at night, in the rain and without any amount nobody is there', { timeout: 40_000 }, () => {
  const w = find((k) => k === 'myna'); w.run(8, undefined, FINE, -0.4); expect(w.life.count.ground).toBe(0); w.run(20, () => expect(w.life.count.ground).toBe(0), FINE, -0.4); const r = find((k) => k === 'myna'); r.run(8, undefined, { ...FINE, rain: 4 }); expect(r.birds().filter((q) => q.kind !== 'duck')).toHaveLength(0)
  const none = world({ amount: 0 }); none.run(200, () => { const c = none.life.count; expect(c.flock + c.circling + c.ground).toBe(0) })
})
test('less amount, fewer birds', { timeout: 40_000 }, () => { const sum = (amount: number) => { let n = 0; for (let i = 0; i < 12; i++) { const w = world({ amount, at: [100 + i * 85, 604] }); w.run(3); n += w.life.count.ground } return n }; expect(sum(0.3)).toBeLessThan(sum(1) * 0.75) })
test('on snow only one or two are out, of those that stay in winter', { timeout: 40_000 }, () => {
  for (let i = 0; i < 14; i++) { const w = world({ lat: 46.02, lon: 7.75, at: [100 + i * 75, 604], snow: -500 }); w.run(4); const kinds = new Map<string, number>(); for (const b of w.birds()) { if (b.kind === 'duck') continue; expect('snow' in BIRDS[b.kind as BirdName] && (BIRDS[b.kind as BirdName] as { snow?: boolean }).snow, b.kind).toBe(true); kinds.set(b.kind, (kinds.get(b.kind) ?? 0) + 1) } expect([...kinds.values()].reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(6) }
})
test('all birds are one thing to draw, and the zero point can move', () => {
  const w = world(); w.run(3); expect(w.scene.children.map((c) => c.name).sort()).toEqual(['birds', 'fireflies']); w.life.dispose(); expect(w.scene.children).toHaveLength(0)
})
