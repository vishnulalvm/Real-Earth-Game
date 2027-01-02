// What an AI makes works in the game: the examples of the guide are driven, live and are held, a mistake gets the exact part that is missing, and the lists carry what a thing can do. Everything is invented.
import test from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { readLife } from '../../src/assets/life.ts'
import { asking, box, file, newKey, opened, partsIn } from './asking.mjs'
import { HOUSE, POND, X, Y, spot, world } from './makers.mjs'
import { adopt, build } from '../mcp/build.mjs'
import { EXAMPLES } from '../mcp/examples.mjs'
import { readGlb } from '../mcp/glb.mjs'
import { INSTRUCTIONS, TOPICS, guide } from '../mcp/guide.mjs'
import { changed, readRecipe } from '../mcp/recipe.mjs'
import { TOOLS } from '../mcp/tools.mjs'

const near = (a, b, by = 0.03, why = '') => assert(Math.abs(a - b) <= by, `${why} ${a} is not ${b}`), nears = (a, b, by, why) => b.forEach((v, i) => near(a[i], v, by, `${why ?? ''}[${i}]`))
/// Builds it, and looks whether the game can read what it can do, and finds the same in the file.
function made(raw) { const { glb, facts } = build(readRecipe(raw)), g = readGlb(glb, { most: 1e6 }), [first] = g.json.nodes; assert.deepEqual(readLife(facts.life), facts.life); assert.deepEqual(first.extras?.life ?? null, facts.life); return { glb, g, facts, life: facts.life, notes: facts.notes, nodes: g.json.nodes, bones: g.json.nodes.filter(n => n.extras?.bone) } }
const without = (key, re, more = {}) => ({ ...EXAMPLES[key], ...more, parts: EXAMPLES[key].parts.filter(p => !re.test(p.name)) }), each = (key, f) => ({ ...EXAMPLES[key], parts: EXAMPLES[key].parts.map(p => f({ ...p })) })
/// The parts that the notes tell to add, as an AI would take them out.
const fixes = notes => notes.flatMap(n => [...n.matchAll(/\{"name".*?\}(?=[ .,;]|$)/g)].map(m => JSON.parse(m[0])))
const nodeOf = (nodes, turns) => nodes.filter(n => n.extras?.turns === turns)

test('each plan of the guide has a whole example that builds without a note', () => {
  for (const about of ['car', 'truck', 'van', 'auto', 'bus', 'boat', 'animal', 'bird', 'hunter', 'pet', 'gun', 'house']) {
    assert(TOPICS.includes(about), about); const said = guide(about), { parts, ...head } = EXAMPLES[about]; assert.deepEqual(partsIn(said), parts, about); for (const [k, v] of Object.entries(head)) assert(said.includes(`"${k}":${JSON.stringify(v)}`), `${about} ${k}`)
    const m = made(EXAMPLES[about]); assert.deepEqual(m.notes, [], about); assert(m.g.draws.length <= 60, `${about}: ${m.g.draws.length} draws`); assert(m.g.triangles < 40_000, about); assert(!/cannot be driven|does not move|only stands/.test(said), about); assert(said.length < 7500, `${about}: ${said.length}`) }
  for (const w of ['driven', 'Alive', 'hunt', 'pet', 'Held', 'lit at night', 'stand there', 'read_guide', '"about"']) assert(INSTRUCTIONS.slice(0, 500).toLowerCase().includes(w.toLowerCase()), w); for (const t of ['hunter', 'pet', 'boat', 'gun']) assert(guide().includes(t), t)
  const props = n => TOOLS.find(t => t.name === n).inputSchema.properties; for (const n of ['make_asset', 'change_asset']) { assert.equal(props(n).pet.type, 'boolean'); assert.equal(props(n).hunts.type, 'boolean'); for (const w of ['truck', 'van', 'boat', 'bird', 'gun']) assert(props(n).what.enum.includes(w)) }
})

