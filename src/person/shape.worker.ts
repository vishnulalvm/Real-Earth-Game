import { personShape } from './shape'

// The name says how wide the net is: see device.ts.
const s = personShape(Number(self.name) || 1); (self as unknown as Worker).postMessage(s, Object.values(s).flatMap((a) => (typeof a === 'number' ? [] : [a.buffer])))
