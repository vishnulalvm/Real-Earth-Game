// Everybody who is on the ground: who is near whom, who belongs to the same friends, and passing on where they are and what they say. Only rules: no network and no clock of its own, so that a test plays it in a moment.
// Nothing of this is ever written to the disk or into a log. See TOGETHER in contract.txt.
import { isCode } from '../../src/person/avatar.ts'
import { SEATS } from '../../src/person/seats.ts'
import { readRow, writeRow } from '../../src/assets/life.ts'
import { readHas, readHit } from '../../src/together/wire.ts'

/// So many friends in a room, so many people in the list of one visitor, so many bytes for where one is, and so many times a second they are passed on.
export const MOST = 8, LIST = 16, PLACE = 28, HZ = 10
/// Metres: who comes nearer than the first gets into the list, and who is there stays up to the second.
export const NEAR = 3000, STAYS = 3300
/// Why a connection ends. The page shows other words for some of them.
export const ENDS = { wrong: 4002, late: 4003, many: 4004 }
/// The name of a room is its key: 80 bits that nobody can guess. The page makes it. Letters that look alike are left out.
export const ROOM = /^[0-9a-hjkmnp-tv-z]{16}$/
/// Seats beside the one of the driver, by the number of what somebody does (byte 0). Number 7 drives what the card says, and the card knows the seats. And metres from which one can get in: the places are a moment old, so it is more than an arm's length.
const FREE = [0, 0, SEATS.jeep.length, SEATS.bicycle.length, SEATS.motorbike.length, 0, SEATS.bus.length, 0], WALKS = 1, RIDES = 5, DRIVES = 7, REACH = 25
/// Living things: so many rows in one message, and metres from who sends them, for a page moves only what is around it. Milliseconds without a word until somebody else may move it. One page is the keeper of at most so many.
const BEASTS = 12, AROUND = 1500, SILENT = 3000, KEPT = 24
/// Milliseconds to say who one is, and bytes that may wait for a slow visitor.
const LATE = 10e3, BEHIND = 64 << 10
/// How often one may speak: so many at once, and so many a second. Texts are everything that is written, all the others are a part of them. A page sends living things 4 times a second and shoots 3 times: what is more than allowed of these two is left out.
const PLACES = { most: 30, each: 20 }, TEXTS = { most: 50, each: 18 }, HERDS = { most: 8, each: 5 }, HITS = { most: 10, each: 5 }, CARDS = { most: 12, each: 2 }, SAYS = { most: 8, each: 3 }, RIDE = { most: 6, each: 1 / 2 }
/// Looking around at a new place, for all connections of one address together: nobody needs more, except somebody who searches the map for people. Metres: farther than this is a new place.
const LOOKS = { most: 40, each: 1 / 4 }, NEW = 2000
/// Tiles of the map in a cell of the grid, the colours of the shirts, and metres of one tile at the equator.
const CELL = 4, COLOURS = 8, TILE = 40_075_016.686 / 32768, FINE = 2 ** 17

const letters = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
/// Nothing that cannot be seen or that turns the line around. The joiners of Malayalam and of emoji stay. A letter with very many marks is no letter.
const clean = text => [...letters.segment(text.normalize('NFC').replace(/[\p{Cc}\p{Cs}\p{Co}\p{Cn}\p{Zl}\p{Zp}\u061c\u200e\u200f\u202a-\u202e\u2060-\u206f\ufeff]/gu, ' ').replace(/\s+/g, ' ').trim())].map(s => s.segment).filter(s => s.length <= 32)
/// A name as others may see it: at most 20 letters.
export const nameOf = v => typeof v !== 'string' ? '' : clean(v.slice(0, 200)).slice(0, 20).join('').slice(0, 80).trim()
/// What somebody says: the last 140 letters, for the newest words are the ones that count.
export const wordsOf = v => typeof v !== 'string' ? '' : clean(v.slice(-2000)).slice(-140).join('').trim()
const number = (v, low, high) => typeof v === 'number' && v >= low && v <= high
/// What others know about somebody. Everything else is left out, whatever was sent.
export const cardOf = c => ({ name: nameOf(c?.name), parked: Array.isArray(c?.parked) && c.parked.length === 4 && number(c.parked[0], 0, 32768) && number(c.parked[1], 0, 32768) && number(c.parked[2], -12000, 9000) && number(c.parked[3], -7, 7) ? c.parked : null, look: isCode(c?.look) ? c.look : null, drives: readHas(c?.drives), holds: readHas(c?.holds, true) })
/// Metres of a tile of the map, that far down from the north pole.
export const sideAt = y => TILE / Math.cosh(Math.PI * (1 - y / 16384))

