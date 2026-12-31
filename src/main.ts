/** The page: the Earth, the way down, and the visit. One renderer for all of it, and only one of the two scenes in memory, except during the flight. */
import * as THREE from 'three'
import { createRoot } from 'react-dom/client'
import { createElement } from 'react'
import { App } from './ui/App'
import { FRESH, act, live, say, ui } from './ui/store'
import { createNumbers } from './ui/numbers'
import { createSizes } from './visit/sizes'
import { createEarth, type Earth } from './earth/earth'
import { placeFrom, type Place } from './world/geo'
import { SETTINGS } from './settings'
import { openSaves } from './saving/saving'
import { openAssets } from './assets/shelf'
import { createSound } from './sound/sound'
import { isNight, sunHigh } from './visit/hour'
import type { Visit } from './visit/visit'

const canvas = document.querySelector<HTMLCanvasElement>('#world')!, veil = document.querySelector<HTMLElement>('#veil')!
createRoot(document.querySelector('#ui')!).render(createElement(App))

function start(): void {
  let renderer: THREE.WebGLRenderer
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }) }
  catch { say('This browser cannot show the Earth in 3D. Please try a new Chrome, Edge, Safari or Firefox.'); return }
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.info.autoReset = true

  let earth: Earth | null = null, visit: Visit | null = null, going = 0, flight: ReturnType<Earth['flyTo']> | null = null, last = performance.now(), from: Place = SETTINGS.start, open = 0
  const sizes = createSizes(renderer, (w, h) => { earth?.resize(w, h); visit?.resize(w, h) }), numbers = createNumbers(renderer, () => ({ 'points for a dot': sizes.ratio().toFixed(2), ...visit?.numbers() }))
  const saves = openSaves(), sound = createSound(); sound.volume(ui.get().sound); sound.scene('earth')
  for (const e of ['pointerdown', 'keydown'] as const) addEventListener(e, () => sound.wake(), { passive: true })
  document.querySelector('#ui')!.addEventListener('click', (e) => { if ((e.target as Element).closest('button')) sound.click() })
  const showKept = async () => { const kept = await saves.places(); ui.set({ kept }) }
  /** The visitor's own things: in the menu, and in the world. */
  const own = openAssets(), showOwn = async () => { const list = await own.all(); ui.set({ assets: list.map((a) => ({ id: a.id, name: a.name, small: a.small, placed: !!a.at })) }); visit?.assets(list); return list }
  own.onChange(() => void showOwn())
  const newEarth = () => { const e = createEarth({ renderer, dom: canvas, calm: ui.get().calm }); e.resize(innerWidth, innerHeight); e.onTap(tapped); return e }

  /** A tap on the Earth puts the dot there and offers the flight. */
  function tapped(p: Place): void {
    if (ui.get().panel) return ui.set({ panel: null })
    earth?.dot(p); const words = `${Math.abs(p.lat).toFixed(2)}° ${p.lat < 0 ? 'south' : 'north'}, ${Math.abs(p.lon).toFixed(2)}° ${p.lon < 0 ? 'west' : 'east'}`
    say(words, { action: { label: 'Fly here', run: () => void fly(p) } })
  }

  async function fly(p: Place): Promise<void> {
    const mine = ++going; say(null); ui.set({ panel: null, finding: false, name: null, bigMap: false })
    if (Math.abs(p.lat) > 84) return say('There is no land to walk on so near to the pole. Tap another place.', { stays: 6 })
    // From the ground first up to the Earth, then down again.
    if (visit) await back()
    if (mine !== going || !earth) return
    ui.set({ mode: 'flying', making: null }); from = p
    // The land is asked for at once, so that most of the waiting happens during the flight.
    const loading = import('./visit/visit').then((m) => (mine === going ? m.openVisit({ renderer, dom: canvas, place: p, sound, parked: (id, at) => void own.place(id, at) }) : null))
    loading.catch(() => {})
    // By night one falls through dark clouds.
    const light = ui.get().day ? 1 : Math.min(1, Math.max(0, (sunHigh(p, Date.now()) + 0.2) / 0.3)); veil.style.background = `rgb(${[24 + 196 * light, 32 + 199 * light, 45 + 193 * light].map(Math.round).join(' ')})`
    sound.scene('falling'); earth.dot(p); flight = earth.flyTo(p); await flight.done; flight = null
    let next: Visit | null = null; try { next = await loading } catch { /* said below */ }
    if (mine !== going) return next?.dispose()
    if (!next) { say('The land could not be loaded. Is the internet there?', { stays: 8 }); return void (await up(p)) }
    visit = next; next.resize(innerWidth, innerHeight); earth.dispose(); earth = null; open = 1; ui.set({ mode: 'making' }); sound.scene('making')
    const how = await next.begin(); if (mine !== going) return
    if (how !== 'landed') { await back(); return say(how === 'water' ? 'Only water here. Tap a place on land.' : 'There is no land to show here now. Tap another place, or try again later.', { stays: 10 }) }
    ui.set({ mode: 'ground', making: null }); sound.scene('ground'); document.documentElement.dataset.landed = '1'; void showOwn()
    setTimeout(() => { if (visit === next) void saves.setLast({ name: ui.get().name ?? 'the last place', ...next.here() }) }, 2500)
    const first = !localStorage.getItem('walked'), touch = matchMedia('(pointer: coarse)').matches
    if (first) { say(touch ? 'Left thumb walks, right thumb looks around' : 'W A S D to walk, drag to look around', { stays: 6 }); try { localStorage.setItem('walked', '1') } catch { /* fine */ } }
    if (isNight(p) && !ui.get().day) setTimeout(() => { if (visit === next && !ui.get().hint && !ui.get().day) say('It is night here now.', { action: { label: 'Show it by day', run: () => { say(null); ui.set({ day: true }) } }, stays: 12 }) }, first ? 6500 : 900)
  }
  const up = async (p: Place) => { if (earth) { await earth.rise(p); ui.set({ mode: 'earth', making: null }) } }
  /** Back to the Earth. The land is freed. */
  async function back(): Promise<void> {
    if (!visit) return; ui.set({ mode: 'flying', making: null, name: null, bigMap: false }); say(null)
    void saves.setLast({ name: ui.get().name ?? 'the last place', ...visit.here() }); sound.scene('earth')
    const old = visit; visit = null; old.dispose(); earth = newEarth(); delete document.documentElement.dataset.landed; await up(from)
  }

  act.earth = () => { going++; void back() }
  act.fly = (p) => void fly(p)
  act.skip = () => { if (flight) flight.skip(); else visit?.skip() }
  act.north = () => { earth?.north(); visit?.north() }
  act.zoom = (by) => { earth?.zoom(by); visit?.zoom(by) }
  act.jeep = () => visit?.jeep()
  act.ride = () => visit?.ride()
  act.asset = (id, put) => void (async () => {
    const a = (await own.all()).find((o) => o.id === id); if (!a) return void showOwn()
    if (!put) { await own.place(id, null); await showOwn(); return say(`${a.name} is taken away.`, { stays: 3 }) }
    if (!visit || ui.get().mode !== 'ground') { if (a.at) return void fly(a.at); return say('Go to a place first. There you can put it on the ground.', { stays: 5 }) }
    if (visit.rides() === id) return say(`You are sitting on ${a.name}.`, { stays: 4 })
    const at = visit.ahead(a.wide); if (!at) return say(`There is no room for ${a.name} here. Go a few steps and try again.`, { stays: 5 })
    ui.set({ panel: null }); const ok = await own.place(id, at); await showOwn(); say(ok ? `${a.name} stands here now.${a.ride ? matchMedia('(pointer: coarse)').matches ? ' Tap the bike button to ride it.' : ' Press E to ride it.' : ''}` : 'It could not be saved. Please try again.', { stays: 5 })
  })()
  act.keep = () => { if (!visit) return; const name = ui.get().name ?? 'My place'; void saves.keepPlace({ name, ...visit.here() }).then((p) => { say(p ? `${p.name} is saved in this browser.` : saves.trouble(), { stays: 4 }); void showKept() }) }
  act.forget = (id) => void saves.forgetPlace(id).then(showKept)
  act.forgetAll = () => void saves.forgetEverything().then((ok) => { ui.set(FRESH); try { localStorage.clear() } catch { /* fine */ } say(ok ? 'Everything is forgotten.' : saves.trouble(), { stays: 4 }); void showKept() })
  act.stick = (x, y, run) => visit?.stick(x, y, run)
  act.view = () => visit?.nextView()
  act.map = (c, big) => visit?.map(c, big)
  act.correct = (x, y) => visit?.correct(x, y)
  /** The place is asked for only after a tap, stays in this browser, and is not kept. */
  act.locate = () => {
    if (ui.get().finding) return
    const none = (text: string) => { ui.set({ finding: false, no: ui.get().no + 1 }); say(text, { action: { label: 'Start in Palakkad', run: () => void fly(SETTINGS.start) } }) }
    if (!navigator.geolocation) return none('This browser does not know where you are. Tap your place on the Earth.')
    ui.set({ finding: true }); say(null)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => { ui.set({ finding: false }); void fly({ lat: coords.latitude, lon: coords.longitude }).then(() => { if (coords.accuracy > 100 && ui.get().mode === 'ground') say('About here. Tap the map to correct it.', { stays: 8 }) }) },
      (e) => none(e.code === 1 ? 'Your location is not shared. Tap your place on the Earth.' : 'Your location was not found. Tap your place on the Earth.'),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 },
    )
  }
  let loud = ui.get().sound; ui.on(() => { sizes.set(ui.get().quality); if (loud !== ui.get().sound) sound.volume(loud = ui.get().sound) }); void showKept(); void showOwn()

  earth = newEarth(); sizes.set(ui.get().quality); sizes.apply()
  void earth.ready.then(() => { document.documentElement.dataset.ready = '1'; const p = placeFrom(location.hash); if (p) return void fly(p)
    void saves.last().then((l) => { if (l && ui.get().mode === 'earth' && !going && !ui.get().hint) say(`Go on in ${l.name}?`, { action: { label: 'Go on', run: () => void fly(l) }, stays: 14 }) }) })
  addEventListener('hashchange', () => { const p = placeFrom(location.hash); if (p) void fly(p) })
  fetch('/api/world').then((r) => (r.ok ? r.json() : Promise.reject(Error(String(r.status))))).then((w: { credits: { text: string; links?: { words: string; url: string }[] }[] }) => ui.set({ credits: w.credits.map((c) => ({ text: c.text, links: c.links ?? [] })) })).catch(() => say('The server of this page does not answer. The Earth is here, the land is not.', { stays: 10 }))

  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); say('The graphics card took a break. One moment.') })
  canvas.addEventListener('webglcontextrestored', () => { say(null); if (from && ui.get().mode !== 'earth') { going++; visit?.dispose(); visit = null; earth ??= newEarth(); void fly(from) } })

  renderer.setAnimationLoop((t) => {
    const dt = Math.min(Math.max((t - last) / 1000, 0), 0.1); last = t; numbers.begin(); sizes.felt(dt)
    const now = visit ?? earth
    visit?.level(sizes.level()); if (now) { now.update(dt); live.heading(now.heading()); renderer.render(now.scene, now.camera) }
    // The veil closes while falling, and opens over the land.
    open = visit ? Math.max(0, open - dt / 0.9) : open; const thick = visit ? Math.max(open, visit.veil()) : (earth?.veil() ?? 0); veil.style.opacity = thick < 0.004 ? '0' : thick.toFixed(3)
    numbers.end()
  })
  Object.assign(window, { page: { fly, back: act.earth, earth: () => earth, visit: () => visit, ui }, numbers: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures }) })
}
start()