test('what is driven: wheels, seats, steering wheel and size come from its parts', () => {
  const want = { car: [2.5, 0.3, 4], van: [null, null, 7], truck: [null, null, 1], auto: [null, 0.2, 2], bus: [null, 0.5, 7] }
  for (const [kind, [base, wheel, seats]] of Object.entries(want)) {
    const { life: l, nodes, facts } = made(EXAMPLES[kind]); assert.equal(l.is, 'drive'); assert.equal(l.kind, kind); if (base) near(l.base, base, 0.25, kind); if (wheel) near(l.wheel, wheel, 0.02, kind); assert(l.seats.length >= Math.min(seats, 7) - 1 && l.seats.length <= 7, `${kind}: ${l.seats.length} seats`); assert(!('draft' in l))
    // The hands reach the wheel, the head is under the roof, and the feet are over the floor.
    const [hx, hy, hz, rake, round] = l.helm; assert(Math.hypot(hy - l.seat[1], hz - l.seat[2]) < 0.75, kind); near(hx, l.seat[0], 0.05); assert(hz < l.seat[2], kind); assert(rake >= 0 && rake < 1.4); assert(round > 0.1 && round < 0.45); assert(l.seat[1] + 0.85 < l.box.high + 0.1, kind); assert(l.seat[1] - l.floor > 0.2 && l.seat[1] - l.floor < 0.75, `${kind}: ${l.seat[1] - l.floor}`)
    near(l.box.front + l.box.back, facts.size[2], 0.12, kind); for (const s of l.seats) { assert(Math.abs(s[0]) < l.box.wide, `${kind}: ${s}`); assert(s[2] > -l.box.front && s[2] < l.box.back) } assert(facts.rider.seat >= 0.3 && facts.rider.seat <= 1.6)
    // Zero is between the axles. The front ones steer and roll, the back ones roll.
    const steer = nodeOf(nodes, 'steer'), roll = nodeOf(nodes, 'roll'); assert.equal(steer.length, kind === 'auto' ? 1 : 2, kind); for (const s of steer) near(s.translation[2], -l.base / 2, 0.01, kind); assert(roll.length >= 2 && roll.every(r => r.extras.r > 0.1)); assert.equal(nodeOf(nodes, 'helm').length, 1, kind); assert.equal(l.bars, kind === 'auto') }
  const b = made(EXAMPLES.boat).life; assert.equal(b.kind, 'boat'); assert.equal(b.wheel, 0); assert(b.draft > 0.05 && b.draft < 0.6); assert(b.seats.length >= 1); near(b.base, (b.box.front + b.box.back) * 0.6, 0.02)
})

/// A bus such as an AI made it before the game could drive one: benches from a bent outline, rows by "repeat", two axles, double wheels at the back.
const bench = (z, x, wide, count) => ({ name: 'seat', shape: 'extrude', color: '#2f4c74', axis: 'x', outline: [[0, 1.49], [0, 1.57], [0.37, 1.55], [0.47, 2.14], [0.51, 2.2], [0.56, 2.18], [0.46, 1.45], [0.25, 1.44], [0.25, 1.09], [0.2, 1.09], [0.2, 1.45]].map(([a, y]) => [+(a + z).toFixed(3), y]), depth: wide, at: [x, 0, 0], ...(count > 1 && { repeat: { count, step: [0, 0, 0.74] } }) })
const BUS = { name: 'City bus', what: 'bus', parts: [
  { name: 'floor', shape: 'box', size: [2.43, 0.05, 10.8], at: [0, 1.075, 0.05] }, { name: 'side', shape: 'box', size: [0.05, 1, 11], at: [1.245, 1, 0], mirror: 'x', color: '#a3282b' }, { name: 'roof', shape: 'box', size: [2.5, 0.1, 11.2], at: [0, 3.3, 0] }, { name: 'post', shape: 'box', size: [0.05, 1.9, 0.1], at: [1.2, 2.35, -5], mirror: 'xz' },
  { name: 'wheel', shape: 'wheel', radius: 0.5, width: 0.27, at: [1.075, 0.5, -3.44], style: 'disc', mirror: 'x' }, { name: 'wheel', shape: 'wheel', radius: 0.5, width: 0.27, at: [1.075, 0.5, 2.2], style: 'disc', mirror: 'x' }, { name: 'inner wheel', shape: 'cylinder', moves: 'back_wheel', radius: 0.5, height: 0.25, axis: 'x', at: [0.76, 0.5, 2.2], mirror: 'x' },
  { name: 'steering wheel', shape: 'torus', radius: 0.23, tube_radius: 0.015, axis: 'y', at: [0.77, 1.95, -4.58], turn: [28.6, 0, 0], moves: 'steer' }, { name: 'driver seat', shape: 'box', size: [0.5, 0.15, 0.47], at: [0.77, 1.525, -4.215] }, { name: 'steering column', shape: 'cylinder', radius: 0.025, from: [0.77, 1.085, -5.05], to: [0.77, 1.935, -4.588] }, { name: 'driver pedestal', shape: 'box', size: [0.28, 0.4, 0.26], at: [0.77, 1.27, -4.22] }, { name: 'driver backrest', shape: 'box', size: [0.5, 0.64, 0.1], at: [0.77, 1.9, -3.93] },
  bench(-3.7, 0.595, 1.19, 12), bench(-4.35, -0.795, 0.79, 2), bench(-1.7, -0.795, 0.79, 7) ] }
