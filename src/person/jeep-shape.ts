/**
 * The shape of the jeep, made in code: an open one as they were built in India for fifty years. It looks to the north (-z), x is its right side, y = 0 is the ground.
 * Everything that does not move is one geometry. Each point has a colour and a `skin`: how rough, how metallic, and which lamp it belongs to (see LAMP).
 */
import { BufferAttribute, BufferGeometry, CapsuleGeometry, Color, CurvePath, CylinderGeometry, ExtrudeGeometry, LatheGeometry, LineCurve3, Matrix4, Path, QuadraticBezierCurve3, Shape, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3 } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { HANDS, SIZE } from './jeep-feel'

/** Which lamp a point belongs to. `wheel` is none: it marks tyres and rims, which get their dust in another way. `hole` is what lies deep in the dark. */
export const LAMP = { none: 0, head: 1, brake: 2, blink: 3, dial: 4, wheel: 5, hole: 6 } as const
export interface Skin { colour: string; rough: number; metal: number }
export const PAINT: Skin = { colour: '#69704a', rough: 0.5, metal: 0 }, DARK: Skin = { colour: '#4b5136', rough: 0.68, metal: 0 }, BLACK: Skin = { colour: '#1d1e1c', rough: 0.7, metal: 0 }, IRON: Skin = { colour: '#33342f', rough: 0.6, metal: 0.25 }, STEEL: Skin = { colour: '#b9bab4', rough: 0.24, metal: 0.55 }, RUBBER: Skin = { colour: '#232321', rough: 0.93, metal: 0 }
export const CANVAS: Skin = { colour: '#6d5a3e', rough: 0.95, metal: 0 }, GLASS: Skin = { colour: '#2c3634', rough: 0.05, metal: 0 }, LENS: Skin = { colour: '#e4e6da', rough: 0.08, metal: 0 }, RED: Skin = { colour: '#8d1712', rough: 0.2, metal: 0 }, AMBER: Skin = { colour: '#d07a1c', rough: 0.2, metal: 0 }, DIAL: Skin = { colour: '#e8e4d2', rough: 0.4, metal: 0 }

