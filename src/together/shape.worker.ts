import { personShape } from '../person/shape'

// A wider net than for the visitor's own body: others are seldom seen from as near, and there can be sixteen of them. The page says how wide.
self.onmessage = ({ data }: MessageEvent<number>) => { const s = personShape(data); (self as unknown as Worker).postMessage(s, Object.values(s).flatMap((a) => (typeof a === 'number' ? [] : [a.buffer]))) }
