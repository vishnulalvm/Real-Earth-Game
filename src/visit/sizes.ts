/** How finely the page draws. "auto" measures itself and goes down when the computer cannot keep up. */
import type { WebGLRenderer } from 'three'
import type { Quality } from '../ui/store'

export function createSizes(renderer: WebGLRenderer, resized: (w: number, h: number) => void) {
  const most = () => Math.min(devicePixelRatio || 1, 2)
  let quality: Quality = 'auto', ratio = most(), slow = 0, fine = 0
  const apply = () => { renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight, false); resized(innerWidth, innerHeight) }
  const wish = () => (quality === 'low' ? Math.min(1, most()) : quality === 'medium' ? Math.min(1.4, most()) : most())
  addEventListener('resize', apply)
  return {
    apply,
    set(q: Quality) { if (q === quality) return; quality = q; ratio = wish(); slow = fine = 0; apply() },
    /** Seconds since the last picture. */
    felt(dt: number) {
      if (quality !== 'auto' || document.hidden || dt > 0.25) return
      // Longer than 1/45 s, again and again: coarser. Only after a long good time a step finer, or it would go to and fro.
      if (dt > 1 / 45) { slow += dt; fine = 0 } else { slow = Math.max(0, slow - dt * 0.5); fine += dt }
      if (slow > 1.2 && ratio > 0.8) { ratio = Math.max(0.8, ratio - 0.25); slow = 0; apply() } else if (fine > 40 && ratio < wish()) { ratio = Math.min(wish(), ratio + 0.25); fine = 0; apply() }
    },
    ratio: () => ratio,
  }
}
