// Builds what people put on the plants of the game, checks how heavy a plant becomes, and draws it, so that an AI sees what it made. Runs in the thread of server/mcp/thread.mjs.
import { readFileSync } from 'node:fs'
import { formsFrom, MOST_COARSE, MOST_FINE, recipeOf, trianglesOf } from '../../src/plants/recipe.ts'
import { no } from '../giving/limits.mjs'
import { readPng, writePng } from '../giving/png.mjs'
import { build, edges, linear, place, places, shapesOf } from '../mcp/build.mjs'
import { readGlb } from '../mcp/glb.mjs'
import { view } from '../mcp/picture.mjs'
import { readRecipe } from '../mcp/recipe.mjs'
import { ball, capsule, simply } from '../mcp/shapes.mjs'
import { readParts } from './read.mjs'

const b64 = a => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64')
/// So many triangles the parts may have from far away. The largest ones are kept: the others would not be seen.
const FAR = 420
/// The parts as one mesh of whole numbers, in the form of contract.txt. Far away they have fewer sides.
function meshOf(list, far) {
  let all = []
  for (const q of list) {
    const shapes = simply(far ? 0.3 : 0.55, () => shapesOf(q, `"${q.name || q.shape}"`)), mid = ['tube', 'lathe', 'extrude'].includes(q.shape) ? edges(...shapes.map(s => s.m)).mid : [0, 0, 0]
    for (const by of places(q, mid)) { const made = shapes.map(s => ({ ...s, m: place(s.m, by) })), e = edges(...made.map(s => s.m)), [a, b] = e.max.map((v, k) => v - e.min[k]).sort((a, b) => b - a); all.push({ made, e, name: q.name || q.shape, seen: a * b, triangles: made.reduce((n, s) => n + s.m.i.length / 3, 0) }); if (e.max.some(v => Math.abs(v) > 60) || e.min.some(v => Math.abs(v) > 60)) throw no(`The part "${q.name || q.shape}" is more than 60 metres away from the plant.`) }
    if (all.length > 1500) throw no('With all their copies the parts are too many. Lower "repeat.count".')
  }
  if (far) { let room = FAR; all = all.filter(o => o.seen > 0.01).sort((a, b) => b.seen - a.seen).filter(o => { if (o.triangles > room) return false; room -= o.triangles; return true }) }
  const points = all.reduce((n, o) => n + o.made.reduce((m, s) => m + s.m.p.length / 3, 0), 0), p = [], n = [], c = [], i = [], g = []; if (points > 40e3) throw no('The parts are too many or too fine. Use fewer round parts.')
  for (const { made, e } of all) { const from = p.length / 3; for (const { m, color } of made) { const at = p.length / 3, rgb = linear(color).map(v => Math.round(Math.min(v, 1) * 255)); for (const v of m.p) p.push(Math.round(v * 500)); for (const v of m.n) n.push(Math.round(v * 127)); for (let k = 0; k < m.p.length / 3; k++) c.push(...rgb); for (const v of m.i) i.push(v + at) } g.push([p.length / 3 - from, Math.round(e.mid[1] * 1000)]) }
  return { mesh: { p: b64(Int16Array.from(p)), n: b64(Int8Array.from(n)), c: b64(Uint8Array.from(c)), i: b64(Uint16Array.from(i)), g }, triangles: i.length / 3, boxes: all.map(o => ({ ...o.e, name: o.name })) }
}

