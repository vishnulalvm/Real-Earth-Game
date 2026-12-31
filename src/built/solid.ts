/** What is drawn on houses and bridges and can be bumped into: bars with a level or sloping middle line. The builders write them down where they draw them, and the physics makes them solid. Pure numbers. */

/** floor: one stands on it. post, rail: stops who walks and who drives, but not the camera. stop: only for what drives. pillar: thick, like a wall. */
export const SOLID = { floor: 0, post: 1, stop: 2, rail: 3, pillar: 4 } as const
/** Numbers for each: what it is, its line from x, y, z to x, y, z along the under side, half its width, and its height. Metres from the corner of the square. */
export const NINE = 9
export type P3 = [number, number, number]
export const solid = (to: number[], is: number, a: P3, b: P3, half: number, high: number): void => { to.push(is, ...a, ...b, half, high) }
