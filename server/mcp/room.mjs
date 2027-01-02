// A room to walk into: walls with openings, a floor and a ceiling, each face in its own colour. An AI says only where the openings are, and the many small boxes come from here.
import { box } from './shapes.mjs'

/// How thick the floor and the ceiling are, in metres.
export const FLOOR = 0.06, CEILING = 0.08
/// What is left of a wall between `from` and `to` when the openings are taken out: [u0, u1, y0, y1], where u goes along the wall.
function rest(from, to, high, holes) {
  const cuts = [...new Set([from, to, ...holes.flatMap(h => [h.u0, h.u1])])].filter(u => u >= from && u <= to).sort((a, b) => a - b), out = []
  for (let k = 0; k + 1 < cuts.length; k++) { const [a, b] = [cuts[k], cuts[k + 1]]; if (b - a < 1e-4) continue; let y = 0; for (const h of holes.filter(h => h.u0 < b - 1e-5 && h.u1 > a + 1e-5).sort((p, q) => p.y0 - q.y0)) { if (h.y0 - y > 1e-4) out.push([a, b, y, h.y0]); y = Math.max(y, h.y1) } if (high - y > 1e-4) out.push([a, b, y, high]) }
  return out
}
/// The pieces of a room, as shapesOf in build.mjs gives them. `lit`: what shines when it gets dark, "inside" (walls and ceiling) and "pane" (glass). Zero is the middle of the floor, on the ground.
export function room({ size: [w, h, d], wall: t, color, inside, floor, frame, ceiling, openings, finish }) {
  const out = [], put = (size, at, color, finish = 'matte', lit = null) => { const m = box(size, 0), p = m.p.map((v, i) => v + at[i % 3]); out.push({ m: { ...m, p }, color, finish, open: false, ...(lit && { lit }) }) }
  // A wall is seen from outside: u goes along it, v from its outer face into the room.
  const SIDES = { front: { along: 'x', far: d / 2, sign: -1, half: w / 2 }, back: { along: 'x', far: d / 2, sign: 1, half: w / 2 }, left: { along: 'z', far: w / 2, sign: -1, half: d / 2 }, right: { along: 'z', far: w / 2, sign: 1, half: d / 2 } }
  for (const [side, { along, far, sign, half }] of Object.entries(SIDES)) {
    const at = (u, y, v) => along === 'x' ? [u, y, sign * (far - v)] : [sign * (far - v), y, u], size = (a, y, b) => along === 'x' ? [a, y, b] : [b, y, a], slab = (u0, u1, y0, y1, v0, v1, c, f, lit) => put(size(u1 - u0, y1 - y0, v1 - v0), at((u0 + u1) / 2, (y0 + y1) / 2, (v0 + v1) / 2), c, f, lit)
    const mine = openings.filter(o => o.side === side), holes = mine.map(o => ({ u0: o.at - o.width / 2, u1: o.at + o.width / 2, y0: o.bottom, y1: o.bottom + o.height })), ends = along === 'x' ? [half, half - t / 2] : [half - t / 2, half - t]
    // Two layers, so that a wall has one colour outside and another one inside.
    for (const [layer, c] of [color, inside].entries()) for (const [a, b, y0, y1] of rest(-ends[layer], ends[layer], h, holes)) slab(a, b, y0, y1, layer * t / 2, (layer + 1) * t / 2, c, layer ? 'matte' : finish, layer ? 'inside' : null)
    mine.forEach((o, i) => {
      const { u0, u1, y0, y1 } = holes[i], b = Math.min(0.05, o.width / 8), out1 = -0.015, in1 = t + 0.015
      // The threshold, as high as the floor.
      if (y0 < FLOOR) slab(u0, u1, 0, FLOOR, 0, t, floor)
      if (o.fill === 'open') return
      if (o.fill === 'shutter') { slab(u0 - 0.06, u1 + 0.06, y1 - 0.06, y1 + 0.24, -0.26, 0, o.color ?? '#8b9094', 'metal'); slab(u0 - 0.04, u0, FLOOR, y1, -0.05, 0, '#6f7478', 'metal'); slab(u1, u1 + 0.04, FLOOR, y1, -0.05, 0, '#6f7478', 'metal'); slab(u0, u1, y1 - 0.14, y1 - 0.06, -0.14, -0.1, '#a7acb0', 'metal'); return }
      const low = o.fill === 'door' ? Math.max(y0, FLOOR) : y0; slab(u0, u0 + b, low, y1, out1, in1, frame, 'satin'); slab(u1 - b, u1, low, y1, out1, in1, frame, 'satin'); slab(u0 + b, u1 - b, y1 - b, y1, out1, in1, frame, 'satin')
      if (o.fill === 'glass') { slab(u0 + b, u1 - b, y0, y0 + b, out1, in1, frame, 'satin'); const many = Math.max(1, Math.round(o.width / 1.3)), step = (o.width - 2 * b) / many; for (let k = 1; k < many; k++) slab(u0 + b + k * step - 0.02, u0 + b + k * step + 0.02, y0 + b, y1 - b, t / 2 - 0.03, t / 2 + 0.03, frame, 'satin'); slab(u0 + b, u1 - b, y0 + b, y1 - b, t / 2 - 0.006, t / 2 + 0.006, o.color ?? '#bcd3d6', 'glass', 'pane'); return }
      // An open door: its leaf stands inside, at a right angle to the wall, so that nobody has to open it.
      const leaf = o.color ?? '#7a5636'; slab(u0 + b, u0 + b + 0.04, low + 0.01, y1 - b - 0.01, in1, in1 + o.width - 2 * b - 0.02, leaf, 'satin'); slab(u0 + b + 0.04, u0 + b + 0.07, low + 0.98, low + 1.1, in1 + o.width - 2 * b - 0.12, in1 + o.width - 2 * b - 0.06, '#c9ccd0', 'metal')
    })
  }
  put([w - 2 * t, FLOOR, d - 2 * t], [0, FLOOR / 2, 0], floor); if (ceiling) put([w - t, CEILING, d - t], [0, h - CEILING / 2, 0], inside, 'matte', 'inside')
  return out
}
