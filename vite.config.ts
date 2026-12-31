import { defineConfig } from 'vitest/config'

/** The server for the land. An agent or test that needs its own sets EARTH. */
const server = process.env.EARTH ?? 'http://localhost:8787'
export default defineConfig({
  server: { port: 5173, strictPort: true, proxy: { '/api': server, '/give': server }, watch: { ignored: ['**/store/**', '**/shots/**', '**/Real Earth Game Plan/**'] } },
  build: { target: 'es2023', chunkSizeWarningLimit: 1500 },
  worker: { format: 'es' },
  test: { include: ['tests/**/*.test.ts'] },
})
