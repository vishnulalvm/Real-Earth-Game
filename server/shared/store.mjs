// What people made, and where it stands in the world: a database, and the 3D files beside it. It is kept until its owner deletes it. Of a person only the hash of a key is known.
import { mkdirSync, readdirSync, rmSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { randomBytes } from 'node:crypto'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { put } from '../fetching.mjs'
import { tileOf } from '../places.mjs'
import { BYTES, MINE, SPOTS, SQUARE, STORE, THINGS, no } from './limits.mjs'

const TABLES = `pragma journal_mode = wal; pragma foreign_keys = on; pragma secure_delete = on;
  create table if not exists links (link text primary key, owner text, ended integer) without rowid;
  create table if not exists things (id text primary key, owner text not null, short text not null, kind text not null, name text not null, what text not null, raw text, facts text not null, file text, small blob, bytes integer not null, rev integer not null, made integer not null, changed integer not null, card text, unique (owner, short)) without rowid;
  create table if not exists spots (id text primary key, thing text not null references things on delete cascade, owner text not null, x integer not null, y integer not null, lat real not null, lon real not null, turn real not null, lift real not null, low integer not null, hides integer not null, time integer not null, private integer not null default 0) without rowid;
  create index if not exists by_square on spots (x, y); create index if not exists by_thing on spots (thing); create index if not exists by_owner on spots (owner);
  create table if not exists news (x integer, y integer, n integer not null, primary key (x, y)) without rowid;
  create table if not exists counter (one integer primary key check (one = 1), n integer not null); insert or ignore into counter values (1, 0);
  create table if not exists pictures (thing text not null references things on delete cascade, sign text not null, type text not null, bytes blob not null, primary key (thing, sign)) without rowid;
  create table if not exists seen (spot text not null references spots on delete cascade, did text not null, day integer not null, n integer not null, primary key (spot, did, day)) without rowid;
  create table if not exists better (gift integer primary key, owner text not null, name text not null, time integer not null)`
export const newId = () => randomBytes(12).toString('base64url')
export const isId = v => typeof v === 'string' && /^[\w-]{16}$/.test(v)

export function openStore(root, { now = Date.now } = {}) {
  const files = join(root, 'things', 'files'); mkdirSync(files, { recursive: true })
  const db = new DatabaseSync(join(root, 'things', 'things.db'), { timeout: 5000 }); db.exec(TABLES); if (!db.prepare('pragma table_info(things)').all().some(c => c.name === 'card')) db.exec('alter table things add column card text'); if (!db.prepare('pragma table_info(spots)').all().some(c => c.name === 'private')) db.exec('alter table spots add column private integer not null default 0')
  const all = new Map(), sql = text => { if (!all.has(text)) all.set(text, db.prepare(text)); return all.get(text) }
  // Files that nobody knows are left over from a server that stopped in the middle.
  const known = new Set(sql('select file from things where file is not null').all().map(t => t.file)); for (const f of readdirSync(files)) if (!known.has(f)) rmSync(join(files, f), { force: true })
  const once = work => { db.exec('begin immediate'); try { const r = work(); db.exec('commit'); return r } catch (e) { db.exec('rollback'); throw e } }
  /// The names of files are made here, by chance. Nothing that somebody sent gets into a path.
  const path = file => { if (!/^[0-9a-f]{24}\.glb$/.test(file)) throw Error('a wrong name of a file'); return join(files, file) }, away = file => { if (file) rmSync(path(file), { force: true }) }
  const thing = t => t && { ...t, raw: t.raw && JSON.parse(t.raw), facts: JSON.parse(t.facts), card: t.card && JSON.parse(t.card), small: t.small && Buffer.from(t.small) }
  /// Something changed in this square: whoever looks there gets the list anew.
  const news = (x, y) => sql('insert into news values (?, ?, ?) on conflict (x, y) do update set n = excluded.n').run(x, y, sql('update counter set n = n + 1 returning n').get().n), newsOf = id => { for (const s of sql('select distinct x, y from spots where thing = ?').all(id)) news(s.x, s.y) }
  const around = (x, y) => { const o = []; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) o.push([(x + i + 32768) % 32768, y + j]); return o }
  /// A short name that an AI can say again, and that no other thing of this person has.
  const shortOf = (owner, name) => { const s = name.normalize('NFKD').toLowerCase().replace(/[^a-z\d]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24) || 'thing'; for (;;) { const short = `${s}-${randomBytes(3).toString('hex').slice(0, 4)}`; if (!sql('select 1 from things where owner = ? and short = ?').get(owner, short)) return short } }
  const store = {
    db, sql, once,
    // ---- Links of AIs
    ownerOf: link => sql('select owner from links where link = ? and ended is null').get(link)?.owner ?? null,
    /// The first person who comes with a link gets it. A link never changes hands.
    bind: (link, owner) => { sql('insert into links values (?, ?, null) on conflict (link) do nothing').run(link, owner); return store.ownerOf(link) },
    endLink: link => void sql('update links set ended = ?, owner = null where link = ?').run(now(), link),
    isOver: link => !!sql('select 1 from links where link = ? and ended is not null').get(link),
    // ---- Things
    get: id => thing(sql('select * from things where id = ?').get(id)),
    byShort: (owner, short) => thing(sql('select * from things where owner = ? and short = ?').get(owner, short)),
    list: (owner, kind) => sql(`select * from things where owner = ? ${kind ? 'and kind = ?' : ''} order by changed desc`).all(...kind ? [owner, kind] : [owner]).map(thing),
    /// Keeps what was made. `id` missing: it is new. A new file takes the place of the old one only when it is written whole.
    async save(owner, { id = null, short = null, kind = 'thing', raw = null, name, what, facts, glb, small = null }) {
      const old = id && store.get(id); if (id && old?.owner !== owner) throw no('There is no such thing.', 404)
      const mine = sql('select count(*) n, coalesce(sum(bytes), 0) bytes from things where owner = ?').get(owner), total = sql('select coalesce(sum(bytes), 0) bytes from things').get().bytes, size = glb?.length ?? 0
      if (!old && mine.n >= THINGS) throw no(`There are ${THINGS} saved things already. Delete one that is not needed any more.`, 429); if (mine.bytes - (old?.bytes ?? 0) + size > BYTES) throw no('The saved things are too large together. Delete one that is not needed any more.', 429); if (total - (old?.bytes ?? 0) + size > STORE) throw no('The server has no room for more things just now.', 503)
      const file = glb ? `${randomBytes(12).toString('hex')}.glb` : null; if (file) await put(path(file), glb)
      try {
        const t = once(() => {
          const row = [name, what, raw ? JSON.stringify(raw) : null, JSON.stringify(facts), file, small, size, now()]
          // While the file was written the thing may have been deleted.
          if (old) { if (!sql('update things set name = ?, what = ?, raw = ?, facts = ?, file = ?, small = ?, bytes = ?, changed = ?, rev = rev + 1 where id = ?').run(...row, id).changes) throw no('This thing was just deleted.', 404); newsOf(id); /* A sign that is gone takes its picture with it. */ const signs = (facts.signs ?? []).map(s => s.name); for (const p of sql('select sign from pictures where thing = ?').all(id)) if (!signs.includes(p.sign)) store.picture(id, p.sign, null); return store.get(id) }
          const fresh = newId(), call = short && !sql('select 1 from things where owner = ? and short = ?').get(owner, short) ? short : shortOf(owner, name)
          sql('insert into things (name, what, raw, facts, file, small, bytes, changed, id, owner, short, kind, rev, made) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)').run(...row, fresh, owner, call, kind, now()); return store.get(fresh)
        }); if (old) away(old.file); return t
      } catch (e) { away(file); throw e }
    },
    bytes: t => readFile(path(t.file)),
    /// What people read who stand before it. Null: nothing. The file stays the same, so its number does too.
    card(id, card) { once(() => { sql('update things set card = ?, changed = ? where id = ?').run(card && JSON.stringify(card), now(), id); newsOf(id) }); return store.get(id) },
    /// The pictures on the signs of a thing, by the names of the signs.
    pictures: id => Object.fromEntries(sql('select sign, bytes from pictures where thing = ?').all(id).map(p => [p.sign, Buffer.from(p.bytes)])),
    picture(id, sign, p) { if (p) sql('insert or replace into pictures values (?, ?, ?, ?)').run(id, sign, p.type, p.bytes); else sql('delete from pictures where thing = ? and sign = ?').run(id, sign) },
    // ---- How many came. Only numbers for a day, and only for two months.
    count(spot, did) { const day = Math.floor(now() / 864e5); sql('delete from seen where day < ?').run(day - 60); sql('insert into seen values (?, ?, ?, 1) on conflict (spot, did, day) do update set n = n + 1').run(spot, did, day) },
    seen(spot, days = 30) { const o = { came: 0, called: 0, link: 0, way: 0 }; for (const r of sql('select did, sum(n) n from seen where spot = ? and day > ? group by did').all(spot, Math.floor(now() / 864e5) - days)) if (r.did in o) o[r.did] = r.n; return o },
    /// Deletes a thing and all its places. Gives back the places.
    drop(id) { const t = store.get(id); if (!t) return []; const spots = store.spotsOf(id); once(() => { newsOf(id); sql('delete from spots where thing = ?').run(id); sql('delete from things where id = ?').run(id) }); away(t.file); return spots },
    // ---- Places
    spot: id => sql('select * from spots where id = ?').get(id),
    spotsOf: id => sql('select * from spots where thing = ? order by time').all(id),
    spotsBy: owner => sql('select * from spots where owner = ? order by time desc').all(owner),
    /// A new place for a thing, or with `id` another one for the same. `hidden`: only its owner sees it. null: as it was.
    place(owner, { id = null, thing, lat, lon, turn, lift, low, hides, hidden = null }) {
      const { x, y } = tileOf(lat, lon); return once(() => {
        const old = id && store.spot(id); if (id && old?.owner !== owner) throw no('There is no such place any more.', 404); if (!old && store.get(thing)?.owner !== owner) throw no('There is no such thing.', 404)
        const alone = hidden ?? !!old?.private, moves = !old || old.x !== x || old.y !== y
        // What only one person sees takes no room from the others.
        if (moves || (!!old.private && !alone)) { const n = sql('select coalesce(sum(private = 0), 0) n, coalesce(sum(owner = ?), 0) mine from spots where x = ? and y = ?').get(owner, x, y); if (!alone && n.n >= SQUARE) throw no('So many things stand here already that phones could not draw more. Choose a place some hundred metres away.', 409); if (moves && n.mine >= MINE) throw no(`${MINE} things of yours stand near here already. Take one away first, or choose a place some hundred metres away.`, 409) }
        if (!old && sql('select count(*) n from spots where owner = ?').get(owner).n >= SPOTS) throw no(`${SPOTS} things of yours stand in the world already. Take one away first.`, 409)
        const key = id ?? newId(); if (old) { news(old.x, old.y); sql('update spots set x = ?, y = ?, lat = ?, lon = ?, turn = ?, lift = ?, low = ?, hides = ?, private = ? where id = ?').run(x, y, lat, lon, turn, lift, +low, +hides, +alone, id) } else sql('insert into spots (id, thing, owner, x, y, lat, lon, turn, lift, low, hides, time, private) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(key, thing, owner, x, y, lat, lon, turn, lift, +low, +hides, now(), +alone)
        news(x, y); return [store.spot(key), old] })
    },
    away(id) { const s = store.spot(id); if (s) once(() => { sql('delete from spots where id = ?').run(id); news(s.x, s.y) }); return s ?? null },
    /// The places in a square and the eight around it, and the number that says whether something changed there.
    near(x, y) { const q = around(x, y); return { n: q.reduce((n, [a, b]) => Math.max(n, sql('select n from news where x = ? and y = ?').get(a, b)?.n ?? 0), 0), list: () => q.flatMap(([a, b]) => sql('select * from spots where x = ? and y = ?').all(a, b)) } },
    /// Places around a square under which plain houses go away. The land is the same for everybody, so what only one person sees takes no house away.
    hiding: (x, y) => around(x, y).flatMap(([a, b]) => sql('select s.*, t.facts from spots s join things t on t.id = s.thing where s.x = ? and s.y = ? and s.hides = 1 and s.private = 0 order by s.id').all(a, b)).map(s => ({ ...s, size: JSON.parse(s.facts).size })),
    // ---- Gifts that came through an AI, so that the same person can take them back
    better: { add: (owner, gift, name) => void sql('insert or replace into better values (?, ?, ?, ?)').run(gift, owner, name, now()), list: owner => sql('select gift, name, time from better where owner = ? order by time desc limit 100').all(owner), has: (owner, gift) => !!sql('select 1 from better where owner = ? and gift = ?').get(owner, gift), drop: gift => void sql('delete from better where gift = ?').run(gift) },
    close: () => db.close(),
  }
  return store
}
