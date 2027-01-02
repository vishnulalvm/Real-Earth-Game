/** What a save looks like, and how an old one is made new. Without a browser, so that it can be tested in a moment. */
import { checkHunt } from './trophies'
export const VERSION = 1
export interface KeptPlace { id: string; name: string; lat: number; lon: number; at: number; picture?: Blob }
export interface LastPlace { name: string; lat: number; lon: number; at: number }
export interface Farm { slot: 1 | 2 | 3; day: number; money: number; at: number; picture?: Blob; data: unknown }
export type Kind = 'place' | 'last' | 'farm' | 'hunt'
export type Record_ = Record<string, unknown>
/** How each kind gets from version N to N + 1. When the look of a save changes: raise VERSION, and write the step here. Never change an old step. */
export type Steps = Record<number, Partial<Record<Kind, (old: Record_) => Record_>>>
export const STEPS: Steps = {}

export type Read<T> = { ok: true; value: T } | { ok: false; why: 'broken' | 'newer' }
const isRecord = (x: unknown): x is Record_ => typeof x === 'object' && x !== null && !Array.isArray(x)
const number = (x: unknown, min: number, max: number): x is number => typeof x === 'number' && x >= min && x <= max
const picture = (x: unknown) => typeof Blob !== 'undefined' && x instanceof Blob ? { picture: x } : {}
const time = (x: unknown) => number(x, 0, 8.64e15) ? x : 0
const words = (x: unknown) => typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, 80) : ''
export const isSlot = (x: unknown): x is 1 | 2 | 3 => x === 1 || x === 2 || x === 3

/** Brings a save to the newest version, one step after the other. */
export function upgrade(kind: Kind, raw: unknown, steps: Steps = STEPS, version = VERSION): Read<Record_> {
  if (!isRecord(raw) || !Number.isInteger(raw.v) || (raw.v as number) < 1) return { ok: false, why: 'broken' }
  if ((raw.v as number) > version) return { ok: false, why: 'newer' }
  let now = raw
  try { for (let v = raw.v as number; v < version; v++) { const next: unknown = steps[v]?.[kind]?.({ ...now }) ?? now; if (!isRecord(next)) return { ok: false, why: 'broken' }; now = { ...next, v: v + 1 } } } catch { return { ok: false, why: 'broken' } }
  return { ok: true, value: now }
}
const broken = { ok: false, why: 'broken' } as const
function read<T>(kind: Kind, raw: unknown, check: (r: Record_) => T | null, steps?: Steps, version?: number): Read<T> { const u = upgrade(kind, raw, steps, version); if (!u.ok) return u; const value = check(u.value); return value ? { ok: true, value } : broken }

/** A place without a name is still a good place. One that is not on the Earth is not. */
export const checkPlace = (r: Record_): KeptPlace | null => typeof r.id === 'string' && r.id && number(r.lat, -90, 90) && number(r.lon, -180, 180) ? { id: r.id, name: words(r.name) || 'My place', lat: r.lat, lon: r.lon, at: time(r.at), ...picture(r.picture) } : null
export const checkLast = (r: Record_): LastPlace | null => number(r.lat, -90, 90) && number(r.lon, -180, 180) ? { name: words(r.name) || 'the last place', lat: r.lat, lon: r.lon, at: time(r.at) } : null
export const checkFarm = (r: Record_): Farm | null => isSlot(r.slot) && number(r.day, 0, 1e6) && number(r.money, -1e12, 1e12) && r.data !== undefined && r.data !== null ? { slot: r.slot, day: r.day, money: r.money, at: time(r.at), ...picture(r.picture), data: r.data } : null
export const readPlace = (raw: unknown, steps?: Steps, version?: number) => read('place', raw, checkPlace, steps, version)
export const readLast = (raw: unknown, steps?: Steps, version?: number) => read('last', raw, checkLast, steps, version)
export const readFarm = (raw: unknown, steps?: Steps, version?: number) => read('farm', raw, checkFarm, steps, version)
export const readHunt = (raw: unknown, steps?: Steps, version?: number) => read('hunt', raw, checkHunt, steps, version)

/** About one kilometre: enough to go on in the same village, too coarse to find a house. */
export const coarse = (degrees: number): number => Math.round(degrees * 100) / 100
export const samePlace = (a: { lat: number; lon: number }, b: { lat: number; lon: number }): boolean => Math.abs(a.lat - b.lat) < 0.0002 && Math.abs(a.lon - b.lon) < 0.0002
