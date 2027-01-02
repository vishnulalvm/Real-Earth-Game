// People who meet on the ground: the rules of who sees whom with a clock made here, and then the real server with real connections.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { WebSocket } from 'ws'
import { get } from 'node:http'
import { homeAddress, serve } from '../main.mjs'
import { ENDS, HZ, LIST, MOST, PLACE, cardOf, nameOf, openWorld, sideAt, wordsOf } from '../together/world.mjs'
import { heights, png } from './tiles.mjs'

const KEY = 'abcdefgh12345678', OTHER = 'zzzzzzzz12345678', HOME = [23369.5, 15397.5], SIDE = sideAt(HOME[1])
/// A place so many metres to the east and south of the first one.
const off = (east, south = 0) => [HOME[0] + east / SIDE, HOME[1] + south / SIDE]
const where = (at, what = 1, n = 0) => { const b = Buffer.alloc(PLACE, n); b[0] = what; b.writeUInt32LE(Math.round(at[0] * 131072), 4); b.writeUInt32LE(Math.round(at[1] * 131072), 8); return b }
function world(over) {
  const clock = { t: 1e6 }, w = openWorld({ now: () => clock.t, ...over }); let n = 0
  const come = ({ at = HOME, room = null, name = '', who = `a${n++}`, colour = null, say = true } = {}) => {
    const p = { said: [], got: [], end: 0, behind: 0 }; p.me = w.meet({ text: s => p.said.push(JSON.parse(s)), bytes: b => p.got.push(b), end: c => { p.end = c }, behind: () => p.behind }, who); if (!p.me) return p
    p.send = m => p.me.text(JSON.stringify(m)); p.go = at => p.me.bytes(where(at)); if (say) p.send({ join: room, card: { name }, at, colour })
    /// The list as this page knows it, from what it was told.
    p.list = () => { const l = new Map(); for (const m of p.said) { for (const q of m.people ?? []) l.set(q.id, q); if (m.came) { assert(!l.has(m.came.id), 'somebody came twice'); l.set(m.came.id, m.came) } if (m.is) { assert(l.has(m.is.id)); l.set(m.is.id, m.is) } if ('gone' in m) assert(l.delete(m.gone), 'somebody left who was not there') } return [...l.values()] }
    p.names = () => p.list().map(q => q.name).sort(); return p
  }
  /// So many seconds go by.
  const wait = (s = 1) => { for (let i = 0; i < s * HZ; i++) { clock.t += 1000 / HZ; w.tick() } }
  return { w, clock, come, wait }
}
const entry = (id, b) => Buffer.concat([Buffer.from([id]), b])

