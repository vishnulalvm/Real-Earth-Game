/** For trial/creatures.ts and tests/creatures.test.ts: a land that is made up (meadows, a road, houses, a pond, trees, a steep hill in the east), and animals that are built by hand, in the form in which the files of an AI come. */
import { CapsuleGeometry, CatmullRomCurve3, Color, Group, Mesh, MeshStandardMaterial, SphereGeometry, TubeGeometry, BufferAttribute, Vector3, type BufferGeometry, type Object3D } from 'three'
import type { AnimalLife, BoneName, Three } from '../src/assets/life'
import { COVER, heightIn, type Pack } from '../src/data/pack'
import { cornerOf, frameAt, squareAt, tileOf, type Place } from '../src/world/geo'
import type { Ground, Piece, Trunk } from '../src/world/parts'

/** Houses as shares of the square: from x, from z, to x, to z. */
export const HOUSES: [number, number, number, number, number][] = [[0.42, 0.44, 0.44, 0.46, 3], [0.46, 0.43, 0.475, 0.445, 9], [0.5, 0.455, 0.515, 0.468, 4]], POND: [number, number, number, number] = [0.47, 0.47, 0.5, 0.49]
function madeUp(x: number, y: number): Pack {
  const n = 257, heights = new Float32Array((n + 2) ** 2), cells = new Uint8Array(64 * 64).fill(COVER.grass), dip = (u: number, v: number) => (u > POND[0] && v > POND[1] && u < POND[2] && v < POND[3] ? -1.5 : 0); for (let j = 0; j < n + 2; j++) for (let i = 0; i < n + 2; i++) heights[j * (n + 2) + i] = 50 + Math.max(0, i - 180) * 4 + dip((i - 1) / (n - 1), (j - 1) / (n - 1))
  return {
    bytes: new ArrayBuffer(0), x, y, version: 1, quality: { height: 0, picture: 0, map: 0, all: 0 }, side: 1200, n, heights: () => heights, picture: () => null, cover: () => ({ n: 64, cells }), names: () => [], sources: () => [],
    roads: () => [{ kind: 4, surface: 0, bridge: false, width: 5, name: '', points: new Float32Array([0, 50, 0.5, 1, 50, 0.5]) }],
    houses: () => HOUSES.map(([a, b, c, d, height]) => ({ kind: 0, floors: 1, roof: 0, colour: 0, floor: 50, height, seed: 1, rings: [new Float32Array([a, b, c, b, c, d, a, d])] })),
    waters: () => { const [a, b, c, d] = POND; return [{ kind: 1, line: false, width: 0, level: 49.9, rings: [new Float32Array([a, 49.9, b, c, 49.9, b, c, 49.9, d, a, 49.9, d])] }] },
  }
}
/** In the middle of a square: x 0.45, z 0.48 of it. */
export const MEADOW: Place = (() => { const t = tileOf({ lat: 54.5, lon: -2.5 }), n = 2 ** 15, y = Math.PI * (1 - (2 * (t.y + 0.48)) / n); return { lat: (Math.atan(Math.sinh(y)) * 180) / Math.PI, lon: ((t.x + 0.45) / n) * 360 - 180 } })()
export interface Land extends Ground { move: (x: number, z: number) => void; trees: Trunk[] }
export function pretendLand(place: Place = MEADOW): Land {
  const frame = frameAt(place), side = frame.side, calls = new Set<(x: number, z: number) => void>(), pieces: Piece[] = [], trees: Trunk[] = []
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const tile = { x: frame.zero.x + i, y: frame.zero.y + j }; pieces.push({ tile, version: 1, pack: madeUp(tile.x, tile.y), ...cornerOf(frame, tile) }) }
  const home = pieces[4]; for (let i = 0; i < 40; i++) { const u = 0.43 + 0.0021 * i, v = 0.475 + 0.011 * Math.sin(i * 2.4); if (!(u > POND[0] - 0.004 && u < POND[2] + 0.004 && v > POND[1] - 0.004)) trees.push({ x: home.x + u * side, z: home.z + v * side, radius: 0.2 }) }
  return {
    frame, trees, pieces: () => pieces, onPieces: () => () => {}, onShift: (c) => { calls.add(c); return () => calls.delete(c) }, trunks: (x, z, r) => trees.filter((t) => Math.hypot(t.x - x, t.z - z) < r),
    height: (x, z) => { const t = squareAt(frame, x, z), p = pieces.find((q) => q.tile.x === t.x && q.tile.y === t.y); return p ? heightIn(p.pack.heights(), p.pack.n, (x - p.x) / side, (z - p.z) / side) : null },
    move: (x, z) => { frame.zero = { x: frame.zero.x - Math.round(x / side), y: frame.zero.y - Math.round(z / side) }; for (const p of pieces) { p.x += x; p.z += z } for (const t of trees) { t.x += x; t.z += z } for (const c of calls) c(x, z) },
  }
}

