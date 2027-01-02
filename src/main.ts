/** The page: the Earth, the way down, and the visit. One renderer for all of it, and only one of the two scenes in memory, except during the flight. */
import * as THREE from 'three'
import { createRoot } from 'react-dom/client'
import { createElement } from 'react'
import { App } from './ui/App'
import { calmFingers, watchTurning } from './ui/handheld'
import { FRESH, act, byDay, live, say, ui } from './ui/store'
import { createNumbers } from './ui/numbers'
import { createSizes } from './visit/sizes'
import { HANDHELD, startFor } from './visit/device'
import { createEarth, type Earth } from './earth/earth'
import { placeFrom, type Place } from './world/geo'
import { SETTINGS } from './settings'
import { openSaves } from './saving/saving'
import { add, NONE, type Deed } from './saving/trophies'
import { welcome } from './assets/arrive'
import { ai } from './assets/link'
import { openAssets } from './assets/shelf'
import { keeping, whenShown } from './assets/keeping'
import { mine as things } from './assets/mine'
import { dressed } from './assets/wardrobe'
import { createSound } from './sound/sound'
import { createGyro } from './visit/gyro'
import { clockAt, isNight, sunHigh } from './visit/hour'
import { createMeeting } from './together/meeting'
import { roomFrom } from './together/wire'
import { createSpeech, hush } from './speech/speech'
import type { Visit } from './visit/visit'
import { prepare } from './visit/ahead'

const canvas = document.querySelector<HTMLCanvasElement>('#world')!, veil = document.querySelector<HTMLElement>('#veil')!
watchTurning(); calmFingers(); createRoot(document.querySelector('#ui')!).render(createElement(App))

/** Lasts only as long as this tab. */
const kept = (name: string): string | null => { try { return sessionStorage.getItem(name) } catch { return null } }, keep = (name: string, value: string | null) => { try { if (value === null) sessionStorage.removeItem(name); else sessionStorage.setItem(name, value) } catch { /* it is only a help */ } }