test('a bus from before, made by another AI, is driven with the numbers of its own parts', () => {
  const { life: l, nodes, notes } = made(BUS); assert.deepEqual(notes, []); assert.equal(l.kind, 'bus'); near(l.base, 5.64); near(l.wheel, 0.5); near(l.half, 1.075); nears(l.seat, [0.77, 1.65, -3.51], 0.1); near(l.floor, 1.1); nears(l.helm, [0.77, 1.95, -3.96, 0.499, 0.24], 0.03); assert.equal(l.seats.length, 7); assert(l.seats.every(s => s[3] === 0)); near(l.box.wide, 1.26, 0.03); assert.equal(nodeOf(nodes, 'steer').length, 2)
  // Two rows that look at each other, and a bench along the side.
  const { life: v } = made({ ...EXAMPLES.van, parts: [...EXAMPLES.van.parts.filter(p => !/bench|back seat|passenger/.test(p.name)), { name: 'side bench', shape: 'box', size: [0.4, 0.1, 1.4], at: [0.6, 0.85, 0.6] }] }); const side = v.seats.filter(s => s[3] !== 0); assert(side.length >= 2, JSON.stringify(v.seats)); for (const s of side) near(s[3], -Math.PI / 2)
})

test('a vehicle with a mistake: the note holds the part that is missing, and with it all is well', () => {
  for (const [key, re, say] of [['car', /^front wheel/, /front wheels are missing/], ['car', /^back wheel/, /back wheels are missing/], ['bus', /^front wheel/, /front wheels are missing/], ['car', /^driver seat/, /driver/], ['truck', /^driver seat/, /driver/], ['car', /steering/, /steer/], ['auto', /handlebar|grip/, /steer/]]) {
    const whole = made(EXAMPLES[key]).life, bad = made(without(key, re)), add = fixes(bad.notes); assert(bad.notes.some(n => say.test(n)), `${key} ${re}: ${bad.notes}`); assert.equal(bad.life?.is, 'drive', `${key} ${re} can still be driven`); assert(add.length, `${key} ${re}: ${bad.notes}`)
    const good = made(changed(without(key, re), { add })); assert(!good.notes.some(n => say.test(n)), `${key} ${re}: ${good.notes}`); near(good.life.base, whole.base, 0.45, `${key} ${re}`); nears(good.life.seat, whole.seat, 0.45, `${key} ${re}`); near(good.life.wheel, whole.wheel, 0.06) }
  const none = made(without('car', /wheel$/)); assert.equal(none.life, null); assert.match(none.facts.why, /wheel/); assert(fixes([none.facts.why]).length || fixes(none.notes).length, none.facts.why); assert.equal(none.facts.rider, null)
  assert.equal(made(without('car', /steering/)).life.bars, false); assert.equal(made(without('auto', /handlebar|grip/)).life.bars, true)
  const alone = made(without('car', /passenger|back seat|bench/)); assert.equal(alone.life.seats.length, 0); assert.equal(alone.life.is, 'drive')
  const one = made(each('car', p => (p.name === 'front wheel' ? { ...p, mirror: undefined } : p))); assert(one.notes.some(n => /"mirror":"x"/.test(n)), String(one.notes)); assert.equal(one.life.is, 'drive')
  assert.match(made({ ...EXAMPLES.car, what: 'other' }).notes.join(' '), /"what":"car"/); assert.equal(made({ ...EXAMPLES.car, what: 'other' }).life, null); assert.deepEqual(made({ name: 'Toy plane', what: 'other', parts: [box(), { name: 'wheel', shape: 'wheel', radius: 0.3, width: 0.1, at: [0.5, 0.3, 0], mirror: 'x' }] }).notes, [])
})