// ---- The picture
let leaves = null
const lin = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
/// The picture of all leaves, taken out of the browser by tools/leaves.mjs.
function atlas() {
  if (leaves) return leaves; const { w, h, row } = readPng(readFileSync(new URL('./leaves.png', import.meta.url))), rgb = new Float32Array(w * h * 3), a = new Uint8Array(w * h)
  row((y, l) => { for (let x = 0; x < w; x++) { for (let k = 0; k < 3; k++) rgb[(y * w + x) * 3 + k] = lin(l[x * 4 + k] / 255); a[y * w + x] = l[x * 4 + 3] } }); return (leaves = { w, h, rgb, a })
}
const solid = (m, colour, by = [0, 0, 0]) => ({ p: m.p.map((v, k) => v + by[k % 3]), n: m.n, i: m.i, c: null, w: 0, colour: [...colour, 1], glass: false, glow: false, shine: 0 })
/// Somebody of 1.7 m beside it, to see how large it is.
const person = x => [solid(capsule(0.17, 0.2, 0.75), [0.27, 0.3, 0.34], [x, 1.1, 0]), solid(ball([0.18, 0.23, 0.2]), [0.27, 0.3, 0.34], [x, 1.59, 0]), ...[-0.1, 0.1].map(s => solid(capsule(0.07, 0.09, 0.85), [0.2, 0.22, 0.27], [x + s, 0.43, 0]))]
const leafy = (s, at = [0, 0, 0]) => { const c = new Float32Array(s.position.length); for (let k = 0; k < c.length / 3; k++) for (let q = 0; q < 3; q++) c[k * 3 + q] = s.tone[k * 4 + q] / 127.5; return { p: Float32Array.from(s.position, (v, k) => v + at[k % 3]), n: s.normal, i: s.index, c, w: 3, colour: [1, 1, 1, 1], glass: false, glow: false, shine: 0, t: s.uv, tex: atlas(), leaves: true } }
const box = draws => { const e = edges(...draws); return { min: [e.min[0], Math.max(e.min[1], -0.3), e.min[2]], max: e.max } }
const four = (w, h, parts) => { const a = w / 2 - 2, b = h / 2 - 2, all = new Uint8Array(w * h * 3).fill(255); parts.forEach((make, i) => { const part = make(a, b), x = i % 2 * (a + 4), y = (i >> 1) * (b + 4); for (let r = 0; r < b; r++) all.set(part.subarray(r * a * 3, (r + 1) * a * 3), ((y + r) * w + x) * 3) }); return writePng(w, h, all) }
const FRONT = [-0.25, 0.12, -1], SIDE = [0.9, 0.25, -0.55]
function paint(forms, sees) {
  const W = 840, H = 640, main = leafy(forms[0].make(true)), all = box([main]), wide = Math.max(all.max[0], -all.min[0], 0.5), who = person(-wide - 0.6), whole = (from, w, h) => { const d = [main, ...who]; return view(d, box(d), from, w, h, { arrow: false }) }
  const high = all.max[1], crown = { min: [all.min[0] * 0.6, high * 0.5, all.min[2] * 0.6], max: [all.max[0] * 0.6, high, all.max[2] * 0.6] }, foot = { min: [-1.5, 0, -1.5], max: [1.5, Math.min(3, high), 1.5] }, near = (b, from, w, h) => view([main], b, from, w, h, { arrow: false, margin: 1.02 })
  if (sees === 'whole') return writePng(W, H, whole(FRONT, W, H)); if (sees === 'crown') return writePng(W, H, near(crown, FRONT, W, H)); if (sees === 'foot') return writePng(W, H, near(foot, FRONT, W, H)); if (sees === 'top') return writePng(W, H, whole([0, 1, 0.0001], W, H)); if (sees === 'below') return writePng(W, H, near(crown, [-0.3, -0.75, -0.6], W, H))
  // All variants side by side, and the simple form that is drawn from some 45 metres on.
  const row = (fine) => { let x = 0; return (forms.length > 1 ? forms : [forms[0], forms[0]]).map((f, k, l) => { const s = f.make(fine), e = box([leafy(s)]), half = Math.max(e.max[0], -e.min[0]); x += k ? half : 0; const d = leafy(s, [-x, 0, 0]); x += half * 1.05; return l.length > 1 && forms.length === 1 && k ? null : d }).filter(Boolean) }, line = (fine, w, h) => { const d = row(fine); return view(d, box(d), FRONT, w, h, { arrow: false }) }
  return four(W, H, [(w, h) => whole(FRONT, w, h), (w, h) => near(crown, SIDE, w, h), (w, h) => forms.length > 1 ? line(true, w, h) : whole(SIDE, w, h), (w, h) => line(false, w, h)])
}

