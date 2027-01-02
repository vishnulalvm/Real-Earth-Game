// Makes the pictures of the collection of the hunter: one of each animal, all in one file with nothing behind them.
//   node tools/animal-pictures.mjs [http://localhost:5173]        a page server has to run there.
import { chromium } from '@playwright/test'
import { mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { PICTURES } from '../src/animals/hunt.ts'
const from = process.argv[2] ?? 'http://localhost:5173', out = fileURLToPath(new URL(`../public${PICTURES.file}`, import.meta.url))
// One Chrome at a time on this computer: the same lock as tools/look.mjs.
const lock = `${tmpdir()}/real-earth-chrome.lock`, sleep = ms => new Promise(f => setTimeout(f, ms))
for (;;) { try { mkdirSync(lock); break } catch { try { if (Date.now() - statSync(lock).mtimeMs > 120e3) { rmSync(lock, { recursive: true, force: true }); continue } } catch { continue } await sleep(250) } }
const free = () => rmSync(lock, { recursive: true, force: true }); process.on('exit', free); for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(1))
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--ignore-gpu-blocklist'] })
try {
  const page = await browser.newPage(); await page.goto(`${from}/trial/animals.html`); await page.waitForFunction(() => 'ready' in document.documentElement.dataset, null, { timeout: 45e3 })
  const data = await page.evaluate(p => window.portraits(p.wide, p.high, p.columns), PICTURES), file = Buffer.from(data.slice(data.indexOf(',') + 1), 'base64'); writeFileSync(out, file); console.log(out, `${Math.round(file.length / 1000)} KB`)
} finally { await browser.close(); free() }
