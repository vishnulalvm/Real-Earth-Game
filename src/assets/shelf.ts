/**
 * The visitor's own things: photos that were cut out, and 3D files. The page /give puts them here, and the game lets them stand in the world.
 * They live only in this browser, in a store of their own. The form is in contract.txt under ASSETS.
 */
import type { BikeKind } from '../person/bike-feel'
import type { Place } from '../world/geo'
import { isId } from './mine'
import { rideOf } from './ride'

/** `low`: under a bridge, not on it. */
export interface Spot extends Place { turn: number; low?: boolean }
export interface Asset {
  id: string; name: string; kind: 'photo' | 'model'; file: Blob
  /** A small picture for lists, as a data address. A 3D file has none. */
  small: string | null
  /** Metres. Of a 3D file only `wide` counts: its longest side on the ground. */
  wide: number; high: number; added: number
  /** One can ride it, as this. */
  ride: BikeKind | null
  /** Where it stands, and to which side it looks: degrees, 0 = north. null: nowhere yet. */
  at: Spot | null
  /** Made with parts that are known: how one sits on it. Its front is at -z and its zero between the wheels, so nothing has to be guessed. */
  rider?: Rider
  /** What the visitor or the AI said it is. */
  what?: string
  /** The id under which the server keeps the same thing, and which version of it this file is. */
  lib?: string; rev?: number
}
/** Metres in the space of the thing: how high one sits, and where the right hand and the right foot are. null: as on other bikes. */
export interface Rider { seat: number; hands: Three | null; feet: Three | null }
type Three = [number, number, number]
/** So many a visitor can have. The page /give has the same number. */
export const NAME = 'real-earth-assets', BOX = 'assets', MOST = 40
const number = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && v >= lo && v <= hi

const three = (v: unknown): Three | null => (Array.isArray(v) && v.length === 3 && v.every((n) => number(n, -3, 3)) ? [v[0], v[1], v[2]] : null)
function readRider(raw: unknown): Rider | null { const r = raw as Partial<Rider> | null; return r && typeof r === 'object' && number(r.seat, 0.3, 1.6) ? { seat: r.seat, hands: three(r.hands), feet: three(r.feet) } : null }

/** Only what is whole: null for a damaged one, or for one of a newer version of the page. */
export function readAsset(raw: unknown): Asset | null {
  const o = raw as Partial<Asset> & { v?: unknown } | null; if (!o || typeof o !== 'object' || o.v !== 1) return null
  if (typeof o.id !== 'string' || !o.id || typeof o.name !== 'string' || (o.kind !== 'photo' && o.kind !== 'model') || !(o.file instanceof Blob) || !number(o.wide, 0.05, 60) || !number(o.high, 0.05, 60)) return null
  const a = o.at, at = a && number(a.lat, -85, 85) && number(a.lon, -180, 180) && number(a.turn, -1e6, 1e6) ? { lat: a.lat, lon: a.lon, turn: a.turn, ...(a.low === true && { low: true }) } : null
  const rider = readRider(o.rider), more = raw as { what?: unknown; lib?: unknown; rev?: unknown }
  return { id: o.id, name: o.name.slice(0, 40), kind: o.kind, file: o.file, small: typeof o.small === 'string' && o.small.startsWith('data:image/') ? o.small : null, wide: o.wide, high: o.high, added: number(o.added, 0, 1e15) ? o.added : 0, ride: rideOf(more.what, o.name), at, ...(rider && { rider }), ...(typeof more.what === 'string' && { what: more.what }), ...(isId(more.lib) && { lib: more.lib, ...(number(more.rev, 1, 1e9) && { rev: more.rev }) }) }
}

