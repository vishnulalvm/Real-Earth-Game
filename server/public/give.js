// The page for givers. Everything that comes from files or from other people is put in as text, never as HTML.
const $ = id => document.getElementById(id), MB = 1 << 20
const KINDS = {
  height: { name: 'Heights', most: 32, files: '.asc,.hgt,.csv,.txt,.gpx,.tif,.tiff', say: 'GPX track, CSV with the columns lat, lon and elevation, ESRI .asc or GeoTIFF in degrees, or .hgt. At most 32\u00a0MB.' },
  picture: { name: 'Picture from above', most: 16, files: '.png,.jpg,.jpeg', say: 'PNG or JPEG, at most 16\u00a0MB and 16 million points. PNG may have transparent edges.' },
  map: { name: 'Map', most: 8, files: '.geojson,.json', say: 'GeoJSON, at most 8\u00a0MB. Houses may have floors, height and roof. Roads may have class, width and surface. Fields may have a crop.' },
  weather: { name: 'Weather', most: 2, files: '.csv,.txt,.json', say: 'CSV or JSON with time, temperature, humidity, rain in mm an hour, wind in km/h, and the direction it comes from. At most 2\u00a0MB.' },
}
const LICENCES = { 'ODbL 1.0': 'https://opendatacommons.org/licenses/odbl/1-0/', 'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/' }, MARKS = { good: 'Good', care: 'Look again', bad: 'Problem' }
const STATES = { waiting: 'Waiting', accepted: 'Accepted', refused: 'Refused', withdrawn: 'Taken back' }
const date = d => d ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(d)) : ''

/// Makes an element. Texts are texts.
function el(tag, more = {}, ...inside) { const e = document.createElement(tag); for (const [k, v] of Object.entries(more)) if (k === 'on') for (const [n, f] of Object.entries(v)) e.addEventListener(n, f); else if (v === true) e.setAttribute(k, ''); else if (v !== undefined && v !== null && v !== false) k === 'class' ? e.className = v : e.setAttribute(k, v); e.append(...inside.filter(i => i !== null && i !== undefined && i !== false)); return e }
const problem = (id, text) => { const p = $(id); p.textContent = text ?? ''; p.hidden = !text }
async function call(path, how = {}) {
  let r; try { r = await fetch(path, how) } catch { throw Error('We could not reach the server. Check your connection and try again.') }
  const body = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(Error(body.error ?? 'The server gave no answer that we understand. Try again.'), { status: r.status }); return body
}

// ---- What is known about a place
const Z = 32768, R = Math.PI / 180, tile = (lat, lon) => ({ x: Math.floor((lon + 180) / 360 * Z), y: Math.floor((1 - Math.asinh(Math.tan(lat * R)) / Math.PI) / 2 * Z) }), lonOf = x => x / Z * 360 - 180, latOf = y => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / Z))) / R
let middle = null, chosen = null, spot = null
const much = q => Math.max(0, Math.min(100, (q - 30) / 60 * 100))
const way = (dx, dy) => [dy && `${Math.abs(dy)} ${dy < 0 ? 'north' : 'south'}`, dx && `${Math.abs(dx)} ${dx < 0 ? 'west' : 'east'}`].filter(Boolean).join(', ') || 'the middle'