test('small ones fly: a helicopter, a balloon and a motor glider, with what turns on them', () => {
  for (const [kind, seats, spins] of [['helicopter', 1, ['y', 'x']], ['balloon', 2, []], ['glider', 1, ['z']]]) {
    assert(TOPICS.includes(kind)); const said = guide(kind), { parts, ...head } = EXAMPLES[kind]; assert.deepEqual(partsIn(said), parts, kind); for (const [k, v] of Object.entries(head)) assert(said.includes(`"${k}":${JSON.stringify(v)}`), `${kind} ${k}`); assert(said.length < 7500, `${kind}: ${said.length}`); assert.match(said, /ONLY SMALL ONES FLY: at most \d+ m long/); assert.match(said, /tell the player/)
    const { life: l, nodes, notes, g, facts } = made(EXAMPLES[kind]), turning = nodeOf(nodes, 'spin'); assert.deepEqual(notes, [], kind); assert.equal(l.kind, kind); assert.equal(l.wheel, 0); assert.equal(l.seats.length, seats, kind); assert.deepEqual(turning.map(n => n.extras.axis), spins, kind); assert(g.draws.length <= 30); assert(g.triangles < 20_000)
    // The cabin alone bumps into things, and not the wings. The head is free, and the hands reach what steers.
    assert(l.box.wide < 1.1, `${kind}: ${l.box.wide}`); assert(l.air.wide >= l.box.wide); assert(l.air.high >= l.box.high); near(l.air.high, facts.size[1], 0.02); assert(l.seat[1] - l.floor > 0.15 && l.seat[1] - l.floor < 0.75, `${kind}: ${l.seat[1] - l.floor}`); near(l.helm[0], l.seat[0], 0.05); assert(l.helm[2] < l.seat[2]) }
  // It turns under its rotor, and the rotor around its own middle.
  const [main, tail] = nodeOf(made(EXAMPLES.helicopter).nodes, 'spin'); near(main.translation[0], 0); near(main.translation[2], 0, 0.02); assert(main.translation[1] > 2.5 && tail.translation[2] > 4)
  const props = n => TOOLS.find(t => t.name === n).inputSchema.properties; for (const n of ['make_asset', 'change_asset']) for (const w of ['helicopter', 'balloon', 'glider']) assert(props(n).what.enum.includes(w)); assert.match(INSTRUCTIONS.slice(0, 500), /ONLY SMALL ONES; large aircraft just stand there: tell the player/); assert.match(guide(), /ONLY SMALL ONES FLY/)
})

