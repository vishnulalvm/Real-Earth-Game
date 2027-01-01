/** What belongs to the code of an avatar: one that the game has ready, or one that an AI made and the server keeps. Each is asked for once. */
import { PLAIN, READY, isCode, readLook, type Dressed } from '../person/avatar'
import { mine } from './mine'

/** So many are remembered, and after this time one that could not be had is asked for again. Milliseconds. */
const MOST = 40, AGAIN = 30_000
const isGlb = (b: ArrayBuffer): boolean => { const v = new DataView(b); return b.byteLength > 20 && b.byteLength < 4 << 20 && v.getUint32(0, true) === 0x46546c67 && v.getUint32(4, true) === 2 && v.getUint32(8, true) === b.byteLength }
const known = new Map<string, Promise<Dressed | null>>()
/** null: it was deleted, or cannot be had just now. What was built for it may be missing: then one sees the clothes alone. */
export function dressed(code: string): Promise<Dressed | null> {
  if (!isCode(code)) return Promise.resolve(null); if (code.startsWith('r-')) { const r = READY.find((o) => o.code === code); return Promise.resolve(r ? { look: r.look, worn: null } : null) }
  const old = known.get(code); if (old) { known.delete(code); known.set(code, old); return old }
  const made = mine.avatar(code).then(async (a): Promise<Dressed | null> => { if (!a) return null; const worn = a.worn ? await mine.worn(code).catch(() => null) : null; return { look: readLook(a.look), worn: worn && isGlb(worn) ? worn : null } })
  const kept = made.catch(() => { setTimeout(() => known.delete(code), AGAIN); return null }); known.set(code, kept); if (known.size > MOST) known.delete(known.keys().next().value!); return kept
}
export const PLAINLY: Dressed = { look: PLAIN, worn: null }
/** Only for tests. */
export const forget = (): void => known.clear()
