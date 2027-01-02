// The plants and houses of the game itself, as people made them better with their own AIs, and those that they added. Every version is kept, so everybody may change everything. The forms are in contract.txt under THE THINGS OF THE GAME ITSELF.
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { crc32 } from 'node:zlib'
import { near as isNear } from '../../src/commons/area.ts'
import { STYLES, styleOf } from '../../src/built/style.ts'
import { recipeOf } from '../../src/plants/recipe.ts'
import { BUILT } from '../../src/plants/shapes.ts'
import { json, sameSite } from '../giving/guard.mjs'
import { no } from '../giving/limits.mjs'
import { readName, tidy } from '../mcp/recipe.mjs'
import { boundsOf, isTile } from '../places.mjs'
import { gate } from '../visitors.mjs'
import { readPlant, readStyle, readWhere, whereWords } from './read.mjs'

const HOUR = 3600e3
/// Changes of one person in an hour, and of all together; questions of the page and the game from one address in a minute; and how many things one person, and all together, can add.
const RATE = { person: [40, HOUR], all: [1500, HOUR], ask: [240, 60e3], page: [60, 60e3] }, MINE = 60, MOST = 3000
/// Kilometres around the visitor from which added things are told. Farther than one sees, for one may fly.
const ROUND = 100
export const TABLES = `pragma journal_mode = wal; pragma foreign_keys = on; pragma secure_delete = on;
  create table if not exists assets (id text primary key, kind text not null, name text not null, region text not null, place text, owner text, made integer not null, rev integer not null) without rowid;
  create table if not exists versions (asset text not null references assets on delete cascade, rev integer not null, recipe text not null, mesh text, facts text not null, note text, owner text, who text, at integer not null, state text not null default 'live', primary key (asset, rev)) without rowid;
  create table if not exists gone (id text primary key) without rowid;
  create table if not exists counter (one integer primary key check (one = 1), n integer not null); insert or ignore into counter values (1, 0)`
/// What the game has from the beginning, by its id.
const FIRST = new Map([...BUILT.map(b => [b.id, { id: b.id, kind: 'plant', name: b.name, region: b.region, shape: b.kind }]), ...STYLES.map(s => [s.id, { id: s.id, kind: 'houses', name: s.name, region: s.region }])])
const original = a => a.kind === 'plant' ? recipeOf(a.id) : styleOf(a.id)

