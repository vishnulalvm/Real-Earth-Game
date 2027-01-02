/** What of the visitor's things can be ridden, in which colour, and where one sits on a 3D file. */
import { Box3, Raycaster, Vector3, type Mesh, type Object3D } from 'three'
import type { BikeKind } from '../person/bike-feel'
import { inwards } from './base'
import type { Life } from './life'

/** As what it is ridden or driven. What its file says counts first, then what the visitor said it is. Things from before that question go by their name. A car without `life` only stands there. */
export function rideOf(what: unknown, name: string, life: Life | null = null): BikeKind | null {
  if (life) return life.is === 'drive' ? life.kind : null
  if (what === 'motorbike' || what === 'bicycle' || what === 'bus') return what; if (typeof what === 'string') return null
  return /bicycle|\bcycle\b/i.test(name) ? 'bicycle' : /bike|scooter|scooty|moped|bullet/i.test(name) ? 'motorbike' : null
}

const small = (ride: BikeKind) => ride === 'bicycle' || ride === 'motorbike'
/** From how near one gets on. Into a car or a bus from nearer than where a friend who drives it offers a seat, so the seat goes first. A boat lies in the water, where one cannot walk. */
export const getOn = (ride: BikeKind): number => (small(ride) ? 4.2 : ride === 'boat' ? 6 : 2.8)
/** Metres from who stands at x, z (from the middle of the thing) to what can be ridden. What is large is long, so there it is the way to its side. `long`, `wide`: its whole size. */
export function farFrom(ride: BikeKind, x: number, z: number, turn: number, long: number, wide = ride === 'auto' ? 1.3 : ride === 'car' ? 1.7 : 2.5): number { if (small(ride)) return Math.hypot(x, z); const p = inwards(x, z, turn); return Math.hypot(Math.max(Math.abs(p.x) - wide / 2, 0), Math.max(Math.abs(p.z) - long / 2, 0)) }

/** The colour that a thing has, from its cut-out in RGBA: the strongest one near the middle counts most. What is left of a wall or a street around it is pale, so it hardly counts. */
export function mainColour(rgba: Uint8ClampedArray, w: number, h: number): string {
  const bins = Array.from({ length: 24 }, () => [0, 0, 0, 0]); let seen = 0, strong = 0; const greys: number[] = []
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4; if (rgba[i + 3] < 128) continue; const r = rgba[i] / 255, g = rgba[i + 1] / 255, b = rgba[i + 2] / 255, hi = Math.max(r, g, b), lo = Math.min(r, g, b), s = hi ? (hi - lo) / hi : 0, near = Math.exp(-(((x / w - 0.5) / 0.32) ** 2) - ((y / h - 0.42) / 0.3) ** 2); seen += near; greys.push(hi)
    if (s < 0.3 || hi < 0.14) continue; const d = hi - lo, hue = (hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4) / 6, k = s ** 3 * Math.sqrt(hi) * near, bin = bins[Math.floor(hue * 24) % 24]; bin[0] += r * k; bin[1] += g * k; bin[2] += b * k; bin[3] += k; strong += k
  }
  const hex = (c: number[]) => `#${c.map((v) => Math.round(Math.min(Math.max(v, 0), 1) * 255).toString(16).padStart(2, '0')).join('')}`
  // Nothing with a colour: a black, grey or white one.
  if (!seen || strong < seen * 0.035) { const m = greys.sort((a, b) => a - b)[Math.floor(greys.length * 0.4)] ?? 0.1, v = m < 0.35 ? 0.1 : m < 0.7 ? 0.5 : 0.88; return hex([v, v, v * 1.02]) }
  // Two neighbours belong together: red lies on both ends of the circle.
  let best = 0, most = -1; bins.forEach((b, i) => { const sum = b[3] + bins[(i + 1) % 24][3]; if (sum > most) { most = sum; best = i } }); const a = bins[best], b = bins[(best + 1) % 24]; return hex([0, 1, 2].map((i) => (a[i] + b[i]) / (a[3] + b[3])))
}

/** A 3D file that stands on the ground, true to size, with its middle at zero: which way it looks (radians, 0 = -z, clockwise), and how high one sits. Nobody writes that into such files, so it is a guess: the handlebar is the highest part, and it is in front. */
export function seatOf(thing: Object3D): { front: number; seat: number } {
  thing.updateMatrixWorld(true); const box = new Box3().setFromObject(thing), size = box.getSize(new Vector3()), along = size.x > size.z, long = along ? size.x : size.z, v = new Vector3(); let sum = 0, n = 0
  thing.traverse((o) => { const m = o as Mesh, p = m.isMesh ? m.geometry.getAttribute('position') : null; if (!p) return; const step = Math.max(1, Math.floor(p.count / 20_000)); for (let i = 0; i < p.count; i += step) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); if (v.y > box.max.y - size.y * 0.12) { sum += along ? v.x : v.z; n++ } } })
  const mean = n ? sum / n : 0, sign = Math.abs(mean) < long * 0.03 ? -1 : Math.sign(mean), front = along ? (sign > 0 ? Math.PI / 2 : -Math.PI / 2) : sign > 0 ? Math.PI : 0
  // From above, a little behind the middle.
  const back = -sign * long * 0.1, hit = new Raycaster(new Vector3(along ? back : 0, box.max.y + 1, along ? 0 : back), new Vector3(0, -1, 0)).intersectObject(thing, true)[0]; return { front, seat: Math.min(Math.max(hit ? hit.point.y : size.y * 0.7, 0.45), 1.3) }
}
