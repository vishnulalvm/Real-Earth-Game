import { describe, expect, it } from 'vitest'
import { createWander } from '../src/assets/wander'
import { lifeOf, readBone, readLife, readRow, writeRow, type Row } from '../src/assets/life'
import { Group, Object3D } from 'three'

const ID = (c: string) => c.repeat(16), LIFE = { is: 'animal', way: 'walks', hunts: false, pet: true, high: 0.5, long: 0.9, wide: 0.15, legs: 4 }
/** The smallest file with something in it: one triangle, and what it can do. */
function glb(life: unknown): ArrayBuffer {
  const bin = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), json = JSON.stringify({ asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, extras: { life } }], meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }], accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] }], bufferViews: [{ buffer: 0, byteLength: 36 }], buffers: [{ byteLength: 36 }] })
  const text = new TextEncoder().encode(json.padEnd(Math.ceil(json.length / 4) * 4)), out = new ArrayBuffer(28 + text.length + 36), v = new DataView(out), b = new Uint8Array(out)
  v.setUint32(0, 0x46546c67, true); v.setUint32(4, 2, true); v.setUint32(8, out.byteLength, true); v.setUint32(12, text.length, true); v.setUint32(16, 0x4e4f534a, true); b.set(text, 20); v.setUint32(20 + text.length, 36, true); v.setUint32(24 + text.length, 0x004e4942, true); b.set(new Uint8Array(bin.buffer), 28 + text.length); return out
}
const row = (key: string, more: Partial<Row> = {}): Row => ({ key, thing: ID('t'), rev: 1, x: 100, y: 200, high: 5, heading: 1, speed: 0, does: 'walks', pet: false, ...more })
function set(life: unknown = LIFE) {
  const added: { key: string; pet: boolean; x: number }[] = [], removed: string[] = [], asked: string[] = [], told: string[] = []
  const w = createWander({ living: { add: (key, c) => { added.push({ key, pet: c.pet, x: c.x }); told.push(c.thing) }, remove: (key) => removed.push(key), moves: () => true }, file: async (t, rev) => { asked.push(`${t} ${rev}`); return glb(life) }, prepare: async () => {}, here: () => ({ x: 10, z: 20 }), at: () => ({ x: 77, z: 0 }) })
  return { w, added, removed, asked, told, wait: () => new Promise((f) => setTimeout(f, 60)) }
}

describe('pets come along', () => {
  it('a pet of the visitor comes to where they are, at most three', async () => {
    const { w, added, asked, wait } = set(); w.mine([1, 2, 3, 4].map((n) => ({ spot: ID(String(n)), thing: ID('t'), rev: 1 }))); await wait()
    expect(added.map((a) => a.key)).toEqual([ID('1'), ID('2'), ID('3')]); expect(added.every((a) => a.pet && Math.abs(a.x - 10) < 4)).toBe(true); w.mine([1, 2, 3].map((n) => ({ spot: ID(String(n)), thing: ID('t'), rev: 1 }))); expect(asked.length).toBe(3)
  })
  it('a better one takes its place, and one that was taken away goes', async () => {
    const { w, added, removed, wait } = set(); w.mine([{ spot: ID('1'), thing: ID('t'), rev: 1 }]); await wait(); w.mine([{ spot: ID('1'), thing: ID('t'), rev: 2 }]); await wait(); expect(removed).toEqual([ID('1')]); expect(added.length).toBe(2); w.mine([]); expect(removed.length).toBe(2)
  })
  it('a private one comes along too, and nobody is told of it: it goes without the id of its thing', async () => {
    const { w, told, removed, wait } = set(), pet = { spot: ID('1'), thing: ID('t'), rev: 1 }; w.mine([{ ...pet, hidden: true }]); await wait(); expect(told).toEqual(['']); w.mine([pet]); await wait(); expect(removed).toEqual([ID('1')]); expect(told).toEqual(['', ID('t')])
  })
  it('the pet of somebody else is fetched once, and goes when nobody tells of it', async () => {
    const { w, added, removed, asked, wait } = set(); for (let i = 0; i < 5; i++) w.heard([row(ID('9'))], () => false); await wait(); expect(asked.length).toBe(1); expect(added).toEqual([{ key: ID('9'), pet: false, x: 77 }])
    for (let i = 0; i < 20; i++) { w.heard([row(ID('9'))], () => false); w.update(1) } expect(removed).toEqual([]); for (let i = 0; i < 14; i++) w.update(1); expect(removed).toEqual([ID('9')])
  })
  it('what stands here already is not fetched, and a tree never lives', async () => {
    const { w, asked, wait } = set(); w.heard([row(ID('9'))], () => true); await wait(); expect(asked).toEqual([]); const other = set(null); other.w.heard([row(ID('8'))], () => false); await other.wait(); expect(other.added).toEqual([])
  })
})
describe('what a thing can do', () => {
  it('is read with care', () => {
    const car = { is: 'drive', kind: 'car', base: 2.5, wheel: 0.3, half: 0.74, box: { wide: 0.85, front: 1.9, back: 1.85, high: 1.5 }, seat: [0.36, 0.55, 0.1], floor: 0.3, helm: [0.36, 0.9, -0.35, 0.4, 0.19], bars: false, seats: [[-0.36, 0.55, 0.1, 0], [1, 2]] }
    expect(readLife(car)).toEqual({ ...car, seats: [[-0.36, 0.55, 0.1, 0]] }); for (const wrong of [null, 5, {}, { is: 'drive' }, { ...car, kind: 'rocket' }, { ...car, seat: [1, 2] }, { ...car, base: Infinity }, { ...car, helm: [0, 0, 0, 0] }, { is: 'animal', way: 'swims' }, { is: 'gun', grip: [0, 0, 99], muzzle: [0, 0, 0] }]) expect(readLife(wrong)).toBe(null)
    const o = new Group(), child = new Object3D(); o.add(child); child.userData.life = LIFE; expect(lifeOf(o)).toEqual(LIFE); expect(readBone({ bone: 'leg', side: -1, order: 1, at: [0, 0.4, 0] })).toBeTruthy(); expect(readBone({ bone: 'engine', side: 0, order: 0, at: [0, 0, 0] })).toBe(null)
  })
  it('a row comes back as it was sent, and a wrong one does not', () => {
    const r = row(ID('a'), { does: 'flies', pet: true, speed: 3.25 }); expect(readRow(JSON.parse(JSON.stringify(writeRow(r))))).toEqual(r); for (const wrong of [null, [], writeRow(r).slice(1), writeRow({ ...r, key: 'short' }), writeRow({ ...r, x: NaN })]) expect(readRow(JSON.parse(JSON.stringify(wrong)))).toBe(null)
  })
})
