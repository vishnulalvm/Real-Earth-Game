/** Two pictures of the land are calculated: the grain of the ground and the leaves. On a phone each of them stops the picture for a quarter or half a second, so a worker makes them while one still chooses a place or begins to fly. */
import { given } from './given'

let begun: Promise<void> | null = null
/** Begins with it, once. Done as soon as the land can open without a stop, or after a moment in any case: it only is a help. */
export function prepare(): Promise<void> {
  return (begun ??= new Promise<void>((done) => {
    setTimeout(done, 1500)
    try {
      const w = new Worker(new URL('./ahead.worker.ts', import.meta.url), { type: 'module', name: 'ahead' })
      w.onmessage = ({ data }: MessageEvent<{ name: 'noise' | 'leaves'; bytes: Uint8Array }>) => { given[data.name] = data.bytes; done() }; w.onerror = () => done()
    } catch { done() }
  }))
}