test('who is near sees each other without any link, who is far does not', () => {
  const { come, wait } = world(), a = come({ name: 'Anu' }), b = come({ name: 'Ravi', at: off(2000, 500) }), c = come({ name: 'Mia', at: off(9000) }); wait()
  assert.equal(b.said[0].people[0].name, 'Anu'); assert.deepEqual([a.names(), b.names(), c.names()], [['Ravi'], ['Anu'], []])
  a.send({ card: { name: 'Anu K', parked: [23369.5, 15397.5, 80, 1] } }); const is = b.said.at(-1).is; assert.equal(is.name, 'Anu K'); assert.deepEqual(is.parked, [23369.5, 15397.5, 80, 1]); assert.equal(is.friend, false)
  a.me.gone(); a.me.gone(); assert.deepEqual(b.names(), []); assert.equal(b.end, 0)
})
test('riding along: the seats of a jeep and of a bike, each only once, and everybody near sees who sits with whom', () => {
  const { come, wait } = world(), ride = (p, q) => p.send({ ride: q === null ? null : p.list().find(o => o.name === q).id }), last = (p, k) => p.said.filter(m => k in m).at(-1)?.[k], of = (p, name) => p.list().find(o => o.name === name)?.ride
  const d = come({ name: 'Ravi' }), on = (at, what) => d.me.bytes(where(at, what)), stand = (name, at) => { const p = come({ name, at }); p.go(at); return p }; on(HOME, 1); const a = stand('Anu', off(4)), b = stand('Mia', off(-3)), c = stand('Ben', off(2, 3)), e = stand('Eva', off(3, 3)), far = stand('Far', off(300)); wait()
  ride(a, 'Ravi'); assert.equal(last(a, 'ride'), null, 'who walks has no seat to give'); on(HOME, 2); wait()
  for (const [i, p] of [a, b, c].entries()) { ride(p, 'Ravi'); assert.deepEqual(last(p, 'ride'), { with: p.list().find(o => o.name === 'Ravi').id, seat: i + 1 }) } ride(e, 'Ravi'); assert.equal(last(e, 'ride'), null, 'four in a jeep, and no more'); ride(far, 'Ravi'); assert.equal(last(far, 'ride'), null, 'too far away')
  assert.deepEqual(of(d, 'Anu'), { with: 'you', seat: 1 }); assert.deepEqual(of(e, 'Mia'), { with: e.list().find(o => o.name === 'Ravi').id, seat: 2 }); assert.deepEqual(of(a, 'Ben'), { with: a.list().find(o => o.name === 'Ravi').id, seat: 3 })
  // They go where the driver goes, though their own pages say nothing or something else.
  e.got.length = 0; on(off(900), 2); b.me.bytes(where(off(-500), 5)); wait(); const seen = new Map(); for (const p of e.got) for (let i = 0; i < p.length; i += PLACE + 1) seen.set(e.list().find(o => o.id === p[i]).name, [p[i + 1] & 7, p.readUInt32LE(i + 5)]); const x = Math.round(off(900)[0] * 131072); assert.deepEqual(Object.fromEntries(seen), { Ravi: [2, x], Anu: [5, x], Mia: [5, x], Ben: [5, x] })
  // Who gets out makes room, and gets no answer. Then the driver gets out, and it is over for all.
  const n = a.said.length; ride(a, null); assert.equal(a.said.length, n); assert.equal(of(d, 'Anu'), undefined); wait(); assert.deepEqual(a.names(), ['Ben', 'Eva', 'Far', 'Mia', 'Ravi']); a.go(off(900, 5)); ride(a, 'Ravi'); assert.equal(last(a, 'ride').seat, 1, 'the first seat is free again')
  on(off(900), 1); for (const p of [a, b, c]) assert.equal(last(p, 'ride'), null); assert.equal(d.list().filter(o => o.ride).length, 0)
  // One on a bike, and when the driver is gone one stands there. Nobody rides with who rides.
  on(off(900), 4); ride(b, 'Ravi'); assert.equal(last(b, 'ride').seat, 1); ride(c, 'Ravi'); assert.equal(last(c, 'ride'), null); c.send({ ride: c.list().find(o => o.name === 'Mia').id }); assert.equal(last(c, 'ride'), null); b.said.length = 0; d.me.gone(); assert.equal(last(b, 'ride'), null); assert.equal(of(c, 'Mia'), undefined)
  for (const p of [a, b, c, e]) assert.equal(p.end, 0)
})
test('who drives and who sits there stay in each other\'s lists in a crowd, and rubbish about rides does no harm', () => {
  const { come, wait } = world(), d = come({ name: 'Ravi' }); d.me.bytes(where(HOME, 3)); const a = come({ name: 'Anu', at: off(2) }); a.go(off(2)); a.send({ ride: a.list()[0].id }); wait(); for (let i = 0; i < 40; i++) come({ name: `N${i}`, at: off(1 + i / 100) })
  for (let i = 0; i < 30; i++) { d.me.bytes(where(off(i * 5), 3)); wait(0.2) } assert(d.names().includes('Anu')); assert(a.names().includes('Ravi')); assert(d.list().length <= LIST)
  // Somebody who comes later gets to know it at once, whoever of the two comes first into the list.
  const two = world(), driver = two.come({ name: 'Ravi' }), rider = two.come({ name: 'Anu' }), z = two.come({ name: 'Zoe', at: off(4000) }); rider.go(HOME); driver.me.bytes(where(HOME, 4)); rider.send({ ride: rider.list()[0].id }); two.wait(); assert.deepEqual(z.names(), [])
  z.go(off(150)); two.wait(2); assert.deepEqual(z.list().find(o => o.name === 'Anu').ride, { with: z.list().find(o => o.name === 'Ravi').id, seat: 1 }); z.go(off(4000)); two.wait(2); assert.deepEqual(z.names(), [])
  for (const bad of [-1, 999, 'x', {}, [], true]) { a.send({ ride: bad }); z.send({ ride: bad }) } assert.equal(a.end, 0); assert.equal(z.end, 0); assert.deepEqual(d.list().find(o => o.name === 'Anu').ride, { with: 'you', seat: 1 })
})
test('coming near and going away has some slack, so nobody flickers', () => {
  const { come, wait } = world(), a = come({ name: 'Anu' }), b = come({ name: 'Ravi', at: off(3100) }); wait(); assert.deepEqual(a.names(), []); b.go(off(2950)); wait(); assert.deepEqual([a.names(), b.names()], [['Ravi'], ['Anu']])
  const n = a.said.length; for (let i = 0; i < 40; i++) { b.go(off(i % 2 ? 2960 : 3240)); wait() } assert.equal(a.said.length, n, 'up to 3.3 km nothing changes'); b.go(off(3350)); wait(); assert.deepEqual([a.names(), b.names()], [[], []])
})
test('a list has an end: the nearest ones are in it, and two who are equally far do not take turns', () => {
  const { come, wait } = world(), a = come({ name: 'Anu' }), all = Array.from({ length: 40 }, (_, i) => come({ name: `${i}`, at: off(100 + i * 10) })); wait(2)
  assert.deepEqual(a.names(), Array.from({ length: LIST }, (_, i) => `${i}`).sort()); const n = a.said.length
  // Number 16 and number 15 pass each other all the time, by a few metres.
  for (let i = 0; i < 30; i++) { all[16].go(off(i % 2 ? 245 : 262)); wait() } assert.equal(a.said.length, n); all[16].go(off(20)); wait(); assert(a.names().includes('16')); assert.equal(a.names().length, LIST); assert(!a.names().includes('15'))
})
test('friends have a place first, also at the other end of the world, and have different colours', () => {
  const { come, wait } = world(), a = come({ name: 'Anu', room: KEY }), b = come({ name: 'Ravi', room: KEY, at: [100, 9000], colour: a.said[0].you }), c = come({ name: 'Mia', room: OTHER, at: [100, 9000] }); for (let i = 0; i < 30; i++) come({ name: 's', at: off(5 + i) }); wait(2)
  const list = a.list(); assert.equal(list.length, LIST); assert.equal(list.find(p => p.name === 'Ravi').friend, true); assert.equal(list.filter(p => p.friend).length, 1); assert(!a.names().includes('Mia')); assert.notEqual(a.said[0].you, b.said[0].you)
  assert.deepEqual(b.list().map(p => [p.name, p.friend]).sort(), [['Anu', true], ['Mia', false]]); assert.deepEqual(c.names(), ['Ravi'])
})
test('a room can be opened and left while one walks, and it has an end', () => {
  const { w, come, wait } = world(), a = come({ name: 'Anu' }), b = come({ name: 'Ravi', at: off(50) }), c = come({ name: 'Mia', at: [100, 9000] }); wait(); assert.equal(a.list()[0].friend, false)
  for (const p of [a, b, c]) p.send({ room: KEY }); assert.deepEqual(a.said.find(m => 'room' in m), { room: true }); for (const p of [a, b, c]) { assert.equal(p.list().length, 2); assert(p.list().every(q => q.friend)) }
  c.send({ room: null }); assert.deepEqual([a.names(), c.names()], [['Ravi'], []]); b.send({ room: null }); wait(); assert.deepEqual(a.list().map(p => [p.name, p.friend]), [['Ravi', false]]); assert.equal(b.list()[0].friend, false)
  for (let i = 1; i < MOST; i++) come({ room: KEY, at: [200, 9000] }); const late = come({ name: 'Zoe', room: KEY, at: off(10) }); assert.equal(late.said[0].full, true); assert.deepEqual(late.said[0].people.map(p => p.name).sort(), ['Anu', 'Ravi'], 'who finds the room full still meets who is near'); b.send({ room: KEY }); assert.deepEqual(b.said.at(-1), { room: false }); assert.equal(b.end, 0)
  assert.equal(w.count().rooms, 1)
})
test('everybody sees somebody in the same colour, and it comes back with them', () => {
  const { come, wait } = world(), all = Array.from({ length: 12 }, (_, i) => come({ name: `${i}`, at: off(i * 3) })); wait(2); for (const p of all) for (const q of p.list()) assert.equal(q.colour, all[+q.name].said[0].you)
  const mine = all[3].said[0].you; all[3].me.gone(); assert.equal(come({ name: '3', colour: mine }).said[0].you, mine); for (const bad of [99, -1, 1.5, 'red', {}]) { const c = come({ colour: bad }).said[0].you; assert(Number.isInteger(c) && c >= 0 && c < 8) }
})
test('places go to those who see one, once a tick, and who comes later gets the last ones', () => {
  const { come, wait, w } = world(), a = come(), b = come({ at: off(30) }), c = come({ at: off(50_000) }); wait(); for (const p of [a, b, c]) p.got.length = 0
  // Who is on the way down is there already for who comes next, so that nobody comes down in the same spot.
  const d = come({ at: off(31) }); assert.equal(d.got.length, 1); assert.equal(d.got[0].length, 2 * (PLACE + 1)); assert.equal(d.got[0][1] & 7, 0); d.me.gone()
  a.go(off(1)); a.go(off(2)); w.tick(); assert.deepEqual([a.got.length, b.got.length, c.got.length], [0, 1, 0]); const id = b.list()[0].id; assert.deepEqual(b.got[0], entry(id, where(off(2)))); w.tick(); assert.equal(b.got.length, 1)
  // Who cannot keep up is left out for a while, and nobody waits for them.
  b.behind = 1e6; a.go(off(3)); w.tick(); assert.equal(b.got.length, 1); b.behind = 0; a.go(off(4)); w.tick(); assert.deepEqual(b.got.at(-1), entry(id, where(off(4))))
})
test('what somebody says goes to those who see them, cleaned, and not too often', () => {
  const { come, clock, wait } = world(), a = come(), b = come({ at: off(30) }), c = come({ at: off(50_000) }), heard = p => p.said.filter(m => 'said' in m); wait()
  a.send({ say: 'hello\u202e there', end: false }); a.send({ say: 'hello there Ravi', end: true }); const id = b.list()[0].id; assert.deepEqual(heard(b), [{ said: id, text: 'hello there', end: false }, { said: id, text: 'hello there Ravi', end: true }]); assert.deepEqual([heard(a), heard(c)], [[], []])
  for (const nothing of ['', '   ', 5, null, {}, ['x'], '\u0000\u200e']) a.send({ say: nothing }); assert.equal(heard(b).length, 2); clock.t += 10e3; for (let i = 0; i < 30; i++) a.send({ say: `word ${i}` }); assert.equal(heard(b).length, 2 + 8); assert.equal(a.end, 0, 'who talks much is not sent away'); assert(heard(b).at(-1).end === false)
  clock.t += 1000; for (let i = 0; i < 10; i++) a.send({ say: 'more' }); assert.equal(heard(b).length, 2 + 8 + 3)
})
test('words keep their letters, and only the newest ones count', () => {
  const n = s => [...new Intl.Segmenter().segment(s)].length; assert.equal(wordsOf('  hello\n\tyou  '), 'hello you'); const long = Array.from({ length: 100 }, (_, i) => `w${i}`).join(' '); assert(long.endsWith(wordsOf(long))); assert([139, 140].includes(n(wordsOf(long))))
  for (const t of ['ന്‍ മലയാളം സംസാരിക്കുന്നു', 'नमस्ते, आप कैसे हैं', 'வணக்கம்', '👨‍👩‍👧 👍🏽 🇮🇳']) assert.equal(wordsOf(t), t); const all = '👨‍👩‍👧'.repeat(160); assert.equal(wordsOf(all), '👨‍👩‍👧'.repeat(140)); assert.equal(wordsOf(`a${'\u0301'.repeat(400)} ok`), 'ok')
})
test('what makes no sense ends the connection and disturbs nobody', () => {
  const wrong = f => { const { come, wait } = world(), b = come(), p = come({ say: false }); f(p); assert.equal(p.end, ENDS.wrong, String(f)); wait(2); p.send?.({ join: null, card: {}, at: HOME }); wait(2); assert.deepEqual(b.names(), []); assert.equal(b.end, 0) }, good = { join: null, card: {}, at: HOME }
  for (const bad of ['', '{', '[]', 'null', '5', '{}', '{"join":null}', '{"join":null,"at":[1]}', '{"join":null,"at":["1","2"]}', '{"join":null,"at":[-1,5]}', '{"join":null,"at":[5,99999]}', '{"join":null,"at":[1e999,5]}', `{"at":[1,2]}`]) wrong(p => p.me.text(bad))
  for (const room of [5, 'short', 'ABCDEFGH12345678', '../../etc/passwd']) { wrong(p => p.send({ ...good, join: room })); wrong(p => { p.send(good); p.send({ room }) }) }
  wrong(p => p.me.bytes(where(HOME))); for (const n of [0, 1, PLACE - 1, PLACE + 1]) wrong(p => { p.send(good); p.me.bytes(Buffer.alloc(n)) }); wrong(p => { p.send(good); for (let i = 0; i < 20; i++) p.send({ card: {} }) }); wrong(p => { p.send(good); for (let i = 0; i < 60; i++) p.send({ say: 'x' }) })
})
test('no bytes of a page can break the others', () => {
  const { come, wait, w } = world(), a = come(), b = come({ at: off(30) }); wait(); let seed = 5; const next = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) >> 8 & 255
  for (let i = 0; i < 3000; i++) { const c = Buffer.from(Array.from({ length: PLACE }, next)); b.me.bytes(c); if (i % 3 === 0) wait(0.1) } assert.equal(a.end + b.end, 0); for (const g of a.got) for (let i = 1; i < g.length; i += PLACE + 1) assert([0, 1, 2, 3, 4, 6, 7].includes(g[i] & 7))
  b.me.bytes(Buffer.alloc(PLACE, 255)); b.me.bytes(where([0, 0])); wait(2); b.me.bytes(where([32767.999, 32767.999])); wait(2); wait(60); b.go(off(20)); wait(2); assert.equal(a.list().length, 1); a.me.gone(); b.me.gone(); assert.deepEqual({ ...w.count(), addresses: 0 }, { people: 0, rooms: 0, cells: 0, beasts: 0, addresses: 0 })
  const { come: come2, clock, w: w2 } = world(), x = come2(), y = come2({ at: off(5) }); y.got.length = 0; for (let i = 0; i < 200; i++) { x.go(off(i)); w2.tick() } assert.equal(y.got.length, 30); clock.t += 1000; for (let i = 0; i < 50; i++) { x.go(off(i)); w2.tick() } assert.equal(y.got.length, 50); assert.equal(x.end, 0)
})
test('patience and the number of people have an end', () => {
  const { come, wait } = world({ people: 12, each: 10 }), all = Array.from({ length: 10 }, () => come({ who: 'a' })); assert(all.every(p => !p.end)); assert.equal(come({ who: 'a' }).end, ENDS.many); const quiet = come({ who: 'b', say: false }); wait(11); assert.equal(quiet.end, ENDS.late); assert.equal(come({ who: 'b' }).end, 0); assert.equal(come({ who: 'c' }).end, 0); assert.equal(come({ who: 'd' }).end, ENDS.many)
})
test('who jumps through the map to look for people soon sees nobody for a while, and friends stay', () => {
  const { w, come, wait } = world(), spy = come({ who: 'spy', room: KEY }), friend = come({ who: 'f', name: 'Ravi', room: KEY, at: [5, 9000] }), there = Array.from({ length: 60 }, (_, i) => come({ name: `t${i}`, at: off(10_000 * (i + 1)) })); let seen = 0
  for (let i = 0; i < 60; i++) { spy.go(off(10_000 * (i + 1) + 20)); wait(); if (spy.names().includes(`t${i}`)) seen++ } assert(seen >= 40 && seen < 60, String(seen)); assert(spy.names().includes('Ravi')); assert.equal(friend.end, 0)
  // Another connection from the same address is no way around it, and after a pause it works again.
  const last = come({ who: 'spy', at: off(-20_000) }), /* took the one look that may have been left */ again = come({ who: 'spy', at: off(10_000) }); assert.deepEqual(again.names(), []); wait(20); assert.deepEqual(again.names(), ['t0']); for (const p of [spy, last, again, friend, ...there]) p.me.gone(); wait(300); assert.equal(w.count().addresses, 0)
  // A jeep at full speed never comes near the limit.
  const { come: c, wait: go } = world(), jeep = c(); for (let i = 0; i < 2000; i++) { jeep.go(off(i * 27)); go() } const end = c({ name: 'end', at: off(2000 * 27) }); go(2); assert.deepEqual(jeep.names(), ['end']); assert.equal(end.end, 0)
})
test('two thousand people at once stay cheap, also all in one place', t => {
  for (const wide of [0.01, 3, 400]) {
    const { w, clock } = world(), at = i => [20_000 + ((i * 7919) % 2000) / 2000 * wide, 15_000 + ((i * 104_729) % 2000) / 2000 * wide]; let bytes = 0; const all = Array.from({ length: 2000 }, (_, i) => { const me = w.meet({ text() {}, bytes: b => { bytes += b.length }, end: c => assert.fail(String(c)), behind: () => 0 }, `v${i >> 3}`); me.text(JSON.stringify({ join: null, card: { name: 'x' }, at: at(i) })); return me })
    const from = process.cpuUsage(); for (let k = 0; k < 20; k++) { clock.t += 100; all.forEach((me, i) => me.bytes(where(at(i)))); w.tick() } const { user, system } = process.cpuUsage(from), share = (user + system) / 1e3 / 2000; t.diagnostic(`2000 people in ${wide} tiles: ${(share * 100).toFixed(0)} % of one core, without the network, ${(bytes / 2 / 2000 / 1000).toFixed(1)} kB a second for each`); assert(share < 1, `${share}`)
  }
})
test('a card holds only what others may see', () => {
  assert.equal(nameOf('  Anu\n\u202egnp.exe\u0000  '), 'Anu gnp.exe'); assert.equal([...new Intl.Segmenter().segment(nameOf('👨‍👩‍👧'.repeat(50)))].length <= 20, true); assert.equal(nameOf('ന്‍ മലയാളം'), 'ന്‍ മലയാളം'); assert.equal(nameOf({}), ''); assert.equal(nameOf('x'.repeat(99)).length, 20)
  assert.deepEqual(cardOf({ name: 'A', admin: true, parked: [1, 2, 3, '4'] }), { name: 'A', parked: null, look: null, drives: null, holds: null }); assert.deepEqual(cardOf({ parked: [1, 2, 1e99, 0] }).parked, null); assert.deepEqual(cardOf(null), { name: '', parked: null, look: null, drives: null, holds: null }); assert.equal(cardOf({ look: 'r-rani' }).look, 'r-rani'); for (const look of ['r-', 'a-1.2', '<b>', 7, { a: 1 }, `a-${'x'.repeat(16)}.1;`]) assert.equal(cardOf({ look }).look, null, `${look}`)
})

