/** What is built on a near square, for the worker: each makes plain arrays out of a package. */
import { buildHouses } from './houses.build'
import { buildRoads } from './roads.build'
import { buildWater } from './water.build'
export const roads = buildRoads, houses = buildHouses, water = buildWater
