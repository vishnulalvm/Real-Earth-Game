/** The part of the plants that runs in the worker. */
import type { Pack } from '../data/pack'
import type { PlantData } from './data'
import { plantsOf } from './where'

/** `count`: the plants that one would count as such, for the line that tells what is just being planted. */
export function build(pack: Pack, side: number): { data: PlantData; transfer: Transferable[]; count: number } {
  const data = plantsOf(pack, side), transfer: Transferable[] = [data.plants.starts, data.plants.place, data.plants.more, data.plants.form, data.tall, data.tea.starts, data.tea.place, data.tea.more, data.trunks, data.trunkStarts, data.high].map((a) => a.buffer as ArrayBuffer)
  for (const f of data.fields) if (f) transfer.push(...[f.position, f.normal, f.field, f.lift, f.index].map((a) => a.buffer as ArrayBuffer))
  return { data, transfer, count: data.plants.form.length }
}