/// A plant. {mesh, facts:{fine, coarse, high, wide, notes}, picture}
export function plant({ recipe, kind = 'added', sees = 'all', picture = true }) {
  const { parts, notes: said } = readParts(recipe.parts ?? []), notes = [...said], fine = parts.length ? meshOf(parts, false) : null, coarse = parts.length ? meshOf(parts, true) : null, mesh = fine && { fine: fine.mesh, coarse: coarse.mesh }, forms = formsFrom(recipe, mesh, kind), counts = forms.map(trianglesOf), most = { fine: Math.max(...counts.map(c => c.fine)), coarse: Math.max(...counts.map(c => c.coarse)) }
  const less = recipe.grows === 'tree' ? 'Lower "clouds" or "cards" and make "card_size" larger' : recipe.grows === 'palm' ? 'Lower "leaves" or "fruits"' : recipe.grows === 'banana' ? 'Lower "stems" or "leaves"' : 'Use fewer "cards" in the clusters', why = fine?.triangles ? `, or use fewer and simpler parts (they have ${fine.triangles})` : ''
  if (most.fine > MOST_FINE) throw no(`The plant has ${Math.round(most.fine)} triangles. At most ${MOST_FINE} are possible, for hundreds of them stand in one picture on a phone. ${less}${why}.`)
  if (most.coarse > MOST_COARSE) throw no(`From far away the plant still has ${Math.round(most.coarse)} triangles. At most ${MOST_COARSE} are possible. ${less}${why}.`)
  const one = forms[0].make(true), e = edges({ p: one.position }), high = e.max[1], wide = Math.max(...[0, 2].map(k => Math.max(e.max[k], -e.min[k]))) * 2
  if (high < 0.1) throw no('There is nothing above the ground. y goes up, the ground is y = 0.'); if (e.min[1] > 0.15) notes.push(`The lowest point is ${e.min[1].toFixed(2)} m above the ground: it floats.`)
  // What hangs in the air: no leaf, no stem and no other part is near.
  const bare = formsFrom({ ...recipe, parts: undefined }, null, kind)[0].make(true).position, touches = (a, b) => [0, 1, 2].every(k => a.min[k] - 0.06 < b.max[k] && b.min[k] - 0.06 < a.max[k]), held = new Set(), boxes = fine?.boxes ?? []
  boxes.forEach((b, i) => { if (b.min[1] < 0.1) return held.add(i); for (let k = 0; k < bare.length; k += 3) if ([0, 1, 2].every(q => bare[k + q] > b.min[q] - 0.4 && bare[k + q] < b.max[q] + 0.4)) return held.add(i) }); for (let more = true; more;) { more = false; boxes.forEach((b, i) => { if (!held.has(i) && boxes.some((o, j) => held.has(j) && touches(b, o))) { held.add(i); more = true } }) }
  const loose = [...new Set(boxes.filter((b, i) => !held.has(i)).map(b => `"${b.name}"`))]; if (loose.length) notes.push(`In the air, near no stem and no leaf: ${loose.slice(0, 8).join(', ')}. ${recipe.grows === 'palm' ? 'The top of the trunk leans: look at the picture for where it is.' : 'Move them to the plant.'}`)
  return { mesh, facts: { fine: Math.round(most.fine), coarse: Math.round(most.coarse), high: Math.round(high * 10) / 10, wide: Math.round(wide * 10) / 10, notes }, picture: picture ? paint(forms, sees) : null }
}

