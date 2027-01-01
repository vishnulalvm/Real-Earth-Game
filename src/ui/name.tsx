/** Before the first flight: only the name. It stands at the top, for on a phone the keyboard covers the lower half. */
import { useLayoutEffect, useRef, useState } from 'react'
import { HANDHELD } from '../visit/device'
import { sideways } from './handheld'
import * as Icon from './icons'
import { act, ui, useUI } from './store'

export function AskName() { return useUI((s) => s.asking !== null) ? <Ask /> : null }

function Ask() {
  const [name, setName] = useState(() => ui.get().called), field = useRef<HTMLInputElement>(null), typing = useRef(false), good = name.trim() !== ''
  // Who has a name already only needs the button, so no keyboard comes up over the Earth then.
  useLayoutEffect(() => { if (navigator.userActivation?.isActive) void sideways() /* Before the keyboard: see handheld.ts. */; if (HANDHELD && ui.get().called) return; field.current?.focus({ preventScroll: true }); field.current?.select() }, [])
  return (
    <div className="asks" onPointerDown={() => { typing.current = document.activeElement === field.current }}
      // The first tap beside it only puts the keyboard away.
      onClick={(e) => { if (e.target !== e.currentTarget) return; if (typing.current) field.current?.blur(); else act.notNamed() }}>
      <form className="ask" role="dialog" aria-modal="true" aria-label="Before you fly" onSubmit={(e) => { e.preventDefault(); if (!good) return field.current?.focus(); field.current?.blur(); void sideways(); act.named(name) }}>
        <label><span>Your name</span><input ref={field} value={name} maxLength={20} onChange={(e) => setName(e.target.value)} name="nickname" autoComplete="nickname" autoCapitalize="words" autoCorrect="off" spellCheck={false} enterKeyHint="go" /></label>
        <button type="submit" disabled={!good}>Fly</button>
        <button type="button" className="shut" aria-label="Close" onClick={() => act.notNamed()}><Icon.Close /></button>
        <p>People near this place see you and read what you say.</p>
      </form>
    </div>
  )
}