/// `wire` is one connection: text(string), bytes(buffer), end(code), behind() in bytes. `each`: connections from one address, for a family or a school shares one.
export function openWorld({ now = Date.now, people = 2000, each = 24 } = {}) {
  const here = new Set(), waiting = new Set(), rooms = new Map(), from = new Map(), grid = new Map(), /* who moves which living thing, by its key */ keepers = new Map(), packet = Buffer.alloc(LIST * (PLACE + 1)); let all = 0, beat = 0, next = 0
  function bucket({ most, each }) { let left = most, at = now(); const fill = () => { const t = now(); left = Math.min(most, left + (t - at) / 1000 * each); at = t }; return { take() { fill(); if (left < 1) return false; left--; return true }, full() { fill(); return left >= most } } }
  /// A word to the page of everybody who sees `p`. `what`: how it reads for the one who knows them by this number.
  const tell = (p, what) => { for (const [o, id] of p.seen) o.wire.text(what(id, o)) }
  const shown = (p, id, to) => ({ id, ...p.card, colour: p.colour, friend: !!p.room && p.room === to.room, ...p.ride && { ride: { with: p.ride.of === to ? 'you' : to.sees.get(p.ride.of) ?? null, seat: p.ride.seat } } })
  const kind = p => p.place[0] & 7, free = p => kind(p) === DRIVES ? p.card.drives?.seats ?? 0 : FREE[kind(p)], isNow = p => tell(p, (id, o) => JSON.stringify({ is: shown(p, id, o) }))

  /// Who rides along is where the driver is, also when the page of the rider sleeps.
  function along(p) { const o = p.ride.of; o.place.copy(p.place, 4, 4, 20); p.place[0] = p.place[0] & 64 | 8 | RIDES; p.moved = true; put(p, o.x, o.y) }
  /// Onto a free seat beside `o`. False: there is none for `p`.
  function sit(p, o) {
    if (!o || o === p || p.ride || p.guests.size || kind(p) !== WALKS || o.ride || Math.hypot(o.x - p.x, o.y - p.y) * sideAt(p.y) > REACH) return false
    const taken = [...o.guests].map(g => g.ride.seat); let seat = 1; while (taken.includes(seat)) seat++; if (seat > free(o)) return false
    p.ride = { of: o, seat }; o.guests.add(p); along(p); isNow(p); return true
  }
  /// The ride is over. They stand where the vehicle is, until their own page says where exactly.
  function getOut(p) { if (!p.ride) return false; p.ride.of.guests.delete(p); p.ride = null; p.place[0] = p.place[0] & 64 | 8 | WALKS; p.moved = true; if (!p.gone) isNow(p); return true }
  const allOut = p => { for (const g of p.guests) { getOut(g); g.wire.text('{"ride":null}') } }

  /// Who sent a living thing first moves it for everybody, until they are gone or say nothing of it. One that is with its owner goes before one that is not.
  function keeps(p, r) {
    const t = now(), k = keepers.get(r.key); if (k && k.p !== p && t - k.at < SILENT && (k.pet || !r.pet)) return false
    if (k?.p !== p) { if (p.keeps.size >= KEPT) return false; k?.p.keeps.delete(r.key); p.keeps.add(r.key) } keepers.set(r.key, { p, pet: r.pet, at: t }); return true
  }
  const around = (p, x, y) => Math.hypot(x - p.x, y - p.y) * sideAt(p.y) < AROUND
  /// To who sees them, and only to who can keep up: the next one comes soon.
  const pass = (p, what) => { for (const [o, id] of p.seen) if (o.wire.behind() < BEHIND) o.wire.text(what(id)) }
  function herd(p, rows) {
    const list = (Array.isArray(rows) ? rows.slice(0, BEASTS) : []).map(readRow).filter(r => r && around(p, r.x, r.y) && keeps(p, r)).map(writeRow); if (!list.length) return
    const rest = `,"list":${JSON.stringify(list)}}`; pass(p, id => `{"beasts":${id}${rest}`)
  }
  function hit(p, m) {
    const h = readHit(m); if (!h || [h.from, h.to].some(q => q && !around(p, q[0], q[1]))) return; /* nobody can hurt a pet */ if (h.key && keepers.get(h.key)?.pet) h.key = null; if (h.hurt && keepers.get(h.hurt[0])?.pet) h.hurt = undefined; if (!h.key && !h.from) return
    const rest = `"hit":${JSON.stringify(h.key)},"from":${JSON.stringify(h.from)},"to":${JSON.stringify(h.to)}${h.hurt ? `,"hurt":${JSON.stringify(h.hurt)}` : ''}}`; pass(p, id => `{"by":${id},${rest}`)
  }

  function put(p, x, y) {
    p.x = x; p.y = y; const cell = Math.floor(x / CELL) * 8192 + Math.floor(y / CELL); if (cell === p.cell) return
    lift(p); p.cell = cell; if (!grid.has(cell)) grid.set(cell, new Set()); grid.get(cell).add(p)
  }
  function lift(p) { const c = grid.get(p.cell); if (c?.delete(p) && !c.size) grid.delete(p.cell); p.cell = -1 }
  /// The nearest ones who are no friends. Who is in the list already counts as a little nearer than they are, so that two who are equally far do not take turns.
  function nearest(p, most) {
    const side = sideAt(p.y), r = STAYS / side, out = []; if (most < 1) return out
    for (let cx = Math.floor((p.x - r) / CELL); cx <= Math.floor((p.x + r) / CELL); cx++) for (let cy = Math.floor((p.y - r) / CELL); cy <= Math.floor((p.y + r) / CELL); cy++) for (const o of grid.get(cx * 8192 + cy) ?? []) {
      if (o === p || (p.room && o.room === p.room)) continue
      const known = p.sees.has(o), far = Math.hypot(o.x - p.x, o.y - p.y) * side; if (far > (known ? STAYS : NEAR)) continue
      const k = known ? far * 0.8 - 5 : far; if (out.length === most && k >= out[most - 1].k) continue
      let i = out.length; while (i && out[i - 1].k > k) i--; out.splice(i, 0, { o, k }); if (out.length > most) out.pop()
    }
    return out.map(n => n.o)
  }
  /// Is this a place where one may look around? Who stays near the last one needs nothing for it.
  function may(p) { if (p.looked && Math.hypot(p.x - p.looked.x, p.y - p.looked.y) * sideAt(p.y) < NEW) return true; if (!from.get(p.who).looks.take()) return false; p.looked = { x: p.x, y: p.y }; return true }
  /// Brings the list of somebody up to date. `quiet`: they get the whole list afterwards, and not one by one.
  function look(p, quiet = false) {
    const friends = p.room ? [...p.room].filter(o => o !== p) : [], /* who sits in the same jeep always sees each other */ sure = new Set([...friends, ...p.ride ? [p.ride.of] : [], ...p.guests]), want = new Set([...sure, ...(may(p) ? nearest(p, LIST - sure.size) : [])]), fresh = []
    for (const [o, id] of p.sees) if (!want.has(o)) { p.sees.delete(o); o.seen.delete(p); p.wire.text(`{"gone":${id}}`) }
    // A number is used again as late as can be: so nobody is taken for somebody who has just left.
    for (const o of want) if (!p.sees.has(o)) { const used = new Set(p.sees.values()); while (used.has(p.next)) p.next = (p.next + 1) % 256; const id = p.next; p.next = (p.next + 1) % 256; p.sees.set(o, id); o.seen.set(p, id); fresh.push(o); if (!quiet) p.wire.text(JSON.stringify({ came: shown(o, id, p) })) }
    if (quiet) return
    // Who was there before their driver came into the list: now it can be said with whom they ride.
    for (const o of fresh) for (const g of o.guests) if (p.sees.has(g) && !(fresh.indexOf(g) > fresh.indexOf(o))) p.wire.text(JSON.stringify({ is: shown(g, p.sees.get(g), p) })); places(p, fresh)
  }
  function places(p, who) { let n = 0; for (const o of who) { packet[n] = p.sees.get(o); o.place.copy(packet, n + 1); n += PLACE + 1 } if (n) p.wire.bytes(Buffer.from(packet.subarray(0, n))) }
  /// Into a room of friends, or out of it. False: it is full. The lists of all of them are looked at by who calls this.
  function enter(p, key) {
    if (p.key === key) return true; const room = key ? rooms.get(key) ?? new Set() : null; if (room && room.size >= MOST) return false
    leave(p); if (!room) return true; rooms.set(key, room); room.add(p); p.room = room; p.key = key; return true
  }
  function leave(p) { if (!p.room) return; p.room.delete(p); if (!p.room.size) rooms.delete(p.key); p.room = p.key = null }
  /// The one that was worn before, or the next one. Friends get different ones, for they look for each other.
  function colourFor(p, wish) { const taken = new Set(p.room ? [...p.room].filter(o => o !== p).map(o => o.colour) : []); if (Number.isInteger(wish) && wish >= 0 && wish < COLOURS && !taken.has(wish)) return wish; let c = next++ % COLOURS; while (taken.has(c)) c = (c + 1) % COLOURS; return c }

  /// Somebody connected. Gives what to call with everything that comes from there. null: there are too many already, and the connection was ended.
  function meet(wire, who = '') {
    const home = from.get(who) ?? { n: 0, looks: bucket(LOOKS) }; if (all >= people || home.n >= each) { wire.end(ENDS.many); return null }
    all++; home.n++; from.set(who, home)
    const p = { wire, who, x: 0, y: 0, cell: -1, place: null, moved: false, card: null, colour: 0, room: null, key: null, /* whom this page sees and who sees them, each with the number that the page which sees uses */ sees: new Map(), seen: new Map(), next: 0, /* with whom one rides and on which seat, and who rides with this one */ ride: null, guests: new Set(), /* keys of living things */ keeps: new Set(), looked: null, turn: 0, since: now(), gone: false, /* they are out of it at once, whatever the connection still brings */ end(code) { out(); wire.end(code) } }
    const moves = bucket(PLACES), texts = bucket(TEXTS), cards = bucket(CARDS), says = bucket(SAYS), rides = bucket(RIDE), herds = bucket(HERDS), hits = bucket(HITS), wrong = () => p.end(ENDS.wrong); waiting.add(p)
    function out() {
      if (p.gone) return; p.gone = true; all--; home.n--; waiting.delete(p); here.delete(p); lift(p); leave(p); for (const k of p.keeps) keepers.delete(k); p.keeps.clear()
      for (const o of p.sees.keys()) o.seen.delete(p); for (const [o, id] of p.seen) { o.sees.delete(p); o.wire.text(`{"gone":${id}}`) } p.sees.clear(); p.seen.clear(); getOut(p); allOut(p)
    }
    function join(m) {
      if (!(m.join === null || (typeof m.join === 'string' && ROOM.test(m.join))) || !Array.isArray(m.at) || !number(m.at[0], 0, 32767.99) || !number(m.at[1], 0, 32767.99)) return wrong()
      waiting.delete(p); here.add(p); p.turn = Math.floor(Math.random() * HZ); p.card = cardOf(m.card); p.place = Buffer.alloc(PLACE); p.place.writeUInt32LE(Math.round(m.at[0] * FINE), 4); p.place.writeUInt32LE(Math.round(m.at[1] * FINE), 8); put(p, m.at[0], m.at[1])
      const full = !enter(p, m.join); p.colour = colourFor(p, m.colour); look(p, true); wire.text(JSON.stringify({ you: p.colour, people: [...p.sees].map(([o, id]) => shown(o, id, p)), full })); places(p, p.sees.keys())
      for (const o of p.room ?? []) if (o !== p) look(o)
    }
    function room(key) {
      if (!(key === null || (typeof key === 'string' && ROOM.test(key)))) return wrong()
      const before = [...p.room ?? []], good = enter(p, key); wire.text(`{"room":${good}}`); if (!good) return
      // Some of them may see each other already, as strangers: they hear that it is a friend. For the others it is as if somebody came.
      const all = new Set([p, ...before, ...p.room ?? []]); for (const o of all) { const knew = [...o.sees.keys()].filter(q => q !== o && all.has(q) && (o === p || q === p)); look(o); for (const q of knew) if (o.sees.has(q)) o.wire.text(JSON.stringify({ is: shown(q, o.sees.get(q), o) })) }
    }
    return {
      text(s) {
        if (p.gone) return; if (!texts.take()) return wrong()
        let m; try { m = JSON.parse(s) } catch { return wrong() } if (!m || typeof m !== 'object') return wrong()
        if (!p.place) return join(m)
        if ('say' in m) { if (!says.take()) return; const text = wordsOf(m.say), rest = `,"text":${JSON.stringify(text)},"end":${m.end === true}}`; if (text) for (const [o, id] of p.seen) if (o.wire.behind() < BEHIND) o.wire.text(`{"said":${id}${rest}`); return }
        if ('ride' in m) { if (m.ride === null) return void getOut(p); const o = rides.take() ? [...p.sees].find(([, id]) => id === m.ride)?.[0] : null; if (sit(p, o)) wire.text(JSON.stringify({ ride: { with: m.ride, seat: p.ride.seat } })); else if (!p.ride) wire.text('{"ride":null}'); return }
        if ('beasts' in m) { if (herds.take()) herd(p, m.beasts); return }
        if ('hit' in m) { if (hits.take()) hit(p, m); return }
        if (!('card' in m) && !('room' in m)) return; if (!cards.take()) return wrong()
        // Another vehicle under the same number: who sat in the old one gets out.
        if (m.card) { const old = JSON.stringify(p.card.drives); p.card = cardOf(m.card); if (kind(p) === DRIVES && old !== JSON.stringify(p.card.drives)) allOut(p); tell(p, (id, o) => JSON.stringify({ is: shown(p, id, o) })) }
        if ('room' in m) room(m.room)
      },
      /// Where somebody is. Every number of x and y is a place on the map, so nothing can go wrong with them. The other numbers are read by the pages, with care.
      bytes(b) { if (p.gone) return; if (!p.place || b.length !== PLACE) return wrong(); if (!moves.take() || ((b[0] & 7) === RIDES && !p.ride)) return
        const was = kind(p); p.place = Buffer.from(b); p.moved = true; if (p.ride) return along(p)
        put(p, b.readUInt32LE(4) / FINE, b.readUInt32LE(8) / FINE); if (kind(p) !== was) allOut(p); else for (const g of p.guests) along(g)
      },
      gone: out,
    }
  }
  return {
    meet,
    /// HZ times a second: everybody gets one packet with those of their list who moved. Who cannot keep up gets the next one instead. Each list is looked at once a second, a tenth of them in each round.
    tick() {
      beat = (beat + 1) % (HZ * 60)
      for (const p of here) { if (p.turn === beat % HZ) look(p); let n = 0; for (const [o, id] of p.sees) if (o.moved) { packet[n] = id; o.place.copy(packet, n + 1); n += PLACE + 1 } if (n && p.wire.behind() < BEHIND) p.wire.bytes(Buffer.from(packet.subarray(0, n))) }
      for (const p of here) p.moved = false
      for (const p of waiting) if (now() - p.since > LATE) p.end(ENDS.late)
      if (beat % HZ === 0) for (const [key, k] of keepers) if (now() - k.at >= SILENT) { k.p.keeps.delete(key); keepers.delete(key) }
      // An address is forgotten as soon as it has all its looks again.
      if (!beat) for (const [who, h] of from) if (!h.n && h.looks.full()) from.delete(who)
    },
    count: () => ({ people: all, rooms: rooms.size, cells: grid.size, beasts: keepers.size, addresses: from.size }),
  }
}
