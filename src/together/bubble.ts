/** What somebody says, as a small chat bubble over their head: the name and the words in one, with a tail that points to who speaks. White for the others, blue for oneself, as in a messenger. Equally large at every distance. */
import { CanvasTexture, LinearFilter, SRGBColorSpace, Sprite, SpriteMaterial } from 'three'
import { lastLines } from './lines'

/** In points of the screen: letters and lines of the words and of the name, the space around them, the widest line, the round corners, and the tail. */
const SIZE = 13, LINE = 17, NAME = 10.5, OVER = 14, SIDE = 10, EDGE = 6, WIDEST = 172, ROUND = 13, TAIL = { high: 6, wide: 6 }
const FAMILY = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Noto Sans', 'Noto Sans Malayalam', 'Noto Sans Devanagari', 'Noto Sans Tamil', sans-serif", FONT = `500 ${SIZE}px ${FAMILY}`, SMALL = `600 ${NAME}px ${FAMILY}`
const PAPER = { theirs: 'rgb(250 251 252 / 0.95)', mine: 'rgb(36 104 201 / 0.95)' }, INK = { theirs: '#14181d', mine: '#ffffff', name: '#55606b' }

/** `mine`: one's own words. They need no name. */
export function createBubble(mine: boolean) {
  const canvas = document.createElement('canvas'), texture = new CanvasTexture(canvas), material = new SpriteMaterial({ map: texture, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false, sizeAttenuation: false, toneMapped: false }), sprite = new Sprite(material), fine = Math.min(3, Math.max(2, devicePixelRatio || 1)), c = canvas.getContext('2d')!
  texture.colorSpace = SRGBColorSpace; texture.minFilter = LinearFilter; texture.generateMipmaps = false; sprite.visible = false; sprite.frustumCulled = false; let shown = '', size = 0, lines: string[] = [], called = '', colour = '', /* where the tail is, from the left. null: there is none */ tail: number | null = 0
  function draw(): void {
    const { w, h } = b, wide = Math.ceil(w * fine), high = Math.ceil(h * fine), low = h - TAIL.high
    // Another size needs another texture on the graphics card.
    if (canvas.width !== wide || canvas.height !== high) { canvas.width = wide; canvas.height = high; texture.dispose() } else { c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, wide, high) }
    c.setTransform(fine, 0, 0, fine, 0, 0); c.textBaseline = 'middle'; c.fillStyle = mine ? PAPER.mine : PAPER.theirs; c.beginPath()
    c.moveTo(ROUND, 0); c.arcTo(w, 0, w, low, ROUND); c.arcTo(w, low, 0, low, ROUND); if (tail !== null) { c.lineTo(tail + TAIL.wide, low); c.quadraticCurveTo(tail + 1.5, low + 1, tail, h); c.quadraticCurveTo(tail - 1.5, low + 1, tail - TAIL.wide, low) } c.arcTo(0, low, 0, 0, ROUND); c.arcTo(0, 0, w, 0, ROUND); c.closePath(); c.fill()
    let y = EDGE; if (called) { c.fillStyle = colour; c.beginPath(); c.arc(SIDE + 3, y + OVER / 2 - 0.5, 3, 0, Math.PI * 2); c.fill(); c.font = SMALL; c.fillStyle = INK.name; c.fillText(called, SIDE + 10, y + OVER / 2); y += OVER }
    c.font = FONT; c.fillStyle = mine ? INK.mine : INK.theirs; lines.forEach((l, i) => c.fillText(l, SIDE, y + LINE * (i + 0.5) + 0.5)); texture.needsUpdate = true
  }
  const b = {
    sprite, w: 0, h: 0, /** How far it has moved from its head, so that it does not lie over another one. */ x: 0, y: 0, /** There is a place for it on the screen, and how much of it one sees because of that. */ free: true, share: 1,
    /** `name`: who speaks, in the colour that everybody sees them in. */
    write(text: string, name = '', dot = '') {
      const all = `${text}\n${name}\n${dot}`; if (all === shown) return; shown = all; c.setTransform(1, 0, 0, 1, 0, 0); c.font = SMALL; called = lastLines(name, WIDEST - 10, (s) => c.measureText(s).width, 1)[0] ?? ''; colour = dot; const top = called ? c.measureText(called).width + 10 : 0
      c.font = FONT; lines = lastLines(text, WIDEST, (s) => c.measureText(s).width); b.w = Math.ceil(Math.max(...lines.map((l) => c.measureText(l).width), top, 16) + SIDE * 2); b.h = lines.length * LINE + (called ? OVER : 0) + EDGE * 2 + TAIL.high; draw()
    },
    /** The tail stays over the head, also when the bubble had to move aside. Under the head it has none. */
    point() { const at = b.y < -8 || !b.free ? null : Math.round(Math.min(Math.max(b.w / 2 - b.x, ROUND + TAIL.wide), b.w - ROUND - TAIL.wide) / 2) * 2; if (at !== tail) { tail = at; draw() } },
    /** It comes softly and goes softly. False: nothing of it is left. */
    fade(on: boolean, dt: number, calm: boolean): boolean { size = Math.min(1, Math.max(0, size + (on ? dt / 0.22 : -dt / 0.4))); const k = size * size * (3 - 2 * size); sprite.visible = size > 0; material.opacity = k; b.grown = calm ? 1 : 0.88 + 0.12 * k; return on || size > 0 },
    grown: 1,
    dispose() { sprite.removeFromParent(); texture.dispose(); material.dispose(); canvas.width = canvas.height = 0 },
  }
  return b
}
export type Bubble = ReturnType<typeof createBubble>
