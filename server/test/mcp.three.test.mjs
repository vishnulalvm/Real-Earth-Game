// What the tools make, read as the game reads it: with the loader of three.js. And once through the real server, which must not write the link down.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Box3, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { adopt, build } from '../mcp/build.mjs'
import { guide } from '../mcp/guide.mjs'
import { readRecipe } from '../mcp/recipe.mjs'
import { asking, box, file, newKey, partsIn } from './asking.mjs'

const load = async glb => (await new GLTFLoader().parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length), '')).scene, meshes = o => { const l = []; o.traverse(m => { if (m.isMesh) l.push(m) }); return l }, count = o => meshes(o).reduce((n, m) => n + m.geometry.index.count / 3, 0), edges = o => { o.updateMatrixWorld(true); return new Box3().setFromObject(o, true) }
const make = (parts, more = {}) => build(readRecipe({ name: 'x', parts, ...more })), near = (a, b, by, why) => assert(Math.abs(a - b) <= by, `${why ?? ''} ${a} is not ${b}`)
const SHAPES = { box: box(), soft: box({ round: 0.05 }), sphere: { shape: 'sphere', radius: 0.5, at: [0, 0.5, 0] }, cylinder: { shape: 'cylinder', radius: 0.1, from: [0, 0, 0], to: [0, 1, 1] }, cone: { shape: 'cone', radius: 0.4, height: 1, at: [0, 0.5, 0] }, capsule: { shape: 'capsule', radius: 0.2, height: 1, axis: 'z', at: [0, 0.2, 0] }, torus: { shape: 'torus', radius: 0.5, tube_radius: 0.05, axis: 'x', arc: [20, 160] }, tube: { shape: 'tube', points: [[0, 0, 0], [0, 0.4, 0.2], [0, 0.5, 0.8]], radii: [0.1, 0.05, 0.02] }, lathe: { shape: 'lathe', profile: [[0, 0], [0.3, 0], [0.4, 0.5], [0.2, 0.8]] }, extrude: { shape: 'extrude', axis: 'x', depth: 1, outline: [[-1, 0], [1, 0], [1, 0.5], [0, 0.3], [-1, 0.8]] }, wheel: { shape: 'wheel', radius: 0.335, width: 0.04 }, alloy: { shape: 'wheel', radius: 0.3, width: 0.2, style: 'alloy' }, disc: { shape: 'wheel', radius: 0.2, width: 0.1, style: 'disc' } }

