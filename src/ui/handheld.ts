/** Phones and tablets: they are held sideways, and what a browser does with fingers by itself must not disturb. Nothing of it touches a computer with a mouse. */
import { HANDHELD } from '../visit/device'
import { act, ui } from './store'

/** Not in the types: not every browser has it. An iPhone does not. */
const turning = (typeof screen === 'undefined' ? undefined : screen.orientation) as (ScreenOrientation & { lock?: (to: string) => Promise<void> }) | undefined
/** Judged by the screen and not by the window: an open keyboard makes the window low, and then it only looks as if it lay. */
const upright = (): boolean => { if (!HANDHELD) return false; if (turning?.type) return turning.type.startsWith('portrait'); const turned = (window as { orientation?: number }).orientation; return typeof turned === 'number' ? turned % 180 === 0 : innerHeight > innerWidth }

/** Opened from the home screen it has no browser around it already. */
export const ALONE = ['standalone', 'fullscreen'].some((m) => matchMedia(`(display-mode: ${m})`).matches) || (navigator as { standalone?: boolean }).standalone === true
/** May a page here fill the screen and turn it? Chrome on Android allows it. */
export const TURNS = HANDHELD && typeof turning?.lock === 'function' && (ALONE || document.fullscreenEnabled)
/** Full screen and sideways, also when the phone itself is told not to turn. It works only out of a tap. */
export async function sideways(): Promise<void> {
  if (!TURNS) return
  try { if (!ALONE && !document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); await turning!.lock!('landscape') } catch { /* Not allowed here: then the visitor turns the phone. */ }
}

export function watchTurning(): void {
  if (!HANDHELD) return
  const look = () => { const now = upright(); if (now === ui.get().upright) return; ui.set({ upright: now }); if (now && (ui.get().mic === 'on' || ui.get().mic === 'starting')) act.mic() /* Its button is not seen now, so it may not listen. */ }
  turning?.addEventListener?.('change', look); for (const e of ['orientationchange', 'resize']) addEventListener(e, look); look()
}

/** No zooming of the page, no marking of text, no reloading by pulling, no going back from the edge. And the second finger counts: a browser makes a click only of the first one, so with the left thumb on the joystick no button would answer the right one. */
export function calmFingers(): void {
  if (!matchMedia('(any-pointer: coarse)').matches) return
  const on = (name: string, call: (e: Event) => void) => document.addEventListener(name, call, { passive: false, capture: true }), stop = (e: Event) => { if (e.cancelable) e.preventDefault() }, within = (e: Event, what: string) => e.target instanceof Element && !!e.target.closest(what)
  on('gesturestart', stop); on('gesturechange', stop); on('dblclick', stop)
  on('touchstart', (e) => { if (within(e, '#world, .stick')) stop(e) }); on('touchmove', (e) => { if (!within(e, '.panel, input')) stop(e) })
  on('contextmenu', (e) => { if (!within(e, 'input')) stop(e) })
  // With the bars of the browser on the screen a keyboard leaves nothing at all of the page. In full screen there is room for the field.
  on('click', (e) => { if (within(e, 'input:not([type=radio], [type=checkbox], [type=range], [readonly])')) { const field = e.target as HTMLElement, was = !!document.fullscreenElement; void sideways().then(() => { if (was || !document.fullscreenElement) return; field.blur(); field.focus({ preventScroll: true }) /* Growing put the keyboard away again. */ }) } })
  const downs = new Map<number, { on: Element; x: number; y: number }>(); let made: { on: Element; at: number } | null = null
  on('pointerdown', (e) => { const p = e as PointerEvent, b = p.isPrimary || p.pointerType === 'mouse' ? null : (p.target as Element).closest?.('button:not([data-at-once]), a, label, [role=button]'); if (b) downs.set(p.pointerId, { on: b, x: p.clientX, y: p.clientY }) })
  on('pointercancel', (e) => { downs.delete((e as PointerEvent).pointerId) })
  on('pointerup', (e) => {
    const p = e as PointerEvent, d = downs.get(p.pointerId); if (!d) return; downs.delete(p.pointerId); if (Math.hypot(p.clientX - d.x, p.clientY - d.y) > 18) return
    made = { on: d.on, at: p.timeStamp }; d.on.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window, clientX: p.clientX, clientY: p.clientY }))
  })
  // In case a browser makes one too, once is enough.
  on('click', (e) => { if (e.isTrusted && made && e.timeStamp - made.at < 600 && made.on.contains(e.target as Node)) { made = null; stop(e); e.stopPropagation() } })
}
