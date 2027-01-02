// A small camera in plain JavaScript: draws a GLB from some sides as PNG, so that an AI can see what it made. Straight lines stay parallel, so that sizes can be compared.
import { writePng } from '../giving/png.mjs'
import { boxOf } from './glb.mjs'
import { PLAN } from './build.mjs'
import { letter } from './lettering.mjs'
import { capsule, ball } from './shapes.mjs'

/// Where the camera stands, seen from the thing. The front of the thing is -z, x is its right side.
export const VIEWS = { front_left: [-0.75, 0.42, -0.9], right: [1, 0.03, 0], front: [0, 0.03, -1], back_right: [0.75, 0.42, 0.9], left: [-1, 0.03, 0], back: [0, 0.03, 1], top: [0, 1, 0.0001], front_right: [0.75, 0.42, -0.9], back_left: [-0.75, 0.42, 0.9], below: [-0.5, -0.6, -0.6], inside: [-0.42, 1.5, -0.75] }
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = v => { const l = Math.hypot(...v) || 1; return v.map(c => c / l) }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const SUN = unit([-0.45, 0.8, -0.5]), out = v => { v = Math.min(Math.max(v, 0), 1); return (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055) * 255 }

/// One view into a field of points. `clear`: no ground and no background, for the small picture in lists. `cut`: all above this height is left out, and all below `low`, to look into a room.
export function view(draws, { min, max }, from, w, h, { clear = false, arrow = true, margin = 1.14, cut = Infinity, low = -Infinity } = {}) {
  const W = w * 2, H = h * 2, away = unit(from), right = unit(cross([0, 1, 0], away)), up = cross(away, right), half = unit(SUN.map((v, i) => v + away[i])), deep = new Float32Array(W * H).fill(-1e9), rgb = new Float32Array(W * H * 3), full = new Uint8Array(W * H), mid = min.map((v, i) => (v + max[i]) / 2)
  let hx = 0, hy = 0; for (let i = 0; i < 8; i++) { const c = [i & 1 ? min[0] : max[0], i & 2 ? min[1] : max[1], i & 4 ? min[2] : max[2]].map((v, j) => v - mid[j]); hx = Math.max(hx, Math.abs(dot(c, right))); hy = Math.max(hy, Math.abs(dot(c, up))) }
  const k = Math.min(W / 2 / hx, H / 2 / hy) / margin, to = (x, y, z) => { x -= mid[0]; y -= mid[1]; z -= mid[2]; return [W / 2 + (x * right[0] + y * right[1] + z * right[2]) * k, H / 2 - (x * up[0] + y * up[1] + z * up[2]) * k, x * away[0] + y * away[1] + z * away[2]] }
  if (!clear) for (let y = 0; y < H; y++) { const v = 0.52 + 0.2 * y / H; for (let x = 0; x < W; x++) { const o = (y * W + x) * 3; rgb[o] = v * 0.93; rgb[o + 1] = v * 0.97; rgb[o + 2] = v } }
  const line = (a, b, c, wide = 1) => { const p = to(...a), q = to(...b), n = Math.ceil(Math.max(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1]))); if (n > 8000) return; for (let i = 0; i <= n; i++) { const f = i / (n || 1), d = p[2] + (q[2] - p[2]) * f - 1e-3; for (let s = 0; s < wide * wide; s++) { const x = Math.round(p[0] + (q[0] - p[0]) * f) + s % wide, y = Math.round(p[1] + (q[1] - p[1]) * f) + Math.floor(s / wide); if (x < 0 || y < 0 || x >= W || y >= H) continue; const o = y * W + x; if (d < deep[o] - 2e-3) continue; rgb.set(c, o * 3); deep[o] = Math.max(deep[o], d) } } }
  // The ground: a line for each half metre or metre, and a red arrow to the front.
  const long = Math.max(max[0] - min[0], max[2] - min[2]), step = long < 0.6 ? 0.1 : long < 5 ? 0.5 : long < 14 ? 1 : 5, grid = []
  if (!clear) { const r = [0, 2].map(j => [Math.floor((min[j] - long * 0.15) / step) * step, Math.ceil((max[j] + long * 0.15) / step) * step]); for (let x = r[0][0]; x <= r[0][1] + 1e-6; x += step) grid.push([[x, 0, r[1][0]], [x, 0, r[1][1]], [0.36, 0.4, 0.42]]); for (let z = r[1][0]; z <= r[1][1] + 1e-6; z += step) grid.push([[r[0][0], 0, z], [r[0][1], 0, z], [0.36, 0.4, 0.42]])
    if (arrow) { const z = min[2] - long * 0.06, e = z - long * 0.16, s = long * 0.05; grid.push([[0, 0, z], [0, 0, e], [0.8, 0.02, 0.02], 3], [[0, 0, e], [-s, 0, e + s * 1.2], [0.8, 0.02, 0.02], 3], [[0, 0, e], [s, 0, e + s * 1.2], [0.8, 0.02, 0.02], 3]) } for (const g of grid) line(...g) }
  for (const glass of [false, true]) for (const d of draws) { if (d.glass !== glass) continue; const { p, n, c, i } = d, s = new Float64Array(p.length); for (let v = 0; v < p.length; v += 3) { const q = to(p[v], p[v + 1], p[v + 2]); s[v] = q[0]; s[v + 1] = q[1]; s[v + 2] = q[2] }
    for (let t = 0; t + 2 < i.length; t += 3) {
      const a = i[t] * 3, b = i[t + 1] * 3, e = i[t + 2] * 3, ax = s[a], ay = s[a + 1], bx = s[b], by = s[b + 1], ex = s[e], ey = s[e + 1], all = (bx - ax) * (ey - ay) - (ex - ax) * (by - ay); if (Math.abs(all) < 1e-9) continue
      const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, ex) - 0.5)), x1 = Math.min(W - 1, Math.floor(Math.max(ax, bx, ex) - 0.5)), y0 = Math.max(0, Math.ceil(Math.min(ay, by, ey) - 0.5)), y1 = Math.min(H - 1, Math.floor(Math.max(ay, by, ey) - 0.5)); if (x0 > x1 || y0 > y1) continue
      let face = null; if (!n) face = unit(cross([p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]], [p[e] - p[a], p[e + 1] - p[a + 1], p[e + 2] - p[a + 2]]))
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const u = ((bx - x - 0.5) * (ey - y - 0.5) - (ex - x - 0.5) * (by - y - 0.5)) / all, v = ((ex - x - 0.5) * (ay - y - 0.5) - (ax - x - 0.5) * (ey - y - 0.5)) / all, q = 1 - u - v; if (u < 0 || v < 0 || q < 0) continue; if (cut < Infinity) { const high = u * p[a + 1] + v * p[b + 1] + q * p[e + 1]; if (high > cut || high < low) continue } const far = u * s[a + 2] + v * s[b + 2] + q * s[e + 2], o = y * W + x; if (far <= deep[o]) continue
        let nx, ny, nz; if (face) [nx, ny, nz] = face; else { nx = u * n[a] + v * n[b] + q * n[e]; ny = u * n[a + 1] + v * n[b + 1] + q * n[e + 1]; nz = u * n[a + 2] + v * n[b + 2] + q * n[e + 2]; const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= l; ny /= l; nz /= l } /* Leaves have the light of the whole crown, from whichever side one sees them. */ if (!d.leaves && nx * away[0] + ny * away[1] + nz * away[2] < 0) { nx = -nx; ny = -ny; nz = -nz }
        const sun = Math.max(nx * SUN[0] + ny * SUN[1] + nz * SUN[2], 0), gloss = d.shine > 0.3 ? Math.max(nx * half[0] + ny * half[1] + nz * half[2], 0) ** (8 + 120 * d.shine ** 2) * d.shine * 0.55 : 0, light = d.glow ? 1.25 : 0.34 + 0.14 * ny + 0.78 * sun, alpha = glass ? (c && d.w > 3 ? u * c[a / 3 * d.w + 3] + v * c[b / 3 * d.w + 3] + q * c[e / 3 * d.w + 3] : 1) * d.colour[3] : 1
        const T = d.tex, X = T && Math.min(T.w - 1, Math.max(0, Math.floor((u * d.t[a / 3 * 2] + v * d.t[b / 3 * 2] + q * d.t[e / 3 * 2]) * T.w))), Y = T && Math.min(T.h - 1, Math.max(0, Math.floor((u * d.t[a / 3 * 2 + 1] + v * d.t[b / 3 * 2 + 1] + q * d.t[e / 3 * 2 + 1]) * T.h))); if (d.leaves && T.a[Y * T.w + X] < 107) continue
        for (let j = 0; j < 3; j++) { const base = (T ? T.rgb[(Y * T.w + X) * 3 + j] : 1) * (T && !d.leaves ? 1 : d.colour[j] * (c ? u * c[a / 3 * d.w + j] + v * c[b / 3 * d.w + j] + q * c[e / 3 * d.w + j] : 1)), w = Math.min(base * light + gloss, 1); rgb[o * 3 + j] = glass ? rgb[o * 3 + j] * (1 - alpha) + w * alpha : w } full[o] = 1; if (!glass) deep[o] = far
      } } }
  // Four points become one.
  const ways = clear ? 4 : 3, small = new Uint8Array(w * h * ways), four = [0, 1, W, W + 1]; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = (y * w + x) * ways, at = y * 2 * W + x * 2; let r = 0, g = 0, b = 0, n = 0; for (const d of four) { const i = at + d; if (clear && !full[i]) continue; n++; r += rgb[i * 3]; g += rgb[i * 3 + 1]; b += rgb[i * 3 + 2] } if (n) { small[o] = out(r / n); small[o + 1] = out(g / n); small[o + 2] = out(b / n) } if (clear) small[o + 3] = n * 63.75 } return small
}