test('each shape is a sound one: loads, stands on the ground, looks outwards, and has no wrong number', async () => {
  for (const [name, q] of Object.entries(SHAPES)) {
    const { glb, facts } = make([q]), scene = await load(glb), b = edges(scene), size = b.getSize(new Vector3()); assert.equal(count(scene), facts.triangles, name); near(b.min.y, 0, 1e-4, name); near(Math.max(size.x, size.z), facts.wide, 0.002, name)
    for (const m of meshes(scene)) { const { position: p, normal: n, color: c } = m.geometry.attributes, i = m.geometry.index; for (const a of [p, n, c]) assert(a.array.every(Number.isFinite), name); let inward = 0; const [u, v, w, e, f, g] = Array.from({ length: 6 }, () => new Vector3())
      for (let t = 0; t < i.count; t += 3) { const k = [0, 1, 2].map(j => i.getX(t + j)); u.fromBufferAttribute(p, k[0]); v.fromBufferAttribute(p, k[1]).sub(u); w.fromBufferAttribute(p, k[2]).sub(u); e.crossVectors(v, w); f.fromBufferAttribute(n, k[0]); g.fromBufferAttribute(n, k[1]).add(f).add(new Vector3().fromBufferAttribute(n, k[2])); near(f.length(), 1, 0.01, name); if (e.dot(g) < 0) inward++ } assert.equal(inward, 0, `${name}: ${inward} triangles look inwards`) }
  }
})
test('the middle of a solid thing is inside: its volume is what the formula says', () => {
  const volume = q => { const { glb } = make([q]); return load(glb).then(s => { let v = 0; s.updateMatrixWorld(true); for (const m of meshes(s)) { const p = m.geometry.attributes.position, i = m.geometry.index, [a, b, c] = [new Vector3(), new Vector3(), new Vector3()]; for (let t = 0; t < i.count; t += 3) { a.fromBufferAttribute(p, i.getX(t)); b.fromBufferAttribute(p, i.getX(t + 1)); c.fromBufferAttribute(p, i.getX(t + 2)); v += a.dot(b.cross(c)) / 6 } } return v }) }
  return Promise.all([[SHAPES.box, 1, 0.02], [SHAPES.sphere, 4 / 3 * Math.PI * 0.125, 0.03], [SHAPES.cylinder, Math.PI * 0.01 * Math.SQRT2, 0.003], [SHAPES.cone, Math.PI * 0.16 / 3, 0.01], [SHAPES.extrude, 0.95, 0.03]].map(async ([q, want, by]) => near(await volume(q), want, by, q.shape)))
})
test('a bicycle turns as the one of the game does: wheels around their axles, the bar around the head of the fork', async () => {
  const { glb, facts } = make(partsIn(guide('bicycle')), { what: 'bicycle' }), scene = await load(glb), by = t => { const l = []; scene.traverse(o => { if (o.userData.turns === t) l.push(o) }); return l }; assert.deepEqual(facts.notes, []); assert.deepEqual([by('roll').length, by('steer').length, by('pedals').length], [2, 1, 1]); assert(meshes(scene).length <= 14)
  const before = edges(scene), at = by('roll').map(o => o.getWorldPosition(new Vector3())).sort((a, b) => a.z - b.z); near(at[0].z, -0.53, 0.002); near(at[1].z, 0.53, 0.002); near(at[0].y, 0.335, 0.002); near(at[0].x, 0, 1e-6)
  for (const o of by('roll')) o.rotation.x = 1; for (const o of by('pedals')) o.rotation.x = 2.2; const rolled = edges(scene); near(rolled.min.y, before.min.y, 0.004, 'a wheel leaves the ground'); near(rolled.max.z, before.max.z, 0.004)
  by('steer')[0].rotation.y = -0.5; scene.updateMatrixWorld(true); const fork = by('steer')[0].children[0], tip = fork.localToWorld(new Vector3(0, 0.335, -0.865)), axle = fork.localToWorld(new Vector3(0, 0.335, -0.53)); assert(tip.x > 0.1, `the front of the wheel goes ${tip.x} to the right`); near(axle.y, 0.335, 0.01); near(axle.z, -0.53, 0.01)
})
test('the plans of the guide hold what they promise, and glass and lamps have their own surface', async () => {
  const scene = await load(make([box(), box({ finish: 'glass', at: [0, 0.8, 0] }), box({ finish: 'glow', at: [0, 1.3, 0] }), box({ finish: 'metal', at: [0, 1.8, 0] })]).glb), m = Object.fromEntries(meshes(scene).map(o => [o.material.name, o.material])); assert.equal(Object.keys(m).length, 4); assert(m.glass.transparent); assert.equal(m.glow.type, 'MeshBasicMaterial'); assert(!m.satin.transparent)
})
test('an upload turns its front to -z and gets the length that was said', async () => {
  // A long thing whose nose, the high end, looks to +x.
  const bytes = file(undefined, { points: [0, 0, 0, 2, 0, 0, 2, 1, 0, 0, 0, 0, 2, 1, 0, 2, 0, 0.5] }), { glb, facts } = adopt(bytes, { name: 'x', what: 'other', length: 4, front: '+x' }), b = edges(await load(glb)), size = b.getSize(new Vector3()); near(size.z, 4, 1e-4); near(size.y, 2, 1e-4); near(size.x, 1, 1e-4); near(b.min.y, 0, 1e-5); assert.equal(facts.wide, 4)
  const top = new Vector3(0, -1, 0); (await load(glb)).traverse(o => { if (o.isMesh) { o.updateWorldMatrix(true, false); const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const v = new Vector3().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); if (v.y > top.y) top.copy(v) } } }); near(top.z, -2, 1e-4, 'the nose')
})
test('the real server: the link works, and stands in no line and no file that the server writes', async () => {
  const { serve } = await import('../main.mjs'), root = mkdtempSync(join(tmpdir(), 'earth-ai-')), lines = [], was = { log: console.log, error: console.error }; for (const k of ['log', 'error']) console[k] = (...a) => lines.push(a.map(v => v?.stack ?? String(v)).join(' '))
  const s = await serve({ root, game: join(root, 'none'), port: 0 }), a = asking(`http://127.0.0.1:${s.port}`), key = newKey(); try {
    const made = await a.tool(key, 'make_asset', { name: 'Box', parts: [box()] }); assert(!made.bad); const [t] = (await a.waits(key)).things; assert.equal((await a.fetched(key, t)).length, t.bytes); await a.post(key, 'broken'); await a.post(`${key}x`, {}); await a.page(key, '/nothing'); assert.equal((await a.page(key, '/end', {})).status, 204); assert.equal((await a.fresh(key, 'tools/list')).status, 404)
  } finally { await s.close(); Object.assign(console, was) }
  const all = []; const walk = d => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) walk(p); else all.push(p) } }; walk(root); for (const text of [...lines, ...all, ...all.map(p => readFileSync(p, 'latin1'))]) assert(!text.includes(key)); rmSync(root, { recursive: true, force: true })
})
