/** What people who are near tell each other: where one is, in 28 bytes, and the link to a room of friends. The forms are in contract.txt, under TOGETHER. Pure functions. */
import { GESTURES } from '../person/gestures.ts'
import type { Place } from '../world/geo'

/** 'rides': on a seat of somebody else. */
export type What = 'nowhere' | 'walks' | 'jeep' | 'bicycle' | 'motorbike' | 'rides'
export interface Where {
  /** 'nowhere': on the way down to this place. */
  what: What
  /** On the map tiles of zoom 15, with the part behind the comma: metres near zero are different for everybody. `high`: metres over the sea. */
  x: number; y: number; high: number
  /** Radians, 0 = north, clockwise. `look`: where the eyes go. */
  heading: number; look: number
  /** Metres a second, to the east and to the south. */
  vx: number; vz: number
  /** How a jeep or bike lies on the ground, and how far its front wheels are turned. */
  pitch: number; roll: number; bar: number
  /** How deep one stands in water, in metres. */
  deep: number
  grounded: boolean; lights: boolean; brakes: boolean
  /** On the belly. */
  lies: boolean
  /** The number of a gesture (person/gestures.ts), 0 or nothing: none. */
  does?: number
  /** The page is there, but nobody looks at it. */
  away: boolean
  /** Milliseconds by the clock of who sends, from 0 to 65535 and around again. */
  time: number
}
export const SIZE = 28
const WHATS: What[] = ['nowhere', 'walks', 'jeep', 'bicycle', 'motorbike', 'rides'], FINE = 2 ** 17, TURN = 32768 / Math.PI, STEEP = 127 / 1.6
const clamp = (v: number, a: number, b: number) => (v > a ? (v < b ? v : b) : a), round = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const short = (v: number) => clamp(Math.round(v), -32768, 32767), tiny = (v: number) => clamp(Math.round(v), -127, 127)

export function write(w: Where): Uint8Array<ArrayBuffer> {
  const b = new Uint8Array(SIZE), v = new DataView(b.buffer)
  v.setUint8(0, WHATS.indexOf(w.what) | (w.grounded ? 8 : 0) | (w.lights ? 16 : 0) | (w.brakes ? 32 : 0) | (w.away ? 64 : 0) | (w.lies ? 128 : 0)); v.setUint8(1, clamp(Math.round(w.deep * 100), 0, 255))
  v.setInt16(2, short(round(w.heading) * TURN), true); v.setUint32(4, clamp(Math.round(w.x * FINE), 0, 2 ** 32 - 1), true); v.setUint32(8, clamp(Math.round(w.y * FINE), 0, 2 ** 32 - 1), true); v.setInt32(12, clamp(Math.round(w.high * 100), -2e6, 2e6), true)
  v.setInt16(16, short(w.vx * 100), true); v.setInt16(18, short(w.vz * 100), true); v.setInt16(20, short(round(w.look) * TURN), true)
  v.setInt8(22, tiny(w.pitch * STEEP)); v.setInt8(23, tiny(w.roll * STEEP)); v.setInt8(24, tiny(w.bar * STEEP)); v.setUint8(25, w.does ?? 0); v.setUint16(26, w.time & 65535, true); return b
}
/** Whatever the bytes are, the numbers are ones that can be drawn. null: too short, or something that this page does not know. */
export function read(v: DataView, at = 0): Where | null {
  if (at < 0 || at + SIZE > v.byteLength) return null
  const first = v.getUint8(at), what = WHATS[first & 7], does = v.getUint8(at + 25); if (!what) return null
  return {
    what, grounded: !!(first & 8), lights: !!(first & 16), brakes: !!(first & 32), away: !!(first & 64), lies: !!(first & 128), /* a newer page may know more of them */ does: does <= GESTURES.length ? does : 0, deep: v.getUint8(at + 1) / 100, heading: v.getInt16(at + 2, true) / TURN, x: v.getUint32(at + 4, true) / FINE, y: v.getUint32(at + 8, true) / FINE, high: clamp(v.getInt32(at + 12, true) / 100, -12000, 20000),
    vx: v.getInt16(at + 16, true) / 100, vz: v.getInt16(at + 18, true) / 100, look: v.getInt16(at + 20, true) / TURN, pitch: v.getInt8(at + 22) / STEEP, roll: v.getInt8(at + 23) / STEEP, bar: v.getInt8(at + 24) / STEEP, time: v.getUint16(at + 26, true),
  }
}
/** A packet of the server: for each person one byte that says who, and then where. */
export function readAll(b: ArrayBuffer): { id: number; where: Where }[] {
  const v = new DataView(b), out: { id: number; where: Where }[] = []
  for (let at = 0; at + 1 + SIZE <= v.byteLength; at += 1 + SIZE) { const where = read(v, at + 1); if (where) out.push({ id: v.getUint8(at), where }) }
  return out
}

const LETTERS = '0123456789abcdefghjkmnpqrstvwxyz'
/** The name of a new room. It is also its key, so it comes from true chance: nobody can guess it. */
export const newRoom = (): string => [...crypto.getRandomValues(new Uint8Array(16))].map((n) => LETTERS[n & 31]).join('')
/** Everything behind the # stays in the browser: neither the place nor the room is in an address that a server sees. */
export const hashFor = (p: Place, room: string): string => `#at=${p.lat.toFixed(5)},${p.lon.toFixed(5)}&with=${room}`
export const roomFrom = (hash: string): string | null => /[#&]with=([0-9a-hjkmnp-tv-z]{16})(?:&|$)/.exec(hash)?.[1] ?? null
/** The address in a link for friends. `localhost` means another computer for each of them, so the address in the network at home stands there when the server has one. Anything but such an address is not taken. */
export const linkFrom = (origin: string, wifi: unknown): string => (onlyHere(new URL(origin).hostname) && typeof wifi === 'string' && /^http:\/\/\d+\.\d+\.\d+\.\d+:\d+$/.test(wifi) ? wifi : origin)
/** An address that means "this computer" helps nobody else. */
export const onlyHere = (host: string): boolean => /^(localhost|127\.\d+\.\d+\.\d+|\[?::1\]?)$/.test(host)
