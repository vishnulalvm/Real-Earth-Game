/** What the server knows of the things of the game, for the page. The forms are in contract.txt under THE THINGS OF THE GAME ITSELF. */
import { haveKey, myKey } from '../assets/mine'
import { STYLES, styleOf, type StyleRecipe } from '../built/style'
import { recipeOf, type PlantMesh, type PlantRecipe } from '../plants/recipe'
import { BUILT } from '../plants/shapes'
import type { Shown } from './stage'

export type Kind = 'plant' | 'houses'
export interface Line { id: string; kind: Kind; name: string; region: string; built: boolean; rev: number; who: string | null; at: number | null; changes: number; where: string | null }
export interface Version { rev: number; who: string | null; note: string | null; at: number | null; mine: boolean }
export interface Full extends Line { recipe: PlantRecipe | StyleRecipe; mesh: PlantMesh | null; note: string | null; newest: number; mine: boolean; versions: Version[] }

/** What the game has from the beginning, for the time in which the server says nothing. */
export const FIRST: Line[] = [...BUILT.map((b) => ({ ...b, kind: 'plant' as const })), ...STYLES.map((s) => ({ ...s, kind: 'houses' as const }))].map(({ id, kind, name, region }) => ({ id, kind, name, region, built: true, rev: 0, who: null, at: null, changes: 0, where: null }))
const original = (id: string, kind: Kind) => (kind === 'plant' ? recipeOf(id) : styleOf(id))

async function call(path: string, body?: unknown): Promise<Response> {
  const key = body === undefined ? myKey() : haveKey(), r = await fetch(`/api/commons${path}`, { headers: { ...(key && { 'My-Key': key }), ...(body !== undefined && { 'Content-Type': 'application/json' }) }, ...(body !== undefined && { method: 'POST', body: JSON.stringify(body) }), cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(20_000) })
  if (!r.ok) { const said = await r.json().then((v: { error?: string }) => v.error, () => null); throw new Error(said ?? 'The server does not answer.') } return r
}
export const list = async (): Promise<Line[]> => ((await (await call('')).json()) as { assets: Line[] }).assets
export const full = async (id: string, rev?: number): Promise<Full> => (await call(`/${id}${rev === undefined ? '' : `?rev=${rev}`}`)).json() as Promise<Full>
/** Everybody has this version again. */
export const back = async (id: string, rev: number): Promise<void> => { await call(`/${id}/back`, { rev }) }
export const out = async (id: string): Promise<void> => { await call(`/${id}/out`, {}) }
/** What the stage needs. Nothing is asked for what is as in the beginning. */
export async function drawn(a: { id: string; kind: Kind; rev: number }): Promise<Shown> { const o = a.rev ? null : original(a.id, a.kind), f = o ? { recipe: o, mesh: null } : await full(a.id, a.rev); return { id: a.id, kind: a.kind, recipe: f.recipe, mesh: f.mesh } as Shown }

const unit = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'} ago`
export function ago(at: number): string { const m = Math.floor((Date.now() - at) / 60_000); return m < 1 ? 'just now' : m < 60 ? unit(m, 'minute') : m < 1440 ? unit(Math.floor(m / 60), 'hour') : unit(Math.floor(m / 1440), 'day') }
/** As one or more whole sentences. */
const sentence = (t: string) => { const s = t.trim().replace(/[.\s]+$/, ''); return s && `${s[0].toUpperCase()}${s.slice(1)}.` }
/** What one says to an AI to make this better. */
export const askBetter = (a: Line, wish: string): string => `In the game Real Earth, make "${a.name}" better (id ${a.id}). ${sentence(wish) || (a.kind === 'plant' ? 'Compare it with a real one and change what looks wrong.' : 'Compare them with photos of real ones and change what looks wrong.')} Look first, and look at the picture after each change.`
export const askNew = (kind: Kind, what: string, where: string, more: string): string => `Add ${kind === 'plant' ? 'a new plant' : 'a new style of houses'} to the game Real Earth: ${what.trim() || (kind === 'plant' ? 'papaya' : 'blue houses')}, for ${where.trim() || 'Kerala, India'}. ${[sentence(more), 'First'].filter(Boolean).join(' ')} look whether the game has it already. Try it, look at the picture, and add it when it looks like a real one.`
