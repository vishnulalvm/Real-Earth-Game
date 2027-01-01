/** The bodies of the others, by the code of their look. Who has no look is plain, with a top in their colour. Several people with the same look share one body, and one that nobody wears any more goes after a while. */
import { PLAIN, type Dressed } from '../person/avatar'
import { createBody, type Body } from '../person/body'
import { HANDHELD } from '../visit/device'

/** The server gives each visitor the number of one of them, so everybody sees the same person in the same colour. */
export const COLOURS = ['#c2503a', '#3b7fc4', '#dba63a', '#4a9a5f', '#8a5cb8', '#e0dacb', '#d9709f', '#2fa3ab']
export const colourOf = (n: number): string => COLOURS[n % COLOURS.length]
/** How wide the net of the body is: others are seldom seen from as near as oneself, and there can be many of them. */
const NET = HANDHELD ? 3 : 2.2
/** Seconds that a body stays when nobody wears it. */
const KEPT = 30

export interface Bodies { /** Who asks for one gives it back with its `dispose`. `code`: null for who has no look. */ of: (code: string | null, colour: number) => Body; dispose: () => void }
interface Made { body: Body | null; ready: Promise<void>; users: number; timer?: ReturnType<typeof setTimeout> }
/** `dressed`: gets what belongs to a code. null: it cannot be had, then one sees the plain one. */
export function createBodies(dressed: (code: string) => Promise<Dressed | null>): Bodies {
  const made = new Map<string, Made>(); let gone = false
  const end = (key: string) => { const m = made.get(key); if (!m || m.users) return; clearTimeout(m.timer); m.body?.dispose(); made.delete(key) }
  const drop = (key: string) => { const m = made.get(key); if (!m) return; if (--m.users <= 0) { m.users = 0; if (gone) end(key); else m.timer = setTimeout(() => end(key), KEPT * 1000) } }
  const take = (key: string, get: () => Promise<Dressed | null>): Made => {
    let m = made.get(key); if (!m) { const n: Made = { body: null, users: 0, ready: Promise.resolve() }; n.ready = get().catch(() => null).then((d) => { if (!d || made.get(key) !== n) return; n.body = createBody(d, NET); return n.body.ready }); made.set(key, (m = n)) } clearTimeout(m.timer); m.users++; return m
  }
  return {
    of(code, colour) {
      const own = code ? take(code, () => dressed(code)) : null, keys = code ? [code] : []; let plain: Made | null = null, back = false
      const needPlain = () => { if (!plain) { plain = take('', () => Promise.resolve({ look: PLAIN, worn: null })); keys.push('') } return plain.ready }, ready = own ? own.ready.then(() => (own.body || back ? undefined : needPlain())) : needPlain(), real = () => own?.body ?? plain?.body
      return { get look() { return real()?.look ?? PLAIN }, get geometry() { return real()!.geometry }, get worn() { return real()?.worn ?? [] }, get colour() { return own?.body ? null : colourOf(colour) }, ready, dispose() { if (back) return; back = true; for (const k of keys) drop(k) } }
    },
    dispose() { gone = true; for (const [key, m] of made) { clearTimeout(m.timer); m.users = 0; end(key) } },
  }
}