async function showPlace(lat, lon) {
  spot = [lat, lon]; middle = tile(lat, lon); $('lat').value = lat.toFixed(4); $('lon').value = lon.toFixed(4); problem('where-p')
  const { x, y } = middle, a = await call(`/api/quality/area?${new URLSearchParams({ west: lonOf(x - 3.9), east: lonOf(x + 4.9), north: latOf(y - 3.9), south: latOf(y + 4.9) })}`), cells = []
  for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
    const q = a.quality[(y + dy - a.y) * a.w + x + dx - a.x] ?? 0, b = el('button', { type: 'button', tabindex: dx || dy ? '-1' : '0', class: much(q) > 55 ? 'deep' : null, 'aria-label': `Square ${way(dx, dy)}: quality ${Math.round(q)} of 100`, 'aria-pressed': 'false', on: { click: () => choose(cells.indexOf(b)), keydown: move } }, q > 33 ? String(Math.round(q)) : '')
    b.style.setProperty('--much', much(q)); cells.push(b)
  }
  $('cells').replaceChildren(...cells); await choose(40)
}
function move(e) {
  const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!step) return; e.preventDefault()
  const all = [...$('cells').children], i = all.indexOf(e.currentTarget), x = i % 9 + step[0], y = Math.floor(i / 9) + step[1]; if (x < 0 || y < 0 || x > 8 || y > 8) return; all[y * 9 + x].focus(); all.forEach((b, k) => { b.tabIndex = k === y * 9 + x ? 0 : -1 })
}
async function choose(i) {
  const all = [...$('cells').children], dx = i % 9 - 4, dy = Math.floor(i / 9) - 4, now = chosen = `${middle.x + dx}/${middle.y + dy}`; all.forEach((b, k) => { b.setAttribute('aria-pressed', String(k === i)); b.tabIndex = k === i ? 0 : -1 })
  const q = await call(`/api/quality/15/${now}`); if (chosen !== now) return
  $('square-h').textContent = dx || dy ? `The square ${way(dx, dy)}` : 'The square in the middle'
  $('layers').replaceChildren(...[['height', 'Heights'], ['picture', 'Picture from above'], ['map', 'Houses, roads and fields'], ['weather', 'Weather']].map(([k, name]) => { const l = q.layers[k], gifts = l.from.filter(f => f.licence), bar = el('dd', { class: 'bar', 'aria-hidden': 'true' }); bar.style.setProperty('--much', l.quality); return el('div', {}, el('dt', {}, name), el('dd', { class: 'n' }, `${l.quality} of 100`), bar, el('dd', { class: 'who' }, gifts.length ? `Given by ${[...new Set(gifts.map(f => f.name))].join(', ')}` : k === 'weather' ? 'From the public weather service only' : 'From public sources only')) }))
  $('help').replaceChildren(...q.help.map(h => el('li', {}, h)))
}
const number = v => { const t = String(v).trim().replace(',', '.'); return t === '' ? NaN : Number(t) }
$('where').addEventListener('submit', e => {
  e.preventDefault(); const two = $('lat').value.split(/[,;\s]+/).filter(Boolean); if (two.length === 2 && two.every(v => Number.isFinite(+v))) [$('lat').value, $('lon').value] = two
  const lat = number($('lat').value), lon = number($('lon').value); if (!(Math.abs(lat) <= 84 && Math.abs(lon) <= 180)) return problem('where-p', 'Enter a latitude from -84 to 84 and a longitude from -180 to 180, for example 10.77 and 76.74.'); showPlace(lat, lon).catch(x => problem('where-p', x.message))
})
$('here').addEventListener('click', () => { if (!navigator.geolocation) return problem('where-p', 'This browser does not know where you are. Type the two numbers.'); navigator.geolocation.getCurrentPosition(p => showPlace(p.coords.latitude, p.coords.longitude).catch(x => problem('where-p', x.message)), () => problem('where-p', 'Your browser did not tell where you are. Allow it, or type the two numbers.'), { maximumAge: 6e5, timeout: 1e4 }) })

