/** Keys, mouse and fingers. The joystick writes into the same `input`. */
import { listenToFingers } from './fingers'
import { GESTURES, type Gesture } from './gestures'
export interface Input {
  /** -1..1: to the right, and forward. */
  x: number; y: number; run: boolean
  /** One jump. It is taken by the next look at it. */
  jump: boolean
  /** Turns the view, in points of the screen. */
  look: (dx: number, dy: number) => void
}
const WAYS: Record<string, [number, number]> = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] }

export function createControls(dom: HTMLElement, on: { active: () => boolean; look: (dx: number, dy: number) => void; zoom: (by: number) => void; view: () => void; skip: () => void; /** The keys 1 to 5. */ gesture?: (g: Gesture) => void }) {
  const input: Input = { x: 0, y: 0, run: false, jump: false, look: on.look }, held = new Set<string>(), ends: (() => void)[] = []
  let drag: number | null = null, moved = 0, wheel = 0, jump = false
  const listen = <K extends keyof (WindowEventMap & DocumentEventMap)>(to: EventTarget, name: K, call: (e: (WindowEventMap & DocumentEventMap)[K]) => void, options?: AddEventListenerOptions) => { to.addEventListener(name, call as EventListener, options); ends.push(() => to.removeEventListener(name, call as EventListener, options)) }
  const caught = () => document.pointerLockElement === dom, typing = (e: Event) => e.target instanceof HTMLElement && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))
  // A thumb goes a short way on a small screen, so it turns more than a mouse.
  const fingers = listenToFingers(dom, { active: on.active, look: (dx, dy) => on.look(dx * 2.3, dy * 1.9), zoom: on.zoom })
  const free = () => { held.clear(); jump = input.jump = false; drag = null; fingers.free() }
  listen(window, 'keydown', (e) => {
    if (e.code === 'Escape' && !e.repeat) on.skip()
    if (!on.active() || typing(e) || e.metaKey || e.ctrlKey || e.altKey) return
    if (e.code === 'KeyV' && !e.repeat) on.view(); else if (/^Digit[1-9]$/.test(e.code) && !e.shiftKey) { const g = GESTURES[+e.code[5] - 1]; if (g && !e.repeat) on.gesture?.(g) } else if (e.code === 'Space') { if (!e.repeat) jump = true; if (e.target === document.body || caught()) e.preventDefault() } else if (WAYS[e.code]) { held.add(e.code); if (e.code.startsWith('Arrow')) e.preventDefault() } else if (e.code.startsWith('Shift')) held.add('Shift')
  })
  listen(window, 'keyup', (e) => { held.delete(e.code.startsWith('Shift') ? 'Shift' : e.code) })
  // A key that is let go while another window is in front never tells us.
  listen(window, 'blur', free); listen(document, 'visibilitychange', () => { if (document.hidden) free() })
  listen(dom, 'pointerdown', (e) => { if (!on.active() || caught() || e.button !== 0 || e.pointerType !== 'mouse') return; drag = e.pointerId; moved = 0; try { dom.setPointerCapture(e.pointerId) } catch { /* The pointer is gone already. */ } })
  listen(dom, 'pointermove', (e) => { if (!on.active()) return; if (caught()) on.look(e.movementX, e.movementY); else if (drag === e.pointerId) { moved += Math.abs(e.movementX) + Math.abs(e.movementY); on.look(e.movementX * 1.6, e.movementY * 1.6) } })
  listen(dom, 'pointerup', (e) => {
    if (drag !== e.pointerId) return; drag = null
    // A click, not a drag: the mouse is caught, Esc frees it.
    if (moved < 5 && e.pointerType === 'mouse' && on.active() && !caught()) try { Promise.resolve(dom.requestPointerLock()).catch(() => {}) } catch { /* Not allowed here: dragging does it too. */ }
  })
  listen(dom, 'pointercancel', () => { drag = null })
  listen(dom, 'wheel', (e) => { if (!on.active()) return; e.preventDefault(); wheel -= clampWheel(e.deltaY, e.deltaMode) }, { passive: false })
  return {
    input,
    /** What is wanted now: the keys and the touch controls together. Asking takes the jump. */
    read() { let x = input.x, y = input.y; for (const k of held) { const w = WAYS[k]; if (w) { x += w[0]; y += w[1] } } const l = Math.max(Math.hypot(x, y), 1), out = { x: x / l, y: y / l, run: input.run || held.has('Shift'), jump: input.jump || jump }; jump = input.jump = false; return out },
    zoom() { if (Math.abs(wheel) > 0.001) { on.zoom(wheel); wheel = 0 } },
    free() { free(); if (caught()) document.exitPointerLock() },
    /** For tests: as if these keys were held. */
    hold(codes: string[]) { held.clear(); for (const c of codes) if (c === 'Space') jump = true; else held.add(c) },
    dispose() { this.free(); fingers.dispose(); for (const end of ends) end() },
  }
}
const clampWheel = (d: number, mode: number) => Math.min(Math.max((d * (mode === 1 ? 16 : 1)) / 100, -2), 2)
