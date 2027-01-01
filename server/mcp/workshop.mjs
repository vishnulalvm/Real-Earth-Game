// The one thread that builds things: started when it is needed, one job after another, and ended when nobody needs it for a while.
import { Worker } from 'node:worker_threads'
import { IDLE, TIME, no } from './limits.mjs'

export function openWorkshop({ time = TIME, most = 20 } = {}) {
  let thread = null, n = 0, now = null, rest = null, over = false; const line = []
  const stop = () => { const t = thread; thread = null; if (t) { t.removeAllListeners(); t.on('error', () => {}); void t.terminate() } }
  const done = (fn, v) => { const j = now; now = null; clearTimeout(j.clock); j[fn](v); next() }
  const broke = (why, say) => { stop(); if (why) console.error('mcp:', why); if (now) done('bad', no(say, 422)) }
  function start() { const t = new Worker(new URL('./thread.mjs', import.meta.url), { env: {}, resourceLimits: { maxOldGenerationSizeMb: 384, stackSizeMb: 4 } }); t.unref(); t.on('message', m => { if (thread !== t || m.id !== now?.id) return; if (m.done) done('ok', m.done); else if (m.bad) done('bad', no(m.bad, m.status)); else { console.error('mcp:', m.broken); done('bad', no('This could not be built here. Try it with simpler parts.', 422)) } }); t.on('error', e => { if (thread === t) broke(e.message, 'This is too large or too tangled to be built here. Make it simpler.') }); return t }
  function next() { clearTimeout(rest); if (now || over) return; now = line.shift() ?? null; if (!now) { rest = setTimeout(stop, IDLE); rest.unref(); return } thread ??= start(); now.clock = setTimeout(() => broke('a job took too long', 'It took too long to build this. Make it simpler.'), time); thread.postMessage({ id: now.id, job: now.job, q: now.q }) }
  return {
    do(job, q) { if (over) return Promise.reject(no('The server is closing.', 503)); if (line.length >= most) return Promise.reject(no('Many things are being built just now. Try again in a few seconds.', 503)); return new Promise((ok, bad) => { line.push({ id: ++n, job, q, ok, bad }); next() }) },
    close() { over = true; clearTimeout(rest); for (const j of [now, ...line.splice(0)]) if (j) { clearTimeout(j.clock); j.bad(no('The server is closing.', 503)) } now = null; stop() },
  }
}
