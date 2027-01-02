/**
 * Puts the plants of one square into the scene. Every plant is drawn in one of three ways, by its distance: with all leaves, with fewer leaves, or as a
 * small picture that turns to the camera. The pictures of a block are one draw call and never change. The near ones are gathered anew when the camera has moved a few metres.
 */
import { Box3, BufferAttribute, BufferGeometry, Frustum, Group, InstancedBufferAttribute, InstancedBufferGeometry, Matrix4, Mesh, Sphere, Vector3, type Camera, type Material } from 'three'
import type { Drawn, Look } from '../world/parts'
import { BLOCKS, type PlantData, type Rows } from './data'
import { teaShape } from './shapes'
import { plantAmount } from './amount'
import { trunksNear, type Trunk } from './trunks'
import { AMOUNTS } from '../visit/device'
import { ACROSS, farPicture, formShape, geometryOf, hold, SIZES, takePictures } from './far'
import { farMaterial, fieldMaterial, plantMaterial, plantShadow, type Own } from './materials'

/** Metres: all leaves up to FINE, fewer leaves up to NEAR (less where very many plants stand). Tea is low, so it changes earlier. */
export const FINE = 44, NEAR = 110
const TEA_FINE = 26, TEA_NEAR = 70, STEP = 4, MOST = 400, SHADOW = 84, TEA_FAR = 400

const QUAD = new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3), QUAD_INDEX = new BufferAttribute(new Uint16Array([0, 1, 2, 2, 1, 3]), 1), QUAD_NORMAL = new BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), 3)
let teas: BufferGeometry[] | null = null
const teaForms = () => (teas ??= ([0, 1, 2] as const).map((k) => geometryOf(teaShape(k))))

/** A shape that is drawn many times. Only the places are its own, the shape belongs to all squares. */
function many(shape: BufferGeometry, place: Float32Array, more: Uint8Array): InstancedBufferGeometry {
  const g = new InstancedBufferGeometry(); g.index = shape.index
  for (const [name, a] of Object.entries(shape.attributes)) g.setAttribute(name, a)
  g.setAttribute('aPlace', new InstancedBufferAttribute(place, 4)); g.setAttribute('aMore', new InstancedBufferAttribute(more, 4, true)); g.instanceCount = place.length / 4
  return g
}

/** The near plants of one form: the same two lists are filled again and again, and grow only when they are too short. */
class Pool {
  mesh: Mesh<InstancedBufferGeometry>; count = 0; room = 24
  /** Those that the camera sees stand first in the list. The others are only there for their shadows. */
  seen = 0
  private place = new Float32Array(this.room * 4); private more = new Uint8Array(this.room * 4)
  constructor(private shape: BufferGeometry, material: Material, shadow: Material | null) {
    this.mesh = new Mesh(many(shape, this.place, this.more), material); this.mesh.frustumCulled = false; this.mesh.castShadow = !!shadow; this.mesh.receiveShadow = true; if (!shadow) return
    this.mesh.customDepthMaterial = shadow; this.mesh.onBeforeShadow = () => { this.mesh.geometry.instanceCount = this.count }; this.mesh.onBeforeRender = this.mesh.onAfterShadow = () => { this.mesh.geometry.instanceCount = this.seen }
  }
  add(rows: Rows, i: number) {
    if (this.count === this.room) {
      this.room *= 2; const [p, m] = [this.place, this.more]; this.place = new Float32Array(this.room * 4); this.more = new Uint8Array(this.room * 4); this.place.set(p); this.more.set(m)
      this.mesh.geometry.dispose(); this.mesh.geometry = many(this.shape, this.place, this.more)
    }
    const k = this.count++ * 4, a = i * 4; for (let q = 0; q < 4; q++) { this.place[k + q] = rows.place[a + q]; this.more[k + q] = rows.more[a + q] }
  }
  show() {
    const g = this.mesh.geometry; g.instanceCount = this.seen; this.mesh.visible = this.count > 0; if (!this.count) return
    for (const name of ['aPlace', 'aMore']) { const a = g.getAttribute(name) as InstancedBufferAttribute; a.clearUpdateRanges(); a.addUpdateRange(0, this.count * 4); a.needsUpdate = true }
  }
}