const ID = n => `id-${String(n).padStart(13, '0')}`, TRUCK = { thing: ID(1), rev: 2, spot: ID(2), kind: 'truck', seats: 2 }
test('a card says what one drives and holds, and nothing that is not whole', () => {
  const bike = { thing: null, rev: 1, spot: null, kind: 'bicycle', seats: 1 }, gun = { thing: ID(3), rev: 1, spot: ID(4), kind: 'gun', seats: 0 }; assert.deepEqual(cardOf({ drives: { ...TRUCK, evil: 1 }, holds: { ...gun, seats: 7 } }), { name: '', parked: null, look: null, drives: TRUCK, holds: gun }); assert.deepEqual(cardOf({ drives: bike }).drives, bike); assert.deepEqual(cardOf({ holds: { ...gun, bag: true } }).holds, { ...gun, bag: true }); assert.deepEqual(cardOf({ holds: { ...gun, bag: 1 } }).holds, gun)
  for (const bad of [5, 'x', [], {}, { ...TRUCK, thing: 'short' }, { ...TRUCK, thing: `${ID(1)}/` }, { ...TRUCK, spot: 7 }, { ...TRUCK, kind: 'plane' }, { ...TRUCK, kind: 'gun' }, { ...TRUCK, kind: 'toString' }, { ...TRUCK, seats: 8 }, { ...TRUCK, seats: -1 }, { ...TRUCK, seats: 1.5 }, { ...TRUCK, seats: '3' }, { ...TRUCK, rev: 0 }, { ...TRUCK, rev: null }]) assert.equal(cardOf({ drives: bad }).drives, null, JSON.stringify(bad)); assert.equal(cardOf({ holds: TRUCK }).holds, null)
})
test('a bus has seven seats, and any other vehicle as many as its card says', () => {
  const { come, wait } = world(), d = come({ name: 'Ravi' }), on = what => d.me.bytes(where(HOME, what)), all = Array.from({ length: 8 }, (_, i) => { const p = come({ name: `G${i}`, at: off(2 + i / 10) }); p.go(off(2 + i / 10)); return p }); on(6); wait()
  const id = p => p.list().find(o => o.name === 'Ravi').id, ride = p => { p.send({ ride: id(p) }); return p.said.filter(m => 'ride' in m).at(-1).ride }, out = () => { for (const p of all) p.send({ ride: null }) }
  assert.deepEqual(all.map(p => ride(p)?.seat ?? null), [1, 2, 3, 4, 5, 6, 7, null]); out()
  // Number 7 without a card has none. Then the card comes, and it has two.
  on(7); wait(); assert.equal(ride(all[0]), null); wait(3); d.send({ card: { name: 'Ravi', drives: TRUCK } }); assert.deepEqual(all[0].list().find(o => o.name === 'Ravi').drives, TRUCK); assert.deepEqual(all.slice(0, 3).map(p => ride(p)?.seat ?? null), [1, 2, null])
  // A new name changes nothing for them. Another vehicle under the same number does.
  d.send({ card: { name: 'Ravi K', drives: TRUCK } }); assert.equal(d.list().filter(o => o.ride).length, 2); d.send({ card: { name: 'Ravi', drives: { ...TRUCK, spot: ID(9) } } }); assert.equal(d.list().filter(o => o.ride).length, 0); for (const p of [all[0], all[1]]) assert.equal(p.said.filter(m => 'ride' in m).at(-1).ride, null)
  for (const p of all) assert.equal(p.end, 0)
})
/// A row as life.ts writes it.
const row = (key, at = HOME, { does = 1, pet = 0, speed = 1.2 } = {}) => [key, ID(50), 1, +at[0].toFixed(7), +at[1].toFixed(7), 83.27, -2.14, speed, does, pet]
test('each living thing is moved by one page, and the others hear of it', () => {
  const { come, clock, wait, w } = world(), a = come({ name: 'Anu' }), b = come({ name: 'Ravi', at: off(20) }), c = come({ name: 'Mia', at: off(40) }), far = come({ name: 'Far', at: off(50_000) }), herd = p => p.said.filter(m => 'beasts' in m), keys = m => m.list.map(r => r[0]); wait()
  const say = (p, ...rows) => { clock.t += 250; p.send({ beasts: rows }) }; say(a, row(ID(1)), row(ID(2), off(5))); assert.deepEqual(herd(b).at(-1), { beasts: b.list().find(o => o.name === 'Anu').id, list: [row(ID(1)), row(ID(2), off(5))] }); assert.equal(herd(c).length, 1); assert.deepEqual([herd(a), herd(far)], [[], []])
  // Who comes second with the same one is not heard, but with another one they are.
  say(b, row(ID(1), off(9))); assert.equal(herd(a).length, 0); say(b, row(ID(1), off(9)), row(ID(3), off(9))); assert.deepEqual(keys(herd(a).at(-1)), [ID(3)])
  // One with its owner goes before one without, and stays there.
  say(b, row(ID(1), off(9), { pet: 1 })); assert.deepEqual(keys(herd(a).at(-1)), [ID(1)]); const n = herd(c).length; say(a, row(ID(1))); say(a, row(ID(1), HOME, { pet: 1 })); assert.equal(herd(c).length, n)
  // Silent for 3 seconds, or gone: then somebody else may.
  wait(1); say(a, row(ID(3))); assert.equal(herd(c).length, n); wait(3); say(a, row(ID(3))); assert.deepEqual(keys(herd(c).at(-1)), [ID(3)]); a.me.gone(); say(b, row(ID(3))); assert.deepEqual(herd(c).at(-1).beasts, c.list().find(o => o.name === 'Ravi').id); wait(4); assert.equal(w.count().beasts, 0)
  for (const p of [b, c, far]) assert.equal(p.end, 0)
})
test('of living things only what makes sense goes on, not too much and not too often', () => {
  const { come, clock, wait, w } = world(), a = come(), b = come({ at: off(20) }), herd = () => b.said.filter(m => 'beasts' in m); wait(); const good = row(ID(1))
  for (const bad of [null, 5, 'x', {}, [], [good.slice(1)], [[...good, 1]], [good.with(0, 'w1')], [good.with(1, '../../etc/passwd')], [good.with(3, 1e9)], [good.with(5, null)], [good.with(7, 900)], [good.with(8, 77)], [row(ID(1), off(4000))]]) { clock.t += 1000; a.send({ beasts: bad }) } assert.equal(herd().length, 0); assert.equal(a.end, 0); assert.equal(w.count().beasts, 0)
  clock.t += 1000; a.send({ beasts: Array.from({ length: 20 }, (_, i) => row(ID(i))) }); assert.equal(herd().at(-1).list.length, 12); clock.t += 10e3; b.said.length = 0; for (let i = 0; i < 20; i++) a.send({ beasts: [good] }); assert.equal(herd().length, 8); assert.equal(a.end, 0)
  // One page cannot take all of them for itself. And who cannot keep up gets the next one.
  wait(5); for (let i = 0; i < 5; i++) { clock.t += 250; a.send({ beasts: Array.from({ length: 12 }, (_, k) => row(ID(100 + i * 12 + k))) }) } assert.equal(w.count().beasts, 24); b.said.length = 0; b.behind = 1e6; clock.t += 1000; a.send({ beasts: [row(ID(100))] }); a.send({ hit: ID(5), from: null, to: null }); assert.equal(b.said.length, 0)
})
test('a shot and a bite are told to who is near, and a pet is never hit', () => {
  const { come, clock, wait } = world(), a = come(), b = come({ at: off(20) }), c = come({ at: off(50_000) }), hits = p => p.said.filter(m => 'by' in m); wait(); const at = (e, h = 80) => [+off(e)[0].toFixed(7), +off(e)[1].toFixed(7), h], id = b.list()[0].id, WILD = 'w15/23369/15397#12'
  for (const m of [{ hit: null, from: at(0), to: at(50) }, { hit: WILD, from: at(0), to: at(50) }, { hit: null, from: at(0), to: at(50), hurt: [WILD, 0.5] }, { hit: ID(7), from: null, to: null }]) { a.send({ ...m, more: 1 }); assert.deepEqual(hits(b).at(-1), { by: id, ...m }) } assert.deepEqual([hits(a), hits(c)], [[], []]); const n = hits(b).length; clock.t += 5000
  for (const bad of [{ hit: null }, { hit: 'x' }, { hit: 'W12' }, { hit: `w${'a'.repeat(61)}` }, { hit: 'w<b>' }, { hit: null, from: at(0) }, { hit: null, from: at(0), to: [1, 2] }, { hit: ID(7), from: at(0), to: at(9000) }]) { clock.t += 300; a.send(bad) } assert.equal(hits(b).length, n)
  // One can shoot beside a pet, but nobody hears that it was hit.
  b.send({ beasts: [row(ID(8), off(10), { pet: 1 })] }); a.send({ hit: ID(8), from: at(0), to: at(10) }); assert.deepEqual(hits(b).at(-1), { by: id, hit: null, from: at(0), to: at(10) }); clock.t += 1000; a.send({ hit: ID(8), from: null, to: null }); assert.equal(hits(b).length, n + 1)
  clock.t += 10e3; for (let i = 0; i < 30; i++) a.send({ hit: WILD }); assert.equal(hits(b).length, n + 11); assert.equal(a.end, 0)
})
test('what it costs on the line', t => {
  const { come, clock, wait } = world(), a = come({ name: 'Anu' }), b = come({ name: 'Ravi', at: off(20) }); wait(); b.said.length = 0; let up = 0
  for (let i = 0; i < 40; i++) { clock.t += 250; const m = { beasts: Array.from({ length: 12 }, (_, k) => row(ID(k), off(k + i / 7, k))) }; up += JSON.stringify(m).length; a.send(m) } const down = b.said.reduce((n, m) => n + JSON.stringify(m).length, 0); t.diagnostic(`12 that move all the time: ${(up / 10 / 1000).toFixed(1)} kB a second from the page, ${(down / 10 / 1000).toFixed(1)} kB a second to each who is near`)
  assert.equal(b.said.length, 40); assert(up / 10 < 5000, `${up / 10}`); assert(down / 10 < 5000, `${down / 10}`)
})