export interface Arrival { id: string; name: string; what: string; file: Blob; small: string | null; wide: number; high: number; rider: Rider | null; lib?: string | null; rev?: number | null }
export interface AssetShelf {
  /** The newest first. Empty when this browser keeps nothing. */
  all: () => Promise<Asset[]>
  /** Puts it somewhere, or takes it away with null. False: it could not be written, or it is gone. */
  place: (id: string, at: Asset['at']) => Promise<boolean>
  /** Takes in what the visitor's AI made (src/assets/link.ts). A better one takes the place of the old one where that stands. 'full': there are too many, or the browser has no room. */
  put: (a: Arrival) => Promise<'new' | 'better' | 'full' | 'no'>
  /** The server keeps it too, as this. */
  note: (id: string, lib: string | null, rev: number | null) => Promise<boolean>
  /** Takes it out for good. */
  drop: (id: string) => Promise<boolean>
  /** Called when the page /give, or another window, changed something. Returns a function that ends it. */
  onChange: (call: () => void) => () => void
}
export function openAssets(): AssetShelf {
  let db: Promise<IDBDatabase> | null = null
  const open = () => (db ??= new Promise<IDBDatabase>((ok, no) => {
    const late = setTimeout(() => no(new Error('no answer')), 4000), ask = indexedDB.open(NAME, 1)
    ask.onupgradeneeded = () => { if (!ask.result.objectStoreNames.contains(BOX)) ask.result.createObjectStore(BOX, { keyPath: 'id' }) }
    ask.onerror = () => { clearTimeout(late); no(ask.error ?? new Error('not opened')) }
    ask.onsuccess = () => { clearTimeout(late); const d = ask.result; d.onversionchange = () => { d.close(); db = null }; d.onclose = () => { db = null }; ok(d) }
  }).catch((e) => { db = null; throw e }))
  const done = (t: IDBTransaction) => new Promise<void>((ok, no) => { t.oncomplete = () => ok(); t.onabort = t.onerror = () => no(t.error ?? new Error('not written')) })
  const news = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(NAME)
  return {
    async all() {
      try { const t = (await open()).transaction(BOX, 'readonly'), r = t.objectStore(BOX).getAll() as IDBRequest<unknown[]>; await done(t); return r.result.map(readAsset).filter((a) => a !== null).sort((a, b) => b.added - a.added) } catch { return [] }
    },
    async place(id, at) {
      try {
        const t = (await open()).transaction(BOX, 'readwrite'), box = t.objectStore(BOX), r = box.get(id) as IDBRequest<Record<string, unknown> | undefined>; let there = false
        // Only the place is changed: whatever else a newer page wrote into it stays.
        r.onsuccess = () => { if (r.result) { there = true; box.put({ ...r.result, at }) } }; await done(t); if (there) news?.postMessage('changed'); return there
      } catch { return false }
    },
    async note(id, lib, rev) {
      try {
        const t = (await open()).transaction(BOX, 'readwrite'), box = t.objectStore(BOX), r = box.get(id) as IDBRequest<Record<string, unknown> | undefined>; let there = false
        r.onsuccess = () => { if (r.result) { there = true; box.put({ ...r.result, lib, rev }) } }; await done(t); return there
      } catch { return false }
    },
    async put({ id, name, what, file, small, wide, high, rider, lib = null, rev = null }) {
      try {
        const t = (await open()).transaction(BOX, 'readwrite'), box = t.objectStore(BOX), old = box.get(id) as IDBRequest<Record<string, unknown> | undefined>, many = box.count(); let how: 'new' | 'better' | 'full' = 'full'
        many.onsuccess = () => { if (!old.result && many.result >= MOST) return; how = old.result ? 'better' : 'new'; box.put({ v: 1, id, name, what, kind: 'model', file, small, wide, high, added: Date.now(), at: old.result?.at ?? null, ai: true, lib: lib ?? old.result?.lib ?? null, rev, ...(rider && { rider }) }) }
        await done(t); if (how !== 'full') news?.postMessage('changed'); return how
      } catch (e) { return (e as DOMException | null)?.name === 'QuotaExceededError' ? 'full' : 'no' }
    },
    async drop(id) {
      try { const t = (await open()).transaction(BOX, 'readwrite'); t.objectStore(BOX).delete(id); await done(t); news?.postMessage('changed'); return true } catch { return false }
    },
    onChange(call) { news?.addEventListener('message', call); return () => news?.removeEventListener('message', call) },
  }
}
