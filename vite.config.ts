import { defineConfig } from 'vitest/config'

/** The server for the land. An agent or test that needs its own sets EARTH. */
const server = process.env.EARTH ?? 'http://localhost:8787'
/** Several page servers can run side by side, for trials: each port keeps its own prepared packages. */
const port = process.argv[process.argv.indexOf('--port') + 1]
export default defineConfig({
  cacheDir: process.argv.includes('--port') ? `node_modules/.vite-${port}` : 'node_modules/.vite',
  server: { port: 5173, strictPort: true, proxy: { '/api': server, '/give': server }, watch: { ignored: ['**/store/**', '**/shots/**', '**/Real Earth Game Plan/**'] } },
  build: { target: 'es2023', chunkSizeWarningLimit: 1500 },
  worker: { format: 'es' },
  test: { include: ['tests/**/*.test.ts'] },
})
