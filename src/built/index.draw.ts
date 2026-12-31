/** What is built on a near square, for the main thread: each puts the arrays of its builder into the scene. */
import { drawHouses } from './houses.draw'
import { drawRoads } from './roads.draw'
import { drawWater } from './water.draw'
export const roads = drawRoads, houses = drawHouses, water = drawWater
