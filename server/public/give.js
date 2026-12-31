// The page for givers. Everything that comes from files or from other people is put in as text, never as HTML.
import { across, edgesOf, kindOf, placeOf, readPhoto, sizeOf } from './give-photo.js'
import { openPlace } from './give-place.js'
import { openOwn } from './give-assets.js'

const $ = id => document.getElementById(id), MB = 1 << 20
/// `most`: megabytes that the server takes. A picture is made smaller here first, so it may be larger.
const KINDS = { height: { name: 'Heights', most: 32, now: 'Your heights are' }, picture: { name: 'Picture from above', most: 16, now: 'Your picture is' }, map: { name: 'Map', most: 8, now: 'Your map is' }, weather: { name: 'Weather', most: 2, now: 'Your weather station is' } }, OPENS = 200
const LICENCES = { 'ODbL 1.0': 'https://opendatacommons.org/licenses/odbl/1-0/', 'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/' }, MARKS = { good: 'Good', care: 'Look again', bad: 'Problem' }
const STATES = { waiting: 'Waiting', accepted: 'In the world', refused: 'Taken out', withdrawn: 'Taken back' }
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
  spot = [lat, lon]; middle = tile(lat, lon); $('spot').value = `${lat.toFixed(4)}, ${lon.toFixed(4)}`; problem('where-p')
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
/// A place that somebody typed: two numbers, or the name of a town. The names are those that the game shows on the Earth.
const KERALA = [['Palakkad', 10.7867, 76.6548], ['Thrissur', 10.5276, 76.2144], ['Kozhikode', 11.2588, 75.7804], ['Malappuram', 11.051, 76.0711], ['Kannur', 11.8745, 75.3704], ['Kasaragod', 12.4996, 74.9869], ['Kalpetta', 11.6103, 76.0828], ['Munnar', 10.0889, 77.0595], ['Kottayam', 9.5916, 76.5222], ['Alappuzha', 9.4981, 76.3388], ['Kollam', 8.8932, 76.6141], ['Pathanamthitta', 9.2648, 76.787], ['Thiruvananthapuram', 8.5241, 76.9366]]  // Most of them are missing on the Earth, which names large towns only.
let towns = null; const plain = t => t.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase()
async function placeIn(text) {
  const two = text.trim().split(/[,;\s]+/).map(Number); if (two.length === 2 && two.every(Number.isFinite)) { if (Math.abs(two[0]) <= 84 && Math.abs(two[1]) <= 180) return two; throw Error('Latitude goes from -84 to 84, longitude from -180 to 180. In Kerala they are about 10.77, 76.74.') }
  const say = 'Type a larger town near it, or its latitude and longitude, for example 10.77, 76.74.', want = plain(text); if (!want) throw Error(say)
  towns ??= call('/earth/names.json').then(n => [...KERALA, ...n.towns, ...n.countries]).catch(() => { towns = null; return KERALA }); const list = await towns, t = list.find(n => plain(n[0]) === want) ?? (want.length > 2 ? list.find(n => plain(n[0]).startsWith(want)) : null)
  if (!t) throw Error(`We do not know "${text.trim().slice(0, 40)}". ${say}`); return [t[1], t[2]]
}
const whereIAm = () => new Promise((ok, bad) => { if (!navigator.geolocation) return bad(Error('This browser does not know where you are. Type a town instead.')); navigator.geolocation.getCurrentPosition(p => ok([p.coords.latitude, p.coords.longitude]), () => bad(Error('Your browser did not tell where you are. Allow it, or type a town.')), { maximumAge: 6e5, timeout: 1e4 }) })
$('where').addEventListener('submit', e => { e.preventDefault(); placeIn($('spot').value).then(p => showPlace(...p)).catch(x => problem('where-p', x.message)) })
$('here').addEventListener('click', () => whereIAm().then(p => showPlace(...p)).catch(x => problem('where-p', x.message)))