test('large aircraft do not fly, and the answer says what to tell the player', () => {
  for (const [kind, length] of [['helicopter', 19], ['balloon', 30], ['glider', 58]]) { const m = made({ ...EXAMPLES[kind], length }), { why } = m.facts; assert.equal(m.life, null, kind); assert(m.notes.includes(why)); assert.match(why, /too large to fly: [\d.]+ m long, [\d.]+ m wide and [\d.]+ m high\. Only small ones fly in this game/); assert.match(why, /TELL THE PLAYER THIS: large aircraft do not fly here/); assert.equal(nodeOf(m.nodes, 'spin').length, 0) }
  // What it offers as a size flies. Blades that just stand along count with their whole circle.
  const little = made({ ...EXAMPLES.helicopter, length: +/"length":(\d+(?:\.\d+)?)/.exec(made({ ...EXAMPLES.helicopter, length: 14 }).facts.why)[1] }); assert(little.life, String(little.notes)); const bar = made({ ...without('helicopter', /^rotor blade/), parts: [...without('helicopter', /^rotor blade/).parts, { name: 'rotor blade', shape: 'box', size: [0.2, 0.03, 12.6], at: [0, 2.77, 0.1] }] }); assert.equal(bar.life, null); assert.match(bar.facts.why, /12\.6\d* m wide/)
  assert.match(made({ ...EXAMPLES.helicopter, length: 1.2 }).facts.why, /Nobody fits in/); for (const name of ['Passenger plane', 'Boeing 747', 'Air India jumbo jet', 'Zeppelin']) assert.match(made({ ...EXAMPLES.glider, name, what: 'other' }).notes.join(' '), /Small ones can be flown.*Large aircraft do not fly in this game: tell the player so/); assert.deepEqual(made({ ...EXAMPLES.glider, name: 'Toy plane', what: 'other' }).notes, [])
})

test('what should fly and misses a part: the note holds that part, and with it it flies', () => {
  for (const [key, re, say] of [['helicopter', /rotor/, /no rotor/], ['balloon', /envelope/, /no balloon/], ['glider', /^wing( tip| lamp| strut)?$/, /no wings/]]) { const bad = made(without(key, re)), add = fixes([bad.facts.why]); assert.equal(bad.life, null, key); assert.match(bad.facts.why, say); assert(add.length, bad.facts.why); const good = made(changed(without(key, re), { add })); assert(good.life?.air, `${key}: ${good.notes}`); assert.equal(good.notes.filter(n => say.test(n)).length, 0) }
  const stick = made(without('helicopter', /stick/)); assert(stick.life); assert.deepEqual(fixes(stick.notes).map(p => p.name), ['control stick']); assert.deepEqual(made(changed(without('helicopter', /stick/), { add: fixes(stick.notes) })).notes, []); assert.match(made(without('glider', /propeller/)).notes.join(' '), /Name the blades of its propeller "propeller"/)
})

test('what lives: legs, head, jaw, arms, tail and wings by their names, left, right, front and back', () => {
  const sides = m => m.bones.map(n => `${n.extras.bone} ${n.extras.side} ${n.extras.order}`).sort()
  const cow = made(EXAMPLES.animal), dog = made(EXAMPLES.pet), dino = made(EXAMPLES.hunter), kite = made(EXAMPLES.bird), four = ['leg -1 0', 'leg -1 1', 'leg 1 0', 'leg 1 1']
  assert.deepEqual(sides(cow), ['head 0 0', ...four, 'tail 0 0']); assert.deepEqual(sides(dog), ['head 0 0', ...four, 'tail 0 0']); assert.deepEqual(sides(dino), ['arm -1 0', 'arm 1 0', 'head 0 0', 'jaw 0 0', 'leg -1 0', 'leg 1 0', 'tail 0 0']); assert.deepEqual(sides(kite).filter(s => /wing/.test(s)), ['wing -1 0', 'wing 1 0'])
  assert.equal(cow.life.way, 'walks'); assert.equal(cow.life.legs, 4); assert(!cow.life.pet && !cow.life.hunts); assert(cow.life.high > 0.5 && cow.life.high < 1.5); assert(dog.life.pet && !dog.life.hunts); assert(dino.life.hunts && dino.life.legs === 2); assert.equal(kite.life.way, 'flies')
  // The joint of a leg is at its upper end, on its own side. What is in front has order 0.
  for (const m of [cow, dog]) { const leg = (s, o) => m.bones.find(n => n.extras.bone === 'leg' && n.extras.side === s && n.extras.order === o).extras.at; for (const s of [-1, 1]) { assert(leg(s, 0)[2] < 0 && leg(s, 1)[2] > 0); for (const o of [0, 1]) { assert(Math.sign(leg(s, o)[0]) === s); assert(leg(s, o)[1] > m.life.high * 0.5) } } nears(leg(-1, 0), leg(1, 0).map((v, i) => (i ? v : -v)), 0.01); const at = b => m.bones.find(n => n.extras.bone === b).extras.at; assert(at('head')[2] < 0 && at('tail')[2] > 0) }
  for (const m of [cow, dog, dino, kite]) for (const n of m.bones) { assert(n.mesh !== undefined && !n.translation && !n.rotation && !n.scale, n.name); assert(m.nodes[0].children.includes(m.nodes.indexOf(n))) }
  // "moves" goes before the name, and "still" keeps a part with the body.
  const odd = made(each('pet', p => (p.name.startsWith('tail') ? { ...p, moves: 'still' } : p.name.startsWith('ear') ? { ...p, name: 'flap', moves: 'head' } : p))); assert(!sides(odd).includes('tail 0 0')); assert(sides(odd).includes('head 0 0')); assert.deepEqual(odd.notes, [])
})

