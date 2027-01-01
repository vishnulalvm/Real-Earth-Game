/** What somebody says, over their head: dark glass with light letters, as large as the text of the page, at every distance. */
import { CanvasTexture, LinearFilter, SRGBColorSpace, Sprite, SpriteMaterial } from 'three'
import { lastLines } from './lines'

/** In points of the screen: the letters, the lines, the space around them, and the widest line. */
const SIZE = 15, LINE = 20, SIDE = 12, EDGE = 8, WIDEST = 232
const FONT = `500 ${SIZE}px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Noto Sans', 'Noto Sans Malayalam', 'Noto Sans Devanagari', 'Noto Sans Tamil', sans-serif`

/** `colour`: of the person who speaks, null for one's own words. */
export function createBubble(colour: string | null) {
  const canvas = document.createElement('canvas'), texture = new CanvasTexture(canvas), material = new SpriteMaterial({ map: texture, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false, sizeAttenuation: false, toneMapped: false }), sprite = new Sprite(material), fine = Math.min(3, Math.max(2, devicePixelRatio || 1))
  texture.colorSpace = SRGBColorSpace; texture.minFilter = LinearFilter; texture.generateMipmaps = false; sprite.visible = false; sprite.frustumCulled = false; let shown = '', size = 0
  const b = {
    sprite, w: 0, h: 0, /** How far it has moved from its head, so that it does not lie over another one. */ x: 0, y: 0, /** There is a place for it on the screen, and how much of it one sees because of that. */ free: true, share: 1,
    write(text: string) {
      if (text === shown) return; shown = text; const c = canvas.getContext('2d')!; c.font = FONT
      const lines = lastLines(text, WIDEST, (s) => c.measureText(s).width), bar = colour ? 7 : 0, w = (b.w = Math.ceil(Math.max(...lines.map((l) => c.measureText(l).width), 14) + SIDE * 2 + bar)), h = (b.h = lines.length * LINE + EDGE * 2)
      canvas.width = Math.ceil(w * fine); canvas.height = Math.ceil(h * fine); c.scale(fine, fine); c.font = FONT; c.textBaseline = 'middle'
      c.fillStyle = 'rgb(18 22 27 / 0.8)'; c.beginPath(); c.roundRect(0, 0, w, h, 14); c.fill(); if (colour) { c.fillStyle = colour; c.beginPath(); c.roundRect(SIDE - 2, EDGE + 2, 3, h - EDGE * 2 - 4, 1.5); c.fill() }
      c.fillStyle = '#f3f5f7'; lines.forEach((l, i) => c.fillText(l, SIDE + bar, EDGE + LINE * (i + 0.5) + 0.5))
      // Another size needs another texture on the graphics card.
      texture.dispose(); texture.needsUpdate = true
    },
    /** It comes softly and goes softly. False: nothing of it is left. */
    fade(on: boolean, dt: number, calm: boolean): boolean { size = Math.min(1, Math.max(0, size + (on ? dt / 0.22 : -dt / 0.4))); const k = size * size * (3 - 2 * size); sprite.visible = size > 0; material.opacity = k; b.grown = calm ? 1 : 0.88 + 0.12 * k; return on || size > 0 },
    grown: 1,
    dispose() { sprite.removeFromParent(); texture.dispose(); material.dispose(); canvas.width = canvas.height = 0 },
  }
  return b
}
export type Bubble = ReturnType<typeof createBubble>
