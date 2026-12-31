import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { COVER, readPack, type Pack } from '../src/data/pack'
import { tileOf } from '../src/world/geo'
import { build } from '../src/plants/plants.build'
import { MOST } from '../src/plants/where'
import { regionOf } from '../src/plants/regions'
import { FORMS, riceShape, teaShape } from '../src/plants/shapes'
import { trunksNear } from '../src/plants/trunks'

/** The squares that the server has made around the start place. Where the store is empty, only the made-up square is tested. */
const store = fileURLToPath(new URL('../store/squares/15/', import.meta.url)), zero = tileOf({ lat: 10.77, lon: 76.74 })
const stored = (x: number, y: number): Pack | null => {
  if (!existsSync(`${store}${x}`)) return null
  const f = readdirSync(`${store}${x}`).filter((n) => n.startsWith(`${y}.`) && n.endsWith('.rew')).pop(); if (!f) return null
  const b = readFileSync(`${store}${x}/${f}`); return readPack(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer)
}
const nine = Array.from({ length: 9 }, (_, i) => stored(zero.x + (i % 3) - 1, zero.y + Math.floor(i / 3) - 1)).filter((p) => p !== null)

/** A square with a road across the middle, one house, a pond, and the same cover everywhere. */
function madeUp(lat: number, lon: number, cover: number, height = 50, rgb = [120, 140, 100]): Pack {
  const n = 257, t = tileOf({ lat, lon }), heights = new Float32Array((n + 2) ** 2).fill(height), cells = new Uint8Array(64 * 64).fill(cover), pic = new Uint8Array(16 * 16 * 3).map((_, i) => rgb[i % 3])
  return {
    bytes: new ArrayBuffer(0), ...t, version: 1, quality: { height: 0, picture: 0, map: 0, all: 0 }, side: 1200, n, heights: () => heights, picture: () => ({ width: 16, height: 16, rgb: pic }), cover: () => ({ n: 64, cells }), names: () => [], sources: () => [],
    roads: () => [{ kind: 4, surface: 0, bridge: false, width: 5, name: '', points: new Float32Array([0, height, 0.5, 1, height, 0.52]) }],
    houses: () => [{ kind: 0, floors: 1, roof: 1, colour: 0, floor: height, height: 3, seed: 1, rings: [new Float32Array([0.3, 0.3, 0.31, 0.3, 0.31, 0.31, 0.3, 0.31])] }],
    waters: () => [{ kind: 1, line: false, width: 0, level: height, rings: [new Float32Array([0.6, height, 0.6, 0.65, height, 0.6, 0.65, height, 0.65, 0.6, height, 0.65])] }],
  }
}

const away = (x: number, z: number, ax: number, az: number, bx: number, bz: number) => { const dx = bx - ax, dz = bz - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1e-9))); return Math.hypot(x - ax - t * dx, z - az - t * dz) }
function inside(x: number, z: number, rings: Float32Array[], each: number, side: number): boolean {
  let odd = false
  for (const g of rings) for (let i = 0; i < g.length; i += each) { const k = (i + each) % g.length, ax = g[i] * side, az = g[i + each - 1] * side, bx = g[k] * side, bz = g[k + each - 1] * side; if (az > z !== bz > z && x < ax + ((z - az) / (bz - az)) * (bx - ax)) odd = !odd }
  return odd
}
/** How many plants stand where nothing may stand, counted with the true lines and not with the mask that kept them away. */
function wrong(pack: Pack, side: number, place: Float32Array): { road: number; house: number; water: number } {
  const out = { road: 0, house: 0, water: 0 }
  for (let i = 0; i < place.length; i += 4) {
    const x = place[i], z = place[i + 2]
    if (pack.roads().some((r) => { for (let k = 0; k + 3 < r.points.length; k += 3) if (away(x, z, r.points[k] * side, r.points[k + 2] * side, r.points[k + 3] * side, r.points[k + 5] * side) < r.width / 2 + (r.kind === 7 ? 0.5 : 0.95)) return true; return false })) out.road++
    if (pack.houses().some((h) => Math.hypot(h.rings[0][0] * side - x, h.rings[0][1] * side - z) < 150 && (inside(x, z, [h.rings[0]], 2, side) || h.rings[0].some((_, k, g) => k % 2 === 0 && away(x, z, g[k] * side, g[k + 1] * side, g[(k + 2) % g.length] * side, g[(k + 3) % g.length] * side) < 1.4)))) out.house++
    if (pack.waters().some((w) => (w.line ? (() => { const g = w.rings[0]; for (let k = 0; k + 3 < g.length; k += 3) if (away(x, z, g[k] * side, g[k + 2] * side, g[k + 3] * side, g[k + 5] * side) < w.width / 2) return true; return false })() : w.kind !== 5 && inside(x, z, w.rings, 3, side)))) out.water++
  }
  return out
}

describe('shapes', () => {
  it('have sound numbers and few enough triangles', () => {
    for (const f of FORMS) {
      const [near, less] = [f.make(true), f.make(false)]; for (const s of [near, less]) { expect(s.position.every(Number.isFinite) && s.normal.every(Number.isFinite)).toBe(true); expect(Math.max(...s.index)).toBeLessThan(s.position.length / 3) }
      expect(near.index.length / 3).toBeLessThan(2800); expect(less.index.length / 3).toBeLessThan(720)
    }
    for (const s of [teaShape(0), teaShape(1), teaShape(2), riceShape(0), riceShape(3)]) expect(s.position.every(Number.isFinite)).toBe(true)
  })
})

