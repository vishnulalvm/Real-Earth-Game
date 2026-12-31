import { personShape } from './shape'

const s = personShape(); (self as unknown as Worker).postMessage(s, Object.values(s).map((a) => a.buffer))
