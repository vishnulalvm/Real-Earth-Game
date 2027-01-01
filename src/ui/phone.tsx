/** What is there only for fingers: the joystick, the large buttons under the right thumb, and the page that asks to turn the phone. */
import { useEffect, useRef, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { HANDHELD, PHONE } from '../visit/device'
import { sideways, TURNS } from './handheld'
import * as Icon from './icons'
import { MicButton } from './mic'
import { act, useUI } from './store'

/** The joystick for the left thumb. It waits at the lower left, and comes to the thumb when that lands somewhere else on the left. Who pushes beyond its ring runs. On a laptop with a touch screen it is seen only under a finger. */
export function Stick() {
  const mode = useUI((s) => s.mode), off = useUI((s) => s.bigMap || s.upright), area = useRef<HTMLDivElement>(null), base = useRef<HTMLSpanElement>(null), finger = useRef<number | null>(null), from = useRef({ x: 0, y: 0 }), home = useRef({ x: 0, y: 0 })
  useEffect(() => () => { finger.current = null; act.stick(0, 0, false) }, [mode, off])
  if (mode !== 'ground' || off || !matchMedia('(any-pointer: coarse)').matches) return null
  const move = (e: ReactPointerEvent) => {
    const a = area.current, b = base.current; if (finger.current !== e.pointerId || !a || !b) return
    const ring = b.offsetWidth / 2, full = ring * 0.72, far = ring * 2, f = from.current; let dx = e.clientX - f.x, dy = e.clientY - f.y, d = Math.hypot(dx, dy) || 1
    // A thumb that wanders off takes the joystick along, or the way back would be long.
    if (d > far) { f.x += dx * (1 - far / d); f.y += dy * (1 - far / d); dx *= far / d; dy *= far / d; d = far }
    const knob = Math.min(1, ring / d), much = Math.min(1, Math.max(0, d - 7) / (full - 7)) / d, runs = d > ring * 1.15, set = (k: string, v: number) => a.style.setProperty(k, `${v.toFixed(1)}px`)
    set('--dx', f.x - home.current.x); set('--dy', f.y - home.current.y); set('--x', dx * knob); set('--y', dy * knob); a.classList.toggle('runs', runs); act.stick(dx * much, -dy * much, runs)
  }
  const end = (e: ReactPointerEvent) => { if (finger.current !== e.pointerId) return; finger.current = null; area.current?.classList.remove('held', 'runs'); for (const k of ['--x', '--y', '--dx', '--dy']) area.current?.style.setProperty(k, '0px'); act.stick(0, 0, false) }
  return (
    <div className="stick" ref={area} aria-hidden="true" onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}
      onPointerDown={(e) => {
        const b = base.current; if (finger.current !== null || e.pointerType === 'mouse' || !b) return
        const a = e.currentTarget.getBoundingClientRect(), h = { x: a.left + b.offsetLeft + b.offsetWidth / 2, y: a.top + b.offsetTop + b.offsetHeight / 2 }, near = Math.hypot(e.clientX - h.x, e.clientY - h.y) < b.offsetWidth / 2
        finger.current = e.pointerId; home.current = h; from.current = near ? { ...h } : { x: e.clientX, y: e.clientY }; try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* a pretend finger of a test */ } e.currentTarget.classList.add('held'); move(e)
      }}><span className="base" ref={base}><span className="knob" /></span></div>
  )
}

/** Answers when the thumb comes down, not when it goes up again. `onUp`: for what goes on as long as one holds it. */
function Press({ label, children, className = '', at = 0, onDown, onUp }: { label: string; children: ReactNode; className?: string; at?: number; onDown: () => void; onUp?: () => void }) {
  const finger = useRef<number | null>(null), last = useRef(onUp); last.current = onUp
  useEffect(() => () => last.current?.(), [])
  const end = (e: ReactPointerEvent) => { if (finger.current !== e.pointerId) return; finger.current = null; e.currentTarget.classList.remove('down'); onUp?.() }
  return (
    <button type="button" data-at-once="" className={`round ${className}`} aria-label={label} style={{ '--at': at } as CSSProperties} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}
      onPointerDown={(e) => { if (finger.current !== null) return; finger.current = e.pointerId; try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* a pretend finger of a test */ } e.currentTarget.classList.add('down'); onDown() }}
      // From a keyboard, or a program that reads the page aloud.
      onClick={(e) => { if (e.detail === 0) { onDown(); onUp?.() } }}>{children}</button>
  )
}

/** The microphone is never faded while it listens. */
export function Talk() {
  const on = useUI((s) => s.mic === 'on' || s.mic === 'starting')
  return <div className={`talk${on ? ' on' : ''}`}><MicButton /></div>
}

/** Under the right thumb, only what is of use just now. Fixed places: the microphone and the large button are always on the outside, so that the thumb finds them without looking. */
export function Thumbs() {
  const drives = useUI((s) => s.kmh !== null), beside = useUI((s) => s.beside), bike = useUI((s) => s.bike), horn = useUI((s) => s.horn), tipped = useUI((s) => s.tipped)
  return (
    <div className="thumbs" role="toolbar" aria-label="For the right thumb">
      <Talk />
      {!drives ? <Press label="Jump" className="large" onDown={act.jump}><Icon.Jump /></Press>
        : tipped ? <Press key="lift" label="Back on the wheels" className="large" onDown={act.lift}><Icon.Lift /></Press>
          : <Press key="brake" label="Brake" className="large" onDown={() => act.brake(true)} onUp={() => act.brake(false)}><Icon.Brake /></Press>}
      {(drives || beside) && <button type="button" className="round ride" aria-label={drives ? (bike ? 'Get off' : 'Get out') : bike ? 'Ride' : 'Drive'} style={{ '--at': 1 } as CSSProperties} onClick={() => act.ride()}>{drives ? <Icon.Out /> : bike ? <Icon.Bike /> : <Icon.Jeep />}</button>}
      {drives && horn && <Press label="Horn" className="horn" at={2} onDown={act.horn}><Icon.Horn /></Press>}
    </div>
  )
}

/** Over everything while a phone or tablet is held upright. It goes away by itself. */
export function TurnPage() {
  const upright = useUI((s) => s.upright)
  if (!HANDHELD) return null
  return (
    <section className={`turn${upright ? ' on' : ''}`} role="alertdialog" aria-modal="true" aria-hidden={!upright} aria-label="Turn it sideways">
      <Icon.Turn /><p>Turn your {PHONE ? 'phone' : 'tablet'} sideways</p>
      {TURNS ? <button type="button" onClick={() => void sideways()}>Turn it for me</button> : <small>Nothing happens? Then switch off its lock for turning.</small>}
    </section>
  )
}
