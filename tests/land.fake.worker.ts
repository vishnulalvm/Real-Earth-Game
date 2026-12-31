/** The real worker with one pretend kind of thing: posts along the roads. For trying how things come onto near squares. */
import { builders } from '../src/world/builders'
import '../src/world/land.worker'

builders.posts = (pack, side) => {
  const places = pack.roads().flatMap((r) => Array.from({ length: r.points.length / 3 }, (_, i) => [r.points[i * 3] * side, r.points[i * 3 + 1], r.points[i * 3 + 2] * side])), data = new Float32Array(places.flat())
  return { data, transfer: [data.buffer], count: places.length }
}
