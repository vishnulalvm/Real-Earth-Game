/** Mouse, fingers and keys on the Earth. It only says what the hand does; earth.ts moves. */
export interface Hand { grab(x: number, y: number): void; drag(x: number, y: number): void; let(): void; tap(x: number, y: number): void; near(steps: number, x: number, y: number): void; twist(degrees: number): void; push(east: number, north: number): void }
export function listenToHand(dom: HTMLElement, hand: Hand): () => void {
  const fingers = new Map<number, { x: number; y: number }>(), stop = new AbortController(), o = { signal: stop.signal }, down = new Set<string>()
  let from = { x: 0, y: 0, at: 0 }, tapping = false, wide = 0, angle = 0, right = false, timer = 0
  const touch = dom.style.touchAction; dom.style.touchAction = 'none'
  const pair = () => { const [a, b] = [...fingers.values()]; return { wide: Math.hypot(a.x - b.x, a.y - b.y), angle: Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }
  const at = (e: MouseEvent) => { const r = dom.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top } }
  dom.addEventListener('pointerdown', (e) => {
    const p = at(e); try { dom.setPointerCapture(e.pointerId) } catch { /* a pretend finger of a test */ }
    fingers.set(e.pointerId, p); right = e.button === 2 || e.ctrlKey
    if (fingers.size === 1) { from = { ...p, at: e.timeStamp }; tapping = !right; if (!right) hand.grab(p.x, p.y) } else if (fingers.size === 2) { tapping = false; const m = pair(); wide = m.wide; angle = m.angle; hand.grab(m.x, m.y) }
  }, o)
  dom.addEventListener('pointermove', (e) => {
    const old = fingers.get(e.pointerId); if (!old) return
    const p = at(e); fingers.set(e.pointerId, p)
    if (fingers.size === 1) { if (right) hand.twist((p.x - old.x) * 0.3); else { /* A fingertip rolls a little while it taps. The Earth is taken where it is then, so that it does not jump. */ if (tapping && Math.hypot(p.x - from.x, p.y - from.y) > (e.pointerType === 'mouse' ? 5 : 12)) { tapping = false; hand.grab(p.x, p.y) } if (!tapping) hand.drag(p.x, p.y) } }
    else if (fingers.size === 2) { const m = pair(), t = ((m.angle - angle + 540) % 360) - 180; hand.near(Math.log(m.wide / Math.max(wide, 1)) * 2.2, m.x, m.y); if (Math.abs(t) < 40) hand.twist(-t); wide = m.wide; angle = m.angle; hand.drag(m.x, m.y) }
  }, o)
  const up = (e: PointerEvent) => {
    if (!fingers.delete(e.pointerId)) return
    if (fingers.size === 1) { const [p] = [...fingers.values()]; hand.grab(p.x, p.y); return }
    if (fingers.size) return
    hand.let(); if (tapping && e.type === 'pointerup' && e.timeStamp - from.at < 600) hand.tap(from.x, from.y); right = false
  }
  dom.addEventListener('pointerup', up, o); dom.addEventListener('pointercancel', up, o); dom.addEventListener('contextmenu', (e) => e.preventDefault(), o)
  dom.addEventListener('wheel', (e) => { e.preventDefault(); const p = at(e), d = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1); hand.near(-Math.max(-160, Math.min(160, d)) / (e.ctrlKey ? 28 : 130), p.x, p.y) }, { ...o, passive: false })
  const writing = (e: KeyboardEvent) => e.ctrlKey || e.metaKey || e.altKey || (e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))
  const r = () => dom.getBoundingClientRect()
  addEventListener('keydown', (e) => {
    if (writing(e)) return
    if (e.key === '+' || e.key === '=') hand.near(1, r().width / 2, r().height / 2); else if (e.key === '-' || e.key === '_') hand.near(-1, r().width / 2, r().height / 2)
    else if (e.key.startsWith('Arrow')) { e.preventDefault(); down.add(e.shiftKey ? `Shift${e.key}` : e.key); if (!timer) { let last = performance.now(); const go = (t: number) => { const dt = Math.min(0.05, (t - last) / 1000); last = t; const k = (n: string) => Number(down.has(n)), turn = k('ShiftArrowRight') - k('ShiftArrowLeft'); if (turn) hand.twist(turn * 60 * dt); const x = k('ArrowRight') - k('ArrowLeft'), y = k('ArrowUp') - k('ArrowDown'); if (x || y) hand.push(x * dt, y * dt); timer = down.size ? requestAnimationFrame(go) : 0 }; timer = requestAnimationFrame(go) } }
  }, o)
  addEventListener('keyup', (e) => { down.delete(e.key); down.delete(`Shift${e.key}`) }, o); addEventListener('blur', () => down.clear(), o)
  return () => { stop.abort(); cancelAnimationFrame(timer); dom.style.touchAction = touch }
}
