/** What is there only for fingers: the joystick, the buttons under both thumbs, and the page that asks to turn the phone. */
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { GESTURES, type Gesture } from '../person/gestures'
import { HANDHELD, PHONE } from '../visit/device'
import { sideways, TURNS } from './handheld'
import * as Icon from './icons'
import { MicButton } from './mic'
import { act, useUI } from './store'

/** How far the sprint sign stands over the ring, and half of its size, in points: phone.css has the same numbers. */
const OVER = 14, HALF = 22
/** The joystick for the left thumb. It waits at the lower left, and comes to the thumb when that lands somewhere else on the left. Who pushes beyond its ring runs, and who lets go on the sign over it goes on running until the next touch. On a laptop with a touch screen it is seen only under a finger. */
export function Stick() {
  const mode = useUI((s) => s.mode), off = useUI((s) => s.bigMap || s.upright || (HANDHELD && s.kmh !== null)), lies = useUI((s) => s.lies), area = useRef<HTMLDivElement>(null), base = useRef<HTMLSpanElement>(null), finger = useRef<number | null>(null), from = useRef({ x: 0, y: 0 }), home = useRef({ x: 0, y: 0 }), over = useRef(false), [locked, setLocked] = useState(false)
  const sprint = (on: boolean) => { setLocked(on); if (on) act.lie(false); act.stick(0, on ? 1 : 0, on) }
  useEffect(() => () => { finger.current = null; over.current = false; setLocked(false); act.stick(0, 0, false) }, [mode, off])
  useEffect(() => { if (lies && locked) sprint(false) }, [lies])
  if (mode !== 'ground' || off || !matchMedia('(any-pointer: coarse)').matches) return null
  const move = (e: ReactPointerEvent) => {
    const a = area.current, b = base.current; if (finger.current !== e.pointerId || !a || !b) return
    const ring = b.offsetWidth / 2, full = ring * 0.72, far = ring * 2, f = from.current; let dx = e.clientX - f.x, dy = e.clientY - f.y, d = Math.hypot(dx, dy) || 1
    // A thumb that wanders off takes the joystick along, or the way back would be long.
    if (d > far) { f.x += dx * (1 - far / d); f.y += dy * (1 - far / d); dx *= far / d; dy *= far / d; d = far }
    const knob = Math.min(1, ring / d), much = Math.min(1, Math.max(0, d - 7) / (full - 7)) / d, runs = d > ring * 1.15, set = (k: string, v: number) => a.style.setProperty(k, `${v.toFixed(1)}px`)
    over.current = HANDHELD && Math.abs(dx) < HALF + 8 && -dy > ring + OVER - 4
    set('--dx', f.x - home.current.x); set('--dy', f.y - home.current.y); set('--x', dx * knob); set('--y', dy * knob); a.classList.toggle('runs', runs); a.classList.toggle('over', over.current); act.stick(dx * much, -dy * much, runs)
  }
  const end = (e: ReactPointerEvent) => {
    if (finger.current !== e.pointerId) return; finger.current = null; const stays = over.current && e.type === 'pointerup'; over.current = false
    area.current?.classList.remove('held', 'runs', 'over'); for (const k of ['--x', '--y', '--dx', '--dy']) area.current?.style.setProperty(k, '0px'); sprint(stays)
  }
  return (
    <div className="stick" ref={area} data-locked={locked || undefined} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}
      onPointerDown={(e) => {
        const b = base.current; if (finger.current !== null || e.pointerType === 'mouse' || !b || (e.target as Element).closest('.sprint')) return
        const a = e.currentTarget.getBoundingClientRect(), h = { x: a.left + b.offsetLeft + b.offsetWidth / 2, y: a.top + b.offsetTop + b.offsetHeight / 2 }, near = Math.hypot(e.clientX - h.x, e.clientY - h.y) < b.offsetWidth / 2
        setLocked(false); finger.current = e.pointerId; home.current = h; from.current = near ? { ...h } : { x: e.clientX, y: e.clientY }; try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* a pretend finger of a test */ } e.currentTarget.classList.add('held'); move(e)
      }}><span className="base" ref={base}>{HANDHELD && <><Icon.Ways /><Press label="Sprint" className="sprint" on={locked} onDown={() => sprint(!locked)}><Icon.Run /></Press></>}<span className="knob">{HANDHELD && <Icon.Run />}</span></span></div>
  )
}

