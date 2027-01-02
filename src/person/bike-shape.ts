/**
 * The shapes of the motorbike, the bicycle, the bus, and a plain car, auto, van, truck, boat, helicopter, balloon and motor glider in any size, made in code. They look to the north (-z), x is their right side, y = 0 is the ground, zero is the middle between the axles.
 * What turns with the handlebar and what rolls are geometries of their own. Paint has the lamp number `PAINTED`: its colour comes from the photo of the visitor.
 */
import { BufferAttribute, BufferGeometry, Matrix4, SphereGeometry, TorusGeometry, CylinderGeometry } from 'three'
import type { DriveLife } from '../assets/life'
import { CRANK, FEEL, HEAD, helmOf, measures, type BikeKind } from './bike-feel'
import { AMBER, DIAL, Heap, IRON, LAMP, LENS, RED, RUBBER, STEEL, V, box, pipe, round, type Skin } from './jeep-shape'

export const PAINTED = 7
const PAINT: Skin = { colour: '#ffffff', rough: 0.28, metal: 0 }, LEATHER: Skin = { colour: '#17171a', rough: 0.62, metal: 0 }, CHROME: Skin = { colour: '#d3d5d6', rough: 0.16, metal: 0.6 }, CASE: Skin = { colour: '#8f9190', rough: 0.4, metal: 0.45 }
/** A mudguard: a bent strip around a wheel, from the angle a to the angle b. 0 = to the back, a quarter turn = up. */
const guard = (r: number, wide: number, a: number, b: number, z: number, y: number) => new TorusGeometry(r, 0.011, 6, 26, b - a).rotateZ(a).rotateY(-Math.PI / 2).scale(wide / 0.022, 1, 1).translate(0, y, z)
/** From the place on the bike to the place on the turned head of the fork. */
export const headMatrix = (kind: 'motorbike' | 'bicycle') => new Matrix4().makeRotationX(HEAD[kind].rake).setPosition(0, HEAD[kind].y, HEAD[kind].z)

/** `front`: what turns with the handlebar, or the steering wheel, which lies flat around zero. `of`: the measures for which it was made; then `wheel` is one wheel around zero and not a whole axle. */
export interface BikeShapes { body: BufferGeometry; front: BufferGeometry; wheel: BufferGeometry; crank: BufferGeometry | null; of: DriveLife | null }
/** `drive`: how large it has to be. null: as large as a plain one of its kind. */
export function bikeShapes(kind: BikeKind, drive: DriveLife | null = null): BikeShapes { const d = measures(kind, drive); return d ? (d.air ? air(d) : kind === 'boat' ? boat(d) : car(d)) : kind === 'motorbike' ? motorbike() : kind === 'bus' ? bus() : bicycle() }

function wheel(r: number, tyre: number, spokes: number, hub: number): BufferGeometry {
  const h = new Heap(), rim = r - tyre * 2 + 0.004; h.add(new TorusGeometry(r - tyre, tyre, 10, 40).rotateY(Math.PI / 2), RUBBER).add(new TorusGeometry(rim, tyre * 0.42, 6, 40).rotateY(Math.PI / 2).scale(1.7, 1, 1), CHROME).add(round(hub * 0.55, hub * 2.4, 0, 0, 0, 'x', 14), CASE).both((s) => round(hub, 0.012, s * hub * 0.95, 0, 0, 'x', 16), CASE)
  for (let i = 0; i < spokes; i++) { const a = (i / spokes) * Math.PI * 2, side = i % 2 ? 1 : -1; h.add(new CylinderGeometry(0.0021, 0.0021, rim - hub * 0.7, 4).rotateZ(side * Math.atan(hub / rim) * 0.9).translate(side * hub * 0.45, (rim + hub * 0.7) / 2, 0).applyMatrix4(new Matrix4().makeRotationX(a)), STEEL) }
  return h.done()
}

