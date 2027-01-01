/** The bodies of the others: one shape for all of them, with a shirt in the colour of each. */
import { BufferAttribute, BufferGeometry, Color } from 'three'
import type { Body } from '../person/figure'
import { SHIRT, type Shape } from '../person/shape'
import { HANDHELD } from '../visit/device'

/** The server gives each visitor the number of one of them, so everybody sees the same person in the same colour. */
export const COLOURS = ['#c2503a', '#3b7fc4', '#dba63a', '#4a9a5f', '#8a5cb8', '#e0dacb', '#d9709f', '#2fa3ab']
export const colourOf = (n: number): string => COLOURS[n % COLOURS.length]
/** How wide the net of the body is: 15,000 triangles for one person, and 10,000 on a phone. */
const NET = HANDHELD ? 3 : 2.2

export interface Bodies { of: (colour: number) => Body; dispose: () => void }
export function createBodies(): Bodies {
  const made = new Map<number, Body>(); let shape: Promise<Shape> | null = null, worker: Worker | null = null, gone = false
  const load = () => (shape ??= new Promise<Shape>((done) => { const w = (worker = new Worker(new URL('./shape.worker.ts', import.meta.url), { type: 'module' })); w.onmessage = ({ data }: MessageEvent<Shape>) => { w.terminate(); done(data) }; w.postMessage(NET) }))
  return {
    of(colour) {
      const k = colour % COLOURS.length, old = made.get(k); if (old) return old
      const geometry = new BufferGeometry(), ready = load().then((s) => {
        if (gone) return
        // The shade in the folds stays: only the colour under it is another one.
        const from = new Color(SHIRT), to = new Color(COLOURS[k]), color = s.color.slice(); for (let i = 0; i < s.shirt * 3; i += 3) { color[i] *= to.r / from.r; color[i + 1] *= to.g / from.g; color[i + 2] *= to.b / from.b }
        for (const [name, each] of [['position', 3], ['normal', 3], ['skinIndex', 4], ['skinWeight', 4]] as const) geometry.setAttribute(name, new BufferAttribute(s[name], each)); geometry.setAttribute('color', new BufferAttribute(color, 3)); geometry.setIndex(new BufferAttribute(s.index, 1))
      }), body = { geometry, ready }; made.set(k, body); return body
    },
    dispose() { gone = true; worker?.terminate(); for (const b of made.values()) b.geometry.dispose(); made.clear() },
  }
}
