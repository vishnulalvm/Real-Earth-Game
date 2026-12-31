// Measures finished squares: do neighbours meet, does the ground stick through roads, does water lie right.
const at = (p, q, t) => p.map((v, i) => v + (q[i] - v) * t)
/// `squares`: Map of "x y" to packages. Compares every height that two squares both have, the outer ring too, and the roads that cross their edge.
export function edges(squares) {
  const r = { points: 0, wrong: 0, most: 0, roads: 0, open: 0 }, same = (a, b) => { r.points++; const d = Math.abs(a - b); if (d) { r.wrong++; r.most = Math.max(r.most, d) } }
  for (const [k, a] of squares) { const [x, y] = k.split(' ').map(Number), n = a.n
    for (const [u, v] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) { const b = squares.get(`${x + u} ${y + v}`); if (!b) continue
      for (let j = -1; j <= n; j++) for (let i = -1; i <= n; i++) { const p = i - u * (n - 1), q = j - v * (n - 1); if (p < -1 || q < -1 || p > n || q > n) { if (u && p < -1) i = u * (n - 1) - 2; continue } same(a.height(i, j), b.height(p, q)) }
      if (u && v) continue
      const [along, across] = u ? [2, 0] : [0, 2], ends = (s, e) => s.roads.flatMap(w => [w.points[0], w.points.at(-1)]).filter(q => q[across] === e), there = ends(b, 0)
      for (const e of ends(a, 1)) { r.roads++; if (!there.some(q => Math.abs(q[along] - e[along]) * a.side < 1.5 && Math.abs(q[1] - e[1]) < .05)) r.open++ } } }
  return r
}
/// Metres of road without bridges, and how far the ground reaches over it: the most, and the share of places with more than 5 cm.
export function roads(p) {
  let metres = 0, most = -1e9, all = 0, over = 0
  for (const r of p.roads) if (!(r.flags & 1)) for (let i = 0; i + 1 < r.points.length; i++) { const a = r.points[i], b = r.points[i + 1], dx = (b[0] - a[0]) * p.side, dz = (b[2] - a[2]) * p.side, l = Math.hypot(dx, dz); if (!l) continue; metres += l
    for (let s = 0; s <= l; s += 2) for (const o of [-.5, 0, .5]) { const q = at(a, b, s / l), x = q[0] - dz / l * o * r.width / p.side, z = q[2] + dx / l * o * r.width / p.side; if (x < 0 || z < 0 || x > 1 || z > 1) continue; const d = p.ground(x, z) - q[1]; all++; if (d > .05) over++; most = Math.max(most, d) } }
  return { metres, most, over: all ? over / all : 0 }
}
export const within = (rings, x, z, Z = 1) => { let r = false; for (const g of rings) for (let i = 0; i < g.length; i++) { const a = g[i], b = g[(i + 1) % g.length]; if (a[Z] <= z !== b[Z] <= z && x < a[0] + (b[0] - a[0]) * (z - a[Z]) / (b[Z] - a[Z])) r = !r } return r }