const flat = () => ({ heights: { read: async () => heights(() => 100) }, picture: { read: async () => png(256, 256, () => [90, 120, 60]) }, map: { read: async () => null } })
async function real(t, over = {}) {
  const root = mkdtempSync(join(tmpdir(), 'live-')), s = await serve({ port: 0, root, game: root, google: { on: false }, sources: flat(), ...over }), all = []
  t.after(async () => { for (const w of all) w.terminate(); await s.close(); rmSync(root, { recursive: true }) })
  const come = ({ room = null, at = HOME, name = 'Anu', say = true } = {}, how = {}) => new Promise((ok, bad) => { const w = new WebSocket(`ws://127.0.0.1:${s.port}/api/live`, how), p = { w, said: [], got: [], ended: new Promise(f => w.on('close', f)) }; all.push(w); w.on('error', bad); w.on('unexpected-response', (q, r) => bad(Error(String(r.statusCode)))); w.on('message', (b, binary) => { if (binary) p.got.push({ b, at: performance.now() }); else { p.said.push(JSON.parse(b)); ok(p) } }); w.on('open', () => { if (say) w.send(JSON.stringify({ join: room, card: { name }, at })); else ok(p) }) })
  return { s, come, root }
}
const until = async (f, ms = 3000) => { for (const t = performance.now(); !f();) { if (performance.now() - t > ms) throw Error(`never: ${f}`); await new Promise(g => setTimeout(g, 10)) } }
test('two real pages that know nothing of each other meet through the server and talk', async t => {
  const { s, come, root } = await real(t), a = await come(), b = await come({ at: off(40), name: 'Ravi' }); await until(() => a.said.some(m => m.came?.name === 'Ravi')); assert.equal(b.said[0].people[0].name, 'Anu'); const id = b.said[0].people[0].id
  a.w.send(where(off(3))); await until(() => b.got.some(g => g.b.equals(entry(id, where(off(3)))))); a.w.send(JSON.stringify({ say: 'സുഖമാണോ?', end: true })); await until(() => b.said.some(m => m.said === id)); assert.deepEqual(b.said.find(m => m.said === id), { said: id, text: 'സുഖമാണോ?', end: true })
  a.w.close(); await until(() => b.said.some(m => m.gone === id)); b.w.send(Buffer.alloc(5000)); assert.equal(await b.ended, 1009); assert.equal((await fetch(`http://127.0.0.1:${s.port}/api/world`)).status, 200)
  // Nothing of it stands in the folder of the server.
  assert.deepEqual(readdirSync(root, { recursive: true }).filter(f => /live|name|visitor|people/i.test(f)), [])
})
test('only our own page gets in, at the right address, and not too often', async t => {
  const { s, come } = await real(t); await assert.rejects(come({}, { origin: 'https://example.com' }), /403/); await come({}, { origin: `http://127.0.0.1:${s.port}` })
  const other = new WebSocket(`ws://127.0.0.1:${s.port}/other`); await assert.rejects(new Promise((ok, bad) => { other.on('open', ok); other.on('error', () => {}); other.on('unexpected-response', (q, r) => bad(Error(String(r.statusCode)))) }), /404/)
  let shut = 0; for (let i = 0; i < 70; i++) await come({ say: false }).then(p => p.w.terminate(), e => { assert.match(e.message, /429/); shut++ }); assert(shut >= 5 && shut < 20, String(shut))
})
test('places go on while the server is busy with land', async t => {
  const { come } = await real(t), a = await come(), beat = setInterval(() => {}, 1e6); t.after(() => clearInterval(beat))
  // The test and the server share one thread here. So one side sends from a thread of its own, and the server is kept busy much longer than any square takes.
  const { Worker } = await import('node:worker_threads'), port = new URL(a.w.url).port, watch = new Worker(`const { WebSocket } = require('ws'), { parentPort } = require('node:worker_threads'), at = []
    const go = () => { const w = new WebSocket('ws://127.0.0.1:${port}/api/live'); w.on('open', () => w.send(JSON.stringify({ join: null, card: {}, at: [9000.5, 15000.5] }))); return w }
    const x = go(), y = go(); y.on('message', (b, binary) => { if (binary) at.push(performance.now()) }); let n = 0; setInterval(() => { if (x.readyState === 1) { const b = Buffer.alloc(${PLACE}); b[0] = 1; b[12] = n++; b.writeUInt32LE(9000.5 * 131072, 4); b.writeUInt32LE(15000.5 * 131072, 8); x.send(b) } }, 100)
    parentPort.on('message', () => parentPort.postMessage(at.slice(1).map((t, i) => t - at[i]))); setTimeout(() => parentPort.postMessage('ready'), 1700)`, { eval: true })
  t.after(() => watch.terminate()); await new Promise(f => watch.once('message', f)); for (const end = performance.now() + 1500; performance.now() < end;); const gaps = (await new Promise(f => { watch.once('message', f); watch.postMessage('') })).slice(-25)
  assert(gaps.length > 12, `only ${gaps.length} places came`); assert(Math.max(...gaps) < 600, `a gap of ${Math.max(...gaps).toFixed(0)} ms`); assert.equal(a.w.readyState, 1)
})
test('when the program of the live connections breaks, the next one starts it again', async t => {
  const { come } = await real(t), a = await come(); const { execFileSync } = await import('node:child_process'), mine = execFileSync('pgrep', ['-P', String(process.pid), '-f', 'together/program.mjs']).toString().trim().split('\n'); for (const p of mine) process.kill(+p, 'SIGKILL')
  await a.ended; await new Promise(f => setTimeout(f, 100)); assert.deepEqual((await come()).said[0].people, [])
})
test('new land has a limit for each visitor, stored land has none', async t => {
  const { s } = await real(t, { makes: 2 }), ask = async (x, y) => (await fetch(`http://127.0.0.1:${s.port}/api/square/15/${x}/${y}`)).status
  assert.deepEqual([await ask(23369, 15397), await ask(23370, 15397), await ask(23371, 15397)], [200, 200, 429]); for (let i = 0; i < 5; i++) assert.equal(await ask(23369, 15397), 200)
})
test('the address in the network at home is told only to the computer of the server, and only when the server is open to it', async () => {
  const pick = address => homeAddress({ lo0: [{ family: 'IPv4', internal: true, address: '127.0.0.1' }], utun3: [{ family: 'IPv4', internal: false, address: '10.8.0.2' }], en0: [{ family: 'IPv6', internal: false, address: 'fe80::1' }, { family: 'IPv4', internal: false, address }] })
  assert.equal(pick('192.168.1.5'), '192.168.1.5', 'the Wi-Fi comes before a tunnel'); assert.equal(pick('203.0.113.9'), '10.8.0.2', 'a public address is never given'); assert.equal(homeAddress({}), undefined)
  const ask = (port, host = `localhost:${port}`, more = {}) => new Promise((ok, bad) => get({ host: '127.0.0.1', port, path: '/api/world', headers: { host, ...more } }, async r => { let t = ''; for await (const c of r) t += c; ok(JSON.parse(t).wifi) }).on('error', bad))
  const root = mkdtempSync(join(tmpdir(), 'wifi-')), home = homeAddress()
  for (const host of [undefined, '0.0.0.0']) {
    const s = await serve({ root, game: root, port: 0, google: { on: false }, sources: flat(), ...host && { host } })
    try {
      assert.equal(await ask(s.port), host && home ? `http://${home}:${s.port}` : undefined)
      assert.equal(await ask(s.port, `192.168.1.5:${s.port}`), undefined, 'a friend needs no address, they have it'); assert.equal(await ask(s.port, undefined, { 'x-forwarded-for': '203.0.113.9' }), undefined)
    } finally { await s.close() }
  }
  rmSync(root, { recursive: true, force: true })
})
