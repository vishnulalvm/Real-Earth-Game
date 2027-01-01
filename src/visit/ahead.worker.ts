import { noiseBytes } from '../ground/noise'
import { leafBytes } from '../plants/leaves'

const tell = (name: 'noise' | 'leaves', bytes: Uint8Array) => (self as unknown as Worker).postMessage({ name, bytes }, [bytes.buffer])
// The noise first: the land asks for it at once. An old browser cannot draw in a worker, there the page draws the leaves itself.
tell('noise', noiseBytes()); try { tell('leaves', leafBytes()) } catch { /* see above */ } self.close()
