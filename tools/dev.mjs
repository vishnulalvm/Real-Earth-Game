// npm run dev: our server for the land and Vite for the page, together. When one ends, both end.
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('..', import.meta.url))
const parts = [['server/main.mjs'], ['node_modules/vite/bin/vite.js', ...process.argv.slice(2)]].map(args => spawn(process.execPath, args, { cwd: root, stdio: 'inherit' }))
const end = code => { for (const p of parts) p.kill(); process.exit(code ?? 0) }
for (const p of parts) p.on('exit', end)
process.on('SIGINT', () => end(0)); process.on('SIGTERM', () => end(0))