const mine = openOwn({ $, el, problem, ask: (...a) => ask(...a) })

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
const trust = t => t >= 0.8 ? 'The program found no reason for doubt.' : t >= 0.4 ? 'The program has some doubts.' : 'The program has strong doubts.'
function card(g, { title, open, say, buttons = [] } = {}) {
  const n = g.squares, inside = [el('ul', { class: 'found' }, ...g.findings.map(f => el('li', { class: f.mark }, el('b', {}, MARKS[f.mark] ?? ''), el('span', {}, f.say)))), look(g.sketch)]
  return el('article', { class: 'gift' }, el('h3', {}, title ?? KINDS[g.kind].name, say ? null : el('span', { class: `state ${g.state}` }, STATES[g.state])),
    el('p', { class: 'meta' }, `Given on ${date(g.given)}, near ${place(g.bounds)}${g.state === 'withdrawn' ? '' : `, ${n} square${n === 1 ? '' : 's'}`}. ${g.credit ? `Credit: ${g.credit}, ` : ''}${g.licence}.`), g.why ? el('p', {}, `Answer of the owner: ${g.why}`) : null,
    say ? el('p', {}, say) : null, g.state === 'waiting' ? el('p', {}, trust(g.trust)) : null, open ? inside[0] : el('details', {}, el('summary', {}, 'Show what the program found'), ...inside.filter(Boolean)), open ? inside[1] : null, buttons.length ? el('div', { class: 'row' }, ...buttons) : null)
}
/// Asks before something that cannot be undone.
const ask = (title, text, yes) => new Promise(done => { $('ask-h').textContent = title; $('ask-t').textContent = text; $('ask-y').textContent = yes; const d = $('ask'); d.returnValue = 'no'; d.addEventListener('close', () => done(d.returnValue === 'yes'), { once: true }); d.showModal() })

// ---- Your gifts. Only this browser knows which they are.
const KEEP = 'real-earth-gifts', secrets = () => { try { const l = JSON.parse(localStorage.getItem(KEEP) ?? '[]'); return Array.isArray(l) ? l.filter(s => typeof s === 'string') : [] } catch { return [] } }, keep = l => { try { localStorage.setItem(KEEP, JSON.stringify([...new Set(l)].slice(0, 200))) } catch { /* a private window */ } }
const own = (g, secret) => [
  g.state === 'accepted' ? el('a', { class: 'button', href: `/#at=${((g.bounds.south + g.bounds.north) / 2).toFixed(5)},${((g.bounds.west + g.bounds.east) / 2).toFixed(5)}` }, 'Go there') : null,
  el('button', { type: 'button', class: 'quiet', on: { click: async e => { const b = e.currentTarget; try { await navigator.clipboard.writeText(`${location.origin}/give#gift=${secret}`); b.textContent = 'Link copied' } catch { b.replaceWith(el('code', {}, `${location.origin}/give#gift=${secret}`)) } } } }, 'Copy secret link'),
  g.state === 'withdrawn' ? null : el('button', { type: 'button', class: 'quiet', on: { click: async () => { if (!await ask('Take this gift back?', 'Its data are deleted here, and its squares are made again without it. You cannot undo this. Copies that others already made stay allowed.', 'Take gift back')) return; await call('/api/contributions/take-back', { method: 'POST', body: JSON.stringify({ gift: secret }) }).catch(x => alert(x.message)); $('result').hidden = true; await showMine(); if (spot) showPlace(...spot).catch(() => {}) } } }, 'Take gift back'),
].filter(Boolean)
async function showMine() {
  const list = secrets(), got = await Promise.all(list.slice(0, 20).map(s => call(`/api/contributions?gift=${encodeURIComponent(s)}`).then(g => card(g, { buttons: own(g, s) }), x => { if (x.status === 404) keep(secrets().filter(o => o !== s)); return x.status === 404 ? null : el('p', { class: 'problem' }, x.message) })))
  $('gifts').replaceChildren(...got.filter(Boolean)); if (!$('gifts').children.length) $('gifts').append(el('p', { class: 'empty' }, 'What you give will show up here.'))
}