function motorbike(): BikeShapes {
  const { base, wheel: R } = FEEL.motorbike, B = base / 2, h = new Heap(), f = new Heap()
  // Frame and engine.
  h.add(pipe([V(0, 0.9, -0.4), V(0, 0.74, -0.05), V(0, 0.71, 0.3), V(0, 0.77, 0.72)], 0.02, 0.1), IRON).add(pipe([V(0, 0.84, -0.41), V(0, 0.38, -0.3), V(0, 0.25, -0.1), V(0, 0.25, 0.22), V(0, 0.7, 0.3)], 0.021, 0.1), IRON).both((s) => pipe([V(s * 0.1, 0.72, 0.25), V(s * 0.12, 0.76, 0.76)], 0.013), IRON)
  h.add(box(0.24, 0.25, 0.42, 0, 0.385, 0.02, 0.07), CASE).both((s) => round(0.095, 0.05, s * 0.125, 0.385, -0.05, 'x', 26), CHROME).both((s) => round(0.07, 0.05, s * 0.125, 0.39, 0.13, 'x', 22), CASE); for (let i = 0; i < 8; i++) h.add(box(0.2 - Math.abs(i - 5) * 0.006, 0.011, 0.2, 0, 0.525 + i * 0.023, -0.09 - i * 0.004, 0.005, -0.12), CASE)
  h.add(box(0.13, 0.21, 0.13, 0, 0.6, -0.1, 0.03, -0.12), IRON).add(box(0.17, 0.05, 0.17, 0, 0.72, -0.12, 0.02, -0.12), CASE).add(round(0.045, 0.1, 0.03, 0.62, 0.09, 'z', 14), IRON)
  // Tank, side covers, tail.
  const tank = new SphereGeometry(1, 34, 22), t = tank.getAttribute('position'); for (let i = 0; i < t.count; i++) { const z = t.getZ(i), y = t.getY(i), k = 1 - 0.42 * Math.max(z, 0) ** 1.4; t.setXYZ(i, t.getX(i) * 0.148 * k * (y < -0.25 ? 0.9 : 1), Math.max(y, -0.5) * 0.135 * (1 - 0.25 * Math.max(z, 0)), z * 0.31) }
  tank.computeVertexNormals(); h.add(tank.translate(0, 0.875, -0.13), PAINT, PAINTED).add(round(0.026, 0.02, 0, 1.012, -0.17, 'y', 16), CHROME).both((s) => box(0.012, 0.045, 0.16, s * 0.142, 0.88, -0.17, 0.006), CHROME)
  h.both((s) => box(0.05, 0.17, 0.25, s * 0.105, 0.605, 0.27, 0.024), PAINT, PAINTED).add(guard(R + 0.055, 0.15, 0.12, 2.3, B, R), PAINT, PAINTED)
  h.add(box(0.27, 0.085, 0.44, 0, 0.81, 0.28, 0.04), LEATHER).add(box(0.23, 0.075, 0.32, 0, 0.85, 0.58, 0.036), LEATHER).both((s) => pipe([V(s * 0.13, 0.8, 0.42), V(s * 0.145, 0.86, 0.62), V(s * 0.1, 0.89, 0.82), V(0, 0.89, 0.83)], 0.009, 0.05, 6), CHROME)
  // The wheel at the back, exhaust, pegs, stand.
  h.both((s) => pipe([V(s * 0.105, 0.34, 0.2), V(s * 0.105, R, B)], 0.018), IRON).both((s) => pipe([V(s * 0.125, R + 0.03, B - 0.05), V(s * 0.125, 0.75, 0.5)], 0.013), CHROME).both((s) => pipe([V(s * 0.125, 0.46, 0.6), V(s * 0.125, 0.68, 0.527)], 0.027, 0, 12), LEATHER)
  h.add(pipe([V(0.05, 0.56, -0.18), V(0.09, 0.5, -0.27), V(0.13, 0.28, -0.2), V(0.15, 0.25, 0.0), V(0.17, 0.27, 0.36)], 0.02, 0.09, 10), CHROME).add(new CylinderGeometry(0.046, 0.036, 0.52, 20).rotateX(Math.PI / 2 - 0.05).translate(0.175, 0.29, 0.62), CHROME).add(box(0.02, 0.07, 0.42, -0.125, 0.37, 0.42, 0.01), LEATHER)
  h.add(round(0.013, 0.5, 0, 0.335, 0.03, 'x', 10), IRON).both((s) => round(0.02, 0.1, s * 0.215, 0.335, 0.03, 'x', 10), RUBBER).add(pipe([V(-0.1, 0.3, 0.12), V(-0.15, 0.13, 0.26)], 0.01), IRON)
  // Pegs for who rides along.
  h.both((s) => pipe([V(s * 0.11, 0.34, 0.27), V(s * 0.125, 0.415, 0.42), V(s * 0.16, 0.42, 0.43)], 0.009, 0.03, 6), IRON).both((s) => round(0.017, 0.085, s * 0.2, 0.42, 0.43, 'x', 10), RUBBER)
  h.add(box(0.12, 0.07, 0.05, 0, 0.77, 0.9, 0.02), RED, LAMP.brake).add(box(0.13, 0.09, 0.04, 0, 0.77, 0.875, 0.015), LEATHER).both((s) => round(0.022, 0.04, s * 0.14, 0.76, 0.86, 'z', 12), AMBER, LAMP.blink).add(box(0.2, 0.1, 0.008, 0, 0.645, 0.93, 0.003, -0.2), { ...DIAL, rough: 0.5 })
  // What turns with the handlebar.
  f.both((s) => pipe([V(s * 0.095, R, -B), V(s * 0.095, 0.95, -0.397)], 0.018, 0, 12), CHROME).both((s) => pipe([V(s * 0.095, R - 0.02, -B - 0.008), V(s * 0.095, 0.58, -0.567)], 0.027, 0, 12), CASE).both((s) => pipe([V(s * 0.095, 0.7, -0.512), V(s * 0.095, 0.84, -0.447)], 0.029, 0, 12), LEATHER).add(box(0.25, 0.03, 0.07, 0, 0.94, -0.4, 0.012, 0.43), CASE).add(box(0.25, 0.03, 0.07, 0, 0.77, -0.478, 0.012, 0.43), CASE).add(round(0.012, 0.2, 0, R, -B, 'x', 10), CASE)
  f.add(guard(R + 0.045, 0.125, 0.75, 2.75, -B, R), PAINT, PAINTED).add(new SphereGeometry(0.095, 24, 14).scale(1, 1, 0.95).translate(0, 0.865, -0.52), LEATHER).add(new TorusGeometry(0.088, 0.011, 8, 30).translate(0, 0.865, -0.572), CHROME).add(new SphereGeometry(0.086, 22, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.38, 1).rotateX(-Math.PI / 2).translate(0, 0.865, -0.572), LENS, LAMP.head)
  f.both((s) => round(0.021, 0.04, s * 0.15, 0.83, -0.5, 'z', 12), AMBER, LAMP.blink).add(round(0.042, 0.05, 0, 0.995, -0.45, 'y', 22), LEATHER).add(round(0.036, 0.004, 0, 1.022, -0.45, 'y', 22), DIAL, LAMP.dial)
  f.add(pipe([V(-0.39, 1.04, -0.255), V(-0.26, 1.05, -0.32), V(-0.1, 0.965, -0.395), V(0.1, 0.965, -0.395), V(0.26, 1.05, -0.32), V(0.39, 1.04, -0.255)], 0.011, 0.06, 10), CHROME).both((s) => pipe([V(s * 0.285, 1.049, -0.31), V(s * 0.395, 1.04, -0.252)], 0.018, 0, 12), RUBBER).both((s) => pipe([V(s * 0.27, 1.05, -0.335), V(s * 0.38, 1.045, -0.31)], 0.006, 0, 6), CHROME)
  f.both((s) => pipe([V(s * 0.24, 1.045, -0.32), V(s * 0.27, 1.17, -0.335), V(s * 0.31, 1.22, -0.33)], 0.006, 0.04, 6), CHROME).both((s) => round(0.055, 0.02, s * 0.33, 1.235, -0.33, 'z', 22), LEATHER).both((s) => round(0.048, 0.004, s * 0.33, 1.235, -0.318, 'z', 22), CHROME)
  return { body: h.done(), front: f.done().applyMatrix4(headMatrix('motorbike').invert()), wheel: wheel(R, 0.045, 28, 0.062), crank: null, of: null }
}

