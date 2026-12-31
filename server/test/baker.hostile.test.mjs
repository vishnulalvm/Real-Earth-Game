// Damaged and wicked input. The baker may refuse or leave something out, but it never traps, never takes long, and never much memory.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { block, square } from '../baker.mjs'
import { readPackage } from './reading.mjs'
import { tile, heights, given, things } from './tiles.mjs'
const mod = new WebAssembly.Module(readFileSync(new URL('../baker.wasm', import.meta.url))), X = 23398, Y = 15460, H = block('H11 ', heights((x, y) => 1500 + x / 9 + 20 * Math.sin(y / 20)))
let seed = 7; const pick = n => { seed = Math.imul(seed ^ seed >>> 15, 2246822507) + 0x9e3779b9 | 0; let t = Math.imul(seed ^ seed >>> 16, 0x45d9f3b); return ((t ^ t >>> 13) >>> 0) % n }, points = (n, s = 4096) => Array.from({ length: n }, () => [pick(s), pick(s)])
/// A trap throws here. Everything else has to be a good package or a sentence.
function run(...parts) {
  const input = Buffer.concat([square(15, X, Y, 1), H, ...parts]), e = new WebAssembly.Instance(mod, {}).exports, t = performance.now(); e.__wasm_call_ctors?.(); const a = e.blood_alloc(input.length, 16) >>> 0, o = e.blood_alloc(8 << 20, 16) >>> 0; new Uint8Array(e.memory.buffer).set(input, a)
  const n = e.bake(a, input.length, o, 8 << 20) >>> 0, package_ = n ? readPackage(Buffer.from(new Uint8Array(e.memory.buffer, o, n))) : null; if (!n) assert(e.why(a, input.length, o, 8 << 20) > 0, 'it failed without a sentence')
  return { package_, ms: performance.now() - t, mb: e.memory.buffer.byteLength / 2 ** 20 }
}
const house = () => { const [x, y] = [pick(2000), pick(2000)]; return [[x, y], [x + 30, y], [x + 30, y + 25], [x, y + 25]] }
test('two thousand damaged map tiles', () => {
  const good = tile({ transportation: Array.from({ length: 12 }, (_, i) => [2, [points(8, 2048)], { class: ['primary', 'minor', 'path', 'rail'][i % 4], brunnel: i % 5 ? 'x' : 'bridge' }]), building: [[3, Array.from({ length: 40 }, house), { render_height: 5 }]], water: [[3, [house()], { class: 'lake', id: 'a' }]], waterway: [[2, [points(9, 2048)], { class: 'stream' }]], landcover: [[3, [points(9)], { class: 'wood' }]], place: [[1, [[[9, 9]]], { name: 'A' }]] })
  assert.equal(run(block('MAP ', good)).package_.buildings.length, 40); let whole = 0, n = 0; const end = Date.now() + 40e3
  for (; n < 2000 && Date.now() < end; n++) { const b = Buffer.from(good); for (let i = 0; i <= pick(4); i++) b[pick(b.length)] = pick(256); const r = run(block('MAP ', pick(4) ? b : b.subarray(0, pick(b.length)))); if (r.package_ && !r.package_.sections.NOTE) whole++ }
  // Many must get past the first check, or this test looks at nothing.
  console.log(`${n} damaged tiles, ${whole} of them read to the end`); assert(n >= 300 && whole > n / 5)
})
test('wicked tiles end soon and take little memory', () => {
  const M = l => [block('MAP ', tile(l))], all = {
    'a road of 200,000 corners in one spot': M({ transportation: [[2, [points(200000, 40)], { class: 'primary' }]] }),
    '4,000 lakes over everything': M({ water: Array.from({ length: 4000 }, (_, i) => [3, [[[0, 0], [4096, 0], [4096, 4096], [0, 4096]]], { class: 'lake', id: `n${i}` }]) }),
    'a lake of 150,000 corners': M({ water: [[3, [points(150000)], { class: 'lake', id: '1' }], [3, [points(150001)], { class: 'lake', id: '2' }]] }),
    '40,000 bridges': M({ transportation: [[2, Array.from({ length: 40000 }, () => points(2, 2048)), { class: 'minor', brunnel: 'bridge' }]] }),
    '40,000 houses among 10,000 places': M({ building: [[3, Array.from({ length: 40000 }, house), { render_height: 9 }]], poi: Array.from({ length: 10000 }, () => [1, [points(1, 2048)], { class: 'school' }]) }),
    'numbers beyond all': M({ transportation: [[2, [9, 4294967295, 4294967295, 4294967290, 4294967294, 4294967294], { class: 'primary' }]], building: [[3, [9, 0, 0, 26, 4294967294, 4294967294, 0, 4294967294, 4294967293, 0, 15], { render_height: 1e300 }]] }),
    'brackets without end': [block('CMAP', Buffer.from('{"features":' + '['.repeat(100000))), block('META', Buffer.from('['.repeat(100000)))],
    '64 grids of heights that are none': Array.from({ length: 64 }, (_, i) => given({ west: 77.05, south: 10.08, east: 77.08, north: 10.1 }, 90, 90, 1, () => [NaN, Infinity, 1e30, 8999, -10999][(i + pick(3)) % 5])),
    '6,000 given houses': [things(Array.from({ length: 6000 }, () => { const [x, y] = [77.05 + pick(3000) / 1e5, 10.08 + pick(2000) / 1e5]; return [{ is: 'building' }, 'Polygon', [[[x, y], [x + 1e-4, y], [x + 1e-4, y + 1e-4], [x, y]]]] })), ...M({ building: [[3, Array.from({ length: 30000 }, house), {}]] })] }
  for (const [name, parts] of Object.entries(all)) { const r = run(...parts); assert(r.package_, name); assert(r.mb < 200, `${name}: ${r.mb} MB`); assert(r.ms < 10000, `${name}: ${r.ms} ms`) }
})
