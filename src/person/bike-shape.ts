/**
 * The shapes of the motorbike and the bicycle, made in code. They look to the north (-z), x is their right side, y = 0 is the ground, zero is the middle between the axles.
 * What turns with the handlebar and what rolls are geometries of their own. Paint has the lamp number `PAINTED`: its colour comes from the photo of the visitor.
 */
import { BufferGeometry, Matrix4, SphereGeometry, TorusGeometry, CylinderGeometry } from 'three'
import { CRANK, FEEL, HEAD, type BikeKind } from './bike-feel'
import { AMBER, DIAL, Heap, IRON, LAMP, LENS, RED, RUBBER, STEEL, V, box, pipe, round, type Skin } from './jeep-shape'

export const PAINTED = 7
const PAINT: Skin = { colour: '#ffffff', rough: 0.28, metal: 0 }, LEATHER: Skin = { colour: '#17171a', rough: 0.62, metal: 0 }, CHROME: Skin = { colour: '#d3d5d6', rough: 0.16, metal: 0.6 }, CASE: Skin = { colour: '#8f9190', rough: 0.4, metal: 0.45 }
/** A mudguard: a bent strip around a wheel, from the angle a to the angle b. 0 = to the back, a quarter turn = up. */
const guard = (r: number, wide: number, a: number, b: number, z: number, y: number) => new TorusGeometry(r, 0.011, 6, 26, b - a).rotateZ(a).rotateY(-Math.PI / 2).scale(wide / 0.022, 1, 1).translate(0, y, z)
/** From the place on the bike to the place on the turned head of the fork. */
export const headMatrix = (kind: BikeKind) => new Matrix4().makeRotationX(HEAD[kind].rake).setPosition(0, HEAD[kind].y, HEAD[kind].z)

export interface BikeShapes { body: BufferGeometry; front: BufferGeometry; wheel: BufferGeometry; crank: BufferGeometry | null }
export const bikeShapes = (kind: BikeKind): BikeShapes => (kind === 'motorbike' ? motorbike() : bicycle())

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
  return { body: h.done(), front: f.done().applyMatrix4(headMatrix('motorbike').invert()), wheel: wheel(R, 0.045, 28, 0.062), crank: null }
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
  return { body: h.done(), front: f.done().applyMatrix4(headMatrix('bicycle').invert()), wheel: wheel(R, 0.018, 32, 0.026), crank: k.done() }
}
