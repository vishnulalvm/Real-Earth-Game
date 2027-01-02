// Builds, checks and draws in a thread of its own, with a limit in memory and time, so that nothing an AI sends can stop the land for the others. It knows no settings of the server.
import { parentPort } from 'node:worker_threads'
import { adopt, build } from './build.mjs'
import { readGlb } from './glb.mjs'
import { cleanPicture } from './lettering.mjs'
import { no } from './limits.mjs'
import { draw, icon } from './picture.mjs'
import { readRecipe } from './recipe.mjs'
import { buildWorn, readWorn } from './worn.mjs'

const DO = {
  /// A plant or the houses of the game itself: see server/commons/. Read only when somebody works on them.
  async plant(q) { return (await import('../commons/work.mjs')).plant(q) },
  async houses(q) { return (await import('../commons/work.mjs')).houses(q) },
  make({ raw, picture, pictures }) { const r = readRecipe(raw), { glb, facts } = build(r, pictures), g = readGlb(glb, { most: 1e6 }); return { glb, facts, name: r.name, what: r.what, pet: r.pet, hunts: r.hunts, small: icon(g), picture: picture ? draw(g, { what: r.what, rider: facts.rider, life: facts.life, rooms: facts.rooms }) : null } },
  look({ raw, sees, pictures, floor }) { const r = readRecipe(raw), { glb, facts } = build(r, pictures); return { picture: draw(readGlb(glb, { most: 1e6 }), { what: r.what, rider: facts.rider, life: facts.life, sees, rooms: facts.rooms, floor }) } },
  /// A picture for a sign, without what a camera wrote into it.
  poster({ bytes }) { return cleanPicture(Buffer.from(bytes), no) },
  see({ glb, what, rider, sees }) { return { picture: draw(readGlb(Buffer.from(glb)), { what, rider, sees }) } },
  /// An avatar: the figure of the game in its clothes, and what was built for it. The figure is read only when somebody makes one.
  async dress({ look, wear, name, sees }) { const { bodyOf } = await import('./body.mjs'), worn = buildWorn(readWorn(wear), name), body = bodyOf(look), draws = [body, ...worn ? readGlb(worn.glb, { most: 1e6 }).draws : []]; return { glb: worn?.glb ?? null, facts: worn?.facts ?? { triangles: 0, parts: 0, notes: [] }, small: icon({ draws }), picture: draw({ draws }, { sees }) } },
  take({ bytes, how }) { const { glb, facts } = adopt(Buffer.from(bytes), how), g = readGlb(glb); return { glb, facts, small: icon(g), picture: draw(g, { what: how.what, rider: facts.rider }) } },
}
parentPort.on('message', async ({ id, job, q }) => { try { parentPort.postMessage({ id, done: await DO[job](q) }) } catch (e) { parentPort.postMessage(e.status ? { id, bad: e.message, status: e.status } : { id, broken: e.stack ?? String(e) }) } })
