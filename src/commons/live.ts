/** Asks the server what people changed in the game, while one is on the ground. What comes is in the game within seconds: for the one whose AI made it, and for all others. */
import { REGIONS } from '../built/regions'
import { STYLES } from '../built/style'
import { forget, MOST_FORMS } from '../plants/far'
import { grownOf } from '../plants/recipe'
import { FORMS } from '../plants/shapes'
import { tileOf, type Place } from '../world/geo'
import { builtForms, take, type Taken, type Told } from './taken'

/** Milliseconds between two questions. Nearly always the answer is "nothing new", which is a few bytes. */
const EVERY = 8000
/** What changed: plants, or styles of houses. `all`: for the workers. */
export interface Change { all: Taken; plants: boolean; styles: boolean }
export interface Commons {
  /** Comes when the first answer is here, or when it takes too long: the land does not wait for ever. */
  first: Promise<void>
  /** What is known now. */
  readonly all: Taken
  onChange: (call: (c: Change) => void) => () => void
  dispose: () => void
}

/* The numbers stay the same as long as the page is open, for the tables are the same too. */
const numbers = new Map<string, number[]>(), looks = new Map<string, number>()
let forms = FORMS.length, styles = REGIONS.length
/** The same for all visits: what was taken last. */
let all: Taken = { plants: [], styles: [] }

/** Gives each plant its numbers. More than the picture of the far plants can take are left out: that is never so in one region. */
function numbered(t: Told): Taken {
  return {
    plants: t.plants.map((p) => { const own = builtForms(p.id); if (own.length) return { ...p, at: own }; const at = numbers.get(p.id) ?? [], need = grownOf(p.recipe).length; while (at.length < need && forms < MOST_FORMS) at.push(forms++); numbers.set(p.id, at); return { ...p, at: at.slice(0, need) } }).filter((p) => p.at.length),
    styles: t.styles.map((s) => { const own = STYLES.findIndex((o) => o.id === s.id); let at = own >= 0 ? own : looks.get(s.id); if (at === undefined) looks.set(s.id, (at = styles++)); return { ...s, at } }),
  }
}
const key = (t: Taken) => [...t.plants, ...t.styles].map((o) => `${o.id} ${o.rev}`).sort().join()

export function createCommons({ here, server = '' }: { here: () => Place | null; server?: string }): Commons {
  const calls = new Set<(c: Change) => void>(), stop = new AbortController(); let n = -1, at = '', busy = false, done = () => {}
  const first = new Promise<void>((ok) => { done = ok }), late = setTimeout(done, 3000)
  async function ask() {
    const p = here(); if (!p || busy || document.hidden) return
    // 64 squares are some 70 km: as long as one is among them the answer is the same.
    const t = tileOf(p), cell = `${t.x >> 6}/${t.y >> 6}`; busy = true
    try {
      const r = await fetch(`${server}/api/commons/near/${t.x}/${t.y}?have=${cell === at ? n : -1}`, { signal: stop.signal, cache: 'no-store' }); if (r.status !== 200) return
      const told = await r.json() as Told; n = told.n; at = cell; const next = numbered(told); if (key(next) === key(all)) return
      const gone = new Set(all.styles.map((s) => s.id)), before = all; all = next
      const changed = take(all); for (const f of changed.forms) forget(f)
      const same = (a: { id: string; rev: number }[], b: { id: string; rev: number }[]) => a.length === b.length && a.every((o) => b.some((q) => q.id === o.id && q.rev === o.rev))
      for (const call of calls) call({ all, plants: !same(before.plants, all.plants), styles: !same(before.styles, all.styles) || gone.size !== all.styles.length })
    } catch { /* the next question comes soon; until then the game looks as it did */ } finally { busy = false; clearTimeout(late); done() }
  }
  const clock = setInterval(() => void ask(), EVERY), seen = () => { if (!document.hidden) void ask() }; document.addEventListener('visibilitychange', seen); void ask()
  return { first, get all() { return all }, onChange: (call) => { calls.add(call); return () => { calls.delete(call) } }, dispose() { stop.abort(); clearInterval(clock); clearTimeout(late); document.removeEventListener('visibilitychange', seen); done() } }
}