// ---- Small drawings: the gift beside what is known
const ink = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim()
const paper = (w, h, label) => { const c = el('canvas', { role: 'img', 'aria-label': label }); c.width = w; c.height = h; return [c, c.getContext('2d')] }
const small = (canvas, ...say) => el('figure', {}, canvas, el('figcaption', {}, ...say))
function heights({ w, h }, list, lo, hi, name) {
  const k = 8, [c, g] = paper(w * k, h * k, name), at = (x, y) => list[Math.max(0, Math.min(h - 1, y)) * w + Math.max(0, Math.min(w - 1, x))], span = Math.max(1, hi - lo), low = [92, 138, 96], mid = [214, 196, 140], top = [150, 88, 58]
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = at(x, y); if (v === null) continue; const t = (v - lo) / span, [a, b, s] = t < 0.5 ? [low, mid, t * 2] : [mid, top, t * 2 - 1], light = Math.max(0.72, Math.min(1.2, 1 + ((at(x + 1, y) ?? v) - (at(x - 1, y) ?? v) + (at(x, y + 1) ?? v) - (at(x, y - 1) ?? v)) / span * 1.6)); g.fillStyle = `rgb(${a.map((n, i) => Math.min(255, (n + (b[i] - n) * s) * light)).join()})`; g.fillRect(x * k, y * k, k, k) } return c
}
function colours({ w, h }, text, name) { const b = Uint8Array.from(atob(text), c => c.charCodeAt(0)), [c, g] = paper(w, h, name), d = g.createImageData(w, h); for (let i = 0; i < w * h; i++) { d.data.set(b.subarray(i * 3, i * 3 + 3), i * 4); d.data[i * 4 + 3] = 255 } g.putImageData(d, 0, 0); return c }
function things({ w, h, things: list }) {
  const [c, g] = paper(w + 24, h + 24, 'Drawing of the houses, roads, water and fields in the file'), css = [ink('--yours'), ink('--soft'), ink('--public'), ink('--real')]; g.lineJoin = 'round'
  for (const [kind, area, p] of list) { g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i] + 12, p[i + 1] + 12); g.fillStyle = g.strokeStyle = css[kind]; if (area) { g.closePath(); g.globalAlpha = kind === 0 ? 1 : 0.45; g.fill(); g.globalAlpha = 1; g.lineWidth = kind === 0 ? 3 : 1; g.stroke() } else { g.lineWidth = 5; g.stroke() } } return c
}
function weather({ given, known }) {
  const mine = given.filter(r => r[1] !== null).map(r => [r[0], r[1]]), pub = (known ?? []).filter(r => r[1] !== null), all = [...mine, ...pub]; if (mine.length < 2) return null
  const W = 680, H = 240, L = 44, B = 26, x0 = Math.min(...all.map(p => p[0])), x1 = Math.max(...all.map(p => p[0])), y0 = Math.floor(Math.min(...all.map(p => p[1])) - 1), y1 = Math.ceil(Math.max(...all.map(p => p[1])) + 1), X = t => L + (t - x0) / (x1 - x0 || 1) * (W - L - 8), Y = v => H - B - (v - y0) / (y1 - y0) * (H - B - 10), range = l => `${Math.round(Math.min(...l.map(p => p[1])))} to ${Math.round(Math.max(...l.map(p => p[1])))}\u00a0°C`
  const words = `Temperature. Station: ${range(mine)}.${pub.length ? ` Public weather: ${range(pub)}.` : ''}`, [c, g] = paper(W * 2, H * 2, words), said = el('span', {}, words), clock = t => new Intl.DateTimeFormat(undefined, { dateStyle: 'short', timeStyle: 'short' }).format(t)
  const draw = at => { g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, W, H); g.font = '13px system-ui, sans-serif'; g.fillStyle = ink('--soft'); g.strokeStyle = ink('--line'); g.lineWidth = 1; const step = Math.max(1, Math.ceil((y1 - y0) / 4)); g.textAlign = 'right'; for (let v = Math.ceil(y0 / step) * step; v <= y1; v += step) { g.beginPath(); g.moveTo(L, Y(v)); g.lineTo(W - 8, Y(v)); g.stroke(); g.fillText(`${v}°`, L - 8, Y(v) + 4) } g.textAlign = 'left'; g.fillText(clock(x0), L, H - 6); g.textAlign = 'right'; g.fillText(clock(x1), W - 8, H - 6)
    for (const [l, k] of [[pub, '--public'], [mine, '--yours']]) { g.strokeStyle = ink(k); g.lineWidth = 2; g.lineJoin = 'round'; g.beginPath(); l.forEach(p => g.lineTo(X(p[0]), Y(p[1]))); g.stroke() } if (at !== undefined) { g.strokeStyle = ink('--soft'); g.lineWidth = 1; g.beginPath(); g.moveTo(X(at), 10); g.lineTo(X(at), H - B); g.stroke() } }
  const near = (l, t) => l.reduce((a, p) => Math.abs(p[0] - t) < Math.abs(a[0] - t) ? p : a); draw()
  c.addEventListener('pointermove', e => { const r = c.getBoundingClientRect(), t = x0 + ((e.clientX - r.left) / r.width * W - L) / (W - L - 8) * (x1 - x0), m = near(mine, t), p = pub.length ? near(pub, t) : null; draw(m[0]); said.textContent = `${clock(m[0])}. Station: ${m[1]}\u00a0°C.${p ? ` Public weather: ${p[1]}\u00a0°C.` : ''}` }); c.addEventListener('pointerleave', () => { draw(); said.textContent = words })
  const f = small(c, el('span', {}, el('span', { class: 'key yours' }, 'Station'), pub.length ? el('span', { class: 'key public' }, 'Public weather') : null), said); f.className = 'wide'; return f
}
function look(s) {
  if (!s) return null; const box = el('div', { class: 'look' })
  if (s.type === 'height') { const v = s.given.filter(n => n !== null), k = s.known.filter(n => n !== null), all = [...v, ...k], lo = Math.min(...all), hi = Math.max(...all), say = l => `${Math.round(Math.min(...l))} to ${Math.round(Math.max(...l))}\u00a0m`; if (v.length) box.append(small(heights(s, s.given, lo, hi, `Heights in the file, ${say(v)}`), `In the file: ${say(v)}`)); if (k.length) box.append(small(heights(s, s.known, lo, hi, `Public heights, ${say(k)}`), `Known until now: ${say(k)}`)) }
  else if (s.type === 'picture') { box.append(small(colours(s, s.given, 'Small copy of the picture'), 'The picture')); if (s.known) box.append(small(colours(s, s.known, 'The same place from the satellite in 2016'), 'The same place from the satellite, 2016')) }
  else if (s.type === 'map') { const f = small(things(s), el('span', {}, ...[['yours', 'Houses'], ['road', 'Roads'], ['public', 'Water'], ['crop', 'Fields']].filter((k, i) => s.things.some(t => t[0] === i)).map(([k, name]) => el('span', { class: `key ${k}` }, name)))); f.className = 'large'; box.append(f) } else if (s.type === 'weather') { const f = weather(s); if (f) box.append(f); else return null }
  return box
}

