/** The things of the visitor as one list, out of what lies in this browser and what the server keeps. And how far things are, in words. */
import { frameAt, toMetres, type Place } from '../world/geo'
import type { Life } from './life'
import type { Card, Kept, NearThing } from './mine'
import type { Asset, Spot } from './shelf'

/** One thing of the visitor. `local`: it lies in this browser; `lib`: the server keeps it. Mostly both. */
export interface Own { id: string; local: string | null; lib: string | null; name: string; small: string | null; what: string; photo: boolean; ride: boolean; /** What it can do, as far as the server says it. */ life: Life | null; wide: number; /** Where everybody sees it. */ spots: Kept['spots']; /** Where only this visitor sees it. */ alone: Spot | null; signs: Kept['signs']; card: Card | null }
/** Both lists in one. What an AI made lies in both: it is the same thing. */
export function join(local: Asset[], lib: Kept[]): Own[] {
  const left = new Map(lib.filter((k) => k.kind === 'thing').map((k) => [k.id, k])), out: Own[] = local.map((a) => { const k = a.lib ? left.get(a.lib) : undefined; if (k) left.delete(k.id); return { id: a.id, local: a.id, lib: k?.id ?? null, name: a.name, small: a.small ?? k?.small ?? null, what: a.what ?? a.ride ?? 'other', photo: a.kind === 'photo', ride: !!a.ride, life: k?.life ?? null, wide: a.wide, spots: k?.spots ?? [], alone: a.at, signs: k?.signs ?? [], card: k?.card ?? null } })
  return [...out, ...[...left.values()].map((k) => ({ id: `lib-${k.id}`, local: null, lib: k.id, name: k.name, small: k.small, what: k.what, photo: false, ride: !!k.rider, life: k.life, wide: k.wide, spots: k.spots, alone: null, signs: k.signs, card: k.card }))]
}
/** Metres between two places that are not far from each other. */
export const apart = (a: Place, b: Place): number => { const f = frameAt(a), p = toMetres(f, a), q = toMetres(f, b); return Math.hypot(p.x - q.x, p.z - q.z) }
export const farWords = (m: number): string => (m < 1000 ? `${Math.max(1, Math.round(m))} m` : m < 100_000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m / 1000)} km`)
/** A shop, or something that tells of one. */
export const isShop = (t: NearThing): boolean => !!t.card || t.what === 'shop' || t.what === 'stall' || t.what === 'billboard'
