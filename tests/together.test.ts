import { BoxGeometry, Group, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene, Vector3 } from 'three'
import { afterEach, expect, test, vi } from 'vitest'
import type { DriveLife, GunLife, Life, Row } from '../src/assets/life'
import { placeFrom } from '../src/world/geo'
import { GESTURES, numberOf } from '../src/person/gestures'
import { freeSpots } from '../src/together/beside'
import { createTrack } from '../src/together/follow'
import { createOthers, type Friend } from '../src/together/others'
import { createReals } from '../src/together/real'
import { clear, lastLines, long, stack, stays, wrap } from '../src/together/lines'
import { talk, type Card, type Hear, type Socket, type State } from '../src/together/talk'
import { createTogether } from '../src/together/together'
import { SEATS } from '../src/person/seats'
import { FORE_ARM, SHIN, THIGH, UPPER_ARM } from '../src/person/shape'
import { SIZE, hashFor, linkFrom, newRoom, onlyHere, read, readAll, readHas, readHit, roomFrom, write, type Has, type Hit, type Where } from '../src/together/wire'

const SIDE = 1200, base: Where = { what: 'walks', x: 23369.123456, y: 15397.654321, high: 83.27, heading: 1.2, look: -2.9, vx: 1.5, vz: -0.4, pitch: 0.2, roll: -0.1, bar: 0.3, deep: 0.42, grounded: true, lights: false, brakes: true, away: false, lies: false, time: 1234 }
const ID = (n: number) => `id-${String(n).padStart(13, '0')}`, BUS: Has = { thing: ID(1), rev: 1, spot: ID(2), kind: 'bus', seats: 7 }, GUN: Has = { thing: ID(3), rev: 1, spot: ID(4), kind: 'gun', seats: 0 }
const view = (w: Where) => new DataView(write(w).buffer)

test('a place goes through 28 bytes and comes out the same', () => {
  const w = read(view(base))!; expect(write(base).length).toBe(SIZE)
  expect(Math.abs(w.x - base.x) * SIDE).toBeLessThan(0.01); expect(Math.abs(w.y - base.y) * SIDE).toBeLessThan(0.01); expect(w.high).toBeCloseTo(83.27, 2)
  for (const k of ['heading', 'look', 'vx', 'vz'] as const) expect(w[k]).toBeCloseTo(base[k], 2); for (const k of ['pitch', 'roll', 'bar'] as const) expect(Math.abs(w[k] - base[k])).toBeLessThan(0.007)
  expect([w.what, w.grounded, w.lights, w.brakes, w.away, w.time, w.deep]).toEqual(['walks', true, false, true, false, 1234, 0.42]); for (const what of ['nowhere', 'jeep', 'bicycle', 'motorbike', 'bus', 'drives'] as const) expect(read(view({ ...base, what }))!.what).toBe(what)
  expect(w.lies).toBe(false); expect(read(view({ ...base, lies: true }))).toMatchObject({ what: 'walks', lies: true, away: false, grounded: true })
})
test('who rides along says so, and everybody of a vehicle can reach what they hold on to', () => {
  const back = read(new DataView(write({ ...base, what: 'rides' }).buffer))!; expect(back.what).toBe('rides'); expect([SEATS.jeep.length, SEATS.motorbike.length, SEATS.bicycle.length]).toEqual([3, 1, 1])
  // From the shoulder to the hand, and from the hip to the foot, no longer than an arm and a leg.
  for (const s of Object.values(SEATS).flat()) { expect(Math.hypot(s.hand[0] - 0.19, s.hand[1] - 0.47, s.hand[2])).toBeLessThan(UPPER_ARM + FORE_ARM + 0.05); expect(Math.hypot(s.foot[0] - 0.09, s.foot[1], s.foot[2])).toBeLessThan(THIGH + SHIN) }
})
test('a gesture goes along in byte 25, and one that this page does not know is none', () => {
  expect(write(base)[25]).toBe(0); expect(read(view(base))!.does).toBe(0)
  for (const g of GESTURES) { const n = numberOf(g), bytes = write({ ...base, does: n }); expect(bytes.length).toBe(SIZE); expect(bytes[25]).toBe(n); expect(n).toBeGreaterThan(0); expect(read(new DataView(bytes.buffer))).toMatchObject({ does: n, what: 'walks', time: 1234 }) }
  expect(numberOf(null)).toBe(0); for (const n of [GESTURES.length + 1, 77, 255]) { const bytes = write(base); bytes[25] = n; expect(read(new DataView(bytes.buffer))!.does).toBe(0) }
})
test('who holds a weapon up says how far it looks up, and nobody else does', () => {
  const up = read(view({ ...base, bar: 0, aims: 0.4 }))!; expect(up.aims).toBeCloseTo(0.4, 2); expect(up.pitch).toBeCloseTo(0.4, 2); expect(read(view({ ...base, bar: 0, aims: 0 }))!.aims).toBe(0)
  expect(read(view({ ...base, bar: 0 }))!.aims).toBeUndefined(); expect(read(view({ ...base, what: 'drives', bar: 0.6, aims: 0.4 }))!).toMatchObject({ what: 'drives' }); expect(read(view({ ...base, what: 'drives', bar: 0.6, aims: 0.4 }))!.aims).toBeUndefined()
})
test('what somebody drives and where a shot went is read with care', () => {
  expect(readHas({ ...BUS, more: 1 })).toEqual(BUS); expect(readHas(GUN)).toBeNull(); expect(readHas(GUN, true)).toEqual(GUN); expect(readHas(BUS, true)).toBeNull(); expect(readHas({ kind: 'bicycle', seats: 1 })).toEqual({ thing: null, rev: 1, spot: null, kind: 'bicycle', seats: 1 })
  for (const bad of [null, undefined, 7, [], { ...BUS, thing: '../x' }, { ...BUS, seats: 9 }, { ...BUS, rev: NaN }, { ...BUS, kind: 'constructor' }]) expect(readHas(bad)).toBeNull()
  // One that was hit and lives: only with a shot, and never together with one that falls.
  const shot = { from: [1, 2, 3], to: [1, 2, 4] }; expect(readHit({ hit: null, ...shot, hurt: ['w15/3/4#1', 0.5] })).toEqual({ key: null, ...shot, hurt: ['w15/3/4#1', 0.5] }); for (const hurt of [['x', 1], ['w15/3/4#1', 0], ['w15/3/4#1', 99], ['w15/3/4#1', NaN], ['w15/3/4#1'], 7]) expect(readHit({ hit: null, ...shot, hurt })).toEqual({ key: null, ...shot }); expect(readHit({ hit: 'w15/3/4#1', ...shot, hurt: ['w15/3/4#2', 1] })).toEqual({ key: 'w15/3/4#1', ...shot }); expect(readHit({ hit: null, hurt: ['w15/3/4#1', 1] })).toBeNull()
  expect(readHit({ hit: 'w15/3/4#1', from: [1, 2, 3], to: [1, 2, 4] })).toEqual({ key: 'w15/3/4#1', from: [1, 2, 3], to: [1, 2, 4] }); expect(readHit({ hit: ID(1) })).toEqual({ key: ID(1), from: null, to: null }); for (const bad of [{}, { hit: 'x' }, { hit: null, from: [1, 2, 3] }, { from: [1, 2], to: [1, 2, 3] }, { from: [1, NaN, 3], to: [1, 2, 3] }]) expect(readHit(bad)).toBeNull()
})
test('no bytes make a number that cannot be drawn', () => {
  let seed = 7; const next = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) >> 8 & 255
  for (let i = 0; i < 5000; i++) { const b = new Uint8Array(next() % 90).map(next); for (const { where } of readAll(b.buffer)) { for (const v of Object.values(where)) if (typeof v === 'number') expect(Number.isFinite(v)).toBe(true); expect(where.x).toBeLessThanOrEqual(32768) } }
  expect(read(view({ ...base, x: NaN, high: Infinity, vx: 1e9, heading: 99 }))).toMatchObject({ x: 0, high: 20000 })
})
test('a link holds the place and the room, and nothing else gets in', () => {
  const room = newRoom(), hash = hashFor({ lat: 10.774512, lon: 76.654387 }, room); expect(room).toMatch(/^[0-9a-hjkmnp-tv-z]{16}$/); expect(newRoom()).not.toBe(room)
  expect(roomFrom(hash)).toBe(room); expect(placeFrom(hash)).toEqual({ lat: 10.77451, lon: 76.65439 }); for (const bad of ['', '#at=1,2', '#with=short', `#with=${room}x`, `#with=${room.toUpperCase()}!`]) expect(roomFrom(bad)).toBeNull()
  expect(['localhost', '127.0.0.1', '[::1]'].every(onlyHere)).toBe(true); expect(onlyHere('earth.example.org')).toBe(false)
  // A friend's own phone is "localhost" for them. So the link names the computer with the game, when the server tells where it is.
  expect(linkFrom('http://localhost:8787', 'http://192.168.1.5:8787')).toBe('http://192.168.1.5:8787'); expect(linkFrom('https://earth.example.org', 'http://192.168.1.5:8787')).toBe('https://earth.example.org')
  for (const bad of [undefined, null, 5, 'javascript:alert(1)', 'http://evil.example.org:80', 'http://192.168.1.5:8787/x']) expect(linkFrom('http://localhost:8787', bad)).toBe('http://localhost:8787')
})

