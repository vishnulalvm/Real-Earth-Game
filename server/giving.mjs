// What users give: taking it, checking it, and handing it to the baker. The program decides by itself, unless `review` is on: then every gift waits for the owner. The forms are in contract.txt under GIFTS; the parts are in giving/.
import { readFile } from 'node:fs/promises'
import { boundsOf, isTile, tileOf } from './places.mjs'
import { block } from './baker.mjs'
import { forLand } from './sources/rules.mjs'
import { fromFile, heightBlock, mapBlock, pictureBlock } from './giving/blocks.mjs'
import { openDesk, openPast } from './giving/desk.mjs'
import { body, hash, isSecret, json, newSecret, openGuard, sameSite } from './giving/guard.mjs'
import { ENOUGH, FAR, FRESH, KEEP, KINDS, LICENCE, MOST, STORE, WAITING, no } from './giving/limits.mjs'
import { LAYERS, PUBLIC, help, layer, together, weigh } from './giving/quality.mjs'
import { openStore } from './giving/store.mjs'
import { nearby } from './giving/nearby.mjs'

const DAY = 864e5, day = t => new Date(t).toISOString().slice(0, 10), WORD = { height: 'Heights', picture: 'Picture', map: 'Map', weather: 'Weather' }
const TERMS = { 'ODbL 1.0': 'https://opendatacommons.org/licenses/odbl/1-0/', 'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/' }
/// Text of a visitor that others will see: one line, no signs that turn or hide text, and nothing that a careless page could take for HTML. The two joiners stay, for Malayalam and other scripts need them.
const tidy = (v, most) => typeof v === 'string' && [...v.slice(0, 2000).normalize('NFC').replace(/[\p{Cc}\p{Co}\p{Cn}\p{Cs}<>&"`]|(?![\u200c\u200d])\p{Cf}/gu, ' ').replace(/(\p{M}{4})\p{M}+/gu, '$1').replace(/\s+/g, ' ').trim()].slice(0, most).join('').trim() || null
/// The page for givers. A fixed list, so no address can lead to another file.
const PAGES = { '/give': ['give.html', 'text/html; charset=utf-8'], '/give.css': ['give.css', 'text/css'], ...Object.fromEntries(['give', 'give-photo', 'give-place', 'give-cut', 'give-assets'].map(n => [`/${n}.js`, [`${n}.js`, 'text/javascript']])) }
const SAFE = { 'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'", 'Cache-Control': 'no-cache' }

export function openGiving({ root, squares, token, now = Date.now, rate, time, weather = openPast({ now }), review = process.env.EARTH_REVIEW === '1' }) {
  const store = openStore(root), { sql } = store, guard = openGuard({ token, now, rate }), { sources } = squares, desk = openDesk({ root, sources, weather, time }), base = { height: sources.heights.quality ?? PUBLIC.height, picture: sources.picture.quality ?? PUBLIC.picture, map: sources.map.quality ?? PUBLIC.map }
  let closed = false; const looks = new Map()

  // ---- For the baker
  const useful = g => g.kind !== 'weather' && g.quality > base[g.kind] && g.weight > 0, at = (x, y) => sql(`select g.*, c.share from cover c join gifts g on g.id = c.gift where c.x = ? and c.y = ? and g.state = 'accepted'`).all(x, y).filter(useful)
  const credit = g => { const text = `${WORD[g.kind]}: ${g.credit ?? 'a player'}, ${g.licence}, changed`; return forLand({ layer: g.kind, name: `gift-${g.id}`, date: g.made ?? day(g.given), credit: text, quality: Math.round(base[g.kind] + (g.quality - base[g.kind]) * g.trust), links: [{ words: g.licence, url: TERMS[g.licence] }], mayStore: true, mayMix: true }) }
  /// The blocks of a square, the best gift first. `waiting` is a gift that only its giver may see.
  async function blocks(x, y, waiting) {
    const list = at(x, y); if (waiting && useful(waiting)) list.push(waiting); if (!list.length) return []
    list.sort((a, b) => b.weight - a.weight || b.id - a.id); const out = []; let bytes = 0, pictures = 0
    for (const g of list) try {
      if (g.kind === 'height') { const b = await heightBlock(g, g.weight, x, y, fromFile(store.path(g.file), g)); if (b && (bytes += b.length) < 48 << 20) out.push(b) }
      // A square shows only a few pictures at once, and each has to be unpacked whole.
      else if (g.kind === 'picture') { if (++pictures <= 4) out.push(await pictureBlock(g, g.weight, store.path(g.file))) }
      else { const t = sql('select list from things where gift = ? and x = ? and y = ?').get(g.id, x, y); if (t) out.push(mapBlock(g.weight, t.list, g.id)) }
    } catch (e) { console.error(`gifts: gift ${g.id} cannot be read:`, e.message) }  // One lost gift must not take the land away.
    const here = list.filter(g => g.share > 0).sort((a, b) => a.id - b.id); if (here.length) out.push(block('META', Buffer.from(JSON.stringify({ sources: here.map(g => { const { mayStore, mayMix, ...s } = credit(g); return s }), quality: Object.fromEntries(LAYERS.filter(k => here.some(g => g.kind === k)).map(k => [k, layer(base[k], here.filter(g => g.kind === k))])) }))))
    return out
  }
  /// The baker had to leave a gift out of a square, and says why. The giver and the owner see it among the findings, once.
  squares.left = (id, say) => { const g = sql('select findings from gifts where id = ?').get(id); if (!g) return; const f = JSON.parse(g.findings), text = `It could not be used: ${say}.`; if (f.length < 40 && !f.some(v => v.say === text)) sql('update gifts set findings = ? where id = ?').run(JSON.stringify([...f, { mark: 'bad', say: text }]), id) }
  /// Marks the squares of a gift. Those that are stored already are made again now, one after another, so that whoever is there gets them from /api/changes.
  function touch(id, gone) {
    const again = sql('select x, y from cover where gift = ? order by share desc').all(id).filter(s => squares.touch(s.x, s.y, gone)); looks.clear()
    void (async () => { for (const s of again.slice(0, 100)) { if (closed) return; await squares.get(s.x, s.y).catch(() => {}); await new Promise(f => setImmediate(f)) } })()
    return again.length
  }

  // ---- Giving
  /// Why a gift does not go into the world, in the words of the checks; nothing when it may. The giver can correct the file and give it again.
  function doubt(kind, { trust, quality, findings }) {
    const say = mark => findings.filter(f => f.mark === mark).map(f => f.say).join(' ')
    if (trust < ENOUGH) return `This was not put into the world. ${say('bad') || say('care')}`
    if (kind !== 'weather' && quality <= base[kind]) return `This would not change the land, for it is not finer than what we have already: ${kind === 'height' ? 'a height every 30 metres' : 'one point of the picture for 10 metres'}.`
  }
  /// Writes down what became of a gift, and has its squares made again when that changes the land. Gives back how many.
  function settle(g, state, { why = null, live = false } = {}) {
    sql('update gifts set state = ?, decided = ?, why = ?, live = ? where id = ?').run(state, now(), why, state === 'accepted' && g.kind === 'weather' && live ? 1 : 0, g.id)
    return g.kind !== 'weather' && (state === 'accepted') !== (g.state === 'accepted') ? touch(g.id, state !== 'accepted') : 0
  }
  const number = (q, k) => { const t = q.get(k)?.trim(); if (!t) return undefined; const v = +t; if (!Number.isFinite(v)) throw no(`"${tidy(k, 20)}" must be a number.`); return v }
  const bySecret = s => { const g = isSecret(s) && sql('select * from gifts where secret = ?').get(hash(s)); if (!g) throw no('This link is not known here. Perhaps it is not complete.', 404); return g }
  const shown = g => ({ id: g.id, kind: g.kind, state: g.state, trust: g.trust, findings: JSON.parse(g.findings), bounds: { west: g.west, south: g.south, east: g.east, north: g.north }, squares: sql('select count(*) n from cover where gift = ? and share > 0').get(g.id).n, licence: g.licence, credit: g.credit, given: day(g.given), made: g.made, decided: g.decided ? day(g.decided) : null, why: g.why, quality: g.quality, fine: g.fine, live: !!g.live, sketch: g.sketch ? JSON.parse(g.sketch) : null })
  /// Refused gifts stay some weeks, in case the owner thinks again.
  const tidyUp = () => { for (const g of sql(`select id from gifts where state = 'refused' and bytes + (credit is not null) + (sketch is not null) > 0 and decided < ?`).all(now() - KEEP * DAY)) store.empty(g.id) }

  /// `bytes`: they are here already, for they came from an AI over its own link. Then it was checked there who sends them.
  async function give(q, req, bytes) {
    if (!bytes) sameSite(req); const kind = q.get('kind'); if (!KINDS.includes(kind)) throw no('Say what it is: height, picture, map or weather.')
    if (q.get('rights') !== 'yes') throw no('Please confirm that you made these data yourself, or that you may share them.')
    const made = q.get('made')?.trim() || null; if (made && !(/^\d{4}-\d\d-\d\d$/.test(made) && Date.parse(made) <= now() + DAY && made >= '1900' && day(Date.parse(made)) === made)) throw no('The day on which it was measured must look like 2026-12-31, and must not be still to come.')
    const is = q.get('is'), what = { name: (q.get('name') ?? '').slice(0, 40), fit: { yes: true, auto: 'auto' }[q.get('fit')] ?? false, is: ['building', 'road', 'water', 'field'].includes(is) ? is : undefined }; for (const k of ['west', 'south', 'east', 'north', 'lat', 'lon', 'zone']) what[k] = number(q, k); if (Math.abs(what.zone ?? 0) > 840) throw no('This time zone is not possible.')
    guard.count(bytes ? 'ai' : 'gifts', req); tidyUp(); const full = sql(`select coalesce(sum(bytes), 0) bytes, coalesce(sum(state = 'waiting'), 0) waiting from gifts`).get(); if (full.waiting >= WAITING || full.bytes >= STORE) throw no('So many gifts are waiting that there is no room for more just now. Please come again in some days.', 503)
    // The same file with another place, or with "fit", is another gift.
    if (bytes?.length > MOST[kind]) throw no(`The file is too large. At most ${MOST[kind] >> 20} MB are possible here. Cut it into parts.`, 413)
    const b = bytes ?? await body(req, MOST[kind]), print = hash(`${kind} ${JSON.stringify({ ...what, name: undefined })} ${hash(b)}`), twice = () => { if (sql(`select 1 from gifts where hash = ? and state in ('waiting', 'accepted')`).get(print)) throw no('This file was given already.', 409) }
    twice(); const r = await desk.check(kind, what, b, now()), why = review ? null : doubt(kind, r); if (why) throw no(why, 422)
    const secret = newSecret(), licence = LICENCE(kind), given = now(), year = +(made ?? day(given)).slice(0, 4)
    const id = await store.add({ secret: hash(secret), kind, state: 'waiting', credit: tidy(q.get('credit'), 60), licence, given, made, trust: r.trust, quality: r.quality, weight: weigh(r.quality, r.trust, year), fine: r.fine, west: r.west, south: r.south, east: r.east, north: r.north, w: r.w, h: r.h, form: r.form, hash: print, findings: JSON.stringify(r.findings), sketch: JSON.stringify(r.sketch) }, r, twice)
    // It is written down as waiting first. Should the server stop just now, the owner still finds it.
    const g = sql('select * from gifts where id = ?'), again = review ? 0 : settle(g.get(id), 'accepted', { live: true }); return { secret, ...shown(g.get(id)), again }
  }
  async function takeBack(req) {
    sameSite(req); guard.count('looks', req); return withdraw(bySecret((await json(req)).gift))
  }
  function withdraw(g) {
    if (g.state === 'withdrawn') return shown(g)
    sql(`update gifts set state = 'withdrawn', decided = ?, why = null where id = ?`).run(now(), g.id); if (g.state === 'accepted' && g.kind !== 'weather') touch(g.id, true); store.empty(g.id); return shown(sql('select * from gifts where id = ?').get(g.id))
  }
  /// A station that the owner lets send on: newer readings are checked by the program only.
  async function more(q, req) {
    sameSite(req); guard.count('readings', req); const g = bySecret(q.get('gift')); if (g.kind !== 'weather' || g.state !== 'accepted') throw no('Only an accepted weather station can send more readings.', 409); if (!g.live) throw no('The owner of this server has not allowed this station to send on by itself. Give the readings as a new file.', 403)
    const r = await desk.check('weather', { lat: g.north, lon: g.west, zone: number(q, 'zone') }, await body(req, 256 << 10), now()); if (Math.hypot(r.north - g.north, r.west - g.west) > 0.02) throw no('These readings come from another place than the station.')
    if (r.trust < 0.4) throw no(`These readings do not fit: ${r.findings.filter(f => f.mark === 'bad').map(f => f.say).join(' ')}`, 422)
    store.once(() => { store.readings(g.id, r.rows); sql('delete from readings where gift = ? and time < ?').run(g.id, now() - 400 * DAY) }); return { taken: r.rows.length, findings: r.findings }
  }

  // ---- For the owner
  function waitingList(q, req) {
    guard.owner(req); const state = q.get('state') ?? 'waiting'; if (!['waiting', 'accepted', 'refused', 'withdrawn'].includes(state)) throw no('There is no such state.')
    return { gifts: sql('select * from gifts where state = ? order by id desc limit 50').all(state).map(shown), counts: Object.fromEntries(sql('select state, count(*) n from gifts group by state').all().map(s => [s.state, s.n])) }
  }
  async function decide(id, req) {
    sameSite(req); guard.owner(req); const { do: act, why, live } = await json(req), g = sql('select * from gifts where id = ?').get(id); if (!g) throw no('There is no such gift.', 404); if (!['accept', 'refuse'].includes(act)) throw no('"do" must be accept or refuse.')
    if (g.state === 'withdrawn') throw no('The giver has taken this gift back.', 409); const has = sql('select 1 from cover where gift = ?').get(id); if (act === 'accept' && !has) throw no('The file of this gift is deleted already.', 409)
    const again = settle(g, act === 'accept' ? 'accepted' : 'refused', { why: tidy(why, 300), live: live === true }); return { ...shown(sql('select * from gifts where id = ?').get(id)), again }
  }

  // ---- What is known about a place
  const km = (a, b, c, d) => Math.hypot((a - c) * 111.32, (b - d) * 111.32 * Math.cos(a * Math.PI / 180))
  const near = (lat, lon) => { const w = FAR / 111.32, e = w / Math.max(0.05, Math.cos(lat * Math.PI / 180)); return sql(`select * from gifts where kind = 'weather' and state = 'accepted' and north between ? and ? and west between ? and ?`).all(lat - w, lat + w, lon - e, lon + e).map(g => ({ ...g, km: km(lat, lon, g.north, g.west) })).filter(g => g.km <= FAR).sort((a, b) => a.km - b.km) }
  /// The newest accepted readings around a place: WEATHER STATIONS OF USERS in contract.txt.
  const stations = (lat, lon) => near(lat, lon).slice(0, 50).flatMap(g => { const r = sql('select * from readings where gift = ? and time > ? and time <= ? order by time desc limit 1').get(g.id, now() - FRESH, now() + 10 * 60e3); if (!r) return []; const { gift, time, ...v } = r; return [{ lat: g.north, lon: g.west, time, ...Object.fromEntries(Object.entries(v).filter(([, n]) => n !== null)), quality: Math.max(1, Math.round(g.quality * g.trust)) }] })

  const of = gifts => { const q = Object.fromEntries(LAYERS.map(k => [k, layer(base[k], gifts.filter(g => g.kind === k))])); return { ...q, all: together(q) } }
  function quality(x, y, req) {
    guard.count('looks', req); if (!isTile(x, y)) throw no('There is no such square.'); const gifts = at(x, y).filter(g => g.share > 0), b = boundsOf(x, y), around = near((b.north + b.south) / 2, (b.west + b.east) / 2), q = of(gifts), free = { height: sources.heights, picture: sources.picture, map: sources.map }
    const from = g => ({ name: g.credit ?? 'a player', credit: `${WORD[g.kind]}: ${g.credit ?? 'a player'}, ${g.licence}`, date: g.made ?? day(g.given), licence: g.licence, quality: Math.round(g.quality * g.trust) })
    return { square: [x, y], quality: q, layers: { ...Object.fromEntries(LAYERS.map(k => [k, { quality: q[k], from: [{ name: free[k].name ?? 'public', credit: free[k].credit ?? null, date: null, licence: null, quality: base[k] }, ...gifts.filter(g => g.kind === k).map(from)] }])), weather: { quality: around.length ? Math.round(around[0].quality * around[0].trust) : 40, from: around.slice(0, 5).map(from) } }, help: help(q, gifts, around.length) }
  }
  /// A coarse map: means of step x step squares.
  function area(q, req) {
    guard.count('looks', req); const [w, s, e, n] = ['west', 'south', 'east', 'north'].map(k => number(q, k)); if (![w, s, e, n].every(Number.isFinite) || w >= e || s >= n || w < -180 || e > 180 || s < -85 || n > 85) throw no('Say west, south, east and north in degrees.')
    const a = tileOf(n, w), z = tileOf(s, Math.min(e, 179.99999)); let step = 1; while (Math.max(Math.floor(z.x / step) - Math.floor(a.x / step), Math.floor(z.y / step) - Math.floor(a.y / step)) >= 32) step *= 2; if (step > 32) throw no('This box is too large. At most 1000 squares a side are possible, about 1200 km.')
    const x = Math.floor(a.x / step), y = Math.floor(a.y / step), wide = Math.floor(z.x / step) - x + 1, high = Math.floor(z.y / step) - y + 1, plain = of([]).all, sum = new Float64Array(wide * high), by = new Map()
    for (const g of sql(`select c.x, c.y, c.share, g.kind, g.quality, g.trust, g.weight from cover c join gifts g on g.id = c.gift where g.state = 'accepted' and c.share > 0 and c.x >= ? and c.x < ? and c.y >= ? and c.y < ? limit 200000`).iterate(x * step, (x + wide) * step, y * step, (y + high) * step)) if (useful(g)) { const k = g.x * 65536 + g.y; by.has(k) ? by.get(k).push(g) : by.set(k, [g]) }
    for (const l of by.values()) sum[(Math.floor(l[0].y / step) - y) * wide + Math.floor(l[0].x / step) - x] += of(l).all - plain; return { x: x * step, y: y * step, step, w: wide, h: high, quality: Array.from(sum, v => Math.round((plain + v / step / step) * 10) / 10) }
  }

  /// A square with a gift that still waits, for whoever has its secret link; or for the owner, who names the gift by its number. It is made new, and never stored.
  async function preview(x, y, said, req) {
    guard.count('looks', req); if (!isTile(x, y)) throw no('There is no such square.'); let g; if (/^\d{1,9}$/.test(said)) { guard.owner(req); g = sql('select * from gifts where id = ?').get(+said); if (!g) throw no('There is no such gift.', 404) } else g = bySecret(said)
    const c = g.state === 'waiting' && sql('select share from cover where gift = ? and x = ? and y = ?').get(g.id, x, y); if (!c || !useful(g)) return squares.bytes(await squares.get(x, y))
    const key = `${g.id} ${x}/${y}`; if (!looks.has(key)) { if (looks.size >= 32) looks.delete(looks.keys().next().value); const p = squares.preview(x, y, () => blocks(x, y, { ...g, share: c.share })); looks.set(key, p); p.catch(() => looks.delete(key)) } return looks.get(key)
  }

  tidyUp(); const ID = /^\/api\/contributions\/(\d{1,9})$/
  /// For what comes through a visitor's AI (server/mcp/place.mjs). `who` is a name for counting, never an address.
  const from = who => ({ headers: {}, socket: { remoteAddress: `ai ${who}` } })
  const hand = { give: (q, bytes, who) => give(q, from(who), bytes), quality: (x, y, who) => quality(x, y, from(who)), takeBack: id => { const g = sql('select * from gifts where id = ?').get(id); if (!g) throw no('There is no such gift.', 404); return withdraw(g) }, state: id => sql('select state from gifts where id = ?').get(id)?.state ?? null }
  return { blocks: (x, y) => blocks(x, y), stations, preview, hand, guard, ways: [
    ['POST', /^\/api\/contributions$/, (m, q, req) => give(q, req)],
    ['GET', /^\/api\/contributions$/, (m, q, req) => { if (!q.has('gift')) return waitingList(q, req); guard.count('looks', req); return shown(bySecret(q.get('gift'))) }],
    ['POST', /^\/api\/contributions\/take-back$/, (m, q, req) => takeBack(req)], ['POST', /^\/api\/contributions\/readings$/, (m, q, req) => more(q, req)], ['POST', ID, (m, q, req) => decide(+m[1], req)],
    ...nearby(root, sources, req => guard.count('tiles', req)),
    ['GET', /^\/api\/quality\/15\/(\d{1,5})\/(\d{1,5})$/, (m, q, req) => quality(+m[1], +m[2], req)], ['GET', /^\/api\/quality\/area$/, (m, q, req) => area(q, req)],
  ],
    /// The page for givers: {body, type, heads}, or nothing when the address is not one of its files.
    async page(path) { const p = Object.hasOwn(PAGES, path) && PAGES[path]; return p ? { body: await readFile(new URL(`./public/${p[0]}`, import.meta.url)), type: p[1], heads: SAFE } : null },
    close() { closed = true; desk.close(); store.close() } }
}
