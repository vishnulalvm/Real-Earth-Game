import type { Look } from './avatar'
import { personShape } from './shape'

// Who asks says how the person looks and how wide the net is: see device.ts and together/bodies.ts.
self.onmessage = ({ data: { id, look, rough } }: MessageEvent<{ id: number; look: Look; rough: number }>) => { const shape = personShape(rough, look); (self as unknown as Worker).postMessage({ id, shape }, Object.values(shape).map((a) => a.buffer)) }
