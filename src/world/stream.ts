/**
 * Which land is needed around the person, how fine, and in which order. Pure logic: it draws nothing, loads nothing and has no clock, so a test walks 50 km in a second.
 * Everything is counted in squares of the whole Earth (tiles of zoom 15, with the part behind the comma). Far land comes in pieces of 8 x 8 squares: one far picture.
 */
export type Detail = 'near' | 'middle' | 'far'
export interface StreamSettings {
  near: number; middle: number
  /** Squares (not metres) up to which far land reaches. */
  far: number
  margin: number; asks: number
}
/** Squares along a side of a piece of far land. */
export const FAR = 8
export interface Job { key: string; far: boolean; x: number; y: number; detail: Detail }
interface Cell {
  key: string; far: boolean; x: number; y: number
  want: Detail; shown: Detail | null
  /** What is under way for it. */
  asked: Detail | null
  version: number
  /** Better data came: what is drawn has to be made again. */
  stale: boolean
  /** There is no land. */
  never: boolean
  tries: number
  /** Milliseconds before which nobody asks again. */
  again: number
  /** The smaller, the sooner. */
  due: number
}
/** `offline`: nobody answered, which says nothing about this land. `refused`: it could not be made now. `never`: there is none. `slower`: too many questions. */
export type Failure = 'offline' | 'refused' | 'never' | 'slower'
export const squareKey = (x: number, y: number) => `s${x}/${y}`
export const farKey = (x: number, y: number) => `f${x}/${y}`
/** So many of the questions are kept free for the squares next to the person. */
const SPARE = 2

export class Stream {
  private cells = new Map<string, Cell>()
  private silent = 0
  private until = 0
  private rest = 0
  private busy = 0
  private at = { x: 0, y: 0 }
  constructor(private set: StreamSettings) {}

  /** The person is at `u`, `v` and goes `du`, `dv` (a direction, `speed` in metres a second). Gives back what is not needed any more; `asked` says that its question can be stopped. */
  look(u: number, v: number, du = 0, dv = 0, speed = 0): { key: string; asked: boolean }[] {
    const { near, middle, far, margin: m } = this.set, x = Math.floor(u), y = Math.floor(v), gone: { key: string; asked: boolean }[] = []
    const low = { x: Math.floor(u - m), y: Math.floor(v - m) }, high = { x: Math.floor(u + m), y: Math.floor(v + m) }
    this.at = { x, y }
    // From 30 m a second on only the way counts; somebody who walks may turn round at any moment.
    const long = Math.hypot(du, dv) || 1, eager = Math.min(speed / 30, 1) * 0.6
    const ahead = (dx: number, dy: number) => { const d = Math.hypot(dx, dy); return d * (1 - (d ? (dx * du + dy * dv) / (d * long) : 0) * eager) }
    for (let ty = y - middle; ty <= y + middle; ty++) for (let tx = x - middle; tx <= x + middle; tx++) if (ty >= 0 && ty < 32768) this.open(squareKey(tx, ty), false, tx, ty)
    const from = (w: number) => Math.floor((w - far) / FAR), to = (w: number) => Math.floor((w + far) / FAR)
    for (let ty = from(v); ty <= to(v); ty++) for (let tx = from(u); tx <= to(u); tx++) if (ty >= 0 && ty < 32768 / FAR && away(u, v, tx, ty) <= far) this.open(farKey(tx, ty), true, tx, ty)
    for (const c of this.cells.values()) {
      if (c.far) {
        const d = away(u, v, c.x, c.y)
        if (d > far + 1) this.close(c, gone); else c.due = 3 + ahead((c.x + 0.5) * FAR - u, (c.y + 0.5) * FAR - v) * 0.1
        continue
      }
      const strict = Math.max(Math.abs(c.x - x), Math.abs(c.y - y))
      // The ring as it would be if the person stood a little nearer. What is drawn stays as it is for so long, else walking to and fro on an edge would load it again and again.
      const loose = Math.max(Math.min(Math.abs(c.x - low.x), Math.abs(c.x - high.x)), Math.min(Math.abs(c.y - low.y), Math.abs(c.y - high.y)))
      if (strict > middle && loose > middle) { this.close(c, gone); continue }
      c.want = strict <= near || (c.shown === 'near' && loose <= near) ? 'near' : 'middle'
      c.due = c.x === x && c.y === y ? -1 : ahead(c.x + 0.5 - u, c.y + 0.5 - v) + (c.want === 'near' ? 0 : 5)
    }
    return gone
  }
  private open(key: string, far: boolean, x: number, y: number) {
    if (!this.cells.has(key)) this.cells.set(key, { key, far, x, y, want: far ? 'far' : 'middle', shown: null, asked: null, version: 0, stale: false, never: false, tries: 0, again: 0, due: 0 })
  }
  private close(c: Cell, gone: { key: string; asked: boolean }[]) { this.cells.delete(c.key); if (c.asked) this.busy--; gone.push({ key: c.key, asked: !!c.asked }) }

