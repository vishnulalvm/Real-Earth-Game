/** Keeps the speech program of the browser running while the button is on. It stops by itself after a silence, and for many other reasons: here stands what to do then. It knows nothing of the page, so that a test plays it. */
import { createSaying, type Heard } from './words'

/** The part of SpeechRecognition that is used. */
export interface Program {
  lang: string; continuous: boolean; interimResults: boolean; maxAlternatives: number
  onstart: (() => void) | null; onend: (() => void) | null; onspeechstart: (() => void) | null; onspeechend: (() => void) | null
  onresult: ((e: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string; confidence: number } }> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  start: () => void; stop: () => void; abort: () => void
}
/** Why it does not go on. 'refused': the visitor said no. 'service': the phone has speech switched off. 'device': no microphone. 'broken': it stops again and again, or the browser wants a new tap. */
export type Trouble = 'refused' | 'service' | 'device' | 'network' | 'language' | 'broken'
export interface On { state: (s: 'off' | 'starting' | 'on') => void; words: (text: string, end: boolean) => void; trouble: (t: Trouble) => void; /** Somebody is speaking just now. */ hears: (on: boolean) => void }
const ENDS: Record<string, Trouble> = { 'not-allowed': 'refused', 'service-not-allowed': 'service', 'audio-capture': 'device', 'language-not-supported': 'language' }
/** Milliseconds: a program that lived so long was well. And so often it may fail at once, or not reach its server, before we give up. */
const WELL = 1500, TRIES = 6, NETS = 4

export function createListener({ make, language, on, clock = () => performance.now(), later = (f, ms) => { const id = setTimeout(f, ms); return () => clearTimeout(id) } }: { make: () => Program; language: () => string; on: On; clock?: () => number; later?: (f: () => void, ms: number) => () => void }) {
  const saying = createSaying(clock); let now: Program | null = null, want = false, worked = false, tries = 0, nets = 0, wait = () => {}
  function end(t?: Trouble): void { const p = now; want = false; now = null; wait(); try { p?.abort() } catch { /* it was over already */ } on.hears(false); on.state('off'); if (t) on.trouble(t) }
  /** Once more after a pause: a short one when all was well, and a longer one each time when not. */
  function again(): void { const bad = Math.max(tries, nets); if (tries > TRIES) return end('broken'); wait = later(begin, bad ? Math.min(8000, 250 * 2 ** bad) : 150) }
  function begin(): void {
    let p: Program; try { p = make() } catch { return end('broken') } let born = clock(), good = false; now = p
    p.lang = language(); p.continuous = true; p.interimResults = true; p.maxAlternatives = 1; saying.anew()
    p.onstart = () => { born = clock(); if (now !== p || !want) return; worked = true; on.state('on') }
    p.onspeechstart = () => { if (now === p) on.hears(true) }; p.onspeechend = () => { if (now === p) on.hears(false) }
    // The last words may still come after a tap on the button.
    p.onresult = ({ results }) => { if (now !== p) return; good = true; nets = 0; const s = saying.hear(Array.from(results, (r): Heard => ({ text: r[0]?.transcript ?? '', final: r.isFinal, sure: r[0]?.confidence ?? 0 }))); if (s) { if (want) on.hears(true); on.words(s.text, s.end) } }
    p.onerror = ({ error }) => {
      if (now !== p || !want) return
      // A silence and a stop from outside are nothing bad: it ends, and is started again. So does one that we do not know.
      if (error === 'network') { if (++nets >= NETS) end('network'); return } const t = ENDS[error]; if (!t) return
      // Some phones want a new tap for each start. Then it was not the visitor who said no.
      end(t === 'refused' && worked ? 'broken' : t)
    }
    p.onend = () => { if (now !== p) return; now = null; on.hears(false); if (!want) return; if (good || clock() - born > WELL) tries = 0; else tries++; again() }
    try { p.start() } catch { now = null; tries++; again() }
  }
  return {
    get wanted() { return want },
    /** Only from a tap: many browsers ask the visitor then. */
    start() { if (want) return; const p = now; now = null; try { p?.abort() } catch { /* it was over already */ } want = true; worked = false; tries = nets = 0; on.state('starting'); begin() },
    /** After a tap: what was said last is still written down. `atOnce`: nothing any more. */
    stop(atOnce = false) { if (atOnce || !now) { if (want || now) end(); return } want = false; wait(); on.hears(false); on.state('off'); try { now.stop() } catch { now = null } },
    /** Another language was chosen. */
    renew() { if (!want) return; const p = now; now = null; wait(); try { p?.abort() } catch { /* it was over already */ } tries = nets = 0; begin() },
  }
}
