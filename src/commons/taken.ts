/**
 * Puts what people changed and added into the tables of the game: FORMS and the rounds of the plants, the styles of the houses. The same is done on the main thread and in both land workers,
 * so that all of them mean the same plant by the same number. The main thread gives the numbers (see live.ts), the workers only take them.
 */
import { ADDED as STYLED, builtAt, REGIONS } from '../built/regions'
import { lookOf, STYLES, type StyleRecipe } from '../built/style'
import { ADDED as SOWN, roundFor, type Where } from '../plants/regions'
import { formsFrom, type PlantMesh, type PlantRecipe } from '../plants/recipe'
import { BUILT, FORMS, type Form } from '../plants/shapes'
import { sizeOf, type Area } from './area'

/** As the server says it. `where` is null for a plant or a style that the game had before. */
export interface PlantTold { id: string; rev: number; recipe: PlantRecipe; mesh: PlantMesh | null; where: Where | null }
export interface StyleTold { id: string; rev: number; recipe: StyleRecipe; where: { places: Area[] } | null }
export interface Told { n: number; plants: PlantTold[]; styles: StyleTold[] }
/** With the numbers under which the game knows them. */
export interface Taken { plants: (PlantTold & { at: number[] })[]; styles: (StyleTold & { at: number })[] }

/** The numbers of the forms of a plant that the game had before. */
export const builtForms = (id: string): number[] => { let n = 0; for (const b of BUILT) { if (b.id === id) return b.grown.map((_, k) => n + k); n += b.grown.length } return [] }
const FIRST = [...FORMS], LOOKS = STYLES.length, NOTHING: Form = { kind: 'added', make: () => ({ position: new Float32Array(), normal: new Float32Array(), uv: new Float32Array(), tone: new Uint8Array(), index: new Uint16Array() }), trunk: 0, wide: 1, low: true, snow: 0 }
/** What is in the tables now, by id and version: the same is not made twice. */
const here = new Map<string, number>()

/** Gives back the numbers of the forms and of the styles that became others. One damaged entry does not take the others with it. */
export function take(t: Taken): { forms: number[]; styles: number[] } {
  const forms: number[] = [], styles: number[] = [], now = new Map<string, number>()
  SOWN.length = 0; STYLED.length = 0
  for (const p of t.plants) try {
    const own = builtForms(p.id), fresh = here.get(p.id) !== p.rev, [from] = own
    if (fresh) { const made = formsFrom(p.recipe, p.mesh, own.length ? FIRST[from].kind : 'added'); p.at.forEach((no, k) => { while (FORMS.length < no) FORMS.push(NOTHING); FORMS[no] = made[k % made.length]; forms.push(no) }) }
    now.set(p.id, p.rev); if (p.where && p.at.length) SOWN.push(roundFor(p.id, p.where, p.at, FORMS[p.at[0]].wide))
  } catch (e) { console.warn(`The plant ${p.id} could not be taken:`, (e as Error).message) }
  for (const s of t.styles) try {
    const own = STYLES.findIndex((o) => o.id === s.id), first = s.where?.places[0], base = own >= 0 ? STYLES[own].look : STYLES[first ? builtAt(...middleOf(first)) : LOOKS - 1].look
    if (here.get(s.id) !== s.rev) { while (REGIONS.length < s.at) REGIONS.push(base); REGIONS[s.at] = lookOf(s.recipe, base, own >= 0 ? base.name : s.id); styles.push(s.at) }
    now.set(s.id, s.rev); for (const place of s.where?.places ?? []) STYLED.push({ at: s.at, place })
  } catch (e) { console.warn(`The houses ${s.id} could not be taken:`, (e as Error).message) }
  STYLED.sort((a, b) => sizeOf(a.place) - sizeOf(b.place))
  // somebody went back to how the game was in the beginning
  for (const id of here.keys()) if (!now.has(id)) { for (const no of builtForms(id)) { FORMS[no] = FIRST[no]; forms.push(no) } const k = STYLES.findIndex((o) => o.id === id); if (k >= 0) { REGIONS[k] = STYLES[k].look; styles.push(k) } }
  here.clear(); for (const [id, rev] of now) here.set(id, rev)
  return { forms, styles }
}
const middleOf = (a: Area): [number, number] => ('km' in a ? [a.lat, a.lon] : [(a.south + a.north) / 2, a.east > a.west ? (a.west + a.east) / 2 : ((a.west + a.east) / 2 + 360) % 360 - 180])
