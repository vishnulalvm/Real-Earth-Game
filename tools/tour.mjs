// Visits places one after another in the installed Chrome and puts a picture of each into one sheet. Tells how long the land took and how smooth it ran.
//   node tools/tour.mjs OUT.png "lat,lon lat,lon ..." [--url=http://localhost:8787] [--walk=MILLISECONDS] [--night] [--size=1280x720]
import { chromium } from '@playwright/test'
import { mkdirSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
const [out, places, ...rest] = process.argv.slice(2), opt = Object.fromEntries(rest.map(a => { const [k, ...v] = a.replace(/^--/, '').split('='); return [k, v.join('=') || true] }))
const lock = `${tmpdir()}/real-earth-chrome.lock`, sleep = ms => new Promise(f => setTimeout(f, ms))
for (;;) { try { mkdirSync(lock); break } catch { try { if (Date.now() - statSync(lock).mtimeMs > 120e3) { rmSync(lock, { recursive: true, force: true }); continue } } catch { continue } await sleep(250) } }
const free = () => rmSync(lock, { recursive: true, force: true }); process.on('exit', free); for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(1))
const [width, height] = String(opt.size ?? '1280x720').split('x').map(Number), browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-precise-memory-info'] }), log = new Set(), shots = []
let failed = false
try {
  const page = await browser.newPage({ viewport: { width, height } }); page.on('pageerror', e => { failed = true; log.add(`PAGE ERROR: ${e.stack ?? e.message}`) }); page.on('console', m => { if (/warn|error/.test(m.type())) log.add(`${m.type()}: ${m.text().slice(0, 300)}`) })
  await page.goto(opt.url ?? 'http://localhost:8787'); await page.waitForFunction(() => 'ready' in document.documentElement.dataset); await page.evaluate(day => { localStorage.setItem('walked', '1'); window.page.ui.set({ day }) }, !opt.night)
  for (const p of places.split(' ')) {
    const [lat, lon] = p.split(',').map(Number), t = Date.now()
    const how = await page.evaluate(async at => { const go = window.page.fly(at), skip = setInterval(() => dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape' })), 300); const off = setInterval(() => { if (window.page.ui.get().mode === 'ground') clearInterval(skip) }, 20); await Promise.race([go, new Promise(f => setTimeout(f, 25e3))]); clearInterval(skip); clearInterval(off); window.page.ui.set({ panel: null }); return window.page.ui.get().mode === 'ground' ? 'on the ground' : `NOT there: ${window.page.ui.get().hint?.text ?? window.page.ui.get().mode}` }, { lat, lon })
    const took = Date.now() - t; if (opt.walk) { await page.keyboard.down('w'); await sleep(+opt.walk); await page.keyboard.up('w') } await sleep(1200)
    const n = await page.evaluate(async () => { const gaps = []; let last = performance.now(); await new Promise(done => { const go = () => { const n = performance.now(); gaps.push(n - last); last = n; gaps.length < 60 ? requestAnimationFrame(go) : done() }; requestAnimationFrame(go) }); const w = window.numbers?.() ?? {}; return { fps: Math.round(6e4 / gaps.reduce((a, b) => a + b, 0)), longest: Math.round(Math.max(...gaps)), calls: w.calls, triangles: w.triangles, heapMB: Math.round(performance.memory.usedJSHeapSize / 1e6) } })
    shots.push((await page.screenshot({ type: 'jpeg', quality: 85 })).toString('base64')); console.log(p, how, `${(took / 1000).toFixed(1)} s`, JSON.stringify(n))
  }
  const cols = Math.ceil(Math.sqrt(shots.length)), w = Math.floor(1920 / cols), sheet = await browser.newPage({ viewport: { width: cols * w, height: Math.ceil(shots.length / cols) * Math.round(w * height / width) } })
  await sheet.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(${cols},${w}px)">${shots.map(s => `<img style="width:${w}px;display:block" src="data:image/jpeg;base64,${s}">`).join('')}`); mkdirSync('shots', { recursive: true }); await sheet.screenshot({ path: out })
} catch (e) { failed = true; console.error(e.message) } finally { await browser.close(); free() }
for (const l of [...log].slice(0, 15)) console.log(l); process.exit(failed ? 1 : 0)
