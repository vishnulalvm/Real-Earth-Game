// The visitor's own things: cutting them out, and what a 3D file must be. All of it runs in the browser, but needs no page.
import test from 'node:test'
import assert from 'node:assert/strict'
import { THINGS, TRIANGLES, boxOf, modelProblem, record, smooth, solid } from '../public/give-cut.js'

const glb = (json, { version = 2, magic = 0x46546c67 } = {}) => { let t = JSON.stringify(json); while (t.length % 4) t += ' '; const b = Buffer.alloc(20 + t.length); b.writeUInt32LE(magic, 0); b.writeUInt32LE(version, 4); b.writeUInt32LE(b.length, 8); b.writeUInt32LE(t.length, 12); b.writeUInt32LE(0x4e4f534a, 16); b.write(t, 20); return new Uint8Array(b).buffer }
const cube = (more = {}, count = 36) => ({ asset: { version: '2.0' }, meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }], accessors: [{ count: 24 }, { count }], ...more })

test('a line around a thing gets round corners, and its box stays inside of the photo', () => {
  const line = [[0.2, 0.2], [0.8, 0.2], [0.8, 0.6], [0.2, 0.6]], soft = smooth(line); assert.equal(soft.length, 16); const b = boxOf(line); for (const [k, v] of Object.entries({ x: 0.2, y: 0.2, w: 0.6, h: 0.4 })) assert(Math.abs(b[k] - v) < 1e-12, k)
  const s = boxOf(soft); assert(s.x > 0.199 && s.y > 0.199 && s.w < 0.601 && s.h < 0.401 && s.w > 0.55); assert.deepEqual(boxOf([[-1, -1], [2, 3]]), { x: 0, y: 0, w: 1, h: 1 })
})
test('a picture with a clear background is found, and its thing with it', () => {
  const w = 10, h = 8, p = new Uint8ClampedArray(w * h * 4); for (let y = 2; y < 6; y++) for (let x = 3; x < 8; x++) p[(y * w + x) * 4 + 3] = 255
  const b = solid(p, w, h); assert.deepEqual([b.x, b.y, b.w, b.h], [0.3, 0.25, 0.5, 0.5]); assert.equal(solid(p.map(() => 255), w, h), null); assert.equal(solid(new Uint8ClampedArray(w * h * 4), w, h), null)
})
test('a 3D file is taken only when the game can show it, and else it says what to do', () => {
  assert.equal(modelProblem(glb(cube())), null); assert.equal(modelProblem(glb(cube({ extensionsRequired: ['KHR_texture_transform'] }))), null)
  for (const [bad, says] of [[new ArrayBuffer(0), /damaged/], [glb(cube(), { magic: 1 }), /not a GLB/], [glb(cube(), { version: 1 }), /damaged/], [glb({}), /nothing to see/], [glb(cube({}, TRIANGLES * 3 + 30)), /triangles/], [glb(cube({ extensionsRequired: ['KHR_draco_mesh_compression'] })), /without compression/], [glb(cube({ extensionsRequired: ['EXT_meshopt_compression'] })), /without compression/], [glb(cube({ images: [{ uri: 'https://example.org/a.png' }] })), /other files/], [glb(cube({ buffers: [{ uri: 'bike.bin' }] })), /other files/]]) assert.match(modelProblem(bad), says)
  const whole = new Uint8Array(glb(cube())); for (let n = 0; n < whole.length; n++) assert.equal(typeof modelProblem(whole.slice(0, n).buffer), 'string'); assert.equal(modelProblem(glb(cube({ images: [{ uri: 'data:image/png;base64,AA' }] }))), null)
})
test('what is kept has a name, a size in metres and no place yet', () => {
  const a = record({ name: '  My   bike ', kind: 'photo', file: 1, small: 'data:image/webp;base64,AA', wide: 2, ratio: 0.6, now: 1e12, chance: 0.5 }); assert.deepEqual([a.v, a.name, a.wide, a.high, a.at, a.added], [1, 'My bike', 2, 1.2, null, 1e12]); assert.match(a.id, /^[\da-z]+-[\da-z]+$/)
  assert.equal(record({ name: 'x'.repeat(90), kind: 'model', file: 1, wide: 3 }).name.length, 40); assert.equal(new Set(THINGS.map(t => t[0])).size, THINGS.length); for (const [, , name, wide] of THINGS.slice(0, -1)) assert(name && wide > 0)
})
