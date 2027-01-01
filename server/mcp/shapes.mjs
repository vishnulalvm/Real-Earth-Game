// The simple shapes that an AI builds with, as triangles: {p, n, i}, places, normals and corners. Metres. Smooth where it is round, and as few triangles as the size needs, since phones draw them.
// An axis is where the round shapes have their middle line. Around it, an angle of 0 is the front (-z), or the right side for the axis z, and 90 is up, or the right side for the axis y.
const AXES = { x: [[0, 0, -1], [0, 1, 0], [1, 0, 0]], y: [[0, 0, -1], [1, 0, 0], [0, 1, 0]], z: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] }
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = v => { const l = Math.hypot(...v); return l > 1e-12 ? v.map(c => c / l) : [0, 1, 0] }, clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
/// How many sides something round gets: a spoke 5, a wheel about 30.
export const sides = r => clamp(Math.round((4 + 46 * Math.sqrt(r)) * fine), 5, 36)
/// Small things that stand there many times, such as loaves on a shelf: each of them with fewer sides. Nobody sees it, and a phone has less to draw.
let fine = 1; export const simply = (share, work) => { fine = share; try { return work() } finally { fine = 1 } }
const empty = () => ({ p: [], n: [], i: [] })
function put(m, p, n) { m.p.push(...p); m.n.push(...n); return m.p.length / 3 - 1 }
/// A net of points: rows of the same length, each joined with the next one.
function net(m, rows) { const at = rows.map(r => r.map(([p, n]) => put(m, p, n))); for (let r = 0; r + 1 < at.length; r++) for (let c = 0; c + 1 < at[r].length; c++) { const a = at[r][c], b = at[r][c + 1], d = at[r + 1][c], e = at[r + 1][c + 1]; m.i.push(a, b, e, a, e, d) } return m }

/// Normals along a line of points, seen from outside. Where it turns by more than about 40 degrees there is an edge, so that point gets two. A long side counts more than a short one: so a small bevel carries the turn, and the large faces stay even.
function creased(points, closed) {
  const n = points.length, last = closed ? n : n - 1, side = Array.from({ length: last }, (_, i) => { const a = points[i], b = points[(i + 1) % n], d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d); return l > 1e-9 ? { n: [d[1] / l, -d[0] / l], l } : null }), real = i => { for (let k = 0; k < last; k++) { const s = side[((i % last) + last) % last]; if (s) return s; i++ } return { n: [1, 0], l: 1 } }
  const mix = (a, b) => { const v = [a.n[0] * a.l + b.n[0] * b.l, a.n[1] * a.l + b.n[1] * b.l], l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l] }, soft = (a, b) => a.n[0] * b.n[0] + a.n[1] * b.n[1] > 0.69
  return Array.from({ length: last }, (_, i) => { const me = side[i]; if (!me) return null; const before = closed || i > 0 ? real(i - 1 < 0 ? last - 1 : i - 1) : null, after = closed || i + 1 < last ? real(i + 1) : null; return [points[i], before && soft(before, me) ? mix(before, me) : me.n, points[(i + 1) % n], after && soft(me, after) ? mix(me, after) : me.n] }).filter(Boolean)
}
/// A soft line through points.
function spline(points, closed, steps) {
  const n = points.length; if (n < 3) return points.map((p, i) => ({ p, t: i })); const at = i => closed ? points[((i % n) + n) % n] : i < 0 ? points[0].map((v, k) => 2 * v - points[1][k]) : i >= n ? points[n - 1].map((v, k) => 2 * v - points[n - 2][k]) : points[i], out = []
  for (let i = 0; i < (closed ? n : n - 1); i++) { const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], far = (p, q) => Math.max(Math.sqrt(Math.hypot(...p.slice(0, 3).map((v, k) => v - q[k]))), 1e-4), t0 = far(a, b), t1 = far(b, c), t2 = far(c, d), k = steps(a, b, c, d)
    for (let s = 0; s < k; s++) { const u = s / k, u2 = u * u, u3 = u2 * u; out.push({ t: i + u, p: b.map((_, j) => { const m1 = (c[j] - b[j]) + t1 * ((b[j] - a[j]) / t0 - (c[j] - a[j]) / (t0 + t1)), m2 = (c[j] - b[j]) + t1 * ((d[j] - c[j]) / t2 - (d[j] - b[j]) / (t1 + t2)); return (2 * u3 - 3 * u2 + 1) * b[j] + (u3 - 2 * u2 + u) * m1 + (3 * u2 - 2 * u3) * c[j] + (u3 - u2) * m2 }) }) } }
  if (!closed) out.push({ p: points[n - 1], t: n - 1 }); return out
}
const bend = (a, b, c) => Math.acos(clamp(dot(unit(sub(b, a)), unit(sub(c, b))), -1, 1)), flat = p => p.length < 3 ? [p[0], p[1], 0] : p, curve = most => (a, b, c, d) => { [a, b, c, d] = [a, b, c, d].map(flat); return clamp(Math.ceil(Math.max(bend(a, b, c), bend(b, c, d)) / 0.24) + 1, 1, most) }

