/**
 * Real blades around the person: grass, and rice in its plots. Every tuft has a fixed cell of the square it stands in. The cells near the person are kept in a list that
 * wraps around: a cell that falls out behind is filled again in front, so nothing new is made while walking, and no blade ever swims over the ground.
 */
import { Box3, BufferAttribute, Frustum, InstancedBufferAttribute, InstancedBufferGeometry, Matrix4, Mesh, type Camera, type Object3D, type Vector3 } from 'three'
import { COVER, type Pack } from '../data/pack'
import type { Ground, Look, Piece } from '../world/parts'
import { plantAmount } from './amount'
import { coverAt, Fields } from './fields'
import { Mask, NOTHING } from './mask'
import { grassMaterial, type GrassOwn } from './materials'
import { hash, patches, smooth } from './random'
import { byNumber, pictureAt, regionOf, type Region } from './regions'
import { RICE_LOOK } from './shapes'

/** A ring of tufts: metres between them, how far they reach, and from where on they are drawn (nearer stands the finer ring). */
interface Ring { cell: number; to: number; from: number; blades: number; segments: number; wide: number }
const RINGS: Ring[] = [{ cell: 0.27, to: 17, from: 0, blades: 8, segments: 2, wide: 0.0068 }, { cell: 0.62, to: 60, from: 15, blades: 7, segments: 1, wide: 0.017 }]
/** Tufts are drawn in groups of 16 x 16, so that those behind the camera cost nothing. */
const GROUP = 16
/** Metres that the person is above the snow line when all grass around is under the snow. */
const BURIED = 260
/** New tufts in one frame: about one millisecond. */
const EACH = 2600

/** What is known about a square while the person is near it. The mask is painted in parts of about 100 m, when they are needed. */
interface Known { pack: Pack; region: Region; much: Float32Array; fields: Fields; masks: Map<number, Mask> }
const PARTS = 12

export interface Grass { update: (camera: Camera, person: Vector3, dt: number) => void; dispose: () => void }

export function createGrass({ scene, look, ground }: { scene: Object3D; look: Look; ground: Ground }): Grass {
  const side = ground.frame.side, own: GrassOwn = { uFeet: { value: [0, 0, 0] }, uMoved: { value: [0, 0] } }, known = new Map<Pack, Known>()
  const about = (p: Piece): Known => {
    let k = known.get(p.pack); if (!k) { const region = regionOf(p.pack); known.set(p.pack, (k = { pack: p.pack, region, much: byNumber(region.grass.much), fields: new Fields(p.pack, side, region.rice), masks: new Map() })) }
    return k
  }
  const maskAt = (k: Known, x: number, z: number): Mask => {
    const w = side / PARTS, i = Math.min(PARTS - 1, (x / w) | 0), j = Math.min(PARTS - 1, (z / w) | 0), key = j * PARTS + i; let m = k.masks.get(key)
    if (!m) k.masks.set(key, (m = new Mask(k.pack, side, i * w, j * w, w, 0.5)))
    return m
  }
  const rings = RINGS.map((r) => ring(r, side, look, own)); for (const r of rings) scene.add(r.mesh)
  let pieces = ground.pieces(), before: { x: number; z: number } | null = null, press = 0
  const stops = [
    ground.onPieces(() => { pieces = ground.pieces(); for (const p of known.keys()) if (!pieces.some((q) => q.pack === p)) known.delete(p); for (const r of rings) r.forget() }),
    ground.onShift((x, z) => { for (const r of rings) r.shift(x, z); own.uMoved.value[0] -= x; own.uMoved.value[1] -= z; if (before) { before.x += x; before.z += z } }),
  ]

  /** Fills one tuft: x, y, z, height, then colour and how stiff. Height 0: nothing grows there. */
  const plant = (out: Float32Array, tone: Uint8Array, k: number, x: number, z: number, id: number, sparse: number) => {
    const a = k * 4; out[a + 3] = 0
    const p = pieces.find((q) => x >= q.x && z >= q.z && x < q.x + side && z < q.z + side); if (!p) return
    const y = ground.height(x, z); if (y === null) return
    const s = about(p), lx = x - p.x, lz = z - p.z, cover = p.pack.cover(); if (!cover || maskAt(s, lx, lz).at(lx, lz) === NOTHING) return
    const r = (id & 1023) / 1023, light = 0.8 + ((id >> 10) & 255) / 640, plot = s.fields.at(lx, lz); let high: number, c: readonly [number, number, number], stiff = 0.5
    if (plot && plot.edge > 0.62) { const l = RICE_LOOK[plot.age]; high = l.high * (0.86 + r * 0.28); c = l.leaf; stiff = plot.age === 3 ? 0.05 : 0.55; if (plot.age === 0 && r > 0.75) return }
    else {
      const kind = coverAt(cover, lx / side, lz / side), much = plot ? 0.9 : s.much[kind], patch = patches(lx / 3.1, lz / 3.1, 5) * 0.65 + patches(lx / 13, lz / 13, 6) * 0.35; if (kind === COVER.water || !much) return
      const dense = smooth(1 - much - 0.22, 1 - much + 0.3, patch); if (r > dense * sparse) return
      // the colour of the picture goes into the blades, so that they do not lie on the ground like a foreign carpet
      const pic = pictureAt(p.pack, lx / side, lz / side), g = s.region.grass, t = g.tone, dry = pic ? Math.min(1, Math.max(0, (0.035 - pic.green) / 0.06)) * 0.55 : 0
      high = g.high * (0.35 + 0.95 * dense * patch + 0.35 * ((id >> 18) & 255) / 255) * (plot ? 0.6 : 1); c = [t[0] * (1 + dry * 1.1), t[1] * (1 + dry * 0.22), t[2] * (1 + dry * 0.6)]
    }
    out[a] = x; out[a + 1] = y - 0.02; out[a + 2] = z; out[a + 3] = high
    tone[a] = Math.min(255, c[0] * light * 340); tone[a + 1] = Math.min(255, c[1] * light * 340); tone[a + 2] = Math.min(255, c[2] * light * 340); tone[a + 3] = stiff * 255
  }
  const seen = new Frustum(), matrix = new Matrix4()
  return {
    update(camera, person, dt) {
      // someone who walks presses the grass down, and it stands up again a moment later
      if (before) { const v = Math.hypot(person.x - before.x, person.z - before.z) / Math.max(dt, 1e-3); press += ((v > 0.2 ? 1 : 0.75) - press) * Math.min(1, dt * 4) }
      // asked in every frame, since their places change when zero moves
      pieces = ground.pieces()
      before = { x: person.x, z: person.z }; own.uFeet.value = [person.x, person.y, person.z]; own.uFeet.value[3] = press
      camera.updateMatrixWorld(); seen.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
      // from high above nobody sees blades
      const y = ground.height(person.x, person.z)
      // under deep snow none looks out any more, also not on the slopes around
      const low = camera.position.y - (y ?? person.y) < 90 && look.snow.value > (y ?? person.y) - BURIED
      let left = EACH; for (const r of rings) { r.mesh.visible = low && y !== null; if (r.mesh.visible) left = r.update(camera.position.x * 0.5 + person.x * 0.5, camera.position.z * 0.5 + person.z * 0.5, left, seen, plant, ground.frame.zero) }
    },
    dispose() { for (const s of stops) s(); for (const r of rings) { r.mesh.removeFromParent(); r.mesh.geometry.dispose(); r.mesh.material.dispose() } known.clear() },
  }
}