/** Somebody walks to the east, says so ten times a second, and the messages take 60 to 160 ms. */
function walk(speed: (t: number) => number, seconds: number, slow = (i: number) => 60 + ((i * 37) % 100)) {
  const track = createTrack(), mail: { at: number; w: Where }[] = []; let far = 0, before = 0
  for (let i = 0, sent = -Infinity; i <= seconds * 10; i++) { const t = i * 100, v = speed(t / 1000); far += (v * (t - before)) / 1000; before = t; if (v || t - sent >= 1000 || speed(t / 1000 - 0.1)) { sent = t; mail.push({ at: t + slow(i), w: { ...base, x: 23369 + far / SIDE, vx: v, vz: 0, time: (60_000 + t) & 65535 } }) } }
  mail.sort((a, b) => a.at - b.at); const out: { t: number; x: number; v: number }[] = []
  for (let t = 0; t < seconds * 1000; t += 16) { while (mail.length && mail[0].at <= t) { const m = mail.shift()!; track.add(m.w, m.at) } const s = track.at(t, SIDE); if (s) out.push({ t, x: (s.x - 23369) * SIDE, v: s.vx }) }
  return out
}
test('who walks evenly is seen walking evenly, though the messages do not come evenly', () => {
  const seen = walk(() => 1.5, 12).filter((s) => s.t > 1500), steps = seen.slice(1).map((s, i) => (s.x - seen[i].x) / 0.016)
  expect(Math.min(...steps)).toBeGreaterThan(1.1); expect(Math.max(...steps)).toBeLessThan(1.9)
  // about 0.3 s behind the truth, and the same all the time, also when the clock of the sender begins anew
  for (const s of seen) { const late = s.t / 1000 - s.x / 1.5; expect(late).toBeGreaterThan(0.1); expect(late).toBeLessThan(0.55) }
})
test('when the line gets slower for good, the movement becomes even again', () => {
  const seen = walk(() => 5, 20, (i) => (i < 60 ? 60 : 500) + ((i * 37) % 60)).filter((s) => s.t > 14_000), steps = seen.slice(1).map((s, i) => (s.x - seen[i].x) / 0.016); expect(Math.min(...steps)).toBeGreaterThan(4); expect(Math.max(...steps)).toBeLessThan(6)
})
test('who stood still does not glide away before the first step, and stops without going back', () => {
  const seen = walk((t) => (t >= 3 && t < 6 ? 5 : 0), 9); for (const s of seen) if (s.t < 3000) expect(Math.abs(s.x)).toBeLessThan(0.05)
  for (let i = 1; i < seen.length; i++) expect(seen[i].x - seen[i - 1].x).toBeGreaterThan(-0.03); expect(seen.at(-1)!.v).toBe(0)
})
test('without news one goes on for a moment and then stands', () => {
  const track = createTrack(); track.add({ ...base, vx: 10, vz: 0, time: 0 }, 0); track.add({ ...base, x: base.x + 1 / SIDE, vx: 10, vz: 0, time: 100 }, 100)
  const a = track.at(5000, SIDE)!, b = track.at(9000, SIDE)!; expect(a.x).toBe(b.x); expect((a.x - base.x) * SIDE).toBeCloseTo(3.5, 1); expect(a.vx).toBe(0)
})
test('a far jump is a jump and not a way through houses', () => {
  const track = createTrack(); track.add({ ...base, time: 0 }, 0); track.add({ ...base, x: base.x + 2, time: 100 }, 100); const s = track.at(110, SIDE)!; expect(s.x).toBe(base.x + 2); expect(s.jumps).toBe(1)
})

