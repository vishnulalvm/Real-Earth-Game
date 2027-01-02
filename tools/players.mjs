// What players made, as files that can go into git: "node tools/players.mjs save" writes the folder players/, "node tools/players.mjs back" brings into the store what is missing there.
// Git is open to everybody. So only things go out that stand somewhere for everybody, and never where they stand, the links of AIs, a card with a phone number, or a key. "owner" is the hash of a long key made by chance: nobody gets the key out of it, and the same browser has its things again after "back".
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { TABLES } from '../server/commons/index.mjs'
import { isId, openStore } from '../server/shared/store.mjs'

const THING = ['id', 'owner', 'short', 'kind', 'name', 'what', 'rev', 'made', 'changed', 'file', 'facts', 'raw', 'small'], ASSET = ['id', 'kind', 'name', 'region', 'owner', 'made', 'rev', 'place'], VERSION = ['rev', 'note', 'owner', 'who', 'at', 'facts', 'recipe', 'mesh']
const JSONS = new Set(['facts', 'raw', 'place', 'recipe', 'mesh']), NAME = /^[a-z\d-]{1,48}$/, FILE = /^[0-9a-f]{24}\.glb$/, OWNER = /^[0-9a-f]{64}$/
const out = (row, keys) => Object.fromEntries(keys.map(k => [k, row[k] === null ? null : JSONS.has(k) ? JSON.parse(row[k]) : k === 'small' ? Buffer.from(row[k]).toString('base64') : row[k]]))
const into = (o, keys) => keys.map(k => o[k] === null || o[k] === undefined ? null : JSONS.has(k) ? JSON.stringify(o[k]) : k === 'small' ? Buffer.from(o[k], 'base64') : o[k])
const marks = n => Array(n).fill('?').join(', '), names = dir => { try { return readdirSync(dir) } catch { return [] } }

/// Reads only: the game can go on meanwhile.
export function save(root, folder) {
  const open = f => { try { return new DatabaseSync(join(root, 'things', f), { readOnly: true }) } catch { return null } }, files = new Map(), db = open('things.db'), commons = open('commons.db')
  for (const t of db?.prepare('select * from things t where file is not null and exists (select 1 from spots s where s.thing = t.id and s.private = 0) order by made, id').all() ?? []) { const name = NAME.test(t.short) ? t.short : t.id; files.set(join('things', `${name}.json`), JSON.stringify(out(t, THING), null, 1)); files.set(join('things', `${name}.glb`), readFileSync(join(root, 'things', 'files', t.file))) }
  for (const a of commons?.prepare('select * from assets order by id').all() ?? []) files.set(join('game', `${a.id}.json`), JSON.stringify({ ...out(a, ASSET), versions: commons.prepare(`select * from versions where asset = ? and state = 'live' order by rev`).all(a.id).map(v => out(v, VERSION)) }, null, 1))
  db?.close(); commons?.close()
  for (const d of ['things', 'game']) { mkdirSync(join(folder, d), { recursive: true }); for (const f of names(join(folder, d))) if (/\.(json|glb)$/.test(f) && !files.has(join(d, f))) rmSync(join(folder, d, f)) }
  for (const [f, v] of files) writeFileSync(join(folder, f), v); return [...files.keys()].filter(f => f.endsWith('.json'))
}

/// Only what is missing. What is in the store already stays as it is. The game has to be started again after it.
export function back(root, folder) {
  const store = openStore(root), commons = new DatabaseSync(join(root, 'things', 'commons.db'), { timeout: 5000 }), came = []; commons.exec(TABLES)
  for (const f of names(join(folder, 'things')).filter(f => f.endsWith('.json'))) {
    const t = JSON.parse(readFileSync(join(folder, 'things', f), 'utf8')); if (!isId(t.id) || !FILE.test(t.file) || !OWNER.test(t.owner)) throw Error(`${f} is not a thing of the game.`); if (store.sql('select 1 from things where id = ? or (owner = ? and short = ?)').get(t.id, t.owner, t.short)) continue
    const glb = readFileSync(join(folder, 'things', f.replace(/json$/, 'glb'))); writeFileSync(join(root, 'things', 'files', t.file), glb); store.sql(`insert into things (${THING.join(', ')}, bytes) values (${marks(THING.length + 1)})`).run(...into(t, THING), glb.length); came.push(t.name)
  }
  for (const f of names(join(folder, 'game')).filter(f => f.endsWith('.json'))) {
    const a = JSON.parse(readFileSync(join(folder, 'game', f), 'utf8')); if (!NAME.test(a.id)) throw Error(`${f} is not a thing of the game.`); if (commons.prepare('select 1 from assets where id = ?').get(a.id) || commons.prepare('select 1 from gone where id = ?').get(a.id)) continue
    commons.exec('begin immediate'); try { commons.prepare(`insert into assets (${ASSET.join(', ')}) values (${marks(ASSET.length)})`).run(...into(a, ASSET)); for (const v of a.versions) commons.prepare(`insert into versions (asset, ${VERSION.join(', ')}) values (${marks(VERSION.length + 1)})`).run(a.id, ...into(v, VERSION)); commons.exec('update counter set n = n + 1; commit') } catch (e) { commons.exec('rollback'); throw e } came.push(a.name)
  }
  store.close?.(); commons.close(); return came
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const at = p => fileURLToPath(new URL(p, import.meta.url)), way = { save, back }[process.argv[2]]; if (!way) { console.log('node tools/players.mjs save   or   node tools/players.mjs back'); process.exit(1) }
  const did = way(at('../store'), at('../players')); console.log(did.length ? did.join('\n') : 'Nothing new.'); if (way === back && did.length) console.log('Start the game again to see it.')
}
