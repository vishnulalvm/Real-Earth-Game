// What a thing can do in the game, worked out from its parts: where its wheels and seats are, its legs and its head, or the grip of what one holds. The form is in src/assets/life.ts, and in contract.txt under LIFE.
// The AI only says how a thing looks. What is missing gets a usual place, and a note says what to add: a whole part, in the numbers of the AI, so that it can be sent as it is.

import { AIR } from '../../src/assets/life.ts'

/// What flies, and everything that somebody drives.
export const FLYING = Object.keys(AIR), DRIVEN = ['car', 'auto', 'truck', 'van', 'bus', 'boat', ...FLYING], LIVING = ['dog', 'cow', 'animal', 'bird']
/// The smallest box around some shapes.
export const edges = (...ms) => { const min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9]; for (const m of ms) for (let k = 0; k < m.p.length; k++) { min[k % 3] = Math.min(min[k % 3], m.p[k]); max[k % 3] = Math.max(max[k % 3], m.p[k]) } return { min, max, mid: min.map((v, j) => (v + max[j]) / 2) } }
const r3 = v => Math.round(v * 1000) / 1000 || 0, r2 = v => Math.round(v * 100) / 100 || 0, clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi), mean = l => l.reduce((s, v) => s + v, 0) / l.length
const around = l => edges(...l.flatMap(a => a.made.map(s => s.m))), wideOf = (a, j) => a.box.max[j] - a.box.min[j], say = o => JSON.stringify(o)
/// "frontLeg_2" and "Front leg 2" are the same word.
const plain = name => name.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().replace(/[’']s?\b/g, '').replace(/[_\-.]+/g, ' ').replace(/([a-z])(\d)/g, '$1 $2').replace(/\s+/g, ' ').trim(), called = a => (a.called ??= plain(a.q.name))
const names = l => [...new Set(l.map(a => a.q.name ? `"${a.q.name}"` : a.who))].slice(0, 4).join(', ')
/// The names of parts that have no weight: they neither stop at a wall nor say how large a thing is.
const THIN = /\b(mirrors?|antennas?|aerials?|flags?|wipers?|oars?|paddles?|masts?|sails?|ropes?|poles?)\b/
const bigOf = all => { const l = all.filter(a => !THIN.test(called(a))), e = around(l.length ? l : all), long = Math.max(...e.max.map((v, j) => v - e.min[j])), big = l.filter(a => Math.max(wideOf(a, 0), wideOf(a, 1), wideOf(a, 2)) > long * 0.12); return around(big.length ? big : all) }

/// Heights of all faces over and under a spot: where the feet stand, and where the head would hit the roof.
function faces(parts, x, z) {
  const out = []; for (const a of parts) if (x >= a.box.min[0] && x <= a.box.max[0] && z >= a.box.min[2] && z <= a.box.max[2]) for (const { m: { p, i } } of a.made) for (let t = 0; t < i.length; t += 3) {
    const [a1, b1, c1] = [i[t] * 3, i[t + 1] * 3, i[t + 2] * 3], w = (q, r) => (p[r] - p[q]) * (z - p[q + 2]) - (x - p[q]) * (p[r + 2] - p[q + 2]), u = w(a1, b1), v = w(b1, c1), o = w(c1, a1), all = u + v + o; if (Math.abs(all) < 1e-12 || Math.min(u / all, v / all, o / all) < 0) continue; out.push((v * p[a1 + 1] + o * p[b1 + 1] + u * p[c1 + 1]) / all) }
  return out
}

// ---- What can be driven
/// What is usual: [wide, high, long]; radius and width of a wheel, and its style; the axles as shares of the length from the middle; the driver: to the right as a share of the width, the top of the seat as a share of the height, and how far behind the front axle as a share of the way between the axles; how the steering wheel lies back, and its radius.
const USUAL = {
  car: { size: [1.7, 1.5, 4], wheel: [0.3, 0.19, 'alloy'], axles: [-0.31, 0.31], sits: [0.215, 0.33, 0.53], lies: 1.05, round: 0.18 },
  van: { size: [1.75, 2, 4.5], wheel: [0.32, 0.2, 'disc'], axles: [-0.3, 0.3], sits: [0.22, 0.43, 0.2], lies: 0.8, round: 0.19 },
  truck: { size: [2.3, 2.9, 7], wheel: [0.48, 0.28, 'disc'], axles: [-0.33, 0.26], sits: [0.25, 0.53, -0.02], lies: 0.6, round: 0.22 },
  bus: { size: [2.5, 3.1, 10.8], wheel: [0.5, 0.27, 'disc'], axles: [-0.27, 0.27], sits: [0.31, 0.516, -0.122], lies: 0.5, round: 0.23 },
  auto: { size: [1.3, 1.75, 2.65], wheel: [0.2, 0.1, 'disc'], axles: [-0.36, 0.28], sits: [0, 0.35, 0.38], lies: 0.45, round: 0.3 },
  boat: { size: [1.7, 1.1, 5], wheel: [0, 0, ''], axles: [-0.3, 0.3], sits: [0, 0.6, 0.85], lies: 0.9, round: 0.17 },
  /* of what flies without rotor, wings and balloon */
  helicopter: { size: [1.6, 2, 6.5], wheel: [0, 0, ''], axles: [-0.3, 0.3], sits: [0.2, 0.42, -0.24], lies: 0.35, round: 0.1 },
  balloon: { size: [1.5, 1.15, 1.5], wheel: [0, 0, ''], axles: [-0.3, 0.3], sits: [0, 0.5, 0.2], lies: 0.9, round: 0.14 },
  glider: { size: [1, 1.5, 4], wheel: [0, 0, ''], axles: [-0.3, 0.3], sits: [0, 0.4, -0.05], lies: 0.35, round: 0.1 },
}
const ROUND = /\b(wheels?|tyres?|tires?)\b/, NONE = /\b(steer\w*|spare|arch\w*|wells?|guards?|covers?|box|house|housing|chock)\b/, ON_WHEEL = /\b(hubs?|covers?|rims?|nuts?|bolts?|spokes?|hub ?caps?|wheel ?caps?|tyres?|tires?|brake discs?|axle caps?)\b/
/// The axles from the front to the back: [{z, y, r, x, wheels, more}]. `wheels` roll on the road, `more` is what turns with them.
function axlesOf(all) {
  const steers = a => a.q.moves === 'steer' || a.q.moves === 'still', round = a => { const [w, h, d] = [0, 1, 2].map(j => wideOf(a, j)); return Math.abs(h - d) < 0.12 * h && w < h * 1.3 }, low = a => a.box.min[1] - ground < 0.5 * wideOf(a, 1), ground = Math.min(...all.map(a => a.box.min[1]))
  let wheels = all.filter(a => !steers(a) && !NONE.test(called(a)) && low(a) && (a.q.shape === 'wheel' || (['cylinder', 'lathe', 'torus'].includes(a.q.shape) && ROUND.test(called(a)) && round(a)))); if (!wheels.length) wheels = all.filter(a => (a.q.moves ?? '').endsWith('_wheel') && round(a) && low(a))
  const axles = []; for (const a of [...wheels].sort((p, q) => p.box.mid[2] - q.box.mid[2])) { const r = wideOf(a, 1) / 2, at = axles.at(-1); if (at && Math.abs(a.box.mid[2] - at.z) < Math.max(r, at.r) * 0.7) { at.wheels.push(a); if (r > at.r) { at.r = r; at.z = a.box.mid[2] } } else axles.push({ z: a.box.mid[2], r, wheels: [a], more: [] }) }
  for (const o of axles) { o.y = Math.max(...o.wheels.map(a => a.box.mid[1])); o.x = Math.max(...o.wheels.map(a => Math.abs(a.box.mid[0]))) } if (!axles.length) return axles
  const taken = new Set(wheels); for (const a of all) { if (taken.has(a) || steers(a)) continue; const far = o => Math.hypot(a.box.mid[2] - o.z, a.box.mid[1] - o.y), near = l => l.reduce((p, q) => (far(q) < far(p) ? q : p))
    if (a.q.moves === 'front_wheel') axles[0].more.push(a); else if (a.q.moves === 'back_wheel') near(axles.length > 1 ? axles.slice(1) : axles).more.push(a)
    else if (ON_WHEEL.test(called(a)) && !/\b(steer\w*|spare|arch\w*|guards?|wells?)\b/.test(called(a))) { const o = near(axles); if (far(o) < o.r * 0.5 && Math.max(wideOf(a, 1), wideOf(a, 2)) < o.r * 2.1 && o.wheels.some(w => Math.abs(w.box.mid[0] - a.box.mid[0]) < wideOf(w, 0) + 0.12)) o.more.push(a) } }
  return axles
}
const middleOf = axles => (axles[0].z + mean(axles.slice(1).map(o => o.z))) / 2

const SEAT = /\b(seats?|bench(es)?|stools?|chairs?)( (cushion|row|left|right|front|rear|back row|middle|driver|passenger|co driver|[a-d]|\d+))*$/, FIRST = /\b(driver|pilot|captain|skipper|helmsman|rider)\b/
/// How one sits on a part: the top of the cushion, its middle, how broad it is, and where one looks. `t` goes to the back of the seat, `s` along it.
function cushion(a) {
  const [w, , d] = [0, 1, 2].map(j => wideOf(a, j)), b = a.by, l = a.q.from ? 0 : Math.hypot(b[8], b[10]); let to = l > 1e-6 ? Math.round(Math.atan2(b[8], b[10]) / (Math.PI / 2)) : 0
  // A long bench that stands along the side: one looks inwards. `to`: quarters of a turn to the left.
  const aside = d > w * 1.6 && d > 0.85 && Math.abs(a.box.mid[0]) > w * 0.6; if (aside) to = a.box.mid[0] > 0 ? 1 : -1; to = ((to + 1) % 4 + 4) % 4 - 1
  const [fx, fz] = [[-1, 0, 1, 0][to + 1] * -1, [0, -1, 0, 1][to + 1]], spots = a.made.flatMap(({ m: { p } }) => Array.from({ length: p.length / 3 }, (_, k) => [-(p[k * 3] * fx + p[k * 3 + 2] * fz), p[k * 3] * -fz + p[k * 3 + 2] * fx, p[k * 3 + 1]])), lo = Math.min(...spots.map(p => p[0])), hi = Math.max(...spots.map(p => p[0]))
  const y = Math.max(...spots.filter(p => p[0] <= lo + (hi - lo) * 0.55).map(p => p[2])), top = spots.filter(p => p[2] > y - 0.07 && p[2] < y + 0.03), back = Math.max(...top.map(p => p[0])), s = [Math.min(...spots.map(p => p[1])), Math.max(...spots.map(p => p[1]))], t = Math.max(back - 0.15, lo + 0.08), wide = s[1] - s[0]
  return { a, y, deep: back - lo, wide, turn: to === 0 ? 0 : to === 2 ? Math.PI : -to * Math.PI / 2, high: wideOf(a, 1), at: u => { const q = (s[0] + s[1]) / 2 + u; return [-t * fx - q * fz, y + 0.05, -t * fz + q * fx] } }
}
/// How many people a bench takes at 0.45 m each, for the shoulders of the outer ones may reach over its ends, and where they sit along it.
function places(c) { const n = clamp(Math.floor((c.wide + 0.165) / 0.45), 1, 7), step = Math.min(0.46, c.wide / n); return Array.from({ length: n }, (_, i) => c.at((i - (n - 1) / 2) * step)) }

/// Everything that somebody needs who wants to drive it. {life, tree, of, why, notes}.
function drive(what, all, { back, k }) {
  const u = USUAL[what], notes = [], boat = what === 'boat', sky = FLYING.includes(what), free = boat || sky, axles = free ? [] : axlesOf(all), body = bigOf(all), size = [0, 1, 2].map(j => body.max[j] - body.min[j]), rolls = new Set(axles.flatMap(o => [...o.wheels, ...o.more])), rest = all.filter(a => !rolls.has(a)), own = v => r2(v / k), at = p => back(p).map(r2), ground = Math.min(...all.map(a => a.box.min[1])), /* Where the AI has its ground: what hangs in the air because its wheels are missing stays as high as it is. */ road = Math.min(back([0, ground, 0])[1], 0)
  const none = why => ({ life: null, tree: [], of: () => 'body', why, notes: [why] })
  // ---- Large enough for people?
  if (!sky && size[2] < u.size[2] * 0.4) return none(`It is only ${r2(size[2])} m long from front to back, so nobody fits in. A real ${what} is about ${u.size[2]} m long: say "length":${u.size[2]}${size[0] > size[2] * 1.3 ? ', and turn it: its front has to look to -z' : ''}.`)
  const giant = !sky && size[2] > u.size[2] * 2.6; if (giant) notes.push(`It is ${r2(size[2])} m long. A real ${what} has about ${u.size[2]} m: say "length":${u.size[2]}, unless the player wants such a large one.`)
  const wheel = (name, z, o) => { const R = own(o?.r ?? Math.min(u.wheel[0], size[1] * 0.25)), W = own(o ? wideOf(o.wheels[0], 0) : u.wheel[1]), x = own(o && o.x > 0.2 * size[0] ? o.x : size[0] / 2 - u.wheel[1] * 0.6), one = what === 'auto' && name === 'front wheel'; return say({ name, shape: 'wheel', style: u.wheel[2], radius: R, width: W, at: [one ? r2(at([0, 0, 0])[0]) : x, r2(road + R), at([0, 0, z])[2]], ...(!one && { mirror: 'x' }) }) }, mid = body.mid[2]
  if (!free && !axles.length) return none(`It has no wheels, so it cannot be driven. Add ${wheel('front wheel', mid + u.axles[0] * size[2])} and ${wheel('back wheel', mid + u.axles[1] * size[2])}.`)
  // ---- The wheels
  let front = axles[0]?.z ?? 0, rear = axles.length > 1 ? mean(axles.slice(1).map(o => o.z)) : 0
  if (axles.length === 1) { const o = axles[0], less = o.z < mid, z = less ? mid + Math.max(mid - o.z, size[2] * 0.2) : mid - Math.max(o.z - mid, size[2] * 0.2); notes.push(`The ${less ? 'back' : 'front'} wheels are missing: add ${wheel(less ? 'back wheel' : 'front wheel', z, o)}.`); if (less) rear = z; else { rear = o.z; front = z } }
  axles.forEach((o, i) => { const xs = o.wheels.map(a => a.box.mid[0]), which = i ? 'back' : 'front'; if (o.x > size[0] * 0.15 && (Math.min(...xs) > 0 || Math.max(...xs) < 0)) notes.push(`The ${which} wheel stands only at the ${xs[0] > 0 ? 'right' : 'left'}: give ${names(o.wheels)} "mirror":"x".`) })
  if (axles.length) { const hang = Math.min(...axles.flatMap(o => o.wheels.map(a => a.box.min[1]))) - ground; if (hang > 0.03) { const low = all.reduce((p, q) => (q.box.min[1] < p.box.min[1] ? q : p)); notes.push(`The wheels end ${own(hang)} over the ground, for ${names([low])} reaches lower. Move that part up by ${own(hang)}, or the wheels down.`) } }
  const base = free ? Math.max(size[2] * 0.6, 0.5) : rear - front, zero = free ? mid : (front + rear) / 2
  // ---- The driver
  const cushions = rest.filter(a => a.q.moves === null && SEAT.test(called(a)) && Math.min(wideOf(a, 0), wideOf(a, 2)) > 0.18).map(cushion).filter(c => c.deep > 0.17 && c.wide > 0.25).sort((p, q) => p.high - q.high), first = cushions.filter(c => FIRST.test(called(c.a))), others = cushions.filter(c => !first.includes(c))
  const steering = rest.filter(a => a.q.moves === 'steer' || (a.q.moves === null && /\b(steering ?wheel|handle ?bars?)\b/.test(called(a)))), single = axles[0]?.x < 0.15 * size[0], /* The mudguard and the fork of a front wheel turn with that wheel, not with what the hands hold. */ fork = axles[0] ? steering.filter(a => Math.abs(a.box.mid[2] - front) < axles[0].r * 1.3 && a.box.min[1] < axles[0].y + axles[0].r * 1.25 && (single || Math.abs(a.box.mid[0]) > axles[0].x * 0.6) && !/bars?\b|grip|steering/.test(called(a))) : [], helmed = steering.filter(a => !fork.includes(a))
  let hips, seat = first[0] ?? null
  if (seat) { const l = places(seat), right = l.length > 1 && what !== 'auto' && seat.wide > 0.8 ? l.sort((p, q) => q[0] - p[0])[0] : seat.at(0); hips = right; if (l.length > 1 && right !== seat.at(0) && what !== 'auto' && seat.wide > 0.8) others.unshift(seat) }
  else {
    const helm = helmed.length ? around(helmed).mid : null, near = others.map(c => ({ c, l: places(c) })).flatMap(({ c, l }) => l.map(p => ({ c, p }))).filter(({ c, p }) => c.turn === 0 && (helm ? Math.hypot(p[0] - helm[0], p[2] - helm[2] - 0.42) < 0.5 : free || (what === 'auto' ? p[2] < zero : p[0] > 0 && p[2] < front + base * 0.75))).sort((p, q) => (boat && !helm ? q.p[2] - p.p[2] : helm ? Math.hypot(p.p[0] - helm[0], p.p[2] - helm[2] - 0.42) - Math.hypot(q.p[0] - helm[0], q.p[2] - helm[2] - 0.42) : p.p[2] - q.p[2]))[0]
    if (near) { hips = near.p; seat = near.c; notes.push(`No part has the name "driver seat", so the driver takes ${names([near.c.a])} at [${at([hips[0], hips[1] - 0.05, hips[2]]).join(', ')}]. Give that seat the name "driver seat".`) }
    else {
      const [sx, sy, sz] = u.sits, lift = what === 'bus' || what === 'truck' ? 0.3 : 0.33, z = helm ? helm[2] + 0.43 : free ? zero + size[2] * (boat ? 0.22 : sz) : front + base * sz, x = helm ? helm[0] : body.mid[0] + sx * size[0], bottom = free ? Math.max(ground + Math.min(size[1] * 0.25, 0.3), ...faces(rest, x, z).filter(y => y < ground + size[1] * 0.6)) : 0, y = helm && !sky ? Math.max(helm[1] - lift - 0.05, ground + 0.3) : free ? bottom + 0.32 : ground + clamp(size[1] * sy, 0.35, 1.75); hips = [x, y + 0.05, z]
      notes.push(`No part has the name "driver seat", so the driver sits at [${at([x, y, z]).join(', ')}]. Give the cushion there that name, or add ${say({ name: 'driver seat', shape: 'box', size: [0.48, 0.12, 0.46].map(own), round: own(0.04), at: at([x, y - 0.06, z - 0.08]), color: '#26282d', finish: 'matte' })}.`)
    }
  }
  if (hips[0] < -0.12 && ['car', 'van', 'truck', 'bus'].includes(what)) notes.push(`The driver sits at the left, x = ${at(hips)[0]}. In India one drives on the left, so the driver sits at the right: give the driver seat and the steering wheel x = ${r2(-at(hips)[0])}, unless the player wants it as it is.`)
  const solid = rest.filter(a => a !== seat?.a && !steering.includes(a) && !SEAT.test(called(a)) && !/\b(pedals?|mats?|levers?)\b/.test(called(a))), top = hips[1] - 0.05
  // ---- The floor under the feet, and the roof over the head.
  const under = faces(solid, hips[0], hips[2] - 0.5).concat(faces(solid, hips[0], hips[2] - 0.35)).filter(y => y < top - 0.14 && y > top - 0.72), floor = under.length ? Math.max(...under) : Math.max(top - ({ car: 0.3, auto: 0.34, boat: 0.32, helicopter: 0.36, balloon: 0.45, glider: 0.3 }[what] ?? 0.42), ground + 0.05)
  /* Only what is thin: in a cabin of one solid block nobody sees the head. */ const roof = Math.min(...solid.filter(a => a.q.finish !== 'glass').map(a => faces([a], hips[0], hips[2]).filter(y => y > top + 0.3)).filter(l => l.length && Math.max(...l) - Math.min(...l) < 0.35).flat()); if (roof < top + 0.74) notes.push(`The roof is only ${own(roof - top)} over the seat of the driver, so the head goes through it: 0.85 is enough. Lower the seat to y = ${at([0, Math.max(roof - 0.85, floor + 0.15), 0])[1]}, or raise the roof by ${own(top + 0.85 - roof)}.`)
  // ---- What the hands hold
  const wanted = [hips[0], hips[1] + (what === 'bus' || what === 'truck' ? 0.3 : 0.33), hips[2] - 0.43], ring = helmed.filter(a => (a.q.shape === 'torus' || ['cylinder', 'lathe', 'tube', 'wheel'].includes(a.q.shape)) && !/\b(column|stem|shaft|rod|boss|hub|horn|spokes?|grips?|handle|bars?)\b/.test(called(a)) && wideOf(a, 0) > 0.18 && Math.hypot(wideOf(a, 1), wideOf(a, 2)) > wideOf(a, 0) * 0.75).sort((p, q) => (q.q.shape === 'torus') - (p.q.shape === 'torus') || wideOf(q, 0) - wideOf(p, 0))[0], bars = what === 'auto' || (helmed.length > 0 && !ring); let helm
  if (ring) { const e = ring.box, lies = tilt(ring); helm = [...e.mid, lies, wideOf(ring, 0) / 2 * 0.95]; if (lies < -0.1) notes.push(`The steering wheel leans to the front. Its upper edge has to lie to the front and its face to the driver: give ${names([ring])} "turn":[${ring.q.axis === 'z' ? Math.round(u.lies * 57.3) - 90 : Math.round(u.lies * 57.3)},0,0]${ring.q.axis === 'z' ? '' : ' with "axis":"y"'}.`) }
  else if (helmed.length) { const grips = helmed.filter(a => /\bgrips?\b/.test(called(a))), bar = helmed.filter(a => !grips.includes(a)).sort((p, q) => wideOf(q, 0) - wideOf(p, 0))[0] ?? grips[0], e = around([bar, ...grips]), half = grips.length ? Math.max(...grips.map(a => Math.abs(a.box.mid[0] - e.mid[0]))) : wideOf(bar, 0) / 2 - 0.05, hand = grips.length ? around(grips).mid : /* a stick is held at its upper end */ sky && wideOf(bar, 1) > wideOf(bar, 0) * 1.5 ? [e.mid[0], e.max[1] - 0.05, e.mid[2]] : e.mid, stem = helmed.find(a => a.q.from && Math.abs(a.box.mid[0] - e.mid[0]) < 0.08 && wideOf(a, 1) > 0.15), d = stem && stem.q.from.map((v, j) => stem.q.to[j] - v); helm = [e.mid[0], hand[1], hand[2], stem ? clamp(Math.atan(d[2] / (d[1] || 1e-6)), 0, 1.2) : u.lies, Math.max(half, 0.1)] }
  else {
    helm = [...wanted, u.lies, u.round]; if (what === 'auto') notes.push(`Nothing has "moves":"steer". The hands are at [${at(wanted).join(', ')}]: give it to the handlebar there, or add ${say({ name: 'handlebar', shape: 'cylinder', radius: 0.014, from: at([wanted[0] - 0.34, wanted[1], wanted[2]]), to: at([wanted[0] + 0.34, wanted[1], wanted[2]]), moves: 'steer', color: '#17191b', finish: 'metal' })}.`)
    else if (sky) { if (what !== 'balloon') notes.push(`Nothing has "moves":"steer". Give it to the control stick, or add ${say({ name: 'control stick', shape: 'cylinder', radius: own(0.018), from: at([wanted[0], floor, wanted[2] - 0.06]), to: at([wanted[0], wanted[1], wanted[2]]), moves: 'steer', color: '#17191b' })}.`) }
    else notes.push(`Nothing has "moves":"steer". Give it to the steering wheel, or add ${say({ name: 'steering wheel', shape: 'torus', axis: 'y', radius: own(u.round), tube_radius: own(0.014), at: at(wanted), turn: [Math.round(u.lies * 57.3), 0, 0], moves: 'steer', color: '#17191b' })}.`)
  }
  if (helmed.length && !giant) { const d = [helm[0] - hips[0], helm[1] - hips[1], hips[2] - helm[2]], bad = Math.abs(d[0]) > 0.14 || d[1] < 0.02 || d[1] > 0.6 || d[2] < 0.22 || d[2] > 0.72; if (d[2] < -0.1) notes.push(`${sky ? 'What steers' : 'The steering wheel'} is behind the driver. The front of the whole thing has to look to -z, and ${sky ? 'it' : 'the steering wheel'} belongs in front of the seat, with its middle at [${at(wanted).join(', ')}].`); else if (bad) notes.push(`The hands of the driver do not reach what steers: its middle is at [${at(helm.slice(0, 3)).join(', ')}]. Move everything with "moves":"steer" by [${[0, 1, 2].map(j => own(wanted[j] - helm[j])).join(', ')}], to [${at(wanted).join(', ')}].`) }
  // ---- Who rides along: the nearest to the front first, and nobody where the driver sits.
  const seats = []; for (const c of others) for (const p of places(c)) if (Math.hypot(p[0] - hips[0], p[2] - hips[2]) > 0.36 && !seats.some(s => Math.hypot(p[0] - s[0], p[2] - s[2]) < 0.33 && Math.abs(p[1] - s[1]) < 0.9) && p[1] - 0.05 - ground > 0.12) seats.push([...p, c.turn])
  seats.sort((p, q) => p[2] - q[2]); let row = 0; const rows = new Map(seats.map((s, i) => { if (i && s[2] - seats[row][2] > 0.3) row = i; return [s, row] })); seats.sort((p, q) => rows.get(p) - rows.get(q) || Math.abs(q[0]) - Math.abs(p[0]) || p[0] - q[0])
  if (!seats.length && ['car', 'auto', 'bus', 'van'].includes(what)) { const rowZ = what === 'car' || what === 'van' ? hips[2] - 0.08 : hips[2] + (what === 'auto' ? 0.85 : 0.9), x = what === 'auto' ? hips[0] : 2 * body.mid[0] - hips[0]; notes.push(`Nobody can ride along, for no other part has the name "seat". Give the seats that name, or add ${say({ name: 'passenger seat', shape: 'box', size: [what === 'auto' ? 1.05 : 0.48, 0.12, 0.46].map(own), round: own(0.04), at: at([x, top - 0.06, rowZ]), color: '#26282d', finish: 'matte' })}.`) }
  // ---- The boat in the water
  const hull = boat ? around([all.filter(a => /\b(hull|keel)\b/.test(called(a))), [all.reduce((p, q) => (wideOf(q, 0) * wideOf(q, 1) * wideOf(q, 2) > wideOf(p, 0) * wideOf(p, 1) * wideOf(p, 2) ? q : p))]].find(l => l.length)) : null, line = boat && all.find(a => /\bwater ?line\b/.test(called(a))), draft = boat ? clamp(line ? line.box.mid[1] - ground : (hull.max[1] - hull.min[1]) / 3, 0.04, 4) : 0
  const move = p => [p[0], p[1], p[2]].map(r3)
  const life = { is: 'drive', kind: what, base: r3(base), wheel: free ? 0 : r3(axles.at(-1).r), half: r3(free ? size[0] / 2 : Math.max(...(axles.length > 1 ? axles.slice(1) : axles).map(o => o.x), 0.1)), box: { wide: r3(Math.max(Math.abs(body.min[0]), Math.abs(body.max[0]))), front: r3(-body.min[2]), back: r3(body.max[2]), high: r3(body.max[1]) }, seat: move(hips), floor: r3(Math.max(floor, 0)), helm: [...move(helm), r3(helm[3]), r3(helm[4])], bars, seats: seats.slice(0, sky ? 3 : 7).map(s => s.map(r3)), ...(boat && { draft: r3(draft) }) }
  // ---- What turns: each front wheel around itself, each other axle as one piece.
  const tree = [], name = new Map(), put = (l, n) => { for (const a of l) name.set(a, n) }, mids = l => around(l).mid
  axles.forEach((o, i) => {
    const steers = i === 0 && (axles.length > 1 || o.z < zero); if (!steers) { const n = axles.length > 2 ? `back_wheels_${i}` : 'back_wheels'; put([...o.wheels, ...o.more], n); tree.push({ name: n, at: [0, o.y, o.z], extras: { turns: 'roll', r: r3(o.r) }, of: n }); return }
    for (const [n, is] of single ? [['front_wheel', () => true]] : [['front_left', a => a.box.mid[0] < 0], ['front_right', a => a.box.mid[0] >= 0]]) { const mine = o.wheels.filter(is); if (!mine.length) continue; put([...mine, ...o.more.filter(is)], n); const at = mids(mine); const hold = fork.filter(is); put(hold, `${n}_fork`); tree.push({ name: n, at, extras: { turns: 'steer' }, of: hold.length ? `${n}_fork` : null, kids: [{ name: 'wheel', at, extras: { turns: 'roll', r: r3(o.r) }, of: n }] }) }
  })
  if (helmed.length) { put(helmed, 'helm'); tree.push({ name: 'helm', at: helm.slice(0, 3), lies: helm[3], extras: { turns: 'helm' }, of: 'helm' }) }
  return { life, tree, of: a => name.get(a) ?? 'body', why: null, notes }
}
// ---- What flies
const ROTOR = /\b(rotors?|blades?|propell?ers?|props?|airscrews?|spinner)\b/, NO_ROTOR = /\b(mast|shaft|guards?|cages?|ducts?|rings?|housing|covers?|posts?|shrouds?|wipers?|axles?|boom|arms?|struts?|motors?|engines?)\b/, TAIL = /\b(tail|rear|back|anti ?torque)\b/, BAG = /\b(envelope|balloons?|bag|crown|gores?|canopy|skirt|stripes?|bands?)\b/, WING = /\b(wings?|canopy|sails?|ailerons?|flaps?|winglets?|parafoil|paraglider)\b/, SMALL_WING = /\b(tail ?planes?|stabili[sz]ers?|elevators?|rudders?|fins?|struts?|wires?|cables?|lines?|ropes?)\b/
/// A name for it in a sentence, and how large the largest is that flies.
export const SKY = { helicopter: 'helicopter', balloon: 'balloon', glider: 'motor glider or small plane' }, most = what => { const { long, wide, high } = AIR[what]; return `${long} m long, ${wide} m wide and ${high} m high` }
/// Its parts that turn, those that carry it, and all others: only these bump into something, and people sit in them.
function skyOf(what, all) {
  const turns = all.filter(a => a.q.moves === null && ROTOR.test(called(a)) && !NO_ROTOR.test(called(a))), left = all.filter(a => !turns.includes(a)), top = Math.max(...all.map(a => a.box.max[1])), /* The glass over the pilot is called canopy too, and a basket can have stripes. */ carries = a => a.q.finish !== 'glass' && (what === 'balloon' ? BAG.test(called(a)) && a.box.max[1] > top * 0.3 : what === 'glider' && WING.test(called(a)) && !/\btail\b/.test(called(a)))
  const lifts = left.filter(carries), firm = left.filter(a => !lifts.includes(a) && !SMALL_WING.test(called(a)) && /* what holds the balloon */ !(what === 'balloon' && a.box.min[1] > top * 0.18)); return { turns, lifts, firm: firm.length ? firm : left.length ? left : all }
}
/// Pieces that turn together: what comes from one part in a circle, and what touches. {parts, at, axis}, the largest first.
function rotors(what, turns) {
  const groups = []; for (const a of turns) { const t = TAIL.test(called(a)), one = (b) => TAIL.test(called(b)) === t && ((b.q === a.q && !!a.q.repeat?.around && !a.q.mirror) || gap(a, b) < (called(a) === called(b) && !a.q.mirror ? 0.35 : 0.06)), mine = groups.filter(g => g.some(one)); for (const g of mine) groups.splice(groups.indexOf(g), 1); groups.push([a, ...mine.flat()]) }
  const large = g => { const e = around(g); return Math.max(...e.max.map((v, j) => v - e.min[j])) }
  return groups.sort((p, q) => large(q) - large(p)).map((parts, i) => { const e = around(parts), w = e.max.map((v, j) => v - e.min[j]), at = [0, 0, 0]; let n = 0; for (const a of parts) for (const { m: { p } } of a.made) for (let j = 0; j < p.length; j += 3) { at[0] += p[j]; at[1] += p[j + 1]; at[2] += p[j + 2]; n++ } return { parts, at: at.map(v => v / n), axis: what === 'glider' ? 'z' : what === 'helicopter' && !i ? 'y' : what === 'helicopter' && parts.some(a => TAIL.test(called(a))) ? 'x' : 'xyz'[w.indexOf(Math.min(...w))] } })
}
/// A small helicopter, balloon or plane. Large ones do not fly: the owner of the game wants it so, and the answer says it, so that the AI tells the player.
function sky(what, all, more) {
  const { back, k } = more, { turns, lifts, firm } = skyOf(what, all), spins = rotors(what, turns), whole = around(all), /* with the whole circle of the rotor, however its blades stand just now */ ring = spins.filter(g => g.axis === 'y').map(g => [g, 2 * Math.max(...g.parts.flatMap(a => [0, 1].flatMap(i => [0, 1].map(j => Math.hypot([a.box.min, a.box.max][i][0] - g.at[0], [a.box.min, a.box.max][j][2] - g.at[2])))))]), size = [0, 1, 2].map(j => Math.max(whole.max[j], ...ring.map(([g, d]) => (j === 1 ? -1e9 : g.at[j] + d / 2))) - Math.min(whole.min[j], ...ring.map(([g, d]) => (j === 1 ? 1e9 : g.at[j] - d / 2)))), most1 = AIR[what], own = v => r2(v / k), at = p => back(p).map(r2), none = why => ({ life: null, tree: [], of: () => 'body', why, notes: [why] }), word = SKY[what], body = bigOf(firm), wide = body.max.map((v, j) => v - body.min[j]), /* as "length" counts it: as it stands */ long = Math.max(whole.max[0] - whole.min[0], whole.max[2] - whole.min[2]), span = lifts.length ? around(lifts).max[0] - around(lifts).min[0] : 0
  const over = [size[2] / most1.long, size[0] / most1.wide, size[1] / most1.high], much = Math.max(...over); if (much > 1.005) return none(`It is too large to fly: ${r2(size[2])} m long, ${r2(size[0])} m wide and ${r2(size[1])} m high. Only small ones fly in this game: a ${word} of at most ${most(what)}, all in all. So this one only stands there. TELL THE PLAYER THIS: large aircraft do not fly here. Ask whether they want a small one that flies, for 1 to 4 people; then build it in its real size${much < 1.6 ? `, or make this one smaller with "length":${Math.floor(long / much * 10) / 10}` : ''}.`)
  // A glass dome over the seats is no wall, but it says how large the cabin is.
  const room = { helicopter: [0.7, 1.9], balloon: [0.75, 0.75], glider: [0.35, 1.4] }[what]; if (wide[0] < room[0] || wide[2] < room[1]) return none(`Nobody fits in: without ${{ helicopter: 'the rotor', balloon: 'the balloon', glider: 'the wings' }[what]} it is only ${r2(wide[2])} m long and ${r2(wide[0])} m wide. ${{ helicopter: 'A small helicopter is 1.4 m wide and 6 to 9 m long, with a rotor of 7 to 10 m', balloon: 'A basket is about 1.5 x 1.5 m and 1.1 m high, under an envelope 12 to 16 m wide', glider: 'A motor glider is 5 to 7 m long, with wings of 9 to 14 m from tip to tip' }[what]}. All numbers are metres; "length" scales the whole thing.`)
  const notes = [], /* over the cabin */ over1 = body.min[2] + wide[2] * 0.27
  if (what === 'helicopter' && !spins.length) return none(`It has no rotor, so it cannot fly. Name its blades "rotor blade", or add ${say({ name: 'rotor blade', shape: 'box', size: [own(0.22), own(0.03), own(Math.min(most1.wide * 0.45, Math.max(wide[2] * 0.62, 3)))], at: at([0, body.max[1] + 0.35, over1 - Math.min(most1.wide * 0.225, Math.max(wide[2] * 0.31, 1.5))]), color: '#26282d', repeat: { count: 3, around: 'y', center: at([0, 0, over1]) } })} and ${say({ name: 'rotor mast', shape: 'cylinder', radius: own(0.06), from: at([0, body.max[1] - 0.15, over1]), to: at([0, body.max[1] + 0.38, over1]), color: '#8d9094', finish: 'metal' })}.`)
  if (what === 'balloon' && span < 4) return none(`It has no balloon over the basket, so it cannot fly. Name it "envelope", or add ${say({ name: 'envelope', shape: 'lathe', profile: [[0.9, 3.2], [3, 5], [5.2, 7.6], [6, 10.5], [5.2, 13.4], [3, 15.3], [0, 16]].map(p => p.map(own)), at: at([body.mid[0], 0, body.mid[2]]), color: '#b8322a', finish: 'matte' })}.`)
  if (what === 'glider' && span < 4) return none(`It has no wings, so it cannot fly. Name them "wing", or add ${say({ name: 'wing', shape: 'box', size: [own(4.6), own(0.14), own(1.1)], at: at([2.35, Math.max(body.max[1] + 0.05, 1.5), body.mid[2] - wide[2] * 0.05]), mirror: 'x', color: '#f1efe9', finish: 'shiny' })}.`)
  if (what === 'glider' && !spins.length) notes.push(`Nothing turns on it. Name the blades of its propeller "propeller", then they turn.`)
  const d = drive(what, firm, more), name = new Map(), tree = [...d.tree]; spins.slice(0, 6).forEach((g, i) => { const n = `rotor_${i + 1}`; for (const a of g.parts) name.set(a, n); tree.push({ name: n, at: g.at.map(r3), extras: { turns: 'spin', axis: g.axis }, of: n }) })
  return { ...d, life: { ...d.life, air: { wide: r3(size[0] / 2), high: r3(size[1]) } }, tree, of: a => name.get(a) ?? d.of(a), notes: [...notes, ...d.notes] }
}
/// How far a ring lies back, in radians: the direction in which its corners spread the least stands on it. 0 is flat like a table, 1.57 upright.
function tilt(a) {
  const ys = [], zs = []; for (const { m: { p } } of a.made) for (let k = 0; k < p.length; k += 3) { ys.push(p[k + 1]); zs.push(p[k + 2]) } const y = mean(ys), z = mean(zs); let yy = 0, zz = 0, yz = 0; ys.forEach((v, i) => { yy += (v - y) ** 2; zz += (zs[i] - z) ** 2; yz += (v - y) * (zs[i] - z) })
  let t = Math.atan2(2 * yz, yy - zz) / 2 + Math.PI / 2; if (t > Math.PI / 2 + 1e-6) t -= Math.PI; return t < -1.35 ? t + Math.PI : t
}

// ---- What lives
const BODY = /\b(body|chest|breast|belly|torso|spine|rump|shoulders?|udder|hump|ribs?)\b/, CLAW = /^((left|right|front|back|hind|sharp|big|small|[\d ]+) ?)*(claws?|nails?|talons?)( ?[\d ]+)?$/
const WORDS = [
  ['head', /\bupper (jaws?|beak|bill|teeth|lip)\b/], ['tail', /\btails?\b/], ['jaw', /\b(jaws?|mandible|chin|tongue)\b|\blower (beak|bill|teeth|lip|mouth)\b/], ['wing', /\bwings?\b/], ['arm', /\b(fore ?|upper ?)?arms?\b|\b(hands?|fingers?|elbows?|wrists?)\b/],
  ['leg', /\b(fore|hind|front|back|rear)?legs?\b|\b(thighs?|shins?|calf|calves|knees?|ankles?|paws?|foot|feet|hoof|hooves|hoofs|toes?|shanks?|hocks?|drumsticks?)\b/],
  ['head', /\b(fore)?heads?\b|\b(necks?|throat|faces?|eyes?|eyeballs?|pupils?|iris|eyelids?|ears?|horns?|antlers?|muzzle|snout|beak|bill|nose|nostrils?|mane|teeth|tooth|fangs?|tusks?|trunk|whiskers?|brows?|eyebrows?|cheeks?|mouth|lips?|comb|wattles?|crests?|beard|dewlap|collar|bell)\b/],
]
/// Which bone a part belongs to: what the AI said, or what its name says. null: it is a piece of the body.
function boneOf(a) { const m = a.q.moves; if (m === 'still') return null; if (['head', 'jaw', 'leg', 'arm', 'tail', 'wing'].includes(m)) return m; const n = called(a); if (CLAW.test(n)) return 'claw'; for (const [bone, re] of WORDS) if (re.test(n)) return bone; return /\b(feathers?|plumes?)\b/.test(n) && !BODY.test(n) ? 'wing' : null }
const gap = (a, b) => Math.hypot(...[0, 1, 2].map(j => Math.max(a.box.min[j] - b.box.max[j], b.box.min[j] - a.box.max[j], 0))), far = (a, b) => gap(a, b) + 0.02 * Math.hypot(...a.box.mid.map((v, j) => v - b.box.mid[j]))
/// The limbs of one kind: [{side, parts}], from the front to the back. Pieces that touch belong together; a piece that goes from the body down to the ground is always a leg of its own. `joined`: one piece for left and right, which cannot move.
function limbs(parts, leg, ground, high) {
  const joined = parts.filter(a => a.box.min[0] < 0 && a.box.max[0] > 0 && Math.abs(a.box.mid[0]) < wideOf(a, 0) * 0.12), free = parts.filter(a => !joined.includes(a)), out = []
  for (const side of [-1, 1]) {
    const mine = free.filter(a => Math.sign(a.box.mid[0]) === side), seeds = leg ? mine.filter(a => a.box.min[1] - ground < high * 0.1 && wideOf(a, 1) > high * 0.45) : [], groups = seeds.map(a => [a]), left = mine.filter(a => !seeds.includes(a)), near = Math.max(high * 0.03, 0.004)
    // First what touches a whole leg, then what touches each other.
    for (let again = true; again && groups.length;) { again = false; for (const a of [...left]) { const g = groups.map(l => [l, Math.min(...l.map(b => far(a, b))), Math.min(...l.map(b => gap(a, b)))]).sort((p, q) => p[1] - q[1])[0]; if (g[2] < near) { g[0].push(a); left.splice(left.indexOf(a), 1); again = true } } }
    while (left.length) { const g = [left.shift()]; for (let i = 0; i < g.length; i++) for (const b of [...left]) if (gap(g[i], b) < near) { g.push(b); left.splice(left.indexOf(b), 1) } groups.push(g) }
    groups.map(l => ({ side, parts: l, box: around(l) })).sort((p, q) => p.box.mid[2] - q.box.mid[2]).forEach((g, order) => out.push({ ...g, order }))
  }
  return { list: out, joined }
}
/// Points spread over the skin of some parts, about `n` of them, the same each time.
function skin(parts, n) {
  const t = []; let sum = 0; for (const a of parts) for (const { m: { p, i } } of a.made) for (let k = 0; k < i.length; k += 3) { const [q, r, s] = [0, 1, 2].map(j => i[k + j] * 3), u = [0, 1, 2].map(j => p[r + j] - p[q + j]), v = [0, 1, 2].map(j => p[s + j] - p[q + j]), area = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]); sum += area; t.push([sum, p, q, u, v]) }
  if (!(sum > 0)) return []; const out = []; let k = 0; for (let i = 0; i < n; i++) { const w = (i + 0.5) / n * sum; while (t[k][0] < w && k < t.length - 1) k++; const [, p, q, u, v] = t[k]; let f = (i * 0.7549) % 1, g = (i * 0.5698) % 1; if (f + g > 1) { f = 1 - f; g = 1 - g } out.push([0, 1, 2].map(j => p[q + j] + u[j] * f + v[j] * g)) } return out
}
/// Where a limb meets the body: the middle of those of its points that are nearest to the skin of the body.
function meets(parts, body) { const own = skin(parts, 260); if (!body.length) return around(parts).mid; const l = own.map(p => { let d = 1e9; for (const q of body) { const e = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2; if (e < d) d = e } return [d, p] }).sort((a, b) => a[0] - b[0]).slice(0, 26); return [0, 1, 2].map(j => mean(l.map(([, p]) => p[j]))) }
/// The hip of a leg: the middle of its thick upper end.
function hip(g) { const { min, max } = g.box, h = max[1] - min[1], l = g.parts.flatMap(a => a.made.flatMap(({ m: { p } }) => Array.from({ length: p.length / 3 }, (_, k) => p.slice(k * 3, k * 3 + 3)))).filter(p => p[1] > max[1] - h * 0.2), e = [0, 2].map(j => [Math.min(...l.map(p => p[j])), Math.max(...l.map(p => p[j]))]); return [mean(e[0]), max[1] - Math.min(h * 0.18, Math.min(e[0][1] - e[0][0], e[1][1] - e[1][0]) * 0.45), mean(e[1])] }
/// Parts of a living thing, sorted: {legs, arms, wings, head, jaw, tail, body, joined}.
function bodyOf(all) {
  const by = { head: [], jaw: [], leg: [], arm: [], tail: [], wing: [], claw: [], body: [] }; for (const a of all) by[boneOf(a) ?? 'body'].push(a); const whole = around(all), ground = whole.min[1]
  // A claw belongs to the leg, the arm or the wing that it is nearest to.
  const limb = ['leg', 'arm', 'wing'].flatMap(k => by[k].map(a => [k, a])); for (const a of by.claw) { const n = limb.map(([k, b]) => [k, far(a, b)]).sort((p, q) => p[1] - q[1])[0]; by[n?.[0] ?? 'body'].push(a) }
  const high = by.leg.length ? around(by.leg).max[1] - ground : whole.max[1] - ground, legs = limbs(by.leg, true, ground, high), arms = limbs(by.arm, false, ground, high), wings = limbs(by.wing, false, ground, high); by.body.push(...legs.joined, ...arms.joined, ...wings.joined)
  return { ...by, legs, arms, wings, whole, ground }
}
/// A page moves only so many pieces of one thing; what is more stays still.
const MOST = 12
function animal(what, all, { back, k, recipe }) {
  const b = bodyOf(all), notes = [], own = v => r2(v / k), at = p => back(p).map(r2), { ground } = b, flies = what === 'bird', body = b.body.length ? around(b.body) : b.whole, size = [0, 1, 2].map(j => body.max[j] - body.min[j]), skinned = skin(b.body, 900), tree = [], name = new Map(), legs = b.legs.list
  // What has no side turns around the middle, and left and right do the same.
  const even = l => { for (const g of l) { const o = l.find(q => q.side === -g.side && q.order === g.order); g.at ??= meets(g.parts, skinned); if (o && g.side < 0) { o.at = meets(o.parts, skinned); const m = [0, 1, 2].map(j => (j ? g.at[j] + o.at[j] : o.at[0] - g.at[0]) / 2); g.at = [-m[0], m[1], m[2]]; o.at = m } } return l }, inner = p => (Math.abs(p[0]) < Math.max(size[0] * 0.2, 0.01) ? [0, p[1], p[2]] : p)
  const bone = (n, bone, side, order, parts, joint) => { for (const a of parts) name.set(a, n); tree.push({ name: n, at: [0, 0, 0], extras: { bone, side, order, at: joint.map(r3) }, of: n }) }, word = side => (side < 0 ? 'left' : 'right')
  for (const g of legs.slice(0, MOST)) { g.hip = hip(g); bone(`leg_${word(g.side)}_${g.order}`, 'leg', g.side, g.order, g.parts, g.hip) } for (const g of even(b.arms.list.slice(0, 4))) bone(`arm_${word(g.side)}_${g.order}`, 'arm', g.side, g.order, g.parts, g.at); for (const g of even(b.wings.list.slice(0, 4))) bone(`wing_${word(g.side)}_${g.order}`, 'wing', g.side, g.order, g.parts, g.at)
  if (b.head.length) bone('head', 'head', 0, 0, b.head, inner(meets(b.head, skinned))); if (b.tail.length) bone('tail', 'tail', 0, 0, b.tail, inner(meets(b.tail, skinned)))
  // The jaw opens around its back end.
  if (b.jaw.length) { const e = around(b.jaw); bone('jaw', 'jaw', 0, 0, b.jaw, [e.mid[0], e.max[1] - (e.max[1] - e.min[1]) * 0.3, e.max[2] - (e.max[2] - e.min[2]) * 0.06]) }
  // ---- What is wrong, and how to make it right
  const x = Math.max(size[0] * 0.28, 0.012), floor = Math.min(back([0, ground, 0])[1], 0), snake = b.whole.max[1] - ground < (b.whole.max[2] - b.whole.min[2]) * 0.35 && !/dog|cow/.test(what), leg = (name, z, top, r) => say({ name, shape: 'tube', points: [[x, top, z], [x, ground + r * 0.35, z]].map(at).map((p, i) => (i ? [p[0], r3(Math.max(floor + r * 0.35 / k, 0.004)), p[2]] : p)), radii: [r3(r / k), r3(r * 0.35 / k)], mirror: 'x', color: b.body[0]?.q.color ?? '#8a6a4a', finish: 'matte' })
  if (b.legs.joined.length) for (const a of new Map(b.legs.joined.map(a => [a.q, a])).values()) notes.push(`${names([a])} is one piece for left and right, so it cannot walk. Take it out, and make one leg at the right with "mirror":"x": ${leg('leg', a.box.mid[2], a.box.max[1], clamp(wideOf(a, 2) / 2, 0.01, size[0] * 0.3))}.`)
  else if (!legs.length && !snake && !flies) { const r = Math.max(size[0] * 0.17, 0.012), top = body.min[1] + size[1] * 0.45; notes.push(`No part is a leg, so it slides over the ground. Give the legs a name with "leg" in it, or "moves":"leg". Or add ${leg('front leg', body.min[2] + size[2] * 0.2, top, r)} and ${leg('hind leg', body.max[2] - size[2] * 0.2, top, r)}.`) }
  if (!flies) for (const g of legs) { const over = g.box.min[1] - ground, high = g.hip ? g.hip[1] - ground : 0; if (over > Math.max(0.02, high * 0.06) && !notes.some(n => n.startsWith(names(g.parts)))) notes.push(`${names(g.parts)} ends ${own(over)} over the ground. Let it reach down to y = ${r2(floor)}: make it ${own(over)} longer, or move it down by that much.`) }
  for (const [l, one, many] of [[legs, 'leg', 'legs'], [b.wings.list, 'wing', 'wings'], [b.arms.list, 'arm', 'arms']]) { const s = [-1, 1].map(side => l.filter(g => g.side === side)); if (s[0].length !== s[1].length) { const more = s[0].length > s[1].length ? 0 : 1, lone = s[more].filter(g => !s[1 - more].some(o => Math.abs(o.box.mid[2] - g.box.mid[2]) < Math.max(0.02, (g.box.max[2] - g.box.min[2]) * 0.5))), of = (lone.length ? lone : s[more]).flatMap(g => g.parts); notes.push(`There are ${s[more].length} ${many} at the ${more ? 'right' : 'left'} and ${s[1 - more].length} at the other side: give ${names(of)} "mirror":"x", or the other ${one} a name.`) } }
  for (const a of new Map(b.wings.joined.map(a => [a.q, a])).values()) notes.push(`${names([a])} is one piece for left and right, so it cannot flap. Make only the right wing, beginning at x = ${own(size[0] * 0.3)}, and give it "mirror":"x".`)
  if (!b.head.length) notes.push(`No part is the head. Give the head, the neck, the eyes and the ears names with these words, or "moves":"head". Or add ${say({ name: 'head', shape: 'sphere', size: [size[0] * 0.75, size[1] * 0.6, size[1] * 0.75].map(v => own(Math.max(v, 0.01))), at: at([body.mid[0], body.max[1], body.min[2]]), color: b.body[0]?.q.color ?? '#8a6a4a', finish: 'matte' })}.`)
  if (flies && !b.wings.list.length && !b.wings.joined.length) { const w = size[0] / 2, y = body.min[1] + size[1] * 0.75, z = body.mid[2] - size[2] * 0.1, l = size[2] * 0.9; notes.push(`A bird needs wings. Give them a name with "wing" in it, or add ${say({ name: 'wing', shape: 'extrude', axis: 'y', depth: Math.max(own(size[1] * 0.08), 0.008), outline: [[w * 0.5, z - l * 0.22], [w + l * 0.5, z - l * 0.28], [w + l, z + l * 0.05], [w + l * 0.5, z + l * 0.2], [w * 0.5, z + l * 0.25]].map(([u, v]) => { const p = at([u, 0, v]); return [p[0], p[2]] }), at: [0, at([0, y, 0])[1], 0], mirror: 'x', color: b.body[0]?.q.color ?? '#5a5148', finish: 'matte' })}.`) }
  // The wings and a long tail do not count when it goes through a gap.
  const firm = around([...b.body, ...b.leg, ...b.head].filter((a, i, l) => l.indexOf(a) === i).length ? [...new Set([...b.body, ...b.leg, ...b.head])] : all), life = { is: 'animal', way: flies ? 'flies' : 'walks', hunts: recipe.hunts === true, pet: recipe.pet === true, high: r3(Math.max(legs.length ? mean(legs.filter(g => g.hip).map(g => g.hip[1])) - ground : body.max[1] - ground, 0.01)), long: r3(Math.max(b.whole.max[2] - b.whole.min[2], 0.02)), wide: r3(Math.max((firm.max[0] - firm.min[0]) / 2, 0.005)), legs: legs.length }
  return { life, tree, of: a => name.get(a) ?? 'body', why: null, notes, wings: b.wings.list.length > 0 }
}