const someone = (id: number, name: string, over: object = {}) => ({ id, name, parked: null, look: null, colour: id % 8, friend: false, ride: null, drives: null, holds: null, ...over })
/** A connection that is only pretended. `ways`: one for each time it was opened. */
function line(room: string | null = null) {
  const ways: (Socket & { sent: Record<string, unknown>[] })[] = [], states: State[] = [], people = new Map<number, string>(), waits: (() => void)[] = [], places: number[] = [], said: string[] = [], rooms: boolean[] = [], all: unknown[] = []
  const hear: Hear = { state: (s) => states.push(s), all: (_, l) => { people.clear(); for (const p of l) people.set(p.id, p.name) }, came: (p) => people.set(p.id, p.name), is: (p) => people.set(p.id, p.name), gone: (id) => people.delete(id), where: (id) => places.push(id), said: (id, text, end) => said.push(`${id} ${text}${end ? '.' : ''}`), room: (good) => rooms.push(good), beasts: (id, rows) => all.push({ id, rows }), hit: (id, h) => all.push({ id, ...h }) }, card: Card = { name: 'Anu', parked: null, look: null }
  const t = talk({ url: 'ws://x', room, card, at: () => [5.5, 6.5], hear, later: (f) => { waits.push(f); return () => { const i = waits.indexOf(f); if (i >= 0) waits.splice(i, 1) } }, open: () => { const w = { sent: [] as unknown[], readyState: 1, bufferedAmount: 0, binaryType: '', onopen: null, onclose: null, onmessage: null, onerror: null, send(d: unknown) { w.sent.push(typeof d === 'string' ? JSON.parse(d) : d) }, close() {} }; ways.push(w as never); return w as never } })
  const get = (m: unknown) => ways.at(-1)!.onmessage!({ data: m instanceof ArrayBuffer ? m : JSON.stringify(m) }), open = () => ways.at(-1)!.onopen!(null as never), shut = (code: number) => ways.at(-1)!.onclose!({ code })
  return { t, all, ways, states, people, waits, places, said, rooms, get, open, shut }
}
test('a broken connection comes back, with the newest name and the same colour', () => {
  const l = line(); l.open(); expect(l.ways[0].sent).toEqual([{ join: null, card: { name: 'Anu', parked: null, look: null }, at: [5.5, 6.5], colour: null }]); l.get({ you: 3, people: [someone(0, 'Ravi')] }); l.get({ came: someone(2, 'Mia') }); expect([...l.people.values()]).toEqual(['Ravi', 'Mia'])
  l.t.card({ name: 'Anu K', parked: null, look: null }); l.shut(1006); l.t.where(write(base)); expect(l.states).toEqual(['joining', 'in', 'lost']); expect(l.waits.length).toBe(1); l.waits.shift()!(); l.open(); expect(l.ways[1].sent).toEqual([{ join: null, card: { name: 'Anu K', parked: null, look: null }, at: [5.5, 6.5], colour: 3 }]); l.get({ you: 3, people: [] }); expect(l.people.size).toBe(0); expect(l.states.at(-1)).toBe('in')
  const packet = new Uint8Array(29); packet[0] = 3; packet.set(write(base), 1); l.get(packet.buffer); expect(l.places).toEqual([3])
})
test('in and out of the jeep as fast as one can: the first news goes at once, and then only the newest', () => {
  const l = line(), names = () => l.ways[0].sent.slice(1).map((s) => (s as unknown as { card: Card }).card.name); l.open(); l.get({ you: 0, people: [] })
  for (let i = 1; i <= 40; i++) l.t.card({ name: `${i}`, parked: null, look: null }); expect(names()).toEqual(['1']); expect(l.waits.length).toBe(1)
  l.waits.shift()!(); expect(names()).toEqual(['1', '40']); l.waits.shift()!(); expect(names()).toEqual(['1', '40']); expect(l.waits.length).toBe(0); l.t.card({ name: 'Anu', parked: null, look: null }); expect(names()).toEqual(['1', '40', 'Anu'])
})
test('a room can be opened on the way, and when it is full one stays with who is near', () => {
  const l = line(); l.open(); l.get({ you: 0, people: [] }); l.t.room('r'); expect(l.ways[0].sent.at(-1)).toEqual({ room: 'r' }); l.get({ room: true }); l.waits.shift()!(); l.t.room(null); expect(l.ways[0].sent.at(-1)).toEqual({ room: null }); l.get({ room: true }); expect(l.rooms).toEqual([true]); expect(l.states).toEqual(['joining', 'in'])
  const f = line('r'); f.open(); f.get({ you: 0, people: [someone(1, 'Ravi')], full: true }); expect(f.rooms).toEqual([false]); expect(f.people.size).toBe(1); f.shut(1006); f.waits.shift()!(); f.open(); expect(f.ways[1].sent[0].join).toBeNull()
})
test('what one says goes at once, then twice a second the newest of it, and never what was said without a connection', () => {
  const l = line(), sent = () => l.ways.at(-1)!.sent.filter((m) => 'say' in m).map((m) => `${m.say as string}${m.end ? '.' : ''}`); l.t.say('too early', true); l.open(); l.get({ you: 0, people: [] }); for (const w of ['I', 'I am', 'I am here']) l.t.say(w, false); l.t.say('I am here now', true); expect(sent()).toEqual(['I'])
  l.waits.shift()!(); expect(sent()).toEqual(['I', 'I am here now.']); l.waits.shift()!(); expect(l.waits.length).toBe(0); l.t.say('And', false); l.t.say('And you', true); l.shut(1006); l.waits.shift()!(); l.open(); l.get({ you: 0, people: [] }); expect(sent()).toEqual([])
  l.get({ said: 4, text: 'yes', end: true }); l.get({ said: 400, text: 'no' }); l.get({ said: 4, text: 5 }); expect(l.said).toEqual(['4 yes.'])
})
test('living things and shots go out and come in, and not without a connection', () => {
  const l = line(), sent = () => l.ways.at(-1)!.sent.slice(1); l.t.beasts([['a']]); l.t.hit({ key: ID(1), from: null, to: null }); l.open(); l.get({ you: 0, people: [someone(4, 'Ravi', { drives: BUS, holds: { ...GUN, kind: 'bus' } })] }); expect(sent()).toEqual([])
  l.t.beasts([['a']]); l.t.hit({ key: null, from: [1, 2, 3], to: [4, 5, 6] }); expect(sent()).toEqual([{ beasts: [['a']] }, { hit: null, from: [1, 2, 3], to: [4, 5, 6] }]); (l.ways[0] as { bufferedAmount: number }).bufferedAmount = 5000; l.t.beasts([['b']]); expect(sent().length).toBe(2)
  for (const m of [{ beasts: 4, list: [[1]] }, { beasts: 4 }, { beasts: 999, list: [] }, { by: 4, hit: ID(1), from: null, to: null }, { by: 4, hit: 5 }, { by: 'x', hit: ID(1) }]) l.get(m); expect(l.all).toEqual([{ id: 4, rows: [[1]] }, { id: 4, key: ID(1), from: null, to: null }])
})
test('rubbish does no harm, and who is sent away for good does not come again', () => {
  const l = line(); l.open(); for (const m of [null, 5, {}, { came: 7 }, { is: { id: 'x' } }, { gone: 'y' }, { you: 0 }, { people: [] }, { you: 999, people: [] }, { said: 1 }, new ArrayBuffer(3)]) l.get(m); expect(l.people.size).toBe(0); l.shut(4002); expect(l.states).toEqual(['joining', 'refused']); expect(l.waits.length).toBe(0)
  const e = line(); e.open(); e.shut(1006); e.t.end(); expect(e.waits.length).toBe(0)
})

