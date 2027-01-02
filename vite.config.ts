import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

/** The server for the land. An agent or test that needs its own sets EARTH. */
const server = process.env.EARTH ?? 'http://localhost:8787'
/** Several page servers can run side by side, for trials: each port keeps its own prepared packages. */
const port = process.argv[process.argv.indexOf('--port') + 1]
/**
 * The physics package carries its program as text inside its JavaScript: four million letters that a phone has to read, turn into bytes and keep.
 * In the finished page the program is a file of its own. It is a quarter smaller on the way, and the browser prepares it while it still comes in.
 */
const physicsAside = (): Plugin => ({
  name: 'physics-aside', apply: 'build',
  transform(code, id) {
    if (!/rapier3d-compat\/dist\/rapier\.mjs$/.test(id)) return
    const m = /[\w$]+\.toByteArray\("(AGFzb[^"]+)"\)\.buffer/.exec(code); if (!m) return this.error('The physics program was not found in its package. Look at physicsAside in vite.config.ts.')
    const file = this.emitFile({ type: 'asset', name: 'rapier.wasm', source: Buffer.from(m[1], 'base64') })
    return { code: `${code.slice(0, m.index)}fetch(import.meta.ROLLUP_FILE_URL_${file})${code.slice(m.index + m[0].length)}`, map: null }
  },
})
/** The page "Make the game better" has the address /better, as on our own server. */
const better = (): Plugin => ({ name: 'better', configureServer(s) { s.middlewares.use((req, _res, next) => { if (/^\/better\/?(\?|$)/.test(req.url ?? '')) req.url = '/better.html'; next() }) } })
export default defineConfig({
  plugins: [physicsAside(), better()],
  cacheDir: process.argv.includes('--port') ? `node_modules/.vite-${port}` : 'node_modules/.vite',
  server: { port: 5173, strictPort: true, proxy: { '/api': { target: server, ws: true }, '/give': server, '/mcp': server }, watch: { ignored: ['**/store/**', '**/shots/**', '**/Real Earth Game Plan/**'] } },
  build: { target: 'es2023', chunkSizeWarningLimit: 1500, rolldownOptions: { input: ['index.html', 'better.html'] } },
  worker: { format: 'es' },
  test: { include: ['tests/**/*.test.ts'] },
})
