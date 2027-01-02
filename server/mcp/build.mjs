// From a recipe to a finished GLB: makes the shapes, puts them in their places, joins what has the same surface, and looks for mistakes that an AI cannot see by itself.
import { LARGE, SMALL, TRIANGLES, no } from './limits.mjs'
import { RIDDEN } from './recipe.mjs'
import { boxOf, pack, readGlb, spot, times, upright, writeGlb } from './glb.mjs'
import { DRIVEN, LIVING, edges, hint, lifeOf, zeroOf } from './life.mjs'
import { room } from './room.mjs'
import { ball, box, capsule, column, ring, sides, slab, tube, turned, simply } from './shapes.mjs'

/// Where the game has the wheels, the head of the fork and the pedals of the things that can be ridden: src/person/bike-feel.ts. What turns while one rides turns around these.
export const PLAN = {
  bicycle: { axle: 0.53, wheel: 0.335, head: [0.82, -0.385, 0.29], pedals: [0.29, 0.03], seat: 0.89, hips: 0.24, hands: [0.25, 1.03, -0.265] },
  motorbike: { axle: 0.69, wheel: 0.31, head: [0.9, -0.42, 0.43], pedals: null, seat: 0.81, hips: 0.2, hands: [0.33, 1.045, -0.28], feet: [0.19, 0.335, 0.02] },
}
const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], move = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1], grow = (x, y, z) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1], round = (v, n = 2) => Math.round(v * 10 ** n) / 10 ** n
function around(axis, degrees) { const a = degrees * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return { x: [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1], y: [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1], z: [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] }[axis] }
/// Turns the axis y into a direction.
function along(a, b) { const d = b.map((v, i) => v - a[i]), l = Math.hypot(...d), [x, y, z] = d.map(v => v / l), s = Math.hypot(x, z); if (s < 1e-9) return y > 0 ? IDENTITY : around('x', 180); const side = [z / s, 0, -x / s], up = [y * side[2], z * side[0] - x * side[2], -y * side[0]]; return [...side, 0, x, y, z, 0, -up[0], -up[1], -up[2], 0, 0, 0, 0, 1] }
const linear = h => [1, 3, 5].map(i => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 })

