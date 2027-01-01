/** The small name over somebody: a dot in their colour and a few letters, always equally large on the screen. It shines through houses, so that people find each other. */
import { CanvasTexture, LinearFilter, SRGBColorSpace, Sprite, SpriteMaterial } from 'three'

/** Points of the screen, and points of the picture. */
export const TAG = 25
const FINE = 64
export function createTag() {
  const canvas = document.createElement('canvas'), texture = new CanvasTexture(canvas), material = new SpriteMaterial({ map: texture, transparent: true, depthTest: false, depthWrite: false, fog: false, sizeAttenuation: false, toneMapped: false }), sprite = new Sprite(material); let shown = '', wide = 1
  texture.colorSpace = SRGBColorSpace; texture.minFilter = LinearFilter; texture.generateMipmaps = false; sprite.renderOrder = 8; sprite.visible = false; sprite.center.set(0.5, 0)
  return {
    sprite,
    write(name: string, colour: string) {
      if (shown === name + colour) return; shown = name + colour
      const font = `600 ${FINE * 0.5}px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Noto Sans', 'Noto Sans Malayalam', sans-serif`, c = canvas.getContext('2d')!; c.font = font
      const dot = FINE * 0.13; wide = Math.ceil(c.measureText(name).width + FINE * 1.05); canvas.width = wide; canvas.height = FINE; c.font = font; c.textBaseline = 'middle'
      c.fillStyle = 'rgb(18 22 27 / 0.62)'; c.beginPath(); c.roundRect(0, 0, wide, FINE, FINE / 2); c.fill(); c.fillStyle = colour; c.beginPath(); c.arc(FINE * 0.42, FINE / 2, dot, 0, Math.PI * 2); c.fill(); c.fillStyle = '#f3f5f7'; c.fillText(name, FINE * 0.68, FINE / 2 + 1)
      // Another size needs another texture on the graphics card.
      texture.dispose(); texture.needsUpdate = true
    },
    /** `high`: its height on the screen, as a share of the distance. */
    size(high: number) { sprite.scale.set((high * wide) / FINE, high, 1) },
    dispose() { sprite.removeFromParent(); texture.dispose(); material.dispose() },
  }
}
