/** Asks the server what people put into the world near the visitor: every 12 seconds while the page is seen and one is on the ground, and at once after a change of one's own. The server hears only the square, as with the land. */
import { tileOf, type Place } from '../world/geo'
import type { Near } from './mine'

export const EVERY = 12_000
export interface Around { /** What is known now. null: one is not on the ground, or nothing came yet. */ readonly near: Near | null; /** Something was just changed: ask at once. */ soon: () => void; /** Called once a second; asks when it is time. */ tick: () => void }
export function createAround({ here, ask, tell, now = () => performance.now(), seen = () => !document.hidden }: { here: () => Place | null; ask: (x: number, y: number, have: number | null) => Promise<Near | null>; tell: (near: Near | null) => void; now?: () => number; seen?: () => boolean }): Around {
  let near: Near | null = null, at = '', next = 0, asking = false, again = false, misses = 0, turn = 0
  async function go(): Promise<void> {
    const p = here(); if (!p) { if (at) { at = ''; near = null; turn++; tell(null) } return } if (!seen()) return
    const t = tileOf(p), key = `${t.x}/${t.y}`; if (key !== at) { at = key; next = 0; again = asking; turn++ } if (now() < next || asking) return
    asking = true; const mine = turn
    // In another square the list is another one, so the number of the old one says nothing.
    try { const had = near && of === key ? near.n : null, n = await ask(t.x, t.y, had); misses = 0; if (mine === turn) { next = now() + EVERY; if (n) { near = n; of = key; tell(n) } } } catch { misses++; next = now() + Math.min(EVERY * 2 ** Math.min(misses, 3), 60_000) } finally { asking = false; if (again) { again = false; next = 0; void go() } }
  }
  let of = ''
  return { get near() { return near }, soon() { next = 0; misses = 0; if (asking) again = true; else void go() }, tick() { void go() } }
}