/// The shapes of a part before they are put in their place: [{m, colour, finish, open}]. Only a wheel is more than one.
function shapesOf(q, who) {
  const one = (m, open = false) => [{ m, color: q.color, finish: q.finish, open }]
  switch (q.shape) {
    case 'box': return one(box(q.size, q.round))
    case 'sphere': return one(ball(q.size))
    case 'cylinder': case 'cone': return one(column(q.radius, q.radius2, q.height, { axis: q.axis ?? 'y' }))
    case 'capsule': return one(capsule(q.radius, q.radius2, q.height, { axis: q.axis ?? 'y' }))
    case 'torus': return one(ring(q.radius, q.tube, { axis: q.axis, arc: q.arc }))
    case 'tube': return one(tube(q.points, q.radius, { soft: q.soft, closed: q.closed }))
    // A turned wall that does not begin and end on the axis is open, so one sees it from inside too.
    case 'lathe': return one(turned(q.profile, { axis: q.axis, soft: q.soft }), q.profile[0][0] > 1e-3 || q.profile.at(-1)[0] > 1e-3)
    case 'sign': return board(q)
    case 'room': return room(q)
    case 'extrude': { const m = slab(q.outline, q.depth, q.axis, q.soft); if (!m) throw no(`${who}: the sides of "outline" cross each other, or it has no area. List the corners once around the edge, in order, without repeating the first one.`); return one(m) }
  }
  return wheel(q)
}
/// The same, with fewer sides when it is small and stands there many times.
function simple(q, who) {
  const all = shapesOf(q, who), n = (q.repeat?.count ?? 1) * ({ x: 2, z: 2, xz: 4 }[q.mirror] ?? 1); if (n < 6 || ['wheel', 'sign', 'room'].includes(q.shape)) return all
  const e = edges(...all.map(s => s.m)), big = Math.max(...e.max.map((v, j) => (v - e.min[j]) * q.scale[j])); return big < 0.5 && n * all.reduce((s, o) => s + o.m.i.length / 3, 0) > 600 ? simply(n < 20 ? 0.62 : 0.5, () => shapesOf(q, who)) : all
}
/// A board, and on its front (-z) one face for the writing. `double`: on its back too. Seen from the front, the left end of the writing is at +x.
function board(q) {
  const [w, h, d] = q.size, z = d / 2 + 0.002, face = (s) => ({ m: { p: [s * w / 2, h / 2, -s * z, -s * w / 2, h / 2, -s * z, -s * w / 2, -h / 2, -s * z, s * w / 2, -h / 2, -s * z], n: [0, 0, -s, 0, 0, -s, 0, 0, -s, 0, 0, -s], i: [0, 1, 2, 0, 2, 3], t: [0, 0, 1, 0, 1, 1, 0, 1] }, color: '#ffffff', finish: 'sign', open: false, sign: q })
  return [{ m: box([w, h, d], null), color: q.color, finish: 'satin', open: false }, face(1), ...q.double ? [face(-1)] : []]
}
/// Tyre, rim, hub, and what is between them. The axle goes from left to right.
function wheel({ radius: R, width: w, style, spokes, color, rim, finish }) {
  const thin = w < R * 0.3, t = thin ? w / 2 : Math.min(R * 0.32, w * 0.75), ri = R - t * 2 * (thin ? 1 : 0.5), out = [], add = (m, color, finish) => out.push({ m, color, finish, open: false }), h = w / 2, turnBy = (m, a) => place(m, around('x', a)), tyre = ['satin', 'metal'].includes(finish) ? 'matte' : finish
  add(thin ? ring(R - t, t, { axis: 'x' }) : turned([[ri, -h * 0.82], [R - t * 0.55, -h], [R - t * 0.12, -h * 0.9], [R, -h * 0.62], [R, h * 0.62], [R - t * 0.12, h * 0.9], [R - t * 0.55, h], [ri, h * 0.82]], { axis: 'x', closed: true }), color, tyre)
  const rr = thin ? R - t * 2 : ri, hub = Math.max(R * (style === 'alloy' ? 0.17 : 0.08), 0.012), wide = thin ? Math.max(w * 1.6, R * 0.2) : w * 0.8
  add(turned(thin ? [[rr + t * 0.5, -t * 0.75], [rr - t * 0.5, -t * 0.6], [rr - t * 0.5, t * 0.6], [rr + t * 0.5, t * 0.75]] : [[rr + 0.002, -h * 0.8], [rr + 0.002, h * 0.8], [rr - R * 0.05, h * 0.72], [rr - R * 0.05, -h * 0.72]], { axis: 'x', closed: true }), rim, 'metal')
  if (style === 'disc') add(turned([[0, -h * 0.45], [hub * 1.6, -h * 0.5], [hub * 2, -h * 0.25], [rr * 0.8, -h * 0.2], [rr, -h * 0.55], [rr, h * 0.55], [rr * 0.8, h * 0.2], [hub * 2, h * 0.25], [hub * 1.6, h * 0.5], [0, h * 0.45]], { axis: 'x' }), rim, 'metal')
  else { add(column(hub, hub, wide, { axis: 'x' }), rim, 'metal')
    if (style === 'alloy') for (let i = 0; i < spokes; i++) add(turnBy(place(box([w * 0.28, rr - hub * 0.5, R * 0.2], null), move(w * 0.2, (rr + hub * 0.5) / 2, 0)), 360 * i / spokes), rim, 'metal')
    // Each spoke leans to the side on which it holds the hub, as real ones do.
    else for (let i = 0; i < spokes; i++) { const s = i % 2 ? 1 : -1, a = [s * wide * 0.4, hub * 0.8, 0], b = [0, rr, 0], r = Math.max(0.0018, R * 0.006), m = turned([[r, -0.5], [r, 0.5]], { round: 4 }), l = Math.hypot(a[0], b[1] - a[1]); add(turnBy(place(m, times(move(a[0] / 2, (a[1] + b[1]) / 2, 0), times(along(a, b), grow(1, l, 1)))), 360 * i / spokes), '#c9ccd0', 'metal') } }
  return out
}
/// `t`: where the corners lie on the picture of a sign. In a mirror the writing must not be turned around.
function place(m, by) { const up = upright(by), back = m.t && by[0] * (by[5] * by[10] - by[6] * by[9]) - by[4] * (by[1] * by[10] - by[2] * by[9]) + by[8] * (by[1] * by[6] - by[2] * by[5]) < 0, p = new Array(m.p.length), n = new Array(m.n.length); for (let k = 0; k < p.length; k += 3) { const a = spot(by, m.p[k], m.p[k + 1], m.p[k + 2]), b = up(m.n[k], m.n[k + 1], m.n[k + 2]); for (let j = 0; j < 3; j++) { p[k + j] = a[j]; n[k + j] = b[j] } } return { p, n, i: m.i, ...(m.t && { t: back ? m.t.map((v, j) => j % 2 ? v : 1 - v) : m.t }) } }
/// How a part is turned and stretched, around its own middle, and where it goes. And the places of all its copies.
function places(q, mid) {
  const [x, y, z] = q.turn, turn = times(around('x', x), times(around('y', y), around('z', z))), base = q.from ? times(move(...q.from.map((v, j) => (v + q.to[j]) / 2 + q.at[j])), times(along(q.from, q.to), grow(...q.scale))) : times(move(...mid.map((v, j) => v + q.at[j])), times(turn, times(grow(...q.scale), move(...mid.map(v => -v))))), out = []
  for (let i = 0; i < (q.repeat?.count ?? 1); i++) { const r = q.repeat, by = !r ? base : r.step ? times(move(...r.step.map(v => v * i)), base) : times(move(...r.center), times(around(r.around, r.angle * i), times(move(...r.center.map(v => -v)), base))); for (const s of { x: [[1, 1], [-1, 1]], z: [[1, 1], [1, -1]], xz: [[1, 1], [-1, 1], [1, -1], [-1, -1]] }[q.mirror] ?? [[1, 1]]) out.push(s[0] > 0 && s[1] > 0 ? by : times(grow(s[0], 1, s[1]), by)) }
  return out
}

