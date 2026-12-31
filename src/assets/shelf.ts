/**
 * The visitor's own things: photos that were cut out, and 3D files. The page /give puts them here, and the game lets them stand in the world.
 * They live only in this browser, in a store of their own. The form is in contract.txt under ASSETS.
 */
import type { BikeKind } from '../person/bike-feel'
import type { Place } from '../world/geo'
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
}
export const NAME = 'real-earth-assets', BOX = 'assets'
const number = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && v >= lo && v <= hi

/** Only what is whole: null for a damaged one, or for one of a newer version of the page. */
export function readAsset(raw: unknown): Asset | null {
  const o = raw as Partial<Asset> & { v?: unknown } | null; if (!o || typeof o !== 'object' || o.v !== 1) return null
  if (typeof o.id !== 'string' || !o.id || typeof o.name !== 'string' || (o.kind !== 'photo' && o.kind !== 'model') || !(o.file instanceof Blob) || !number(o.wide, 0.05, 60) || !number(o.high, 0.05, 60)) return null
  const a = o.at, at = a && number(a.lat, -85, 85) && number(a.lon, -180, 180) && number(a.turn, -1e6, 1e6) ? { lat: a.lat, lon: a.lon, turn: a.turn, ...(a.low === true && { low: true }) } : null
  return { id: o.id, name: o.name.slice(0, 40), kind: o.kind, file: o.file, small: typeof o.small === 'string' && o.small.startsWith('data:image/') ? o.small : null, wide: o.wide, high: o.high, added: number(o.added, 0, 1e15) ? o.added : 0, ride: rideOf((raw as { what?: unknown }).what, o.name), at }
}

export interface AssetShelf {
  /** The newest first. Empty when this browser keeps nothing. */
  all: () => Promise<Asset[]>
  /** Puts it somewhere, or takes it away with null. False: it could not be written, or it is gone. */
  place: (id: string, at: Asset['at']) => Promise<boolean>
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
    onChange(call) { news?.addEventListener('message', call); return () => news?.removeEventListener('message', call) },
  }
}