/** Answers when the thumb comes down, not when it goes up again. `onUp`: for what goes on as long as one holds it. */
function Press({ label, children, className = '', at = 0, on, onDown, onUp }: { label: string; children: ReactNode; className?: string; at?: number; /** Something that stays switched on. */ on?: boolean; onDown: () => void; onUp?: () => void }) {
  const finger = useRef<number | null>(null), last = useRef(onUp); last.current = onUp
  useEffect(() => () => last.current?.(), [])
  const end = (e: ReactPointerEvent) => { if (finger.current !== e.pointerId) return; finger.current = null; e.currentTarget.classList.remove('held'); onUp?.() }
  return (
    <button type="button" data-at-once="" className={`round ${className}`} aria-label={label} aria-pressed={on} style={{ '--at': at } as CSSProperties} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}
      onPointerDown={(e) => { if (finger.current !== null) return; finger.current = e.pointerId; try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* a pretend finger of a test */ } e.currentTarget.classList.add('held'); onDown() }}
      // From a keyboard, or a program that reads the page aloud.
      onClick={(e) => { if (e.detail === 0) { onDown(); onUp?.() } }}>{children}</button>
  )
}

/** The microphone is never faded while it listens. Its sign is small, but a finger finds it in the whole of its place. */
export function Talk() {
  const on = useUI((s) => s.mic === 'on' || s.mic === 'starting')
  return <div className={`talk${on ? ' on' : ''}`}><MicButton /></div>
}

/** What one can show the others. Their order is the one of the keys 1 to 5. */
const SIGNS: Record<Gesture, { label: string; icon: () => ReactNode }> = { wave: { label: 'Wave', icon: Icon.Wave }, point: { label: 'Point', icon: Icon.Point }, clap: { label: 'Clap', icon: Icon.Clap }, dance: { label: 'Dance', icon: Icon.Dance }, sit: { label: 'Sit down', icon: Icon.Sit } }
/** They stand for a moment where the buttons of the feet were, so that nothing comes over the person. Any touch beside them, or some seconds, and the buttons are back. */
function Signs({ close }: { close: () => void }) {
  const box = useRef<HTMLDivElement>(null), [chosen, choose] = useState(false)
  // A moment later, or the same touch would open them again: the button for that stands where the first sign was.
  useEffect(() => { if (!chosen) return; const id = setTimeout(close, 250); return () => clearTimeout(id) }, [chosen])
  useEffect(() => { const id = setTimeout(close, 5000), away = (e: PointerEvent) => { const t = e.target as Element; if (!box.current?.contains(t) && !t.closest('.stick')) close() }; addEventListener('pointerdown', away, true); return () => { clearTimeout(id); removeEventListener('pointerdown', away, true) } }, [])
  return <div className="feet signs" role="group" aria-label="Show the others" ref={box}>{GESTURES.map((g, i) => { const { label, icon: Sign } = SIGNS[g]; return <Press key={g} label={label} className="tiny" at={GESTURES.length - 1 - i} onDown={() => { act.gesture(g); choose(true) }}><Sign /></Press> })}</div>
}

/** On foot: a large button to jump, and beside it lying down, what one could ride, and a small one for waving and so on. Who holds a gun has the largest one, the red one, to shoot over them, the scope and the bag beside that, and puts it down where one rides at other times. */
function Feet() {
  const beside = useUI((s) => s.beside && !s.offer), bike = useUI((s) => s.bike), fly = useUI((s) => s.fly), lies = useUI((s) => s.lies), gun = useUI((s) => s.gun), take = useUI((s) => s.take), bag = useUI((s) => s.bag), scope = useUI((s) => s.scope > 0), panel = useUI((s) => s.panel !== null), [signs, setSigns] = useState(false)
  useEffect(() => { if (panel || lies) setSigns(false) }, [panel, lies]); if (signs) return <Signs close={() => setSigns(false)} />
  return (
    <div className="feet">
      {!lies && <button type="button" className="round tiny show" aria-label="Show the others" style={{ '--at': 3 } as CSSProperties} onClick={() => setSigns(true)}><Icon.Wave /></button>}
      {gun && !beside && <button type="button" className="round put" aria-label="Put down" style={{ '--at': 2 } as CSSProperties} onClick={() => act.putDown()}><Icon.PutDown /></button>}
      {beside && <button type="button" className="round ride" aria-label={take ? 'Take' : fly ? 'Fly' : bike ? 'Ride' : 'Drive'} style={{ '--at': 2 } as CSSProperties} onClick={() => act.ride()}>{take ? <Icon.Shoot /> : fly ? <Icon.Fly /> : bike ? <Icon.Bike /> : <Icon.Jeep />}</button>}
      <Press label={lies ? 'Stand up' : 'Lie down'} className="lie" at={1} on={lies} onDown={() => act.lie()}><span className="swap" key={String(lies)}>{lies ? <Icon.Stand /> : <Icon.Lie />}</span></Press>
      <Press label="Jump" className="large" onDown={act.jump}><Icon.Jump /></Press>
      {gun && <Press label="Shoot" className="shoot" at={1} onDown={() => act.shoot()}><Icon.Fire /></Press>}
      {gun && <Press label="Scope" className="scopes" at={2} on={scope} onDown={() => act.scope()}><Icon.Scope /></Press>}
      {(gun || bag) && <Press label={bag ? `Take the ${bag} out of the bag` : 'Into the bag'} className={bag ? 'bag full' : 'bag'} at={bag ? 1 : 3} onDown={() => act.pack()}><Icon.Bag /></Press>}
    </div>
  )
}

