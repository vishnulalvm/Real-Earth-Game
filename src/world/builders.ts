/** What is built for each near square, in the worker: the name of a kind of thing, and how plain arrays are made of it. */
import type { Pack } from '../data/pack'
import { houses, roads, water } from '../built/index.build'
import { build as plants } from '../plants/plants.build'
import { buildMiddle } from '../built/middle'
import { buildSurface } from '../person/surface'

/** `count`: how many things it made, when that is not in the package (plants). */
export type Build = (pack: Pack, side: number) => { data: unknown; transfer: Transferable[]; count?: number }
export const builders: Record<string, Build> = { water, roads, surface: buildSurface, houses, plants }
/** And on the squares around those, which are only seen from far away. */
export const farther: Record<string, Build> = { middle: buildMiddle }
