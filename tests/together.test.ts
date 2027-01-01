import { expect, test } from 'vitest'
import { placeFrom } from '../src/world/geo'
import { GESTURES, numberOf } from '../src/person/gestures'
import { freeSpots } from '../src/together/beside'
import { createTrack } from '../src/together/follow'
import { clear, lastLines, long, stack, stays, wrap } from '../src/together/lines'
import { talk, type Card, type Hear, type Socket, type State } from '../src/together/talk'
import { createTogether } from '../src/together/together'
import { SEATS } from '../src/person/seats'
import { FORE_ARM, SHIN, THIGH, UPPER_ARM } from '../src/person/shape'
import { SIZE, hashFor, linkFrom, newRoom, onlyHere, read, readAll, roomFrom, write, type Where } from '../src/together/wire'

const SIDE = 1200, base: Where = { what: 'walks', x: 23369.123456, y: 15397.654321, high: 83.27, heading: 1.2, look: -2.9, vx: 1.5, vz: -0.4, pitch: 0.2, roll: -0.1, bar: 0.3, deep: 0.42, grounded: true, lights: false, brakes: true, away: false, lies: false, time: 1234 }
const view = (w: Where) => new DataView(write(w).buffer)

test('a place goes through 28 bytes and comes out the same', () => {
  const w = read(view(base))!; expect(write(base).length).toBe(SIZE)
  expect(Math.abs(w.x - base.x) * SIDE).toBeLessThan(0.01); expect(Math.abs(w.y - base.y) * SIDE).toBeLessThan(0.01); expect(w.high).toBeCloseTo(83.27, 2)
  for (const k of ['heading', 'look', 'vx', 'vz'] as const) expect(w[k]).toBeCloseTo(base[k], 2); for (const k of ['pitch', 'roll', 'bar'] as const) expect(Math.abs(w[k] - base[k])).toBeLessThan(0.007)
  expect([w.what, w.grounded, w.lights, w.brakes, w.away, w.time, w.deep]).toEqual(['walks', true, false, true, false, 1234, 0.42]); for (const what of ['nowhere', 'jeep', 'bicycle', 'motorbike'] as const) expect(read(view({ ...base, what }))!.what).toBe(what)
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

const someone = (id: number, name: string, over: object = {}) => ({ id, name, parked: null, look: null, colour: id % 8, friend: false, ride: null, ...over })
/** A connection that is only pretended. `ways`: one for each time it was opened. */
function line(room: string | null = null) {
  const ways: (Socket & { sent: Record<string, unknown>[] })[] = [], states: State[] = [], people = new Map<number, string>(), waits: (() => void)[] = [], places: number[] = [], said: string[] = [], rooms: boolean[] = []
  const hear: Hear = { state: (s) => states.push(s), all: (_, l) => { people.clear(); for (const p of l) people.set(p.id, p.name) }, came: (p) => people.set(p.id, p.name), is: (p) => people.set(p.id, p.name), gone: (id) => people.delete(id), where: (id) => places.push(id), said: (id, text, end) => said.push(`${id} ${text}${end ? '.' : ''}`), room: (good) => rooms.push(good) }, card: Card = { name: 'Anu', parked: null, look: null }
  const t = talk({ url: 'ws://x', room, card, at: () => [5.5, 6.5], hear, later: (f) => { waits.push(f); return () => { const i = waits.indexOf(f); if (i >= 0) waits.splice(i, 1) } }, open: () => { const w = { sent: [] as unknown[], readyState: 1, bufferedAmount: 0, binaryType: '', onopen: null, onclose: null, onmessage: null, onerror: null, send(d: unknown) { w.sent.push(typeof d === 'string' ? JSON.parse(d) : d) }, close() {} }; ways.push(w as never); return w as never } })
  const get = (m: unknown) => ways.at(-1)!.onmessage!({ data: m instanceof ArrayBuffer ? m : JSON.stringify(m) }), open = () => ways.at(-1)!.onopen!(null as never), shut = (code: number) => ways.at(-1)!.onclose!({ code })
  return { t, ways, states, people, waits, places, said, rooms, get, open, shut }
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
test('rubbish does no harm, and who is sent away for good does not come again', () => {
  const l = line(); l.open(); for (const m of [null, 5, {}, { came: 7 }, { is: { id: 'x' } }, { gone: 'y' }, { you: 0 }, { people: [] }, { you: 999, people: [] }, { said: 1 }, new ArrayBuffer(3)]) l.get(m); expect(l.people.size).toBe(0); l.shut(4002); expect(l.states).toEqual(['joining', 'refused']); expect(l.waits.length).toBe(0)
  const e = line(); e.open(); e.shut(1006); e.t.end(); expect(e.waits.length).toBe(0)
})

test('nothing is sent before one comes down and nothing after one has left the ground', async () => {
  let hear: Hear | null = null; const did: string[] = [], events: string[] = [], clock = { t: 0 }, at = { x: 1.5, y: 2.5, high: 3 }
  const t = createTogether({ url: 'x', clock: () => clock.t, wait: () => new Promise(() => {}), on: { changed: () => {}, came: (f) => events.push(`came ${f.name}`), left: (f) => events.push(`left ${f.name}`), state: (s) => events.push(s), full: () => events.push('full') },
    begin: (o) => { hear = o.hear; did.push(`open ${o.room} ${o.card.name} ${o.at().join()}`); return { card: (c) => did.push(`card ${c.name}`), room: (r) => did.push(`room ${r}`), where: (b) => did.push(`where ${read(new DataView(b.buffer))!.what}`), say: (s) => did.push(`say ${s}`), ride: (id) => did.push(`ride ${id}`) > 0, end: () => did.push('end') } } })
  const { time: _, away: __, ...here } = base
  t.name('Anu'); t.meet('r'); t.here(here, 0); t.say('hello', true); expect(did).toEqual([])
  const known = t.arrive(at); expect(did).toEqual(['open r Anu 1.5,2.5']); hear!.all(6, [someone(0, 'Ravi')]); hear!.state('in'); let ends = false; void known.then(() => { ends = true }); await new Promise((f) => setTimeout(f, 5)); expect(ends).toBe(false); hear!.where(0, base); await known; expect(t.people()[0].track.last).toEqual(base); expect(t.colour).toBe(6); expect(t.people().map((p) => p.name)).toEqual(['Ravi'])
  t.down({ ...at, x: 1.6 }); clock.t = 100; t.here(here, 100); clock.t = 150; t.here({ ...here, x: here.x + 0.01 }, 150); t.here({ ...here, vx: 0, vz: 0 }, 210); t.here({ ...here, vx: 0, vz: 0 }, 400); t.say('hello', true); expect(did.slice(1)).toEqual(['where nowhere', 'where walks', 'where walks', 'say hello'])
  hear!.said(0, 'yes', true); expect(t.people()[0].said).toEqual({ text: 'yes', at: 150, end: true }); hear!.room(false); expect(t.full).toBe(true); hear!.gone(0); hear!.came(someone(1, 'Mia')); expect(events).toEqual(['in', 'full', 'left Ravi', 'came Mia'])
  did.length = 0; t.leave(); t.here(here, 900); t.say('more', true); t.parked([1, 2, 3, 4]); t.name('Anu K'); expect(did).toEqual(['end']); expect(t.people()).toEqual([]); expect(t.state).toBeNull(); expect(t.room).toBe('r')
  // On a bad line the way down does not wait for ever.
  const slow = createTogether({ url: 'x', wait: () => Promise.resolve(), on: { changed() {}, came() {}, left() {}, state() {}, full() {} }, begin: () => ({ card() {}, room() {}, where() {}, say() {}, ride: () => true, end() {} }) }); await slow.arrive(at)
})

test('riding along: a seat is asked for, given, refused, and over when the driver is gone', async () => {
  let hear: Hear | null = null; const did: string[] = [], guests: string[] = [], no: string[] = []
  const t = createTogether({ url: 'x', wait: () => Promise.resolve(), on: { changed() {}, came() {}, left() {}, state() {}, full() {}, guest: (f, on) => guests.push(`${f.name} ${on}`) }, begin: (o) => { hear = o.hear; return { card() {}, room() {}, where() {}, say() {}, ride: (id) => did.push(`${id}`) > 0, end() {} } } })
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
