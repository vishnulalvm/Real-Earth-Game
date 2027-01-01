// Builds, checks and draws in a thread of its own, with a limit in memory and time, so that nothing an AI sends can stop the land for the others. It knows no settings of the server.
import { parentPort } from 'node:worker_threads'
import { adopt, build } from './build.mjs'
import { readGlb } from './glb.mjs'
import { draw, icon } from './picture.mjs'
import { readRecipe } from './recipe.mjs'

const DO = {
  make({ raw, picture }) { const r = readRecipe(raw), { glb, facts } = build(r), g = readGlb(glb, { most: 1e6 }); return { glb, facts, name: r.name, what: r.what, small: icon(g), picture: picture ? draw(g, { what: r.what, rider: facts.rider }) : null } },
  look({ raw, sees }) { const r = readRecipe(raw), { glb, facts } = build(r); return { picture: draw(readGlb(glb, { most: 1e6 }), { what: r.what, rider: facts.rider, sees }) } },
  see({ glb, what, rider, sees }) { return { picture: draw(readGlb(Buffer.from(glb)), { what, rider, sees }) } },
  take({ bytes, how }) { const { glb, facts } = adopt(Buffer.from(bytes), how), g = readGlb(glb); return { glb, facts, small: icon(g), picture: draw(g, { what: how.what, rider: facts.rider }) } },
}
parentPort.on('message', ({ id, job, q }) => { try { parentPort.postMessage({ id, done: DO[job](q) }) } catch (e) { parentPort.postMessage(e.status ? { id, bad: e.message, status: e.status } : { id, broken: e.stack ?? String(e) }) } })