// ---- One gift, as a card
const place = b => `${((b.south + b.north) / 2).toFixed(3)}, ${((b.west + b.east) / 2).toFixed(3)}`
const trust = t => t >= 0.8 ? 'The program found no reason for doubt.' : t >= 0.4 ? 'The program has some doubts. A person decides.' : 'The program has strong doubts. It will probably be refused.'
function card(g, { title, open, buttons = [] } = {}) {
  const n = g.squares, inside = [el('ul', { class: 'found' }, ...g.findings.map(f => el('li', { class: f.mark }, el('b', {}, MARKS[f.mark] ?? ''), el('span', {}, f.say)))), look(g.sketch)]
  return el('article', { class: 'gift' }, el('h3', {}, title ?? KINDS[g.kind].name, el('span', { class: `state ${g.state}` }, STATES[g.state])),
    el('p', { class: 'meta' }, `Given on ${date(g.given)}, near ${place(g.bounds)}${g.state === 'withdrawn' ? '' : `, ${n} square${n === 1 ? '' : 's'}`}. ${g.credit ? `Credit: ${g.credit}, ` : ''}${g.licence}.`), g.why ? el('p', {}, `Answer of the owner: ${g.why}`) : null,
    g.state === 'waiting' ? el('p', {}, trust(g.trust)) : null, open ? inside[0] : el('details', {}, el('summary', {}, 'Show what the program found'), ...inside.filter(Boolean)), open ? inside[1] : null, buttons.length ? el('div', { class: 'row' }, ...buttons) : null)
}
/// Asks before something that cannot be undone.
const ask = (title, text, yes) => new Promise(done => { $('ask-h').textContent = title; $('ask-t').textContent = text; $('ask-y').textContent = yes; const d = $('ask'); d.returnValue = 'no'; d.addEventListener('close', () => done(d.returnValue === 'yes'), { once: true }); d.showModal() })

