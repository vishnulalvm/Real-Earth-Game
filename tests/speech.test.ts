/** What the page does with the speech program of the browser, which is only pretended here. */
import { expect, test } from 'vitest'
import { createListener, type Program, type Trouble } from '../src/speech/listen'
import { after, createSaying, joined, newest, type Heard } from '../src/speech/words'

const final = (text: string, sure = 0.9): Heard => ({ text, final: true, sure }), open = (text: string): Heard => ({ text, final: false, sure: 0.5 })

test('Chrome on Android calls every step final: the doubles are taken out', () => {
  expect(joined([final('hello', 0), final('hello how', 0), final('hello how are', 0), final('hello how are you', 0.92)])).toBe('hello how are you')
  // It hears better with more words, and then it changes the last one.
  expect(joined([final('I want two', 0), final('I want to go', 0), final('I want to go home', 0.9), final('now', 0), final('now please', 0.8)])).toBe('I want to go home now please'); expect(joined([final('hello how are you', 0), final('hello', 0)])).toBe('hello how are you')
  expect(joined([final('സുഖം', 0), final('സുഖം ആണോ', 0), final('സുഖം ആണോ നിങ്ങൾക്ക്', 0.9)])).toBe('സുഖം ആണോ നിങ്ങൾക്ക്'); expect(joined([final('Hello.', 0.9), final('hello, how', 0.9)])).toBe('hello, how')
})
test('on a computer the pieces belong one after the other', () => {
  expect(joined([final('hello there'), final(' how are you'), open(' I am'), open(' fine')])).toBe('hello there how are you I am fine'); expect(joined([final('I'), final(' It is late')])).toBe('I It is late'); expect(joined([final(''), final('  ')])).toBe(''); expect(joined([])).toBe('')
})
test('after a pause new words begin a new sentence, and without one it goes on', () => {
  const clock = { t: 0 }, s = createSaying(() => clock.t); expect(s.hear([open('hello')])).toEqual({ text: 'hello', end: false }); clock.t = 400; expect(s.hear([open('hello')])).toBeNull(); expect(s.hear([final('hello Ravi')])).toEqual({ text: 'hello Ravi', end: true }); expect(s.hear([final('hello Ravi')])).toBeNull()
  clock.t = 1500; expect(s.hear([final('hello Ravi'), open('how are')])!.text).toBe('hello Ravi how are'); clock.t = 6000; expect(s.hear([final('hello Ravi'), final('how are you')])!.text).toBe('you'); clock.t = 12_000; expect(s.hear([final('hello Ravi'), final('how are you'), open('come here')])!.text).toBe('come here')
  // The program stopped and was started again: in the middle of a sentence nothing is lost.
  clock.t = 12_800; s.anew(); expect(s.hear([open('to the river')])!.text).toBe('come here to the river'); clock.t = 20_000; s.anew(); expect(s.hear([open('good')])!.text).toBe('good')
  expect(after('Hello Ravi. How are you', 'hello ravi')).toBe('How are you'); expect(after('something else', 'hello ravi')).toBe('something else')
})
test('of a long speech the newest words are shown, whole ones, and the beginning does not move with each word', () => {
  const words = Array.from({ length: 90 }, (_, i) => `word${i}`), starts = new Set<string>(); for (let i = 1; i <= 90; i++) { const all = words.slice(0, i).join(' '), n = newest(all); expect(all.endsWith(n)).toBe(true); expect([...n].length).toBeLessThanOrEqual(140); expect(n).toMatch(/^word\d+( |$)/); starts.add(n.split(' ')[0]) } expect(starts.size).toBeLessThan(13)
  expect([...new Intl.Segmenter().segment(newest('👨‍👩‍👧'.repeat(300)))].every((s) => s.segment === '👨‍👩‍👧')).toBe(true)
})