// ---- Giving
const form = $('form'), kindNow = () => form.elements.kind.value, field = k => form.querySelector(`.part[data-kind="${kindNow()}"] [name="${k}"]`), EDGES = ['west', 'south', 'east', 'north']; let file = null, photo = null, laid = false
const zones = [-720, -660, -600, -570, -540, -480, -420, -360, -300, -240, -210, -180, -120, -60, 0, 60, 120, 180, 210, 240, 270, 300, 330, 345, 360, 390, 420, 480, 525, 540, 570, 600, 630, 660, 720, 765, 780, 840], here = -new Date().getTimezoneOffset(), zoneName = m => `UTC${m < 0 ? '-' : '+'}${Math.floor(Math.abs(m) / 60)}:${String(Math.abs(m) % 60).padStart(2, '0')}`
form.elements.zone.append(...[...new Set([here, ...zones])].sort((a, b) => a - b).map(m => { const o = el('option', { value: m }, m === here ? `${zoneName(m)}, as here` : zoneName(m)); o.selected = m === here; return o }))

// The picture on the map. The slider for the size goes from 10 m to 20 km, each step the same share.
const map = openPlace($('map'), { moved: () => { laid = true; problem('send-p') } }), wideOf = v => 10 * 2000 ** (v / 1000), length = m => m < 1000 ? `${Math.round(m)}\u00a0m wide` : `${(m / 1000).toFixed(1)}\u00a0km wide`
function sliders() { const at = map.at; if (!at) return; $('wide').value = Math.round(Math.log(at.wide / 10) / Math.log(2000) * 1000); $('turn').value = Math.round(at.turn); $('wide-n').textContent = length(at.wide); $('turn-n').textContent = `${Math.round(at.turn)}°` }
$('wide').addEventListener('input', () => { map.change({ wide: wideOf(+$('wide').value) }); $('wide-n').textContent = length(map.at?.wide ?? 0) }); $('turn').addEventListener('input', () => { map.change({ turn: +$('turn').value }); $('turn-n').textContent = `${$('turn').value}°` })
$('in').addEventListener('click', () => map.zoom(1.6)); $('out').addEventListener('click', () => map.zoom(1 / 1.6))
const bring = p => { problem('find-p'); problem('send-p'); map.look(...p, { one: Math.min(map.view.one, 2), bring: !laid }) }
$('find-go').addEventListener('click', () => placeIn($('find').value).then(bring).catch(x => problem('find-p', x.message))); $('find-me').addEventListener('click', () => whereIAm().then(bring).catch(x => problem('find-p', x.message)))
$('find').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('find-go').click() } })
/// The four edges, when somebody typed all of them.
const typed = () => { const v = EDGES.map(k => number(form.querySelector(`#more .part[data-kind="picture"] [name="${k}"]`).value)); return v.every(Number.isFinite) && v[0] < v[2] && v[1] < v[3] ? Object.fromEntries(EDGES.map((k, i) => [k, v[i]])) : null }
form.addEventListener('change', e => { const t = photo && EDGES.includes(e.target.name) && typed(); if (t) { map.lay(photo, placeOf(t)); laid = true; sliders() } })

