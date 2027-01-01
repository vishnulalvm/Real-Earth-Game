// The limits of what an AI may make for a visitor, in one place. The forms are in contract.txt under AI.
import { no } from '../giving/limits.mjs'
export { no }
const MB = 1 << 20, HOUR = 3600e3, DAY = 24 * HOUR
/// Bytes of one message, and of one finished file. 12 MB is what a phone takes in without a long wait.
export const MESSAGE = 512 << 10, FILE = 12 * MB
/// Parts in a recipe, and after repeating and mirroring them. Triangles of a thing made of parts, and of a file made elsewhere: phones draw them, and there can be several.
export const PARTS = 400, COPIES = 3000, TRIANGLES = 40e3, FILE_TRIANGLES = 100e3
/// Points on a side of a picture inside a file, of all of them together, and how many pieces are drawn one by one.
export const SIDE = 2048, PIXELS = 12e6, DRAWS = 60
/// Metres: as in ASSETS.
export const SMALL = 0.05, LARGE = 60
/// Milliseconds: how long a recipe and a file that nobody fetched stay, the picture of an uploaded file, an address for uploading, and the memory of a link that is over.
export const KEEP = DAY, PICTURE = HOUR, TICKET = HOUR / 2, OVER = 30 * DAY
/// For one link: things, and bytes that wait for the page. For all: links in memory, bytes, and links that are over.
export const THINGS = 30, WAITING = 24 * MB, LINKS = 5000, ALL = 96 * MB, ENDED = 20e3
/// How many in how many milliseconds. A link: messages, and things made or looked at. An address: messages (the AIs of many people come from the same few addresses), and questions of the page.
export const RATE = { link: [120, 60e3], makes: [40, 60e3], calls: [1200, 60e3], page: [600, 60e3] }
/// Milliseconds for making one thing or looking at it, and after how long without work the thread ends.
export const TIME = 15e3, IDLE = 60e3
