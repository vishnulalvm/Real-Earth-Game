// Where gifts are kept: what is known about them in a database, heights and pictures as files. Only what the checks wrote new is kept, never the file as it came, for that may hold names, times and places of the giver.
import { mkdirSync, readdirSync, rmSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { put } from '../fetching.mjs'

const TABLES = `pragma journal_mode = wal; pragma foreign_keys = on; pragma secure_delete = on;
  create table if not exists gifts (id integer primary key autoincrement, secret text not null unique, kind text not null, state text not null, credit text, licence text not null, given integer not null, made text, decided integer, why text, trust real not null, quality integer not null, weight real not null, fine real,
    west real not null, south real not null, east real not null, north real not null, w integer, h integer, form text not null, file text, bytes integer not null, hash text not null, findings text not null, sketch text, live integer not null default 0);
  create index if not exists by_state on gifts (state, id);
  create table if not exists cover (x integer, y integer, gift integer not null references gifts, share real not null, primary key (x, y, gift)) without rowid; create index if not exists by_gift on cover (gift);
  create table if not exists things (gift integer not null references gifts, x integer, y integer, list text not null, primary key (gift, x, y));
  create table if not exists readings (gift integer not null references gifts, time integer, temperature real, humidity real, rain real, wind real, "from" real, primary key (gift, time)) without rowid`
const FIELDS = ['secret', 'kind', 'state', 'credit', 'licence', 'given', 'made', 'trust', 'quality', 'weight', 'fine', 'west', 'south', 'east', 'north', 'w', 'h', 'form', 'file', 'bytes', 'hash', 'findings', 'sketch']

export function openStore(root) {
  const files = join(root, 'gifts', 'files'); mkdirSync(files, { recursive: true })
  const db = new DatabaseSync(join(root, 'gifts', 'gifts.db'), { timeout: 5000 }); db.exec(TABLES)
  const all = new Map(), sql = text => { if (!all.has(text)) all.set(text, db.prepare(text)); return all.get(text) }
  // Files that nobody knows are left over from a server that stopped in the middle.
  const known = new Set(sql('select file from gifts where file is not null').all().map(g => g.file)); for (const f of readdirSync(files)) if (!known.has(f)) rmSync(join(files, f), { force: true })
  const once = work => { db.exec('begin immediate'); try { const r = work(); db.exec('commit'); return r } catch (e) { db.exec('rollback'); throw e } }
  /// The names of files are made here, by chance. Nothing that a giver sent gets into a path.
  const path = file => { if (!/^[0-9a-f]{24}\.(f32|png|jpg)$/.test(file)) throw Error('a wrong name of a file'); return join(files, file) }
  const readings = (id, rows) => { const add = sql('insert or replace into readings values (?, ?, ?, ?, ?, ?, ?)'); for (const r of rows) add.run(id, r.time, r.temperature ?? null, r.humidity ?? null, r.rain ?? null, r.wind ?? null, r.from ?? null) }
  return { db, sql, path, once, readings,
    /// `last` is asked once more in the very moment of writing, for somebody may send the same thing two times at once.
    async add(gift, { file, squares, rows }, last) {
      const name = file ? `${randomBytes(12).toString('hex')}.${gift.form}` : null; if (name) await put(path(name), file)
      const texts = squares.reduce((n, s) => n + (s.things?.length ?? 0), 0), row = { ...gift, file: name, bytes: (file?.length ?? 0) + texts }
      try { return once(() => {
        last?.()
        const id = Number(sql(`insert into gifts (${FIELDS.join()}) values (${FIELDS.map(() => '?').join()})`).run(...FIELDS.map(f => row[f] ?? null)).lastInsertRowid)
        for (const s of squares) { sql('insert into cover values (?, ?, ?, ?)').run(s.x, s.y, id, s.share); if (s.things) sql('insert into things values (?, ?, ?, ?)').run(id, s.x, s.y, s.things) }
        if (rows) readings(id, rows); return id }) } catch (e) { if (name) rmSync(path(name), { force: true }); throw e }
    },
    /// Deletes everything that was given, the name of the giver too. That there was a gift, and what became of it, stays.
    empty(id) {
      const { file } = sql('select file from gifts where id = ?').get(id); once(() => { for (const t of ['cover', 'things', 'readings']) sql(`delete from ${t} where gift = ?`).run(id); sql('update gifts set file = null, bytes = 0, credit = null, sketch = null, live = 0 where id = ?').run(id) })
      if (file) rmSync(path(file), { force: true })
    },
    close: () => db.close() }
}