/** A browser whose speech program does what the test says. */
function browser(more: { throws?: number } = {}) {
  const made: (Program & { did: string[] })[] = [], waits: { f: () => void; ms: number }[] = [], log: string[] = [], clock = { t: 0 }; let throws = more.throws ?? 0
  const l = createListener({
    make: () => { const did: string[] = [], p = { did, lang: '', continuous: false, interimResults: false, maxAlternatives: 0, onstart: null, onend: null, onspeechstart: null, onspeechend: null, onresult: null, onerror: null, start() { if (throws-- > 0) throw Error('InvalidStateError'); did.push('start') }, stop() { did.push('stop') }, abort() { did.push('abort') } } as Program & { did: string[] }; made.push(p); return p },
    language: () => 'ml-IN', clock: () => clock.t, later: (f, ms) => { const w = { f, ms }; waits.push(w); return () => { const i = waits.indexOf(w); if (i >= 0) waits.splice(i, 1) } },
    on: { state: (s) => log.push(s), words: (text, end) => log.push(`"${text}"${end ? '.' : ''}`), trouble: (t) => log.push(`! ${t}`), hears: () => {} },
  })
  const p = () => made.at(-1)!, next = () => { const w = waits.shift()!; clock.t += w.ms; w.f(); return w.ms }
  return { l, made, waits, log, clock, p, next, hear: (...r: Heard[]) => p().onresult!({ results: r.map((x) => ({ isFinal: x.final, 0: { transcript: x.text, confidence: x.sure } })) }), fails: (error: string, lived = 50) => { clock.t += lived; p().onerror!({ error }); p().onend?.() } }
}
test('it goes on as long as the button is on, also after a silence, and stops with a tap', () => {
  const b = browser(); b.l.start(); b.l.start(); expect(b.made.length).toBe(1); expect(b.p()).toMatchObject({ lang: 'ml-IN', continuous: true, interimResults: true }); b.p().onstart!(); b.hear(final('hello')); expect(b.log).toEqual(['starting', 'on', '"hello".'])
  for (let i = 0; i < 50; i++) { b.clock.t += 7000; b.p().onerror!({ error: 'no-speech' }); b.p().onend!(); expect(b.next()).toBe(150); b.p().onstart!() } expect(b.made.length).toBe(51); expect(b.log.filter((x) => x.startsWith('!'))).toEqual([])
  // The last words still come after the tap, and nothing begins again.
  b.l.stop(); expect(b.p().did).toEqual(['start', 'stop']); expect(b.log.at(-1)).toBe('off'); b.hear(final('bye')); expect(b.log.at(-1)).toBe('"bye".'); b.p().onend!(); expect(b.waits.length).toBe(0)
  b.l.start(); b.p().onstart!(); b.l.stop(true); expect(b.p().did.at(-1)).toBe('abort'); const n = b.log.length; b.hear(final('secret')); expect(b.log.length).toBe(n)
})
test('a program that fails at once is tried more and more slowly, and then no more', () => {
  const b = browser(); b.l.start(); const waits: number[] = []; for (let i = 0; i < 50 && b.l.wanted; i++) { b.fails('aborted'); if (b.waits.length) waits.push(b.next()) } expect(waits).toEqual([500, 1000, 2000, 4000, 8000, 8000]); expect(b.log.slice(-2)).toEqual(['off', '! broken'])
  const t = browser({ throws: 3 }); t.l.start(); for (let i = 0; i < 3; i++) t.next(); expect(t.p().did).toEqual(['start']); t.p().onstart!(); expect(t.log).toEqual(['starting', 'on'])
  // One good while, and the count begins anew.
  const c = browser(); c.l.start(); for (let i = 0; i < 40; i++) { c.fails('aborted'); c.next(); c.fails('no-speech', 6000); c.next() } expect(c.l.wanted).toBe(true)
})
test('each error gets its own answer', () => {
  const why = (error: string): Trouble | undefined => { const b = browser(); b.l.start(); b.fails(error); expect(b.waits.length).toBe(0); expect(b.l.wanted).toBe(false); return b.log.find((x) => x.startsWith('!'))?.slice(2) as Trouble }
  expect([why('not-allowed'), why('service-not-allowed'), why('audio-capture'), why('language-not-supported')]).toEqual(['refused', 'service', 'device', 'language'])
  const n = browser(); n.l.start(); for (let i = 0; i < 3; i++) { n.p().onstart!(); n.fails('network', 5000); expect(n.next()).toBeGreaterThan(150 + i * 300) } n.fails('network'); expect(n.log.slice(-2)).toEqual(['off', '! network'])
  const ok = browser(); ok.l.start(); for (let i = 0; i < 20; i++) { ok.p().onstart!(); ok.hear(final(`word ${i}`)); ok.fails('network', 5000); ok.next() } expect(ok.l.wanted).toBe(true)
  // It worked before, so it was not the visitor who said no: the phone wants a new tap.
  const again = browser(); again.l.start(); again.p().onstart!(); again.p().onend!(); again.next(); again.fails('not-allowed'); expect(again.log.at(-1)).toBe('! broken')
})
test('another language is used at once', () => {
  const b = browser(); b.l.renew(); expect(b.made.length).toBe(0); b.l.start(); b.p().onstart!(); const old = b.p(); b.l.renew(); expect(b.made.length).toBe(2); expect(old.did.at(-1)).toBe('abort'); old.onend!(); expect(b.waits.length).toBe(0); expect(b.p().did).toEqual(['start'])
})
