/** The motion sensor of a phone: whether the browser gives it, asking for it where one has to be asked, and listening only while somebody is on the ground. */
import { createTilt } from '../person/tilt'
import { HANDHELD } from './device'
import { ui } from '../ui/store'

/** 'asks': an iPhone wants a tap first. 'closed': the page is not secure, then no browser gives the sensor. 'none': nothing comes from it. */
export type Gyro = 'off' | 'asks' | 'on' | 'refused' | 'closed' | 'none'
type Asking = { requestPermission?: () => Promise<'granted' | 'denied' | 'default'> }
/** So many milliseconds without a number: then one has to ask for the sensor, or there is none. */
const WAIT = 1500

export function createGyro() {
  const tilt = createTilt(), sensor = () => (globalThis as { DeviceOrientationEvent?: Asking }).DeviceOrientationEvent, nothing = { x: 0, y: 0 }; let listens = false, asked = false, asking = false, timer = 0
  const angle = () => screen.orientation?.angle ?? (window as { orientation?: number }).orientation ?? 0, is = (gyro: Gyro) => { if (ui.get().gyro !== gyro) ui.set({ gyro }) }
  const heard = (e: DeviceOrientationEvent) => { tilt.put(e.alpha, e.beta, e.gamma, angle(), e.timeStamp / 1000); if (tilt.works) is('on') }
  /** Chrome can be asked too, but it gives the sensor without that. So nobody is asked before it is clear that nothing comes. */
  const wait = () => { clearTimeout(timer); if (!tilt.works) timer = window.setTimeout(() => { if (listens && !tilt.works) is(sensor()?.requestPermission && !asked ? 'asks' : 'none') }, WAIT) }
  /** What follows from how the page is now. Called whenever something of it changed. */
  function look(): void {
    const { tilts, mode } = ui.get(), on = tilts && mode === 'ground' && isSecureContext && !!sensor()
    if (on && !listens) { listens = true; addEventListener('deviceorientation', heard); wait() } else if (!on && listens) { listens = false; clearTimeout(timer); removeEventListener('deviceorientation', heard) }
    if (!tilts) is('off'); else if (!isSecureContext) is('closed'); else if (!sensor()) is('none')
  }
  /** Only out of a tap. An iPhone remembers a no until the page is closed. */
  async function ask(): Promise<void> {
    if (asking) return; asking = true
    try { const yes = (await sensor()!.requestPermission!()) === 'granted'; asked = yes; is(yes ? 'off' : 'refused'); if (yes) wait() } catch { /* It was no real tap. The next one is asked again. */ } asking = false
  }
  if (HANDHELD) { ui.on(look); look(); for (const name of ['touchend', 'click'] as const) addEventListener(name, () => { if (listens && ui.get().gyro === 'asks') void ask() }, { passive: true }) }
  return {
    /** How far the view goes since the last picture. Nothing while one reads or looks at the map. */
    take(now: number): { x: number; y: number } { if (!listens) return nothing; const t = tilt.take(now), { mode, panel, bigMap } = ui.get(); return mode === 'ground' && !panel && !bigMap ? t : nothing },
  }
}