test('an animal with a mistake: the note says what to do, and a snake needs no legs', () => {
  const no = made(without('pet', /leg|paw/)); assert.equal(no.life.legs, 0); assert(no.notes.some(n => /leg/.test(n)), String(no.notes)); const legs = fixes(no.notes); assert(legs.length, String(no.notes)); const walks = made(changed(without('pet', /leg|paw/), { add: legs })); assert.equal(walks.life.legs, 4, JSON.stringify(legs)); assert(walks.life.pet)
  const joined = made({ name: 'd', what: 'dog', parts: [...without('pet', /front/).parts, { name: 'front legs', shape: 'box', size: [0.24, 0.42, 0.08], at: [0, 0.21, -0.2] }] }); assert(joined.notes.some(n => /"front legs" is one piece/.test(n) && /"mirror":"x"/.test(n)), String(joined.notes))
  const short = made(each('pet', p => (p.name === 'front leg' ? { ...p, points: [[0.06, 0.42, -0.19], [0.07, 0.25, -0.185], [0.07, 0.14, -0.2]] } : p.name === 'front paw' ? { ...p, at: [0.07, 0.12, -0.215] } : p))); assert(short.notes.some(n => /ground|y = 0/.test(n)), String(short.notes))
  const head = made(without('pet', /head|neck|muzzle|nose|eye|ear|collar/)); assert(head.notes.some(n => /head/.test(n)), String(head.notes)); assert(head.life); const bird = made(without('bird', /wing/)); assert(bird.notes.some(n => /A bird needs wings/.test(n))); assert(fixes(bird.notes).length); const flies = made(changed(without('bird', /wing/), { add: fixes(bird.notes) })); assert.equal(flies.bones.filter(n => n.extras.bone === 'wing').length, 2, String(flies.notes))
  const snake = made({ name: 'Snake', what: 'animal', parts: [{ name: 'body', shape: 'tube', points: [[0, 0.05, -0.8], [0.15, 0.05, -0.4], [-0.15, 0.05, 0], [0.1, 0.05, 0.5], [0, 0.03, 0.9]], radii: [0.03, 0.05, 0.05, 0.04, 0.01] }, { name: 'head', shape: 'sphere', size: [0.09, 0.06, 0.14], at: [0, 0.06, -0.85] }] }); assert.deepEqual(snake.notes, []); assert.equal(snake.life.legs, 0)
  const table = made({ name: 'Table', what: 'furniture', pet: true, parts: [box()] }); assert.equal(table.life, null); assert(table.notes.some(n => /"pet" and "hunts"/.test(n))); assert.throws(() => readRecipe({ name: 'd', what: 'dog', pet: 'perhaps', parts: [box()] }), /"pet"/)
})