/** A steering wheel, or a handlebar, flat around zero. It is laid back where it stands. */
function helm({ helm: [, , , , round_], bars }: Pick<DriveLife, 'helm' | 'bars'>): BufferGeometry {
  const f = new Heap(), R = round_; if (bars) return f.add(pipe([V(-R, 0, 0.04), V(-R * 0.55, 0.01, -0.02), V(R * 0.55, 0.01, -0.02), V(R, 0, 0.04)], 0.013, 0.06), IRON).both((s) => pipe([V(s * (R - 0.12), 0, 0.02), V(s * R, 0, 0.04)], 0.019, 0, 10), RUBBER).add(round(0.03, 0.5, 0, -0.25, 0, 'y', 12), LEATHER).add(round(0.05, 0.03, 0, 0.01, 0, 'y', 14), LEATHER).done()
  return f.add(new TorusGeometry(R, 0.015, 8, 32).rotateX(Math.PI / 2), LEATHER).add(box(R * 2, 0.012, 0.035, 0, 0, 0, 0.005), LEATHER).add(box(0.035, 0.012, R, 0, 0, R / 2, 0.005), LEATHER).add(round(0.05, 0.03, 0, 0, 0, 'y', 14), LEATHER).add(round(0.022, 0.6, 0, -0.3, 0, 'y', 10), LEATHER).done()
}

