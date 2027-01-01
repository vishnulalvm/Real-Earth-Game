// The limits of what people put into the world, in one place. The forms are in contract.txt under THINGS IN THE WORLD and AVATARS.
import { no } from '../giving/limits.mjs'
export { no }
const MB = 1 << 20
/// For one person: things and avatars in the library, places in the world, and bytes.
export const THINGS = 200, SPOTS = 300, BYTES = 300 * MB
/// Places in one square of the land, for all people together, and of one person. So nobody can fill a place up for the others.
export const SQUARE = 60, MINE = 30
/// For all: bytes on the disk.
export const STORE = 2048 * MB
/// Metres over the ground, or under it: a wall can begin in the ground on a slope.
export const LOW = -10, HIGH = 60
/// Parts that are worn, their triangles, and how far they may reach from the body, in metres.
export const WORN_PARTS = 120, WORN_TRIANGLES = 12e3, REACH = 1.5
/// Letters in each field of a card.
export const CARD = { title: 60, about: 400, offer: 120, hours: 100, phone: 24, link: 300 }
/// Bytes of all pictures on the signs of one thing together: everybody who comes by loads them, often with a phone.
export const POSTERS = 6 * MB
/// How many in how many milliseconds, for one address: questions about what stands near, files, changes, and who came.
export const RATE = { seen: [60, 60e3], near: [240, 60e3], files: [1200, 60e3], changes: [90, 60e3] }
