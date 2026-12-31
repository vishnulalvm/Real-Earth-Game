/** Keeps the season in this browser, under one key. What is read is checked: a broken save is as good as none. */
import { newSeason, type Season } from './season'
import { VALUES as V } from './values'

export const KEY = 'farm', VERSION = 1
/** `sold`: seasons that ended at the market. `year`: whose weather it is. */
export interface Save { season: Season; sold: number; year: number }
export interface Shelf { getItem: (key: string) => string | null; setItem: (key: string, text: string) => void; removeItem: (key: string) => void }

const STAGES = new Set(['bare', 'prepared', 'growing', 'yard', 'sacks', 'loaded', 'sold']), GATES = new Set(['closed', 'in', 'out'])
const number = (v: unknown, low: number, high: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= low && v <= high
/** Null for anything that is not a season of these rules. */
export function readSave(text: string | null): Save | null {
  try {
    const o = JSON.parse(text ?? 'null') as { version?: unknown; season?: Record<string, unknown>; sold?: unknown; year?: unknown } | null, s = o?.season; if (!o || o.version !== VERSION || !s || typeof s !== 'object') return null
    const share = ['growth', 'health', 'weeds', 'flat', 'fallen', 'grain'], much: [string, number][] = [['money', 1e9], ['spent', 1e9], ['earned', 1e9], ['kilos', V.best], ['water', V.water.wall], ['dryHours', 1e5], ['deepHours', 1e5]], lost = s.lost as Record<string, unknown> | undefined
    if (!STAGES.has(s.stage as string) || !GATES.has(s.gate as string) || !number(s.hour, 0, V.days * 24) || !Number.isInteger(s.hour) || share.some((k) => !number(s[k], 0, 1)) || much.some(([k, m]) => !number(s[k], 0, m))) return null
    if (!Array.isArray(s.days) || s.days.length > V.days + 1 || s.days.some((d) => !number(d, 0, 1)) || !lost || typeof lost !== 'object' || ['dry', 'deep', 'weeds', 'storm', 'late', 'wet'].some((k) => !number(lost[k], 0, 1e3)) || !number(o.sold, 0, 1e6) || !number(o.year, 1950, 2100)) return null
    // Only what the rules know, whatever else was in it.
    const season = Object.fromEntries(Object.keys(newSeason()).map((k) => [k, s[k]])) as unknown as Season
    return { season: { ...season, days: [...season.days], lost: { ...season.lost } }, sold: o.sold, year: o.year }
  } catch { return null }
}
/** A private window keeps nothing, and that is fine. */
export function keep(shelf: Shelf | null, s: Save): void { try { shelf?.setItem(KEY, JSON.stringify({ version: VERSION, ...s })) } catch { /* fine */ } }
export function kept(shelf: Shelf | null): Save | null { try { return readSave(shelf?.getItem(KEY) ?? null) } catch { return null } }