// ---- What one holds
function gun(what, all, { back, size }) {
  const notes = [], at = p => back(p).map(r3), none = why => ({ life: null, tree: [], of: () => 'body', why, notes: [why] }), long = Math.max(...size)
  if (long < 0.12 || long > 1.4) return none(`It is ${r2(long)} m long. What one holds in the hand is 0.12 to 1.4 m long, for example 0.25 for a small one and 0.95 for a long one: say "length".`)
  if (size[0] > size[2] * 1.3 && size[0] > size[1]) return none(`It lies across, ${r2(size[0])} m along x. Its front end has to look to -z: turn all parts by a quarter, so that it is long along z.`)
  const SECOND = /\b(second|fore|front|left|support|other) ?(hand ?)?(grips?|handle)\b|\b(foregrip|hand ?guard|fore ?end|pump)\b/, second = all.filter(a => SECOND.test(called(a))), grips = all.filter(a => !second.includes(a) && /\bgrips?\b/.test(called(a))), held = grips.length ? grips : all.filter(a => !second.includes(a) && /\b(handle|hilt)\b/.test(called(a))), ends = all.filter(a => /\b(muzzle|nozzle|arrow ?(head|tip)|barrel (end|tip|mouth))\b/.test(called(a))), whole = around(all)
  let grip, muzzle; if (held.length) grip = around(held).mid; else { const low = all.filter(a => a.box.mid[2] > whole.mid[2] - size[2] * 0.1 && Math.max(wideOf(a, 1), wideOf(a, 2)) < long * 0.6).sort((p, q) => p.box.min[1] - q.box.min[1])[0]; grip = low ? low.box.mid : [whole.mid[0], whole.min[1] + size[1] * 0.35, whole.mid[2] + size[2] * 0.2]; notes.push(`No part has the name "grip", so the right hand holds it at [${at(grip).join(', ')}]${low ? `, which is ${names([low])}` : ''}. Give the part for the right hand the name "grip".`) }
  if (ends.length) { const e = around(ends); muzzle = [e.mid[0], e.mid[1], e.min[2]] } else { const tip = all.flatMap(a => a.made.flatMap(({ m: { p } }) => Array.from({ length: p.length / 3 }, (_, i) => p.slice(i * 3, i * 3 + 3)))).filter(p => p[2] < whole.min[2] + Math.max(size[2] * 0.01, 0.003)); muzzle = [mean(tip.map(p => p[0])), mean(tip.map(p => p[1])), whole.min[2]]; notes.push(`No part has the name "muzzle", so the shot comes out at [${at(muzzle).join(', ')}]. Give the front end of the barrel the name "muzzle".`) }
  if (muzzle[2] > grip[2] - 0.02) return none(`The end where the shot comes out, at z = ${at(muzzle)[2]}, is behind the grip at z = ${at(grip)[2]}. Its front has to look to -z: give every z the other sign.`)
  return { life: { is: 'gun', grip: grip.map(r3), hand2: second.length ? around(second).mid.map(r3) : null, muzzle: muzzle.map(r3) }, tree: [], of: () => 'body', why: null, notes }
}

