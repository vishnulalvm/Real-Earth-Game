// Makes the pictures and names of the home page once, and keeps them in the project. No visitor ever asks NASA.
//   node tools/earth-pictures.mjs [pictures] [names]        without words: both. The originals stay in the temp folder of the system.
// Pictures: NASA Earth Observatory (Blue Marble Next Generation 2004, Black Marble 2016). Names: Natural Earth, public domain.
import { chromium } from '@playwright/test'
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
const raw = `${tmpdir()}/real-earth-originals`, out = fileURLToPath(new URL('../public/earth/', import.meta.url)), want = process.argv.slice(2)
mkdirSync(raw, { recursive: true }); mkdirSync(out, { recursive: true })
const sleep = ms => new Promise(f => setTimeout(f, ms)), NASA = 'https://assets.science.nasa.gov/content/dam/science/esd/eo/images'
const months = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
const pictures = [...months.map((m, i) => { const n = String(i + 1).padStart(2, '0'); return { name: `day-${n}`, url: `${NASA}/bmng/bmng-topography-bathymetry/${m}/world.topo.bathy.2004${n}.3x5400x2700.jpg` } }),
  { name: 'night', url: `${NASA}/imagerecords/144000/144898/BlackMarble_2016_01deg.jpg` }]

async function load(url, file) {
  if (existsSync(file)) return file
  for (let go = 1; ; go++) try {
    const r = await fetch(url, { signal: AbortSignal.timeout(90e3) }); if (!r.ok) throw new Error(`${r.status}`)
    writeFileSync(`${file}.part`, Buffer.from(await r.arrayBuffer())); renameSync(`${file}.part`, file); console.log('loaded', url.split('/').pop()); return file
  } catch (e) { if (go === 5) throw new Error(`${url}: ${e.message}`); await sleep(1500 * go) }
}

async function makePictures() {
  const left = [...pictures]
  await Promise.all([0, 1].map(async () => { for (let p; (p = left.shift());) await load(p.url, `${raw}/${p.name}.jpg`) }))
  // One Chrome at a time on this computer: the same lock as tools/look.mjs.
  const lock = `${tmpdir()}/real-earth-chrome.lock`
  for (;;) { try { mkdirSync(lock); break } catch { try { if (Date.now() - statSync(lock).mtimeMs > 120e3) { rmSync(lock, { recursive: true, force: true }); continue } } catch { continue } await sleep(250) } }
  const free = () => rmSync(lock, { recursive: true, force: true }); process.on('exit', free)
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const page = await browser.newPage()
    await page.route('http://earth.local/**', r => { const f = new URL(r.request().url()).pathname.slice(1); return f ? r.fulfill({ body: readFileSync(`${raw}/${f}`), contentType: 'image/jpeg' }) : r.fulfill({ body: '<!doctype html>', contentType: 'text/html' }) })
    await page.goto('http://earth.local/')
    for (const p of pictures) for (const [size, width, limit] of [['small', 2048, p.name === 'night' ? 130e3 : 245e3], ['sharp', p.name === 'night' ? 3600 : 4096, p.name === 'night' ? 500e3 : 1150e3]]) {
      const got = await page.evaluate(async ({ file, width, limit }) => {
        const bits = await createImageBitmap(await (await fetch(file)).blob(), { resizeWidth: width, resizeHeight: width / 2, resizeQuality: 'high' })
        const canvas = Object.assign(document.createElement('canvas'), { width, height: width / 2 }); canvas.getContext('2d').drawImage(bits, 0, 0); bits.close()
        // The best quality that stays under the limit.
        let low = .3, high = .93, best = null
        for (let i = 0; i < 6; i++) { const q = (low + high) / 2, b = await new Promise(f => canvas.toBlob(f, 'image/webp', q)); if (b.size <= limit) { best = { b, q }; low = q } else high = q }
        best ??= { q: .3, b: await new Promise(f => canvas.toBlob(f, 'image/webp', .3)) }
        const bytes = new Uint8Array(await best.b.arrayBuffer()); let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768)); return { data: btoa(s), q: best.q }
      }, { file: `/${p.name}.jpg`, width, limit })
      const body = Buffer.from(got.data, 'base64'); writeFileSync(`${out}${p.name}-${size}.webp`, body); console.log(`${p.name}-${size}.webp`, Math.round(body.length / 1024), 'KB, quality', got.q.toFixed(2))
    }
  } finally { await browser.close(); free() }
}

async function makeNames() {
  const base = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/'
  const read = async f => JSON.parse(readFileSync(await load(base + f, `${raw}/${f}`), 'utf8')).features.map(f => ({ ...f.properties, at: f.geometry.coordinates }))
  const round = n => Math.round(n * 1000) / 1000
  const countries = (await read('ne_50m_admin_0_countries.geojson')).filter(c => (c.LABELRANK ?? 9) <= 6 && Number.isFinite(c.LABEL_X)).map(c => [c.NAME_EN ?? c.NAME, round(c.LABEL_Y), round(c.LABEL_X), c.LABELRANK])
  const towns = (await read('ne_10m_populated_places_simple.geojson')).filter(t => t.pop_max > 90000 && t.scalerank <= 8).sort((a, b) => a.scalerank - b.scalerank || b.pop_max - a.pop_max).slice(0, 2600).map(t => [t.name, round(t.at[1]), round(t.at[0]), t.scalerank])
  const text = `{\n"from": "Made with Natural Earth (naturalearthdata.com), public domain",\n"form": "name, latitude, longitude, rank: 0 is the largest",\n"countries": [\n${countries.map(c => JSON.stringify(c)).join(',\n')}\n],\n"towns": [\n${towns.map(c => JSON.stringify(c)).join(',\n')}\n]\n}\n`
  writeFileSync(`${out}names.json`, text); console.log('names.json', countries.length, 'countries', towns.length, 'towns', Math.round(text.length / 1024), 'KB')
}
if (!want.length || want.includes('names')) await makeNames()
if (!want.length || want.includes('pictures')) await makePictures()