// ---- Your gifts. Only this browser knows which they are.
const KEEP = 'real-earth-gifts', secrets = () => { try { const l = JSON.parse(localStorage.getItem(KEEP) ?? '[]'); return Array.isArray(l) ? l.filter(s => typeof s === 'string') : [] } catch { return [] } }, keep = l => { try { localStorage.setItem(KEEP, JSON.stringify([...new Set(l)].slice(0, 200))) } catch { /* a private window */ } }
const own = (g, secret) => [
  el('button', { type: 'button', class: 'quiet', on: { click: async e => { const b = e.currentTarget; try { await navigator.clipboard.writeText(`${location.origin}/give#gift=${secret}`); b.textContent = 'Link copied' } catch { b.replaceWith(el('code', {}, `${location.origin}/give#gift=${secret}`)) } } } }, 'Copy secret link'),
  g.state === 'withdrawn' ? null : el('button', { type: 'button', class: 'quiet', on: { click: async () => { if (!await ask('Take this gift back?', 'Its data are deleted here, and its squares are made again without it. You cannot undo this. Copies that others already made stay allowed.', 'Take gift back')) return; await call('/api/contributions/take-back', { method: 'POST', body: JSON.stringify({ gift: secret }) }).catch(x => alert(x.message)); $('result').hidden = true; await showMine(); if (spot) showPlace(...spot).catch(() => {}) } } }, 'Take gift back'),
].filter(Boolean)
async function showMine() {
  const list = secrets(), got = await Promise.all(list.slice(0, 20).map(s => call(`/api/contributions?gift=${encodeURIComponent(s)}`).then(g => card(g, { buttons: own(g, s) }), x => { if (x.status === 404) keep(secrets().filter(o => o !== s)); return x.status === 404 ? null : el('p', { class: 'problem' }, x.message) })))
  $('gifts').replaceChildren(...got.filter(Boolean)); if (!$('gifts').children.length) $('gifts').append(el('p', { class: 'empty' }, 'Gifts you send will show up here, with the answer of the owner.'))
}

