/** The button that switches the microphone on and off, and what is said when there is no head over which it could stand. */
import './mic.css'
import { createPortal } from 'react-dom'
import { useHearing } from '../speech/hearing'
import { LANGUAGES, own } from '../speech/languages'
import { act, ui, useUI } from './store'

const Symbol = ({ off }: { off: boolean }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="9" y="3.200" width="6" height="11" rx="3" /><path d="M5.800 11.400a6.200 6.200 0 0 0 12.400 0M12 17.600v3.200M9 20.800h6" />{off && <path d="M4.500 4.500l15 15" />}
  </svg>
)
export function MicButton() {
  const mic = useUI((s) => s.mic), ground = useUI((s) => s.mode === 'ground'), hears = useHearing(), on = mic === 'on' || mic === 'starting', words = on ? 'Stop speaking' : 'Speak'
  if (!ground) return null
  return (
    <>
      <button type="button" className={`round mic ${mic}${hears ? ' hears' : ''}`} aria-pressed={on} aria-label={words} title={mic === 'refused' ? 'Speak: the microphone is not allowed' : mic === 'none' ? 'Speak: not possible in this browser' : words} onClick={() => act.mic()}>
        <i className="ring" aria-hidden="true" /><span className="swap" key={String(mic === 'refused' || mic === 'none')}><Symbol off={mic === 'refused' || mic === 'none'} /></span>
      </button>
      <Mine />
    </>
  )
}
/** Through the eyes one does not see one's own head. So one's words stand here, as the others read them. */
function Mine() {
  const heard = useUI((s) => (s.view === 'eyes' && !s.bigMap ? s.heard : null))
  return createPortal(<div className="mine" role="log" aria-label="What you say">{heard && <p><span>{heard}</span></p>}</div>, document.body)
}

/** In the settings: the language that one speaks. */
export function SpeechChoice() {
  const speaks = useUI((s) => s.speaks), known = own.code === speaks || LANGUAGES.some((l) => l.code === speaks)
  return (
    <label className="speaks">Language for speaking
      <select value={speaks} onChange={(e) => ui.set({ speaks: e.target.value })}>
        {[own, ...LANGUAGES.filter((l) => l.code !== own.code)].map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}{!known && <option value={speaks}>{speaks}</option>}
      </select>
    </label>
  )
}
