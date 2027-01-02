// What people put into the world for good: the library of each person, the places, and the avatars. The forms are in contract.txt under THINGS IN THE WORLD and AVATARS; the AI comes through server/mcp/.
import { body, hash, json, newSecret, openGuard, sameSite } from '../giving/guard.mjs'
import { isTile, tileOf } from '../places.mjs'
import { gate, visitor } from '../visitors.mjs'
import { FILE } from '../mcp/limits.mjs'
import { readLength, readName, readWhat } from '../mcp/recipe.mjs'
import { POSTER } from '../mcp/limits.mjs'
import { readCard } from './card.mjs'
import { HIGH, LOW, POSTERS, RATE, no } from './limits.mjs'
import { isId, openStore } from './store.mjs'

const KEY = /^[\w-]{32}$/, DAY = 86400, turned = d => Math.round(((d % 360) + 360) % 360 * 10) / 10
/// `squares`: the land, so that plain houses can go away under a thing. `shop`: the thread that checks files, from server/mcp/workshop.mjs.
export function openShared({ root, squares, shop, guard = openGuard(), now = Date.now, rate = {} }) {
  const store = openStore(root, { now }), gates = Object.fromEntries(Object.entries({ ...RATE, ...rate }).map(([k, [most, ms]]) => [k, gate(most, { ms, now })])); let closed = false
  const count = (what, req) => { if (!gates[what](req)) throw no('That was a lot in a short time. Go on in a minute.', 429) }
  const ownerOf = (req, must = true) => { const k = req.headers['my-key']; if (typeof k === 'string' && KEY.test(k)) return hash(`person ${k}`); if (must) throw no('The key of this browser is missing.', 401); return null }

  /// The land around a thing that hides plain houses is made again, one square after another. Whoever is there gets it from /api/changes.
  function renew(...spots) {
    const list = new Map(); for (const s of spots) if (s?.hides) { const far = (Math.hypot(...[0, 2].map(i => (s.size ?? store.get(s.thing)?.facts.size ?? [60, 0, 60])[i])) / 2 + 30) / 111320, wide = far / Math.cos(s.lat * Math.PI / 180); for (const [u, v] of [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]]) { const t = tileOf(s.lat + v * far, s.lon + u * wide); list.set(`${t.x}/${t.y}`, t) } }
    // What is not stored yet is made without these houses when somebody first comes there.
    const again = [...list.values()].filter(t => isTile(t.x, t.y) && squares.touch(t.x, t.y, true)); void (async () => { for (const t of again) { if (closed) return; await squares.get(t.x, t.y).catch(() => {}) } })()
  }
  const sized = s => s && { ...s, size: store.get(s.thing)?.facts.size }
  function readSpot(v) {
    const n = (k, lo, hi, or) => { const x = v[k] ?? or; if (typeof x !== 'number' || !Number.isFinite(x) || x < lo || x > hi) throw no(`"${k}" must be a number from ${lo} to ${hi}.`); return x }
    return { lat: n('lat', -84.9, 84.9), lon: n('lon', -180, 179.999999), turn: turned(n('turn', -1e6, 1e6, 0)), lift: Math.round(n('lift', LOW, HIGH, 0) * 100) / 100, low: v.low === true, hides: v.hides === true, /* only its owner sees it. Missing: as it was, and a new one is for everybody */ hidden: typeof v.private === 'boolean' ? v.private : null }
  }
  /// A card as the page gets it: with the place to which it leads, while something stands there that everybody may see.
  const told = t => { if (!t.card) return null; const s = t.card.to && store.spot(t.card.to); return { ...t.card, to: s && !s.private ? { spot: s.id, lat: s.lat, lon: s.lon, name: store.get(s.thing)?.name ?? '' } : null } }
  /// Who was counted today already, as a hash of address, place and deed. Only in memory, and a new day begins with nothing.
  let day = 0, met = new Set(); const first = k => { const d = Math.floor(now() / DAY / 1000); if (d !== day || met.size > 2e5) { day = d; met = new Set() } if (met.has(k)) return false; met.add(k); return true }, salt = newSecret()
  const shared = {
    store, ownerOf, told,
    card(owner, id, v) { const t = store.get(id); if (t?.owner !== owner || t.kind !== 'thing') throw no('There is no such thing in your library.', 404); return store.card(id, readCard(v, { old: t.card, spotOf: s => store.spot(s) })) },
    /// A picture for a sign, or null to take it off. The file is made anew with it.
    async poster(owner, id, sign, bytes) {
      const t = store.get(id); if (t?.owner !== owner || t.kind !== 'thing') throw no('There is no such thing in your library.', 404); const names = (t.facts.signs ?? []).map(s => s.name); if (!t.raw || !names.length) throw no('This thing has no sign with a place for a picture. An AI can add one.', 409); if (!names.includes(sign)) throw no(`There is no sign with this name. There are: ${names.join(', ')}.`, 404)
      const p = bytes?.length ? await shop.do('poster', { bytes }) : null, all = store.pictures(id); if (p) all[sign] = Buffer.from(p.bytes); else delete all[sign]; if (Object.values(all).reduce((n, b) => n + b.length, 0) > POSTERS) throw no('The pictures on this thing are more than 6 MB together. Make them smaller, or take one off.', 413); const r = await shop.do('make', { raw: t.raw, pictures: all }), now2 = store.get(id); if (!now2 || now2.rev !== t.rev) throw no('This thing was changed in the same moment. Try it again.', 409)
      store.picture(id, sign, p && { type: p.type, bytes: Buffer.from(p.bytes) }); return shared.save(owner, { id, raw: t.raw, name: t.name, what: t.what, facts: r.facts, glb: Buffer.from(r.glb), small: Buffer.from(r.small) })
    },
    hiding: (x, y) => store.hiding(x, y),
    /// A thing at a place, for good. `spot`: one that stands already goes there.
    put(owner, v) {
      const s = readSpot(v), t = v.spot ? null : store.get(v.thing); if (!v.spot && (t?.owner !== owner || t.kind !== 'thing')) throw no('There is no such thing in your library.', 404)
      const was = v.spot ? sized(store.spot(v.spot)) : null, [spot] = store.place(owner, { ...s, id: v.spot ?? null, thing: t?.id }); renew(was, spot); return spot
    },
    away(owner, id) { const s = store.spot(id); if (!s || (owner !== null && s.owner !== owner)) throw no('There is no such place any more.', 404); const was = sized(s); store.away(id); renew(was); return s },
    drop(owner, id) { const t = store.get(id); if (t?.owner !== owner) throw no('There is no such thing in your library.', 404); const spots = store.drop(id).map(s => ({ ...s, size: t.facts.size })); renew(...spots); return spots.length },
    /// A thing got a new shape: then other houses can be under it.
    async save(owner, t) { const was = t.id ? store.spotsOf(t.id).map(sized) : [], made = await store.save(owner, t); renew(...was, ...was.map(s => ({ ...s, size: made.facts.size }))); return made },
  }
  const fileOf = async t => { if (!t.file) throw no('There is no file of this.', 404); try { return await store.bytes(t) } catch (e) { if (e.code === 'ENOENT') throw no('There is a newer one.', 404); throw e } }
  const avatar = (m, req) => { count('files', req); const t = store.get(m[1]); if (t?.kind !== 'avatar') throw no('There is no such avatar any more.', 404); return [t, t.rev === +m[2]] }
  const picture = t => t.small && `data:image/png;base64,${t.small.toString('base64')}`, place = s => ({ id: s.id, lat: s.lat, lon: s.lon, turn: s.turn, lift: s.lift, low: !!s.low, hides: !!s.hides, private: !!s.private })
  const AVATAR = '\\/api\\/avatar\\/a-([\\w-]{16})\\.(\\d{1,6})'
  return Object.assign(shared, {
    close() { closed = true; store.close() },
    ways: [
      ['GET', /^\/api\/things\/near\/15\/(\d{1,5})\/(\d{1,5})$/, (m, q, req) => {
        count('near', req); const [x, y] = [+m[1], +m[2]]; if (!isTile(x, y)) throw no('There is no such square.'); const { n, list } = store.near(x, y); if (q.has('have') && +q.get('have') === n) return null
        const me = ownerOf(req, false), spots = list().filter(s => !s.private || s.owner === me), things = {}; for (const s of spots) if (!things[s.thing]) { const t = store.get(s.thing); if (t) things[s.thing] = { rev: t.rev, name: t.name, what: t.what, wide: t.facts.wide, high: t.facts.high, size: t.facts.size, triangles: t.facts.triangles, bytes: t.bytes, rider: t.facts.rider ?? null, life: t.facts.life ?? null, inside: !!t.facts.rooms, card: told(t) } }
        return { n, owner: guard.isOwner(req), things, spots: spots.filter(s => things[s.thing]).map(s => ({ ...place(s), thing: s.thing, mine: s.owner === me })) }
      }],
      ['GET', /^\/api\/things\/file\/([\w-]{16})$/, async (m, q, req) => { count('files', req); const t = store.get(m[1]); if (!t || t.kind !== 'thing' || t.rev !== +q.get('rev')) throw no('There is no such thing here any more.', 404); return Object.assign(Buffer.from(await fileOf(t)), { type: 'model/gltf-binary', keep: 30 * DAY }) }],
      ['GET', /^\/api\/things\/mine$/, (m, q, req) => { sameSite(req); count('near', req); const me = ownerOf(req), spots = new Map(); for (const s of store.spotsBy(me)) spots.set(s.thing, [...spots.get(s.thing) ?? [], { ...place(s), time: s.time, seen: store.seen(s.id) }]); return { things: store.list(me).map(t => ({ id: t.id, short: t.short, kind: t.kind, rev: t.rev, name: t.name, what: t.what, wide: t.facts.wide ?? null, high: t.facts.high ?? null, small: picture(t), rider: t.facts.rider ?? null, life: t.facts.life ?? null, bytes: t.bytes, changed: t.changed, card: told(t), signs: t.facts.signs ?? [], spots: spots.get(t.id) ?? [] })) } }],
      ['POST', /^\/api\/things$/, async (m, q, req) => {
        sameSite(req); count('changes', req); const me = ownerOf(req); if (q.get('made') !== 'yes') throw no('Please confirm that you made this yourself, or that you may share it.'); const front = q.get('front') ?? '-z', how = { name: readName(q.get('name')), what: readWhat(q.get('what') ?? undefined), length: readLength(+q.get('wide') || undefined), front }; if (!['+z', '-z', '+x', '-x'].includes(front)) throw no('"front" is wrong.')
        const r = await shop.do('take', { bytes: await body(req, FILE), how }), t = await shared.save(me, { name: how.name, what: how.what, facts: r.facts, glb: Buffer.from(r.glb), small: Buffer.from(r.small) }); return { id: t.id, rev: t.rev }
      }],
      ['POST', /^\/api\/things\/put$/, async (m, q, req) => { sameSite(req); count('changes', req); const me = ownerOf(req), v = await json(req); if (!isId(v.spot ?? v.thing)) throw no('Say which thing it is.'); return { spot: shared.put(me, v).id } }],
      ['POST', /^\/api\/things\/away$/, async (m, q, req) => { sameSite(req); count('changes', req); const v = await json(req), me = ownerOf(req, false), s = isId(v.spot) && store.spot(v.spot); if (!s) throw no('There is no such place any more.', 404); if (s.owner !== me) guard.owner(req); shared.away(null, s.id); return null }],
      ['POST', /^\/api\/things\/card$/, async (m, q, req) => { sameSite(req); count('changes', req); const me = ownerOf(req), v = await json(req); if (!isId(v.thing)) throw no('Say which thing it is.'); return { rev: shared.card(me, v.thing, v.card ?? null).rev } }],
      ['POST', /^\/api\/things\/picture$/, async (m, q, req) => { sameSite(req); count('changes', req); const me = ownerOf(req), id = q.get('thing'); if (!isId(id)) throw no('Say which thing it is.'); const b = await body(req, POSTER); if (b.length && q.get('may') !== 'yes') throw no('Please confirm that this picture is yours, or that you may show it.'); return { rev: (await shared.poster(me, id, q.get('sign') ?? '', b)).rev } }],
      ['POST', /^\/api\/things\/seen$/, async (m, q, req) => { sameSite(req); count('seen', req); const v = await json(req), s = isId(v.spot) && store.spot(v.spot); if (!s || s.private || !['came', 'called', 'link', 'way'].includes(v.did)) throw no('There is no such place any more.', 404); if (ownerOf(req, false) !== s.owner && first(hash(`${salt} ${visitor(req)} ${s.id} ${v.did}`))) store.count(s.id, v.did); return null }],
      ['POST', /^\/api\/things\/delete$/, async (m, q, req) => { sameSite(req); count('changes', req); const v = await json(req); if (!isId(v.thing)) throw no('Say which thing it is.'); shared.drop(ownerOf(req), v.thing); return null }],
      ['GET', new RegExp(`^${AVATAR}$`), (m, q, req) => { const [t, same] = avatar(m, req); return Object.assign(Buffer.from(JSON.stringify({ look: t.raw.look, name: t.name, worn: !!t.file })), { type: 'application/json', ...(same && { keep: DAY }) }) }],
      ['GET', new RegExp(`^${AVATAR}\\/worn$`), async (m, q, req) => { const [t, same] = avatar(m, req); return Object.assign(Buffer.from(await fileOf(t)), { type: 'model/gltf-binary', ...(same && { keep: DAY }) }) }],
    ],
  })
}
