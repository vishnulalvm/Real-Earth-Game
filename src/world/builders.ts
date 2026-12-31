/** What is built for each near square, in the worker: the name of a kind of thing, and how plain arrays are made of it. */
import type { Pack } from '../data/pack'
import { houses, roads, water } from '../built/index.build'
import { build as plants } from '../plants/plants.build'

/** `count`: how many things it made, when that is not in the package (plants). */
export type Build = (pack: Pack, side: number) => { data: unknown; transfer: Transferable[]; count?: number }
export const builders: Record<string, Build> = { water, roads, houses, plants }