/** A plain bus in the red and cream of Kerala: so others see who drives one. Both wheels of an axle are one shape. */
function bus(): BikeShapes {
  const { base, wheel: R, box: size } = FEEL.bus, B = base / 2, h = new Heap(), w = new Heap(), a = -size!.front + 0.04, b = size!.back - 0.1, long = b - a, mid = (a + b) / 2, S = 1.225
  const CREAM: Skin = { colour: '#e6d08c', rough: 0.35, metal: 0 }, CRIMSON: Skin = { colour: '#8e1a24', rough: 0.35, metal: 0 }, SEAT: Skin = { colour: '#2f4c74', rough: 0.9, metal: 0 }, FLOOR: Skin = { colour: '#4c5052', rough: 0.9, metal: 0 }
  // Under the windows, with room for the wheels.
  for (const [from, to] of [[a, -B - 0.62], [-B + 0.62, B - 0.62], [B + 0.62, b]]) h.both((s) => box(0.05, 0.68, to - from, s * S, 0.76, (from + to) / 2, 0.01), CRIMSON)
  h.both((s) => box(0.05, 0.8, long, s * S, 1.48, mid, 0.01), CREAM).both((s) => box(0.02, 0.15, long - 0.3, s * 1.245, 1.35, mid, 0.005), CRIMSON).both((s) => box(0.02, 0.15, long - 0.3, s * 1.245, 1.72, mid, 0.005), CRIMSON).add(box(2.4, 0.12, long, 0, 1.04, mid, 0.01), FLOOR).add(box(1.1, 0.4, long - 0.4, 0, 0.8, mid, 0.02), IRON)
  // Posts, roof, front and back.
  for (let i = 0; i <= 15; i++) h.both((s) => box(0.05, 0.78, 0.07, s * S, 2.25, a + 0.06 + (i / 15) * (long - 0.12), 0.008), CREAM)
  h.both((s) => box(0.05, 0.24, long, s * S, 2.72, mid, 0.01), CREAM).add(box(2.5, 0.36, long + 0.04, 0, 2.97, mid, 0.17), CREAM).both((s) => box(0.02, 0.1, long - 0.3, s * 1.245, 2.72, mid, 0.005), CRIMSON)
  for (const [z, s] of [[a, -1], [b, 1]]) h.add(box(2.46, 0.34, 0.07, 0, 2.75, z, 0.02), CREAM).both((i) => box(s > 0 ? 0.56 : 0.09, 1.02, 0.07, i * (s > 0 ? 0.95 : 1.185), 2.14, z, 0.02), CREAM).add(box(2.48, 0.7, 0.08, 0, 0.76, z, 0.03), CRIMSON).add(box(2.48, 0.56, 0.08, 0, 1.36, z, 0.03), CREAM).add(box(2.44, 0.14, 0.02, 0, 1.4, z + s * 0.045, 0.005), CRIMSON).add(box(2.6, 0.26, 0.12, 0, 0.47, z, 0.04), CRIMSON).add(box(0.5, 0.13, 0.02, 0, 0.5, z + s * 0.07, 0.004), { ...DIAL, colour: '#e0a91c', rough: 0.5 })
  h.add(box(1.2, 0.55, 0.03, 0, 0.98, a - 0.045, 0.02), IRON).add(box(1.7, 0.24, 0.02, 0, 2.75, a - 0.045, 0.004), { ...DIAL, colour: '#f1f1ec', rough: 0.5 }); for (const x of [0.79, 1.02]) h.both((s) => round(0.09, 0.04, s * x, 0.81, a - 0.05, 'z', 18), LENS, LAMP.head)
  h.both((s) => box(0.16, 0.15, 0.03, s * 0.95, 0.8, b + 0.045, 0.01), RED, LAMP.brake).both((s) => box(0.1, 0.15, 0.03, s * 1.1, 0.8, b + 0.045, 0.01), AMBER, LAMP.blink).both((s) => pipe([V(s * 1.2, 2.7, a), V(s * 1.42, 2.7, a - 0.14), V(s * 1.44, 2.3, a - 0.14)], 0.014, 0.05, 6), IRON).both((s) => box(0.2, 0.36, 0.05, s * 1.42, 2.4, a - 0.15, 0.02), LEATHER)
  // Benches, two places at the left and three at the right, and the seat of the driver.
  for (let i = 0; i < 12; i++) { const z = -2.86 + i * 0.74; for (const [x, wide] of z > -2.5 && z < -1 ? [[0.6, 1.18]] : [[0.6, 1.18], [-0.8, 0.78]]) h.add(box(wide, 0.12, 0.42, x, 1.52, z, 0.03), SEAT).add(box(wide, 0.64, 0.08, x, 1.88, z + 0.25, 0.03, 0.15), SEAT) }
  h.add(box(0.5, 0.14, 0.46, 0.77, 1.53, -3.55, 0.04), SEAT).add(box(0.5, 0.62, 0.09, 0.77, 1.9, -3.3, 0.04), SEAT).add(box(0.78, 0.12, 0.42, -0.8, 1.52, -3.53, 0.03), SEAT).add(box(0.78, 0.64, 0.08, -0.8, 1.88, -3.28, 0.03, 0.15), SEAT).add(box(2.2, 0.5, 0.24, 0, 1.35, a + 0.2, 0.05), LEATHER)
  w.both((s) => round(R, 0.27, s * 1.075, 0, 0, 'x', 30), RUBBER).both((s) => round(R * 0.62, 0.28, s * 1.078, 0, 0, 'x', 24), CASE).both((s) => round(0.09, 0.32, s * 1.085, 0, 0, 'x', 12), IRON); for (let i = 0; i < 8; i++) w.both((s) => box(0.3, 0.035, 0.035, s * 1.078, Math.cos((i / 4) * Math.PI) * 0.16, Math.sin((i / 4) * Math.PI) * 0.16, 0.01), STEEL)
  return { body: h.done(), front: helm(helmOf('bus', null)!), wheel: w.done(), crank: null, of: null }
}

const SEAT: Skin = { colour: '#3a3f45', rough: 0.9, metal: 0 }, FLOOR: Skin = { colour: '#4c5052', rough: 0.9, metal: 0 }, CREAM: Skin = { colour: '#e9e2cc', rough: 0.4, metal: 0 }, WOOD: Skin = { colour: '#8a6238', rough: 0.85, metal: 0 }
/** A wheel of a car around zero, its outside to the right. */
function tyre(R: number, wide: number): BufferGeometry {
  const w = new Heap(); w.add(round(R, wide, 0, 0, 0, 'x', 28), RUBBER).add(round(R * 0.64, 0.02, wide / 2, 0, 0, 'x', 24), CASE).add(round(R * 0.17, 0.04, wide / 2, 0, 0, 'x', 12), IRON); for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; w.add(round(R * 0.1, 0.03, wide / 2, Math.cos(a) * R * 0.4, Math.sin(a) * R * 0.4, 'x', 10), IRON) } return w.done()
}
const chair = (h: Heap, x: number, y: number, z: number, wide: number, turn = 0) => h.add(box(wide, 0.13, 0.46, 0, y - 0.155, -0.02, 0.04).rotateY(-turn).translate(x, 0, z), SEAT).add(box(wide, 0.56, 0.1, 0, y + 0.15, 0.2, 0.04, 0.12).rotateY(-turn).translate(x, 0, z), SEAT)