/// Where the zero of a thing belongs, [x, z] in the numbers of the recipe: between the axles, under the middle of an animal. null: where the AI put it.
export function zeroOf({ what }, all) {
  if (what === 'boat') return [bigOf(all).mid[0], bigOf(all).mid[2]]
  /* It turns under its rotor, its balloon or its wings. */ if (FLYING.includes(what)) { const { turns, lifts, firm } = skyOf(what, all), e = bigOf(firm), up = what === 'helicopter' ? rotors(what, turns)[0] : lifts.length ? around(lifts) : null, z = up ? up.at?.[2] ?? up.mid[2] : e.mid[2]; return [e.mid[0], what === 'balloon' ? e.mid[2] : clamp(z, e.min[2] + 0.3, e.max[2] - 0.3)] }
  if (DRIVEN.includes(what)) { const l = axlesOf(all), m = bigOf(all).mid; if (!l.length) return null; if (l.length > 1) return [0, middleOf(l)]; /* The other axle is missing: as in drive(). */ const e = bigOf(all), long = e.max[2] - e.min[2], z = l[0].z, other = z < m[2] ? m[2] + Math.max(m[2] - z, long * 0.2) : m[2] - Math.max(z - m[2], long * 0.2); return [0, (z + other) / 2] }
  if (LIVING.includes(what)) { const b = bodyOf(all), l = b.legs.list, e = b.body.length ? around(b.body) : b.whole; if (!l.length) return [e.mid[0], e.mid[2]]; const z = l.map(g => hip(g)[2]); return [[-1, 1].every(s => l.some(g => g.side === s)) ? mean([-1, 1].map(s => mean(l.filter(g => g.side === s).map(g => g.box.mid[0])))) : e.mid[0], (Math.min(...z) + Math.max(...z)) / 2] }
  return null
}
/// {life, tree, of, why, notes}, or null for what only stands there. `back` turns a place into the numbers of the recipe, `k`: so much larger the thing became than its recipe. `tree`: the nodes that move, `of`: in which of them a part is. `why`: the reason when it should do something and cannot.
export function lifeOf(recipe, all, more) { const { what } = recipe, how = FLYING.includes(what) ? sky : DRIVEN.includes(what) ? drive : LIVING.includes(what) ? animal : what === 'gun' ? gun : null; return how && how(what, all, { ...more, recipe }) }
/// Something that looks as if it should drive or live, but was called "other". A statue and a toy are meant so.
const AIRCRAFT = /\b((aero|air|sea|war|jet)?planes?|aircrafts?|(jumbo|fighter|private)? ?jets?|jetliner|airliner|helicopters?|choppers?|airships?|zeppelins?|blimps?|hot air balloons?|gliders?|gyrocopters?|(ultra|micro)lights?|paramotors?|boeing|airbus|cessna|rocket|spaceship|space shuttle)\b/i
export function hint({ what, name }, all) {
  if (what === 'other' && AIRCRAFT.test(name) && !/statue|toy|model|sculpture|paper|broken|wreck/i.test(name)) { const e = around(all); return Math.max(e.max[0] - e.min[0], e.max[2] - e.min[2]) < 1.5 ? null : `"what" is "other", so it only stands there. Small ones can be flown, for 1 to 4 people: change_asset with "what":"helicopter" (at most ${most('helicopter')}), "balloon" (${most('balloon')}) or "glider" (a motor glider or another small plane, ${most('glider')}). Large aircraft do not fly in this game: tell the player so, when they wanted to fly it.` }
  if (what !== 'other' || /statue|toy|model|sculpture|figure|doll|cart|trolley|broken|wreck|plane|aircraft|\bjet\b|helicopter|train|wagon|tractor/i.test(name)) return null; const axles = axlesOf(all), n = axles.reduce((s, o) => s + o.wheels.length, 0); if (axles.length > 1 && n > 2) return `It has ${n} wheels, but "what" is "other", so it only stands there. To let people drive it: change_asset with "what":"car", "van", "truck", "bus" or "auto".`
  const bones = new Set(all.map(boneOf)); return bones.has('leg') && bones.has('head') && all.some(a => /\beyes?\b/.test(called(a))) ? 'It looks like something that lives, but "what" is "other", so it only stands there. To let it walk around: change_asset with "what":"animal".' : null
}
