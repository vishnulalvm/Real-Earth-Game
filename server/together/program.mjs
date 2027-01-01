// The live connections, in a program of their own: making land keeps the server busy for up to 0.2 s at a time, and nobody should freeze meanwhile. server/together/live.mjs starts it and hands the connections over.
import { WebSocketServer } from 'ws'
import { HZ, openWorld } from './world.mjs'

/// Milliseconds between two looks whether somebody is still there. A laptop that was closed says nothing.
const ALIVE = 15e3
const world = openWorld(), ways = new WebSocketServer({ noServer: true, clientTracking: true, perMessageDeflate: false, maxPayload: 4096 })
process.on('message', (m, socket) => {
  if (!socket) return; socket.on('error', () => {})
  ways.handleUpgrade({ method: 'GET', headers: m.headers }, socket, Buffer.from(m.head, 'base64'), way => {
    way.there = true; way.on('error', () => {}); way.on('pong', () => { way.there = true })
    const open = () => way.readyState === 1, me = world.meet({ text: s => { if (open()) way.send(s) }, bytes: b => { if (open()) way.send(b) }, end: code => { way.close(code); setTimeout(() => way.terminate(), 3000) }, behind: () => way.bufferedAmount }, m.who)
    if (!me) return; way.on('message', (b, binary) => { if (binary) me.bytes(b); else me.text(b.toString()) }); way.on('close', me.gone)
  })
})
setInterval(world.tick, 1000 / HZ)
setInterval(() => { for (const w of ways.clients) { if (!w.there) { w.terminate(); continue } w.there = false; w.ping() } }, ALIVE)
// Without the server there is nobody to serve.
process.on('disconnect', () => process.exit()); for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit())
