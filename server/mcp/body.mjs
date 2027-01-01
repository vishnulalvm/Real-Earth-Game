// The body of a person for pictures: the very figure that the page draws, standing, with its clothes. src/person/shape.ts makes it out of numbers, without a browser.
import { personShape } from '../../src/person/shape.ts'

/// In the form of readGlb: triangles in their place. `rough` takes bigger steps, for a picture needs less.
export function bodyOf(look) { const { position: p, normal: n, color: c, index: i } = personShape(2, look); return { p, n, c, w: 3, i, colour: [1, 1, 1, 1], glass: false, glow: false, painted: false, shine: 0.1 } }