function kindChanged() {
  const kind = kindNow(); for (const p of form.querySelectorAll('.part')) p.classList.toggle('on', p.dataset.kind === kind); const licence = kind === 'map' ? 'ODbL 1.0' : 'CC BY 4.0'; $('licence').textContent = licence; $('licence').href = LICENCES[licence]
  $('hgt').hidden = !(file && /\.hgt$/i.test(file.name) && !/^[ns]\d\d[ew]\d{3}\.hgt$/i.test(file.name)); if (!$('hgt').hidden) $('more').open = true; problem('send-p')
}
/// Back to the start: nothing is chosen.
function clear() { file = photo = null; laid = false; map.lay(null, null); $('file').value = ''; $('rest').hidden = true; $('works').hidden = false; $('drop').classList.remove('small'); $('pick').textContent = 'Choose a file'; $('file-n').textContent = 'or drop it here'; for (const i of $('more').querySelectorAll('.part input')) i.value = ''; $('more').open = false; $('turn').value = 0; form.elements.rights.checked = false; kindChanged() }
/// Asks what a photo shows. True: the land. False: something else, which goes to the assets.
let answer = null
const landOrThing = f => new Promise(done => { answer?.(null); answer = v => { answer = null; $('which').hidden = true; if (v === false) mine.take(f); done(v) }; $('rest').hidden = true; $('works').hidden = true; $('which').hidden = false; $('which').focus() })
$('is-land').addEventListener('click', () => answer?.(true)); $('is-thing').addEventListener('click', () => { answer?.(false); if (!file) $('works').hidden = false; else $('rest').hidden = false })
async function take(f) {
  problem('file-p'); problem('find-p'); $('result').hidden = true; $('which').hidden = true; let is
  try { is = kindOf(f.name, await f.slice(0, 4000).text(), f.type) } catch { is = { say: 'This file cannot be read. Choose it again.' } }
  // A file that was chosen before stays.
  const wrong = say => problem('file-p', say); if (is.say) return wrong(is.say); if (is.kind === 'model') return mine.take(f)
  if (is.kind !== 'picture' && f.size > KINDS[is.kind].most * MB) return wrong(`This file is ${Math.ceil(f.size / MB)}\u00a0MB. The limit is ${KINDS[is.kind].most}\u00a0MB. Cut it into parts.`); if (f.size > OPENS * MB) return wrong(`This picture is ${Math.ceil(f.size / MB)}\u00a0MB. The limit is ${OPENS}\u00a0MB. Make it smaller first.`)
  let image = null, knows = {}; if (is.kind === 'picture') { try { image = await createImageBitmap(f) } catch { return wrong('This picture cannot be opened. Save it as JPG or PNG and drop it again.') } try { knows = readPhoto(await f.slice(0, 1 << 20).arrayBuffer()) } catch { /* then the giver says where it is */ } }
  if (knows.tilt > 35) return wrong('In this photo the camera looks to the side. Only photos that look straight down can be laid on the land.')
  // A photo that does not come from a drone can just as well show a bike.
  if (image && knows.up === undefined && !await landOrThing(f)) return image.close()
  file = f; photo = image; laid = false; form.elements.kind.value = is.kind; $('file-n').textContent = `${f.name}, ${f.size < MB ? `${Math.max(1, Math.round(f.size / 1024))}\u00a0KB` : `${(f.size / MB).toFixed(1)}\u00a0MB`}`; $('pick').textContent = 'Choose another'; $('drop').classList.add('small'); $('works').hidden = true; $('rest').hidden = false
  // A picture is a picture. Among the others somebody may know better than we do.
  $('is').hidden = !!image; for (const o of form.elements.kind.options) o.hidden = o.disabled = o.value === 'picture' && !image
  kindChanged(); if (image) lay(knows)
}
function lay(knows) {
  const wide = across(knows, photo.width, photo.height), there = knows.lat !== undefined, [lat, lon] = there ? [knows.lat, knows.lon] : spot ?? [10.77, 76.74]; laid = there
  map.lay(photo, { lat, lon, wide: wide ?? 150, turn: knows.turn ?? 0 }); sliders(); $('seek').hidden = there
  const how = 'Drag it until its roads and houses lie on the lines of the map.'
  $('lay-k').textContent = there && wide ? `Your drone wrote down where it was, so the picture lies there already. ${how}` : there ? `The photo says where it was taken, but not how large it is. ${how} Use "Size" and "Turn".` : `This picture does not say where it was taken. Find the place first. ${how} Use "Size" and "Turn".`
}
$('file').addEventListener('change', () => { if ($('file').files[0]) take($('file').files[0]) }); form.elements.kind.addEventListener('change', kindChanged)
for (const n of ['dragenter', 'dragover']) $('drop').addEventListener(n, () => $('drop').classList.add('over')); for (const n of ['dragleave', 'drop']) $('drop').addEventListener(n, () => $('drop').classList.remove('over'))
// Whoever misses the box a little has dropped the file all the same.
addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => { e.preventDefault(); if (e.dataTransfer?.files[0]) take(e.dataTransfer.files[0]) })
// Four numbers pasted at once fill all four edges.
form.addEventListener('paste', e => { const n = e.clipboardData.getData('text').trim().split(/[,;\s]+/); if (kindNow() !== 'picture' || !EDGES.includes(e.target.name) || n.length !== 4 || !n.every(v => Number.isFinite(+v))) return; e.preventDefault(); EDGES.forEach((name, i) => { field(name).value = n[i] }); e.target.dispatchEvent(new Event('change', { bubbles: true })) })