const TURNING = { steer: 1, pedals: 1, front_wheel: 1, back_wheel: 1 }, PLAIN = ['matte', 'satin', 'shiny', 'metal']
/// {glb, facts}. facts: {wide, high, size, triangles, parts, rider, life, why, notes, rooms, signs}. `recipe` comes from readRecipe. `pictures`: what was put on the signs, by their names.
export function build(recipe, pictures = {}) {
  const notes = [...recipe.notes], ridden = RIDDEN.includes(recipe.what), plan = PLAN[recipe.what], all = []; let triangles = 0
  for (const [n, q] of recipe.parts.entries()) {
    const who = `parts[${n}]${q.name ? ` ("${q.name}")` : ''}`, shapes = simple(q, who), mid = ['tube', 'lathe', 'extrude'].includes(q.shape) ? edges(...shapes.map(s => s.m)).mid : [0, 0, 0], spots = places(q, mid)
    triangles += shapes.reduce((s, o) => s + o.m.i.length / 3, 0) * spots.length; if (triangles > TRIANGLES * 1.5) throw no(`Up to ${who} there are already ${Math.round(triangles / 1000)} thousand triangles. At most ${TRIANGLES / 1000} thousand are possible, for phones draw it. Lower "repeat.count" or "spokes", or leave out round parts that are very small.`)
    for (const by of spots) { const made = shapes.map(s => ({ ...s, m: place(s.m, by) })); all.push({ who, q, by, made, box: edges(...made.map(s => s.m)) }) }
  }
  const whole = { min: [0, 1, 2].map(j => Math.min(...all.map(a => a.box.min[j]))), max: [0, 1, 2].map(j => Math.max(...all.map(a => a.box.max[j]))) }; let size = whole.max.map((v, j) => v - whole.min[j]); const long = Math.max(size[0], size[2]), k = recipe.length ? recipe.length / long : 1
  if (Math.max(...size) * k > LARGE) throw no(`The thing is ${round(Math.max(...size) * k, 1)} metres large. At most ${LARGE} are possible. All numbers are metres, not centimetres.`); if (long * k < SMALL || Math.max(...size) * k < SMALL) throw no(`The thing is only ${round(long * k, 3)} metres long. At least ${SMALL} are needed. All numbers are metres.`)
  if (Math.abs(k - 1) > 0.02) notes.push(`"length" made it ${round(k)} times as large as its parts.`)
  // ---- On the ground. What one rides has its zero in the middle between the wheels, for it turns and leans around that.
  const wheels = ridden ? all.filter(a => a.q.shape === 'wheel') : [], front = wheels.filter(a => a.box.mid[2] < 0), back = wheels.filter(a => a.box.mid[2] >= 0), /* What grows or stands on posts may begin in the ground, so that no gap shows on a slope. */ deep = ['tree', 'billboard'].includes(recipe.what) && whole.min[1] < 0 && whole.min[1] >= -1, shift = [0, deep ? 0 : -whole.min[1], 0]; if (!deep && Math.abs(whole.min[1]) > 0.02) notes.push(`The lowest point was at y = ${round(whole.min[1])}, so everything was moved ${whole.min[1] > 0 ? 'down' : 'up'} by ${round(Math.abs(whole.min[1]))} to stand on the ground.`)
  if (ridden) { if (!front.length || !back.length) notes.push(`A ${recipe.what} that is ridden needs two parts with "shape":"wheel": one in front at z = -${plan.axle}, one at the back at z = ${plan.axle}. Only then do they turn.`); else { const z = (front[0].box.mid[2] + back[0].box.mid[2]) / 2; if (Math.abs(z) > 0.01) { shift[2] = -z; notes.push(`The middle between the wheels was at z = ${round(z)}, so everything was moved by ${round(-z)}.`) } } }
  const zero = zeroOf(recipe, all); if (zero) { shift[0] = -zero[0]; shift[2] = -zero[1] }
  const fit = times(grow(k, k, k), move(...shift)); if (k !== 1 || shift.some(v => Math.abs(v) > 1e-6)) for (const a of all) { for (const s of a.made) s.m = place(s.m, fit); a.box = edges(...a.made.map(s => s.m)) } size = size.map(v => v * k)
  // ---- Parts in the air: a box around each, and who touches whom. What stands on the ground holds all that touches it.
  const near = 0.012 + Math.max(...size) * 0.004, held = new Set(all.filter(a => a.box.min[1] < near)), open = [...held]; while (open.length) { const a = open.pop(); for (const b of all) if (!held.has(b) && [0, 1, 2].every(j => a.box.min[j] - near < b.box.max[j] && b.box.min[j] - near < a.box.max[j])) { held.add(b); open.push(b) } }
  const loose = [...new Set(all.filter(a => !held.has(a)).map(a => a.who))]; if (loose.length) notes.push(`In the air, touching nothing: ${loose.slice(0, 8).join(', ')}${loose.length > 8 ? ` and ${loose.length - 8} more` : ''}. Move them until they touch the rest, unless that is what you want.`)
  const alive = lifeOf(recipe, all, { back: p => p.map((v, j) => v / k - shift[j]), k, size }), could = alive ? null : hint(recipe, all); if (alive) notes.push(...alive.notes); if (could) notes.push(could); if ((recipe.pet || recipe.hunts) && !LIVING.includes(recipe.what)) notes.push(`"pet" and "hunts" are only for what lives: "what" dog, cow, animal or bird. They were not used.`)
  /* A page that does not know `life` takes this as the sign that the file is made to measure. */ const life = alive?.life ?? null, rider = ridden ? sit(recipe.what, all, notes) : life?.is === 'drive' ? { seat: Math.min(Math.max(round(life.seat[1] - 0.095, 3), 0.3), 1.6), hands: null, feet: null } : null
  // ---- Joined: for each thing that moves, one mesh for each kind of surface.
  const groups = new Map(), skins = new Map(); let count = 0
  // A leg, a wing or a tail has one surface, that of its largest part: many of them move at the same time, and each surface is drawn by itself.
  for (const t of alive?.tree ?? []) if (t.extras.bone && t.extras.bone !== 'head') { const l = all.filter(a => alive.of(a) === t.name), big = a => a.box.max.reduce((n, v, j) => n * (v - a.box.min[j]), 1); skins.set(t.name, l.reduce((p, q) => (big(q) > big(p) ? q : p)).q.finish) }
  for (const a of all) { const name = ridden ? (a.q.moves in TURNING ? a.q.moves : null) ?? (front.includes(a) ? 'front_wheel' : back.includes(a) ? 'back_wheel' : 'body') : alive ? alive.of(a) : 'body', g = groups.get(name) ?? groups.set(name, { looks: new Map(), box: [] }).get(name); g.box.push(a)
    for (const s of a.made) { const [key, more] = surface({ ...s, lit: shines(s, a, recipe.what), finish: skins.has(name) && PLAIN.includes(s.finish) && PLAIN.includes(skins.get(name)) ? skins.get(name) : s.finish }, pictures, k), to = g.looks.get(key) ?? g.looks.set(key, { ...more, p: [], n: [], c: [], i: [] }).get(key), at = to.p.length / 3, c = [...linear(s.color), s.finish === 'glass' ? 0.38 : 1]; for (const v of s.m.p) to.p.push(v); for (const v of s.m.n) to.n.push(v); if (s.m.t) for (const v of s.m.t) to.t.push(v); for (let j = 0; j < s.m.p.length / 3; j++) to.c.push(...c); count += join(to, s.m, at) } }
  if (count > TRIANGLES) throw no(`The thing has ${Math.round(count / 1000)} thousand triangles. At most ${TRIANGLES / 1000} thousand are possible, for phones draw it. Lower "repeat.count" or "spokes", or leave out round parts that are very small.`)
  const facts = { wide: round(Math.max(size[0], size[2]), 3), high: round(Math.max(size[1], SMALL), 3), size: size.map(v => round(v)), triangles: count, parts: all.length, rider, life, ...(alive && !life && { why: alive.why }), ...(alive?.wings && life.way === 'walks' && { wings: true }), notes, ...about(all, recipe, k, pictures) }
  return { glb: writeGlb(alive ? living(groups, alive) : nodesOf(groups, plan), recipe.name), facts }
}
/// The mesh to which a piece belongs: one for each kind of surface, and one for each sign. {the key, how it looks}.
function surface(s, pictures, k) {
  if (!s.sign) return [`${s.finish} ${s.open} ${s.lit ?? ''}`, { finish: s.finish, open: s.open, lit: s.lit ?? null }]
  const q = s.sign, r = v => round(v * k, 3); q.key ??= `sign ${++signs}`; return [q.key, { finish: 'sign', open: false, t: [], sign: { name: q.name, wide: r(q.size[0]), high: r(q.size[1]), color: q.color, border: q.border, align: q.align, lines: q.lines, art: q.art, picture: q.picture, lit: q.lit }, image: q.picture && Object.hasOwn(pictures, q.name) ? pictures[q.name] : null }]
}
let signs = 0
/// Rooms that one can walk into, as [floor, ceiling] in metres from the ground, the lowest first. And the signs that have a place for a picture; `drawn`: something was drawn there, so it waits for nothing.
function about(all, recipe, k, pictures) {
  const rooms = all.filter(a => a.q.shape === 'room').map(a => [round(a.box.min[1]), round(a.box.min[1] + a.q.size[1] * a.q.scale[1] * k)]).sort((a, b) => a[0] - b[0]).filter((r, i, l) => !i || r[0] - l[i - 1][0] > 0.5), named = new Map(); for (const q of recipe.parts) if (q.shape === 'sign' && q.picture && !named.has(q.name)) named.set(q.name, { name: q.name, wide: round(q.size[0] * k), high: round(q.size[1] * k), has: Object.hasOwn(pictures, q.name), ...(q.art?.length && { drawn: true }) })
  return { ...(rooms.length && { rooms }), ...(named.size && { signs: [...named.values()] }) }
}
/// The corners of a shape, each triangle turned to the side to which it looks, and without those that have no area. Gives back how many.
function join(to, { p, n, i }, at) {
  let k = 0; for (let t = 0; t < i.length; t += 3) { const [a, b, c] = [i[t] * 3, i[t + 1] * 3, i[t + 2] * 3], u = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]], v = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]], x = u[1] * v[2] - u[2] * v[1], y = u[2] * v[0] - u[0] * v[2], z = u[0] * v[1] - u[1] * v[0]; if (x * x + y * y + z * z < 1e-18) continue
    const same = x * (n[a] + n[b] + n[c]) + y * (n[a + 1] + n[b + 1] + n[c + 1]) + z * (n[a + 2] + n[b + 2] + n[c + 2]) >= 0; to.i.push(at + i[t], at + i[same ? t + 1 : t + 2], at + i[same ? t + 2 : t + 1]); k++ } return k
}
/// The nodes of the file. What steers hangs in the head of the fork, which lies back; the front wheel hangs in that.
function nodesOf(groups, plan) {
  const nodes = [{ name: 'thing', children: [] }], meshes = (name, off = [0, 0, 0]) => [...groups.get(name).looks.values()].filter(m => m.i.length).map(m => ({ ...m, p: m.p.map((v, j) => v - off[j % 3]) })), add = (to, n) => { nodes.push(n); (nodes[to].children ??= []).push(nodes.length - 1); return nodes.length - 1 }
  if (groups.has('body')) add(0, { name: 'body', meshes: meshes('body') })
  const turning = (to, name, turns) => { const mid = name === 'pedals' ? [0, ...plan.pedals ?? [0.3, 0]] : edges(...groups.get(name).box.filter(a => a.q.shape === 'wheel').flatMap(a => a.made.map(s => s.m))).mid, at = mid.every(v => Math.abs(v) < 1e8) ? mid : [0, plan.wheel, name === 'front_wheel' ? -plan.axle : plan.axle]; at[0] = 0; add(to, { name, translation: at, extras: { turns }, meshes: meshes(name, at) }) }
  if (groups.has('back_wheel')) turning(0, 'back_wheel', 'roll'); if (groups.has('pedals')) turning(0, 'pedals', 'pedals')
  if (groups.has('steer') || groups.has('front_wheel')) { const [y, z, lie] = plan.head, s = Math.sin(lie / 2), c = Math.cos(lie / 2), head = add(0, { name: 'head', translation: [0, y, z], rotation: [s, 0, 0, c] }), bar = add(head, { name: 'steer', extras: { turns: 'steer' } }), away = add(bar, { name: 'fork', rotation: [-s, 0, 0, c], translation: [0, -(y * Math.cos(lie) + z * Math.sin(lie)), y * Math.sin(lie) - z * Math.cos(lie)], ...(groups.has('steer') && { meshes: meshes('steer') }) }); if (groups.has('front_wheel')) turning(away, 'front_wheel', 'roll') }
  return nodes
}
/// The nodes of something that drives, lives or is held: what stays still, and what moves as life.mjs says. What it can do stands on the first one.
function living(groups, { life, tree }) {
  const nodes = [{ name: 'thing', children: [], ...(life && { extras: { life } }) }], meshes = (name, off) => [...groups.get(name)?.looks.values() ?? []].filter(m => m.i.length).map(m => ({ ...m, p: m.p.map((v, j) => v - off[j % 3]) })), add = (to, n) => { nodes.push(n); (nodes[to].children ??= []).push(nodes.length - 1); return nodes.length - 1 }
  add(0, { name: 'body', meshes: meshes('body', [0, 0, 0]) })
  const hang = (to, t, from) => {
    const spot = t.at.map((v, j) => v - from[j]), at = spot.some(v => Math.abs(v) > 1e-9) ? { translation: spot } : {}
    // What the hands hold lies back. It turns in a node that lies as it does, and its corners are turned back by as much.
    if (t.lies !== undefined) { const s = Math.sin(t.lies / 2), c = Math.cos(t.lies / 2), turns = add(add(to, { name: 'helm', ...at, rotation: [s, 0, 0, c] }), { name: 'turns', extras: t.extras }); return void add(turns, { name: 'steering_wheel', rotation: [-s, 0, 0, c], meshes: meshes(t.of, t.at) }) }
    const n = add(to, { name: t.name, ...at, extras: t.extras, ...(t.of && { meshes: meshes(t.of, t.at) }) }); for (const q of t.kids ?? []) hang(n, q, t.at)
  }
  for (const t of tree) hang(0, t, [0, 0, 0]); return nodes
}
const FLAT = /\b(windows?|panes?|glazing|doors?|sky ?light)\b/
/// What shines in the dark: lamps, the walls inside of a room, and the glass of a house. Glass on a counter or a jar is no window.
function shines(s, { q, box: b }, what) { if (s.lit) return s.lit; if (s.finish === 'glow') return 'lamp'; if (s.finish !== 'glass' || !['house', 'shop', 'stall'].includes(what)) return null; const [w, h, d] = b.max.map((v, j) => v - b.min[j]); return FLAT.test(q.name.toLowerCase()) || (['box', 'extrude'].includes(q.shape) && Math.min(w, d) < 0.07 && h > 0.45 && Math.max(w, d) > 0.35 && b.max[1] > 1.5) ? 'pane' : null }
/// So deep one sits in a seat. And how high the seat is where the hips are, for a saddle goes up behind them.
const SINK = 0.045, topOf = (parts, z) => { let here = -1, all = -1; for (const a of parts) for (const { m } of a.made) for (let k = 0; k < m.p.length; k += 3) { all = Math.max(all, m.p[k + 1]); if (Math.abs(m.p[k + 2] - z) < 0.06) here = Math.max(here, m.p[k + 1]) } return here > 0 ? here : all }
/// How somebody sits on it: on the part with the name "seat", hands on "grip", feet on "footrest" or on the pedals.
function sit(what, all, notes) {
  const plan = PLAN[what], called = re => all.filter(a => re.test(a.q.name)), right = l => l.filter(a => a.box.mid[0] > 0.02)[0], seat = called(/seat|saddle/i).filter(a => !/post|tube|stay/i.test(a.q.name)), grip = right(called(/grip/i)), rest = what === 'motorbike' ? right(called(/foot ?_?(rest|peg|board)/i)) ?? called(/(foot|floor) ?_?board/i)[0] : null, r = { seat: plan.seat, hands: null, feet: null }
  if (seat.length) { r.seat = round(topOf(seat, plan.hips) - SINK, 3); const lo = Math.min(...seat.map(a => a.box.min[2])), hi = Math.max(...seat.map(a => a.box.max[2])); if (plan.hips < lo - 0.03 || plan.hips > hi + 0.03) notes.push(`The rider sits at z = ${plan.hips}, but the seat is from z = ${round(lo)} to ${round(hi)}. Move the seat.`); if (r.seat < 0.45 || r.seat > 1.3) { notes.push(`The seat is at y = ${r.seat}. It should be near ${plan.seat}.`); r.seat = Math.min(Math.max(r.seat, 0.45), 1.3) } } else notes.push(`No part has the name "seat", so the rider sits at y = ${plan.seat}, z = ${plan.hips}.`)
  if (grip) { const [x, y, z] = grip.box.mid; if (x > 0.1 && x < 0.6 && y > 0.5 && y < 1.6 && z > -0.9 && z < 0.2) { r.hands = [x, y, z].map(v => round(v, 3)); const d = Math.hypot(y - (r.seat + 0.5), z - plan.hips + 0.15, x - 0.18); if (d > 0.62) notes.push(`The hands of the rider do not reach the grips at [${r.hands.join(', ')}]. Put them near [${plan.hands.join(', ')}].`) } else notes.push(`The right grip is at [${[x, y, z].map(v => round(v)).join(', ')}]. It should be near [${plan.hands.join(', ')}].`) } else notes.push(`No part has the name "grip", so the hands are near [${plan.hands.join(', ')}]. Put the ends of the handlebar there.`)
  if (rest) { const x = Math.max(Math.abs(rest.box.mid[0]), 0.12), y = rest.box.max[1], z = Math.min(Math.max(plan.feet[2], rest.box.min[2] + 0.05), rest.box.max[2]); if (y > 0.1 && y < 0.7) r.feet = [x, y, z].map(v => round(v, 3)) }
  const tread = all.filter(a => a.q.moves === 'pedals'); if (plan.pedals) { if (!tread.length) notes.push(`No part has "moves":"pedals". The feet go around [0, ${plan.pedals.join(', ')}] with arms of 0.165.`); else { const m = edges(...tread.flatMap(a => a.made.map(s => s.m))).mid; if (Math.hypot(m[1] - plan.pedals[0], m[2] - plan.pedals[1]) > 0.04) notes.push(`The pedals have their middle at y = ${round(m[1])}, z = ${round(m[2])}, but the feet go around y = ${plan.pedals[0]}, z = ${plan.pedals[1]}. Move them there.`) } }
  if (!all.some(a => a.q.moves === 'steer')) notes.push('Nothing has "moves":"steer". Give it to the fork, the handlebar and the grips, so that they turn with the front wheel.')
  return r
}