describe('what grows where', () => {
  it('is the same every time, and another place has other plants', () => {
    const [a, b, c] = [madeUp(10.77, 76.74, COVER.palms), madeUp(10.77, 76.74, COVER.palms), madeUp(10.77, 76.8, COVER.palms)].map((p) => build(p, 1200).data)
    expect(a.plants.place.length).toBeGreaterThan(1000); expect(b).toEqual(a); expect(c.plants.place.slice(0, 40)).not.toEqual(a.plants.place.slice(0, 40))
  })
  it('keeps to the limit of number, and each list is sorted by block', () => {
    for (const cover of [COVER.palms, COVER.wood, COVER.tea, COVER.scrub]) {
      const { plants, tea } = build(madeUp(10.09, 77.06, cover, 1500), 1200).data; expect(plants.form.length).toBeLessThan(MOST * 1.05); expect(tea.more.length / 4).toBeLessThan(110_000)
      for (let b = 0; b < 16; b++) for (let k = plants.starts[b]; k < plants.starts[b + 1]; k += 7) expect([Math.floor(plants.place[k * 4] / 300.001), Math.floor(plants.place[k * 4 + 2] / 300.001)]).toEqual([b % 4, Math.floor(b / 4)])
    }
  })
  it('gives no palms to the cold, the high and the dry lands', () => {
    const kinds = (p: Pack) => new Set([...build(p, 1200).data.plants.form].map((f) => FORMS[f].kind))
    expect(kinds(madeUp(69.6, 18.9, COVER.wood))).toEqual(new Set(['fir', 'birch', 'bush', 'scrub'])); expect(kinds(madeUp(10.09, 77.06, COVER.tea, 1500)).has('coconut')).toBe(false)
    const sand = madeUp(23.5, 10, COVER.farmland, 700, [255, 255, 237]); expect(regionOf(sand).name).toBe('dry'); expect(build(sand, 1200).data.plants.form.length).toBeLessThan(900); expect(regionOf(madeUp(48.85, 2.35, COVER.grass)).name).toBe('mild')
    expect(build(madeUp(46, 8, COVER.wood, 3900), 1200).data.plants.form.every((f) => FORMS[f].trunk === 0)).toBe(true)
  })
  it('puts rice on flat fields only', () => {
    expect(build(madeUp(10.77, 76.74, COVER.rice), 1200).data.fields.filter(Boolean)).toHaveLength(16); expect(build(madeUp(10.77, 76.74, COVER.palms), 1200).data.fields.filter(Boolean)).toHaveLength(0)
  })
  it('leaves roads, houses and water free', () => { const p = madeUp(10.77, 76.74, COVER.palms), d = build(p, 1200).data; expect(wrong(p, 1200, d.plants.place)).toEqual({ road: 0, house: 0, water: 0 }) })
  it.skipIf(nine.length < 9)('leaves roads, houses and water free in nine true squares, and is quick', () => {
    const side = nine[4].side, times: number[] = []; let plants = 0, beyond = 0
    const all = nine.map((p) => { p.roads(); p.houses(); p.waters(); const t = performance.now(), d = build(p, side).data; times.push(performance.now() - t); plants += d.plants.form.length; expect(wrong(p, side, d.plants.place)).toEqual({ road: 0, house: 0, water: 0 }); return d })
    // a house belongs to one square only and can reach into the next
    nine.forEach((p, i) => nine.forEach((q, k) => { if (i === k) return; const place = all[k].plants.place.slice(); for (let j = 0; j < place.length; j += 4) { place[j] += (q.x - p.x) * side; place[j + 2] += (q.y - p.y) * side } beyond += wrong({ ...p, roads: () => [], waters: () => [] }, side, place.filter((_, j) => { const o = j - (j % 4); return Math.abs(place[o] - side / 2) < side / 2 + 60 && Math.abs(place[o + 2] - side / 2) < side / 2 + 60 })).house }))
    console.info(`${plants} plants, ${Math.round(times.toSorted((a, b) => a - b)[4])} ms for a square (longest ${Math.round(Math.max(...times))}), ${beyond} in a house of the next square`)
    expect(beyond).toBeLessThan(plants / 2000); expect(times.toSorted((a, b) => a - b)[4]).toBeLessThan(80)
  }, 60_000)
})

it('finds the trunks near a point', () => {
  const d = build(madeUp(10.77, 76.74, COVER.palms), 1200).data, all = Array.from({ length: d.trunks.length / 3 }, (_, k) => ({ x: d.trunks[k * 3], z: d.trunks[k * 3 + 1], radius: d.trunks[k * 3 + 2] }))
  const [x, z] = [299, 604], near = trunksNear(d, x, z, 25), key = (t: { x: number; z: number }) => `${t.x} ${t.z}`
  expect(near.length).toBeGreaterThan(3); expect(near.map(key).toSorted()).toEqual(all.filter((t) => Math.hypot(t.x - x, t.z - z) <= 25 + t.radius).map(key).toSorted())
})
