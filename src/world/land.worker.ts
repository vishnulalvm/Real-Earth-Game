/** Fetches land, reads it and builds plain arrays, away from the thread that draws. */
import { farPicture, heightTiles, heightsAround } from '../data/far'
import { WATER } from '../data/pack'
import { browserStore, gate, getSquare, Trouble } from '../data/squares'
import { builders, farther } from './builders'
import { take, type Taken } from '../commons/taken'
import { farShape, levelsOf, middleShape, nearShapes, plainShape, FAR_CELLS, type Levels, type Shape } from './shapes'
import { FAR, type Failure } from './stream'

export interface Order { id: number; far: boolean; x: number; y: number; near: boolean; side: number; server: string; sure: boolean; /** Zoom of the far heights. */ zoom: number; asks: number; /** A near square gets a plain form too, see plainShape. */ plain: boolean; /** The ground is there already, only what stands on it is made anew. */ only?: boolean }
export type ToWorker = Order | { stop: number } | { /** What people changed in the plants and houses of the game: it counts for all orders that come after it. */ commons: Taken }
export interface Counts { [name: string]: number }
/** The ground of a square or a piece of far land. For a near square its package comes too. */
export interface GroundDone { id: number; is: 'ground'; shapes: Shape[]; levels: Levels | null; cover: { n: number; cells: Uint8Array } | null; version: number; size: number; asked: boolean; silent: boolean; faults: string[]; bytes?: ArrayBuffer; heights?: Float32Array; plain?: Shape; counts: Counts }
/** What stands on a near square. It comes a little after its ground. */
export interface ThingsDone { id: number; is: 'things'; things: Record<string, unknown>; counts: Counts; faults: string[] }
export interface NotDone { id: number; is: 'failed'; how: Failure; why: string; pause: number }
export type FromWorker = GroundDone | ThingsDone | NotDone

const post = (m: FromWorker, transfer: Transferable[] = []) => (self as unknown as Worker).postMessage(m, transfer)
const running = new Map<number, AbortController>(), store = browserStore()
let through: ReturnType<typeof gate> | null = null, tiles: ReturnType<typeof heightTiles> | null = null
const buffers = (shapes: Shape[], levels: Levels | null) => [...shapes.flatMap((s) => [s.position.buffer, s.normal.buffer]), ...(levels?.data.map((d) => d.buffer) ?? [])] as Transferable[]
const rgba = (rgb: Uint8Array) => { const out = new Uint8Array((rgb.length / 3) * 4); for (let i = 0, k = 0; i < rgb.length; i += 3, k += 4) { out[k] = rgb[i]; out[k + 1] = rgb[i + 1]; out[k + 2] = rgb[i + 2]; out[k + 3] = 255 } return out }

async function square(o: Order, signal: AbortSignal) {
  const { pack, asked, silent } = await through!(() => getSquare(o.server, o.x, o.y, o.sure, store, signal)); signal.throwIfAborted()
  // One damaged part does not take the others with it: the ground is there without its roads.
  const faults: string[] = [], safe = <T>(what: string, or: T, work: () => T): T => { try { return work() } catch (e) { faults.push(`${what}: ${(e as Error).message}`); return or } }
  const h = pack.heights(), pic = pack.picture(), cover = safe('ground cover', null, () => pack.cover()), square = pic && pic.width === pic.height ? levelsOf(rgba(pic.rgb), pic.width) : null
  const counts: Counts = {}, common = { id: o.id, is: 'ground' as const, levels: square, faults, version: pack.version, size: pack.bytes.byteLength, asked, silent, counts }
  if (!o.near) {
    const sea = safe('waters', undefined, () => pack.waters().find((w) => w.kind === WATER.sea)), shapes = [middleShape(h, pack.n, o.side, sea?.level)]
    if (!o.only) post({ ...common, shapes, cover: cover && { n: cover.n, cells: cover.cells.slice() } }, buffers(shapes, square))
    return stand(farther)
  }
  counts.roads = safe('roads', 0, () => pack.roads().length); counts.houses = safe('houses', 0, () => pack.houses().length); counts.waters = safe('waters', 0, () => pack.waters().length)
  if (!o.only) { const shapes = nearShapes(h, pack.n, o.side), plain = o.plain ? plainShape(h, pack.n, o.side) : undefined; post({ ...common, shapes, cover: cover && { n: cover.n, cells: cover.cells.slice() }, bytes: pack.bytes, heights: h, plain }, buffers(plain ? [...shapes, plain] : shapes, square)) }
  await stand(o.plain ? { ...builders, ...farther } : builders)

  /** Builds what stands on the square, one kind after the other. */
  async function stand(list: typeof builders): Promise<void> {
    const told = faults.length, things: Record<string, unknown> = {}, more: Counts = {}, transfer: Transferable[] = []
    for (const [name, build] of Object.entries(list)) {
      // A pause before each, so that the ground of other squares does not wait for the houses of this one.
      await new Promise((go) => { setTimeout(go) }); signal.throwIfAborted()
      safe(name, null, () => { const b = build(pack, o.side); things[name] = b.data; transfer.push(...b.transfer); if (b.count !== undefined) more[name] = b.count; return null })
    }
    post({ id: o.id, is: 'things', things, counts: more, faults: faults.slice(told) }, [...new Set(transfer)])
  }
}