/** A car, an auto, a van, a truck or a bus from its measures: a body with room for the wheels, open windows between posts, seats where the people sit. The paint has the colour of who drives. */
function car(d: DriveLife): BikeShapes {
  const { kind, floor, half, seats } = d, { wide: W, front, back, high: H } = d.box, R = d.wheel || 0.3, B = d.base / 2, h = new Heap(), a = -front + 0.05, b = back - 0.05, S = W - 0.03, auto = kind === 'auto', truck = kind === 'truck', low = Math.max(R * 0.7, 0.16), sill = Math.min(Math.max(d.seat[1] + 0.32, 2 * R + 0.14), H - 0.5)
  // Where the cabin begins and ends. Before it a car has its motor, behind it a boot; a truck carries a box there.
  const nose = Math.max(d.helm[2] - (kind === 'car' ? 0.62 : 0.5), a + 0.05), last = Math.max(d.seat[2], ...seats.map((s) => s[2])), tail = truck ? Math.min(d.seat[2] + 0.62, b) : kind === 'car' ? Math.min(last + 0.72, b) : b, arch = R + 0.09, top = 2 * R + 0.07
  // The sides under the windows: whole over the wheels, and in pieces between them. An auto is open there.
  const ends = [a, -B - arch, -B + arch, B - arch, B + arch, truck ? Math.max(tail, B + arch) : b]
  for (const i of auto ? [4] : [0, 2, 4]) if (ends[i + 1] - ends[i] > 0.04 && (!truck || ends[i] < tail)) { const to = truck ? Math.min(ends[i + 1], Math.max(tail, ends[i] + 0.05)) : ends[i + 1]; h.both((s) => box(0.05, top - low + 0.02, to - ends[i], s * S, (top + low) / 2, (ends[i] + to) / 2, 0.015), PAINT, PAINTED) }
  if (!auto) h.both((s) => box(0.05, sill - top, tail - a, s * S, (sill + top) / 2, (tail + a) / 2, 0.02), PAINT, PAINTED).both((s) => box(0.02, 0.035, tail - a - 0.1, s * (S + 0.03), sill - 0.1, (tail + a) / 2, 0.008), CHROME)
  /* A low floor lies between the wheels. */ h.add(box(2 * (floor > 2 * R ? S : Math.min(half - R * 0.3 - 0.03, S)), 0.07, b - a - 0.06, 0, floor - 0.035, (a + b) / 2, 0.01), FLOOR).add(box(W, 0.12, b - a - 0.2, 0, Math.max(floor - 0.12, low), (a + b) / 2, 0.02), IRON)
  // Its front and its back, with bumpers and lamps.
  const fw = auto ? 0.5 : S, face = auto ? Math.min(d.helm[1] - 0.02, H - 0.5) : sill, /* under the front of an auto one sees its wheel */ foot = auto ? 2 * R - 0.02 : low; h.add(box(2 * fw, face - foot, 0.09, 0, (face + foot) / 2, a + 0.02, 0.04), PAINT, PAINTED).add(box(2 * S, (truck ? floor + 0.1 : sill) - low, 0.07, 0, ((truck ? floor + 0.1 : sill) + low) / 2, b - 0.02, 0.03), truck ? IRON : PAINT, truck ? 0 : PAINTED)
  const lampY = Math.min(low + (face - low) * 0.55, 1.05); for (const [z, s] of [[a, -1], [b, 1]] as const) h.add(box(2 * (s < 0 ? fw : S) + 0.06, 0.15, 0.1, 0, (s < 0 ? foot : low) + 0.1, z, 0.04), auto ? PAINT : LEATHER, auto ? PAINTED : 0).add(box(0.42, 0.11, 0.02, 0, (s < 0 ? foot : low) + 0.24, z + s * 0.055, 0.004), { ...DIAL, rough: 0.5 })
  if (auto) h.add(round(0.085, 0.05, 0, lampY + 0.04, a - 0.04, 'z', 20), LENS, LAMP.head).add(box(0.46, 0.3, 0.44, 0, top + 0.06, -B, 0.1), PAINT, PAINTED)
  else h.both((s) => round(Math.min(0.1, S * 0.12), 0.05, s * S * 0.76, lampY, a - 0.035, 'z', 20), LENS, LAMP.head).both((s) => round(0.04, 0.05, s * S * 0.93, lampY, a - 0.03, 'z', 12), AMBER, LAMP.blink).add(box(S * 0.95, Math.min((face - low) * 0.34, 0.5), 0.03, 0, lampY, a - 0.035, 0.02), IRON)
  h.both((s) => box(0.13, 0.13, 0.03, s * S * 0.8, truck ? floor - 0.1 : lampY + 0.03, b + 0.03, 0.01), RED, LAMP.brake).both((s) => box(0.07, 0.13, 0.03, s * S * 0.93, truck ? floor - 0.1 : lampY + 0.03, b + 0.03, 0.01), AMBER, LAMP.blink)
  if (nose - a > 0.12) h.add(box(2 * S, 0.07, nose - a + 0.12, 0, sill - 0.01, (nose + a) / 2, 0.05, 0.02), PAINT, PAINTED); if (kind === 'car' && b - tail > 0.1) h.add(box(2 * S, 0.07, b - tail + 0.06, 0, sill - 0.01, (b + tail) / 2, 0.035), PAINT, PAINTED).both((s) => box(0.05, sill - top, b - tail, s * S, (sill + top) / 2, (b + tail) / 2, 0.02), PAINT, PAINTED)
  // Posts and roof. In front they lean back, on a car behind too. The windows stay open, so that one sees who is inside.
  const in1 = kind === 'car' ? Math.min((H - sill) * 0.9, 0.55) : auto ? 0.16 : 0.1, in2 = kind === 'car' ? 0.42 : 0.02, roof = H - 0.05, r0 = nose + in1, r1 = tail - in2, T = kind === 'car' ? S - 0.1 : S - 0.02, skin: Skin = auto ? { colour: '#1f2022', rough: 0.95, metal: 0 } : PAINT, paint = auto ? 0 : PAINTED
  h.add(box(2 * T + 0.05, 0.09, r1 - r0 + 0.1, 0, roof, (r0 + r1) / 2, 0.045), skin, paint).both((s) => pipe([V(s * (auto ? fw : S), auto ? face : sill, nose), V(s * T, roof, r0)], 0.028, 0, 8), skin, paint).both((s) => pipe([V(s * S, auto ? floor : sill, tail - 0.04), V(s * T, roof, r1)], 0.03, 0, 8), skin, paint)
  const posts = auto ? [d.seat[2] + 0.32] : truck ? [] : Array.from({ length: Math.max(Math.round((r1 - r0) / 1.05) - 1, 1) }, (_, i, l = Math.max(Math.round((r1 - r0) / 1.05) - 1, 1)) => r0 + ((i + 1) / (l + 1)) * (r1 - r0)); for (const z of posts) h.both((s) => pipe([V(s * S, auto ? floor : sill, z), V(s * T, roof, z)], 0.026, 0, 8), skin, paint)
  if (truck || auto) h.add(box(2 * S, roof - (auto ? floor + 0.2 : sill), 0.05, 0, (roof + (auto ? floor + 0.2 : sill)) / 2, tail - 0.04, 0.02), skin, paint)
  // The load of a truck: a high box of wood with bands.
  if (truck && b - tail > 0.5) { const z0 = tail + 0.1, mid = (z0 + b) / 2, up = Math.max(H - floor - 0.25, 0.5); h.both((s) => box(0.06, up, b - z0, s * S, floor + 0.05 + up / 2, mid, 0.015), WOOD).add(box(2 * S, up, 0.06, 0, floor + 0.05 + up / 2, z0, 0.015), WOOD).add(box(2 * S, up, 0.06, 0, floor + 0.05 + up / 2, b - 0.03, 0.015), WOOD); for (const k of [0.04, 0.5, 0.96]) h.both((s) => box(0.03, 0.09, b - z0, s * (S + 0.035), floor + 0.05 + up * k, mid, 0.01), PAINT, PAINTED); for (let i = 0; i <= 4; i++) h.both((s) => box(0.03, up, 0.07, s * (S + 0.03), floor + 0.05 + up / 2, z0 + 0.04 + (i / 4) * (b - z0 - 0.08), 0.01), CREAM) }
  chair(h, d.seat[0], d.seat[1], d.seat[2], 0.46); for (const [x, y, z, turn] of seats) chair(h, x, y, z, 0.44, turn); if (!auto) h.add(box(2 * S - 0.06, 0.2, 0.3, 0, Math.min(d.helm[1] - 0.06, sill + 0.02), nose + 0.12, 0.06), LEATHER)
  return { body: h.done(), front: helm(d), wheel: tyre(R, Math.min(Math.max(R * 0.55, 0.11), 0.34)), crank: null, of: { ...d, half: Math.min(half, S - 0.02) } }
}

