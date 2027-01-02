/** Which plant stands where. The same square always gets the same plants: every number comes from the tile and the cell. Runs in the worker, without pictures. */
import { COVER, heightIn, type Pack } from '../data/pack'
import { placeAt } from '../world/geo'
import { BLOCKS, type PlantData, type Rows } from './data'
import { coverAt, Fields } from './fields'
import { BY_HOUSE, BY_ROAD, BY_WATER, Mask, NARROW, nearThings, NO_TREE } from './mask'
import { clamp, hash, patches } from './random'
import { addedAt, byNumber, pictureAt, regionOf, treeLine, type Round } from './regions'
import { FORMS, formsOf, TEA, type Kind } from './shapes'

/** At most so many plants on one square, rows of tea not counted. */
export const MOST = 13_000
const TINY = 1 / 4294967296
/** The picture decides here, since the map often knows little about open land. */
const OPEN = new Set<number>([COVER.unknown, COVER.farmland, COVER.grass, COVER.scrub, COVER.bare, COVER.sand, COVER.rock])

export function plantsOf(pack: Pack, side: number): PlantData {
  const region = regionOf(pack), middle = placeAt({ x: pack.x + 0.5, y: pack.y + 0.5 }), mask = new Mask(pack, side), near = nearThings(pack, side), fields = new Fields(pack, side, region.rice), cover = pack.cover(), h = pack.heights(), n = pack.n, line = treeLine(placeAt({ x: pack.x, y: pack.y + 0.5 }).lat)
  const px: number[] = [], py: number[] = [], pz: number[] = [], sizes: number[] = [], forms: number[] = [], more: number[] = [], tile = hash(pack.x, pack.y, 77)
  // who stands near: lists of plants in cells of 8 m
  const wide = Math.ceil(side / 8) + 1, head = new Int32Array(wide * wide).fill(-1), next: number[] = [], room: number[] = []
  const free = (x: number, z: number, r: number) => {
    const i = (x / 8) | 0, j = (z / 8) | 0
    for (let b = Math.max(0, j - 1); b <= Math.min(wide - 1, j + 1); b++) for (let a = Math.max(0, i - 1); a <= Math.min(wide - 1, i + 1); a++) for (let k = head[b * wide + a]; k >= 0; k = next[k]) { const d = Math.min(8, Math.max(r, room[k])), dx = px[k] - x, dz = pz[k] - z; if (dx * dx + dz * dz < d * d * 0.8) return false }
    return true
  }
  /** `pick`: the forms, and how large a part of the plants each list of them gets. `share` thins all of it out. */
  const sow = (round: Round, seed: number, pick: [number[], number][], share = 1, low_ = -Infinity, high_ = Infinity) => {
    const cells = Math.floor(side / round.every), step = side / cells, on = byNumber(round.on), all = pick.reduce((s, k) => s + k[1], 0), most = Math.max(...on, round.house ?? 0, round.road ?? 0, round.bank ?? 0) * 1.3 * share
    for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) {
      const a = hash(seed, i, j), r = a * TINY; if (r >= most) continue
      const x = (i + 0.06 + 0.88 * hash(a, 1) * TINY) * step, z = (j + 0.06 + 0.88 * hash(a, 2) * TINY) * step
      // the edge of a cell of the map would be seen as a straight row of trees, so the cell is asked a little beside the place
      const shake = hash(a, 3), c = coverAt(cover!, (x + ((shake & 255) / 255 - 0.5) * 18) / side, (z + (((shake >> 8) & 255) / 255 - 0.5) * 18) / side), by = near.cells[Math.min(near.n - 1, ((z / side) * near.n) | 0) * near.n + Math.min(near.n - 1, ((x / side) * near.n) | 0)]
      let p = on[c]
      if (c !== COVER.water) { if (by & BY_HOUSE && round.house) p = Math.max(p, round.house); if (by & BY_ROAD && round.road) p = Math.max(p, round.road); if (by & BY_WATER && round.bank) p = Math.max(p, round.bank) }
      p *= share
      if (r >= p * 1.3) continue
      const pic = pictureAt(pack, x / side, z / side)
      if (pic && OPEN.has(c) && !(by & BY_HOUSE)) p *= (0.3 + clamp((pic.green + 0.005) / 0.05)) * (pic.bright > 0.88 ? 0.3 : 1) // white sand, salt or snow: next to nothing
      // here and there a clearing
      p *= 0.72 + 0.56 * patches(x / 34, z / 34, seed)
      if (r >= p) continue
      const m = mask.at(x, z); if (m >= NO_TREE) continue
      const field = fields.at(x, z); if (field && !(by & (BY_WATER | BY_ROAD)) && (field.edge > 0.9 || r > p * 0.35)) continue
      if (field && field.edge > 0.9) continue
      let q = (hash(a, 4) * TINY * 0.6 + patches(x / 26 + 7, z / 26, seed) * 0.4) * all, k = 0; while (k < pick.length - 1 && q > pick[k][1]) q -= pick[k++][1]
      const list = pick[k][0], form = list[hash(a, 5) % list.length], { kind, low } = FORMS[form], size = round.size[0] + (round.size[1] - round.size[0]) * hash(a, 6) * TINY
      if (m === NARROW && FORMS[form].wide * size > 2.6 && kind !== 'coconut') continue
      const u = x / side, v = z / side, y = heightIn(h, n, u, v), e = 4 / side, slope = Math.hypot(heightIn(h, n, u + e, v) - heightIn(h, n, u - e, v), heightIn(h, n, u, v + e) - heightIn(h, n, u, v - e)) / 8
      if (slope > (low ? 1.3 : 0.9) || (!low && y > line) || y < low_ || y > high_ || !free(x, z, round.apart)) continue
      const cell = ((z / 8) | 0) * wide + ((x / 8) | 0); next.push(head[cell]); head[cell] = px.length; room.push(round.apart * 0.6)
      const b = hash(a, 7); px.push(x); py.push(y - slope * FORMS[form].trunk); pz.push(z); sizes.push(size); forms.push(form); more.push(b & 255, (b >> 8) & 255, (b >> 16) & 255, (b >> 24) & 255)
    }
  }
  if (cover) {
    for (const { a, share } of addedAt(middle.lat, middle.lon)) sow(a.round, hash(tile, a.seed, 5), [[a.forms, 1]], share, a.low, a.high)
    region.rounds.forEach((round, turn) => sow(round, hash(tile, turn, 3), (Object.entries(round.kinds) as [Kind, number][]).map(([k, n]) => [formsOf(k), n])))
  }
  // too many: leave some out everywhere
  const keep = Math.min(1, MOST / Math.max(1, px.length)) * 4294967296, all = px.flatMap((_, i) => (hash(tile, i, 8) < keep ? [i] : [])), small = (i: number) => FORMS[forms[i]].low, who = [...all.filter((i) => !small(i)), ...all.filter(small)]
  const w = side / BLOCKS, blockAt = (x: number, z: number) => Math.min(BLOCKS - 1, (z / w) | 0) * BLOCKS + Math.min(BLOCKS - 1, (x / w) | 0), plants = rows(who.map((i) => blockAt(px[i], pz[i]))), form = new Uint8Array(who.length)
  who.forEach((i, k) => { const at = plants.at[k]; plants.place.set([px[i], py[i], pz[i], sizes[i]], at * 4); for (let q = 0; q < 4; q++) plants.more[at * 4 + q] = more[i * 4 + q]; form[at] = forms[i] })
  const tall = new Uint32Array(BLOCKS * BLOCKS); who.forEach((i, k) => { if (!small(i)) { const b = blockAt(px[i], pz[i]); tall[b] = Math.max(tall[b], plants.at[k] - plants.starts[b] + 1) } })
  const trunks: number[] = [], trunkStarts = new Uint32Array(BLOCKS * BLOCKS + 1)
  for (let b = 0; b < BLOCKS * BLOCKS; b++) { for (let k = plants.starts[b]; k < plants.starts[b + 1]; k++) { const t = FORMS[form[k]].trunk; if (t) trunks.push(plants.place[k * 4], plants.place[k * 4 + 2], t * plants.place[k * 4 + 3]) } trunkStarts[b + 1] = trunks.length / 3 }
  const high = new Float32Array(BLOCKS * BLOCKS * 2), part = (n - 1) / BLOCKS
  for (let b = 0; b < BLOCKS * BLOCKS; b++) { let lo = 1e9, hi = -1e9; for (let j = 0; j <= part; j += 2) for (let i = 0; i <= part; i += 2) { const y = h[(Math.floor(b / BLOCKS) * part + j + 1) * (n + 2) + (b % BLOCKS) * part + i + 1]; if (y < lo) lo = y; if (y > hi) hi = y } high[b * 2] = lo; high[b * 2 + 1] = hi }
  return { side, plants: { starts: plants.starts, place: plants.place, more: plants.more, form }, tall, tea: teaOf(pack, side, mask, tile, region.name === 'hills'), fields: fields.carpets(mask), trunks: new Float32Array(trunks), trunkStarts, high }
}

