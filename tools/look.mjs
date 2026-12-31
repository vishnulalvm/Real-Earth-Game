// Looks at a page in the installed Chrome, with the graphics card, and tells what it cost.
//   node tools/look.mjs URL OUT.png [--size=1280x720] [--wait=SECONDS after it is ready] [--do="JAVASCRIPT to run before the picture"] [--keys="w 2000, Space"] [--row=COUNT,MILLISECONDS] [--fps]
// A page is ready when <html data-ready> is set. --row takes a row of pictures into one: for movements. Only one Chrome runs at a time on this computer, the others wait.
import { chromium } from '@playwright/test'
import { mkdirSync, rmSync, statSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { tmpdir } from 'node:os'
const [url, out, ...rest] = process.argv.slice(2), opt = Object.fromEntries(rest.map(a => { const [k, ...v] = a.replace(/^--/, '').split('='); return [k, v.join('=') || true] }))
const lock = `${tmpdir()}/real-earth-chrome.lock`, sleep = ms => new Promise(f => setTimeout(f, ms))
for (;;) { try { mkdirSync(lock); break } catch { try { if (Date.now() - statSync(lock).mtimeMs > 120e3) { rmSync(lock, { recursive: true, force: true }); continue } } catch { continue } await sleep(250) } }
const free = () => rmSync(lock, { recursive: true, force: true }); process.on('exit', free); for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(1))
const [width, height] = String(opt.size ?? '1280x720').split('x').map(Number), log = []; let failed = false
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-precise-memory-info'] })
try {
  const page = await browser.newPage({ viewport: { width, height } })
  page.on('console', m => { if (m.type() !== 'debug') log.push(`${m.type()}: ${m.text()}`) }); page.on('pageerror', e => { failed = true; log.push(`PAGE ERROR: ${e.stack ?? e.message}`) })
  const t = Date.now(); await page.goto(url); await page.waitForFunction(() => 'ready' in document.documentElement.dataset, null, { timeout: 45e3 }); const ready = Date.now() - t
  if (opt.do) await page.evaluate(String(opt.do))
  for (const k of String(opt.keys ?? '').split(',').map(s => s.trim()).filter(Boolean)) { const [key, ms] = k.split(' '); if (ms) { await page.keyboard.down(key); await sleep(+ms); await page.keyboard.up(key) } else await page.keyboard.press(key) }
  if (opt.wait) await sleep(+opt.wait * 1000)
  mkdirSync(dirname(resolve(out)), { recursive: true })
  if (opt.row) {
    const [count, gap] = String(opt.row).split(',').map(Number), shots = []
    for (let i = 0; i < count; i++) { const at = Date.now(); shots.push((await page.screenshot({ type: 'jpeg', quality: 80 })).toString('base64')); await sleep(Math.max(0, (gap || 200) - (Date.now() - at))) }
    const cols = Math.ceil(Math.sqrt(count)), w = Math.floor(1920 / cols), sheet = await browser.newPage({ viewport: { width: cols * w, height: Math.ceil(count / cols) * Math.round(w * height / width) } })
    await sheet.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(${cols},${w}px)">${shots.map(s => `<img style="width:${w}px;display:block" src="data:image/jpeg;base64,${s}">`).join('')}`); await sheet.screenshot({ path: out })
  } else await page.screenshot({ path: out })
  const numbers = await page.evaluate(async fps => {
    const got = { ...(window.numbers?.() ?? {}), heapMB: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1e6), loadedMB: +(performance.getEntriesByType('resource').reduce((s, r) => s + (r.transferSize || 0), 0) / 1e6).toFixed(2) }
    if (fps) { const gaps = []; let last = performance.now(); await new Promise(done => { const go = () => { const n = performance.now(); gaps.push(n - last); last = n; gaps.length < 180 ? requestAnimationFrame(go) : done() }; requestAnimationFrame(go) }); got.fps = Math.round(1000 * gaps.length / gaps.reduce((a, b) => a + b)); got.longestMs = Math.round(Math.max(...gaps)) }
    return got
  }, !!opt.fps)
  console.log(JSON.stringify({ readyMs: ready, ...numbers }))
} catch (e) { failed = true; console.error(e.message) } finally { await browser.close(); free() }
for (const l of [...new Set(log)].slice(0, 25)) console.log(l.slice(0, 400)); process.exit(failed ? 1 : 0)
