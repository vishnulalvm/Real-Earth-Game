// Runs the baker, a program in Blood as wasm. Each bake gets a new instance: after a trap an old one must not be used again.
import { readFileSync } from 'node:fs'
let mod
const module_ = () => mod ??= new WebAssembly.Module(readFileSync(new URL('./baker.wasm', import.meta.url)))
export const block = (tag, bytes) => { const h = Buffer.alloc(8); h.write(tag, 0, 'latin1'); h.writeUInt32LE(bytes.length, 4); return Buffer.concat([h, bytes]) }
export const square = (z, x, y, version) => { const b = Buffer.alloc(16); [z, x, y, version].forEach((v, i) => b.writeUInt32LE(v, i * 4)); return block('SQ  ', b) }
const ROOM = 8 << 20
export function bake(blocks) {
  const input = Buffer.concat(blocks), e = new WebAssembly.Instance(module_(), {}).exports; e.__wasm_call_ctors?.()
  const a = e.blood_alloc(input.length, 16) >>> 0, o = e.blood_alloc(ROOM, 16) >>> 0; if (!a || !o) throw Error('the baker has no memory left')
  new Uint8Array(e.memory.buffer).set(input, a)
  const n = e.bake(a, input.length, o, ROOM) >>> 0; if (n) return Buffer.from(new Uint8Array(e.memory.buffer, o, n))
  const w = e.why(a, input.length, o, ROOM) >>> 0; throw Error(`the square cannot be made: ${Buffer.from(new Uint8Array(e.memory.buffer, o, w))}`)
}
