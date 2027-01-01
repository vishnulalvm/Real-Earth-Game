// Asks other services: few at a time, with a limit in time and size, once more after a failure. Raw answers are kept as files, for they are gifts and the past does not change.
import { mkdir, readFile, rename, writeFile, stat } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { forDisk } from './sources/rules.mjs'

// One line for each service: a slow one holds up only itself, the weather never waits behind the land, and no service gets more than a few requests from us at once.
const lines = new Map(), MOST = { 's3.amazonaws.com': 8 }, FEW = 4
const lineOf = url => { const { host } = new URL(url); if (!lines.has(host)) lines.set(host, { running: 0, most: MOST[host] ?? FEW, waiting: [] }); return lines.get(host) }
const turn = async line => { if (line.running >= line.most) await new Promise(go => line.waiting.push(go)); else line.running++ }
// The place goes straight to the next one in the line, so that nobody can slip in between.
const done = line => { const next = line.waiting.shift(); if (next) next(); else line.running-- }

/// The bytes at an address. `.missing` on the error means: there is nothing there, so asking again is of no use.
export async function get(url, { most = 8 << 20, ms = 15000, tries = 3, headers, fetch: ask = fetch } = {}) {
  const line = lineOf(url); await turn(line)
  try {
    for (let go = 0; ; go++) {
      try {
        const r = await ask(url, { signal: AbortSignal.timeout(ms), ...headers && { headers } })
        if (r.status === 404 || r.status === 204) throw Object.assign(Error('there is nothing'), { missing: true })
        if (!r.ok) throw Error(`the service answered with ${r.status}`)
        // who asks for a piece must not get all of a file that is a hundred times larger
        if (headers?.Range && r.status !== 206) { await r.body?.cancel(); throw Error('the service did not give a piece of the file') }
        const b = Buffer.from(await r.arrayBuffer()); if (b.length > most) throw Error('the answer is too large'); return b
      } catch (e) { if (e.missing || go + 1 >= tries) throw e; await new Promise(f => setTimeout(f, 400 * 3 ** go)) }
    }
  } finally { done(line) }
}

/// Writes a file so that nobody ever reads half of it.
export async function put(file, bytes) { await mkdir(dirname(file), { recursive: true }); const t = `${file}.${process.pid}.${Math.random().toString(36).slice(2)}`; await writeFile(t, bytes); await rename(t, file) }

const under = new Map()
/// The same, from the disk when it is there and younger than `days`. A place where there is nothing is remembered as an empty file.
export function kept(root, name, url, { days = 3650, ...how } = {}) {
  const file = join(root, 'raw', name); if (under.has(file)) return under.get(file)
  const go = (async () => {
    const old = await stat(file).catch(() => null)
    if (old && Date.now() - old.mtimeMs < days * 864e5) return old.size ? await readFile(file) : null
    try { const b = await get(forDisk(typeof url === 'function' ? await url() : url), how); await put(file, b); return b }
    catch (e) { if (e.missing) { await put(file, Buffer.alloc(0)); return null } if (old?.size) return readFile(file); throw e }
  })().finally(() => under.delete(file)); under.set(file, go); return go
}