// ---- Giving
const form = $('form'), kindNow = () => form.elements.kind.value, field = k => form.querySelector(`.part[data-kind="${kindNow()}"] [name="${k}"]`); let file = null
const zones = [-720, -660, -600, -570, -540, -480, -420, -360, -300, -240, -210, -180, -120, -60, 0, 60, 120, 180, 210, 240, 270, 300, 330, 345, 360, 390, 420, 480, 525, 540, 570, 600, 630, 660, 720, 765, 780, 840], here = -new Date().getTimezoneOffset(), zoneName = m => `UTC${m < 0 ? '-' : '+'}${Math.floor(Math.abs(m) / 60)}:${String(Math.abs(m) % 60).padStart(2, '0')}`
form.elements.zone.append(...[...new Set([here, ...zones])].sort((a, b) => a - b).map(m => { const o = el('option', { value: m }, m === here ? `${zoneName(m)}, as here` : zoneName(m)); o.selected = m === here; return o }))
function kindChanged() {
  const k = KINDS[kindNow()]; for (const p of form.querySelectorAll('.part')) p.classList.toggle('on', p.dataset.kind === kindNow()); $('file').accept = k.files; $('file-k').textContent = k.say; const licence = kindNow() === 'map' ? 'ODbL 1.0' : 'CC BY 4.0'; $('licence').textContent = licence; $('licence').href = LICENCES[licence]; if (file) take(file)
}
function take(f) {
  file = f; const k = KINDS[kindNow()]; $('file-n').textContent = f ? `${f.name}, ${f.size < MB ? `${Math.max(1, Math.round(f.size / 1024))}\u00a0KB` : `${(f.size / MB).toFixed(1)}\u00a0MB`}` : 'or drop it here'
  $('hgt').hidden = !(f && /\.hgt$/i.test(f.name) && !/^[ns]\d\d[ew]\d{3}\.hgt$/i.test(f.name)); problem('file-p', f && f.size > k.most * MB ? `This file is ${(f.size / MB).toFixed(0)}\u00a0MB. The limit is ${k.most}\u00a0MB. Cut it into parts.` : null)
}
for (const r of form.elements.kind) r.addEventListener('change', kindChanged); $('file').addEventListener('change', () => { if ($('file').files[0]) take($('file').files[0]) })
for (const n of ['dragenter', 'dragover']) $('drop').addEventListener(n, e => { e.preventDefault(); $('drop').classList.add('over') }); for (const n of ['dragleave', 'drop']) $('drop').addEventListener(n, () => $('drop').classList.remove('over'))
$('drop').addEventListener('drop', e => { e.preventDefault(); if (e.dataTransfer.files[0]) take(e.dataTransfer.files[0]) }); for (const n of ['dragover', 'drop']) addEventListener(n, e => e.preventDefault())
// Four numbers pasted at once fill all four edges.
form.addEventListener('paste', e => { const k = ['west', 'south', 'east', 'north'], n = e.clipboardData.getData('text').trim().split(/[,;\s]+/); if (kindNow() !== 'picture' || !k.includes(e.target.name) || n.length !== 4 || !n.every(v => Number.isFinite(+v))) return; e.preventDefault(); k.forEach((name, i) => { field(name).value = n[i] }) })

form.addEventListener('submit', async e => {
  e.preventDefault(); const kind = kindNow(), q = new URLSearchParams({ kind }), wrong = []; for (const i of form.querySelectorAll('[aria-invalid]')) i.removeAttribute('aria-invalid')
  const miss = (input, id, text) => { problem(id, text); input.setAttribute('aria-invalid', 'true'); wrong.push(input) }
  if (!file) miss($('file'), 'file-p', 'Choose a file first.'); else if (file.size > KINDS[kind].most * MB) miss($('file'), 'file-p', `This file is too large. The limit is ${KINDS[kind].most}\u00a0MB.`); else problem('file-p')
  for (const i of form.querySelectorAll('.part.on input:not([type=checkbox]), .part.on select')) { if (i.closest('[hidden]')) continue; const v = i.value.trim(); if (i.tagName === 'SELECT') { if (v) q.set(i.name, v); continue } if (!v && kind === 'weather') continue; const n = number(v); if (!Number.isFinite(n)) { if (wrong.length === 0) problem('file-p', `Enter the ${i.name} edge in degrees, for example ${i.placeholder}.`); i.setAttribute('aria-invalid', 'true'); wrong.push(i) } else q.set(i.name, n) }
  if (!form.elements.rights.checked) miss($('rights'), 'rights-p', 'Tick this box if you may share these data.'); else problem('rights-p'); if (wrong.length) return wrong[0].focus()
  if (kind === 'height' && form.elements.fit.checked) q.set('fit', 'yes'); if (/^[\w.-]{1,40}$/.test(file.name)) q.set('name', file.name); for (const k of ['credit', 'made']) if (form.elements[k].value.trim()) q.set(k, form.elements[k].value.trim()); q.set('rights', 'yes')
  $('send').disabled = true; $('busy').textContent = 'Sending and checking. This takes some seconds…'
  try {
    const g = await call(`/api/contributions?${q}`, { method: 'POST', body: file, headers: { 'Content-Type': 'application/octet-stream' } }); keep([g.secret, ...secrets()])
    $('result').replaceChildren(...card(g, { title: 'Thank you. Your gift waits for the owner now', open: true, buttons: own(g, g.secret) }).childNodes); $('result').hidden = false; $('result').focus(); $('result').scrollIntoView({ block: 'start' }); $('file').value = ''; take(null); form.elements.rights.checked = false; await showMine()
  } catch (x) { problem('file-p', x.message); $('file').focus() } finally { $('send').disabled = false; $('busy').textContent = '' }
})

