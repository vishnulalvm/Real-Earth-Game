// Reads a land package, for tests and tools. The form is in contract.txt.
export function readPackage(b) {
  if (b.toString('latin1', 0, 4) !== 'REW1' || b.readUInt16LE(4) !== 1) throw Error('no land package')
  const s = {}; for (let i = 0; i < b.readUInt16LE(6); i++) { const at = 32 + i * 16, o = b.readUInt32LE(at + 4), n = b.readUInt32LE(at + 8); if (o + n > b.length) throw Error('a section reaches beyond the end'); s[b.toString('latin1', at, at + 4)] = b.subarray(o, o + n) }
  const p = { z: b.readUInt32LE(8), x: b.readUInt32LE(12), y: b.readUInt32LE(16), version: b.readUInt32LE(20), quality: { height: b[24], picture: b[25], map: b[26], all: b[27] }, side: b.readFloatLE(28), sections: s }
  const h = s['HGT ']; if (h) { const n = h.readUInt32LE(0), base = h.readFloatLE(4), step = h.readFloatLE(8); if (h.length !== 12 + (n + 2) ** 2 * 2) throw Error('HGT has a wrong length'); p.n = n; p.base = base; p.step = step; p.raw = (i, j) => h.readUInt16LE(12 + ((j + 1) * (n + 2) + i + 1) * 2); p.height = (i, j) => base + step * p.raw(i, j)
    /// The ground at a share of the square, on the same two triangles in each cell that the game draws.
    p.ground = (x, z) => { const u = Math.min(Math.max(x * (n - 1), -1), n - .0001), v = Math.min(Math.max(z * (n - 1), -1), n - .0001), i = Math.floor(u), j = Math.floor(v), a = u - i, c = v - j, H = p.height; return a + c <= 1 ? H(i, j) + a * (H(i + 1, j) - H(i, j)) + c * (H(i, j + 1) - H(i, j)) : H(i + 1, j + 1) + (1 - a) * (H(i, j + 1) - H(i + 1, j + 1)) + (1 - c) * (H(i + 1, j) - H(i + 1, j + 1)) } }
  // A section is read to its last byte: what is left over or missing is a mistake.
  const read = (tag, f) => { const d = s[tag]; if (!d) return null; let o = 0; const r = { u8: () => d[o++], u16: () => (o += 2, d.readUInt16LE(o - 2)), u32: () => (o += 4, d.readUInt32LE(o - 4)), f32: () => { o += 4; const v = d.readFloatLE(o - 4); if (!Number.isFinite(v)) throw Error(`${tag} holds a number that is none`); return v }, bytes: n => { if (o + n > d.length) throw Error(`${tag} ends too early`); return d.subarray(o, o += n) } }, v = f(r); if (o !== d.length) throw Error(`${tag} has ${d.length} bytes, but ${o} were read`); return v }
  const many = (r, f) => Array.from({ length: r.u32() }, f), points = (r, n, k) => Array.from({ length: n }, () => Array.from({ length: k }, r.f32))
  p.picture = read('PIC ', r => { const w = r.u32(), h = r.u32(); return { w, h, rgb: r.bytes(w * h * 3) } })
  p.roads = read('ROAD', r => many(r, () => { const v = { cls: r.u8(), surface: r.u8(), flags: r.u8(), zero: r.u8(), width: r.f32() }, n = r.u16(); v.name = r.u16(); v.points = points(r, n, 3); return v }))
  p.buildings = read('BLDG', r => many(r, () => { const v = { kind: r.u8(), floors: r.u8(), roof: r.u8(), colour: r.u8(), floor: r.f32(), height: r.f32(), seed: r.u32() }, n = r.u16(); r.u16(); v.rings = Array.from({ length: n }, () => { const k = r.u16(); r.u16(); return points(r, k, 2) }); return v }))
  p.water = read('WATR', r => many(r, () => { const v = { kind: r.u8(), form: r.u8() }; r.u16(); v.width = r.f32(); v.level = r.f32(); const n = r.u16(); r.u16(); v.rings = Array.from({ length: n }, () => { const k = r.u16(); r.u16(); return points(r, k, 3) }); return v }))
  p.area = read('AREA', r => { const n = r.u32(); return { n, at: r.bytes(n * n) } })
  p.names = read('NAME', r => many(r, () => { const v = { kind: r.u8() }; r.u8(); const n = r.u16(); v.x = r.f32(); v.z = r.f32(); v.text = r.bytes(n).toString(); return v }))
  p.sources = s['SRC '] ? JSON.parse(s['SRC '].toString()) : null
  p.summary = () => `roads ${p.roads?.length ?? 0} houses ${p.buildings?.length ?? 0} water ${p.water?.length ?? 0} names ${p.names?.length ?? 0}`
  return p
}
