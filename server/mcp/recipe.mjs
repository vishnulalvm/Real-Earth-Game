// Reads what an AI sent: a list of parts. Everything is checked here, so that the builder can trust it. A mistake becomes one sentence that says which part it is and what to write instead.
import { COPIES, LARGE, PARTS, no } from './limits.mjs'

/// What people have, as on the page /give.
export const WHAT = ['bicycle', 'motorbike', 'car', 'auto', 'dog', 'cow', 'other'], RIDDEN = ['bicycle', 'motorbike']
export const SHAPES = ['box', 'sphere', 'cylinder', 'cone', 'capsule', 'torus', 'tube', 'lathe', 'extrude', 'wheel'], FINISH = ['matte', 'satin', 'shiny', 'metal', 'glass', 'glow'], MOVES = ['steer', 'pedals', 'front_wheel', 'back_wheel'], STYLES = ['spokes', 'alloy', 'disc']
const NAMED = { white: '#ffffff', black: '#111111', grey: '#808080', gray: '#808080', silver: '#c0c0c0', red: '#c81e1e', green: '#2e8b3a', blue: '#1f5fbf', yellow: '#f2c318', orange: '#ee7d1a', brown: '#6b4226', pink: '#e88aa8', purple: '#6f3fa0', navy: '#1c2a56', beige: '#d8c9a3', cream: '#f3ead2', gold: '#c9a227', maroon: '#6e1423', teal: '#1f8a8a', cyan: '#35b8d0' }
/// Words that an AI knows from three.js and other programs, and what they are here.
const ALSO = { position: 'at', center: 'at', centre: 'at', pos: 'at', rotation: 'turn', rotate: 'turn', rot: 'turn', colour: 'color', material: 'finish', dimensions: 'size', label: 'name', type: 'shape', length: 'height', tubeRadius: 'tube_radius', radiusTop: 'radius2', radius_top: 'radius2', radiusBottom: 'radius', radius_bottom: 'radius', path: 'points', group: 'moves' }
/// What each shape needs (!) and may have. All of them may have the words in COMMON.
const COMMON = ['shape', 'name', 'at', 'turn', 'scale', 'color', 'finish', 'repeat', 'mirror', 'moves'], HAS = {
  box: ['size!', 'round'], sphere: ['size', 'radius'], cylinder: ['radius!', 'radius2', 'height', 'axis', 'from', 'to'], cone: ['radius!', 'radius2', 'height', 'axis', 'from', 'to'], capsule: ['radius!', 'radius2', 'height', 'axis', 'from', 'to'],
  torus: ['radius!', 'tube_radius!', 'axis!', 'arc'], tube: ['points!', 'radius', 'radii', 'smooth', 'closed'], lathe: ['profile!', 'axis', 'smooth'], extrude: ['outline!', 'depth!', 'axis!', 'smooth'], wheel: ['radius!', 'width!', 'style', 'spokes', 'rim_color'],
}
/// Text of an AI that the visitor will see: one line, no signs that turn or hide text.
export const tidy = (v, most) => typeof v === 'string' ? [...v.slice(0, 500).normalize('NFC').replace(/[\p{Cc}\p{Co}\p{Cn}\p{Cs}<>&"`]|(?![\u200c\u200d])\p{Cf}/gu, ' ').replace(/(\p{M}{4})\p{M}+/gu, '$1').replace(/\s+/g, ' ').trim()].slice(0, most).join('').trim() : ''
const isNumber = v => typeof v === 'number' && Number.isFinite(v), show = v => { const t = JSON.stringify(v) ?? 'nothing'; return t.length > 60 ? `${t.slice(0, 57)}...` : t }
export const readName = v => { const name = tidy(v, 40); if (!name) throw no('"name" is missing. Say how the thing is called in the game, for example "Red bicycle".'); return name }
export const readWhat = v => { if (v === undefined) return 'other'; if (!WHAT.includes(v)) throw no(`"what" must be one of ${WHAT.join(', ')}. Only bicycle and motorbike can be ridden. For anything else write other.`); return v }
export function readLength(v) { if (v === undefined || v === null) return null; if (!isNumber(v) || v < 0.05 || v > LARGE) throw no(`"length" must be a number of metres from 0.05 to ${LARGE}, for example 1.8. It is ${show(v)}.`); return v }

function part(raw, i, notes) {
  const named = raw && typeof raw === 'object' && typeof raw.name === 'string' ? ` ("${tidy(raw.name, 40)}")` : '', who = `parts[${i}]${named}`, bad = text => no(`${who}: ${text}`)
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw bad('each part must be an object such as {"shape":"box","size":[1,0.5,2],"at":[0,0.25,0],"color":"#c81e1e"}.')
  // Without a prototype, so that a word like __proto__ is a word like any other.
  const q = Object.create(null); for (const [k, v] of Object.entries(raw)) { if (v === null || v === undefined) continue; q[Object.hasOwn(ALSO, k) && !(ALSO[k] in raw) ? ALSO[k] : k] = v }
  if (q.shape === 'box' && q.size === undefined && [q.width, q.height, q.depth].every(isNumber)) { q.size = [q.width, q.height, q.depth]; delete q.width; delete q.height; delete q.depth }
  if (!SHAPES.includes(q.shape)) throw bad(`"shape" must be one of ${SHAPES.join(', ')}. It is ${show(q.shape)}.`)
  const has = HAS[q.shape], may = [...COMMON, ...has.map(k => k.replace('!', ''))], off = Object.keys(q).filter(k => !may.includes(k)); if (off.length) notes.push(`${who}: ${off.slice(0, 4).map(k => `"${tidy(k, 20)}"`).join(', ')} ${off.length > 1 ? 'are' : 'is'} not known for a ${q.shape} and was not used. A ${q.shape} has: ${has.map(k => k.replace('!', '')).join(', ')}.`)
  // ---- Numbers
  const one = (k, lo, hi, or) => { const v = q[k]; if (v === undefined && or !== undefined) return or; if (!isNumber(v)) throw bad(`"${k}" must be one number of metres. It is ${show(v)}.`); if (v < lo || v > hi) throw bad(`"${k}" must be from ${lo} to ${hi}. It is ${show(v)}. All lengths are in metres, not in centimetres.`); return v }
  const three = (k, or, lo = -LARGE, hi = LARGE, say = 'three numbers in metres [x, y, z]') => { const v = q[k]; if (v === undefined && or !== undefined) return or; if (!Array.isArray(v) || v.length !== 3 || !v.every(isNumber)) throw bad(`"${k}" must be ${say}. It is ${show(v)}.`); if (v.some(c => c < lo || c > hi)) throw bad(`"${k}" must have numbers from ${lo} to ${hi}${say.includes('metres') ? ' metres' : ''}. It is ${show(v)}.`); return [...v] }
  const list = (k, n, least, most, lo, say) => { const v = q[k]; if (!Array.isArray(v) || v.length < least || v.length > most) throw bad(`"${k}" must be a list of ${least} to ${most} points, ${say}.`); v.forEach((p, j) => { if (!Array.isArray(p) || p.length !== n || !p.every(c => isNumber(c) && Math.abs(c) <= LARGE)) throw bad(`${k}[${j}] must be ${n} numbers in metres, ${say}. It is ${show(p)}.`); if (lo !== null && p[0] < lo) throw bad(`${k}[${j}]: the radius must not be negative. It is ${show(p)}.`) }); return v.map(p => [...p]) }
  const pick = (k, all, or) => { const v = q[k]; if (v === undefined) return or; if (!all.includes(v)) throw bad(`"${k}" must be one of ${all.join(', ')}. It is ${show(v)}.`); return v }
  const colour = (k, or) => { const v = q[k]; if (v === undefined) return or; if (typeof v === 'string') { const t = v.trim().toLowerCase(); if (/^#[\da-f]{6}$/.test(t)) return t; if (/^#[\da-f]{3}$/.test(t)) return `#${[...t.slice(1)].map(c => c + c).join('')}`; if (Object.hasOwn(NAMED, t)) return NAMED[t] } throw bad(`"${k}" must be a colour such as "#c81e1e". It is ${show(v)}.`) }
  for (const k of has.filter(k => k.endsWith('!')).map(k => k.slice(0, -1))) if (q[k] === undefined) throw bad(`a ${q.shape} needs "${k}".`)
  const o = { shape: q.shape, name: tidy(q.name, 40), at: three('at', [0, 0, 0]), turn: three('turn', [0, 0, 0], -3600, 3600, 'three angles in degrees [x, y, z]'), scale: three('scale', [1, 1, 1], 0.01, 100, 'three factors [x, y, z]'), color: colour('color', '#b4b6b8'), finish: pick('finish', FINISH, 'satin'), moves: pick('moves', MOVES, null) }
  // ---- What only some have
  const T = 0.0005
  if (o.shape === 'box') { o.size = three('size', undefined, T, LARGE); o.round = q.round === undefined ? null : one('round', 0, LARGE) }
  else if (o.shape === 'sphere') { if (q.size === undefined && q.radius === undefined) throw bad('a sphere needs "radius", or "size" [x, y, z] when it is longer to one side.'); o.size = q.size !== undefined ? three('size', undefined, T, LARGE) : Array(3).fill(one('radius', T, LARGE) * 2) }
  else if (['cylinder', 'cone', 'capsule'].includes(o.shape)) {
    o.radius = one('radius', T, LARGE); o.radius2 = one('radius2', 0, LARGE, o.shape === 'cone' ? 0 : o.radius); if (o.shape === 'capsule') o.radius2 = Math.max(o.radius2, T)
    if (q.from !== undefined || q.to !== undefined) { o.from = three('from'); o.to = three('to'); if (q.height !== undefined || q.axis !== undefined) notes.push(`${who}: "height" and "axis" were not used, for "from" and "to" say already where it goes.`); o.height = Math.hypot(...o.from.map((v, j) => v - o.to[j])); if (o.height < T) throw bad('"from" and "to" are the same place.') }
    else { if (q.height === undefined) throw bad(`a ${o.shape} needs "height" (and "axis"), or the two ends "from" and "to".`); o.height = one('height', T, LARGE); o.axis = pick('axis', ['x', 'y', 'z'], 'y') }
  } else if (o.shape === 'torus') { o.radius = one('radius', T, LARGE); o.tube = one('tube_radius', T, LARGE); if (o.tube > o.radius) throw bad('"tube_radius" is the thickness of the ring, so it must be smaller than "radius".'); o.axis = pick('axis', ['x', 'y', 'z']); o.arc = null; if (q.arc !== undefined) { const a = q.arc; if (!Array.isArray(a) || a.length !== 2 || !a.every(v => isNumber(v) && Math.abs(v) <= 720) || Math.abs(a[1] - a[0]) < 1) throw bad(`"arc" must be two angles in degrees, for example [20, 160]. It is ${show(a)}.`); if (Math.abs(a[1] - a[0]) < 359.5) o.arc = [...a] } }
  else if (o.shape === 'tube') {
    o.points = list('points', 3, 2, 60, null, 'each [x, y, z]'); o.points = o.points.filter((p, j, l) => !j || Math.hypot(...p.map((v, k) => v - l[j - 1][k])) > T); if (o.points.length < 2) throw bad('"points" are all at the same place.'); const r = q.radii ?? q.radius; if (r === undefined) throw bad('a tube needs "radius", or "radii" with one number for each point.'); if (Array.isArray(r)) { if (r.length !== q.points.length || !r.every(v => isNumber(v) && v >= T && v <= LARGE)) throw bad(`"radii" needs one number of metres for each of the ${q.points.length} points, each at least ${T}. It has ${r.length}.`); if (o.points.length !== q.points.length) throw bad('two points that follow each other are at the same place. Take one of them out.'); o.radius = [...r] } else o.radius = one('radius', T, LARGE)
    o.soft = q.smooth !== false; o.closed = q.closed === true && o.points.length > 2
  } else if (o.shape === 'lathe') { o.profile = list('profile', 2, 2, 60, 0, 'each [radius, height]'); if (!o.profile.some(p => p[0] > T)) throw bad('"profile" has no radius at all.'); o.axis = pick('axis', ['x', 'y', 'z'], 'y'); o.soft = q.smooth === true }
  else if (o.shape === 'extrude') { o.axis = pick('axis', ['x', 'y', 'z']); o.outline = list('outline', 2, 3, 80, null, { x: 'each [z, y], as seen from the side', y: 'each [x, z], as seen from above', z: 'each [x, y], as seen from the front' }[o.axis]); o.depth = one('depth', T, LARGE); o.soft = q.smooth === true }
  else { o.radius = one('radius', 0.01, 5); o.width = one('width', 0.005, 3); if (o.width > o.radius * 2) throw bad('"width" of a wheel is how broad the tyre is, so it must be smaller than twice the "radius".'); o.style = pick('style', STYLES, 'spokes'); o.spokes = Math.round(one('spokes', 3, 48, o.style === 'alloy' ? 5 : 20)); o.rim = colour('rim_color', '#b9bcc0'); if (q.color === undefined) o.color = '#1b1b1d' }
  // ---- Copies
  if (q.mirror !== undefined) { if (!['x', 'z', 'xz'].includes(q.mirror)) throw bad(`"mirror" must be "x" (a copy on the other side, left and right), "z" (front and back) or "xz" (all four). It is ${show(q.mirror)}.`); o.mirror = q.mirror }
  if (q.repeat !== undefined) { const r = q.repeat; if (!r || typeof r !== 'object' || Array.isArray(r)) throw bad('"repeat" must be {"count":5,"step":[0,0,0.2]} or {"count":8,"around":"y"}.'); if (!Number.isInteger(r.count) || r.count < 1 || r.count > 200) throw bad(`"repeat.count" must be a whole number from 1 to 200: how many there are in the end. It is ${show(r.count)}.`)
    const trio = (k, v) => { if (!Array.isArray(v) || v.length !== 3 || !v.every(c => isNumber(c) && Math.abs(c) <= LARGE)) throw bad(`"repeat.${k}" must be three numbers in metres [x, y, z]. It is ${show(v)}.`); return [...v] }
    if (r.around !== undefined) { if (!['x', 'y', 'z'].includes(r.around)) throw bad(`"repeat.around" must be "x", "y" or "z". It is ${show(r.around)}.`); if (r.angle !== undefined && !(isNumber(r.angle) && Math.abs(r.angle) <= 360)) throw bad('"repeat.angle" must be degrees from one copy to the next, for example 45.'); o.repeat = { count: r.count, around: r.around, center: r.center === undefined ? [0, 0, 0] : trio('center', r.center), angle: r.angle ?? 360 / r.count } }
    else { if (r.step === undefined) throw bad('"repeat" needs "step" [x, y, z], how far it is from one copy to the next, or "around" for a circle.'); o.repeat = { count: r.count, step: trio('step', r.step) } } }
  return o
}
/// {name, what, length, parts, notes}: clean, or an error with a sentence.
export function readRecipe(raw) {
  const notes = [], name = readName(raw.name), what = readWhat(raw.what), length = readLength(raw.length); let list = raw.parts; if (typeof list === 'string') try { list = JSON.parse(list) } catch { /* said below */ }
  if (!Array.isArray(list) || !list.length) throw no('"parts" is missing. It is a list of shapes, for example [{"shape":"box","size":[1,0.5,2],"at":[0,0.25,0],"color":"#c81e1e"}]. Call read_guide first to see how good things are built.')
  if (list.length > PARTS) throw no(`There are ${list.length} parts. At most ${PARTS} are possible. Use "repeat" and "mirror", or leave out what nobody sees.`)
  const parts = list.map((p, i) => part(p, i, notes)), all = parts.reduce((n, p) => n + (p.repeat?.count ?? 1) * (p.mirror === 'xz' ? 4 : p.mirror ? 2 : 1), 0); if (all > COPIES) throw no(`With all copies there are ${all} parts. At most ${COPIES} are possible. Lower "repeat.count".`)
  return { name, what, length, parts, notes }
}

/// A recipe with changes: `q` as in change_asset. The raw parts stay as the AI wrote them, so that it finds them again.
export function changed(old, q) {
  const r = { name: q.name ?? old.name, what: q.what ?? old.what, length: q.length === undefined ? old.length : q.length, parts: old.parts.map(p => ({ ...p })) }, list = (k) => { const v = typeof q[k] === 'string' ? (() => { try { return JSON.parse(q[k]) } catch { return null } })() : q[k]; if (v === undefined || v === null) return []; if (!Array.isArray(v)) throw no(`"${k}" must be a list.`); return v }
  const names = () => [...new Set(r.parts.map(p => p.name).filter(Boolean))].slice(0, 60).map(n => `"${tidy(n, 40)}"`).join(', ') || 'none: no part has a name', find = (n, k) => { if (typeof n !== 'string' || !n) throw no(`"${k}" needs the name of a part. The names are ${names()}.`); const l = r.parts.filter(p => p.name === n); if (!l.length) throw no(`No part has the name "${tidy(n, 40)}". The names are ${names()}.`); return l }
  if (q.parts !== undefined) r.parts = q.parts
  else {
    for (const n of list('remove')) { find(n, 'remove'); r.parts = r.parts.filter(p => p.name !== n) }
    for (const e of list('edit')) { if (!e || typeof e !== 'object') throw no('"edit" is a list such as [{"name":"frame","color":"#1f5fbf"}].'); const { name, new_name, ...more } = e; for (const p of find(name, 'edit')) { /* One radius in the place of many, or of a size. */ if (more.radius !== undefined) { if (more.radii === undefined) delete p.radii; if (more.size === undefined && p.shape === 'sphere') delete p.size } Object.assign(p, more); if (new_name) p.name = new_name } }
    for (const c of list('recolor')) { const a = String(c?.from ?? '').toLowerCase(), b = c?.to; if (!a || !b) throw no('"recolor" is a list such as [{"from":"#c81e1e","to":"#1f5fbf"}].'); let n = 0; for (const p of r.parts) for (const k of ['color', 'colour', 'rim_color']) if (String(p[k] ?? '').toLowerCase() === a) { p[k] = b; n++ } if (!n) throw no(`No part has the colour ${tidy(a, 20)}. The colours are ${[...new Set(r.parts.map(p => p.color).filter(Boolean))].slice(0, 30).join(', ')}.`) }
    r.parts.push(...list('add')) }
  return r
}
