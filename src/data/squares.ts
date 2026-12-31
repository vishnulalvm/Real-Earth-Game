/** Land packages: from the server, and from what the browser keeps. The asking runs in a worker; `Kept`, which knows what was used when, lives on the main thread. */
import { PackError, readPack, type Pack } from './pack'
import type { Failure } from '../world/stream'

/** Why there is no land. The sentence is for people. */
export class Trouble extends Error { constructor(why: string, readonly how: Failure, readonly pause = 5000) { super(why) } }

/** So many at once and no more: the others wait, first come first served. */
export function gate(most: number) {
  let busy = 0; const line: (() => void)[] = []
  return async <T>(work: () => Promise<T>): Promise<T> => {
    if (busy >= most) await new Promise<void>((go) => { line.push(go) }); else busy++
    try { return await work() } finally { const next = line.shift(); if (next) next(); else busy-- }
  }
}
const nap = (ms: number) => new Promise((go) => { setTimeout(go, ms) })
type Asked = { status: number; body: ArrayBuffer }

/** One question to our server, and once more after a mistake. Every failure is a `Trouble`, or an AbortError when it was stopped. */
export async function ask(url: string, signal?: AbortSignal, again = 400): Promise<Asked> {
  try { return await once(url, signal) } catch (e) {
    if (signal?.aborted || !(e instanceof Trouble) || e.how === 'never' || e.how === 'slower') throw e
    await nap(again); signal?.throwIfAborted(); return once(url, signal)
  }
}
async function once(url: string, signal?: AbortSignal): Promise<Asked> {
  const patience = AbortSignal.timeout(60_000)
  try {
    const r = await fetch(url, { signal: signal ? AbortSignal.any([signal, patience]) : patience })
    if (r.ok) return { status: r.status, body: await r.arrayBuffer() }
    // Our server always answers with a sentence. Anything else comes from something in between, which means that the server is not there.
    const ours = r.headers.get('content-type')?.includes('json'), said = ours ? ((await r.json()) as { error?: string }).error : ''
    if (r.status === 429) throw new Trouble(said || 'The server asks us to go slower.', 'slower', 1000 * Math.min(Number(r.headers.get('retry-after')) || 5, 60))
    if (r.status < 500) throw new Trouble(said || 'There is no land here.', 'never')
    throw ours ? new Trouble(said || 'The land could not be made.', 'refused') : new Trouble('The server for the land does not answer.', 'offline')
  } catch (e) {
    if (e instanceof Trouble || signal?.aborted) throw e
    throw new Trouble('The server for the land does not answer.', 'offline')
  }
}

/** Where packages stay. Without Cache Storage (an address without https) they stay in memory for this visit. */
export interface Store { get: (key: string) => Promise<ArrayBuffer | null>; put: (key: string, bytes: ArrayBuffer) => Promise<void>; drop: (key: string) => Promise<void>; keys: () => Promise<string[]> }
const NAME = 'real-earth-land-1', LIST = 'list'
export function memoryStore(): Store & { all: Map<string, ArrayBuffer> } {
  const all = new Map<string, ArrayBuffer>()
  return { all, get: async (k) => all.get(k) ?? null, put: async (k, b) => { all.set(k, b); if (all.size > 200) all.delete(all.keys().next().value!) }, drop: async (k) => { all.delete(k) }, keys: async () => [...all.keys()] }
}
export function browserStore(): Store {
  if (typeof caches === 'undefined') return memoryStore()
  const open = caches.open(NAME), at = (k: string) => `/kept/${k}`
  return {
    get: async (k) => (await (await open).match(at(k)))?.arrayBuffer() ?? null,
    // A full disk must not stop the walk.
    put: async (k, b) => { try { await (await open).put(at(k), new Response(b)) } catch { /* not kept */ } },
    drop: async (k) => { await (await open).delete(at(k)) },
    keys: async () => (await (await open).keys()).map((r) => new URL(r.url).pathname.slice(6)),
  }
}

/** What is kept, how large it is and when it was used last. The oldest goes when there is too much. */
export class Kept {
  private list = new Map<string, { size: number; used: number }>()
  private bytes = 0
  private changed = false
  constructor(private store: Store, private most: number) {}
  async load() {
    try {
      const raw = await this.store.get(LIST), told = raw ? JSON.parse(new TextDecoder().decode(raw)) as [string, number, number][] : [], known = new Map(told.map(([k, size, used]) => [k, { size, used }]))
      // The page can be closed before the list is written. What nobody knows counts as old.
      for (const k of await this.store.keys()) if (k !== LIST && !this.list.has(k)) this.set(k, known.get(k)?.size || 300_000, known.get(k)?.used || 0)
    } catch { /* then it is filled anew */ }
  }
  private set(key: string, size: number, used: number) { this.bytes += size - (this.list.get(key)?.size ?? 0); this.list.set(key, { size, used }) }
  /** It was used just now. Lets go of the oldest ones, down to a little below the limit, so that this does not happen with every square. */
  used(key: string, size: number, now: number) {
    this.set(key, size, now); this.changed = true
    if (this.bytes <= this.most) return
    for (const [k, v] of [...this.list].sort((a, b) => a[1].used - b[1].used)) { if (this.bytes <= this.most * 0.9 || k === key) break; this.bytes -= v.size; this.list.delete(k); void this.store.drop(k) }
  }
  has(key: string): boolean { return this.list.has(key) }
  megabytes(): number { return this.bytes / 1e6 }
  async save() { if (!this.changed) return; this.changed = false; await this.store.put(LIST, new TextEncoder().encode(JSON.stringify([...this.list].map(([k, v]) => [k, v.size, v.used]))).buffer as ArrayBuffer) }
}

/** `asked`: the server said just now that this is the newest. `silent`: nobody answered, so the kept one is used. */
export interface Got { pack: Pack; asked: boolean; silent: boolean }
/** `sure`: it was asked for in this visit already, and nothing better came since. Then a kept one is used without a question. */
export async function getSquare(server: string, x: number, y: number, sure: boolean, store: Store, signal?: AbortSignal): Promise<Got> {
  const key = `${x}/${y}`, url = `${server}/api/square/15/${key}`, right = (b: ArrayBuffer): Pack => { const p = readPack(b); if (p.x !== x || p.y !== y) throw new PackError('the package is for another square'); return p }
  let kept: Pack | null = null
  const old = await store.get(key); if (old) try { kept = right(old) } catch { await store.drop(key) }
  if (kept && sure) return { pack: kept, asked: false, silent: false }
  let got: Asked
  try { got = await ask(kept ? `${url}?have=${kept.version}` : url, signal) } catch (e) {
    if (kept && e instanceof Trouble && e.how !== 'never') return { pack: kept, asked: false, silent: e.how === 'offline' }
    throw e
  }
  if (got.status === 204) { if (kept) return { pack: kept, asked: true, silent: false }; throw new Trouble('The server sent nothing.', 'refused') }
  const pack = right(got.body)
  await store.put(key, got.body)
  return { pack, asked: true, silent: false }
}