/** `trunks`: those within r metres of a point of the square, for the physics. */
export interface PlantsDrawn extends Drawn { trunks: (x: number, z: number, r: number) => Trunk[] }

export function draw(data: PlantData, look: Look): PlantsDrawn {
  const born = { value: 1 }, eye = new Vector3(0, 1e6, 0), own: Own = { uEye: { value: eye }, uBorn: born, uFine: { value: FINE }, uNear: { value: NEAR }, uSmall: { value: 0.0032 } }, ownTea: Own = { ...own, uFine: { value: TEA_FINE }, uNear: { value: TEA_NEAR } }
  const { plants, tea, fields, side } = data, w = side / BLOCKS, materials: Material[] = [], own_: BufferGeometry[] = [], keep = <M extends Material>(m: M): M => { materials.push(m); return m }
  const forms = new Set(plants.form), far = plants.form.length ? keep(farMaterial(look, own, farPicture().texture, ACROSS, SIZES)) : null, body = tea.more.length ? keep(plantMaterial(look, ownTea, 0, true)) : null, bodyShadow = body ? keep(plantShadow(look, ownTea, 0, true)) : null, field = fields.some(Boolean) ? keep(fieldMaterial(look, own)) : null
  let waiting = forms.size > 0; const release = hold(forms)
  const low: Low[] = [], distant: { geometry: InstancedBufferGeometry; tall: number; all: number; x: number; y: number; z: number }[] = []
  const blocks = Array.from({ length: BLOCKS * BLOCKS }, (_, b): Group | null => {
    const group = new Group(), x = (b % BLOCKS) * w, z = Math.floor(b / BLOCKS) * w, [lo, hi] = [data.high[b * 2], data.high[b * 2 + 1]], bounds = (g: BufferGeometry, over: number) => { g.boundingBox = new Box3(new Vector3(x - 8, lo - 1, z - 8), new Vector3(x + w + 8, hi + over, z + w + 8)); g.boundingSphere = g.boundingBox.getBoundingSphere(new Sphere()) }
    const [a, e] = [plants.starts[b], plants.starts[b + 1]]
    if (e > a && far) {
      const g = new InstancedBufferGeometry(); g.setAttribute('position', QUAD); g.setAttribute('normal', QUAD_NORMAL); g.setIndex(QUAD_INDEX); g.instanceCount = e - a
      g.setAttribute('aPlace', new InstancedBufferAttribute(plants.place.subarray(a * 4, e * 4), 4)); g.setAttribute('aMore', new InstancedBufferAttribute(plants.more.subarray(a * 4, e * 4), 4, true)); g.setAttribute('aForm', new InstancedBufferAttribute(plants.form.subarray(a, e), 1)); bounds(g, 18)
      const m = new Mesh(g, far); m.receiveShadow = true; own_.push(g); group.add(m); distant.push({ geometry: g, tall: data.tall[b], all: e - a, x: x + w / 2, y: (lo + hi) / 2, z: z + w / 2 })
      m.onBeforeRender = (renderer, _scene, camera) => { if ('isPerspectiveCamera' in camera) view = camera; if (waiting) waiting = takePictures(renderer, forms) }
    }
    const [c, d] = [tea.starts[b], tea.starts[b + 1]]
    if (d > c && body) { const g = many(teaForms()[0], tea.place.subarray(c * 4, d * 4), tea.more.subarray(c * 4, d * 4)); bounds(g, 2); const m = new Mesh(g, body); m.castShadow = m.receiveShadow = true; m.customDepthMaterial = bodyShadow!; own_.push(g); group.add(m); low.push({ mesh: m, tea: true, x: x + w / 2, z: z + w / 2, y: (lo + hi) / 2 }) }
    const f = fields[b]
    if (f && field) {
      const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(f.position, 3)); g.setAttribute('normal', new BufferAttribute(f.normal, 4, true)); g.setAttribute('aField', new BufferAttribute(f.field, 4, true)); g.setAttribute('aLift', new BufferAttribute(f.lift, 4, true)); g.setIndex(new BufferAttribute(f.index, 1)); bounds(g, 2)
      const m = new Mesh(g, field); m.receiveShadow = true; own_.push(g); group.add(m); low.push({ mesh: m, tea: false, x: x + w / 2, z: z + w / 2, y: (lo + hi) / 2 })
    }
    return group.children.length ? group : null
  })

  /** For a square that is far away as a whole: the tall plants of all its blocks in one list. The small ones are not seen from there. */
  const together = (): Mesh | null => {
    const all = data.tall.reduce((a: number, n: number) => a + n, 0); if (!all || !far) return null
    const place = new Float32Array(all * 4), more = new Uint8Array(all * 4), form = new Uint8Array(all), g = new InstancedBufferGeometry(); let n = 0, lo = Infinity, hi = -Infinity
    for (let b = 0; b < BLOCKS * BLOCKS; b++) { const a = plants.starts[b], e = a + data.tall[b]; if (e === a) continue; place.set(plants.place.subarray(a * 4, e * 4), n * 4); more.set(plants.more.subarray(a * 4, e * 4), n * 4); form.set(plants.form.subarray(a, e), n); n += e - a; lo = Math.min(lo, data.high[b * 2]); hi = Math.max(hi, data.high[b * 2 + 1]) }
    g.setAttribute('position', QUAD); g.setAttribute('normal', QUAD_NORMAL); g.setIndex(QUAD_INDEX); g.instanceCount = all; g.setAttribute('aPlace', new InstancedBufferAttribute(place, 4)); g.setAttribute('aMore', new InstancedBufferAttribute(more, 4, true)); g.setAttribute('aForm', new InstancedBufferAttribute(form, 1))
    g.boundingBox = new Box3(new Vector3(-8, lo - 1, -8), new Vector3(side + 8, hi + 18, side + 8)); g.boundingSphere = g.boundingBox.getBoundingSphere(new Sphere()); own_.push(g)
    const m = new Mesh(g, far); m.receiveShadow = true; m.onBeforeRender = (renderer) => { if (waiting) waiting = takePictures(renderer, forms) }; return m
  }

  /* ---------- the near ones ---------- */
  const near = new Group(), pools = new Map<string, Pool>(), last = new Vector3(1e9, 0, 0)
  const mats = new Map<string, Material>(), material = (key: string, make: () => Material) => { let m = mats.get(key); if (!m) mats.set(key, (m = keep(make()))); return m }
  // few leaves are enough for the shadow, so only that form throws one, also where the plant itself is drawn with all leaves
  const pool = (kind: number | 'tea', fine: boolean): Pool => {
    const key = `${kind} ${fine}`; let p = pools.get(key)
    if (!p) {
      const isTea = kind === 'tea', o = isTea ? ownTea : own, detail = fine ? 2 : 1
      p = new Pool(isTea ? teaForms()[detail] : formShape(kind, fine), material(`${isTea} ${fine}`, () => plantMaterial(look, o, detail, isTea)), fine || isTea ? null : material('shadow', () => plantShadow(look, own, 1)))
      pools.set(key, p); near.add(p.mesh)
    }
    return p
  }
  const reach = (rows: Rows, to: number, each: (i: number, d: number) => void) => {
    const row = (v: number) => Math.min(BLOCKS - 1, Math.max(0, Math.floor(v / w)))
    if (eye.x < -to || eye.z < -to || eye.x > side + to || eye.z > side + to) return
    for (let j = row(eye.z - to); j <= row(eye.z + to); j++) for (let i = row(eye.x - to); i <= row(eye.x + to); i++) for (let k = rows.starts[j * BLOCKS + i]; k < rows.starts[j * BLOCKS + i + 1]; k++) {
      const d = Math.hypot(rows.place[k * 4] - eye.x, rows.place[k * 4 + 1] - eye.y, rows.place[k * 4 + 2] - eye.z); if (d < to) each(k, d)
    }
  }
  // what is behind the camera is left out, with a wide border, so that the lists last for a small turn
  const sight = new Frustum(), turned = new Matrix4(), ball = new Sphere(), ahead = new Vector3(0, 0, 1), before = new Vector3()
  const sees = (rows: Rows, i: number, d: number, middle: number, r: number) => { if (!view) return true; const k = i * 4, size = rows.place[k + 3]; ball.center.set(rows.place[k], rows.place[k + 1] + middle * size, rows.place[k + 2]); ball.radius = r * size + d * 0.14 + STEP; return sight.intersectsSphere(ball) }
  const gather = () => {
    if (view) { turned.copy(view.matrixWorld).setPosition(eye).invert().premultiply(view.projectionMatrix); sight.setFromProjectionMatrix(turned) }
    for (const p of pools.values()) p.count = p.seen = 0
    let count = 0; const fine = own.uFine.value + STEP, to = Math.max(want, own.uNear.value) + STEP, shades: number[] = []
    reach(plants, NEAR + STEP, (i, d) => {
      count++; if (d > to) return
      const f = plants.form[i], s = SIZES[f]
      if (sees(plants, i, d, s.x || 6, s.y || 9)) { if (d < fine) pool(f, true).add(plants, i); pool(f, false).add(plants, i) } else if (d < SHADOW * crowd) shades.push(i)
    })
    reach(tea, ownTea.uNear.value + STEP, (i, d) => { if (!sees(tea, i, d, 0.5, 3.4)) return; if (d < ownTea.uFine.value + STEP) pool('tea', true).add(tea, i); if (d > ownTea.uFine.value - 7 - STEP) pool('tea', false).add(tea, i) })
    for (const p of pools.values()) p.seen = p.count
    for (const i of shades) pool(plants.form[i], false).add(plants, i)
    for (const p of pools.values()) p.show()
    // in a thick forest the pictures begin nearer: there one never sees far anyway
    crowd = count > MOST ? Math.max(0.56, Math.sqrt(MOST / count)) : 1
    const at = Math.min(BLOCKS - 1, Math.max(0, Math.floor(eye.z / w))) * BLOCKS + Math.min(BLOCKS - 1, Math.max(0, Math.floor(eye.x / w))), home = blocks[at] ?? blocks.find(Boolean); if (home && near.parent !== home) home.add(near)
  }
  let view: Camera | null = null, gathered = 0, crowd = 1, want = NEAR, amount = -1
  return {
    blocks, born, trunks: (x, z, r) => trunksNear(data, x, z, r), ...(AMOUNTS.plain < Infinity && { plain: together() }),
    update: (camera) => {
      eye.copy(camera)
      // the borders between the forms move slowly, so that a change of the amount or of the crowd is not seen
      if (amount < 0) amount = plantAmount.value
      amount += Math.min(0.01, Math.max(-0.01, plantAmount.value - amount)); const less = 0.42 + 0.58 * amount; want = Math.max(40, NEAR * crowd * less)
      own.uFine.value = FINE * less * Math.min(1, crowd * 1.15); own.uSmall.value = 0.0062 - 0.003 * amount; ownTea.uFine.value = TEA_FINE * less; ownTea.uNear.value = TEA_NEAR * less
      if (view) ahead.setFromMatrixColumn(view.matrixWorld, 2)
      if (eye.distanceToSquared(last) > STEP * STEP || ahead.dot(before) < 0.9976 || Math.abs(own.uNear.value - gathered) > STEP) { last.copy(eye); before.copy(ahead); gathered = own.uNear.value; gather() }
      own.uNear.value += (want - own.uNear.value) * 0.06
      for (const f of distant) { const d = Math.max(0, Math.hypot(f.x - eye.x, f.z - eye.z, f.y - eye.y) - w * 0.72); f.geometry.instanceCount = 2.2 / Math.max(d, 1) < own.uSmall.value ? f.tall : f.all }
      for (const l of low) l.mesh.visible = Math.hypot(l.x - eye.x, l.z - eye.z, l.y - eye.y) < (l.tea ? TEA_FAR : 480) + w * 0.72
    },
    dispose: () => { release(); for (const g of own_) g.dispose(); for (const p of pools.values()) p.mesh.geometry.dispose(); for (const m of materials) m.dispose(); for (const b of blocks) b?.removeFromParent() },
  }
}
interface Low { mesh: Mesh; tea: boolean; x: number; y: number; z: number }