/** Room for things that are sorted by block: `at` tells where each one goes. */
function rows(blocks: number[]): Rows & { at: Uint32Array } {
  const starts = new Uint32Array(BLOCKS * BLOCKS + 1), at = new Uint32Array(blocks.length); for (const b of blocks) starts[b + 1]++
  for (let b = 0; b < BLOCKS * BLOCKS; b++) starts[b + 1] += starts[b]
  const next = starts.slice(); blocks.forEach((b, i) => { at[i] = next[b]++ })
  return { starts, at, place: new Float32Array(blocks.length * 4), more: new Uint8Array(blocks.length * 4) }
}

/** Rows of tea along the slope, in gardens of about 60 m with paths between them for the pickers. */
function teaOf(pack: Pack, side: number, mask: Mask, tile: number, farmland: boolean): Rows {
  const cover = pack.cover(), h = pack.heights(), out: number[] = [], more: number[] = [], blocks: number[] = [], gardens = Math.round(side / 60), g = side / gardens, w = side / BLOCKS, y = (x: number, z: number) => heightIn(h, pack.n, x / side, z / side)
  const isTea = (x: number, z: number) => { const c = coverAt(cover!, x / side, z / side); return c === COVER.tea || (farmland && c === COVER.farmland && y(x, z) > 1000) }
  if (cover) for (let b = 0; b < gardens; b++) for (let a = 0; a < gardens; a++) {
    const mx = (a + 0.5) * g, mz = (b + 0.5) * g; let some = false; for (let q = 0; q < 16 && !some; q++) some = isTea((a + ((q % 4) + 0.5) / 4) * g, (b + (Math.floor(q / 4) + 0.5) / 4) * g); if (!some) continue
    const turn = Math.atan2(y(mx, mz + 16) - y(mx, mz - 16), y(mx + 16, mz) - y(mx - 16, mz)) + Math.PI / 2, c = Math.cos(turn), s = Math.sin(turn), far = g * 0.72, seed = hash(tile, a, b, 21)
    for (let row = -Math.ceil(far / 2); row <= far / 2; row++) for (let col = -Math.ceil(far / TEA.long); col <= far / TEA.long; col++) {
      const v = row * 2 + Math.sin(col * 0.7 + (seed & 7)) * 0.5, u = (col + (row & 1) * 0.5) * (TEA.long - 0.15), x = mx + u * c - v * s, z = mz + u * s + v * c
      if (Math.abs(x - mx) > g / 2 - 0.9 || Math.abs(z - mz) > g / 2 - 0.9 || x < 1 || z < 1 || x > side - 1 || z > side - 1 || !isTea(x, z)) continue
      const ex = (c * TEA.long) / 2, ez = (s * TEA.long) / 2; if (mask.at(x, z) >= NO_TREE || mask.at(x + ex, z + ez) >= NO_TREE || mask.at(x - ex, z - ez) >= NO_TREE) continue
      const y0 = y(x - ex, z - ez), y1 = y(x + ex, z + ez), slope = (y1 - y0) / TEA.long; if (Math.abs(slope) > 0.65) continue
      // the bent row is not turned with its bend: half a metre in six is not seen
      const r = hash(seed, row, col); out.push(x, Math.min(y(x, z), (y0 + y1) / 2 + 0.12), z, 0.94 + (r & 15) * 0.008); more.push(Math.round((((turn / 6.2832) % 1) + 1) * 256) & 255, 70 + ((r >> 4) & 63), 96 + ((r >> 10) & 63), Math.round((slope / 1.4 + 0.5) * 255)); blocks.push(Math.min(BLOCKS - 1, (z / w) | 0) * BLOCKS + Math.min(BLOCKS - 1, (x / w) | 0))
    }
  }
  const all = rows(blocks); blocks.forEach((_, i) => { const k = all.at[i] * 4; for (let q = 0; q < 4; q++) { all.place[k + q] = out[i * 4 + q]; all.more[k + q] = more[i * 4 + q] } })
  return { starts: all.starts, place: all.place, more: all.more }
}