test('a gun: where it is held and where the shot comes out', () => {
  const { life: l, notes } = made(EXAMPLES.gun); assert.deepEqual(notes, []); assert.equal(l.is, 'gun'); assert(l.muzzle[2] < l.grip[2]); assert(l.hand2 && l.hand2[2] < l.grip[2]); assert(Math.abs(l.grip[0]) < 0.05)
  const bare = made({ ...EXAMPLES.gun, parts: EXAMPLES.gun.parts.map(p => ({ ...p, name: 'part' })) }); assert(bare.notes.some(n => /"grip"/.test(n)) && bare.notes.some(n => /"muzzle"/.test(n)), String(bare.notes)); assert(bare.life && bare.life.muzzle[2] < bare.life.grip[2]); near(bare.life.muzzle[2], l.muzzle[2], 0.08)
  const turned = made({ name: 'Wrong way', what: 'gun', parts: [{ name: 'barrel', shape: 'cylinder', radius: 0.012, from: [0, 0.1, 0], to: [0, 0.1, 0.4] }, { name: 'grip', shape: 'box', size: [0.03, 0.12, 0.04], at: [0, 0.05, 0] }, { name: 'muzzle', shape: 'cylinder', radius: 0.015, from: [0, 0.1, 0.38], to: [0, 0.1, 0.42] }] }); assert(turned.notes.some(n => /-z/.test(n)), String(turned.notes))
  const long = made({ ...EXAMPLES.gun, length: 3 }); assert.equal(long.life, null); assert.match(long.facts.why, /1\.4/)
})

test('light: walls inside, glass and lamps are marked, and few pieces come of it', () => {
  const lit = m => [...new Set((m.g.json.materials ?? []).map(x => x.extras?.lit).filter(Boolean))].sort(), { g } = made(EXAMPLES.house); assert.deepEqual(lit({ g }), ['inside', 'lamp', 'pane']); assert(g.draws.length <= 24, `${g.draws.length} draws`)
  const all = made({ name: 'Shop', what: 'shop', parts: [{ name: 'room', shape: 'room', size: [4, 2.8, 4], openings: [{ side: 'front', width: 1, height: 2, fill: 'open' }, { side: 'right', width: 1, height: 1, bottom: 1, fill: 'glass' }] }] }); assert.deepEqual(lit(all), ['inside', 'pane']); assert.deepEqual(lit(made({ name: 'Stone', what: 'other', parts: [box()] })), []); assert(all.facts.rooms.length === 1 && all.life === null)
})

test('the answers say plainly what it can do; a change keeps what it was; a finished file only stands there', async t => {
  const s = await opened({ time: 120e3, rate: { makes: [500, 60e3], calls: [5000, 60e3], link: [5000, 60e3], page: [5000, 60e3] } }); t.after(() => s.close()); const key = newKey(), make = async (k, more = {}) => { const m = await s.tool(key, 'make_asset', { ...EXAMPLES[k], ...more }); assert(!m.bad, m.said); return m }
  const bus = await make('bus'); assert.match(bus.said, /It can be driven: 7 can ride along\./); assert(!/Notes:/.test(bus.said)); const boat = await make('boat'); assert.match(boat.said, /It can be driven: \d can ride along\. It drives only on water: place_asset/); assert.match((await make('gun')).said, /It can be held and shot\./); assert.match((await make('house')).said, /One can walk in: 1 floor\. It is lit at night\./)
  assert.match((await make('hunter')).said, /It lives: it walks, stands and looks around, and hunts other animals\./); assert.match((await make('bird')).said, /it flies in circles/); const tree = await s.tool(key, 'make_asset', { name: 'Stone', parts: [box()] }); assert.match(tree.said, /It stands where it is put/)
  const none = await s.tool(key, 'make_asset', without('car', /wheel$/)); assert(!none.bad, none.said); assert.match(none.said, /For now it only stands there\. .*wheel/); assert.equal(none.said.split('has no wheels').length, 2, 'the same is not said twice')
  const dog = await make('pet'); assert.match(dog.said, /It is a pet: it follows the player once it stands in the world \(place_asset\)\./); const red = await s.tool(key, 'change_asset', { id: dog.id, name: 'Red dog' }); assert(!red.bad, red.said); assert.match(red.said, /It is a pet/); const free = await s.tool(key, 'change_asset', { id: dog.id, pet: false, hunts: true }); assert.match(free.said, /and hunts other animals/); assert(!/It is a pet/.test(free.said)); assert.match((await s.tool(key, 'change_asset', { id: dog.id })).said, /and hunts other animals/)
  const list = (await s.waits(key)).things; assert.equal(list.find(x => x.id === bus.id).life.kind, 'bus'); assert.equal(list.find(x => x.id === tree.id).life, null)
  const { facts } = adopt(file(), { name: 'Bus', what: 'bus', length: 10, front: '+z' }); assert.equal(facts.life, null); assert(facts.rider); assert(facts.notes.some(n => /like any bus/.test(n)), String(facts.notes)); const up = adopt(file(), { name: 'Dog', what: 'dog', length: 1, front: '-z' }).facts; assert.equal(up.life, null); assert.match(up.notes[0], /only stands there.*make_asset/)
})

