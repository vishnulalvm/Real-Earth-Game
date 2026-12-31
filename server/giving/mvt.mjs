// Reads the layers of a public map tile that are needed to compare a gift with: houses, water and roads. Corners are shares of the tile, 0..1.
export function readTile(b, wanted = ['building', 'water', 'transportation']) {
  const out = {}; let at = 0, end = b.length
  const int = () => { let v = 0, k = 1; for (let i = 0; i < 10; i++) { const c = b[at++]; if (c === undefined) throw Error('it ends too early'); v += (c & 127) * k; if (c < 128) return v; k *= 128 } throw Error('a wrong number') }
  const skip = t => { if (t === 0) int(); else if (t === 1) at += 8; else if (t === 5) at += 4; else if (t === 2) { const n = int(); at += n } else throw Error('a wrong field') }
  const each = (to, fn) => { const before = end; end = to; while (at < to) { const k = int(); fn(k >> 3, k & 7) } at = to; end = before }
  each(end, (n, t) => { if (n !== 3) return skip(t); const long = int(), to = at + long; let name = '', extent = 4096; const raw = []
    each(to, (n, t) => { if (n === 1) { const l = int(); name = b.toString('utf8', at, at + l); at += l } else if (n === 5) extent = int(); else if (n === 2) { const l = int(); raw.push([at, at + l]); at += l } else skip(t) })
    if (!wanted.includes(name)) return
    out[name] = raw.flatMap(([from, till]) => { at = from; let kind = 0, shape = null; each(till, (n, t) => { if (n === 3) kind = int(); else if (n === 4) { const l = int(); shape = [at, at + l]; at += l } else skip(t) }); if (!shape) return []
      at = shape[0]; const lines = []; let x = 0, y = 0, line; const signed = () => { const v = int(); return v % 2 ? -(v + 1) / 2 : v / 2 }
      while (at < shape[1]) { const c = int(), op = c & 7, n = c >> 3; if (op === 7) { if (line?.length) line.push(line[0]); continue } for (let i = 0; i < n && at < shape[1]; i++) { x += signed(); y += signed(); if (op === 1) lines.push(line = []); line?.push([x / extent, y / extent]) } }
      return lines.map(points => ({ kind, points })) }); at = to })
  return out
}
