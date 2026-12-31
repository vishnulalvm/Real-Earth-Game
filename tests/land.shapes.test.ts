import { expect, test } from 'vitest'
import { heightsAround } from '../src/data/far'
import { heightIn, readPack } from '../src/data/pack'
import { blockIndex, FAR_INDEX, farIndex, farParts, farShape, heightOnMiddle, levelsOf, MIDDLE, middleShape, nearShapes, seam, type Levels } from '../src/world/shapes'
import { hill, pretendPack } from './land.pretend'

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