async function far(o: Order, signal: AbortSignal) {
  tiles ??= heightTiles(o.server, o.zoom)
  // How many points of the heights lie along a side of this piece, and which tiles they and their neighbours are in.
  const wide = (256 * FAR * 2 ** o.zoom) / 32768, step = wide / FAR_CELLS, x0 = o.x * wide, y0 = o.y * wide, own = { x: Math.floor(x0 / 256), y: Math.floor(y0 / 256) }, need = new Map<string, Float32Array | null>()
  const picture = through!(() => farPicture(o.server, 15 - Math.log2(FAR), o.x, o.y, signal)).then((p) => p, (e: unknown) => { if (signal.aborted || (e as Trouble).how !== 'never') throw e; return null })
  const asked: Promise<unknown>[] = [picture]
  for (let ty = Math.floor((y0 - 2 * step - 1) / 256); ty * 256 <= y0 + wide + 2 * step; ty++) for (let tx = Math.floor((x0 - 2 * step - 1) / 256); tx * 256 <= x0 + wide + 2 * step; tx++) {
    const mine = tx === own.x && ty === own.y, one = through!(() => tiles!(tx, ty))
    asked.push((mine ? one : one.catch(() => null)).then((t) => { need.set(`${tx}/${ty}`, t) }))
  }
  await Promise.all(asked); signal.throwIfAborted()
  const pixels = await picture, metres = heightsAround(need, own), corner = (i: number, j: number) => metres(x0 + i * step, y0 + j * step), sea = pixels ? seaIn(pixels, corner) : () => false
  const shapes = [farShape((i, j) => { const h = corner(i, j); return h < 0 && sea(i, j) ? 0 : h }, o.side)], levels = pixels ? levelsOf(pixels, 256) : null
  post({ id: o.id, is: 'ground', shapes, levels, cover: null, version: 0, size: 0, asked: true, silent: false, counts: {}, faults: [] }, buffers(shapes, levels))
}
/** The heights have the floor of the sea. Where the picture is blue it is drawn at 0, but not in a hollow below the sea, such as at the Dead Sea, where dry land lies deep too. */
function seaIn(p: Uint8Array, h: (i: number, j: number) => number): (i: number, j: number) => boolean {
  const blue = (i: number, j: number) => { const a = (Math.min(Math.max(j * 2, 0), 255) * 256 + Math.min(Math.max(i * 2, 0), 255)) * 4; return p[a + 2] > p[a] + 8 && p[a] < 90 }
  let dry = 0
  for (let j = 0; j < FAR_CELLS; j += 4) for (let i = 0; i < FAR_CELLS; i += 4) if (h(i, j) < -30 && !blue(i, j)) dry++
  return dry > 10 ? () => false : blue
}

self.onmessage = async ({ data }: MessageEvent<ToWorker>) => {
  if ('stop' in data) { running.get(data.stop)?.abort(); return }
  if ('commons' in data) { take(data.commons); return }
  const stop = new AbortController(); running.set(data.id, stop); through ??= gate(data.asks)
  try { await (data.far ? far : square)(data, stop.signal) } catch (e) {
    if (!stop.signal.aborted) post({ id: data.id, is: 'failed', why: (e as Error).message, ...(e instanceof Trouble ? { how: e.how, pause: e.pause } : { how: 'refused' as const, pause: 0 }) })
  } finally { running.delete(data.id) }
}