test('nothing is sent before one comes down and nothing after one has left the ground', async () => {
  let hear: Hear | null = null; const did: string[] = [], events: string[] = [], clock = { t: 0 }, at = { x: 1.5, y: 2.5, high: 3 }
  const t = createTogether({ url: 'x', clock: () => clock.t, wait: () => new Promise(() => {}), on: { changed: () => {}, came: (f) => events.push(`came ${f.name}`), left: (f) => events.push(`left ${f.name}`), state: (s) => events.push(s), full: () => events.push('full') },
    begin: (o) => { hear = o.hear; did.push(`open ${o.room} ${o.card.name} ${o.at().join()}`); return { card: (c) => did.push(`card ${c.name}`), room: (r) => did.push(`room ${r}`), where: (b) => did.push(`where ${read(new DataView(b.buffer))!.what}`), say: (s) => did.push(`say ${s}`), ride: (id) => did.push(`ride ${id}`) > 0, beasts: () => did.push('beasts'), hit: () => did.push('hit'), end: () => did.push('end') } } })
  const { time: _, away: __, ...here } = base
  t.name('Anu'); t.meet('r'); t.here(here, 0); t.say('hello', true); expect(did).toEqual([])
  const known = t.arrive(at); expect(did).toEqual(['open r Anu 1.5,2.5']); hear!.all(6, [someone(0, 'Ravi')]); hear!.state('in'); let ends = false; void known.then(() => { ends = true }); await new Promise((f) => setTimeout(f, 5)); expect(ends).toBe(false); hear!.where(0, base); await known; expect(t.people()[0].track.last).toEqual(base); expect(t.colour).toBe(6); expect(t.people().map((p) => p.name)).toEqual(['Ravi'])
  t.down({ ...at, x: 1.6 }); clock.t = 100; t.here(here, 100); clock.t = 150; t.here({ ...here, x: here.x + 0.01 }, 150); t.here({ ...here, vx: 0, vz: 0 }, 210); t.here({ ...here, vx: 0, vz: 0 }, 400); t.say('hello', true); expect(did.slice(1)).toEqual(['where nowhere', 'where walks', 'where walks', 'say hello'])
  hear!.said(0, 'yes', true); expect(t.people()[0].said).toEqual({ text: 'yes', at: 150, end: true }); hear!.room(false); expect(t.full).toBe(true); hear!.gone(0); hear!.came(someone(1, 'Mia')); expect(events).toEqual(['in', 'full', 'left Ravi', 'came Mia'])
  did.length = 0; t.leave(); t.here(here, 900); t.say('more', true); t.parked([1, 2, 3, 4]); t.name('Anu K'); expect(did).toEqual(['end']); expect(t.people()).toEqual([]); expect(t.state).toBeNull(); expect(t.room).toBe('r')
  // On a bad line the way down does not wait for ever.
  const slow = createTogether({ url: 'x', wait: () => Promise.resolve(), on: { changed() {}, came() {}, left() {}, state() {}, full() {} }, begin: () => ({ card() {}, room() {}, where() {}, say() {}, ride: () => true, beasts() {}, hit() {}, end() {} }) }); await slow.arrive(at)
})

