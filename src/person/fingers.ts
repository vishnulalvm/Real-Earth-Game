/** Fingers on the world itself, while walking and while driving: one looks around, two bring the camera nearer. The thumb on the joystick is not among them, it has its own part of the page. */
export function listenToFingers(dom: HTMLElement, on: { active: () => boolean; /** In points of the screen. */ look: (dx: number, dy: number) => void; /** Steps like those of a wheel, more than 0: nearer. */ zoom: (by: number) => void }) {
  const down = new Map<number, { x: number; y: number }>(), stop = new AbortController(), o = { signal: stop.signal }
  const wide = () => { const [a, b] = [...down.values()]; return Math.max(Math.hypot(a.x - b.x, a.y - b.y), 1) }
  dom.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' || !on.active()) return; down.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { dom.setPointerCapture(e.pointerId) } catch { /* The finger is gone already. */ } }, o)
  dom.addEventListener('pointermove', (e) => {
    const p = down.get(e.pointerId); if (!p) return; if (!on.active()) return down.clear()
    // Taken from the place and not from `movementX`: for fingers some browsers leave that at zero, others count it in other points.
    const was = down.size === 2 ? wide() : 0, dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY
    if (down.size === 1) on.look(dx, dy); else if (was) on.zoom(Math.log(wide() / was) * 4.5)
  }, o)
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) dom.addEventListener(name, (e) => { down.delete(e.pointerId) }, o)
  return { free: () => down.clear(), dispose: () => stop.abort() }
}
