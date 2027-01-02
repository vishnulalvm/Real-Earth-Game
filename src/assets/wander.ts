/**
 * Living things that are not at their own place: the pets of the visitor, which come along wherever the visitor is, and what others near have with them. Their files are fetched here, and given to what makes them live (creatures.ts).
 * What stands at its own place near the visitor comes from world.ts.
 */
import type { Object3D } from 'three'
import { lifeOf, type Row } from './life'
import { readModel, type Model } from './model'
import type { Living } from './world'

/** A pet of the visitor that stands somewhere in the world: there is its home. `hidden`: it is private, so nobody else is told of it. */
export interface Pet { spot: string; thing: string; rev: number; hidden?: boolean }
/** So many pets come along, so many of others are fetched, and for so many seconds something is kept of which nobody tells any more. */
export const PETS = 3, GUESTS = 8, SILENT = 12
interface Held { thing: string; rev: number; own: boolean; hidden: boolean; model: Model | null; /** When it was heard last. */ at: number; gone: boolean }

export function createWander({ living, file, prepare, here, at }: {
  living: Living; file: (thing: string, rev: number) => Promise<ArrayBuffer>; prepare: (thing: Object3D) => Promise<unknown>
  /** Where the visitor is, and where a place on the map is in metres. */ here: () => { x: number; z: number }; at: (r: Row) => { x: number; z: number }
}) {
  const all = new Map<string, Held>(); let time = 0
  function drop(key: string): void { const h = all.get(key); if (!h) return; h.gone = true; all.delete(key); if (h.model) { living.remove(key); h.model.free() } }
  function fetch_(key: string, thing: string, rev: number, own: boolean, hidden: boolean, first: () => { x: number; z: number; turn: number }): void {
    const h: Held = { thing, rev, own, hidden, model: null, at: time, gone: false }; all.set(key, h)
    void file(thing, rev).then((b) => readModel(b, { wide: null })).then(async (model) => {
      const life = lifeOf(model.thing); if (h.gone || life?.is !== 'animal') return model.free()
      await prepare(model.thing).catch(() => {}); if (h.gone) return model.free(); h.model = model; living.add(key, { model: model.thing, life, thing: hidden ? '' : thing, rev, ...first(), low: false, pet: own })
    }).catch(() => { /* It is asked for again when it is heard of after a while. */ h.at = time - SILENT + 6 })
  }
  return {
    /** The visitor's pets. */
    mine(list: Pet[]): void {
      const want = new Map(list.slice(0, PETS).map((p) => [p.spot, p])); for (const [key, h] of all) if (h.own) { const p = want.get(key); if (!p || p.rev !== h.rev || !!p.hidden !== h.hidden) drop(key) }
      for (const p of want.values()) if (!all.get(p.spot)?.own) { drop(p.spot); fetch_(p.spot, p.thing, p.rev, true, !!p.hidden, () => { const o = here(); return { x: o.x + 1.6, z: o.z + 1.2, turn: 0 } }) }
    },
    /** Others tell of these. `known`: it stands here already, from world.ts. */
    heard(rows: readonly Row[], known: (key: string) => boolean): void {
      for (const r of rows) { const h = all.get(r.key); if (h) { if (h.own) continue; h.at = Math.max(h.at, h.model ? time : h.at); if (h.rev === r.rev) continue; drop(r.key) } if (known(r.key) || all.size >= GUESTS + PETS) continue; fetch_(r.key, r.thing, r.rev, false, false, () => ({ ...at(r), turn: (r.heading * 180) / Math.PI })) }
    },
    /** It came into sight at its own place: from now on world.ts has it. */
    leave(key: string): void { if (!all.get(key)?.own) drop(key) },
    update(dt: number): void { time += dt; for (const [key, h] of all) if (!h.own && time - h.at > SILENT) drop(key) },
    dispose(): void { for (const key of all.keys()) drop(key) },
  }
}
