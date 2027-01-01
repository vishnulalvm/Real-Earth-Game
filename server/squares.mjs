// The finished squares: made once, stored, and made again only when their data got better.
import { createHash } from 'node:crypto'
import { readFile, readdir, rm } from 'node:fs/promises'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { bake, block, square } from './baker.mjs'
import { put } from './fetching.mjs'
import { Z, isTile } from './places.mjs'
import * as open from './sources/public.mjs'
import { forLand } from './sources/rules.mjs'
import { publicBlocks } from './raw.mjs'
import { without } from './shared/land.mjs'

/// Raise it when the baker makes better land out of the same data. Then every square is made again when somebody next comes there.
export const BAKER = 2
/// Milliseconds until a source that failed is asked again.
const AGAIN = 3 * 60e3

/// `given`: blocks of what users gave. `hiding`: places around a square under which plain houses go away, because somebody put a thing there.
export function openSquares(root, { sources = open, given = async () => [], hiding = () => [], now = Date.now } = {}) {
  for (const s of [sources.heights, sources.picture, sources.map]) forLand(s)
  mkdirSync(root, { recursive: true })
  const db = new DatabaseSync(join(root, 'world.db'), { timeout: 5000 })
  db.exec(`pragma journal_mode = wal; create table if not exists squares (x integer, y integer, version integer not null, quality integer not null, input text not null, baker integer not null, changed integer not null, stale integer not null default 0, again integer not null default 0, primary key (x, y));
    create table if not exists counter (one integer primary key check (one = 1), n integer not null); insert or ignore into counter values (1, 0)`)
  const find = db.prepare('select * from squares where x = ? and y = ?'), file = (x, y, v) => join(root, 'squares', String(Z), String(x), `${y}.${v}.rew`), under = new Map()
  const save = db.prepare('insert into squares values (?, ?, ?, ?, ?, ?, ?, 0, ?) on conflict (x, y) do update set version = excluded.version, quality = excluded.quality, input = excluded.input, baker = excluded.baker, changed = excluded.changed, stale = 0, again = excluded.again')
  const next = () => db.prepare('update counter set n = n + 1 returning n').get().n

  // Better data can come while a square is just being made out of the older data. Then it is marked again afterwards.
  const late = new Map(), mark = (x, y, how) => db.prepare('update squares set stale = max(stale, ?) where x = ? and y = ?').run(how, x, y).changes
  /// What the baker left out stands in the section NOTE, one sentence a line. Those about gifts go to `left`, which openGiving sets.
  const tell = b => { for (let i = 0; i < b.readUInt16LE(6); i++) { const at = 32 + i * 16; if (b.toString('latin1', at, at + 4) !== 'NOTE') continue; const o = b.readUInt32LE(at + 4); for (const l of b.toString('utf8', o, o + b.readUInt32LE(at + 8)).split('\n')) { const m = /^gift (\d+): (.+)$/.exec(l); if (m) all.left?.(+m[1], m[2]) } } return b }
  /// `look` gives other blocks than those of `given`: then the package itself comes back, and nothing is stored.
  async function make(x, y, old, look) {
    // What a service refused today may come in some minutes. Until then the square is served without it, but it is not finished.
    let again = 0; const lost = () => { again = now() + AGAIN; return null }
    const parts = await publicBlocks(root, x, y, sources, lost)
    // What users gave for this place, already checked: blocks CHGT, CPIC, CMAP and META of contract.txt.
    const plain = parts.length, hides = hiding(x, y); parts.push(...await (look ?? given)(x, y)); if (look) return without(tell(bake([square(Z, x, y, (old?.version ?? 0) + 1), ...parts])), x, y, hides)
    const sum = createHash('sha256').update(Buffer.concat(parts)); if (hides.length) sum.update(JSON.stringify(hides.map(s => [s.lat, s.lon, s.turn, s.size]))); const input = sum.digest('hex')
    if (old && old.input === input && old.baker === BAKER) { db.prepare('update squares set stale = 0, again = ? where x = ? and y = ?').run(again, x, y); return old }
    const version = (old?.version ?? 0) + 1, head = square(Z, x, y, version); let made
    // A gift that the baker cannot read must not take the land away from everybody.
    try { made = bake([head, ...parts]) } catch (e) { if (parts.length === plain) throw e; console.error(`square ${x}/${y} is made without its gifts:`, e.message); made = bake([head, ...parts.slice(0, plain)]) }
    const quality = tell(made)[27]; made = without(made, x, y, hides)
    // Worse data never takes the place of better data: a picture that could not be loaded today must not wipe out the one of yesterday.
    // Only when something was taken out (stale 2), the old one must go, even if it was better.
    if (old && old.baker === BAKER && old.stale < 2 && quality < old.quality) { db.prepare('update squares set stale = 0, again = ? where x = ? and y = ?').run(again, x, y); return old }
    await put(file(x, y, version), made); save.run(x, y, version, quality, input, BAKER, next(), again)
    // What was taken out must not stay on the disk in older versions either.
    if (old?.stale === 2) { const dir = join(file(x, y, 0), '..'); for (const f of await readdir(dir)) if (f.startsWith(`${y}.`) && f !== `${y}.${version}.rew`) await rm(join(dir, f), { force: true }) }
    return find.get(x, y)
  }
  /// The newest square, made now if it has to be. One at a time for each place.
  async function get(x, y) {
    if (!isTile(x, y)) throw Object.assign(Error('there is no such square'), { status: 400 })
    // It is being made now, but out of data that are old already: the next one is the right one. Asked before anything else, for the outdated one is in the store a moment before it is marked.
    const key = `${x}/${y}`; if (late.has(key)) return under.get(key).then(() => get(x, y))
    const old = find.get(x, y), good = old && old.baker === BAKER && !old.stale; if (good && !(old.again && now() > old.again)) return old
    if (!under.has(key)) under.set(key, make(x, y, old).catch(e => { if (old) return old; throw e }).finally(() => { under.delete(key); if (late.has(key)) mark(x, y, late.get(key)); late.delete(key) }))
    // Only something small is missing: nobody waits for it. The game hears of the new version from /api/changes.
    return good ? old : under.get(key)
  }
  const all = { db, get, sources,
    /// It is in the store and good, or somebody else has it made just now: then it costs nothing to ask for it.
    has: (x, y) => { const s = find.get(x, y); return under.has(`${x}/${y}`) || (!!s && s.baker === BAKER && !s.stale) },
    preview: (x, y, look) => make(x, y, find.get(x, y), look), // Somebody may ask for an old version in the moment in which it is deleted: then the newest comes.
    bytes: s => readFile(file(s.x, s.y, s.version)).catch(e => { const n = find.get(s.x, s.y); if (!n || n.version === s.version) throw e; return readFile(file(n.x, n.y, n.version)) }),
    /// Better data came for this square: it is made again when somebody next asks for it. `gone`: data were taken out, so the new one counts even if it is worse.
    touch: (x, y, gone = false) => { const key = `${x}/${y}`, how = gone ? 2 : 1; if (under.has(key)) late.set(key, Math.max(how, late.get(key) ?? 0)); return mark(x, y, how) },
    since: n => ({ now: db.prepare('select n from counter').get().n, squares: db.prepare('select x, y, version from squares where changed > ? order by changed limit 1000').all(n).map(s => [s.x, s.y, s.version]) }),
    close: () => db.close() }
  return all
}
