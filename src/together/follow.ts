/** Makes a smooth way out of the ten places a second that come from somebody else. What one sees is a quarter of a second old: so there is nearly always a next place to go to. Pure numbers, so that a test plays it. */
import type { Where } from './wire'

/** Milliseconds: how old the picture is, how long one goes on when nothing comes, and after which silence everything begins anew. */
const BEHIND = 230, ON = 250, ANEW = 20_000
/** So long the quickest message counts, in milliseconds, and so much faster or slower the picture may run to get to the right time: nobody sees 6 %. */
const LATELY = 4000, HURRY = 0.06
/** Squares of the map: farther than this in one step is a jump and not a way (about 25 m). */
const JUMP = 0.02
interface Point { t: number; w: Where }
/** Counts up each time somebody is suddenly at another place. */
export interface Seen extends Where { jumps: number }
export interface Track { add: (w: Where, now: number) => void; /** `side`: metres of a square. null: nothing is known yet. */ at: (now: number, side: number) => Seen | null; readonly last: Where | null }

const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), mix = (a: number, b: number, k: number) => a + (b - a) * k, swing = (a: number, b: number, k: number) => a + turn(b - a) * k

export function createTrack(): Track {
  let points: Point[] = [], ways: { at: number; d: number }[] = [], ahead = 0, shown = 0, looked = 0, heard = -Infinity, clock = 0, jumps = 0
  const still = (w: Where) => Math.abs(w.vx) + Math.abs(w.vz) < 0.05
  return {
    get last() { return points.at(-1)?.w ?? null },
    add(w, now) {
      const old = points.at(-1)
      // The clock of the other one begins at 0 again every 65 seconds.
      const step = old ? (w.time - old.w.time) & 65535 : 0
      if (!old || now - heard > ANEW || step > 32768 || old.w.what !== w.what || Math.hypot(w.x - old.w.x, w.y - old.w.y) > JUMP) {
        // Getting in and out is no jump for the eyes, but there is nothing to go through in between either.
        if (old && (old.w.what === 'nowhere' || now - heard > ANEW || Math.hypot(w.x - old.w.x, w.y - old.w.y) > JUMP)) jumps++
        clock = old ? clock + Math.max(1, Math.min(step, 1000)) : 0; points = [{ t: clock, w }]; ahead = shown = now - clock; ways = [{ at: now, d: ahead }]; looked = heard = now; return
      }
      heard = now; if (!step) return; clock += step
      // Who stands says so only once a second. The first step then began just now, and not a second ago.
      if (step > 250 && still(old.w)) points.push({ t: clock - 100, w: { ...old.w, time: 0 } })
      points.push({ t: clock, w }); if (points.length > 30) points.splice(0, points.length - 30)
      // The quickest way that a message took lately tells how the two clocks differ. When the line gets slower for good, that is known after some seconds.
      ways.push({ at: now, d: now - clock }); while (ways[0].at < now - LATELY) ways.shift(); ahead = Math.min(...ways.map((q) => q.d))
    },
    at(now, side) {
      if (!points.length) return null
      const may = Math.max(now - looked, 0) * HURRY, off = ahead - shown; looked = Math.max(looked, now); shown = Math.abs(off) > 1500 ? ahead : shown + Math.min(Math.max(off, -may), may)
      const t = now - shown - BEHIND; while (points.length > 2 && points[1].t <= t) points.shift()
      const [a, b] = points; if (t <= a.t && !b) return { ...a.w, jumps }
      if (!b || t >= b.t) {
        // Nothing new yet: go on a little as before, and then stand.
        const w = (b ?? a).w, s = Math.min(t - (b ?? a).t, ON) / 1000, ends = t - (b ?? a).t > ON; return { ...w, x: w.x + (w.vx * s) / side, y: w.y + (w.vz * s) / side, vx: ends ? 0 : w.vx, vz: ends ? 0 : w.vz, jumps }
      }
      const long = (b.t - a.t) / 1000, k = Math.min(Math.max((t - a.t) / (b.t - a.t), 0), 1), k2 = k * k, k3 = k2 * k, s = long / side
      // A curve that has the right speed at both ends, so that nobody stops for a moment at each place.
      const along = (p: number, v: number, q: number, u: number) => (2 * k3 - 3 * k2 + 1) * p + (k3 - 2 * k2 + k) * v * s + (3 * k2 - 2 * k3) * q + (k3 - k2) * u * s
      const p = a.w, q = b.w
      return { ...(k < 0.5 ? p : q), x: along(p.x, p.vx, q.x, q.vx), y: along(p.y, p.vz, q.y, q.vz), high: mix(p.high, q.high, k), heading: swing(p.heading, q.heading, k), look: swing(p.look, q.look, k), vx: mix(p.vx, q.vx, k), vz: mix(p.vz, q.vz, k), pitch: mix(p.pitch, q.pitch, k), roll: mix(p.roll, q.roll, k), bar: mix(p.bar, q.bar, k), deep: mix(p.deep, q.deep, k), jumps }
    },
  }
}
