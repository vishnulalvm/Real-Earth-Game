/** Where the saves lie: in IndexedDB, or only in memory when the browser does not allow it. Both look the same from outside. */
export type Box = 'places' | 'farms' | 'more'
export interface Shelf { all: (box: Box) => Promise<unknown[]>; get: (box: Box, key: string) => Promise<unknown>; put: (box: Box, key: string, value: unknown) => Promise<void>; remove: (box: Box, key: string) => Promise<void>; clear: () => Promise<void> }
const BOXES: Box[] = ['places', 'farms', 'more']

export function memoryShelf(): Shelf {
  const boxes = { places: new Map<string, unknown>(), farms: new Map<string, unknown>(), more: new Map<string, unknown>() }
  return {
    all: async (b) => [...boxes[b].values()], get: async (b, k) => boxes[b].get(k), put: async (b, k, v) => { boxes[b].set(k, structuredClone(v)) }, remove: async (b, k) => { boxes[b].delete(k) },
    clear: async () => { for (const b of BOXES) boxes[b].clear() },
  }
}

/** Fails when there is no IndexedDB, when it is forbidden, or when it does not answer: some browsers just stay silent. */
export function browserShelf(name = 'real-earth', patience = 4000): Promise<Shelf> {
  return new Promise((done, fail) => {
    const late = setTimeout(() => fail(new Error('no answer')), patience), ask = indexedDB.open(name, 1)
    ask.onupgradeneeded = () => { for (const b of BOXES) if (!ask.result.objectStoreNames.contains(b)) ask.result.createObjectStore(b) }
    ask.onerror = () => { clearTimeout(late); fail(ask.error ?? new Error('not opened')) }
    ask.onsuccess = () => {
      clearTimeout(late); const db = ask.result; db.onversionchange = () => db.close()
      // Done means written, not only accepted: so it waits for the whole transaction.
      const run = <T>(boxes: Box[], mode: IDBTransactionMode, work: (t: IDBTransaction) => IDBRequest<T> | undefined) => new Promise<T>((ok, no) => { const t = db.transaction(boxes, mode), r = work(t); t.oncomplete = () => ok(r?.result as T); t.onabort = t.onerror = () => no(t.error ?? r?.error ?? new Error('not written')) })
      done({
        all: (b) => run([b], 'readonly', (t) => t.objectStore(b).getAll()), get: (b, k) => run([b], 'readonly', (t) => t.objectStore(b).get(k)),
        put: async (b, k, v) => { await run([b], 'readwrite', (t) => t.objectStore(b).put(v, k)) }, remove: async (b, k) => { await run([b], 'readwrite', (t) => t.objectStore(b).delete(k)) },
        clear: async () => { await run(BOXES, 'readwrite', (t) => { for (const b of BOXES) t.objectStore(b).clear(); return undefined }) },
      })
    }
  })
}