/** An open boat from its measures: a hull that gets narrow in front and comes up there, a floor, seats and a motor. */
function boat(d: DriveLife): BikeShapes {
  const { wide: W, front, back, high } = d.box, h = new Heap(), rim = Math.min(Math.max(d.seat[1] - 0.02, (d.draft ?? 0.3) + 0.25), high), N = 18, PARTS: [side: number, up: number][] = [[0, 0], [0.55, 0.06], [0.86, 0.3], [1, 1]]
  /** From the tip (0) to the end (1): one line of points from the keel up to the rim. `thin`: the inside, so much smaller. */
  const line = (t: number, thin: number) => { const u = Math.min(t / 0.6, 1), w = Math.max(W * (1 - (1 - u) ** 2.1) - thin, 0), keel = rim * 0.62 * (1 - u) ** 2.2 + thin, over = rim + 0.16 * (1 - u) ** 2; return PARTS.map(([s, k]) => V(w * s, keel + (over - keel) * k, -front + (front + back) * t + (thin ? (t < 0.5 ? thin : -thin) : 0))) }
  const skin = (thin: number): BufferGeometry => {
    const p: number[] = [], face = (a: { x: number; y: number; z: number }, b: typeof a, c: typeof a, e: typeof a, out: boolean) => { for (const o of out ? [a, b, c, a, c, e] : [a, c, b, a, e, c]) p.push(o.x, o.y, o.z) }, m = (v: { x: number; y: number; z: number }) => ({ x: -v.x, y: v.y, z: v.z })
    for (let i = 0; i < N; i++) { const l = line(i / N, thin), n = line((i + 1) / N, thin); for (let j = 0; j < PARTS.length - 1; j++) { face(l[j], l[j + 1], n[j + 1], n[j], !thin); face(m(l[j]), m(l[j + 1]), m(n[j + 1]), m(n[j]), !!thin) } }
    const l = line(1, thin); for (let j = 0; j < PARTS.length - 1; j++) face(l[j], l[j + 1], m(l[j + 1]), m(l[j]), !thin); const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.computeVertexNormals(); return g
  }
  const edge = Array.from({ length: N + 1 }, (_, i) => line(i / N, 0)[3]); h.add(skin(0), PAINT, PAINTED).add(skin(0.05), CREAM).both((s) => pipe(edge.map((p) => V(p.x * s, p.y, p.z)), 0.035, 0.05, 6), WOOD).add(pipe([V(-W, rim, back), V(W, rim, back)], 0.035, 0, 6), WOOD)
  const deck = -front + (front + back) * 0.46; h.add(box(W * 1.5, 0.04, back - deck - 0.1, 0, d.floor - 0.02, (back + deck) / 2, 0.01), FLOOR)
  const rows = new Map<number, number>(); for (const [, y, z] of [d.seat, ...d.seats] as readonly (readonly number[])[]) rows.set(z, y); for (const [z, y] of rows) h.add(box(W * 1.78, 0.06, 0.34, 0, y - 0.125, z, 0.02), WOOD)
  if (!d.bars) h.add(box(0.5, Math.max(d.helm[1] - d.floor - 0.1, 0.1), 0.22, d.helm[0], (d.helm[1] - 0.1 + d.floor) / 2, d.helm[2] - 0.26, 0.05), PAINT, PAINTED)
  h.add(box(0.3, 0.42, 0.36, 0, rim + 0.16, back + 0.1, 0.09), LEATHER).add(box(0.12, rim + 0.05, 0.16, 0, (rim + 0.05) / 2, back + 0.14, 0.03), IRON).add(round(0.1, 0.04, 0, 0.08, back + 0.25, 'z', 14), IRON)
  return { body: h.done(), front: helm(d), wheel: new BufferGeometry(), crank: null, of: d }
}

