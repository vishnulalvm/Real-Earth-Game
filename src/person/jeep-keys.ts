/** Keys, mouse and fingers for the jeep. They only count while driving. The joystick writes into the same `input`. */
import { listenToFingers } from './fingers'
import type { Drive } from './jeep-rules'

const WAYS: Record<string, [number, number]> = { KeyW: [1, 0], ArrowUp: [1, 0], KeyS: [-1, 0], ArrowDown: [-1, 0], KeyA: [0, -1], ArrowLeft: [0, -1], KeyD: [0, 1], ArrowRight: [0, 1] }
export function createKeys(dom: HTMLElement, on: { active: () => boolean; look: (dx: number, dy: number) => void; zoom: (by: number) => void; view: () => void; lights: () => void; horn: (loud: boolean) => void; upright: () => void }) {
  const input: Drive = { gas: 0, steer: 0, brake: false, rise: 0 }, held = new Set<string>(), ends: (() => void)[] = []; let drag: number | null = null
  const listen = (to: EventTarget, name: string, call: (e: never) => void, options?: AddEventListenerOptions) => { to.addEventListener(name, call as EventListener, options); ends.push(() => to.removeEventListener(name, call as EventListener, options)) }
  const typing = (e: Event) => e.target instanceof HTMLElement && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))
  const fingers = listenToFingers(dom, { active: on.active, look: (dx, dy) => on.look(dx * 0.0055, dy * 0.0042), zoom: on.zoom })
  const up = (code: string) => { if (held.delete(code) && code === 'KeyH') on.horn(false) }, free = () => { for (const c of held) up(c); drag = null; fingers.free() }
  listen(window, 'keydown', (e: KeyboardEvent) => {
    if (!on.active() || typing(e) || e.metaKey || e.ctrlKey || e.altKey) return
    if (e.code === 'Space' || e.code.startsWith('Arrow')) { if (!(e.target instanceof HTMLButtonElement)) e.preventDefault() }
    if (e.repeat || held.has(e.code)) return
    if (WAYS[e.code] || e.code === 'Space' || e.code.startsWith('Shift')) held.add(e.code); else if (e.code === 'KeyH') { held.add(e.code); on.horn(true) } else if (e.code === 'KeyL') on.lights(); else if (e.code === 'KeyR') on.upright(); else if (e.code === 'KeyV') on.view()
  })
  listen(window, 'keyup', (e: KeyboardEvent) => up(e.code)); listen(window, 'blur', free); listen(document, 'visibilitychange', () => { if (document.hidden) free() })
  listen(dom, 'pointerdown', (e: PointerEvent) => { if (!on.active() || e.button !== 0 || e.pointerType !== 'mouse') return; drag = e.pointerId; try { dom.setPointerCapture(e.pointerId) } catch { /* The pointer is gone already. */ } })
  listen(dom, 'pointermove', (e: PointerEvent) => { if (on.active() && drag === e.pointerId) on.look(e.movementX * 0.0042, e.movementY * 0.0032) })
  for (const name of ['pointerup', 'pointercancel']) listen(dom, name, (e: PointerEvent) => { if (drag === e.pointerId) drag = null })
  listen(dom, 'wheel', (e: WheelEvent) => { if (!on.active()) return; e.preventDefault(); on.zoom(-Math.min(Math.max((e.deltaY * (e.deltaMode === 1 ? 16 : 1)) / 100, -2), 2)) }, { passive: false })
  return {
    input,
    read(): Drive { let { gas, steer } = input; for (const k of held) { const w = WAYS[k]; if (w) { gas += w[0]; steer += w[1] } } return { gas: Math.min(Math.max(gas, -1), 1), steer: Math.min(Math.max(steer, -1), 1), brake: input.brake || held.has('Space'), /* what flies has no brakes: there Space goes up, and Shift down */ rise: Math.min(Math.max((input.rise ?? 0) + (held.has('Space') ? 1 : 0) - (held.has('ShiftLeft') || held.has('ShiftRight') ? 1 : 0), -1), 1) } },
    free, dispose() { free(); fingers.dispose(); for (const end of ends) end() },
  }
}