/// The picture as the server wants it: north up, not larger than needed, with clear corners when it was turned. What the camera wrote into the file stays here.
async function picture() {
  const t = typed(), at = t ? placeOf(t) : map.at, box = t ? { ...t, metres: [at.wide, (t.north - t.south) * 111320] } : edgesOf(at, photo.width, photo.height)
  if (t && /^image\/(jpeg|png)$/.test(file.type) && file.size <= KINDS.picture.most * MB && photo.width * photo.height <= 1 << 24) return [file, t]
  const high = t ? box.metres[1] : at.wide * photo.height / photo.width
  for (let most = 2200; most > 300; most *= 0.75) {
    const [w, h] = sizeOf(at, photo.width, photo.height, most), c = el('canvas'), g = c.getContext('2d'); c.width = w; c.height = h; g.imageSmoothingQuality = 'high'; g.translate(w / 2, h / 2); g.scale(w / box.metres[0], h / box.metres[1]); g.rotate(at.turn * Math.PI / 180); g.drawImage(photo, -at.wide / 2, -high / 2, at.wide, high)
    const b = await new Promise(f => c.toBlob(f, at.turn === 0 && file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png', 0.92)); if (b && b.size <= KINDS.picture.most * MB) return [b, box]
  }
  throw Error('This picture is too large. Make it smaller and drop it again.')
}
form.addEventListener('submit', async e => {
  e.preventDefault(); if (!file) return problem('file-p', 'Choose a file first.'); const kind = kindNow(), q = new URLSearchParams({ kind, rights: 'yes' }); for (const i of form.querySelectorAll('[aria-invalid]')) i.removeAttribute('aria-invalid'); problem('send-p'); problem('rights-p')
  const miss = (input, id, text) => { problem(id, text); input.setAttribute('aria-invalid', 'true'); input.focus() }
  if (kind === 'picture' && !laid && !typed()) return miss($('map'), 'send-p', 'Drag the picture to its place on the map first.')
  if (!form.elements.rights.checked) return miss($('rights'), 'rights-p', 'Tick this box if you may share it.')
  if (kind !== 'picture') for (const i of $('more').querySelectorAll('.part.on input, .part.on select')) { const v = i.value.trim(); if (!v || i.closest('[hidden]')) continue; if (i.name === 'is') q.set('is', v); else if (Number.isFinite(number(v))) q.set(i.name, number(v)); else { $('more').open = true; return miss(i, 'send-p', `"${v.slice(0, 20)}" is not a number. Type degrees, for example ${i.placeholder}.`) } }
  if (kind === 'height') { q.set('fit', 'auto'); if (/^[\w.-]{1,40}$/.test(file.name)) q.set('name', file.name) } for (const k of ['credit', 'made']) if (form.elements[k].value.trim()) q.set(k, form.elements[k].value.trim())
  $('send').disabled = true; $('busy').textContent = 'Sending and checking. This takes some seconds…'
  try {
    let body = file; if (kind === 'picture') { const [b, box] = await picture(); body = b; for (const k of EDGES) q.set(k, box[k]) }
    const g = await call(`/api/contributions?${q}`, { method: 'POST', body, headers: { 'Content-Type': 'application/octet-stream' } }), there = g.state === 'accepted'; keep([g.secret, ...secrets()])
    const say = !there ? null : kind === 'weather' ? 'The weather there now follows your station while its readings are less than 90 minutes old.' : 'The land is being made again. If the game is open there, it changes by itself in about a minute.'
    $('result').replaceChildren(...card(g, { title: there ? `${KINDS[kind].now} in the world` : 'Thank you. The owner of this server looks at it first', say, buttons: own(g, g.secret) }).childNodes); clear(); $('result').hidden = false; $('result').focus(); $('result').scrollIntoView({ block: 'center' }); await showMine(); if (spot) showPlace((g.bounds.south + g.bounds.north) / 2, (g.bounds.west + g.bounds.east) / 2).catch(() => {})
  } catch (x) { problem('send-p', x.message); if (kind !== 'picture' && /column|zone|where the station|does not say|name where/.test(x.message)) $('more').open = true; $('send-p').focus() } finally { $('send').disabled = false; $('busy').textContent = '' }
})

// ---- For the owner
const TOKEN = 'real-earth-owner', token = () => { try { return sessionStorage.getItem(TOKEN) ?? '' } catch { return '' } }, heads = () => token() ? { Authorization: `Bearer ${token()}` } : {}
async function showWaiting(first) {
  problem('owner-p'); let state = $('state').value
  try {
    let l = await call(`/api/contributions?state=${state}`, { headers: heads() }); $('token-f').hidden = true
    // When the server is set so that gifts wait, those come first.
    if (first === true && l.counts.waiting) { state = $('state').value = 'waiting'; l = await call('/api/contributions?state=waiting', { headers: heads() }) }
    $('waiting').replaceChildren(...l.gifts.map(g => { const why = el('input', { maxlength: '300' }), live = el('input', { type: 'checkbox', checked: g.live }), act = (what, say) => el('button', { type: 'button', class: what === 'accept' ? 'main' : 'quiet', on: { click: async e => { const c = e.currentTarget.closest('article'); try { await call(`/api/contributions/${g.id}`, { method: 'POST', headers: { ...heads(), 'Content-Type': 'application/json' }, body: JSON.stringify({ do: what, why: why.value, live: live.checked }) }); c.remove(); $('state').focus(); if (spot) showPlace(...spot).catch(() => {}); showWaiting() } catch (x) { problem('owner-p', x.message) } } } }, say)
      const c = card(g, { title: `${KINDS[g.kind].name}, gift ${g.id}`, open: true }); c.append(el('p', { class: 'meta' }, `Trust of the program: ${Math.round(g.trust * 100)} of 100.${g.fine ? ` One point about every ${g.fine < 1 ? `${Math.round(g.fine * 100)} cm` : `${g.fine.toFixed(1)} m`}.` : ''}`)); if (g.state === 'withdrawn') return c
      if (g.kind === 'weather') c.append(el('label', { class: 'check' }, live, el('span', {}, 'This station may send new readings without being asked again', el('small', {}, 'The program still checks each of them.')))); c.append(el('div', { class: 'row' }, el('label', { class: 'field' }, 'Answer to the giver (optional)', why), g.state !== 'accepted' || g.kind === 'weather' ? act('accept', g.state === 'accepted' ? 'Save' : 'Accept gift') : null, g.state !== 'refused' ? act('refuse', g.state === 'accepted' ? 'Take out of the world' : 'Refuse gift') : '')); return c }))
    if (!l.gifts.length) $('waiting').append(el('p', {}, { waiting: 'Nothing waits. A gift that passes the checks goes into the world by itself.', accepted: 'Nobody has given anything yet.', refused: 'Nothing was taken out.' }[state]))
  } catch (x) { $('waiting').replaceChildren(); if (x.status === 401) { const f = $('token-f'), had = token(); f.hidden = false; if (had) { sessionStorage.removeItem(TOKEN); problem('owner-p', x.message) } } else problem('owner-p', x.message) }
}
$('owner').addEventListener('toggle', () => { if ($('owner').open) showWaiting(true) }); $('state').addEventListener('change', () => showWaiting()); $('token-f').addEventListener('submit', e => { e.preventDefault(); try { sessionStorage.setItem(TOKEN, $('token').value.trim()) } catch { /* then it has to be typed again */ } $('token').value = ''; showWaiting(true) })

// ---- The start
const secret = /^#gift=([\w-]{32})$/.exec(location.hash)?.[1]; if (secret) { keep([secret, ...secrets()]); history.replaceState(null, '', `${location.pathname}#mine`) }
clear(); showMine().catch(() => {})
const q = new URLSearchParams(location.search), la = number(q.get('lat') ?? ''), lo = number(q.get('lon') ?? '')
if (Math.abs(la) <= 84 && Math.abs(lo) <= 180) showPlace(la, lo).catch(x => problem('where-p', x.message)); else call('/api/world').then(w => showPlace(w.start.lat, w.start.lon)).catch(x => problem('where-p', x.message))