test('riding along: a seat is asked for, given, refused, and over when the driver is gone', async () => {
  let hear: Hear | null = null; const did: string[] = [], guests: string[] = [], no: string[] = []
  const t = createTogether({ url: 'x', wait: () => Promise.resolve(), on: { changed() {}, came() {}, left() {}, state() {}, full() {}, guest: (f, on) => guests.push(`${f.name} ${on}`) }, begin: (o) => { hear = o.hear; return { card() {}, room() {}, where() {}, say() {}, ride: (id) => did.push(`${id}`) > 0, beasts() {}, hit() {}, end() {} } } })
  t.sit(1, () => no.push('no line')); expect(no).toEqual(['no line']); await t.arrive({ x: 1, y: 2, high: 3 }); hear!.all(0, [someone(1, 'Ravi'), someone(2, 'Mia')]); hear!.state('in')
  // Asked once, though one taps twice. Then it is there, and getting out needs no answer.
  t.sit(1, () => no.push('full')); t.sit(1, () => no.push('full')); expect(did).toEqual(['1']); expect(t.ride).toBeNull(); hear!.ride!({ with: 1, seat: 2 }); expect(t.ride).toEqual({ with: 1, seat: 2 }); t.getOut(); t.getOut(); expect(did).toEqual(['1', 'null']); expect(t.ride).toBeNull()
  t.sit(1, () => no.push('full')); hear!.ride!(null); expect(no).toEqual(['no line', 'full']); // and an answer that nobody waits for any more is given back
  t.sit(1, () => no.push('late')); t.getOut(); did.length = 0; hear!.ride!({ with: 1, seat: 1 }); expect(t.ride).toBeNull(); expect(did).toEqual(['null'])
  // The driver is gone: for oneself, and for others who rode with them.
  t.sit(1, () => {}); hear!.ride!({ with: 1, seat: 1 }); hear!.is(someone(2, 'Mia', { ride: { with: 1, seat: 2 } })); hear!.gone(1); expect(t.ride).toBeNull(); expect(t.people()[0].ride).toEqual({ with: null, seat: 2 })
  hear!.is(someone(2, 'Mia', { ride: { with: 'you', seat: 1 } })); hear!.is(someone(2, 'Mia K', { ride: { with: 'you', seat: 1 } })); hear!.is(someone(2, 'Mia K')); expect(guests).toEqual(['Mia true', 'Mia K false'])
  hear!.came(someone(3, 'Ben')); t.sit(3, () => {}); hear!.ride!({ with: 3, seat: 1 }); hear!.state('lost'); expect(t.ride).toBeNull()
})
const beast = (key: string, over: Partial<Row> = {}): Row => ({ key, thing: ID(50), rev: 1, x: 23369.5, y: 15397.5, high: 80, heading: 1, speed: 1, does: 'walks', pet: false, ...over })
test('living things: four times a second, twelve of them, the pets first, and what stands only once a second', async () => {
  let hear: Hear | null = null; const clock = { t: 1000 }, sent: unknown[][][] = [], cards: Card[] = [], hits: Hit[] = [], heard: string[] = [], backs: string[] = []
  const t = createTogether({ url: 'x', clock: () => clock.t, wait: () => Promise.resolve(), on: { changed() {}, came() {}, left() {}, state() {}, full() {}, beasts: (f, rows) => heard.push(`on ${f.name} ${rows.length}`) }, begin: (o) => { hear = o.hear; return { card: (c) => cards.push(c), room() {}, where() {}, say() {}, ride: () => true, beasts: (r) => sent.push(r as unknown[][]), hit: (h) => hits.push(h), end() {} } } })
  const asked: number[] = [], rows = (...r: Row[]) => () => { asked.push(r.length); return r }, off = t.listen({ beasts: (f, r) => heard.push(`${f.name} ${r.map((b) => b.key).join()}`), hit: (f, h) => heard.push(`${f.name} hit ${h.key}`), back: (f, s) => backs.push(`${f.name} ${s}`) })
  t.beasts(rows(beast(ID(1)))); await t.arrive({ x: 1, y: 2, high: 3 }); hear!.all(0, []); hear!.state('in'); t.beasts(rows(beast(ID(1)))); t.hit(ID(1), null, null); expect(asked).toEqual([]); // alone: nobody is told, and nothing is calculated
  hear!.came(someone(1, 'Ravi')); for (let i = 0; i < 60; i++) { t.beasts(rows(beast(ID(1), { x: 23369 + i / 1e4 }))); clock.t += 1000 / 60 } expect(sent.length).toBe(4); expect(asked.length).toBe(4)
  clock.t += 3000; sent.length = 0; for (let i = 0; i < 180; i++) { t.beasts([beast(ID(1), { speed: 0 })]); clock.t += 1000 / 60 } expect(sent.length).toBe(3)
  clock.t += 3000; t.beasts([...Array.from({ length: 15 }, (_, i) => beast(ID(i))), beast(ID(40), { pet: true })]); expect(sent.at(-1)!.length).toBe(12); expect(sent.at(-1)![0][0]).toBe(ID(40))
  hear!.beasts!(1, [['rubbish'], [ID(9), ID(50), 1, 23369, 15397, 80, 1, 0, 1, 0]]); hear!.beasts!(7, [[ID(9), ID(50), 1, 23369, 15397, 80, 1, 0, 1, 0]]); hear!.hit!(1, { key: ID(9), from: null, to: null }); off(); hear!.hit!(1, { key: ID(9), from: null, to: null }); expect(heard).toEqual(['on Ravi 1', `Ravi ${ID(9)}`, `Ravi hit ${ID(9)}`])
  const two = t.listen({ back: (f, s) => backs.push(`${f.name} ${s}`) }); hear!.is(someone(1, 'Ravi', { drives: BUS, holds: GUN })); hear!.is(someone(1, 'Ravi', { drives: BUS })); hear!.gone(1); expect(backs).toEqual([`Ravi ${GUN.spot}`, `Ravi ${BUS.spot}`]); two(); hear!.came(someone(1, 'Ravi'))
  // What one drives is told once, and it is over when one leaves the ground.
  t.hit(null, [1, 2, 3], [1, 2, 4]); expect(hits.length).toBe(1); t.drives(null); expect(cards.length).toBe(0); t.drives(BUS); t.drives({ ...BUS }); t.holds(GUN); expect(cards.map((c) => [c.drives?.kind, c.holds?.kind])).toEqual([['bus', undefined], ['bus', 'gun']]); t.leave(); await t.arrive({ x: 1, y: 2, high: 3 }); t.name('Anu'); expect(cards.at(-1)).toMatchObject({ name: 'Anu', drives: null, holds: null })
})
// ---- The people as one sees them. Without a graphics card and without letters: only where everything is.
const LIFE: DriveLife = { is: 'drive', kind: 'truck', base: 4, wheel: 0.5, half: 1, box: { wide: 1.2, front: 3, back: 5, high: 3 }, seat: [0.6, 1.7, -2], floor: 1.1, helm: [0.6, 2, -2.5, 0.5, 0.23], bars: false, seats: [[-0.6, 1.7, -2, 0], [-0.6, 1.4, 1, 0], [0.6, 1.4, 1, 0]] }, RIFLE: GunLife = { is: 'gun', grip: [0, 0.1, 0.1], hand2: [0, 0.1, -0.2], muzzle: [0, 0.15, -0.6] }
async function seen(friends: Friend[], lives: Record<string, Life | null> = {}) {
  const ink = new Proxy({}, { get: (_, k) => (k === 'measureText' ? (t: string) => ({ width: t.length * 10 }) : () => {}), set: () => true }); vi.stubGlobal('document', { createElement: () => ({ getContext: () => ink }), addEventListener() {} }); vi.stubGlobal('Worker', class { postMessage() {} terminate() {} })
  const { makeLook } = await import('../src/world/look'), scene = new Scene(), camera = new PerspectiveCamera(50, 2, 0.1, 5000), box = new BoxGeometry(), asked: string[] = [], freed: string[] = [], things: Group[] = []; let moved = (_x: number, _z: number): void => {}; camera.position.set(0, 3, 12); camera.updateMatrixWorld()
  const others = createOthers({ scene, look: makeLook(), ground: { frame: { zero: { x: 23369, y: 15397 }, side: SIDE }, onShift: (f: typeof moved) => { moved = f; return () => {} } } as never, physics: { under: () => ({ y: 80 }) } as never, calm: true, people: () => friends, level: () => 2, shapes: { body: box, wheel: box, hand: box }, prepare: () => Promise.resolve(),
    model: (thing, rev) => { asked.push(`${thing} ${rev}`); if (!(thing in lives)) return Promise.resolve(null); const g = new Group().add(new Mesh(box, new MeshStandardMaterial())); things.push(g); return Promise.resolve({ thing: g, life: lives[thing], free: () => freed.push(thing) }) } })
  let now = 1000; const run = async (seconds = 1) => { for (let i = 0; i < seconds * 20; i++) { now += 50; for (const f of friends) if (i % 2 === 0) f.track.add({ ...(f.track.last as Where), time: now & 65535 }, now); others.update(camera, 0.05, now, null, false, null, 800, 400); if (i % 4 === 0) await new Promise((f) => setTimeout(f, 0)) } }
  return { others, run, asked, freed, things, scene, shift: (x: number, z: number) => moved(x, z) }
}
afterEach(() => { vi.unstubAllGlobals() })
/** Somebody at so many metres from the first place, x to the east and z to the south. */
function friend(id: number, name: string, w: Partial<Where>, over: Partial<Friend> = {}, x = 0, z = 0): Friend { const track = createTrack(); track.add({ ...base, pitch: 0, roll: 0, bar: 0, deep: 0, vx: 0, vz: 0, heading: 0, look: 0, x: 23369 + x / SIDE, y: 15397 + z / SIDE, high: 80, ...w }, 0); return { id, name, parked: null, colour: id % 8, friend: false, track, said: null, look: null, ride: null, drives: null, holds: null, ...over } }

