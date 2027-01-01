/** How finely the page draws. "auto" measures itself and goes down when the machine cannot keep up. A handheld goes up and down steps with a steady pace, see device.ts. */
import type { WebGLRenderer } from 'three'
import type { Quality } from '../ui/store'
import { CHOSEN, STEPS, type Start, type Step } from './device'

/** Seconds after which it is decided again, and seconds of ease before something more is tried. */
const LOOK = 2, EASE = 12
/** Goes up and down the steps of a handheld. It only reckons with the numbers it gets, so a test can pretend them. */
export function createLadder(steps: readonly Step[], first: number) {
  let step = Math.min(steps.length - 1, Math.max(0, first)), top = steps.length - 1, clock = 0, rose = -1e9, time = 0, all = 0, late = 0, light = 0, good = 0, ease = EASE
  const fresh = () => { time = all = late = light = 0 }
  return {
    step: () => step,
    /** Could more be tried at all? Then it is worth measuring whether the last picture was easy. */
    more: () => step < top,
    /** `gap`: seconds since the last picture. `easy`: it was finished so early that the next step would be too. True: the step changed. */
    felt(gap: number, easy: boolean): boolean {
      // So long is no slow picture but a pause.
      if (gap > 0.3) { fresh(); return false }
      clock += gap; time += gap; all++; if (gap > 1.45 / steps[step].pace) late++; if (easy) light++
      if (time < LOOK) return false
      const slow = late / all, calm = slow < 0.04 && light / all > 0.9; fresh()
      if (slow > 0.25) {
        good = 0; if (!step) return false
        // What was too much a moment ago is not tried again, or it would go to and fro.
        if (clock - rose < 60) { top = step - 1; ease *= 2 }
        step--; return true
      }
      good = calm ? good + LOOK : 0
      if (good < ease || step >= top) return false
      good = 0; step++; rose = clock; return true
    },
    /** The graphics card gave up: much less from now on, and never more than that again. */
    broke() { step = top = Math.max(0, step - 2); fresh(); good = 0 },
    rest: fresh,
  }
}

export function createSizes(renderer: WebGLRenderer, resized: (w: number, h: number) => void, start: Start | null = null) {
  const most = () => Math.min(devicePixelRatio || 1, 2)
  let quality: Quality = 'auto', ratio = most(), slow = 0, fine = 0, less = 0
  const apply = () => { renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight, false); resized(innerWidth, innerHeight) }

  // ---- a handheld ----
  const ladders = start && { earth: createLadder(STEPS.earth, start.earth), ground: createLadder(STEPS.ground, start.ground) }; let where: 'earth' | 'ground' = 'earth', drawn = -1e9, still = false, worked = 0, early = false, fence: WebGLSync | null = null, clock = 0
  const step = (): Step => STEPS[where][quality === 'auto' ? ladders![where].step() : CHOSEN[where][quality]]
  /** So many points as the step says, whatever the size of the screen. */
  const points = () => Math.min(devicePixelRatio || 1, Math.max(0.5, Math.sqrt((step().dots * 1e6) / Math.max(1, innerWidth * innerHeight))))
  const climbs = () => quality === 'auto' && ladders![where].more()
  /** Milliseconds that one picture may take on the next step, and still leave room. */
  const room = () => 1000 / (STEPS[where][ladders![where].step() + 1]?.pace ?? 60)

  const wish = () => (ladders ? points() : quality === 'low' ? Math.min(1, most()) : quality === 'medium' ? Math.min(1.4, most()) : most())
  if (ladders) ratio = wish()
  addEventListener('resize', () => { if (ladders) ratio = wish(); apply() })
  return {
    apply,
    set(q: Quality) { if (q === quality) return; quality = q; ratio = wish(); slow = fine = less = 0; apply() },
    /** 2 everything, 1 fewer plants and coarser shadows, 0 the least. */
    level: (): 0 | 1 | 2 => (ladders ? step().level : quality === 'low' ? 0 : quality === 'medium' ? 1 : quality === 'high' ? 2 : ((2 - less) as 0 | 1 | 2)),
    /** The Earth and the land cost very differently, so each has its own step. */
    view(now: 'earth' | 'ground') { if (now === where || !ladders) { where = now; return } where = now; ladders[now].rest(); ratio = wish(); apply() },
    /** Is it time for the next picture? `calm`: nothing moves much, so fewer are enough and the phone stays cool. A computer draws each one. */
    due(t: number, calm: boolean): boolean {
      if (!ladders) return true
      if (t - drawn < (calm ? 50 : 1000 / step().pace) * 0.85) return false
      still = calm; drawn = t; return true
    },
    /** After drawing: how many milliseconds our own work took. Then it looks whether the graphics card is done early as well. */
    drew(ms: number) {
      if (!ladders || still || !climbs() || fence) return
      const gl = renderer.getContext() as WebGL2RenderingContext, most = room(); worked = ms; early = false; fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); if (!fence) return
      gl.flush(); clearTimeout(clock); clock = window.setTimeout(() => { if (fence) { early = worked < most * 0.5 && gl.getSyncParameter(fence, gl.SYNC_STATUS) === gl.SIGNALED; gl.deleteSync(fence); fence = null } }, most * 0.6)
    },
    /** Seconds since the last picture. `counts`: no land is being made and nothing flies, so the numbers say how it will be. */
    felt(dt: number, counts = true) {
      if (quality !== 'auto' || document.hidden) return
      if (ladders) { if (!counts || still) ladders[where].rest(); else if (ladders[where].felt(dt, early)) { ratio = wish(); apply() } return }
      if (dt > 0.25) return
      // Longer than 1/45 s, again and again: coarser. Only after a long good time a step finer, or it would go to and fro.
      if (dt > 1 / 45) { slow += dt; fine = 0 } else { slow = Math.max(0, slow - dt * 0.5); fine += dt }
      // First fewer points on sharp screens, then fewer plants, then still fewer points.
      if (slow > 1.2 && ratio > 1.2) { ratio = Math.max(1.2, ratio - 0.25); slow = 0; apply() } else if (slow > 1.2 && less < 1) { less = 1; slow = 0 } else if (slow > 1.2 && ratio > 0.8) { ratio = Math.max(0.8, ratio - 0.25); slow = 0; apply() } else if (slow > 2.5 && less < 2) { less++; slow = 0 } else if (fine > 40 && ratio < wish()) { ratio = Math.min(wish(), ratio + 0.25); fine = 0; apply() }
    },
    /** The graphics card gave up. What was drawn was too much for it. */
    broke() { fence = null; if (ladders) { ladders.earth.broke(); ladders.ground.broke() } else { less = Math.min(2, less + 1); ratio = Math.max(0.8, Math.min(ratio, 1.2)) } },
    ratio: () => ratio,
    /** For the numbers in the corner, and for measuring. */
    says: () => (ladders ? { where, step: ladders[where].step(), ...step(), quality } : { where, ratio, level: 2 - less, quality }),
  }
}
