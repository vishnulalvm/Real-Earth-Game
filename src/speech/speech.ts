/** The microphone button and what comes from it: the browser writes down what is said, it stands over the visitor's head, and the people who are near read it. The voice goes to the maker of the browser and never to our server. */
import { stays } from '../together/lines'
import { act, say, ui } from '../ui/store'
import { hearing } from './hearing'
import { createListener, type Program, type Trouble } from './listen'

const HINTS: Record<Trouble | 'unsafe' | 'none', string> = {
  refused: 'The microphone is not allowed. Allow it for this page in your browser, then tap again.',
  service: 'Speech is switched off on this phone. Switch on dictation in its settings, then tap again.',
  device: 'No microphone was found, or another app is using it.',
  network: 'Speech needs the internet. Try again in a moment.',
  language: 'Your browser does not understand this language. Choose another one.',
  broken: 'The microphone stopped. Tap it to go on.',
  unsafe: 'The microphone works only when the address of the page begins with https.',
  none: 'This browser cannot write down speech. Try it in Chrome or Safari.',
}
type Maker = new () => Program
const maker = (): Maker | null => { const w = window as unknown as { SpeechRecognition?: Maker; webkitSpeechRecognition?: Maker }; return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null }

/** While the microphone is open the world is quieter, so that it does not listen to our own wind and engine. */
export const hush = (): number => (ui.get().mic === 'on' || ui.get().mic === 'starting' ? 0.4 : 1)

export function createSpeech({ tell }: { tell: (text: string, end: boolean) => void }): void {
  const safe = globalThis.isSecureContext, Maker = maker(); let gone = 0, language = ui.get().speaks
  const no = (why: keyof typeof HINTS) => say(HINTS[why], { stays: 8, ...(why === 'language' && { action: { label: 'Settings', run: () => ui.set({ panel: 'settings', hint: null }) } }) })
  const listener = Maker && safe ? createListener({
    make: () => new Maker(), language: () => ui.get().speaks,
    on: {
      hears: hearing.set,
      state(s) { ui.set({ mic: s }); if (s === 'on' && !localStorage.getItem('spoke')) { say('Speak now. Your browser writes it down, and people near you read it.', { stays: 7 }); try { localStorage.setItem('spoke', '1') } catch { /* fine */ } } },
      words(text, end) { if (ui.get().mode !== 'ground') return; ui.set({ heard: text }); tell(text, end); clearTimeout(gone); gone = window.setTimeout(() => ui.set({ heard: null }), stays(text) * 1000) },
      trouble(t) { if (t === 'refused' || t === 'service') ui.set({ mic: 'refused' }); no(t) },
    },
  }) : null
  if (!listener) ui.set({ mic: 'none' })
  act.mic = () => { if (!listener) return no(safe ? 'none' : 'unsafe'); if (ui.get().mode !== 'ground') return; if (listener.wanted) listener.stop(); else listener.start() }
  // Nobody is listened to who does not see the button.
  const off = () => listener?.stop(true)
  document.addEventListener('visibilitychange', () => { if (document.hidden) off() }); addEventListener('pagehide', off)
  ui.on(() => {
    const s = ui.get(); if (s.mode !== 'ground' || s.upright) { off(); if (s.heard !== null) { clearTimeout(gone); ui.set({ heard: null }) } }
    if (s.speaks !== language) { language = s.speaks; listener?.renew() }
  })
}