/** Why the browser gives no 3D, in its own words, and since when it is asked again. */
let refused = '', asked = 0; canvas.addEventListener('webglcontextcreationerror', (e) => { refused = (e as WebGLContextEvent).statusMessage })
function start(): void {
  let renderer: THREE.WebGLRenderer
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }) }
  catch {
    // After a card gave up, a browser keeps 3D from the page for a minute or two, also in a new tab. Then it is worth asking again.
    const now = Date.now(), again = { action: { label: 'Load again', run: () => location.reload() } }; if (/context loss|blocked/i.test(refused) || now - Number(kept('broke') ?? 0) < 240_000) {
      if (!asked) say('The graphics card needs a short break, a minute or two. Then the Earth comes back by itself.', again); asked ||= now; if (now - asked < 300_000) { setTimeout(start, 5000); return }
      say('The graphics card does not come back. Please close the browser, open it again and come back.', again); return
    }
    say('This browser cannot show the Earth in 3D. Please try a new Chrome, Edge, Safari or Firefox.', again); return
  }
  if (asked) say(null)
  // Asking after each program whether it has a mistake makes the page wait for the card. Only who changes the programs needs to know.
  renderer.debug.checkShaderErrors = import.meta.env.DEV
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.info.autoReset = true

  let earth: Earth | null = null, visit: Visit | null = null, going = 0, flight: ReturnType<Earth['flyTo']> | null = null, last = performance.now(), from: Place = SETTINGS.start, open = 0
  const sizes = createSizes(renderer, (w, h) => { earth?.resize(w, h); visit?.resize(w, h) }, startFor({ handheld: HANDHELD, memory: (navigator as { deviceMemory?: number }).deviceMemory, card: cardName(renderer) })), numbers = createNumbers(renderer, () => ({ 'points for a dot': sizes.ratio().toFixed(2), ...visit?.numbers() }))
  const saves = openSaves(), gyro = createGyro(), sound = createSound(); sound.volume(ui.get().sound); sound.scene('earth')
  // A phone lets sound begin only when the finger goes up again.
  for (const e of ['pointerdown', 'pointerup', 'keydown'] as const) addEventListener(e, () => sound.wake(), { passive: true })
  document.querySelector('#ui')!.addEventListener('click', (e) => { if ((e.target as Element).closest('button')) sound.click() })
  const showKept = async () => { const kept = await saves.places(); ui.set({ kept }) }
  /** What was hunted counts at once, and is written down a moment later: many shots, one time writing. */
  const deeds: Deed[] = []; let writes = 0
  const keepHunt = async () => { writes = 0; const now = deeds.splice(0), all = await saves.hunt(now); if (all) ui.set({ hunt: deeds.reduce(add, all) }); else if (now.length) say(saves.trouble(), { stays: 6 }) }
  const tally = (d: Deed) => { deeds.push(d); const hunt = add(ui.get().hunt, d); ui.set({ hunt }); writes ||= window.setTimeout(() => void keepHunt(), 400); return hunt }
  addEventListener('pagehide', () => { if (writes) { clearTimeout(writes); void keepHunt() } }); void keepHunt()
  /** The visitor's own things: in the menu, and in the world. */
  const own = openAssets(), showOwn = async () => { const list = await keeping.show(); visit?.assets(list); return list }
  whenShown(showOwn); own.onChange(() => void showOwn()); keeping.start({ shelf: own, visit: () => visit, go: (p) => void go(p) }); welcome(own, showOwn, () => (visit && ui.get().mode === 'ground' ? { ...visit.here(), heading: visit.heading() } : null))
  /** Everybody who is near, and friends who have the same link. And what one says, for them to read. */
  const meeting = createMeeting({ here: () => (visit && ui.get().mode === 'ground' ? visit.here() : null), beside: (id) => !!visit?.beside(id), go: (p) => void go(p) }), together = meeting.together; createSpeech({ tell: together.say })
  // Who put something away tells the server where: a moment later it can be asked for.
  together.listen({ back: () => void setTimeout(() => keeping.soon(), 1500) })
  const newEarth = () => { const e = createEarth({ renderer, dom: canvas, calm: ui.get().calm }); e.resize(innerWidth, innerHeight); e.onTap(tapped); return e }

  /** A tap on the Earth puts the dot there and offers the flight. */
  function tapped(p: Place): void {
    if (ui.get().panel) return ui.set({ panel: null })
    earth?.dot(p); getReady(); const words = `${Math.abs(p.lat).toFixed(2)}° ${p.lat < 0 ? 'south' : 'north'}, ${Math.abs(p.lon).toFixed(2)}° ${p.lon < 0 ? 'west' : 'east'}`
    say(words, { action: { label: 'Fly here', run: () => void go(p) } })
  }

  /** Every way to a place goes through here. Before the first flight of this opening the visitor is asked for a name. `first`: what belongs to the flight and has to wait for the name too. */
  let knows = false, chosen: (() => void) | null = null
  /** Somebody will probably go: the programs for the land are already fetched, and what takes long is calculated. */
  const getReady = () => { void prepare(); void import('./visit/visit').then((m) => m.fetchAhead()).catch(() => {}) }
  function go(p: Place, home = false, first?: () => void): Promise<void> {
    const begin = () => { first?.(); return fly(p, home) }; if (knows || Math.abs(p.lat) > 84) return begin()
    getReady()
    return new Promise((done) => { chosen = () => void begin().then(done); ui.set({ asking: { place: p, home }, panel: null }) })
  }
  act.named = (name) => { const begin = chosen; if (!begin || !name.trim()) return; chosen = null; knows = true; act.call(name); ui.set({ asking: null }); begin() }
  act.notNamed = () => { chosen = null; ui.set({ asking: null }) }

  async function fly(p: Place, home = false, quick = false): Promise<void> {
    const mine = ++going; say(null); chosen = null; ui.set({ home }); ui.set({ panel: null, finding: false, name: null, bigMap: false, asking: null, who: null })
    if (Math.abs(p.lat) > 84) return say('There is no land to walk on so near to the pole. Tap another place.', { stays: 6 })
    // From the ground first up to the Earth, then down again.
    if (visit) await back()
    if (mine !== going || !earth) return
    ui.set({ mode: 'flying', making: null }); from = p
    // The land is asked for at once, so that most of the waiting happens during the flight.
    let wore = ''; const loading = Promise.all([import('./visit/visit'), prepare()]).then(([m]) => (mine === going ? m.openVisit({ renderer, dom: canvas, place: p, sound, parked: (id, at) => void own.place(id, at), file: things.file, moved: (spot, at) => void things.put({ spot }, at).then(() => keeping.changed()).catch(() => {}), together, dressed, tally }) : null)).then((v) => { wore = ui.get().look; if (v) void dressed(wore).then((d) => { if (d) v.wear(d) }); return v })
    loading.catch(() => {})
    // By night one falls through dark clouds.
    const light = byDay() ? 1 : Math.min(1, Math.max(0, (sunHigh(p, Date.now()) + 0.2) / 0.3)); veil.style.background = `rgb(${[24 + 196 * light, 32 + 199 * light, 45 + 193 * light].map(Math.round).join(' ')})`
    sound.scene('falling'); earth.dot(p); flight = earth.flyTo(p); if (quick) flight.skip(); await flight.done; flight = null
    let next: Visit | null = null; try { next = await loading } catch { /* said below */ }
    if (mine !== going) return next?.dispose()
    if (!next) { say('The land could not be loaded. Is the internet there?', { stays: 8 }); return void (await up(p)) }
    visit = next; if (ui.get().look !== wore) void keeping.dress(); next.resize(innerWidth, innerHeight); earth.dispose(); earth = null; open = 1; ui.set({ mode: 'making' }); sound.scene('making')
    const making = next.begin(); if (quick) next.skip(); const how = await making; if (mine !== going) return
    if (how !== 'landed') { await back(); return say(how === 'water' ? 'Only water here. Tap a place on land.' : 'There is no land to show here now. Tap another place, or try again later.', { stays: 10 }) }
    ui.set({ mode: 'ground', making: null }); sound.scene('ground'); document.documentElement.dataset.landed = '1'; void showOwn(); keeping.landed()
    setTimeout(() => { if (visit === next) void saves.setLast({ name: ui.get().name ?? 'the last place', ...next.here() }) }, 2500)
    const first = !localStorage.getItem('walked'), touch = matchMedia('(pointer: coarse)').matches
    if (first) { say(touch ? 'Left thumb walks, right thumb looks around' : 'W A S D to walk, drag to look around', { stays: 6 }); try { localStorage.setItem('walked', '1') } catch { /* fine */ } }
    const met = meeting.landed(first ? 6500 : 600)
    // By day only here: at the next place it is again what its clock says.
    const night = () => { const zone = ui.get().weather?.zone; say(zone === undefined ? 'It is night here now.' : `It is night here now, ${clockAt(zone)}.`, { action: { label: 'Show it by day', run: () => { ui.set({ dayHere: true }); say('By day, only for this visit.', { action: { label: 'Back to night', run: () => { say(null); ui.set({ dayHere: false }) } }, stays: 8 }) } }, stays: 12 }) }
    if (isNight(p) && !byDay()) setTimeout(() => { if (visit === next && !ui.get().hint && !byDay()) night() }, (first ? 6500 : 900) + met)
  }
  const up = async (p: Place) => { if (earth) { await earth.rise(p); ui.set({ mode: 'earth', making: null }) } }
  /** Back to the Earth. The land is freed. */
  async function back(): Promise<void> {
    if (!visit) return; ui.set({ mode: 'flying', making: null, name: null, bigMap: false, who: null }); say(null)
    void saves.setLast({ name: ui.get().name ?? 'the last place', ...visit.here() }); sound.scene('earth')
    const old = visit; visit = null; ui.set({ dayHere: false }); old.dispose(); earth = newEarth(); delete document.documentElement.dataset.landed; await up(from)
  }

  act.earth = () => { going++; void back() }
  act.fly = (p) => void go(p)
  act.skip = () => { if (flight) flight.skip(); else visit?.skip() }
  act.north = () => { earth?.north(); visit?.north() }
  act.zoom = (by) => { earth?.zoom(by); visit?.zoom(by) }
  act.jeep = () => visit?.jeep()
  act.ride = () => visit?.ride()
  act.jump = () => visit?.jump(); act.gesture = (name) => visit?.gesture(name); act.lie = (on) => visit?.lie(on); act.brake = (on) => visit?.brake(on); act.horn = () => visit?.horn(); act.lamps = () => visit?.lamps(); act.lift = () => visit?.lift(); act.shoot = () => visit?.shoot(); act.putDown = () => visit?.putDown(); act.scope = () => visit?.scope(); act.pack = () => visit?.pack(); act.rise = (to) => visit?.rise(to)
  act.asset = (id) => void keeping.put(id)
  act.keep = () => { if (!visit) return; const name = ui.get().name ?? 'My place'; void saves.keepPlace({ name, ...visit.here() }).then((p) => { say(p ? `${p.name} is saved in this browser.` : saves.trouble(), { stays: 4 }); void showKept() }) }
  act.forget = (id) => void saves.forgetPlace(id).then(showKept)
  act.forgetAll = () => void saves.forgetEverything().then((ok) => { ai.end(); deeds.length = 0; ui.set({ ...FRESH, hunt: NONE }); try { localStorage.clear() } catch { /* fine */ } const stays = keeping.stays(); say(!ok ? saves.trouble() : stays ? 'Everything is forgotten. What you put into the world stays there, and this browser can still take it away.' : 'Everything is forgotten.', { stays: stays ? 9 : 4 }); void showKept() })
  act.stick = (x, y, run) => visit?.stick(x, y, run)
  act.view = () => visit?.nextView()
  act.map = (c, big) => visit?.map(c, big)
  act.seat = (sign) => visit?.seat(sign)
  act.correct = (x, y) => visit?.correct(x, y)
  /** The place is asked for only after a tap, stays in this browser, and is not kept. */
  act.locate = () => {
    if (ui.get().finding) return
    const none = (text: string) => { ui.set({ finding: false, no: ui.get().no + 1 }); say(text, { action: { label: 'Start in Palakkad', run: () => void go(SETTINGS.start) } }) }
    if (!navigator.geolocation) return none('This browser does not know where you are. Tap your place on the Earth.')
    ui.set({ finding: true }); say(null)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => { ui.set({ finding: false }); void go({ lat: coords.latitude, lon: coords.longitude }, true).then(() => { if (coords.accuracy > 100 && ui.get().mode === 'ground') say('About here. Tap the map to correct it.', { stays: 8 }) }) },
      (e) => none(e.code === 1 ? 'Your location is not shared. Tap your place on the Earth.' : 'Your location was not found. Tap your place on the Earth.'),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 },
    )
  }
  // While the phone is held upright nothing is seen, so nothing is heard either.
  const wanted = () => (ui.get().upright ? 0 : ui.get().sound * hush()); let loud = ui.get().sound; together.look(ui.get().look); ui.on(() => { sizes.set(ui.get().quality); together.look(ui.get().look); if (loud !== wanted()) sound.volume(loud = wanted()) }); void showKept(); void showOwn()
  // Said once on this phone, in the first moment in which nothing else is said: the sensor is heard only after the landing.
  let told = !!localStorage.getItem('turned')
  ui.on(() => { const { gyro, mode, hint, panel } = ui.get(); if (told || gyro !== 'on' || mode !== 'ground' || hint || panel) return; told = true; setTimeout(() => { if (ui.get().hint || ui.get().mode !== 'ground') return void (told = false); say('Turn the phone to look around', { stays: 5 }); try { localStorage.setItem('turned', '1') } catch { /* fine */ } }, 500) })

  /** What the address says: a place, and perhaps the room of a friend. */
  const opened = (): boolean => { const room = roomFrom(location.hash), p = placeFrom(location.hash); if (p) void go(p, false, () => { if (room && room !== together.room) meeting.open(room, p) }); return !!p }
  earth = newEarth(); sizes.set(ui.get().quality); sizes.apply()
  void earth.ready.then(() => { document.documentElement.dataset.ready = '1'; const back = kept('back'); keep('back', null)
    if (back) try { const b = JSON.parse(back) as NonNullable<typeof broken>; knows = true; ui.set({ dayHere: b.dayHere === true }); return void fly(b.place, b.home, true) } catch { /* it is not ours */ }
    if (opened()) return
    void saves.last().then((l) => { if (l && ui.get().mode === 'earth' && !going && !ui.get().hint) say(`Go on in ${l.name}?`, { action: { label: 'Go on', run: () => void go(l) }, stays: 14 }) }) })
  addEventListener('hashchange', () => void opened())
  // The game was made anew while this page was open: what the page had not loaded yet is gone from the server, such as what draws the things of others.
  addEventListener('vite:preloadError', () => setTimeout(() => { const { mode, home, dayHere } = ui.get(); say('There is a new version of the game. Load the page again, else not everything is seen.', { action: { label: 'Load again', run: () => { if (visit && mode === 'ground') keep('back', JSON.stringify({ place: visit.here(), home, dayHere })); location.reload() } } }) }, 1200))
  fetch('/api/world').then((r) => (r.ok ? r.json() : Promise.reject(Error(String(r.status))))).then((w: { credits: { layer: string; text: string; links?: { words: string; url: string }[] }[]; sharp?: ReturnType<typeof ui.get>['mapbox'] }) => ui.set({ mapbox: w.sharp ?? null, credits: w.credits.map((c) => ({ layer: c.layer, text: c.text, links: c.links ?? [] })) })).catch(() => say('The server of this page does not answer. The Earth is here, the land is not.', { stays: 10 }))

  /** When the graphics card gives up, one stands again where one was, and less is drawn from then on. */
  let broken: { place: Place; home: boolean; /** It is the same visit, so what was lit stays lit. */ dayHere: boolean } | null = null, waits = 0
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault(); sizes.broke(); keep('broke', String(Date.now())); const { mode, home, dayHere } = ui.get()
    broken = mode === 'earth' ? null : { place: visit && mode === 'ground' ? visit.here() : from, home, dayHere }; say('The graphics card took a break. One moment.')
    // Some browsers do not give it back to the same page, only after it was loaded again.
    clearTimeout(waits); waits = window.setTimeout(() => say('The graphics card stopped.', { action: { label: 'Load again', run: () => { if (broken) keep('back', JSON.stringify(broken)); location.reload() } } }), 5000)
  })
  canvas.addEventListener('webglcontextrestored', () => {
    clearTimeout(waits); say(null); going++; flight = null; visit?.dispose(); visit = null; const old = earth?.view(); earth?.dispose(); earth = newEarth(); if (old) earth.look(old, old.height)
    if (broken) void fly(broken.place, broken.home, true)
  })

  // For how long nobody touched anything, and since when the numbers say how it will be.
  let touched = 0, mode = ui.get().mode, settled = performance.now() + 4000
  for (const e of ['pointerdown', 'pointermove', 'wheel', 'keydown'] as const) addEventListener(e, () => { touched = performance.now() }, { passive: true, capture: true })
  renderer.setAnimationLoop((t) => {
    // Held upright, a page asks to turn the phone. Behind it everything rests, also a flight.
    if (ui.get().upright) { last = t; return }
    const now = visit ?? earth, is = ui.get().mode; if (is !== mode) { mode = is; settled = t + 3000 }
    sizes.view(visit ? 'ground' : 'earth'); if (!sizes.due(t, t - touched > 4000 && (is === 'earth' || (is === 'ground' && !!visit?.still())))) return
    const gap = Math.max((t - last) / 1000, 0), dt = Math.min(gap, 0.1), began = performance.now(); last = t; numbers.begin(); sizes.felt(gap, t > settled && (is === 'earth' || is === 'ground'))
    visit?.level(sizes.level()); const turn = gyro.take(t / 1000); if (turn.x || turn.y) { visit?.tilt(turn.x, turn.y, dt); if (Math.hypot(turn.x, turn.y) > 0.15 * dt) touched = t } if (now) { now.update(dt); live.heading(now.heading()); renderer.render(now.scene, now.camera) }
    // The veil closes while falling, and opens over the land.
    open = visit ? Math.max(0, open - dt / 0.9) : open; const thick = visit ? Math.max(open, visit.veil()) : (earth?.veil() ?? 0); veil.style.opacity = thick < 0.004 ? '0' : thick.toFixed(3)
    numbers.end(); sizes.drew(performance.now() - began)
  })
  Object.assign(window, { page: { fly, back: act.earth, earth: () => earth, visit: () => visit, ui, sizes: sizes.says, card: () => cardName(renderer) }, numbers: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures }) })
}
/** The name of the graphics card, as far as the browser tells it. */
function cardName(renderer: THREE.WebGLRenderer): string { const gl = renderer.getContext(), more = gl.getExtension('WEBGL_debug_renderer_info'); return String(gl.getParameter(more ? more.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '') }
start()