/// A grey person sitting on it as in the game, to see whether seat, grips and pedals are where the body needs them.
function person(rider, what, life) {
  const out = [], put = (m, by = [0, 0, 0]) => out.push({ p: m.p.map((v, i) => v + by[i % 3]), n: m.n, i: m.i, c: null, w: 0, colour: [0.27, 0.3, 0.34, 1], glass: false, glow: false, shine: 0 })
  const limb = (a, b, r) => { const d = b.map((v, i) => v - a[i]), l = Math.hypot(...d), m = capsule(r, r, l + r * 2, {}), y = d.map(v => v / l), x = unit(Math.abs(y[1]) > 0.99 ? [1, 0, 0] : cross(y, [0, 1, 0])), z = cross(x, y), t = (v, o) => [0, 1, 2].map(j => x[j] * v[0] + y[j] * v[1] + z[j] * v[2] + o[j]), c = a.map((v, i) => (v + b[i]) / 2), q = { p: [], n: [], i: m.i }; for (let k = 0; k < m.p.length; k += 3) { q.p.push(...t(m.p.slice(k, k + 3), c)); q.n.push(...t(m.n.slice(k, k + 3), [0, 0, 0])) } put(q) }
  // Two bones to a goal; `to` is the side to which the joint between them goes.
  const two = (a, b, u, v, to, r) => { const d = b.map((c, i) => c - a[i]), l = Math.min(Math.hypot(...d), u + v - 0.002), w = unit(d), f = (u * u + l * l - v * v) / (2 * u * l), s = Math.sqrt(Math.max(1 - f * f, 0)), side = unit(to.map((c, i) => c - w[i] * dot(to, w))), knee = a.map((c, i) => c + w[i] * f * u + side[i] * s * u); limb(a, knee, r); limb(knee, a.map((c, i) => c + w[i] * l), r * 0.8) }
  /// A body with its hips at a place. `hand` and `foot`: the right ones; `s` is the side.
  const body = (hip, lean, hand, foot) => { const neck = [hip[0], hip[1] + 0.5 * Math.cos(lean), hip[2] - 0.5 * Math.sin(lean)]; limb(hip, neck, 0.11); put(ball([0.17, 0.23, 0.2]), [hip[0], neck[1] + 0.22, neck[2] - 0.03]); for (const s of [-1, 1]) { two([hip[0] + s * 0.18, neck[1] - 0.03, neck[2]], hand(s), 0.285, 0.3, [s * 0.75, -0.8, 0.25], 0.04); two([hip[0] + s * 0.09, hip[1] - 0.02, hip[2]], foot(s), 0.42, 0.405, [s * 0.32, 0.35, -1], 0.06) } }
  if (life) {
    const [hx, hy, hz, , round] = life.helm, h = life.seat; body(h, -0.06, s => [hx + s * round, hy, hz + 0.02], s => [h[0] + s * 0.12, life.floor + 0.09, h[2] - 0.5])
    // Who rides along, in the direction in which they look.
    for (const [x, y, z, turn] of life.seats) { const n = out.length; body([0, y, 0], -0.1, s => [s * 0.13, y + 0.1, -0.29], s => [s * 0.1, Math.max(y - 0.45, life.floor + 0.09), -0.42]); const c = Math.cos(turn), q = Math.sin(turn); for (const o of out.slice(n)) { o.colour = [0.42, 0.45, 0.5, 1]; for (const [l, to] of [[o.p, [x, z]], [o.n, [0, 0]]]) for (let k = 0; k < l.length; k += 3) { const [a, b] = [l[k], l[k + 2]]; l[k] = a * c - b * q + to[0]; l[k + 2] = a * q + b * c + to[1] } } }
    return out
  }
  const plan = PLAN[what], hands = rider.hands ?? plan.hands; body([0, rider.seat + 0.095, plan.hips], what === 'bicycle' ? 0.3 : 0.2, s => [s * hands[0], hands[1], hands[2] + 0.015], s => (plan.pedals ? [s * 0.12, plan.pedals[0] - s * 0.165 * 0.7 + 0.1, plan.pedals[1] + 0.09] : rider.feet ? [s * rider.feet[0], rider.feet[1] + 0.09, rider.feet[2]] : [s * plan.feet[0], plan.feet[1] + 0.095, plan.feet[2]])); return out
}