test('a friend beside the bus is offered a seat: at both sides, along all of it, and where it stood before', async () => {
  const { farFrom } = await import('../src/assets/ride'), ravi = friend(1, 'Ravi', { what: 'bus' }), { others, run } = await seen([ravi]); await run()
  for (const x of [-3.9, -2, -1.6, 1.6, 2, 3.9]) for (const z of [-7, -4, 0, 3, 7]) expect(others.offer(x, z), `${x} ${z}`).toMatchObject({ id: 1, name: 'Ravi', bike: false }); for (const [x, z] of [[-5, 0], [5, 0], [0, 10], [0, -9]]) expect(others.offer(x, z)).toBeNull()
  // The bug: he drove only 4 metres. On the page of his friend the same bus still stands at its old place too, behind him, and there it is nearer than the one he drives. So one could take it a second time, and no seat was offered.
  const old = { x: 0, z: 4 }, me = { x: 1.7, z: 8 }, still = farFrom('bus', me.x - old.x, me.z - old.z, 0, 10.9), seat = others.offer(me.x, me.z)!; expect(still).toBeLessThan(seat.far); expect(others.out().size).toBe(0)
  // His card says from which spot it is, and nothing stands there any more.
  ravi.drives = BUS; expect([...others.out()]).toEqual([BUS.spot]); ravi.holds = GUN; expect(others.out()).toEqual(new Set([BUS.spot, GUN.spot])); ravi.drives = ravi.holds = null; expect(others.out().size).toBe(2)
  // When he gets out it takes a moment until this page knows where it stands now. Until then it stands nowhere.
  await run(2); expect(others.out().size).toBe(2); await run(1.5); expect(others.out().size).toBe(0); others.dispose()
})
test('who drives something from the card is drawn with the real one, and its seats are where they are in it', async () => {
  const card: Has = { thing: ID(7), rev: 3, spot: ID(8), kind: 'truck', seats: 3 }, ravi = friend(1, 'Ravi', { what: 'drives' }), list = [ravi], { others, run, asked, freed, things } = await seen(list, { [ID(7)]: LIFE }), to = new Vector3()
  // The place may come before the card: then there is nothing to draw, and nothing to get into.
  await run(); expect(asked).toEqual([]); expect(others.offer(1.8, 0)).toBeNull(); ravi.drives = card; await run(); expect(asked).toEqual([`${ID(7)} 3`]); expect(things[0].parent!.parent!.visible).toBe(true)
  // From its sides: 1.2 m wide, 3 m to the front (north), 5 m to the back.
  expect(others.offer(4.3, 0)).toMatchObject({ name: 'Ravi', bike: false }); expect(others.offer(1.8, 7.9)).not.toBeNull(); expect(others.offer(1.8, -6.6)).toBeNull(); expect(others.seat(1, to)).toBe(true); expect(to.toArray().map((v) => +v.toFixed(2))).toEqual([-0.6, 82.1, -2])
  // Two sit there, the third seat is free, and then none.
  list.push(friend(2, 'Mia', { what: 'rides' }, { ride: { with: 1, seat: 1 } }), friend(3, 'Ben', { what: 'rides' }, { ride: { with: 1, seat: 2 } })); await run(); expect(others.seat(1, to)).toBe(true); expect(to.x).toBeCloseTo(0.6); expect(others.spots().find((s) => s.id === 3)).toMatchObject({ x: -0.6, y: 81.4, z: 1 })
  list.push(friend(4, 'Eva', { what: 'rides' }, { ride: { with: 1, seat: 3 } })); await run(); expect(others.offer(1.8, 0)).toBeNull(); list.splice(1); await run()
  // The server gives no more seats than the card says.
  ravi.drives = { ...card, seats: 0 }; expect(others.offer(1.8, 0)).toBeNull(); ravi.drives = { ...card, kind: 'car', thing: ID(9) }; await run(); expect(freed).toEqual([ID(7)]); expect(asked.at(-1)).toBe(`${ID(9)} 3`); expect(others.offer(1.8, 0)).not.toBeNull() // this one cannot be had, so one sees a plain car
  others.dispose(); await run(0.1)
})
test('who rides a bicycle that was made, and who holds a gun, is seen with it', async () => {
  const ravi = friend(1, 'Ravi', { what: 'bicycle' }, { drives: { thing: ID(5), rev: 1, spot: null, kind: 'bicycle', seats: 1 } }), mia = friend(2, 'Mia', { what: 'walks', aims: 0.3, pitch: 0.3, bar: 1 }, { holds: GUN }, 4), { others, run, asked, freed, things } = await seen([ravi, mia], { [ID(5)]: null, [GUN.thing!]: RIFLE }); await run()
  expect(asked.sort()).toEqual([`${GUN.thing} 1`, `${ID(5)} 1`]); for (const [i, t] of things.entries()) { let p: Group['parent'] = t; /* her body is never ready here, for there is no worker: then nobody sees the gun alone */ while (p?.parent) { if (!i) expect(p.visible).toBe(true); p = p.parent } expect(p).toBeInstanceOf(Scene) } expect(others.offer(0.5, 1)).toMatchObject({ name: 'Ravi', bike: true }); others.shot(2); others.shot(77)
  /* in the bag: not in the hand, and not at its spot either */ mia.holds = { ...GUN, bag: true }; await run(0.3); expect(freed).toEqual([GUN.thing]); expect([...others.out()]).toContain(GUN.spot); mia.holds = null; await run(0.3); expect(freed).toEqual([GUN.thing]); others.dispose(); expect(freed.sort()).toEqual([GUN.thing, ID(5)].sort())
})
test('the animals are told who walks and what drives here, with its size, in the same objects each time', async () => {
  const mia = friend(1, 'Mia', { what: 'walks', vx: 3, vz: 4, look: 1 }, { parked: [23369 + 30 / SIDE, 15397, 80, 2] }), ravi = friend(2, 'Ravi', { what: 'drives', heading: Math.PI / 2, vx: 2 }, { drives: { thing: ID(7), rev: 1, spot: null, kind: 'truck', seats: 3 } }, 50), list = [mia, ravi, friend(3, 'Ben', { what: 'rides' }, { ride: { with: 2, seat: 1 } }, 50), friend(4, 'Eva', { what: 'bicycle' }, {}, 70), friend(5, 'Anu', { what: 'bus' }, {}, 90), friend(6, 'Joy', { what: 'jeep', heading: 1 }, {}, 110), friend(7, 'Far', { what: 'walks' }, {}, 2000), friend(8, 'New', { what: 'nowhere' })]
  const { others, run, shift } = await seen(list, { [ID(7)]: LIFE }), { people, cars } = others.around(), of = (x: number) => { const c = cars.find((c) => Math.abs(c.x - x) < 3)!; return [c.heading, c.speed, c.wide, c.long].map((v) => +v.toFixed(2)) }; await run(2)
  expect(people.map((p) => [+p.y.toFixed(1), +p.speed.toFixed(2)])).toEqual([[80, 5]]); expect(cars.length).toBe(5); expect(of(30)).toEqual([2, 0, 1, 2.2]); expect(of(70)).toEqual([0, 0, 0.4, 1]); expect(of(110)).toEqual([1, 0, 1, 2.2]); expect(of(90)).toEqual([0, 0, 1.25, 5.61])
  // The truck goes east, and its box reaches farther back than to the front: 3 m and 5 m from its place. So the middle of it lies 1 m behind.
  expect(of(50)).toEqual([1.57, 2, 1.2, 4]); const truck = cars.find((c) => c.long === 4)!, its = others.spots().find((s) => s.id === 2)!; expect(truck.x - its.x).toBeCloseTo(-1); expect(truck.z - its.z).toBeCloseTo(0)
  // When the land counts from another place, they go along at once. Who gets in is not among the walkers any more.
  const [x, z, was] = [truck.x, people[0].z, [...cars]]; shift(100, -50); expect([truck.x - x, people[0].z - z]).toEqual([100, -50]); await run(0.1); expect(cars.every((c, i) => c === was[i])).toBe(true); mia.ride = { with: 2, seat: 2 }; await run(0.1); expect(people).toEqual([]); list.length = 0; await run(0.1); expect(cars).toEqual([]); mia.ride = null; list.push(mia); await run(0.1); expect([people.length, cars.length]).toEqual([1, 1]); expect(others.around().cars).toBe(cars); expect(cars[0]).toBe(was[0]); others.dispose()
})
test('the same file is read once for all who have it, and goes when nobody has', async () => {
  vi.useFakeTimers(); try {
    let reads = 0, frees = 0; const thing = new Group(); thing.userData.life = LIFE; const reals = createReals({ file: (id) => (id === ID(1) ? Promise.resolve(new ArrayBuffer(1)) : Promise.reject(new Error('gone'))), read: () => { reads++; return Promise.resolve({ thing, signs: null as never, night: () => {}, free: () => { frees++ } }) } }), quiet = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const [a, b] = await Promise.all([reals.of(ID(1), 1), reals.of(ID(1), 1)]); expect(reads).toBe(1); expect(a!.thing).not.toBe(b!.thing); expect(a!.life).toEqual(LIFE); a!.free!(); a!.free!(); vi.advanceTimersByTime(60_000); expect(frees).toBe(0); b!.free!(); vi.advanceTimersByTime(10_000); const c = await reals.of(ID(1), 1); vi.advanceTimersByTime(60_000); expect([reads, frees]).toEqual([1, 0]); c!.free!(); vi.advanceTimersByTime(40_000); expect(frees).toBe(1)
    expect(await reals.of(ID(2), 1)).toBeNull(); expect(quiet).toHaveBeenCalledTimes(1); await reals.of(ID(1), 1); expect(reads).toBe(2); reals.dispose(); expect(frees).toBe(2)
  } finally { vi.useRealTimers(); vi.restoreAllMocks() }
})
test('who comes down where somebody stands gets a place beside them, and two who come at once do not get the same', () => {
  const at = { x: 100, z: 50 }, free = (people: { x: number; z: number; coming: boolean }[]) => freeSpots(at, 0.7, people)[0], stands = (p: { x: number; z: number }) => ({ ...p, coming: false }), coming = (p: { x: number; z: number }) => ({ ...p, coming: true }); expect(free([])).toEqual(at)
  // One after the other, each of them sees those who came before.
  const all: { x: number; z: number; coming: boolean }[] = []; for (let i = 0; i < 17; i++) all.push(stands(free(all))); for (const a of all) for (const b of all) if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(1.2)
  // The third one comes while the first two are still on the way, and the second has not said yet which place it took.
  const first = free([]), second = free([coming(at)]), third = free([coming(first), coming(at)]); expect(new Set([first, second, third].map((p) => p.x.toFixed(2))).size).toBe(3); expect(free([stands({ x: 300, z: 50 })])).toEqual(at)
})