/** In the jeep and on a bike: the left thumb goes forward and back, the right one to the sides, and with what flies also up and down. Two opposite arrows at once are none. */
function Wheel() {
  const bike = useUI((s) => s.bike), fly = useUI((s) => s.fly), horn = useUI((s) => s.horn), lamps = useUI((s) => s.lamps), tipped = useUI((s) => s.tipped), panel = useUI((s) => s.panel !== null), held = useRef({ up: 0, down: 0, left: 0, right: 0 })
  useEffect(() => () => { act.stick(0, 0, false); act.rise(0) }, [])
  // A panel hides the arrows to the sides: the wheel goes straight.
  useEffect(() => { const h = held.current; if (panel && (h.left || h.right)) { h.left = h.right = 0; act.stick(0, h.up - h.down, false) } }, [panel])
  const arrow = (way: 'up' | 'down' | 'left' | 'right', label: string) => { const go = (on: 0 | 1) => { const h = held.current; h[way] = on; act.stick(h.right - h.left, h.up - h.down, false) }; return <Press key={way} label={label} className={`arrow ${way}`} onDown={() => go(1)} onUp={() => go(0)}><Icon.Arrow /></Press> }
  return (
    <>
      <div className="pedals">{!fly && <Press label="Brake" className="tiny brake" at={1} onDown={() => act.brake(true)} onUp={() => act.brake(false)}><Icon.Brake /></Press>}<div>{arrow('up', 'Forward')}{arrow('down', 'Back')}</div></div>
      <div className={fly ? 'wheel flies' : 'wheel'}>
        {fly ? <><Press label="Go up" className="arrow rise" at={2} onDown={() => act.rise(1)} onUp={() => act.rise(0)}><Icon.Rise /></Press><Press label="Go down" className="arrow sink" at={2} onDown={() => act.rise(-1)} onUp={() => act.rise(0)}><Icon.Rise /></Press></> : <Press label="Lights" className="tiny lamps" at={3} on={lamps} onDown={act.lamps}><Icon.Lamp /></Press>}
        <button type="button" className="round tiny ride" aria-label={bike ? 'Get off' : 'Get out'} style={{ '--at': 1 } as CSSProperties} onClick={() => act.ride()}><Icon.Out /></button>
        {tipped ? <Press label="Back on the wheels" className="arrow lift" onDown={act.lift}><Icon.Lift /></Press> : <>{arrow('left', 'Left')}{arrow('right', 'Right')}</>}
        {horn && !fly && <Press label="Horn" className="tiny horn" at={2} onDown={act.horn}><Icon.Horn /></Press>}
      </div>
    </>
  )
}

/** On a seat of somebody else there is nothing to do but to look around, to talk and to get out. */
function Seat() {
  const bike = useUI((s) => s.bike)
  return <div className="feet"><button type="button" className="round ride" aria-label={bike ? 'Get off' : 'Get out'} onClick={() => act.ride()}><Icon.Out /></button></div>
}

/** All the buttons for the thumbs, and only what is of use just now. Each has its fixed place, so that a thumb finds it without looking. */
export function Thumbs() {
  const drives = useUI((s) => s.kmh !== null), sits = useUI((s) => s.guest !== null), off = useUI((s) => s.bigMap || s.upright)
  return <div className="thumbs" role="toolbar" aria-label="For the thumbs"><Talk />{!off && (sits ? <Seat /> : drives ? <Wheel /> : <Feet />)}</div>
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