/// Something turned around an axis. `line`: [radius, height] from the lower end to the upper one.
export function turned(line, { axis = 'y', soft = false, closed = false, arc = null, round = null } = {}) {
  let l = line.map(([r, h]) => [Math.max(r, 0), h]); if (soft) l = spline(l, closed, curve(6)).map(s => [Math.max(s.p[0], 0), s.p[1]])
  // Drawn from the top down, or around the other way, it would be inside out.
  let turn = 0; for (let i = 0; i < l.length - (closed ? 0 : 1); i++) { const a = l[i], b = l[(i + 1) % l.length]; turn += (a[0] + b[0]) ** 2 * (b[1] - a[1]) } if (turn < 0) l.reverse()
  const [e0, e1, a] = AXES[axis], wide = Math.max(...l.map(q => q[0])), k = round ?? sides(wide), from = (arc ? arc[0] : 0) * Math.PI / 180, to = (arc ? arc[1] : 360) * Math.PI / 180, n = arc ? Math.max(2, Math.ceil(k * Math.abs(to - from) / Math.PI / 2)) : k, m = empty()
  const spot = ([r, h], [nr, nh], c, s) => [[0, 1, 2].map(j => (e0[j] * c + e1[j] * s) * r + a[j] * h), [0, 1, 2].map(j => (e0[j] * c + e1[j] * s) * nr + a[j] * nh)]
  for (const [p, pn, q, qn] of creased(l, closed)) net(m, [[p, pn], [q, qn]].map(([v, w]) => Array.from({ length: n + 1 }, (_, i) => { const f = from + (to - from) * i / n; return spot(v, w, Math.cos(f), Math.sin(f)) })))
  // A part of a ring gets its two ends closed.
  if (arc && closed) for (const f of [from, to]) { const c = Math.cos(f), s = Math.sin(f), way = f === from ? -1 : 1, w = [0, 1, 2].map(j => (-e0[j] * s + e1[j] * c) * way * Math.sign(to - from)), at = l.map(v => put(m, spot(v, [0, 0], c, s)[0], w)); for (let i = 1; i + 1 < at.length; i++) m.i.push(at[0], at[i], at[i + 1]) }
  return m
}
/// A cylinder, a cone, or anything between, with a small bevel. `height` along the axis, its middle at zero.
export function column(low, high, height, o = {}) {
  const h = height / 2, b = Math.min(0.008, height * 0.2, Math.max(low, high) * 0.15), cut = (r, y, s) => r <= 1e-5 ? [[0, y]] : r < 0.012 || r < b * 2 ? [[r, y]] : s < 0 ? [[r - b, y], [r, y + b]] : [[r, y - b], [r - b, y]]
  return turned([...(low > 1e-5 ? [[0, -h]] : []), ...cut(low, -h, -1), ...cut(high, h, 1), ...(high > 1e-5 ? [[0, h]] : [])], o)
}
const quarter = (r, y, from, steps) => Array.from({ length: steps + 1 }, (_, i) => { const f = from + Math.PI / 2 * i / steps; return [r * Math.cos(f), y + r * Math.sin(f)] })
/// A cylinder with round ends. `height` is the whole length.
export const capsule = (low, high, height, o = {}) => { const h = Math.max(height / 2, 1e-4), a = Math.min(low, h), b = Math.min(high, h), k = Math.max(low, high) < 0.03 || fine < 1 ? 2 : 4; return turned([...quarter(a, -h + a, -Math.PI / 2, k), ...quarter(b, h - b, 0, k)].map(([r, y], i) => [i <= k ? r * low / a : r * high / b, y]), o) }
/// A ring. `radius` to the middle of its tube, `tube` the radius of the tube.
export const ring = (radius, tube, { axis = 'y', arc = null } = {}) => { const k = clamp(Math.round(sides(tube) * 0.8), 5, 16); return turned(Array.from({ length: k }, (_, i) => { const f = i / k * Math.PI * 2; return [radius + tube * Math.cos(f), tube * Math.sin(f)] }), { axis, arc, closed: true }) }
export function ball([x, y, z]) {
  const big = Math.max(x, y, z) / 2, k = clamp(Math.round(sides(big) * 1.1), 8, 32), rows = Math.max(fine < 1 ? 4 : 5, Math.round(k / 2)), m = turned(Array.from({ length: rows + 1 }, (_, i) => { const f = -Math.PI / 2 + Math.PI * i / rows; return [Math.cos(f), Math.sin(f)] }), { round: k })
  for (let i = 0; i < m.p.length; i += 3) { const n = unit([m.p[i] / x, m.p[i + 1] / y, m.p[i + 2] / z]); [x, y, z].forEach((s, j) => { m.p[i + j] *= s / 2; m.n[i + j] = n[j] }) } return m
}
/// A box. Its edges are always a little round, since light catches on them: without that it looks like paper.
export function box(size, round) {
  const low = Math.min(...size), r = clamp(round ?? (low < 0.02 || fine < 1 ? 0 : Math.min(0.012, low * 0.15)), 0, low / 2), k = r < 1e-4 ? 0 : r < 0.02 ? 1 : r < 0.1 ? 2 : 4, m = empty(), steps = h => k ? [...Array.from({ length: k + 1 }, (_, i) => -(h - r) - r * Math.tan(Math.PI / 4 * (k - i) / k)), ...Array.from({ length: k + 1 }, (_, i) => h - r + r * Math.tan(Math.PI / 4 * i / k))].filter((v, i, l) => !i || v - l[i - 1] > 1e-7) : [-h, h]
  for (let a = 0; a < 3; a++) for (const s of [-1, 1]) { const b = (a + 1) % 3, c = (a + 2) % 3, [ha, hb, hc] = [size[a] / 2, size[b] / 2, size[c] / 2]
    net(m, steps(hb).map(u => steps(hc).map(v => { const p = [], n = [0, 0, 0]; p[a] = s * ha; p[b] = u; p[c] = v; n[a] = s; if (!k) return [p, n]; const inner = []; inner[a] = s * (ha - r); inner[b] = clamp(u, r - hb, hb - r); inner[c] = clamp(v, r - hc, hc - r); const w = unit(sub(p, inner)); return [inner.map((q, j) => q + w[j] * r), w] }))) }
  return m
}
/// A tube along points, for frames, handlebars, legs, bodies and tails. `radii`: one number, or one for each point.
export function tube(points, radii, { soft = true, closed = false, ends = null } = {}) {
  const thick = i => Array.isArray(radii) ? radii[clamp(i, 0, radii.length - 1)] : radii, big = Array.isArray(radii) ? Math.max(...radii) : radii
  // With corners each straight piece is one of its own, with round ends that fill the corner.
  if (!soft && points.length > 2) { const all = empty(), n = points.length; for (let i = 0; i < (closed ? n : n - 1); i++) { const m = tube([points[i], points[(i + 1) % n]], [thick(i), thick((i + 1) % n)], { ends: 'round' }), at = all.p.length / 3; for (const v of m.p) all.p.push(v); for (const v of m.n) all.n.push(v); for (const v of m.i) all.i.push(v + at) } return all }
  const least = Array.isArray(radii) && new Set(radii).size > 1 ? 4 : 1, turn = curve(8), line = spline(points, closed, (...q) => Math.max(least, turn(...q))).map(({ p, t }) => { const i = Math.floor(t), f = t - i, s = f * f * (3 - 2 * f), a = thick(i), b = thick(closed && i + 1 >= points.length ? 0 : i + 1); return { p, r: a + (b - a) * (least > 1 ? s : f) } }), n = line.length, k = clamp(sides(big) - (big < 0.02 ? 1 : 0), 5, 24)
  const way = i => unit(sub(line[closed ? (i + 1) % n : Math.min(i + 1, n - 1)].p, line[closed ? (i - 1 + n) % n : Math.max(i - 1, 0)].p)), m = empty(), rows = []; let side = null, w0 = null
  for (let i = 0; i < n; i++) { const w = way(i); side = side ? unit(sub(side, w.map(c => c * dot(side, w)))) : unit(cross(w, Math.abs(w[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])); rows.push({ ...line[i], w, side, up: cross(w, side) }); w0 ??= side }
  if (closed) { // The cut must fit onto its own start: the twist that is left over is spread along the way.
    const e = unit(sub(rows[n - 1].side, rows[0].w.map(c => c * dot(rows[n - 1].side, rows[0].w)))), off = Math.atan2(dot(cross(e, w0), rows[0].w), dot(e, w0)); rows.forEach((o, i) => { const f = off * i / n, c = Math.cos(f), s = Math.sin(f), a = o.side.map((v, j) => v * c + o.up[j] * s); o.up = cross(o.w, a); o.side = a }); rows.push(rows[0]) }
  const circle = (o, r, back = 0, lie = 0) => Array.from({ length: k + 1 }, (_, i) => { const f = i / k * Math.PI * 2, c = Math.cos(f), s = Math.sin(f), d = o.side.map((v, j) => v * c + o.up[j] * s); return [o.p.map((v, j) => v + d[j] * r + o.w[j] * back), unit(d.map((v, j) => v * Math.cos(lie) + o.w[j] * Math.sin(lie)))] })
  const body = rows.map((o, i) => { const a = rows[Math.max(i - 1, 0)], b = rows[Math.min(i + 1, rows.length - 1)], far = Math.hypot(...sub(b.p, a.p)) || 1; return circle(o, o.r, 0, Math.atan2(a.r - b.r, far)) })
  if (closed) return net(m, body); const round = (ends ?? (big < 0.01 ? 'flat' : 'round')) === 'round', dome = (o, s) => round ? [1, 2, 3].map(q => { const f = Math.PI / 2 * q / 3; return circle(o, o.r * Math.cos(f), s * o.r * Math.sin(f), s * f) }) : [circle(o, o.r, 0, s * Math.PI / 2), circle(o, 0, 0, s * Math.PI / 2)]
  const first = dome(rows[0], -1).reverse(), last = dome(rows[n - 1], 1); if (round) return net(m, [...first, ...body, ...last]); net(m, first); net(m, body); return net(m, last)
}

/// Cuts a flat outline into triangles, ear after ear. Gives the corners, or null when its sides cross each other.
export function ears(points) {
  const area = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]), list = points.map((_, i) => i), out = []; let guard = points.length * points.length + 10
  while (list.length > 3) { let cut = false
    for (let i = 0; i < list.length; i++) { if (guard-- < 0) return null; const q = [list[(i - 1 + list.length) % list.length], list[i], list[(i + 1) % list.length]], [a, b, c] = q.map(k => points[k]), s = area(a, b, c); if (s < -1e-12) continue
      if (s > 1e-12 && list.some(k => { if (q.includes(k)) return false; const p = points[k]; return area(a, b, p) > -1e-12 && area(b, c, p) > -1e-12 && area(c, a, p) > -1e-12 && !q.some(v => Math.hypot(points[v][0] - p[0], points[v][1] - p[1]) < 1e-9) })) continue
      if (s > 1e-12) out.push(...q); list.splice(i, 1); cut = true; break }
    if (!cut) return null }
  out.push(...list); return out
}
/// Do two sides of an outline go through each other? Points that only touch are fine.
function crosses(l) {
  const n = l.length, left = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]))
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) { const [a, b, c, d] = [l[i], l[(i + 1) % n], l[j], l[(j + 1) % n]]; if (left(a, b, c) * left(a, b, d) < 0 && left(c, d, a) * left(c, d, b) < 0) return true } return false
}
/// A flat outline with a thickness. The outline lies across the axis: [z, y] for x, [x, z] for y, [x, y] for z. Null when its sides cross, or when it has no area.
export function slab(outline, depth, axis, soft = false) {
  if (crosses(outline) || Math.abs(outline.reduce((s, a, i) => { const b = outline[(i + 1) % outline.length]; return s + a[0] * b[1] - b[0] * a[1] }, 0)) < 1e-7) return null
  let l = outline; if (soft) l = spline(l, true, curve(6)).map(s => s.p); let turn = 0; l.forEach((a, i) => { const b = l[(i + 1) % l.length]; turn += a[0] * b[1] - b[0] * a[1] }); if (turn < 0) l = [...l].reverse(); l = l.filter((p, i) => { const q = l[(i + 1) % l.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-6 })
  const n = l.length, short = Math.min(...l.map((p, i) => Math.hypot(p[0] - l[(i + 1) % n][0], p[1] - l[(i + 1) % n][1]))), /* A thin sheet, such as a leaf or a cloth, needs no bevel. */ b = depth < 0.03 ? 0 : Math.min(0.008, short * 0.25, depth * 0.2), side = l.map((p, i) => { const q = l[(i + 1) % n], d = Math.hypot(q[0] - p[0], q[1] - p[1]); return [(q[1] - p[1]) / d, (p[0] - q[0]) / d] })
  const inner = l.map((p, i) => { const a = side[(i - 1 + n) % n], c = side[i], v = [a[0] + c[0], a[1] + c[1]], k = Math.max(1 + a[0] * c[0] + a[1] * c[1], 0.3); return [p[0] - v[0] / k * b, p[1] - v[1] / k * b] }), cut = ears(inner); if (!cut || n < 3) return null
  const spot = { x: (u, v, d) => [d, v, u], y: (u, v, d) => [u, d, v], z: (u, v, d) => [u, v, d] }[axis], m = empty(), h = depth / 2
  for (const s of [-1, 1]) { const at = inner.map(([u, v]) => put(m, spot(u, v, s * h), spot(0, 0, s))); for (let i = 0; i < cut.length; i += 3) m.i.push(at[cut[i]], at[cut[i + 1]], at[cut[i + 2]])
    if (b) for (let i = 0; i < n; i++) { const j = (i + 1) % n; net(m, [[i, inner[i], s * h, 1], [i, l[i], s * (h - b), 0]].map(([, , d, lid]) => [i, j].map(q => { const o = lid ? inner[q] : l[q]; return [spot(o[0], o[1], d), lid ? spot(0, 0, s) : spot(...side[i], 0)] }))) } }
  for (const [p, pn, q, qn] of creased(l, true)) net(m, [-1, 1].map(s => [[spot(...p, s * (h - b)), spot(...pn, 0)], [spot(...q, s * (h - b)), spot(...qn, 0)]])); return m
}
