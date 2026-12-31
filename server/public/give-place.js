// The small map on which somebody lays a picture where it belongs: drag the picture, drag the map, turn and size it with two sliders. Only our own server is asked for the map.
const RAD = Math.PI / 180, ROUND = 111320 * 360, SMALL = 0.05, LARGE = 4000
const xOf = lon => (lon + 180) / 360, yOf = lat => (1 - Math.asinh(Math.tan(lat * RAD)) / Math.PI) / 2, lonOf = x => x * 360 - 180, latOf = y => Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) / RAD

/// `moved` is called when a person moved the picture. The place of the picture is {lat, lon, wide, turn}: its middle, metres from its left to its right edge, degrees clockwise from north.
export function openPlace(canvas, { moved = () => {} } = {}) {
  const g = canvas.getContext('2d'), tiles = new Map(), fingers = new Map(), ink = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  let view = { lat: 10.77, lon: 76.74, one: 0.8 }, picture = null, at = null, grip = null, asked = 0
  // Points of the screen for the whole Earth, at the zoom of now. `one` is metres for one point.
  const scale = () => ROUND * Math.cos(view.lat * RAD) / view.one, size = () => [canvas.clientWidth, canvas.clientHeight]
  const toScreen = (lat, lon) => { const [w, h] = size(), s = scale(); return [w / 2 + (xOf(lon) - xOf(view.lon)) * s, h / 2 + (yOf(lat) - yOf(view.lat)) * s] }
  const toPlace = (px, py) => { const [w, h] = size(), s = scale(); return { lat: Math.max(-84, Math.min(84, latOf(yOf(view.lat) + (py - h / 2) / s))), lon: lonOf(((xOf(view.lon) + (px - w / 2) / s) % 1 + 1) % 1) } }
  const redraw = () => { if (!asked) asked = requestAnimationFrame(() => { asked = 0; draw() }) }

  /// A piece of the map; null until it is there, and for good when it does not come.
  function piece(key, load) { if (!tiles.has(key)) { if (tiles.size > 300) tiles.clear(); const t = { value: null }; tiles.set(key, t); load().then(v => { t.value = v; redraw() }, () => {}) } return tiles.get(key).value }
  // The public picture is dark, so it is made brighter once, when it comes.
  const photo = (z, x, y) => piece(`p${z}/${x}/${y}`, async () => { const i = new Image(); i.src = z === 14 ? `/api/known/picture/14/${x}/${y}` : `/api/far/picture/${z}/${x}/${y}`; await i.decode(); const c = document.createElement('canvas'), b = c.getContext('2d'); c.width = c.height = 256; b.filter = 'brightness(1.7)'; b.drawImage(i, 0, 0, 256, 256); return c })
  const lines = (x, y) => piece(`m${x}/${y}`, async () => { const r = await fetch(`/api/known/map/14/${x}/${y}`); if (!r.ok) throw Error('no map'); const m = await r.json(), path = (list, close) => { const p = new Path2D(); for (const l of list) { for (let i = 0; i < l.length; i += 2) i ? p.lineTo(l[i], l[i + 1]) : p.moveTo(l[0], l[1]); if (close) p.closePath() } return p }; return { size: m.size, houses: path(m.houses, true), roads: path(m.roads), water: path(m.water, true) } })
  function each(z, fn) { const [w, h] = size(), n = 2 ** z, s = scale() / n, x0 = xOf(view.lon) * n, y0 = yOf(view.lat) * n; for (let y = Math.floor(y0 - h / 2 / s); y <= y0 + h / 2 / s; y++) for (let x = Math.floor(x0 - w / 2 / s); x <= x0 + w / 2 / s; x++) if (y >= 0 && y < n) fn((x % n + n) % n, y, w / 2 + (x - x0) * s, h / 2 + (y - y0) * s, s) }

  function draw() {
    const [w, h] = size(), k = Math.min(2, devicePixelRatio || 1); if (!w || !h) return; if (canvas.width !== Math.round(w * k) || canvas.height !== Math.round(h * k)) { canvas.width = Math.round(w * k); canvas.height = Math.round(h * k) }
    g.setTransform(k, 0, 0, k, 0, 0); g.globalAlpha = 1; g.fillStyle = ink('--rough'); g.fillRect(0, 0, w, h); g.imageSmoothingQuality = 'high'
    const z = view.one < 14 ? 14 : Math.max(3, Math.min(12, Math.round(Math.log2(scale() / 256)))); each(z, (x, y, px, py, s) => { const c = photo(z, x, y); if (c) g.drawImage(c, px, py, s + 0.5, s + 0.5) })
    if (picture && at) { const [px, py] = toScreen(at.lat, at.lon), pw = at.wide / view.one, ph = pw * picture.height / picture.width; g.save(); g.translate(px, py); g.rotate(at.turn * RAD); g.globalAlpha = grip?.what === 'picture' ? 0.6 : 0.85; g.drawImage(picture, -pw / 2, -ph / 2, pw, ph); g.globalAlpha = 1; g.lineWidth = 2; g.strokeStyle = ink('--press'); g.strokeRect(-pw / 2, -ph / 2, pw, ph); g.restore() }
    // The lines lie over the picture, so that one can see whether roads and houses meet.
    if (view.one < 6) each(14, (x, y, px, py, s) => { const m = lines(x, y); if (!m) return; const f = s / m.size, thick = v => v / f; g.save(); g.beginPath(); g.rect(px, py, s, s); g.clip(); g.translate(px, py); g.scale(f, f); g.lineJoin = g.lineCap = 'round'
      g.globalAlpha = 0.35; g.fillStyle = '#4f9ae0'; g.fill(m.water); g.globalAlpha = 0.9
      const road = Math.max(1.5, Math.min(5, 3 / view.one)); for (const [colour, wide] of [['rgb(0 0 0 / .55)', road + 2], ['#fff', road]]) { g.strokeStyle = colour; g.lineWidth = thick(wide); g.stroke(m.roads) }
      if (view.one < 3) for (const [colour, wide] of [['rgb(0 0 0 / .55)', 3], ['#ffd27a', 1.5]]) { g.strokeStyle = colour; g.lineWidth = thick(wide); g.stroke(m.houses) } g.restore() })
    // A scale: some round number of metres.
    const most = 110 * view.one, ten = 10 ** Math.floor(Math.log10(most)), long = [5, 2, 1].map(v => v * ten).find(v => v <= most), text = long >= 1000 ? `${long / 1000} km` : `${long} m`; g.font = '600 13px system-ui, sans-serif'; g.lineCap = 'butt'
    for (const [colour, wide] of [['rgb(0 0 0 / .6)', 5], ['#fff', 2]]) { g.strokeStyle = colour; g.lineWidth = wide; g.beginPath(); g.moveTo(14, h - 14); g.lineTo(14 + long / view.one, h - 14); g.stroke() } g.lineWidth = 3; g.strokeStyle = 'rgb(0 0 0 / .6)'; g.strokeText(text, 14, h - 22); g.fillStyle = '#fff'; g.fillText(text, 14, h - 22)
  }

  // ---- The hand
  const spot = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] }
  const onPicture = ([x, y]) => { if (!at) return false; const [px, py] = toScreen(at.lat, at.lon), a = -at.turn * RAD, u = (x - px) * Math.cos(a) - (y - py) * Math.sin(a), v = (x - px) * Math.sin(a) + (y - py) * Math.cos(a), pw = Math.max(44, at.wide / view.one), ph = Math.max(44, at.wide / view.one * picture.height / picture.width); return Math.abs(u) <= pw / 2 && Math.abs(v) <= ph / 2 }
  /// Zooms so that the place under a point of the screen stays there.
  function zoom(by, point = size().map(v => v / 2)) { const before = toPlace(...point); view.one = Math.max(SMALL, Math.min(LARGE, view.one / by)); const after = toPlace(...point); view = { ...view, lat: Math.max(-84, Math.min(84, view.lat + before.lat - after.lat)), lon: view.lon + before.lon - after.lon }; redraw() }
  const shift = (what, dx, dy) => { if (what === 'picture') { const [px, py] = toScreen(at.lat, at.lon); Object.assign(at, toPlace(px + dx, py + dy)); moved(at) } else { const [w, h] = size(); Object.assign(view, toPlace(w / 2 - dx, h / 2 - dy)) } redraw() }
  const middle = () => { const l = [...fingers.values()]; return { x: (l[0][0] + l[1][0]) / 2, y: (l[0][1] + l[1][1]) / 2, far: Math.hypot(l[0][0] - l[1][0], l[0][1] - l[1][1]) } }
  canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); const p = spot(e); fingers.set(e.pointerId, p); grip = fingers.size === 2 ? { what: 'both', ...middle() } : { what: onPicture(p) ? 'picture' : 'map' }; canvas.classList.toggle('held', true); redraw() })
  canvas.addEventListener('pointermove', e => { const p = spot(e), old = fingers.get(e.pointerId); if (!old) { canvas.classList.toggle('over', onPicture(p)); return } fingers.set(e.pointerId, p)
    if (fingers.size === 2) { const m = middle(); if (grip.far > 10 && m.far > 10) zoom(m.far / grip.far, [m.x, m.y]); shift('map', m.x - grip.x, m.y - grip.y); grip = { what: 'both', ...m } } else if (fingers.size === 1 && grip.what !== 'both') shift(grip.what, p[0] - old[0], p[1] - old[1]) })
  for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, e => { fingers.delete(e.pointerId); if (!fingers.size) { grip = null; canvas.classList.toggle('held', false) } redraw() })
  // The wheel belongs to the page until somebody has clicked into the map.
  canvas.addEventListener('wheel', e => { if (document.activeElement !== canvas && !e.ctrlKey) return; e.preventDefault(); zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0018)), spot(e)) }, { passive: false })
  canvas.addEventListener('keydown', e => { const go = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (go) { e.preventDefault(); const n = e.shiftKey ? 1 : 10; shift(at ? 'picture' : 'map', go[0] * n, go[1] * n) } else if (e.key === '+' || e.key === '=') zoom(1.4); else if (e.key === '-') zoom(1 / 1.4) })
  new ResizeObserver(redraw).observe(canvas); matchMedia('(prefers-color-scheme: dark)').addEventListener('change', redraw)

  return {
    get at() { return at && { ...at } }, get view() { return { ...view } }, zoom,
    /// Shows a place. With a picture that nobody has moved yet, the picture comes along.
    look(lat, lon, { one, bring = false } = {}) { view = { lat, lon, one: one ?? view.one }; if (bring && at) Object.assign(at, { lat, lon }); redraw() },
    /// Lays a picture on the map; the map then shows it with some land around.
    lay(image, where) { picture = image; at = where && { ...where }; if (at) { const [w, h] = size(), high = at.wide * image.height / image.width; view = { lat: at.lat, lon: at.lon, one: Math.max(SMALL, Math.min(LARGE, Math.max(at.wide / (w || 600), high / (h || 400)) * 2.2)) } } redraw() },
    change(more) { if (at) { Object.assign(at, more); redraw() } },
  }
}