  /**
   * What to ask for next, at the time `now` in milliseconds. It counts as asked from now on. While nobody answers, one question at a time tries whether somebody is there again;
   * only squares that are `kept` from before come without waiting.
   */
  next(now: number, kept: (x: number, y: number) => boolean = () => false): Job | null {
    if (this.busy >= this.set.asks) return null
    const pause = now < this.rest || (this.silent > 0 && (this.busy > 0 || now < this.until))
    let best: Cell | null = null
    for (const c of this.cells.values()) if (!c.asked && !c.never && c.again <= now && (c.stale || c.shown !== c.want) && (!best || c.due < best.due) && (!pause || (!c.far && !c.stale && kept(c.x, c.y)))) best = c
    if (!best || (best.want !== 'near' && this.busy >= this.set.asks - SPARE)) return null
    best.asked = best.want; this.busy++
    return { key: best.key, far: best.far, x: best.x, y: best.y, detail: best.want }
  }
  /** Is this land still wanted, now that it is here? */
  wants(key: string): boolean { return !!this.cells.get(key)?.asked }
  private free(key: string): Cell | null { const c = this.cells.get(key); if (!c?.asked) return null; c.asked = null; this.busy--; return c }
  /** It is in the scene now. */
  done(key: string, detail: Detail, version = 0, now = 0) {
    const c = this.free(key); if (!c) return
    c.shown = detail; c.tries = 0; c.stale = version < c.version
    // Something better was made while this one was on its way. A moment later it can be had.
    if (c.stale) c.again = now + 2000; else c.version = version
  }
  heard() { this.silent = 0 }
  /** Nobody answered, but this land was kept from before: the next questions wait a little. */
  silence(now: number) { this.silent = Math.min(this.silent + 1, 20); this.until = now + Math.min(500 * 2 ** this.silent, 8000) }
  failed(key: string, how: Failure, now: number, pause = 5000) {
    const c = this.free(key); if (!c) return
    if (how === 'offline') { this.silence(now); return }
    if (how === 'slower') { this.rest = now + pause; return }
    c.never = how === 'never'; c.tries++; c.again = now + 1000 * Math.min(2 ** c.tries, 120)
  }
  /** Better data came. What is drawn stays until the new one is ready. */
  better(x: number, y: number, version: number) { const c = this.cells.get(squareKey(x, y)); if (c && c.version < version) { c.version = version; c.never = false; c.again = 0; if (c.shown || c.asked) c.stale = true } }
  /** It was taken from what is kept while nobody answered: now somebody can say whether it is still the newest. */
  doubt(key: string) { const c = this.cells.get(key); if (c) c.stale = true }
  /** Ask at once: the internet is back. */
  wake() { this.until = 0; for (const c of this.cells.values()) c.again = 0 }

  shown(key: string): Detail | null { return this.cells.get(key)?.shown ?? null }
  quiet(): boolean { return this.silent > 0 }
  offline(): boolean { return this.silent > 1 }
  waiting(): number { return this.busy }
  /** Squares and pieces for each detail, and how many are still missing. */
  count(): Record<Detail | 'missing', number> { const n = { near: 0, middle: 0, far: 0, missing: 0 }; for (const c of this.cells.values()) { if (c.shown) n[c.shown]++; else if (!c.never) n.missing++ } return n }
  /** The square of the person and its neighbours. Failed: it was tried again and again, or nobody answers. */
  round(): { key: string; here: boolean; asked: boolean; failed: boolean }[] {
    const out = [], n = this.set.near
    for (let y = this.at.y - n; y <= this.at.y + n; y++) for (let x = this.at.x - n; x <= this.at.x + n; x++) { const key = squareKey(x, y), c = this.cells.get(key), here = c?.shown === 'near'; out.push({ key, here, asked: here || !!c?.asked || !!c?.tries, failed: !here && (!c || c.never || c.tries > 1 || this.silent > 2) }) }
    return out
  }
}
/** How far a piece of far land is from a point, in squares. */
function away(u: number, v: number, x: number, y: number): number { const d = (w: number, a: number) => Math.max(a * FAR - w, w - (a + 1) * FAR, 0); return Math.hypot(d(u, x), d(v, y)) }