// ---- Houses: a sketch of a short street. The game itself draws finer walls on the real outlines of the map.
function street(s) {
  const P = [], wall = k => s.walls[k % s.walls.length], put = (shape, more) => P.push({ shape, finish: 'matte', ...more }), box = (size, at, color, more) => put('box', { size, at, color, ...more }), over = Math.max(s.roof_overhang, 0.02)
  const house = (x, k, floors, roof, w = 8, d = 7) => {
    const h = floors * 3, c = wall(k), porch = k / 4 < s.porches; box([w, h, d], [x, h / 2, 0], c); box([w + 0.04, 0.45, d + 0.04], [x, 0.22, 0], s.foot)
    for (let f = 0; f < floors; f++) for (const q of [-1, 0, 1]) { const door = !f && !q, wide = door ? 1 : s.tall_windows ? 0.95 : 1.25, high = door ? 2.1 : s.tall_windows ? 1.8 : 1.15, y = door ? 1.05 : f * 3 + (s.tall_windows ? 1.5 : 1.6), at = x + q * w * 0.3; box([wide + 0.16, high + 0.16, 0.08], [at, y, -d / 2], s.frames); if (door) box([wide, high, 0.1], [at, y, -d / 2 - 0.01], s.wood); else { box([wide, high, 0.1], [at, y, -d / 2 - 0.01], '#39464d'); if (s.window_bars) for (const b of [-0.3, 0, 0.3]) box([0.03, high, 0.12], [at + b * wide, y, -d / 2 - 0.02], '#d5d2c8'); if (s.tall_windows) for (const e of [-1, 1]) box([0.42, high, 0.06], [at + e * (wide / 2 + 0.26), y, -d / 2 - 0.03], s.frames); if (s.sunshades) box([wide + 0.5, 0.08, 0.55], [at, y + high / 2 + 0.16, -d / 2 - 0.27], c) } }
    if (roof === 'flat') { box([w, 0.15, d], [x, h + 0.05, 0], s.flat_roof); for (const e of [-1, 1]) { box([w, s.roof_wall, 0.15], [x, h + s.roof_wall / 2, e * (d / 2 - 0.07)], c); box([0.15, s.roof_wall, d], [x + e * (w / 2 - 0.07), h + s.roof_wall / 2, 0], c) } if (k / 4 < s.water_tanks) put('cylinder', { radius: 0.55, height: 1.2, at: [x + w * 0.25, h + 1.1, d * 0.2], color: '#26292b' }) }
    else { const up = (d / 2) * s.roof_steepness, colours = roof === 'metal' ? s.metal_roofs : s.tile_roofs, t = 0.14, run = d / 2 + over, drop = over * s.roof_steepness; put('extrude', { axis: 'x', outline: [[-d / 2, h], [d / 2, h], [0, h + up]], depth: w, at: [x, 0, 0], color: c }); for (const e of [-1, 1]) put('extrude', { axis: 'x', outline: [[0, h + up], [e * run, h - drop], [e * run, h - drop + t], [0, h + up + t]], depth: w + over * 2, at: [x, 0, 0], color: colours[k % colours.length] }); box([w + over * 2, 0.1, 0.06], [x, h - drop + 0.04, -run], s.wood) }
    if (porch) { box([w * 0.55, 0.12, 2], [x, 2.55, -d / 2 - 1], roof === 'flat' ? s.flat_roof : s.tile_roofs[k % s.tile_roofs.length]); for (const e of [-1, 1]) put('cylinder', { radius: 0.11, height: 2.5, at: [x + e * w * 0.25, 1.25, -d / 2 - 1.85], color: c }); box([w * 0.6, 0.3, 2.1], [x, 0.15, -d / 2 - 1], s.foot) }
  }
  house(-15.5, 0, 1, 'tiles'); house(-5, 1, 2, 'flat'); house(5.5, 2, 2, 'tiles'); house(15.5, 3, 1, 'metal', 6.5); box([44, 0.02, 5], [0, 0.005, -8.5], s.earth)
  s.walls.forEach((c, k) => box([2, 1.6, 0.2], [(k - (s.walls.length - 1) / 2) * 2.2, 0.8, -12], c)); return P
}
export function houses({ recipe }) { const { glb } = build(readRecipe({ name: 'street', what: 'other', parts: street(recipe) })), { draws } = readGlb(glb, { most: 1e6 }), b = edges(...draws); return { picture: writePng(840, 480, view(draws, b, [-0.28, 0.42, -1], 840, 480, { arrow: false, margin: 1.02 })) } }
/// For a test: every plant of the beginning can be built and drawn.
export const first = (id, picture) => plant({ recipe: recipeOf(id), kind: 'broad', picture })
