/** From what the speech program gives to what stands over the head. Pure functions: the clock comes from outside. */

/** One result of the program. `sure`: how sure it is, 0..1. */
export interface Heard { text: string; final: boolean; sure: number }
/** So many letters others get to see, and milliseconds without a new word after which a new sentence begins. */
export const MOST = 140, PAUSE = 3000

const plain = (s: string) => s.toLocaleLowerCase().replace(/[\p{P}\p{S}]/gu, '').replace(/\s+/g, ' ').trim()
const common = (a: string, b: string) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return i }

/** All results in one line. Chrome on Android calls each step final ("hello", "hello how", "hello how are you"), and then it is not sure at all of them: so what only grows or corrects the one before takes its place. */
export function joined(list: Heard[]): string {
  const out: { text: string; loose: boolean }[] = []
  for (const r of list) {
    const text = r.text.trim(); if (!text) continue; const last = out.at(-1), a = last ? plain(last.text) : '', b = plain(text), loose = r.final && r.sure === 0
    if (last && last.loose && a.startsWith(b)) continue
    if (last && (b === a || b.startsWith(`${a} `) || (last.loose && common(a, b) >= Math.min(a.length, b.length) / 2))) out[out.length - 1] = { text, loose }; else out.push({ text, loose })
  }
  return out.map((o) => o.text).join(' ')
}
/** What comes after words that were shown already. The program may write them a little differently the second time. */
export function after(whole: string, done: string): string {
  if (!done) return whole; if (whole.startsWith(done)) return whole.slice(done.length).trim()
  const all = whole.split(/\s+/), old = done.split(/\s+/); let same = 0; while (same < old.length && same < all.length && plain(old[same]) === plain(all[same])) same++
  return same >= old.length * 0.6 ? all.slice(old.length).join(' ') : whole
}
const letters = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
/** The newest words. It goes on in steps of some words, so that the lines over the head do not jump with each new one. */
export function newest(text: string, most = MOST): string {
  const all = [...letters.segment(text)]; if (all.length <= most) return text
  const from = all[Math.min(Math.ceil((all.length - most) / 50) * 50, all.length - 1)].index, space = text.slice(from).search(/\s/); return text.slice(space < 0 || space > 40 ? from : from + space).trim()
}

/** One sentence that grows until there was a pause. It goes on when the program stops and is started again in the middle of it. */
export function createSaying(clock: () => number) {
  let text = '', ended = false, last = -Infinity, kept = '', done = '', before = ''
  return {
    /** All results of the program since it was started. null: nothing new. */
    hear(list: Heard[]): { text: string; end: boolean } | null {
      const whole = joined(list), now = clock(), end = !!list.at(-1)?.final
      if (text && now - last > PAUSE && plain(whole) !== plain(before)) { done = before; kept = '' }
      before = whole; const next = [kept, after(whole, done)].filter(Boolean).join(' '); if (!next || (next === text && (ended || !end))) return null
      if (next !== text) last = now; text = next; ended = end; return { text: newest(next), end }
    },
    /** The program begins anew, with an empty list. */
    anew() { kept = clock() - last < PAUSE ? text : ''; if (!kept) text = ''; done = before = '' },
  }
}