// ---------- animals ----------

const skin = new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })
function part(g: BufferGeometry, colour: string): Mesh { const c = new Color(colour), n = g.getAttribute('position').count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); g.setAttribute('color', new BufferAttribute(a, 3)); g.deleteAttribute('uv'); const m = new Mesh(g, skin); m.castShadow = true; return m }
const tube = (points: Three[], radius: number, colour: string) => part(new TubeGeometry(new CatmullRomCurve3(points.map((p) => new Vector3(...p))), 8, radius, 8, false), colour), ball = (at: Three, size: Three, colour: string) => part(new SphereGeometry(1, 14, 10).scale(...size).translate(...at), colour)
function bone(name: BoneName, side: -1 | 0 | 1, order: number, at: Three, ...parts: Mesh[]): Group { const g = new Group(); g.userData = { bone: name, side, order, at }; g.add(...parts); return g }
export type HandMade = 'dog' | 'dinosaur' | 'bird' | 'snake' | 'spider' | 'block'
const LIVES: Record<HandMade, AnimalLife> = {
  dog: { is: 'animal', way: 'walks', hunts: false, pet: false, high: 0.45, long: 1, wide: 0.14, legs: 4 }, dinosaur: { is: 'animal', way: 'walks', hunts: true, pet: false, high: 1.6, long: 5, wide: 0.5, legs: 2 }, bird: { is: 'animal', way: 'flies', hunts: false, pet: false, high: 0.14, long: 0.5, wide: 0.07, legs: 2 },
  snake: { is: 'animal', way: 'walks', hunts: false, pet: false, high: 0.06, long: 1.6, wide: 0.05, legs: 0 }, spider: { is: 'animal', way: 'walks', hunts: false, pet: false, high: 0.3, long: 0.6, wide: 0.5, legs: 8 }, block: { is: 'animal', way: 'walks', hunts: false, pet: false, high: 0.4, long: 0.9, wide: 0.25, legs: 4 },
}
export function handMade(kind: HandMade, change: Partial<AnimalLife> = {}): { model: Object3D; life: AnimalLife } {
  const model = new Group(), life = { ...LIVES[kind], ...change }, both = (f: (s: -1 | 1) => Object3D) => model.add(f(-1), f(1))
  if (kind === 'dog') {
    model.add(part(new CapsuleGeometry(0.13, 0.42, 6, 12).rotateX(Math.PI / 2).translate(0, 0.47, 0), '#8a5a32')); for (const [order, z] of [[0, -0.24], [1, 0.24]] as const) both((s) => bone('leg', s, order, [s * 0.09, 0.44, z], tube([[s * 0.09, 0.46, z], [s * 0.1, 0.24, z + (order ? 0.04 : -0.01)], [s * 0.1, 0.02, z]], 0.035, '#7a4c28')))
    model.add(bone('head', 0, 0, [0, 0.52, -0.28], tube([[0, 0.5, -0.24], [0, 0.6, -0.36], [0, 0.66, -0.42]], 0.07, '#8a5a32'), ball([0, 0.68, -0.48], [0.075, 0.07, 0.11], '#8a5a32')), bone('jaw', 0, 0, [0, 0.66, -0.47], ball([0, 0.63, -0.55], [0.04, 0.02, 0.08], '#5a3418')), bone('tail', 0, 0, [0, 0.54, 0.32], tube([[0, 0.53, 0.3], [0, 0.6, 0.42], [0, 0.7, 0.5]], 0.025, '#7a4c28')))
  } else if (kind === 'dinosaur') {
    model.add(ball([0, 1.75, 0], [0.45, 0.48, 0.9], '#5d7a3c')); both((s) => bone('leg', s, 0, [s * 0.32, 1.65, 0.15], tube([[s * 0.32, 1.7, 0.15], [s * 0.36, 0.95, -0.1], [s * 0.36, 0.3, 0.2], [s * 0.36, 0.06, 0]], 0.14, '#4e6a31'))); both((s) => bone('arm', s, 0, [s * 0.3, 1.7, -0.7], tube([[s * 0.3, 1.7, -0.7], [s * 0.34, 1.45, -0.8], [s * 0.32, 1.35, -0.95]], 0.05, '#4e6a31')))
    model.add(bone('head', 0, 0, [0, 1.95, -0.7], tube([[0, 1.85, -0.6], [0, 2.2, -1.1], [0, 2.4, -1.4]], 0.22, '#5d7a3c'), ball([0, 2.45, -1.75], [0.22, 0.2, 0.5], '#5d7a3c')), bone('jaw', 0, 0, [0, 2.35, -1.5], ball([0, 2.26, -1.85], [0.17, 0.07, 0.4], '#a34a3a')), bone('tail', 0, 0, [0, 1.75, 0.7], tube([[0, 1.75, 0.6], [0, 1.7, 1.5], [0, 1.6, 2.5]], 0.16, '#4e6a31')))
  } else if (kind === 'bird') {
    model.add(ball([0, 0.2, 0], [0.07, 0.07, 0.17], '#a05a2a')); both((s) => bone('leg', s, 0, [s * 0.03, 0.15, 0.03], tube([[s * 0.03, 0.15, 0.03], [s * 0.03, 0.07, 0.04], [s * 0.03, 0.01, 0.02]], 0.008, '#c9a13a'))); both((s) => bone('wing', s, 0, [s * 0.06, 0.22, -0.02], part(new SphereGeometry(1, 12, 6).scale(0.27, 0.012, 0.09).translate(s * 0.32, 0.22, 0), '#7c431d')))
    model.add(bone('head', 0, 0, [0, 0.23, -0.14], ball([0, 0.26, -0.19], [0.045, 0.045, 0.06], '#f2f0ea')), bone('tail', 0, 0, [0, 0.2, 0.15], ball([0, 0.2, 0.24], [0.05, 0.01, 0.1], '#7c431d')))
  } else if (kind === 'snake') model.add(tube(Array.from({ length: 17 }, (_, i): Three => [0, 0.05, -0.75 + i * 0.094]), 0.045, '#7a7a2a'), bone('head', 0, 0, [0, 0.05, -0.75], ball([0, 0.06, -0.82], [0.055, 0.04, 0.09], '#6a6a20')))
  else if (kind === 'spider') { model.add(ball([0, 0.3, 0], [0.16, 0.12, 0.22], '#333333')); for (let k = 0; k < 4; k++) { const z = -0.15 + k * 0.1; both((s) => bone('leg', s, k, [s * 0.12, 0.3, z], tube([[s * 0.12, 0.3, z], [s * 0.34, 0.46, z * 1.7], [s * 0.52, 0.02, z * 2.4]], 0.016, '#222222'))) } } else model.add(part(new CapsuleGeometry(0.22, 0.4, 6, 12).rotateX(Math.PI / 2).translate(0, 0.3, 0), '#8888aa'))
  model.children[0].userData.life = life; return { model, life }
}