// ---- For the owner
const TOKEN = 'real-earth-owner', token = () => { try { return sessionStorage.getItem(TOKEN) ?? '' } catch { return '' } }, heads = () => token() ? { Authorization: `Bearer ${token()}` } : {}
async function showWaiting() {
  problem('owner-p'); const state = $('state').value
  try {
    const l = await call(`/api/contributions?state=${state}`, { headers: heads() }); $('token-f').hidden = true
    $('waiting').replaceChildren(...l.gifts.map(g => { const why = el('input', { maxlength: '300' }), live = el('input', { type: 'checkbox', checked: g.live }), act = (what, say) => el('button', { type: 'button', class: what === 'accept' ? 'main' : 'quiet', on: { click: async e => { const c = e.currentTarget.closest('article'); try { await call(`/api/contributions/${g.id}`, { method: 'POST', headers: { ...heads(), 'Content-Type': 'application/json' }, body: JSON.stringify({ do: what, why: why.value, live: live.checked }) }); c.remove(); $('state').focus(); if (spot) showPlace(...spot).catch(() => {}); showWaiting() } catch (x) { problem('owner-p', x.message) } } } }, say)
      const c = card(g, { title: `${KINDS[g.kind].name}, gift ${g.id}`, open: true }); c.append(el('p', { class: 'meta' }, `Trust of the program: ${Math.round(g.trust * 100)} of 100.${g.fine ? ` One point about every ${g.fine < 1 ? `${Math.round(g.fine * 100)} cm` : `${g.fine.toFixed(1)} m`}.` : ''}`)); if (g.state === 'withdrawn') return c
      if (g.kind === 'weather') c.append(el('label', { class: 'check' }, live, el('span', {}, 'This station may send new readings without being asked again', el('small', {}, 'The program still checks each of them.')))); c.append(el('div', { class: 'row' }, el('label', { class: 'field' }, 'Answer to the giver (optional)', why), g.state !== 'accepted' || g.kind === 'weather' ? act('accept', g.state === 'accepted' ? 'Save' : 'Accept gift') : null, g.state !== 'refused' ? act('refuse', g.state === 'accepted' ? 'Take out of the world' : 'Refuse gift') : '')); return c }))
    if (!l.gifts.length) $('waiting').append(el('p', {}, state === 'waiting' ? 'Nothing waits. New gifts will show up here.' : 'There are none yet.'))
  } catch (x) { $('waiting').replaceChildren(); if (x.status === 401) { const f = $('token-f'), had = token(); f.hidden = false; if (had) { sessionStorage.removeItem(TOKEN); problem('owner-p', x.message) } } else problem('owner-p', x.message) }
}
$('owner').addEventListener('toggle', () => { if ($('owner').open) showWaiting() }); $('state').addEventListener('change', showWaiting); $('token-f').addEventListener('submit', e => { e.preventDefault(); try { sessionStorage.setItem(TOKEN, $('token').value.trim()) } catch { /* then it has to be typed again */ } $('token').value = ''; showWaiting() })

// ---- The start
const secret = /^#gift=([\w-]{32})$/.exec(location.hash)?.[1]; if (secret) { keep([secret, ...secrets()]); history.replaceState(null, '', `${location.pathname}#mine`) }
kindChanged(); showMine().catch(() => {})
const q = new URLSearchParams(location.search), la = number(q.get('lat') ?? ''), lo = number(q.get('lon') ?? '')
if (Math.abs(la) <= 84 && Math.abs(lo) <= 180) showPlace(la, lo).catch(x => problem('where-p', x.message)); else call('/api/world').then(w => showPlace(w.start.lat, w.start.lon)).catch(x => problem('where-p', x.message))
