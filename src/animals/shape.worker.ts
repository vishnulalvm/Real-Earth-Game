import { bodyOf } from './body'
import { SPECS, type Name } from './kinds'

onmessage = (e: MessageEvent<{ name: Name; size: number }>) => { const { name, size } = e.data, b = bodyOf(SPECS[name], size); (self as unknown as Worker).postMessage({ name, size, body: b }, [b.position, b.normal, b.paint, b.grain, b.bones, b.weights, b.index].map((a) => a.buffer)) }