/** What flies, only to stand in until the real file is there: a floor with seats, a nose, and over it a rotor, wings or a balloon. */
function air(d: DriveLife): BikeShapes {
  const { wide: W, front, back, high: H } = d.box, { wide, high } = d.air!, h = new Heap(), glass: Skin = { colour: '#9fb4bf', rough: 0.15, metal: 0 }
  h.add(box(W * 2, 0.08, Math.min(back + front, 2.6), 0, d.floor - 0.04, (Math.min(back, 2.6 - front) - front) / 2, 0.03), FLOOR); for (const [x, y, z] of [d.seat, ...d.seats]) h.add(box(0.46, 0.12, 0.44, x, y - 0.11, z + 0.06, 0.04), LEATHER).add(box(0.44, 0.5, 0.08, x, y + 0.2, z + 0.3, 0.03), LEATHER)
  if (d.kind === 'balloon') {
    const r = Math.min(wide, (high - H) / 2.2), y = high - r; h.add(new SphereGeometry(r, 28, 18).scale(1, 1.06, 1).translate(0, y, 0), PAINT, PAINTED).add(new CylinderGeometry(r * 0.72, 0.6, r * 0.9, 24, 1, true).translate(0, y - r * 1.02, 0), PAINT, PAINTED)
    h.both((s) => pipe([V(s * W, H, W), V(s * 0.6, y - r * 1.45, 0.4)], 0.02), IRON).both((s) => pipe([V(s * W, H, -W), V(s * 0.6, y - r * 1.45, -0.4)], 0.02), IRON).both((s) => box(0.07, H - d.floor, W * 2, s * W, (H + d.floor) / 2, 0, 0.03), WOOD).add(box(W * 2, H - d.floor, 0.07, 0, (H + d.floor) / 2, -W, 0.03), WOOD).add(box(W * 2, H - d.floor, 0.07, 0, (H + d.floor) / 2, W, 0.03), WOOD)
  } else {
    h.add(new SphereGeometry(1, 20, 14).scale(W, H * 0.3, front * 0.45).translate(0, d.floor + H * 0.22, -front * 0.55), PAINT, PAINTED).add(pipe([V(0, d.seat[1] + 0.2, 0.6), V(0, H * 0.75, back)], 0.1), PAINT, PAINTED).add(box(0.05, 0.7, 0.45, 0, H * 0.75 + 0.3, back - 0.2, 0.02), PAINT, PAINTED).both((s) => pipe([V(s * W, 0.05, -front * 0.8), V(s * W, 0.05, 1.2)], 0.035), IRON).both((s) => pipe([V(s * W, 0.05, 0), V(s * W * 0.5, d.floor, 0)], 0.03), IRON)
    if (d.kind === 'helicopter') h.add(box(wide * 2, 0.03, 0.2, 0, high - 0.05, 0, 0.01), IRON).add(box(0.2, 0.03, wide * 2, 0, high - 0.05, 0, 0.01), IRON).add(round(0.07, Math.max(high - H * 0.8, 0.2), 0, (high + H * 0.8) / 2, 0, 'y'), CHROME).add(box(W * 1.7, 0.05, 1.5, 0, H, 0.1, 0.02), glass)
    else h.add(box(wide * 2, 0.07, 1.25, 0, high - 0.1, 0.1, 0.03), PAINT, PAINTED).both((s) => pipe([V(s * W, d.floor, 0), V(s * Math.min(wide * 0.5, 2), high - 0.1, 0)], 0.025), IRON)
  }
  return { body: h.done(), front: helm(d), wheel: new BufferGeometry(), crank: null, of: d }
}

