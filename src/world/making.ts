/**
 * The making of the land: which part runs when. Pure logic without three.js, so it can be tested without pictures.
 * It hears in each frame what has arrived, and says how many metres each layer has come from the place. No layer starts before its data are there; the one before stays and shimmers.
 */
import { LAYERS, MADE, type Layer } from './parts'

/** All times, in seconds, and lengths, in metres. Change them here to make it slower or faster. */
export const TIMES = {
  /** How long each layer runs, and at which share of its run the next one may begin. */
  layers: {
    grid: { run: 1.7, next: 0.6 }, heights: { run: 1.7, next: 0.62 }, picture: { run: 1.9, next: 0.58 }, water: { run: 1, next: 0.4 },
    roads: { run: 1.4, next: 0.55 }, houses: { run: 1.6, next: 0.5 }, plants: { run: 1.4, next: 1 },
  } as Record<Layer, { run: number; next: number }>,
  /** When everything is there from the beginning, it takes no longer than this. */
  quick: 4,
  /** How far the layers run while one looks from above. The nearest edge of the 9 squares is just beyond, and the mist hides it. */
  reach: 1150,
  /** The heights and the picture have a wide soft front, so they must run further until the last point is done. */
  tail: { grid: 0, heights: 320, picture: 480, water: 0, roads: 0, houses: 0, plants: 0 } as Record<Layer, number>,
  /** After `done`, while the camera comes down: the mist opens and the layers run on to the far land. */
  open: 1.5, far: 22_000,
  /** A tap: what is there comes this quickly. */
  skip: 0.5,
  /** One line of text stays at least so long. */
  text: 0.5,
  /** Waiting longer than this is unusual. */
  slow: 20,
}
/** What is known so far. The numbers count as final when `all` is true. */
export interface Arrived { heights: boolean; picture: boolean; roads: number; houses: number; waters: number; plants: number; all: boolean; /** Something will not come: land with what is there. */ failed: boolean; /** Seconds since the first request. */ waited: number }
export interface Making {
  /** Metres that each layer has come: goes into look.made. */
  made: Record<Layer, number>
  text: string | null
  /** 0..1, how far the circling camera has come. 1 when the landing may begin. */
  camera: number
  /** The landing may begin. Go on calling until `over`, for the far land still comes out of the mist. */
  done: boolean
  /** It takes longer than usual: offer to wait or to go back. */
  slow: boolean
  /** Everything is at MADE: nothing more to do. */
  over: boolean
  /** For "less movement": how much a plain sheet in the colour of the haze still covers everything, 1..0. Always 0 otherwise. */
  veil: number
}
type Times = typeof TIMES

const many = (n: number, one: string, more: string) => (n === 1 ? `1 ${one}` : `${Math.round(n).toLocaleString('en-US')} ${more}`)
const doing: Record<Layer, (a: Arrived) => string> = {
  grid: () => 'Measuring the ground', heights: () => 'Reading the heights', picture: () => 'Laying the picture over the land',
  water: (a) => `Filling ${many(a.waters, 'river or pond', 'rivers and ponds')}`, roads: (a) => `Drawing ${many(a.roads, 'road', 'roads')}`,
  houses: (a) => `Building ${many(a.houses, 'house', 'houses')}`, plants: (a) => `Planting ${many(a.plants, 'tree', 'trees')}`,
}
const waiting: Record<Layer, string> = {
  grid: 'Measuring the ground', heights: 'Reading the heights', picture: 'Waiting for the picture of the land', water: 'Looking for rivers and ponds',
  roads: 'Looking for roads', houses: 'Looking for houses', plants: 'Looking for trees',
}
/** Starts quickly and ends softly. */
const soft = (p: number) => 1 - (1 - p) ** 1.7

