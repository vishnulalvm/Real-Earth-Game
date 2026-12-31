// Land far away, and the way down from the Earth: tiles of the public heights and pictures, passed on as they are and kept on the disk. See THE SERVER in contract.txt.
import { isTile } from './places.mjs'

const LEAST = 2, MOST = 12, KEEP = 30 * 86400, no = (status, why) => Object.assign(Error(why), { status })
export const farWays = (root, sources) => [
  ['GET', /^\/api\/far\/(heights|picture)\/(\d{1,2})\/(\d{1,5})\/(\d{1,5})$/, async m => {
    const [z, x, y] = m.slice(2).map(Number); if (z < LEAST || z > MOST || !isTile(x, y, z)) throw no(400, `There is no such tile. The zoom goes from ${LEAST} to ${MOST}.`)
    const got = await sources[m[1]].read(root, z, x, y); if (!got) throw no(404, 'There is nothing for this place.')
    // A copy, for others may wait for the same bytes.
    return Object.assign(Buffer.from(got), { type: m[1] === 'heights' ? 'image/png' : 'image/jpeg', keep: KEEP })
  }],
]