function bicycle(): BikeShapes {
  const { base, wheel: R } = FEEL.bicycle, B = base / 2, h = new Heap(), f = new Heap(), k = new Heap(), M = V(0, CRANK.y, CRANK.z), top = V(0, 0.86, -0.373), low = V(0, 0.73, -0.412), seat = V(0, 0.8, 0.2)
  h.add(pipe([M, seat], 0.016), PAINT, PAINTED).add(pipe([V(0, 0.83, -0.382), V(0, 0.76, 0.188)], 0.015), PAINT, PAINTED).add(pipe([V(0, 0.76, -0.4), M], 0.018), PAINT, PAINTED).add(pipe([low, top], 0.021), PAINT, PAINTED).both((s) => pipe([V(s * 0.035, CRANK.y, CRANK.z), V(s * 0.06, R, B)], 0.01, 0, 8), PAINT, PAINTED).both((s) => pipe([V(s * 0.02, 0.77, 0.19), V(s * 0.06, R, B)], 0.008, 0, 8), PAINT, PAINTED)
  h.add(pipe([seat, V(0, 0.9, 0.23)], 0.012), CHROME).add(new SphereGeometry(1, 20, 12).scale(0.085, 0.032, 0.13).translate(0, 0.918, 0.27), LEATHER).add(new SphereGeometry(1, 14, 10).scale(0.03, 0.026, 0.13).translate(0, 0.92, 0.14), LEATHER).add(guard(R + 0.03, 0.055, 0.1, 2.5, B, R), LEATHER)
  // Carrier, stand, lamp, chain cover.
  h.both((s) => pipe([V(s * 0.06, 0.74, 0.24), V(s * 0.065, 0.755, 0.72)], 0.006, 0, 6), IRON).both((s) => pipe([V(s * 0.065, R, B), V(s * 0.065, 0.755, 0.68)], 0.005, 0, 6), IRON); for (let i = 0; i < 5; i++) h.add(round(0.004, 0.13, 0, 0.752, 0.32 + i * 0.09, 'x', 6), IRON)
  h.add(box(0.05, 0.035, 0.025, 0, 0.64, B + 0.27, 0.01), RED, LAMP.brake).add(pipe([V(0.052, CRANK.y + 0.05, CRANK.z), V(0.055, R + 0.035, B)], 0.018, 0, 8), LEATHER).add(round(0.026, 0.09, 0, CRANK.y, CRANK.z, 'x', 14), CASE)
  f.both((s) => pipe([V(s * 0.055, R, -B), V(s * 0.05, 0.62, -0.452), V(s * 0.02, 0.72, -0.415)], 0.011, 0.05, 8), PAINT, PAINTED).add(pipe([V(0, 0.72, -0.415), V(0, 0.95, -0.346)], 0.012), CHROME).add(pipe([V(-0.29, 1.02, -0.2), V(-0.21, 1.03, -0.29), V(-0.08, 0.96, -0.36), V(0.08, 0.96, -0.36), V(0.21, 1.03, -0.29), V(0.29, 1.02, -0.2)], 0.01, 0.07, 10), CHROME).both((s) => pipe([V(s * 0.225, 1.028, -0.273), V(s * 0.295, 1.02, -0.195)], 0.016, 0, 10), RUBBER)
  f.add(guard(R + 0.03, 0.05, 0.6, 2.5, -B, R), LEATHER).add(new SphereGeometry(0.04, 16, 10).translate(0, 0.86, -0.45), CHROME).add(new SphereGeometry(0.036, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.4, 1).rotateX(-Math.PI / 2).translate(0, 0.86, -0.478), LENS, LAMP.head).add(new SphereGeometry(0.024, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).translate(-0.12, 0.99, -0.34), CHROME).add(round(0.008, 0.13, 0, R, -B, 'x', 8), CASE)
  // The pedals, around their middle. The arm to the right points down.
  k.add(round(0.09, 0.006, 0.05, 0, 0, 'x', 30), CHROME).both((s) => box(0.012, CRANK.arm, 0.022, s * 0.068, (-s * CRANK.arm) / 2, 0, 0.005), CHROME).both((s) => box(0.085, 0.022, 0.06, s * 0.12, -s * CRANK.arm, 0, 0.008), RUBBER)
  return { body: h.done(), front: f.done().applyMatrix4(headMatrix('bicycle').invert()), wheel: wheel(R, 0.018, 32, 0.026), crank: k.done(), of: null }
}