export const V = (x: number, y: number, z: number) => new Vector3(x, y, z), move = new Matrix4()
/** Collects parts, and makes one geometry of them. */
export class Heap {
  private parts: BufferGeometry[] = []
  add(g: BufferGeometry, skin: Skin, lamp = 0): this {
    const n = g.getAttribute('position').count, c = new Color(skin.colour), out = new BufferGeometry(), colours = new Float32Array(n * 3), skins = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) { colours.set([c.r, c.g, c.b], i * 3); skins.set([skin.rough, skin.metal, lamp], i * 3) }
    out.setAttribute('position', g.getAttribute('position')); out.setAttribute('normal', g.getAttribute('normal')); out.setAttribute('color', new BufferAttribute(colours, 3)); out.setAttribute('skin', new BufferAttribute(skins, 3))
    out.setIndex(g.index ?? new BufferAttribute(Uint32Array.from({ length: n }, (_, i) => i), 1)); this.parts.push(out); return this
  }
  /** The same on both sides. */
  both(make: (s: 1 | -1) => BufferGeometry, skin: Skin, lamp = 0): this { this.add(make(-1), skin, lamp); return this.add(make(1), skin, lamp) }
  done(): BufferGeometry { const g = mergeGeometries(this.parts); for (const p of this.parts) p.dispose(); g.computeBoundingSphere(); return g }
}
export const box = (w: number, h: number, d: number, x: number, y: number, z: number, r = 0.02, tip = 0) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01)).rotateX(tip).translate(x, y, z)
export const round = (r: number, long: number, x: number, y: number, z: number, axis: 'x' | 'y' | 'z', many = 20) => { const g = new CylinderGeometry(r, r, long, many); if (axis === 'x') g.rotateZ(Math.PI / 2); if (axis === 'z') g.rotateX(Math.PI / 2); return g.translate(x, y, z) }
/** A tube through points, round at the corners. */
export function pipe(points: Vector3[], r: number, corner = 0.08, sides = 8): BufferGeometry {
  const way = new CurvePath<Vector3>(); let from = points[0], bends = 0
  for (let i = 1; i < points.length; i++) {
    const p = points[i]; if (i === points.length - 1) { way.add(new LineCurve3(from, p)); break }
    const c = Math.min(corner, p.distanceTo(points[i - 1]) * 0.49, p.distanceTo(points[i + 1]) * 0.49), a = p.clone().add(points[i - 1].clone().sub(p).setLength(c)), b = p.clone().add(points[i + 1].clone().sub(p).setLength(c)); way.add(new LineCurve3(from, a)); way.add(new QuadraticBezierCurve3(a, p, b)); from = b; bends++
  }
  return new TubeGeometry(way as never, Math.max(bends * 14, 1), r, sides)
}
/** Sheet metal: a flat shape with a thickness and round edges. It lies in x and y, its middle is at z = 0. */
function sheet(shape: Shape, thick: number, edge = 0.008, curves = 10): BufferGeometry {
  const g = new ExtrudeGeometry(shape, { depth: Math.max(thick - 2 * edge, 0.001), bevelEnabled: true, bevelThickness: edge, bevelSize: edge, bevelOffset: -edge, bevelSegments: 2, curveSegments: curves }); g.translate(0, 0, -(thick - 2 * edge) / 2)
  const smooth = toCreasedNormals(g, 0.7); g.dispose(); return smooth
}
/** Turns a sheet, so that its x runs to the back of the jeep. */
const along = (g: BufferGeometry, x: number) => g.rotateY(-Math.PI / 2).translate(x, 0, 0)
function rounded(w: number, h: number, r: number, x = 0, y = 0, into: Shape | Path = new Shape()): Shape {
  const a = x - w / 2, b = y - h / 2; into.moveTo(a + r, b); into.lineTo(a + w - r, b); into.quadraticCurveTo(a + w, b, a + w, b + r); into.lineTo(a + w, b + h - r); into.quadraticCurveTo(a + w, b + h, a + w - r, b + h); into.lineTo(a + r, b + h); into.quadraticCurveTo(a, b + h, a, b + h - r); into.lineTo(a, b + r); into.quadraticCurveTo(a, b, a + r, b); return into as Shape
}
const hole = (w: number, h: number, r: number, x: number, y: number) => rounded(w, h, r, x, y, new Path())
const ring = (r: number, x: number, y: number) => { const p = new Path(); p.absarc(x, y, r, 0, Math.PI * 2); return p }
/** A bent strip of sheet metal: a line of points (back, up) with a thickness. */
function strip(line: [number, number][], thick: number): Shape {
  const s = new Shape(), n = line.map((p, i) => { const a = line[Math.max(i - 1, 0)], b = line[Math.min(i + 1, line.length - 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(-(b[1] - a[1]) / l) * thick, ((b[0] - a[0]) / l) * thick, p[0], p[1]] })
  n.forEach(([, , x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); for (const [nx, ny, x, y] of n.reverse()) s.lineTo(x + nx, y + ny); s.closePath(); return s
}
/** The bonnet: rounded at the sides, a little higher in the middle, wider to the back. */
function bonnet(): BufferGeometry {
  const rows = 12, cols = 26, z0 = -1.6, z1 = -0.58, pos: number[] = [], index: number[] = []
  for (let j = 0; j <= rows; j++) {
    const t = j / rows, z = z0 + (z1 - z0) * t, w = 0.43 + 0.1 * t ** 1.4, top = 1.065 + 0.055 * t, r = 0.085, low = 0.84
    for (let i = 0; i <= cols; i++) {
      const u = i / cols; let x: number, y: number
      if (u < 0.15) { x = -w; y = low + ((top - r - low) * u) / 0.15 } else if (u > 0.85) { x = w; y = low + ((top - r - low) * (1 - u)) / 0.15 }
      else { const k = (u - 0.15) / 0.7; if (k < 0.25) { const a = (k / 0.25) * (Math.PI / 2); x = -w + r - Math.cos(a) * r; y = top - r + Math.sin(a) * r } else if (k > 0.75) { const a = ((1 - k) / 0.25) * (Math.PI / 2); x = w - r + Math.cos(a) * r; y = top - r + Math.sin(a) * r } else { const q = (k - 0.5) / 0.25; x = q * (w - r); y = top } }
      pos.push(x, y + 0.022 * Math.max(1 - (x / w) ** 2, 0), z)
    }
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = j * (cols + 1) + i, b = a + cols + 1; index.push(a, b, a + 1, a + 1, b, b + 1) }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setIndex(index); g.computeVertexNormals(); return g
}

/** Each `yield`: here the page may draw a picture in between. */
function* jeepParts(): Generator<void, BufferGeometry> {
  const h = new Heap(), T = SIZE.axle
  // Below: frame, springs, axles, engine. One sees them from the side and in the mirror of wet roads.
  h.both((s) => box(0.07, 0.11, 3.3, s * 0.36, 0.49, 0), IRON)
  for (const z of [-T, T]) { h.add(round(0.042, 1.16, 0, SIZE.wheel, z, 'x', 10), IRON).add(new SphereGeometry(0.135, 14, 10).scale(1, 0.95, 0.9).translate(0.12, SIZE.wheel, z), IRON); h.both((s) => box(0.06, 0.045, 0.92, s * 0.48, 0.43, z, 0.02), IRON); h.both((s) => pipe([V(s * 0.44, 0.38, z + 0.08), V(s * 0.4, 0.66, z + 0.14)], 0.025), IRON) }
  h.add(box(0.5, 0.42, 0.85, 0, 0.66, -1.1), BLACK).add(pipe([V(-0.2, 0.45, -0.7), V(-0.2, 0.42, 0.6), V(-0.56, 0.42, 1.2), V(-0.56, 0.42, 1.76)], 0.026, 0.14), IRON)

  yield
  // The front: seven slots, round lamps, a bumper of iron.
  const face = rounded(0.98, 0.53, 0.07, 0, 0.83); for (let i = -3; i <= 3; i++) face.holes.push(hole(0.046, 0.33, 0.022, i * 0.068, 0.85)); for (const s of [-1, 1]) face.holes.push(ring(0.096, s * 0.352, 0.905))
  h.add(sheet(face, 0.05, 0.007, 14).translate(0, 0, -1.61), PAINT).add(box(0.9, 0.46, 0.02, 0, 0.83, -1.575, 0.005), BLACK, LAMP.hole)
  h.both((s) => new TorusGeometry(0.093, 0.013, 8, 28).translate(s * 0.352, 0.905, -1.638), STEEL).both((s) => new SphereGeometry(0.094, 22, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.4, 1).rotateX(-Math.PI / 2).translate(s * 0.352, 0.905, -1.62), LENS, LAMP.head)
  h.both((s) => new SphereGeometry(0.033, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.7, 1).rotateX(-Math.PI / 2).translate(s * 0.352, 0.715, -1.632), AMBER, LAMP.blink).both((s) => new TorusGeometry(0.034, 0.006, 6, 18).translate(s * 0.352, 0.715, -1.636), STEEL)
  h.add(box(1.52, 0.14, 0.08, 0, 0.545, -1.79, 0.018), IRON).both((s) => box(0.07, 0.09, 0.2, s * 0.36, 0.52, -1.68), IRON).both((s) => new TorusGeometry(0.045, 0.013, 6, 12, Math.PI * 1.4).rotateY(Math.PI / 2).translate(s * 0.36, 0.63, -1.8), IRON)

  yield
  // Bonnet with latches, and the flat wings that these cars are known for.
  h.add(bonnet(), PAINT); for (const z of [-1.4, -0.8]) h.both((s) => box(0.022, 0.1, 0.045, s * (z < -1 ? 0.452 : 0.518), 0.93, z, 0.009), BLACK)
  const wing = strip([[-1.75, 0.735], [-1.755, 0.78], [-1.735, 0.835], [-1.69, 0.875], [-1.62, 0.89], [-1.2, 0.897], [-0.84, 0.893], [-0.765, 0.875], [-0.71, 0.83], [-0.665, 0.75], [-0.6, 0.6], [-0.545, 0.53]], 0.022)
  h.both((s) => along(sheet(wing, 0.4, 0.008), s * 0.625), PAINT).both((s) => box(0.02, 0.4, 1.0, s * 0.44, 0.7, -1.1, 0.005), DARK)
  h.both((s) => along(sheet(strip([[-0.62, 0.48], [0.5, 0.48], [0.62, 0.52]], 0.022), 0.15), s * 0.775), IRON)

  yield
  // The tub: sides with a low way in and a round opening for the wheel, back, floor, boxes over the wheels.
  const side = new Shape(); side.moveTo(-0.66, 0.5); side.lineTo(-0.66, 1.08); side.quadraticCurveTo(-0.65, 1.125, -0.6, 1.125); side.lineTo(-0.47, 1.125); side.quadraticCurveTo(-0.4, 1.12, -0.385, 1.0); side.quadraticCurveTo(-0.36, 0.72, -0.2, 0.715); side.lineTo(0.22, 0.715); side.quadraticCurveTo(0.4, 0.72, 0.43, 0.9); side.quadraticCurveTo(0.45, 1.05, 0.56, 1.05); side.lineTo(1.7, 1.05); side.quadraticCurveTo(1.74, 1.05, 1.74, 1.01); side.lineTo(1.74, 0.56); side.lineTo(1.7, 0.5); side.lineTo(1.606, 0.5)
  side.absarc(T, 0.39, 0.47, 0.236, Math.PI - 0.236, false); side.lineTo(-0.66, 0.5)
  h.both((s) => along(sheet(side, 0.036, 0.012, 14), s * 0.725), PAINT)
  h.both((s) => { const lip: Vector3[] = []; for (let i = 0; i <= 16; i++) { const a = 0.2 + ((Math.PI - 0.4) * i) / 16; lip.push(V(s * 0.75, 0.39 + Math.sin(a) * 0.475, T + Math.cos(a) * 0.475)) } return pipe(lip, 0.015, 0.03, 6) }, PAINT)
  h.both((s) => pipe([V(s * 0.727, 1.055, 0.54), V(s * 0.727, 1.055, 1.73)], 0.02), PAINT).add(pipe([V(-0.727, 1.055, 1.73), V(0.727, 1.055, 1.73)], 0.02), PAINT)
  h.add(box(1.46, 0.56, 0.036, 0, 0.77, 1.73, 0.012), PAINT); for (const y of [0.66, 0.8, 0.94]) h.both((s) => box(0.24, 0.035, 0.03, s * 0.5, y, 1.748, 0.014), PAINT)
  h.add(box(1.42, 0.04, 2.24, 0, 0.56, 0.62, 0.01), DARK).both((s) => box(0.25, 0.34, 1.02, s * 0.59, 0.73, T + 0.02, 0.03), DARK); for (let i = -3; i <= 3; i++) h.add(box(0.03, 0.014, 1.05, i * 0.115, 0.585, 1.14, 0.006), DARK)
  yield
  // Between bonnet and driver: the scuttle, with the dials.
  h.add(box(1.45, 0.3, 0.26, 0, 0.99, -0.56, 0.055), PAINT).add(box(1.42, 0.42, 0.03, 0, 0.72, -0.47, 0.008), DARK)
  h.add(box(0.44, 0.16, 0.02, 0.24, 1.01, -0.428, 0.008), BLACK).add(round(0.055, 0.016, 0.35, 1.015, -0.415, 'z'), DIAL, LAMP.dial).both((s) => round(0.028, 0.016, 0.21 + s * 0.045, 1.015, -0.415, 'z', 14), DIAL, LAMP.dial).add(box(0.4, 0.13, 0.02, -0.38, 1.0, -0.428, 0.012), DARK)

  yield
  // The windscreen lies folded on the bonnet.
  const frame = rounded(1.38, 0.52, 0.05); for (const s of [-1, 1]) frame.holes.push(hole(0.615, 0.41, 0.035, s * 0.332, 0))
  const lie = (g: BufferGeometry) => g.rotateX(-Math.PI / 2 - 0.02).translate(0, 1.172, -0.85)
  h.add(lie(sheet(frame, 0.036, 0.01)), PAINT).both((s) => lie(box(0.625, 0.42, 0.01, s * 0.332, 0, 0, 0.004)), GLASS).both((s) => round(0.022, 0.09, s * 0.56, 1.15, -0.59, 'x', 12), IRON).both((s) => box(0.07, 0.05, 0.05, s * 0.3, 1.125, -1.07, 0.015), RUBBER).both((s) => lie(pipe([V(s * 0.33, -0.2, 0.03), V(s * 0.52, 0.02, 0.03)], 0.006, 0, 5)), BLACK)

  yield
  // Seats of canvas on a frame, levers, the column of the wheel, pedals.
  for (const x of [-0.35, 0.35]) h.add(box(0.47, 0.13, 0.48, x, 0.775, 0.3, 0.05, 0.08), CANVAS).add(box(0.46, 0.46, 0.1, x, 1.05, 0.56, 0.045, 0.2), CANVAS).add(box(0.4, 0.13, 0.4, x, 0.65, 0.3, 0.01), BLACK).add(pipe([V(x - 0.215, 0.72, 0.5), V(x - 0.215, 1.26, 0.635), V(x + 0.215, 1.26, 0.635), V(x + 0.215, 0.72, 0.5)], 0.013, 0.08, 6), IRON)
  // In the back two benches over the boxes of the wheels, where one sits and looks at each other.
  h.both((s) => box(0.27, 0.07, 1.0, s * 0.585, 0.93, 1.16, 0.03), CANVAS).both((s) => box(0.035, 0.03, 0.98, s * 0.45, 0.895, 1.16, 0.01), IRON)
  h.add(pipe([V(0.05, 0.58, -0.16), V(0.06, 0.75, -0.13), V(0.1, 0.96, 0.03)], 0.011, 0.08, 6), IRON).add(new SphereGeometry(0.026, 12, 8).translate(0.1, 0.97, 0.035), BLACK).add(pipe([V(-0.03, 0.58, 0.0), V(-0.03, 0.8, 0.08)], 0.01, 0, 6), IRON).add(new SphereGeometry(0.02, 10, 6).translate(-0.03, 0.81, 0.083), BLACK)
  h.add(pipe([V(HANDS.x, 0.84, -0.46), V(HANDS.x, HANDS.y, HANDS.z)], 0.024), BLACK); for (const x of [0.24, 0.35, 0.45]) h.add(box(0.06, 0.09, 0.02, x, 0.68, -0.4, 0.008, -0.5), BLACK)

  yield
  // The bar over the seats, with its stays to the back.
  h.add(pipe([V(-0.66, 0.9, 0.72), V(-0.63, 1.68, 0.72), V(0.63, 1.68, 0.72), V(0.66, 0.9, 0.72)], 0.028, 0.2, 10), BLACK).both((s) => pipe([V(s * 0.625, 1.5, 0.72), V(s * 0.66, 1.05, 1.42)], 0.022), BLACK).both((s) => box(0.1, 0.02, 0.12, s * 0.665, 1.06, 1.43, 0.006), BLACK)

  yield
  // Mirrors, lamps at the back, plates, the holder of the spare wheel.
  h.both((s) => pipe([V(s * 0.71, 1.1, -0.55), V(s * 0.86, 1.2, -0.55), V(s * 0.86, 1.32, -0.53)], 0.009, 0.05, 6), BLACK).both((s) => new SphereGeometry(0.076, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.4, 1).rotateX(-Math.PI / 2).translate(s * 0.86, 1.37, -0.53), BLACK).both((s) => round(0.07, 0.008, s * 0.86, 1.37, -0.528, 'z'), { ...STEEL, rough: 0.04 })
  h.both((s) => round(0.052, 0.035, s * 0.635, 0.965, 1.76, 'z'), BLACK).both((s) => round(0.044, 0.02, s * 0.635, 0.965, 1.778, 'z'), RED, LAMP.brake).both((s) => round(0.03, 0.03, s * 0.635, 0.86, 1.765, 'z', 14), AMBER, LAMP.blink)
  h.both((s) => box(0.26, 0.1, 0.06, s * 0.56, 0.5, 1.78, 0.015), IRON).add(round(0.1, 0.07, 0, 0.93, 1.77, 'z'), IRON).add(box(0.3, 0.085, 0.008, 0.53, 0.6, 1.758, 0.003), { ...DIAL, rough: 0.5 }).add(box(0.44, 0.1, 0.008, 0, 0.545, -1.834, 0.003), { ...DIAL, rough: 0.5 })
  // A can on the left side, held by a strap.
  h.add(box(0.15, 0.4, 0.3, -0.83, 0.8, 0.86, 0.035).scale(1, 0.98, 1).translate(0, 0.06, -0.24), DARK).add(box(0.162, 0.03, 0.312, -0.83, 0.86, 0.62, 0.008), BLACK).add(pipe([V(-0.83, 1.03, 0.53), V(-0.83, 1.085, 0.55), V(-0.83, 1.085, 0.68), V(-0.83, 1.03, 0.7)], 0.011, 0.03, 6), DARK)
  yield
  return h.done()
}
export function jeepShape(): BufferGeometry { const parts = jeepParts(); for (;;) { const r = parts.next(); if (r.done) return r.value } }
/** The same piece by piece: all at once takes half a second on a phone, and the picture would stop so long. */
export async function jeepShapes(pause: () => Promise<unknown>): Promise<{ body: BufferGeometry; wheel: BufferGeometry; hand: BufferGeometry }> {
  const parts = jeepParts(); let r = parts.next(); while (!r.done) { await pause(); r = parts.next() }
  await pause(); const wheel = wheelShape(); await pause(); return { body: r.value, wheel, hand: handShape() }
}

/** A wheel: its middle is at zero, it turns about x, its outer side is +x. Coarse treads, a rim of painted steel with five bolts. */
export function wheelShape(): BufferGeometry {
  const h = new Heap(), R = SIZE.wheel, w = 0.092, lathe = (p: [number, number][], many = 40) => toCreasedNormals(new LatheGeometry(p.map(([r, x]) => new Vector2(r, x)), many).rotateZ(-Math.PI / 2), 0.6)
  h.add(lathe([[0.2, -0.07], [0.215, -0.082], [0.26, -0.096], [0.31, -0.094], [R - 0.028, -0.082], [R - 0.014, -0.066], [R - 0.012, 0], [R - 0.014, 0.066], [R - 0.028, 0.082], [0.31, 0.094], [0.26, 0.096], [0.215, 0.082], [0.2, 0.07]]), RUBBER, LAMP.wheel)
  // Two rows of lugs, set against each other, that go over the shoulder.
  const lugs = 21; for (let i = 0; i < lugs * 2; i++) { const s = i % 2 ? 1 : -1, a = (i / (lugs * 2)) * Math.PI * 2; h.add(new RoundedBoxGeometry(w * 0.86, 0.026, 0.05, 1, 0.006).rotateY(s * 0.22).translate(s * w * 0.5, R - 0.011, 0).applyMatrix4(move.makeRotationX(a)), RUBBER, LAMP.wheel) }
  // Lines that go inwards are seen from outside, those that go outwards from the other side.
  h.add(lathe([[0.215, 0.076], [0.213, 0.086], [0.203, 0.086], [0.196, 0.07], [0.186, 0.045], [0.176, 0.0], [0.155, 0.012], [0.13, 0.026], [0.078, 0.018], [0.068, 0.032], [0.06, 0.035], [0.001, 0.035]], 32), PAINT, LAMP.wheel)
  h.add(lathe([[0.001, -0.02], [0.18, -0.02], [0.19, -0.05], [0.206, -0.084]], 24), IRON, LAMP.wheel)
  h.add(lathe([[0.038, 0.034], [0.036, 0.07], [0.028, 0.08], [0.001, 0.082]], 18), IRON, LAMP.wheel); for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; h.add(new CylinderGeometry(0.011, 0.012, 0.022, 6).rotateZ(-Math.PI / 2).translate(0.034, Math.cos(a) * 0.1, Math.sin(a) * 0.1), STEEL, LAMP.wheel) }
  return h.done()
}

/** The wheel for the hands, about the axis z, its middle at zero. */
export function handShape(): BufferGeometry {
  const h = new Heap().add(new TorusGeometry(HANDS.round, 0.013, 8, 40), BLACK).add(new CylinderGeometry(0.035, 0.045, 0.04, 18).rotateX(Math.PI / 2), BLACK).add(new SphereGeometry(0.028, 14, 6).scale(1, 1, 0.5).translate(0, 0, 0.022), STEEL)
  for (const a of [0, 2.2, -2.2]) h.add(new CapsuleGeometry(0.009, HANDS.round - 0.03, 3, 8).translate(0, -HANDS.round / 2, 0).rotateZ(a), IRON)
  return h.done()
}