test('words over a head: three lines at most, the newest ones, and no letter is broken', () => {
  const wide = (s: string) => long(s) * 8, lines = (t: string, w = 160) => lastLines(t, w, wide); expect(lines('hello')).toEqual(['hello']); expect(lines('one two three four five six')).toEqual(['one two three four', 'five six'])
  const text = Array.from({ length: 40 }, (_, i) => `word${i}`).join(' '), l = lines(text); expect(l.length).toBe(3); expect(l[0]).toMatch(/^… /); expect(l[2]).toMatch(/word39$/); for (const x of l) expect(wide(x)).toBeLessThanOrEqual(160)
  // More words at the end leave the full lines where they are.
  const a = wrap(text, 160, wide), b = wrap(`${text} and more`, 160, wide); expect(b.slice(0, a.length - 1)).toEqual(a.slice(0, -1))
  for (const t of ['മലയാളത്തിൽസംസാരിക്കുന്നവർക്ക്വേണ്ടിഎഴുതിയത്', 'नमस्तेआपकैसेहैंमैंठीकहूँधन्यवाद', '👨‍👩‍👧👍🏽🇮🇳👨‍👩‍👧👍🏽🇮🇳👨‍👩‍👧👍🏽🇮🇳']) { const w = wrap(t, 40, wide), letters = (s: string) => [...new Intl.Segmenter().segment(s)].map((x) => x.segment); expect(w.join('')).toBe(t); expect(w.length).toBeGreaterThan(1); expect(w.flatMap(letters)).toEqual(letters(t)) }
  expect(wrap('', 100, wide)).toEqual([]); expect(lines('a'.repeat(500)).length).toBe(3); expect(stays('hello')).toBe(6); expect(stays('x'.repeat(140))).toBe(11)
})
test('when several people talk, one can read all of them', () => {
  const room = { left: 0, right: 844, low: 0, high: 390 }, boxes = [{ x: 400, y: 200, w: 200, h: 60 }, { x: 430, y: 210, w: 220, h: 40 }, { x: 410, y: 190, w: 100, h: 30 }, { x: 5, y: 100, w: 200, h: 60 }, { x: 800, y: 500, w: 200, h: 60 }], moved = stack(boxes, room).map((m, i) => ({ ...boxes[i], x: boxes[i].x + m!.x, y: boxes[i].y + m!.y })); expect(moved[0]).toEqual(boxes[0])
  for (const a of moved) { expect(a.x - a.w / 2).toBeGreaterThanOrEqual(0); expect(a.x + a.w / 2).toBeLessThanOrEqual(844); expect(a.y + a.h).toBeLessThanOrEqual(390); for (const b of moved) if (a !== b) expect(Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || a.y >= b.y + b.h || b.y >= a.y + a.h).toBe(true) }
  // No room above: then it goes to the side, and it stays there though the other side is a little nearer a moment later.
  const low = { ...room, high: 150 }, two = (x: number, was?: { x: number; y: number }) => stack([{ x: 400, y: 80, w: 200, h: 60 }, { x, y: 80, w: 200, h: 60, was }], low)[1]!, first = two(405); expect(first.y).toBe(0); expect(first.x).toBeGreaterThan(100); expect(two(396, first).x).toBeGreaterThan(100)
// Never down over a face: who has no place is not shown, and needs a little more room to come back.
  const many = stack(Array.from({ length: 16 }, () => ({ x: 400, y: 250, w: 200, h: 60 })), room); expect(many.some((m) => m === null)).toBe(true); expect(many.filter(Boolean).length).toBeGreaterThan(4); for (const m of many) if (m) expect(m.y).toBeGreaterThan(-31)
  const tight = (hidden: boolean) => stack([{ x: 300, y: 80, w: 200, h: 60 }, { x: 300, y: 80, w: 200, h: 60, hidden }], { left: 200, right: 610, low: 80, high: 140 })[1]; expect(tight(false)).not.toBeNull(); expect(tight(true)).toBeNull()
})
test('names in a crowd do not lie over each other', () => {
  const name = (x: number, hidden = false) => ({ x, y: 100, w: 60, h: 24, hidden }); expect(clear([name(100), name(130), name(165), name(300)])).toEqual([true, false, true, true]); expect(clear([name(100)], [{ x: 110, y: 110, w: 200, h: 60 }])).toEqual([false])
  // Two that only just touch do not come and go.
  expect(clear([name(100), name(159)])).toEqual([true, true]); expect(clear([name(100), name(159, true)])).toEqual([true, false])
})
