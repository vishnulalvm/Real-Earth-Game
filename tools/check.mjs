// npm run check: types, lint and all tests. What does not disturb each other runs side by side; the browser comes last and alone, for it measures.
import { spawn } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('..', import.meta.url)), bin = n => `node_modules/.bin/${n}`
const run = (name, cmd, args, env = {}) => new Promise(done => {
  const t = Date.now(), p = spawn(cmd, args, { cwd: root, env: { ...process.env, ...env } }); let out = ''
  p.stdout.on('data', d => { out += d }); p.stderr.on('data', d => { out += d })
  p.on('close', code => { console.log(`${code ? 'FAILED' : 'ok    '} ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`); if (code) console.log(out.slice(-6000)); done(!code) })
})
const server = readdirSync(`${root}server/test`).filter(f => f.endsWith('.test.mjs')).map(f => `server/test/${f}`), slow = server.filter(f => /hostile/.test(f))
const first = await Promise.all([
  run('types', bin('tsc'), []), run('lint', bin('oxlint'), ['src', 'tools', 'tests', 'trial']), run('logic', bin('vitest'), ['run', '--maxWorkers=3']),
  run('server', process.execPath, ['--test', '--test-concurrency=3', ...server.filter(f => !slow.includes(f))]), ...slow.map(f => run(f.split('/').at(-1), process.execPath, ['--test', f])),
])
let good = first.every(Boolean)
if (good && !process.argv.includes('--quick')) good = await run('build', bin('vite'), ['build']) && await run('browser', bin('playwright'), ['test'])
process.exit(good ? 0 : 1)
