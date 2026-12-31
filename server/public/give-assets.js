// "My assets": photos of the visitor's own things, cut out here, and 3D files. They stay in this browser, in the store from which the game takes them. See ASSETS in contract.txt.
import { THINGS, boxOf, modelProblem, record, smooth, solid } from './give-cut.js'

const NAME = 'real-earth-assets', BOX = 'assets', MB = 1 << 20, MOST = 40, SIDE = 1024
let db = null
const open = () => db ??= new Promise((ok, no) => { const a = indexedDB.open(NAME, 1); a.onupgradeneeded = () => { if (!a.result.objectStoreNames.contains(BOX)) a.result.createObjectStore(BOX, { keyPath: 'id' }) }; a.onerror = () => { db = null; no(a.error) }; a.onsuccess = () => { a.result.onversionchange = () => { a.result.close(); db = null }; ok(a.result) } })
/// Done means written, not only accepted.
const run = async (mode, work) => { const d = await open(); return new Promise((ok, no) => { const t = d.transaction(BOX, mode), r = work(t.objectStore(BOX)); t.oncomplete = () => ok(r?.result); t.onabort = t.onerror = () => no(t.error ?? Error('not written')) }) }

export function openOwn({ $, el, problem, ask }) {
  const canvas = $('own-map'), g = canvas.getContext('2d'), news = 'BroadcastChannel' in window ? new BroadcastChannel(NAME) : null, ink = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim()
  let file = null, image = null, line = [], closed = false, whole = false, clear = null, held = false, moved = 0, named = false, sized = false
  $('own-what').append(...THINGS.map(([k, name]) => el('option', { value: k }, name)))

  // ---- The line around the thing
  function draw() {
    if (!image) return; const w = canvas.width, h = canvas.height, at = ([x, y]) => [x * w, y * h]; g.clearRect(0, 0, w, h); g.drawImage(image, 0, 0, w, h); if (whole || !line.length) return
    const path = new Path2D(), l = closed ? smooth(line) : line; l.forEach((p, i) => i ? path.lineTo(...at(p)) : path.moveTo(...at(p))); if (closed) path.closePath()
    if (closed) { const out = new Path2D(); out.rect(0, 0, w, h); out.addPath(path); g.fillStyle = ink('--paper'); g.globalAlpha = 0.82; g.fill(out, 'evenodd'); g.globalAlpha = 1 }
    const k = w / canvas.clientWidth; for (const [colour, wide] of [['rgb(0 0 0 / .6)', 5], ['#fff', 2.5]]) { g.strokeStyle = colour; g.lineWidth = wide * k; g.lineJoin = 'round'; g.stroke(path) }
    if (!closed) { const [x, y] = at(line[0]); g.beginPath(); g.arc(x, y, 7 * k, 0, 7); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = 'rgb(0 0 0 / .6)'; g.lineWidth = 2 * k; g.stroke() }
  }
  const spot = e => { const r = canvas.getBoundingClientRect(); return [Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))] }
  const far = (a, b) => Math.hypot((a[0] - b[0]) * canvas.clientWidth, (a[1] - b[1]) * canvas.clientHeight), again = () => { line = []; closed = whole = false; problem('own-send-p'); draw() }
  const close = () => { const b = boxOf(line); closed = line.length > 2 && b.w * canvas.clientWidth > 24 && b.h * canvas.clientHeight > 24; if (!closed) line = [] }
  canvas.addEventListener('pointerdown', e => { if (!image || clear) return; if (closed || whole) again(); canvas.setPointerCapture(e.pointerId); held = true; moved = 0; const p = spot(e); if (line.length > 2 && far(p, line[0]) < 18) { held = false; close() } else line.push(p); draw() })
  canvas.addEventListener('pointermove', e => { if (!held) return; for (const s of e.getCoalescedEvents?.() ?? [e]) { const p = spot(s), d = far(p, line.at(-1)); if (d > 3) { line.push(p); moved += d } } draw() })
  // One long pull goes all around. Short ones are taps from corner to corner.
  for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => { if (!held) return; held = false; if (moved > 120) close(); draw(); if (closed) problem('own-send-p') })
  $('own-again').addEventListener('click', again); $('own-whole').addEventListener('click', () => { again(); whole = true; draw(); problem('own-send-p') })

  // ---- The form
  function what() { const [, , name, wide] = THINGS.find(t => t[0] === $('own-what').value); if (!named) $('own-name').value = name; if (!sized) $('own-wide').value = wide }
  $('own-what').addEventListener('change', what); $('own-name').addEventListener('input', () => { named = $('own-name').value !== '' }); $('own-wide').addEventListener('input', () => { sized = $('own-wide').value !== '' })
  function stop() { image?.close(); file = image = clear = null; line = []; closed = whole = named = sized = false; $('own-form').hidden = true; $('own-file').value = ''; $('own-what').value = 'motorbike'; what() }
  $('own-stop').addEventListener('click', () => { stop(); problem('own-p') })

  async function take(f) {
    problem('own-p'); problem('own-send-p'); $('own-said').hidden = true; const wrong = say => { problem('own-p', say); $('assets').scrollIntoView() }, is3D = /\.glb$/i.test(f.name)
    if (/\.(heic|heif)$/i.test(f.name)) return wrong('This photo is in the form of an iPhone (HEIC), which cannot be read here. Save it as JPG and add it again.'); if (f.type.startsWith('video/')) return wrong('Videos do not work. Add a photo instead.')
    if (/\.(obj|gltf|usdz|ply|fbx|stl|blend)$/i.test(f.name)) return wrong('3D files only work as GLB. Look for "Export" and "GLB" in your program or app.'); if (f.size > (is3D ? 40 : 100) * MB) return wrong(`This file is ${Math.ceil(f.size / MB)}\u00a0MB. The limit is ${is3D ? 40 : 100}\u00a0MB.`)
    let next = null; if (is3D) { const bad = modelProblem(await f.arrayBuffer()); if (bad) return wrong(bad) } else try { next = await createImageBitmap(f) } catch { return wrong('This file cannot be opened. Add a photo as JPG or PNG, or a 3D file as GLB.') }
    stop(); file = f; image = next; $('own-form').hidden = false; $('own-cut').hidden = is3D
    if (image) {
      // A picture without a background is ready: many phones can lift a thing out of a photo.
      const k = Math.min(1, 1000 / Math.max(image.width, image.height)); canvas.width = Math.max(1, Math.round(image.width * k)); canvas.height = Math.max(1, Math.round(image.height * k)); const tall = Math.min(innerHeight * 0.62, 560); canvas.style.width = `${Math.round(Math.min(canvas.width, tall * image.width / image.height))}px`; draw(); clear = solid(g.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height); $('own-cut').hidden = !!clear
    }
    $('own-form').scrollIntoView({ block: 'start' }); (clear || is3D ? $('own-name') : canvas).focus({ preventScroll: true })
  }
  /// The thing alone, on a clear ground, and a small one for lists.
  async function cut() {
    const l = clear || whole ? null : smooth(line), b = clear ?? (whole ? { x: 0, y: 0, w: 1, h: 1 } : boxOf(l)), pw = b.w * image.width, ph = b.h * image.height, make = async (most, type) => {
      const k = Math.min(1, most / Math.max(pw, ph)), c = el('canvas'), q = c.getContext('2d'); c.width = Math.max(2, Math.round(pw * k)); c.height = Math.max(2, Math.round(ph * k)); const at = ([x, y]) => [(x - b.x) / b.w * c.width, (y - b.y) / b.h * c.height]
      if (l) { q.beginPath(); l.forEach((p, i) => i ? q.lineTo(...at(p)) : q.moveTo(...at(p))); q.closePath(); q.clip() } q.imageSmoothingQuality = 'high'; q.drawImage(image, b.x * image.width, b.y * image.height, pw, ph, 0, 0, c.width, c.height); return type === 'url' ? c.toDataURL('image/webp', 0.8) : new Promise(f => c.toBlob(f, 'image/webp', 0.9))
    }
    return { file: await make(SIDE), small: await make(160, 'url'), ratio: ph / pw }
  }
  $('own-form').addEventListener('submit', async e => {
    e.preventDefault(); problem('own-send-p'); const wide = parseFloat($('own-wide').value.replace(',', '.')), name = $('own-name').value.trim(), miss = (input, say) => { problem('own-send-p', say); input.focus() }
    if (image && !clear && !whole && !closed) return miss(canvas, 'Draw a line around it first, or press "Keep the whole photo".'); if (!name) return miss($('own-name'), 'Give it a name, for example "My motorbike".'); if (!(wide >= 0.05 && wide <= 60)) return miss($('own-wide'), 'Type how long it is in metres, for example 2.')
    $('own-send').disabled = true
    try {
      const made = image ? await cut() : { file: new Blob([await file.arrayBuffer()], { type: 'model/gltf-binary' }) }, a = record({ name, what: $('own-what').value, kind: image ? 'photo' : 'model', wide, ...made }); if (a.high >= 60) return miss($('own-wide'), 'That would be higher than 60 metres. Type a smaller length.')
      if (await run('readonly', b => b.count()) >= MOST) return miss($('own-send'), `At most ${MOST} assets are possible. Delete one first.`); await run('readwrite', b => b.put(a)); navigator.storage?.persist?.().catch(() => {}); news?.postMessage('changed'); stop(); await show()
      $('own-said').textContent = `${a.name} is in your assets. In the game open the menu, then My assets, and press ${a.name}: it stands where you are.${a.what === 'motorbike' || a.what === 'bicycle' ? ' You can ride it.' : ''}`; $('own-said').hidden = false; $('own-said').scrollIntoView({ block: 'center' })
    } catch (x) { problem('own-send-p', x?.name === 'QuotaExceededError' ? 'There is no room left in this browser. Delete an asset first.' : 'It could not be saved. A private window does not allow that; try a normal one.') } finally { $('own-send').disabled = false }
  })

  // ---- The list
  const NS = 'http://www.w3.org/2000/svg', cube = () => { const s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); for (const [k, v] of [['d', 'm12 3.5 7.5 4.2v8.6L12 20.5l-7.5-4.2V7.7zM4.5 7.7 12 12l7.5-4.3M12 12v8.5'], ['fill', 'none'], ['stroke', 'currentColor'], ['stroke-width', '1.2'], ['stroke-linejoin', 'round']]) p.setAttribute(k, v); s.append(p); return s }
  async function show() {
    let all = []; try { all = await run('readonly', b => b.getAll()) } catch { /* then there are none */ } all = all.filter(a => a?.v === 1).sort((a, b) => b.added - a.added)
    $('own-list').replaceChildren(...all.map(a => el('li', {}, el('figure', {}, a.small ? el('img', { src: a.small, alt: '' }) : cube()), el('b', {}, a.name), el('span', { class: 'hint' }, `${a.wide.toLocaleString()}\u00a0m long${a.at ? ', stands in the game' : ''}`),
      el('button', { type: 'button', class: 'quiet', 'aria-label': `Delete ${a.name}`, on: { click: async () => { if (!await ask(`Delete ${a.name}?`, 'It goes out of your assets and out of the game. You cannot undo this.', 'Delete it')) return; await run('readwrite', b => b.delete(a.id)).catch(() => {}); news?.postMessage('changed'); $('own-said').hidden = true; await show() } } }, 'Delete'))))
    if (!all.length) $('own-list').append(el('li', { class: 'empty' }, 'What you add will show up here.'))
  }
  $('own-file').addEventListener('change', () => { if ($('own-file').files[0]) take($('own-file').files[0]) }); news?.addEventListener('message', show); new ResizeObserver(draw).observe(canvas)
  // Before the page itself takes what is dropped: here it is always an asset.
  $('assets').addEventListener('drop', e => { e.preventDefault(); e.stopPropagation(); $('own-drop').classList.remove('over'); if (e.dataTransfer.files[0]) take(e.dataTransfer.files[0]) }); for (const n of ['dragenter', 'dragover']) $('own-drop').addEventListener(n, () => $('own-drop').classList.add('over')); $('own-drop').addEventListener('dragleave', () => $('own-drop').classList.remove('over'))
  stop(); show(); return { take }
}
