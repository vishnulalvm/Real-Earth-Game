/** How words stand over a head: in lines, for how long, and beside the words of others. Pure functions: the width of the letters comes from outside. */

const words = new Intl.Segmenter(undefined, { granularity: 'word' }), letters = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
const parts = (s: Intl.Segmenter, text: string) => [...s.segment(text)].map((p) => p.segment)
/** How many letters one sees: an emoji or a syllable of Malayalam is one. */
export const long = (text: string): number => parts(letters, text).length

/** Lines that fit. New lines begin at a space, and inside of something very long between its words (Thai and Japanese have no spaces) or, if nothing else helps, between two letters. What grows at the end never moves the lines before it. */
export function wrap(text: string, width: number, measure: (s: string) => number): string[] {
  const out: string[] = []; let line = ''
  const put = (piece: string, gap: string) => { const next = line ? line + gap + piece : piece; if (measure(next) <= width) { line = next; return true } return false }
  const force = (piece: string, gap: string, finer: (Intl.Segmenter | null)[]) => {
    if (put(piece, gap)) return; if (line && measure(piece) <= width) { out.push(line); line = piece; return }
    const s = finer[0]; if (!s) { if (line) out.push(line); line = piece; return }
    parts(s, piece).forEach((p, i) => force(p, i ? '' : gap, finer.slice(1)))
  }
  for (const w of text.trim().split(/\s+/)) if (w) force(w, ' ', [words, letters, null]); if (line) out.push(line); return out
}
/** The last lines, for the newest words count. Dots say that there was more. */
export function lastLines(text: string, width: number, measure: (s: string) => number, most = 3): string[] {
  const all = wrap(text, width, measure); if (all.length <= most) return all
  const shown = all.slice(-most); for (let first = `… ${shown[0]}`; ; first = `… ${first.slice(2).replace(/^\S+\s*/, '')}`) if (first.length < 3 || measure(first) <= width) { shown[0] = first.trim(); return shown }
}
/** Seconds that words stay after the last one of them came: time to read them. */
export const stays = (text: string): number => Math.min(6 + Math.max(0, long(text) - 40) * 0.05, 11)

/** A box on the screen, in points. `x`: its middle, `y`: its lower edge, counted from below. `was`: how far it stood from its place a moment ago. `hidden`: it had no place a moment ago. */
export interface Box { x: number; y: number; w: number; h: number; was?: { x: number; y: number }; hidden?: boolean }
export interface Room { left: number; right: number; low: number; high: number }
const meet = (a: Box, b: Box, gap: number) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 + gap - 0.01 && a.y < b.y + b.h + gap - 0.01 && b.y < a.y + a.h + gap - 0.01
/** So far down and to the side may words go. Farther down they would lie on a face, and farther aside nobody knows whose they are. */
const DOWN = 30, ASIDE = 250
/** Moves boxes so that one can read all of them: the first ones stand best, the others go above, beside or a little below them, whatever is nearest. Nothing stands outside of the room. Gives how far each one moves, or null when there is no place for it. */
export function stack(boxes: Box[], room: Room, gap = 5): ({ x: number; y: number } | null)[] {
  const done: Box[] = [], clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(v, b))
  return boxes.map((b) => {
    const left = room.left + b.w / 2, right = Math.max(room.right - b.w / 2, left), top = Math.max(room.high - b.h, room.low), x0 = clamp(b.x, left, right), y0 = clamp(b.y, room.low, top), /* so that it does not come and go */ far = b.hidden ? gap + 8 : gap; let best: Box | null = null, least = Infinity
    for (const x of [x0, ...done.flatMap((d) => [d.x - (d.w + b.w) / 2 - far, d.x + (d.w + b.w) / 2 + far])]) for (const y of [y0, ...done.flatMap((d) => [d.y + d.h + far, d.y - b.h - far])]) {
      // Below is the last choice. And what stands well already stays there.
      const cost = Math.abs(x - b.x) + Math.abs(y - b.y) * (y < y0 ? 4 : 1) + (b.was ? 0.5 * (Math.abs(x - b.x - b.was.x) + Math.abs(y - b.y - b.was.y)) : 0), to = { ...b, x, y }
      if (cost < least && x >= left - 0.01 && x <= right + 0.01 && y >= room.low && y <= top + 0.01 && y > y0 - DOWN && Math.abs(x - x0) < ASIDE && !done.some((d) => meet(d, to, far))) { best = to; least = cost }
    }
    if (!best) return null; done.push(best); return { x: best.x - b.x, y: best.y - b.y }
  })
}
/** Which of the names one can read: the first ones, and of the others those that lie over none of them and over no words. */
export function clear(names: Box[], words: Box[] = []): boolean[] {
  const done = [...words]; return names.map((n) => { const free = !done.some((d) => meet(d, n, n.hidden ? 1 : -4)); if (free) done.push(n); return free })
}
