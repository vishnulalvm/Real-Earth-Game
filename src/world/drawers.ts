/** How the things on near squares are put into the scene, on the main thread: the same names as in builders.ts. */
import type { Drawn, Look } from './parts'
import { houses, roads, water } from '../built/index.draw'
import { draw as plants } from '../plants/plants.draw'
import { drawMiddle as middle } from '../built/middle'

// Each drawer knows the data of its own builder, and nobody else looks at it.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Draw = (data: any, look: Look) => Drawn
export const drawers: Record<string, Draw> = { water, roads, houses, plants, middle }
