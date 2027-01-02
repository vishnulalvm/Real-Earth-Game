/** What the visitor hears of the world around: it looks where animals, vehicles and houses are, and tells the sound. */
import { Vector3, type PerspectiveCamera } from 'three'
import type { Animals } from '../animals/animals'
import type { Caller } from '../assets/creatures'
import type { Animal, Passing, Sound } from '../sound/sound'
import { size, voiceFor, voiceOf, type Voice } from '../sound/voices'
import type { Ground, Piece } from '../world/parts'
import type { Place } from '../world/geo'
import { sunHigh } from './hour'

/** Houses so near belong to what one hears, in metres, and so many are a village. */
const NEAR = 170, VILLAGE = 14
const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
/** 1 in the first hours of the day, when cocks and birds are busy, and 0 in the evening, although the sun is just as low then. */
export function morningAt(here: Place, at: number): number { const y = sunHigh(here, at); return sunHigh(here, at + 900_000) > y ? smooth(-0.16, -0.03, y) * smooth(0.62, 0.3, y) : 0 }

interface Walks { grounded: boolean; up: number; deep: number; lies: boolean; on: string }
export function createHearing({ sound, camera, ground, animals, made }: {
  sound: Sound; camera: PerspectiveCamera; ground: Ground; animals: Pick<Animals, 'targets' | 'calls'>
  /** Those that somebody made. */ made: { callers: () => readonly Caller[]; calls: (key: string, seconds: number) => void }
}) {
  const ahead = new Vector3(), list: Animal[] = [], pool: Animal[] = [], centres = new WeakMap<object, Float32Array>(), voices = new Map<string, Voice | null>()
  let homes = 0, asked = 0, drove: object | null = null, lit = false, fell = 0, wasUp = true, wasDeep = 0, wasLow = false, began = false, called = ''
  const row = (key: string, voice: Voice | null): Animal => { const a = (pool[list.length] ??= { key, voice, x: 0, y: 0, z: 0, speed: 0, high: 0, pitch: 1, legs: 4, runs: false }); a.key = key; a.voice = voice; list.push(a); return a }
  /** The middle of each house of a square, in shares of it. Looked up once for each square. */
  function middles(p: Piece): Float32Array {
    let c = centres.get(p.pack); if (c) return c; const all = p.pack.houses(); c = new Float32Array(all.length * 2)
    all.forEach((h, n) => { const r = h.rings[0]; let x = 0, z = 0; if (!r || r.length < 2) return void c!.fill(9, n * 2, n * 2 + 2); for (let i = 0; i < r.length; i += 2) { x += r[i]!; z += r[i + 1]! } c![n * 2] = (x * 2) / r.length; c![n * 2 + 1] = (z * 2) / r.length }); centres.set(p.pack, c); return c
  }
  return {
    /** Who called last, and how far away: for the numbers. */
    get called() { return called },
    /** How much of a village is around, 0..1. It looks every four seconds. */
    homes(x: number, z: number, now: number): number {
      if (now < asked) return homes; asked = now + 4; const side = ground.frame.side; let n = 0
      for (const p of ground.pieces()) { if (x < p.x - NEAR || z < p.z - NEAR || x > p.x + side + NEAR || z > p.z + side + NEAR) continue; const c = middles(p); for (let i = 0; i < c.length; i += 2) if (Math.hypot(p.x + c[i]! * side - x, p.z + c[i + 1]! * side - z) < NEAR) n++ }
      return (homes = Math.min(1, n / VILLAGE))
    },
    /** In every frame. `hard`: one stands on a road. */
    update(cars: readonly Passing[], hard: boolean): void {
      camera.getWorldDirection(ahead); sound.ear(camera.position, Math.atan2(ahead.x, -ahead.z)); list.length = 0
      for (const t of animals.targets()) { if (t.down) continue; const a = row(t.key, voiceOf(t.kind)); a.x = t.x; a.y = t.y; a.z = t.z; a.speed = t.speed; a.high = t.tall; a.pitch = 1; a.legs = 4; a.runs = t.runs }
      for (const c of made.callers()) { const key = `${c.thing}:${c.name}`; let v = voices.get(key); if (v === undefined) voices.set(key, (v = voiceFor(c.name, c.life))); const a = row(c.key, v); a.x = c.x; a.y = c.y; a.z = c.z; a.speed = c.speed; a.high = c.life.high; a.pitch = v ? size(v, c.life.high) : 1; a.legs = c.flies ? 0 : Math.min(c.life.legs, 4); a.runs = c.runs }
      const said = sound.animals(list, hard); if (said) { animals.calls(said.key, said.seconds); made.calls(said.key, said.seconds); const a = list.find((o) => o.key === said.key); if (a) called = `${a.key}, ${Math.hypot(a.x - camera.position.x, a.y - camera.position.y, a.z - camera.position.z).toFixed(0)} m` } sound.traffic(cars)
    },
    /** What the visitor drives, and whether its lamps are on. */
    lamps(on: object | null, now: boolean): void { if (on && on === drove && now !== lit) sound.does('lamp'); drove = on; lit = now },
    /** What the visitor's own body does, while walking. null: one drives, or nobody is there yet. */
    moves(w: Walks | null, step: 'tar' | 'earth' | 'grass' | 'water' | 'wood'): void {
      if (!w) { began = false; return } if (!began) { began = true; wasUp = w.grounded; wasDeep = w.deep; wasLow = w.lies; fell = 0; return }
      if (!w.grounded) { if (wasUp && w.up > 0.5) sound.does('jump'); fell = Math.min(fell, w.up) }
      // A small step down is no landing.
      else if (!wasUp) { if (fell < -2) { if (w.deep > 0.3) sound.does('splash', Math.min(1, -fell / 9)); else sound.does('land', Math.min(1, (-fell - 2) / 8), step) } fell = 0 }
      if (w.grounded && w.deep > 0.35 && wasDeep <= 0.35) sound.does('splash', 0.15); if (w.lies !== wasLow) sound.does('lie', 0.5, step); wasUp = w.grounded; wasDeep = w.deep; wasLow = w.lies
    },
  }
}
