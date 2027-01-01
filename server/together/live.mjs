// The door for live connections. The server looks once who comes, and then hands the connection over to a program of its own, server/together/program.mjs.
import { fork } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { gate, visitor } from '../visitors.mjs'

const PROGRAM = fileURLToPath(new URL('./program.mjs', import.meta.url))
/// `most`: new connections in a minute from one visitor. The page tries again by itself after a break, so it has to be more than a few.
export function openLive({ most = 60 } = {}) {
  let program = null, over = false; const open = gate(most)
  // It gets no settings and no keys, for it needs none. When it breaks, the next visitor starts it again, and the pages come back by themselves.
  const start = () => { const p = fork(PROGRAM, [], { env: {}, execArgv: [], stdio: ['ignore', 'inherit', 'inherit', 'ipc'] }), end = () => { if (program === p) program = null }; p.on('exit', end); p.on('error', e => { console.error('live:', e.message); end() }); return p }
  return {
    up(req, socket, head) {
      socket.on('error', () => {})
      const no = (status, why) => { socket.end(`HTTP/1.1 ${status} ${why}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`) }
      let path, home = true; try { path = new URL(req.url, 'http://x').pathname; if (req.headers.origin) home = new URL(req.headers.origin).host === req.headers.host } catch { return no(400, 'Bad Request') }
      // Pages of others must not use our server for their own visitors.
      if (over || path !== '/api/live') return no(404, 'Not Found'); if (!home) return no(403, 'Forbidden'); if (!open(req)) return no(429, 'Too Many Requests')
      const { upgrade, connection, ...rest } = req.headers, headers = { upgrade, connection }; for (const k in rest) if (k.startsWith('sec-websocket-')) headers[k] = rest[k]
      // The connection belongs to the program from here on. Without this the server goes on counting it, and could never close once a program broke. Letting go here does not end it there.
      socket.server = null; program ??= start(); program.send({ headers, who: visitor(req), head: head.toString('base64') }, socket, () => socket.destroy())
    },
    close() { over = true; const p = program; program = null; return p && p.exitCode === null && p.signalCode === null ? new Promise(f => { p.once('exit', f); p.kill() }) : Promise.resolve() },
    /// For tests.
    get program() { return program },
  }
}