/// The signs get their writing. Each is drawn once, however many views there are.
function write(draws, most) { for (const d of draws) if (d.sign && d.t && !d.tex) d.tex = letter(d.sign, d.image, most) }
/// Into a room from above, without its ceiling and all over it. `floor`: which one, when there are several over each other.
function into(draws, rooms, floor, w, h) { const [low, top] = rooms[Math.min(Math.max(floor, 1), rooms.length) - 1], b = boxOf(draws); return view(draws, { min: [b.min[0], low, b.min[2]], max: [b.max[0], top, b.max[2]] }, VIEWS.inside, w, h, { cut: top - 0.13, low: low - 0.05, arrow: floor < 2, margin: 1.06 }) }
/// Four pictures in one, or a single large one. `read` comes from readGlb. Something with rooms is shown from inside too.
export function draw(read, { what, rider, life = null, sees = 'all', rooms = null, floor = 1 } = {}) {
  const b = boxOf(read.draws), W = 840, H = 640, sitting = life?.is === 'drive' ? person(null, what, life) : []; write(read.draws, sees === 'all' ? 420 : 840); if (sees === 'inside' && rooms) return writePng(W, H, into(read.draws, rooms, floor, W, H)); if (sees !== 'all') return writePng(W, H, view([...read.draws, ...sitting], b, VIEWS[sees], W, H))
  const w = W / 2 - 2, h = H / 2 - 2, all = new Uint8Array(W * H * 3).fill(255); ['front_left', rooms ? 'inside' : 'right', 'front', 'back_right'].forEach((v, i) => { const extra = v === 'inside' ? [] : life?.is === 'drive' ? sitting : v === 'right' && rider && PLAN[what] ? person(rider, what) : [], part = v === 'inside' ? into(read.draws, rooms, 1, w, h) : view([...read.draws, ...extra], extra.length ? boxOf([...read.draws, ...extra]) : b, VIEWS[v], w, h), x = i % 2 * (w + 4), y = (i >> 1) * (h + 4); for (let r = 0; r < h; r++) all.set(part.subarray(r * w * 3, (r + 1) * w * 3), ((y + r) * W + x) * 3) })
  return writePng(W, H, all)
}
/// The small one for the list in the game: the thing alone, on a clear ground.
export const icon = read => (write(read.draws, 420), writePng(96, 96, view(read.draws, boxOf(read.draws), VIEWS.front_left, 96, 96, { clear: true, margin: 1.05 })))