export function createMaking({ calm = false, times = TIMES }: { calm?: boolean; times?: Times } = {}): { update: (dt: number, arrived: Arrived) => Making; skip: () => void } {
  /** Share of its run, 0..1, for each layer that has begun. Null: not yet. */
  const run = Object.fromEntries(LAYERS.map((l) => [l, null])) as Record<Layer, number | null>
  let pace = 0, skipped = false, done = false, after = 0, camera = 0, veil = calm ? 1 : 0, text: string | null = null, shown = Infinity, ended = 0
  const atDone = {} as Record<Layer, number>

  const there = (l: Layer, a: Arrived): boolean => l === 'grid' || (l === 'heights' ? a.heights : l === 'picture' ? a.picture : (l === 'water' ? a.waters : a[l]) > 0)
  /** Left out: it is known that this place has none, or it will not come any more. */
  const missing = (l: Layer, a: Arrived): boolean => !there(l, a) && (a.failed || (a.all && l !== 'heights'))
  const metres = (l: Layer): number => { const p = run[l]; return p === null ? 0 : soft(p) * (times.reach + times.tail[l]) }
  /** Seconds that the whole takes at its natural pace. */
  const whole = (a: Arrived): number => { let start = 0, end = 0; for (const l of LAYERS) { if (missing(l, a)) continue; end = Math.max(end, start + times.layers[l].run); start += times.layers[l].run * times.layers[l].next } return end }
  const say = (next: string | null, dt: number) => { shown += dt; if (next !== text && (shown >= times.text || next === null)) { text = next; shown = 0 } }
  const result = (made: Record<Layer, number>, a: Arrived): Making => ({
    made, text, camera, done, over: ended >= 1, veil, slow: !done && ((a.waited >= times.slow && !a.all) || (a.failed && !a.heights)),
  })
  const all = (value: number) => Object.fromEntries(LAYERS.map((l) => [l, value])) as Record<Layer, number>

  return {
    skip: () => { skipped = true },
    update(dt, a) {
      dt = Math.min(Math.max(dt, 0), 0.1)
      if (ended >= 1) return result(all(MADE), a)
      const lost = a.failed && !a.heights

      if (calm) {
        // no waves: all of it is put together behind a veil in the colour of the haze, and the veil fades
        const ready = a.heights && (skipped || a.failed || (a.picture && a.all))
        if (ready) { veil = Math.max(0, veil - dt / 0.6); camera = 1 - veil }
        done = ready && veil === 0; ended = done ? 1 : 0
        const next = LAYERS.find((l) => !there(l, a) && !missing(l, a))
        say(done || ready ? null : lost ? 'The land here could not be loaded' : waiting[next ?? 'picture'], dt)
        return result(all(a.heights ? MADE : 0), a)
      }

      // everything there in the first frame: it comes from the store, so it runs quicker
      if (!pace) pace = a.heights && a.picture && a.all ? Math.max(1, whole(a) / times.quick) : 1
      if (!done) {
        let before: Layer | null = null, running: Layer = 'grid', wait: Layer | null = null
        for (const l of LAYERS) {
          if (run[l] === null) {
            if (missing(l, a)) continue
            const p: number = before ? run[before]! : 1
            if (before && p < times.layers[before].next) break
            if (!there(l, a)) { wait = l; break }
            // what is left over of the frame belongs to the new layer, so that slow frames do not make it longer
            run[l] = before && p < 1 ? Math.max(0, ((p - times.layers[before].next) * times.layers[before].run) / times.layers[l].run) : 0
          } else run[l] = Math.min(1, run[l] + (dt * pace) / times.layers[l].run)
          before = running = l
        }
        // more squares may still bring more of a kind that has begun already: they simply appear behind its front
        const ready = LAYERS.every((l) => missing(l, a) || run[l] === 1), ground = a.heights && run.heights !== null
        done = !lost && ground && (ready || skipped)
        const share = LAYERS.reduce((s, l) => s + (run[l] ?? 0), 0) / Math.max(1, LAYERS.filter((l) => !missing(l, a)).length)
        // the camera never stands still while it waits: it comes ever more slowly nearer to where the making is
        camera = done ? 1 : Math.max(camera, Math.min(0.99, camera + (share * 0.97 + 0.03 - camera) * Math.min(1, dt * 2.5)))
        say(done ? null : lost ? 'The land here could not be loaded' : wait && run[before!]! >= Math.min(1, times.layers[before!].next + 0.2) ? waiting[wait] : doing[running](a), dt)
        const made = Object.fromEntries(LAYERS.map((l) => [l, metres(l)])) as Record<Layer, number>
        if (done) Object.assign(atDone, made)
        return result(made, a)
      }
      // the landing: what was made runs on into the far land, ever faster, until it is all there
      after += dt; ended = Math.min(1, after / (skipped ? Math.max(times.skip, times.open * 0.7) : times.open))
      if (ended >= 1) return result(all(MADE), a)
      const made = {} as Record<Layer, number>
      for (const l of LAYERS) { const from = Math.max(atDone[l], 1), quick = skipped ? Math.min(1, after / times.skip) : 1; made[l] = Math.max(from * (times.far / from) ** (ended ** 1.3), skipped ? quick * (times.reach + times.tail[l]) : 0) }
      return result(made, a)
    },
  }
}