type Plant = (out: Float32Array, tone: Uint8Array, k: number, x: number, z: number, id: number, sparse: number) => void
function ring(r: Ring, side: number, look: Look, own: GrassOwn) {
  // cells per square: a whole number, so that the grid is the same however zero moves
  const per = Math.round(side / r.cell), cell = side / per, groups = Math.ceil((r.to * 2) / cell / GROUP) + 1, n = groups * GROUP, each = GROUP * GROUP
  // lists: what is known of each tuft, and what of it is given to the graphics card in this frame
  const place = new Float32Array(n * n * 4), tone = new Uint8Array(n * n * 4), home = new Int32Array(groups * groups * 2).fill(1 << 30), row = new Int32Array(groups * groups).fill(GROUP), lows = new Float32Array(groups * groups * 2), box = new Box3()
  const g = new InstancedBufferGeometry(), shape = tuft(r), shown = new InstancedBufferAttribute(new Float32Array(n * n * 4), 4), tones = new InstancedBufferAttribute(new Uint8Array(n * n * 4), 4, true)
  g.setAttribute('position', new BufferAttribute(shape.position, 3)); g.setAttribute('normal', new BufferAttribute(shape.position.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('aBlade', new BufferAttribute(shape.blade, 4)); g.setIndex(new BufferAttribute(shape.index, 1)); g.setAttribute('aSpot', shown); g.setAttribute('aLeaf', tones); g.instanceCount = 0
  const reach = { value: [r.from, r.to] }, mesh = new Mesh(g, grassMaterial(look, own, reach)); mesh.frustumCulled = false; mesh.receiveShadow = true
  // a share of the tufts is left out when the computer is weak: always the same ones, spread evenly
  const last = new Uint8Array(each).map((_, k) => hash(k, 9) & 255); let amount = -1
  return {
    mesh,
    /** The land changed: ask again for every tuft, a few in each frame. */
    forget() { row.fill(0) },
    shift(x: number, z: number) { for (let i = 0; i < place.length; i += 4) { place[i] += x; place[i + 2] += z } },
    update(x: number, z: number, left: number, seen: Frustum, plant: Plant, zero: { x: number; y: number }): number {
      const w = cell * GROUP, ox = zero.x * per, oz = zero.y * per, gx = Math.floor((x / cell + ox) / GROUP), gz = Math.floor((z / cell + oz) / GROUP), half = groups >> 1; let count = 0
      if (amount < 0) amount = plantAmount.value
      amount += Math.min(0.01, Math.max(-0.01, plantAmount.value - amount)); const far = r.from ? r.from + (r.to - r.from) * (0.3 + 0.7 * amount) : r.to, thin = 256 * (0.4 + 0.6 * amount); reach.value[1] = far
      // groups by their distance: the nearest are filled first
      const order: [number, number, number][] = []
      for (let b = -half; b < groups - half; b++) for (let a = -half; a < groups - half; a++) { const cx = ((gx + a + 0.5) * GROUP - ox) * cell - x, cz = ((gz + b + 0.5) * GROUP - oz) * cell - z, d = Math.hypot(cx, cz); if (d < far + w * 0.71) order.push([d, gx + a, gz + b]) }
      order.sort((p, q) => p[0] - q[0])
      for (const [d, i, j] of order) {
        const slot = (((j % groups) + groups) % groups) * groups + (((i % groups) + groups) % groups), at = slot * each
        if (home[slot * 2] !== i || home[slot * 2 + 1] !== j) { home[slot * 2] = i; home[slot * 2 + 1] = j; row[slot] = 0; for (let k = 0; k < each; k++) place[(at + k) * 4 + 3] = 0; lows[slot * 2] = 1e9; lows[slot * 2 + 1] = -1e9 }
        while (row[slot] < GROUP && left > 0) {
          const q = row[slot]++; left -= GROUP
          for (let p = 0; p < GROUP; p++) {
            const ci = i * GROUP + p, cj = j * GROUP + q, id = hash(ci, cj, 31), k = at + q * GROUP + p
            plant(place, tone, k, (ci - ox + 0.5 + ((id & 255) / 255 - 0.5) * 0.7) * cell, (cj - oz + 0.5 + (((id >> 8) & 255) / 255 - 0.5) * 0.7) * cell, hash(id, 1), 1)
            const y = place[k * 4 + 1]; if (place[k * 4 + 3]) { if (y < lows[slot * 2]) lows[slot * 2] = y; if (y > lows[slot * 2 + 1]) lows[slot * 2 + 1] = y }
          }
        }
        // what lies wholly under the finer ring, or out of sight, is not given to the graphics card
        if (d < r.from - w * 0.71 - 2 || lows[slot * 2] > lows[slot * 2 + 1]) continue
        box.min.set((i * GROUP - ox) * cell - 1, lows[slot * 2], (j * GROUP - oz) * cell - 1); box.max.set(((i + 1) * GROUP - ox) * cell + 1, lows[slot * 2 + 1] + 1.2, ((j + 1) * GROUP - oz) * cell + 1); if (!seen.intersectsBox(box)) continue
        const [sa, ta] = [shown.array as Float32Array, tones.array as Uint8Array]
        for (let k = at * 4; k < (at + each) * 4; k += 4) if (place[k + 3] && last[k / 4 - at] < thin) { const o = count++ * 4; sa[o] = place[k]; sa[o + 1] = place[k + 1]; sa[o + 2] = place[k + 2]; sa[o + 3] = place[k + 3]; ta[o] = tone[k]; ta[o + 1] = tone[k + 1]; ta[o + 2] = tone[k + 2]; ta[o + 3] = tone[k + 3] }
      }
      for (const a of [shown, tones]) { a.clearUpdateRanges(); if (count) { a.addUpdateRange(0, count * 4); a.needsUpdate = true } }
      g.instanceCount = count; mesh.visible = count > 0
      return left
    },
  }
}
/** A few bent blades, 1 high. `aBlade`: direction it leans to, how far along the blade, and its own number. */
function tuft(r: Ring): { position: Float32Array; blade: Float32Array; index: Uint16Array } {
  const p: number[] = [], b: number[] = [], index: number[] = []
  for (let k = 0; k < r.blades; k++) {
    const a = k * 2.39996 + 0.4, d = r.cell * 0.52 * Math.sqrt((k + 0.4) / r.blades), x = Math.cos(a * 1.7) * d, z = Math.sin(a * 1.7) * d, h = 0.68 + 0.32 * (((k * 7) % 5) / 4), cx = Math.cos(a), cz = Math.sin(a), start = p.length / 3
    for (let s = 0; s <= r.segments; s++) { const t = s / (r.segments + 0.0), last = s === r.segments; for (const e of last ? [0] : [-1, 1]) { p.push(x - cz * e * r.wide * (1 - t * 0.35), t * h, z + cx * e * r.wide * (1 - t * 0.35)); b.push(cx, cz, t, k / r.blades) } }
    for (let s = 0; s < r.segments; s++) { const o = start + s * 2; if (s === r.segments - 1) index.push(o, o + 1, o + 2); else index.push(o, o + 1, o + 2, o + 2, o + 1, o + 3) }
  }
  return { position: new Float32Array(p), blade: new Float32Array(b), index: new Uint16Array(index) }
}
