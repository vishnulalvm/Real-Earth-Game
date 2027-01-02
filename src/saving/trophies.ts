/** What the visitor has hunted: how many of each kind, the best shots. It is kept in this browser only. Pure, so that a test plays it. */
import { perfect, type Part } from '../animals/hunt'

/** `kind`: one of the map, or 'made' for what somebody made with an AI. `far`: metres. */
export interface Kill { kind: string; part: Part; far: number; name: string }
export interface Kind { n: number; /** In the head or the heart. */ perfect: number; /** The longest one, metres. */ far: number; /** When the first one was. */ first: number }
export interface Trophies { shots: number; hits: number; kills: number; perfect: number; far: number; /** What the longest shot hit. */ farName: string; faints: number; kinds: Record<string, Kind> }
/** One thing that happened. */
export type Deed = { shot: boolean } | { kill: Kill; at: number } | { faint: true }

export const NONE: Trophies = { shots: 0, hits: 0, kills: 0, perfect: 0, far: 0, farName: '', faints: 0, kinds: {} }
const many = (x: unknown, max = 1e9): number => (typeof x === 'number' && x > 0 && x <= max ? Math.floor(x) : 0), record = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)

export function add(t: Trophies, d: Deed): Trophies {
  if ('faint' in d) return { ...t, faints: t.faints + 1 }
  if ('shot' in d) return { ...t, shots: t.shots + 1, hits: t.hits + (d.shot ? 1 : 0) }
  const { kind, part, name } = d.kill, far = Math.round(d.kill.far), p = perfect(part) ? 1 : 0, k = t.kinds[kind] ?? { n: 0, perfect: 0, far: 0, first: d.at }, best = far > t.far
  return { ...t, kills: t.kills + 1, perfect: t.perfect + p, far: best ? far : t.far, farName: best ? name : t.farName, kinds: { ...t.kinds, [kind]: { n: k.n + 1, perfect: k.perfect + p, far: Math.max(k.far, far), first: k.first } } }
}
/** What was kept, made good: a wrong number is no number, and what makes no sense is left out. */
export function checkHunt(r: Record<string, unknown>): Trophies | null {
  if (!record(r.kinds)) return null; const kinds: Record<string, Kind> = {}; let kills = 0, good = 0
  for (const [k, v] of Object.entries(r.kinds).slice(0, 200)) if (/^[a-z]{2,20}$/.test(k) && record(v) && many(v.n)) { const n = many(v.n), p = Math.min(many(v.perfect), n); kinds[k] = { n, perfect: p, far: many(v.far, 1000), first: many(v.first, 8.64e15) }; kills += n; good += p }
  const shots = Math.max(many(r.shots), kills); return { shots, hits: Math.min(Math.max(many(r.hits), kills), shots), kills, perfect: good, far: many(r.far, 1000), farName: typeof r.farName === 'string' ? r.farName.slice(0, 40) : '', faints: many(r.faints), kinds }
}
/** Of hundred shots so many hit. */
export const rate = (t: Trophies): number => (t.shots ? Math.round((t.hits / t.shots) * 100) : 0)