test('the lists of the world carry it, a thing from before comes alive by a change, and a boat on land is told where the water is', async t => {
  let link = newKey(); const w = await world(t), key = newKey(), ai = asking(w.at), heads = { 'My-Key': key }, tool = (n, q) => ai.tool(link, n, q), mine = async () => (await w.call('/api/things/mine', { headers: heads })).body.things, here = { lat: (spot(HOUSE[0])[1] + spot(HOUSE[2])[1]) / 2 + 0.0004, lon: (spot(HOUSE[0])[0] + spot(HOUSE[2])[0]) / 2 }
  await ai.page(link, '', undefined, heads); const dog = await tool('make_asset', EXAMPLES.pet); assert(!dog.bad, dog.said); const [lib] = await mine(); assert.equal(lib.life.is, 'animal'); assert.equal(lib.life.pet, true)
  const put = await tool('place_asset', { public: true, id: dog.id, ...here }); assert(!put.bad, put.said); assert.match(put.said, /It is a pet: it follows the player/); const { things } = (await w.call(`/api/things/near/15/${X}/${Y}`, { headers: heads })).body; assert.deepEqual(things[lib.id].life, lib.life)
  // As it was before: no life in the facts, no "pet" in the recipe.
  const db = new DatabaseSync(join(w.root, 'things', 'things.db')); t.after(() => db.close()); const row = db.prepare('select raw, facts from things where id = ?').get(lib.id), { life: _, ...facts } = JSON.parse(row.facts), { pet: __, ...raw } = JSON.parse(row.raw); db.prepare('update things set raw = ?, facts = ? where id = ?').run(JSON.stringify(raw), JSON.stringify(facts), lib.id); assert.equal((await mine())[0].life, null)
  link = newKey(); await ai.page(link, '', undefined, heads)
  const again = await tool('change_asset', { id: dog.id }); assert(!again.bad, again.said); assert.match(again.said, /It lives: it walks/); const now = (await mine())[0].life; assert.equal(now.legs, 4); assert.equal(now.pet, false)
  const boat = await tool('make_asset', EXAMPLES.boat), land = await tool('place_asset', { public: true, id: boat.id, ...here }); assert(!land.bad, land.said); assert.match(land.said, /not on water, so the boat cannot drive here\. The nearest shore is \d+ m to the/); const [, lat, lon] = /"lat": ([\d.]+), "lon": ([\d.]+), "turn": \d+: use "move"/.exec(land.said), id = /^place (\S+):/m.exec(land.said)[1], there = await tool('place_asset', { move: id, lat: +lat, lon: +lon }); assert(!there.bad, there.said); assert(!/not on water/.test(there.said), there.said); const [a, c] = [spot(POND[0]), spot(POND[2])], wet = await tool('place_asset', { public: true, id: boat.id, lat: (a[1] + c[1]) / 2, lon: (a[0] + c[0]) / 2 }); assert(!wet.bad, wet.said); assert(!/not on water/.test(wet.said), wet.said)
})