/// A file made elsewhere: checked, turned with its front to -z, as long as it was said, and standing on the ground. What the game does not need is left out.
export function adopt(bytes, { name, what, length, front = '+z' }) {
  const { json, bin, draws, triangles } = readGlb(bytes); if (json.nodes.some(n => n.skin !== undefined)) throw no('This file has a skeleton (a skin). Apply the pose, and export it as a plain mesh without armature.', 422)
  const turn = { '-z': 0, '+z': 180, '+x': 90, '-x': -90 }[front], b = boxOf(draws), by = around('y', turn), ends = [0, 1].flatMap(i => [0, 1].map(j => spot(by, [b.min, b.max][i][0], 0, [b.min, b.max][j][2]))), x = ends.map(e => e[0]), z = ends.map(e => e[2]), size = [Math.max(...x) - Math.min(...x), b.size[1], Math.max(...z) - Math.min(...z)], long = Math.max(size[0], size[2]), k = length ? length / long : 1, ridden = RIDDEN.includes(what), /* Nothing says where the wheels, seats and legs of a file are. */ still = DRIVEN.includes(what) ? 'be driven' : LIVING.includes(what) ? 'live' : what === 'gun' ? 'be held' : null, notes = what === 'bus' ? ['Nothing in a finished file says where its wheels and seats are. So it is driven like any bus of its size: its wheels do not turn, and the driver may sit in a wrong place. Built with make_asset it is driven with its own seats and wheels.'] : still ? [`A finished file only stands there: nothing in it says where its ${still === 'live' ? 'legs and its head' : still === 'be held' ? 'grip' : 'wheels and seats'} are. To let it ${still}, build it with make_asset.`] : []
  if (!(long > 0) || !Number.isFinite(long)) throw no('There is nothing to see in this file.', 422); if (Math.max(...size) * k > LARGE || long * k < SMALL) throw no(`The thing in this file is ${round(long * k, 3)} metres long and ${round(size[1] * k, 3)} high. It must be from ${SMALL} to ${LARGE}. Say "length" in metres when you ask for the address.`, 422)
  const keep = (o, ...ks) => Object.fromEntries(ks.filter(q => o[q] !== undefined).map(q => [q, o[q]])), nodes = json.nodes.map(n => ({ ...keep(n, 'children', 'translation', 'rotation', 'scale', 'matrix', 'mesh'), ...(typeof n.name === 'string' && { name: n.name.slice(0, 60) }), ...(['roll', 'steer', 'pedals', 'helm'].includes(n.extras?.turns) && { extras: { turns: n.extras.turns } }) })), a = turn / 2 * Math.PI / 180
  nodes.push({ name: 'thing', children: json.scenes[json.scene ?? 0].nodes, rotation: [0, Math.sin(a), 0, Math.cos(a)], scale: [k, k, k], translation: [-(Math.max(...x) + Math.min(...x)) / 2 * k, -b.min[1] * k, -(Math.max(...z) + Math.min(...z)) / 2 * k] })
  const file = { asset: { version: '2.0', generator: 'Real Earth' }, scene: 0, scenes: [{ name, nodes: [nodes.length - 1] }], nodes, meshes: json.meshes.map(m => ({ primitives: m.primitives.map(q => keep(q, 'attributes', 'indices', 'material', 'mode')) })), ...(json.materials && { materials: json.materials.map(({ extras: _, ...m }) => m) }), ...keep(json, 'textures', 'samplers', 'images', 'accessors', 'bufferViews', 'buffers', 'extensionsUsed', 'extensionsRequired') }
  size.forEach((v, i) => { size[i] = v * k }); return { glb: pack(file, bin), facts: { wide: round(Math.max(size[0], size[2]), 3), high: round(Math.max(size[1], SMALL), 3), size: size.map(v => round(v)), triangles, parts: draws.length, life: null, rider: what === 'bus' ? { seat: 1.555, hands: null, feet: null } : ridden ? { seat: seatOf(draws, times(nodesMatrix(nodes.at(-1)), IDENTITY), PLAN[what]), hands: null, feet: null } : null, notes } }
}
const nodesMatrix = n => { const a = Math.atan2(n.rotation[1], n.rotation[3]) * 2, c = Math.cos(a) * n.scale[0], s = Math.sin(a) * n.scale[0]; return [c, 0, -s, 0, 0, n.scale[1], 0, 0, s, 0, c, 0, ...n.translation, 1] }
/// How high one sits on a file without names: the highest face under the hips.
function seatOf(draws, m, plan) { let best = -1; for (const d of draws) for (let t = 0; t < d.i.length; t += 3) { const [a, b, c] = [0, 1, 2].map(j => { const k = d.i[t + j] * 3; return spot(m, d.p[k], d.p[k + 1], d.p[k + 2]) }), w = (q, r, s) => (r[0] - q[0]) * (s[2] - q[2]) - (s[0] - q[0]) * (r[2] - q[2]), p = [0, 0, plan.hips], u = w(a, b, p), v = w(b, c, p), o = w(c, a, p), all = u + v + o; if (Math.abs(all) < 1e-12 || Math.min(u / all, v / all, o / all) < 0) continue; best = Math.max(best, (v * a[1] + o * b[1] + u * c[1]) / all) } return best < 0 ? plan.seat : round(Math.min(Math.max(best - SINK, 0.45), 1.3), 3) }
export { edges, join, linear, place, places, shapesOf, sides, surface }