/// `shop`: the thread that builds and draws. `ownerOf`: who asks, from server/shared/index.mjs.
export function openCommons({ root, shop, ownerOf, guard, now = Date.now, rate = {} }) {
  mkdirSync(join(root, 'things'), { recursive: true }); const db = new DatabaseSync(join(root, 'things', 'commons.db'), { timeout: 5000 }); db.exec(TABLES)
  const all = new Map(), sql = t => { if (!all.has(t)) all.set(t, db.prepare(t)); return all.get(t) }, once = work => { db.exec('begin immediate'); try { const r = work(); db.exec('commit'); return r } catch (e) { db.exec('rollback'); throw e } }
  const gates = Object.fromEntries(Object.entries({ ...RATE, ...rate }).map(([k, [most, ms]]) => [k, gate(most, { ms, now })])), often = (k, who) => gates[k]({ socket: { remoteAddress: who } })
  let number = sql('select n from counter').get().n; const step = () => { number = sql('update counter set n = n + 1 returning n').get().n }, told = new Map()

  // ---- Reading
  const ID = /^[a-z\d-]{1,48}$/, row = id => sql('select * from assets where id = ?').get(id), versionAt = (id, rev) => sql(`select * from versions where asset = ? and rev = ? and state = 'live'`).get(id, rev)
  /// An asset as it is now, or as it was: {id, kind, name, region, built, where, rev, recipe, mesh, facts, note, who, at, owner}.
  function get(id, rev) {
    if (typeof id !== 'string' || !ID.test(id)) return null; const first = FIRST.get(id), r = row(id); if (!first && !r) return null; const a = first ?? { id, kind: r.kind, name: r.name, region: r.region }, no_ = rev ?? r?.rev ?? 0, base = { ...a, built: !!first, where: r?.place ? JSON.parse(r.place) : null, owner: r?.owner ?? null, newest: r?.rev ?? 0 }
    if (!no_) return first ? { ...base, rev: 0, recipe: original(a), mesh: null, facts: null, note: null, who: null, at: null } : null
    const v = versionAt(id, no_); return v ? { ...base, rev: v.rev, recipe: JSON.parse(v.recipe), mesh: v.mesh && JSON.parse(v.mesh), facts: JSON.parse(v.facts), note: v.note, who: v.who, at: v.at } : null
  }
  const lastOf = id => { const r = row(id), v = r && versionAt(id, r.rev); return { rev: r?.rev ?? 0, who: v?.who ?? null, at: v?.at ?? null, changes: sql('select count(*) as n from versions where asset = ?').get(id).n } }
  const line = a => ({ id: a.id, kind: a.kind, name: a.name, region: a.region, built: FIRST.has(a.id), ...lastOf(a.id), where: whereWords(a.place ? JSON.parse(a.place) : null, a.kind) })
  const list = () => [...FIRST.values(), ...sql('select * from assets order by made desc').all().filter(a => !FIRST.has(a.id))].map(line)
  const past = (id, me) => { const a = FIRST.get(id), l = sql('select rev, who, note, at, owner from versions where asset = ? order by rev desc limit 200').all(id).map(v => ({ rev: v.rev, who: v.who, note: v.note, at: v.at, mine: !!me && v.owner === me })); return a ? [...l, { rev: 0, who: null, note: 'How the game had it in the beginning', at: null, mine: false }] : l }
  /// What the game needs around a square. Kept for the same place until something changes.
  function around(x, y) {
    const cell = `${x >> 6}/${y >> 6}`, old = told.get(cell); if (old?.at === number) return old.out
    const b = boundsOf(x >> 6, y >> 6, 9), lat = (b.north + b.south) / 2, lon = (b.west + b.east) / 2, out = { n: 0, plants: [], styles: [] }
    for (const r of sql('select * from assets order by made, id').all()) { const where = r.place ? JSON.parse(r.place) : null; if (!r.rev || (where && !where.places.some(p => isNear(p, lat, lon, ROUND)))) continue; const v = versionAt(r.id, r.rev); if (!v) continue; const { parts: _parts, ...recipe } = JSON.parse(v.recipe), o = { id: r.id, rev: r.rev, recipe, where }; if (r.kind === 'plant') out.plants.push({ ...o, mesh: v.mesh && JSON.parse(v.mesh) }); else out.styles.push(o) }
    // A change on the other side of the Earth gives the same number here, so nobody fetches the same once more.
    out.n = crc32([...out.plants, ...out.styles].map(o => `${o.id} ${o.rev} ${JSON.stringify(o.where)}`).join()); if (told.size > 400) told.clear(); told.set(cell, { at: number, out }); return out
  }

  // ---- Changing
  const say = (v, most) => tidy(v, most) || null
  function may(me) { if (!often('person', me)) throw no('That were many changes in an hour. Go on a little later.', 429); if (!often('all', 'all')) throw no('Very many people change the game just now. Go on a little later.', 429) }
  const make = (kind, recipe, { shape, sees, picture = true } = {}) => shop.do(kind === 'plant' ? 'plant' : 'houses', { recipe, kind: shape ?? 'added', sees, picture })
  /// A new version. Until approval is switched on every one is live at once.
  function keep(id, { recipe, mesh, facts, note, owner, who }) {
    return once(() => { const rev = (sql('select max(rev) as n from versions where asset = ?').get(id).n ?? 0) + 1; sql('insert into versions (asset, rev, recipe, mesh, facts, note, owner, who, at) values (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(id, rev, JSON.stringify(recipe), mesh ? JSON.stringify(mesh) : null, JSON.stringify(facts ?? {}), note, owner, who, now()); sql('update assets set rev = ? where id = ?').run(rev, id); step(); return rev })
  }
  const known = id => { const a = get(id); if (!a) throw no(`There is nothing with this id. There are: ${list().slice(0, 60).map(o => o.id).join(', ')}.`, 404); return a }
  const open = a => { if (!row(a.id)) sql('insert into assets values (?, ?, ?, ?, null, null, ?, 0)').run(a.id, a.kind, a.name, a.region, now()) }
  const commons = {
    get, list, past, known, get n() { return number },
    draw: (a, sees) => make(a.kind, a.recipe, { shape: FIRST.get(a.id)?.shape, sees }),
    /// `q` as the tool has it. `only`: look at it first, nobody else sees it.
    async improve(me, q, { who = null, only = false } = {}) {
      const a = known(q.id), recipe = a.kind === 'plant' ? readPlant(a.recipe, q) : readStyle(a.recipe, q), where = q.where === undefined || q.where === null ? null : readWhere(q.where, a.kind); if (where && a.built) throw no('Where this grows is a part of the game, so "where" cannot be changed. For another region use add_game_asset with "like".')
      if (JSON.stringify(recipe) === JSON.stringify(a.recipe) && !where) throw no('Nothing is different from before. Say in "set" what shall change.'); const r = await make(a.kind, recipe, { shape: FIRST.get(a.id)?.shape }); if (only) return { ...a, recipe, facts: r.facts, picture: r.picture, rev: null }
      // Somebody else was quicker: their change is not simply painted over.
      may(me); if ((row(a.id)?.rev ?? 0) !== a.newest) throw no(`Somebody else changed "${a.name}" in the same moment. Look at it again with look_at_game_asset, then make your change.`, 409)
      open(a); if (where) sql('update assets set place = ? where id = ?').run(JSON.stringify(where), a.id); const rev = keep(a.id, { recipe, mesh: r.mesh, facts: r.facts, note: say(q.note, 140), owner: me, who }); return { ...get(a.id), facts: r.facts, picture: r.picture, rev }
    },
    async add(me, q, { who = null, only = false } = {}) {
      const kind = q.kind; if (!['plant', 'houses'].includes(kind)) throw no('"kind" must be plant or houses. Animals come later. A building or a thing for one place is made with make_asset and place_asset.'); const name = readName(q.name), region = say(q.region, 60); if (!region) throw no('"region" is missing: the name of the land where it belongs, for example "Kerala, India".')
      const like = q.like === undefined || q.like === null ? null : known(q.like); if (like && like.kind !== kind) throw no(`"like" is ${like.kind === 'plant' ? 'a plant' : 'a style of houses'}, and this shall be ${kind === 'plant' ? 'a plant' : 'a style of houses'}.`)
      const where = readWhere(q.where, kind), recipe = kind === 'plant' ? readPlant(like?.recipe ?? null, q) : readStyle(like?.recipe ?? null, q), r = await make(kind, recipe); if (only) return { id: null, kind, name, region, built: false, where, recipe, facts: r.facts, picture: r.picture, rev: null }
      may(me); const mine = sql('select count(*) as n from assets where owner = ?').get(me).n, sum = sql('select count(*) as n from assets where owner is not null').get().n; if (mine >= MINE) throw no(`You added ${mine} things to the game already. More are not possible. Improve some of them instead.`, 409); if (sum >= MOST) throw no('The game has no room for more new things just now.', 409)
      const short = name.normalize('NFKD').toLowerCase().replace(/[^a-z\d]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 36) || kind; let id = short; for (let k = 2; FIRST.has(id) || row(id) || sql('select 1 from gone where id = ?').get(id); k++) id = `${short}-${k}`
      sql('insert into assets values (?, ?, ?, ?, ?, ?, ?, 0)').run(id, kind, name, region, JSON.stringify(where), me, now()); const rev = keep(id, { recipe, mesh: r.mesh, facts: r.facts, note: say(q.note, 140) ?? 'New in the game', owner: me, who }); return { ...get(id), facts: r.facts, picture: r.picture, rev }
    },
    /// As it was then. That is a new version too, so this can be taken back as well.
    back(me, id, rev, who = null) {
      const a = known(id), v = Number.isInteger(rev) ? get(id, rev) : null; if (!v) throw no(`There is no version ${Number.isInteger(rev) ? rev : 'with this number'} of "${a.name}". There are: ${past(id).map(p => p.rev).slice(0, 40).join(', ')}.`, 404); if (v.rev === a.rev) throw no(`"${a.name}" is version ${v.rev} already.`, 409); may(me)
      // A plant of the game without a mesh is the one from the beginning, whatever its number.
      if (!v.rev || (a.built && a.kind === 'plant' && !v.mesh && !v.recipe.parts && JSON.stringify(v.recipe) === JSON.stringify(original(a)))) once(() => { sql('update assets set rev = 0 where id = ?').run(id); sql('insert into versions (asset, rev, recipe, mesh, facts, note, owner, who, at, state) values (?, ?, ?, null, ?, ?, ?, ?, ?, ?)').run(id, (sql('select max(rev) as n from versions where asset = ?').get(id).n ?? 0) + 1, JSON.stringify(v.recipe), '{}', 'Back to the beginning', me, who, now(), 'live'); step() })
      else keep(id, { recipe: v.recipe, mesh: v.mesh, facts: v.facts, note: `Back to version ${v.rev}`, owner: me, who }); return get(id)
    },
    out(me, id, boss = false) {
      const a = known(id); if (a.built) throw no('This is a part of the game and cannot be taken out. Go back to an older version of it instead.', 409); if (a.owner !== me && !boss) throw no('Only who added this can take it out. You can make it better, or go back to an older version.', 403); // The id is never given again: games that are open know the old thing by it.
      once(() => { sql('delete from assets where id = ?').run(id); sql('insert into gone values (?)').run(id); step() }); return a
    },
  }
  const ask = (k, req) => { if (!gates[k](req)) throw no('That was a lot in a short time. Go on in a minute.', 429) }
  return Object.assign(commons, {
    close() { db.close() },
    ways: [
      ['GET', /^\/api\/commons$/, (m, q, req) => { ask('ask', req); return { n: number, assets: list() } }],
      ['GET', /^\/api\/commons\/near\/(\d{1,5})\/(\d{1,5})$/, (m, q, req) => { ask('ask', req); const [x, y] = [+m[1], +m[2]]; if (!isTile(x, y)) throw no('There is no such square.'); const out = around(x, y); return q.has('have') && +q.get('have') === out.n ? null : out }],
      ['GET', /^\/api\/commons\/([a-z\d-]{1,48})$/, (m, q, req) => { ask('ask', req); const a = get(m[1], q.has('rev') ? +q.get('rev') : undefined); if (!a) throw no('There is no such thing in the game.', 404); const me = ownerOf(req, false), { owner, newest, ...o } = a, l = lastOf(a.id); return { ...o, where: whereWords(a.where, a.kind), newest, changes: l.changes, mine: !!me && owner === me, versions: past(a.id, me) } }],
      ['POST', /^\/api\/commons\/([a-z\d-]{1,48})\/back$/, async (m, q, req) => { sameSite(req); ask('page', req); const me = ownerOf(req), v = await json(req), a = commons.back(me, m[1], v.rev); return { rev: a.rev } }],
      ['POST', /^\/api\/commons\/([a-z\d-]{1,48})\/out$/, async (m, q, req) => { sameSite(req); ask('page', req); const me = ownerOf(req); commons.out(me, m[1], !!guard?.isOwner(req)); return null }],
    ],
  })
}
