import { expect, test } from 'vitest'
import { heightsAround } from '../src/data/far'
import { heightIn, readPack } from '../src/data/pack'
import { blockIndex, FAR_INDEX, farIndex, farParts, farShape, heightOnMiddle, levelsOf, MIDDLE, middleShape, nearShapes, plainShape, seam, FAR_CELLS, type Levels } from '../src/world/shapes'
import { FAR } from '../src/world/stream'
import { amountsFor } from '../src/visit/device'
import { hill, pretendPack } from './land.pretend'

const DESK = amountsFor(false), HAND = amountsFor(true)
const side = 1180, a = readPack(pretendPack(500, 600)), b = readPack(pretendPack(501, 600))
/** Points of a block, by their place. */
const edge = (shapes: { position: Float32Array; normal: Float32Array }[], count: number, x: number) => new Map(shapes.flatMap(({ position: p, normal: n }) => Array.from({ length: count }, (_, i) => i * 3).filter((i) => Math.abs(p[i] - x) < 1e-3).map((i) => [p[i + 2].toFixed(2), [p[i + 1], n[i], n[i + 1], n[i + 2]]] as const)))
test('near squares meet: the same heights and slopes on the edge', () => {
  const w = edge(nearShapes(a.heights(), 257, side), 65 * 65, side), e = edge(nearShapes(b.heights(), 257, side), 65 * 65, 0); expect(w.size).toBe(257)
  for (const [z, q] of w) q.forEach((v, i) => expect(v).toBeCloseTo(e.get(z)![i], 5))
})
test('middle squares meet, and their height is the one that is drawn', () => {
  const m = middleShape(a.heights(), 257, side), w = edge([m], 33 * 33, side), e = edge([middleShape(b.heights(), 257, side)], 33 * 33, 0); expect(w.size).toBe(33); for (const [z, q] of w) q.forEach((v, i) => expect(v).toBeCloseTo(e.get(z)![i], 5))
  for (const [u, v] of [[0, 0], [1, 1], [0.5, 0.25]]) expect(heightOnMiddle(m.position, u, v)).toBeCloseTo(heightIn(a.heights(), 257, u, v), 3)
  expect(middleShape(a.heights(), 257, side, 500).high).toBe(500)
})
test('all triangles look up, and skirts hang below their edge', () => {
  const m = middleShape(a.heights(), 257, side), index = blockIndex(MIDDLE), y = (i: number) => m.position[i * 3 + 1], up = (k: number) => { const p = [0, 1, 2].map((q) => index[k + q] * 3), at = (q: number, c: number) => m.position[p[q] + c]; return (at(1, 2) - at(0, 2)) * (at(2, 0) - at(0, 0)) - (at(1, 0) - at(0, 0)) * (at(2, 2) - at(0, 2)) }
  for (let k = 0; k < MIDDLE * MIDDLE * 6; k += 3) expect(up(k)).toBeGreaterThan(0)
  for (let k = MIDDLE * MIDDLE * 6; k < index.length; k++) expect(index[k]).toBeLessThan(m.position.length / 3)
  expect(Math.min(...Array.from({ length: 33 * 4 }, (_, i) => y(33 * 33 + i)))).toBeGreaterThan(m.low - 0.01); expect(y(33 * 33)).toBeLessThan(y(0) - 1.9)
})
test('far pieces meet, also over the edge of two tiles', () => {
  const tile = (x: number, y: number) => Float32Array.from({ length: 65536 }, (_, i) => hill((x * 256 + (i % 256) + 0.5) / 16, (y * 256 + Math.floor(i / 256) + 0.5) / 16)), tiles = new Map([[31, 37], [32, 37], [31, 38], [32, 38], [31, 36], [32, 36], [33, 37], [30, 37], [33, 36], [33, 38], [30, 36], [30, 38]].map(([x, y]) => [`${x}/${y}`, tile(x, y)]))
  const piece = (x: number, y: number) => { const h = heightsAround(tiles, { x: x >> 1, y: y >> 1 }); return farShape((i, j) => h(x * 128 + i, y * 128 + j), side) }
  const w = edge([piece(63, 75)], 129 * 129, side * 8), e = edge([piece(64, 75)], 129 * 129, 0); expect(w.size).toBe(129); for (const [z, q] of w) q.forEach((v, i) => expect(v).toBeCloseTo(e.get(z)![i], 4))
})
/** A phone takes coarser tiles: there every other point of the land lies between two points of the tile. Once these had no height at all, and black triangles stood on the horizon. */
test.each([['a computer', DESK.farZoom], ['a phone', HAND.farZoom]])('far land of %s has a height at every point, and its pieces meet', (_, zoom) => {
  const wide = (256 * FAR * 2 ** zoom) / 32768, step = wide / FAR_CELLS, scale = 16 * 2 ** (zoom - 11), metres = (px: number, py: number) => hill(px / scale, py / scale), known = new Map<string, Float32Array>()
  const tiles = { get: (k: string) => { let t = known.get(k); if (!t) { const [x, y] = k.split('/').map(Number); known.set(k, (t = Float32Array.from({ length: 65536 }, (_, i) => metres(x * 256 + (i % 256) + 0.5, y * 256 + Math.floor(i / 256) + 0.5)))) } return t } } as unknown as Map<string, Float32Array>
  const X = Math.round(8192 / wide), piece = (x: number) => { const h = heightsAround(tiles, { x: Math.floor((x * wide) / 256), y: 37 }), y0 = Math.ceil((37 * 256) / wide) * wide; return { s: farShape((i, j) => h(x * wide + i * step, y0 + j * step), side), y0 } }, { s, y0 } = piece(X)
  expect(s.position.every(Number.isFinite)).toBe(true); expect(s.normal.every(Number.isFinite)).toBe(true); expect(Number.isFinite(s.low) && Number.isFinite(s.high)).toBe(true)
  let off = 0; for (let j = 0; j < 129; j++) for (let i = 0; i < 129; i++) off = Math.max(off, Math.abs(s.position[(j * 129 + i) * 3 + 1] - metres(X * wide + i * step, y0 + j * step))); expect(off, 'metres beside the real land').toBeLessThan((s.high - s.low - 120) * 0.1)
  const w = edge([piece(X - 1).s], 129 * 129, side * FAR), e = edge([s], 129 * 129, 0); expect(w.size).toBe(129); for (const [z, q] of w) q.forEach((v, i) => expect(v).toBeCloseTo(e.get(z)![i], 3))
})
test('the plain form of a near square lies nowhere above the real land, and not much below it', () => {
  const h = a.heights(), p = plainShape(h, 257, side), flat = Float32Array.from(h, () => 7), at = (u: number, v: number) => { const x = Math.min(u * 64, 63.999), y = Math.min(v * 64, 63.999), i = Math.floor(x), j = Math.floor(y), fu = x - i, fv = y - j, y_ = (c: number, r: number) => p.position[(r * 65 + c) * 3 + 1], b = y_(i, j + 1), d = y_(i + 1, j); return fu + fv <= 1 ? y_(i, j) * (1 - fu - fv) + d * fu + b * fv : y_(i + 1, j + 1) * (fu + fv - 1) + b * (1 - fu) + d * (1 - fv) }
  let over = -Infinity, under = -Infinity; for (let j = 0; j <= 256; j++) for (let i = 0; i <= 256; i++) { const d = at(i / 256, j / 256) - heightIn(h, 257, i / 256, j / 256); over = Math.max(over, d); under = Math.max(under, -d) }
  expect(over).toBeLessThan(0.01); expect(under).toBeLessThan(6); expect(p.position.every(Number.isFinite)).toBe(true); for (let k = 0; k < 65 * 65; k++) expect(p.position[k * 3 + 1]).toBeGreaterThanOrEqual(p.low)
  const even = plainShape(flat, 257, side); for (let k = 0; k < 65 * 65; k++) expect(even.position[k * 3 + 1]).toBe(7)
})
test('far land leaves out what lies nearer, and hangs a skirt there', () => {
  const parts = farParts(), out = new Uint16Array(FAR_INDEX), ground = 16 * 16 * 6, skirt = 16 * 6
  expect(farIndex(parts, () => false, out)).toBe(64 * ground + 32 * skirt); expect(farIndex(parts, () => true, out)).toBe(0); expect(farIndex(parts, (c, r) => c === 3 && r === 3, out)).toBe(63 * ground + 36 * skirt); expect(farIndex(parts, (c, r) => (c + r) % 2 === 0, out)).toBeLessThanOrEqual(FAR_INDEX)
})
test('exactly on the edge two pictures have the same colour, in every copy, also when one is finer', () => {
  const picture = (w: number, seed: number) => levelsOf(Uint8Array.from({ length: w * w * 4 }, (_, i) => (i % 4 === 3 ? 255 : (i * seed * 31 + (i >> 5) * 17) % 256)), w), row = (l: Levels, k: number, col: number) => Array.from({ length: l.width[k] }, (_, j) => [...l.data[k].subarray((j * l.width[k] + (col < 0 ? l.width[k] - 1 : 0)) * 4, (j * l.width[k] + (col < 0 ? l.width[k] - 1 : 0)) * 4 + 3)])
  const [p, q, r, s] = [picture(128, 3), picture(128, 7), picture(128, 11), picture(128, 13)], grid = new Map([['0,0', p], ['1,0', q], ['0,1', r], ['1,1', s]]), knit = () => { for (const [k, l] of grid) { const [x, y] = k.split(',').map(Number); seam(l, (dx, dy) => grid.get(`${x + dx},${y + dy}`) ?? null) } }
  knit(); p.width.forEach((_, k) => { expect(row(p, k, -1)).toEqual(row(q, k, 0)); expect(row(r, k, -1)).toEqual(row(s, k, 0)) }); expect(p.width).toEqual([128, 64, 32, 16, 8, 4])
  const before = p.data[0].slice(); knit(); expect(p.data[0]).toEqual(before)
  const fine = picture(256, 5); expect(() => seam(fine, () => p)).not.toThrow(); expect(() => seam(p, () => fine)).not.toThrow()
})
