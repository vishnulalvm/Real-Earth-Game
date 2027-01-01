import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { HANDHELD } from '../visit/device'
import { clockAt } from '../visit/hour'
import { ConnectAI } from './ai'
import { SpeechChoice } from './mic'
import { ALONE, sideways, TURNS } from './handheld'
import * as Icon from './icons'
import { AskName } from './name'
import { Stick, Talk, Thumbs, TurnPage } from './phone'
import { PLACES } from './places'
import { act, live, say, ui, useUI, type Credit, type Panel, type ViewShown } from './store'

function Round({ label, onClick, children, className = '', at = 0 }: { label: string; onClick: () => void; children: ReactNode; className?: string; at?: number }) {
  return <button type="button" className={`round ${className}`} aria-label={label} title={label} onClick={onClick} style={{ '--at': at } as CSSProperties}>{children}</button>
}

function LocateButton() {
  const finding = useUI((s) => s.finding), no = useUI((s) => s.no)
  return (
    <Round label="Your location" onClick={() => act.locate()} className={`locate${finding ? ' finding' : ''}`}>
      <span key={no} className={no ? 'no' : ''}><Icon.Locate /></span>
      <svg className="ring" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="22.500" /></svg>
    </Round>
  )
}

/** The needle swings a bit too far and settles, like a real one. */
function Compass() {
  const needle = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    let shown = 0, speed = 0, last = performance.now()
    live.heading = (to) => {
      const now = performance.now(), dt = Math.min((now - last) / 1000, 0.05); last = now
      const off = ((-to - shown) % 360 + 540) % 360 - 180
      if (Math.abs(off) < 0.05 && Math.abs(speed) < 0.05) return
      if (ui.get().calm) { shown += off; speed = 0 } else { speed += (off * 130 - speed * 13) * dt; shown += speed * dt }
      if (needle.current) needle.current.style.transform = `rotate(${shown.toFixed(2)}deg)`
    }
    return () => { live.heading = () => {} }
  }, [])
  return <Round label="Turn north up" className="compass" onClick={() => act.north()} at={1}><span ref={needle} className="needle"><Icon.Needle /></span></Round>
}

/** What the button shows is how one looks now. A tap goes on to the next one. */
const VIEWS: Record<ViewShown, { icon: () => ReactNode; now: string }> = { behind: { icon: Icon.View, now: 'from behind' }, eyes: { icon: Icon.Eye, now: 'through the eyes' }, above: { icon: Icon.Above, now: 'from above' } }
function ViewButton() {
  const view = useUI((s) => s.view), { icon: Symbol, now } = VIEWS[view]
  return <Round label={`Change the view. Now: ${now}`} onClick={() => act.view()} at={2}><span className="swap" key={view}><Symbol /></span></Round>
}
/** The world over the whole screen, without the browser around it. An iPhone does not allow that to pages, so there is no button there. */
function useFull(): [boolean, () => void] {
  const [full, setFull] = useState(() => !!document.fullscreenElement)
  useEffect(() => { const look = () => setFull(!!document.fullscreenElement); document.addEventListener('fullscreenchange', look); return () => document.removeEventListener('fullscreenchange', look) }, [])
  return [full, () => void (full ? document.exitFullscreen() : document.documentElement.requestFullscreen({ navigationUI: 'hide' })).catch(() => {})]
}
function FullButton() {
  const [full, change] = useFull()
  if (!document.fullscreenEnabled) return null
  return <Round label={full ? 'Leave full screen' : 'Full screen'} onClick={change} at={4}><span className="swap" key={String(full)}>{full ? <Icon.Small /> : <Icon.Full />}</span></Round>
}

/** On a phone it is in the menu. An iPhone has another way to the same. */
function FullRow() {
  const [full, change] = useFull(), can = document.fullscreenEnabled
  if (ALONE) return null
  return <Row icon={full ? <Icon.Small /> : <Icon.Full />} onClick={() => { open(null); if (TURNS && !full) void sideways(); else if (can) change(); else say('In the browser tap Share, then "Add to Home Screen". From there it opens without bars.', { stays: 10 }) }}>{full ? 'Leave full screen' : 'Full screen'}</Row>
}

function Controls() {
  const mode = useUI((s) => s.mode), kmh = useUI((s) => s.kmh), beside = useUI((s) => s.beside), bike = useUI((s) => s.bike), ground = mode === 'ground'
  if (mode === 'flying' || mode === 'making') return null
  // Two fingers bring it nearer, so a phone has no buttons for that.
  if (HANDHELD) return ground ? <Thumbs /> : <div className="controls" key={mode} role="toolbar" aria-label="View"><Compass /><LocateButton /></div>
  return (
    <div className="controls" key={mode} role="toolbar" aria-label="View">
      <LocateButton />
      <Compass />
      {ground && (kmh !== null || beside) && <Round label={kmh !== null ? (bike ? 'Get off (E)' : 'Get out (E)') : bike ? 'Ride (E)' : 'Drive (E)'} className="ride" onClick={() => act.ride()} at={2}>{kmh !== null ? <Icon.Out /> : bike ? <Icon.Bike /> : <Icon.Jeep />}</Round>}
      {ground && <Talk />}
      {ground && <ViewButton />}
      <div className="pair" style={{ '--at': 3 } as CSSProperties}>
        <button type="button" aria-label="Farther" title="Farther" onClick={() => act.zoom(-1)}><Icon.Minus /></button>
        <button type="button" aria-label="Nearer" title="Nearer" onClick={() => act.zoom(1)}><Icon.Plus /></button>
      </div>
      <FullButton />
    </div>
  )
}

function HintLine() {
  const hint = useUI((s) => s.hint)
  return <div className="hints" role="status">{hint && <p className="hint" key={hint.text}>{hint.text}{hint.action && <button type="button" onClick={hint.action.run}>{hint.action.label}</button>}</p>}</div>
}

/** How fast the jeep goes. */
function Speed() {
  const kmh = useUI((s) => s.kmh), mode = useUI((s) => s.mode)
  return kmh === null || mode !== 'ground' ? null : <p className="speed" aria-label="Speed"><b>{kmh}</b> km/h</p>
}

function MakingLine() {
  const text = useUI((s) => s.making), mode = useUI((s) => s.mode)
  if (mode !== 'making' && mode !== 'flying') return null
  return <div className="making"><p key={text?.replace(/[\d,.]+/g, '') ?? ''}>{text}</p><button type="button" onClick={() => act.skip()}>Skip</button></div>
}

/** The name of a road or place, letter by letter. */
function NameLine() {
  const name = useUI((s) => s.name)
  return <div className="name" aria-live="polite">{name && <p key={name} aria-label={name}>{[...name].map((c, i) => <span key={i} aria-hidden="true" style={{ '--at': i / Math.max(8, name.length) } as CSSProperties}>{c === ' ' ? '\u00a0' : c}</span>)}</p>}</div>
}

function RoundMap() {
  const mode = useUI((s) => s.mode), big = useUI((s) => s.bigMap), canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (mode !== 'ground' || !canvas.current) return
    let id = 0; const draw = () => { if (canvas.current) act.map(canvas.current, big); id = requestAnimationFrame(draw) }
    draw(); return () => cancelAnimationFrame(id)
  }, [mode, big])
  if (mode !== 'ground') return null
  return (
    <div className={`map${big ? ' big' : ''}`}>
      <canvas ref={canvas} role="button" tabIndex={0} aria-label={big ? 'Map. Tap a place to go there.' : 'Open the map'}
        onClick={(e) => { if (!big) return ui.set({ bigMap: true }); const b = e.currentTarget.getBoundingClientRect(); act.correct((e.clientX - b.left) / b.width - 0.5, (e.clientY - b.top) / b.height - 0.5) }}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ui.set({ bigMap: !big }) } }} />
      {big && <button type="button" className="close" aria-label="Close the map" onClick={() => ui.set({ bigMap: false })}><Icon.Close /></button>}
    </div>
  )
}

/** Words of a credit that its licence wants as a link become one. */
function CreditText({ credit }: { credit: Credit }) {
  let parts: ReactNode[] = [credit.text]
  for (const l of credit.links) parts = parts.flatMap((p) => { if (typeof p !== 'string' || !p.includes(l.words)) return [p]; const [a, ...b] = p.split(l.words); return [a, <a key={l.url} href={l.url} target="_blank" rel="noreferrer">{l.words}</a>, b.join(l.words)] })
  return <>{parts}</>
}
const EARTH: Credit = { text: 'Earth: NASA Earth Observatory', links: [{ words: 'NASA Earth Observatory', url: 'https://science.nasa.gov/earth/earth-observatory/' }] }
/** Mapbox wants its sign and its words wherever its pictures are seen, and nowhere else. */
const sharpCredit = (s: ReturnType<typeof ui.get>): Credit | null => (s.sharp && s.mode === 'ground' ? s.mapbox?.credit ?? null : null)
function CreditLine() {
  const credits = useUI((s) => s.credits), mode = useUI((s) => s.mode), sharp = useUI(sharpCredit), line = useRef<HTMLElement>(null)
  // A narrow window needs more lines for them. What stands at the lower edge goes up by as much.
  useEffect(() => { const e = line.current!, seen = new ResizeObserver(() => document.documentElement.style.setProperty('--credits', `${e.offsetHeight}px`)); seen.observe(e, { box: 'border-box' }); return () => seen.disconnect() }, [])
  return <footer className="credits" ref={line}>{(mode === 'earth' || mode === 'flying' ? [EARTH, ...credits] : /* only the Earth shows its clouds from above */ credits.filter((c) => c.layer !== 'clouds')).map((c, i) => <span key={i}><CreditText credit={c} /></span>)}{sharp && <span className="mapbox"><a href="https://www.mapbox.com/" target="_blank" rel="noreferrer"><img src="/mapbox-logo.svg" alt="Mapbox" width="65" height="17" /></a><CreditText credit={sharp} /></span>}</footer>
}

const Row = ({ icon, children, onClick, note }: { icon: ReactNode; children: ReactNode; onClick: () => void; note?: string }) => <button type="button" className="row" onClick={onClick}>{icon}<span>{children}{note && <small>{note}</small>}</span></button>
const open = (panel: Panel) => ui.set({ panel })

function Places() {
  const [typed, setTyped] = useState(''), m = /^\s*(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)\s*$/.exec(typed), good = m && Math.abs(+m[1]) <= 85 && Math.abs(+m[2]) <= 180
  const kept = useUI((s) => s.kept), ground = useUI((s) => s.mode === 'ground')
  return (
    <>
      {HANDHELD && ground && <Row icon={<Icon.Locate />} onClick={() => { open(null); act.locate(); if (ui.get().finding) say('Looking for your location…', { stays: 10 }) }}>Your location</Row>}
      {kept.length > 0 && <div className="list kept">{kept.map((p) => <div className="pairs" key={p.id}><Row icon={<Icon.Star />} onClick={() => { open(null); act.fly(p) }}>{p.name}</Row><button type="button" className="bin" aria-label={`Forget ${p.name}`} title="Forget" onClick={() => act.forget(p.id)}><Icon.Close /></button></div>)}</div>}
      <div className="list">{PLACES.map((p) => <Row key={p.name} icon={<Icon.Pin />} note={p.note} onClick={() => { open(null); act.fly(p) }}>{p.name}</Row>)}</div>
      {/* Nobody wants to type numbers on a phone. */}
      {!HANDHELD && <form onSubmit={(e) => { e.preventDefault(); if (good) { open(null); act.fly({ lat: +m[1], lon: +m[2] }) } }}>
        <label htmlFor="at">Latitude, longitude</label>
        <div className="field"><input id="at" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="10.77, 76.65" inputMode="text" autoComplete="off" /><button type="submit" disabled={!good}>Fly here</button></div>
      </form>}
    </>
  )
}
/** The visitor's own things. They are added on the page /give, and stand where the visitor puts them. */
function Assets() {
  const assets = useUI((s) => s.assets), ground = useUI((s) => s.mode === 'ground')
  return (
    <>
      {assets.length > 0 && <div className="list own">{assets.map((a) => <div className="pairs" key={a.id}>
        <Row icon={a.small ? <img src={a.small} alt="" /> : <Icon.Box />} note={ground ? 'Put it here' : a.placed ? 'Go there' : undefined} onClick={() => act.asset(a.id, true)}><span>{a.name}</span></Row>
        {a.placed && <button type="button" className="bin" aria-label={`Take ${a.name} away`} title="Take it away" onClick={() => act.asset(a.id, false)}><Icon.Close /></button>}
      </div>)}</div>}
      {!assets.length && <p className="note">Your bike, your dog or your car can stand here. Add a photo of it first. Bikes can be ridden.</p>}
      <Row icon={<Icon.Plus />} onClick={() => window.open('/give#assets', '_blank', 'noopener')}>Add a photo or 3D file</Row>
      <ConnectAI />
    </>
  )
}
/** Who is near, and the link that brings friends to this place. */
function Friends() {
  const room = useUI((s) => s.room), home = useUI((s) => s.home), ground = useUI((s) => s.mode === 'ground'), [copied, setCopied] = useState(false), field = useRef<HTMLInputElement>(null), link = room?.link ?? null
  const copy = () => { const done = () => { setCopied(true); setTimeout(() => setCopied(false), 2000) }, old = () => { field.current?.select(); if (document.execCommand('copy')) done() }; if (navigator.clipboard) navigator.clipboard.writeText(link!).then(done, old); else old() }
  const line = room && ground ? { joining: 'Connecting…', lost: 'The connection is lost. It is tried again.', full: 'The room of your friends is full.', refused: 'The others cannot be reached. Load this page again.', in: '' }[room.line] : ''
  return (
    <>
      <p className="note">{ground ? 'People near you see you and read what you say. You see them too.' : 'You meet others as soon as you stand on the ground.'}</p>
      {line && <p className="note care">{line}</p>}
      {room && room.friends.length > 0 ? <div className="list">{room.friends.map((f) => <Row key={f.id} icon={<i className="dot" style={{ background: f.colour }} />} note={f.away ? 'away' : f.far === null ? 'on the way' : f.far < 1000 ? `${f.far} m` : `${(f.far / 1000).toFixed(1)} km`} onClick={() => act.goTo(f.id)}><span>{f.name}{f.friend && ' (friend)'}</span></Row>)}</div> : ground && room?.line === 'in' && <p className="note nobody">Nobody is near just now.</p>}
      {room?.colour && ground && <p className="note you"><i className="dot" style={{ background: room.colour }} />The others see you in this colour.</p>}
      {link ? <>
        <div className="field link"><input ref={field} readOnly value={link} aria-label="The link for your friends" onFocus={(e) => e.target.select()} /><button type="button" onClick={copy}>{copied ? 'Copied' : 'Copy'}</button></div>
        <p className="note">{room!.onlyHere ? 'This link works only on this computer, as long as the page is not online.' : 'It brings friends to this place. You see each other also from far away.'}</p>
        <button type="button" className="forget" onClick={() => { act.leaveRoom(); open(null) }}>Leave your friends</button>
      </> : ground && <>
        {home && <p className="note care">You came down at your own location, so the link shows it.</p>}
        <button type="button" className="main" onClick={() => act.invite()}>Make a link for friends</button>
      </>}
    </>
  )
}
function Settings() {
  const quality = useUI((s) => s.quality), calm = useUI((s) => s.calm), sees = useUI((s) => s.sees), day = useUI((s) => s.day), sharp = useUI((s) => s.sharp), mapbox = useUI((s) => !!s.mapbox), sound = useUI((s) => s.sound), [sure, setSure] = useState(false)
  return (
    <>
      <fieldset><legend>Picture</legend><div className="choice">{(['auto', 'low', 'medium', 'high'] as const).map((q) => <label key={q}><input type="radio" name="quality" checked={quality === q} onChange={() => ui.set({ quality: q })} /><span>{{ auto: 'Automatic', low: 'Low', medium: 'Medium', high: 'High' }[q]}</span></label>)}</div></fieldset>
      <label className="slide">How far one can see<input type="range" min="0" max="1" step="0.05" value={sees} onChange={(e) => ui.set({ sees: +e.target.value })} /></label>
      <label className="slide">Sound<input type="range" min="0" max="1" step="0.05" value={sound} onChange={(e) => ui.set({ sound: +e.target.value })} /></label>
      <SpeechChoice />
      {mapbox && <><label className="switch">Sharp ground<input type="checkbox" role="switch" aria-describedby="sharp-note" checked={sharp} onChange={(e) => ui.set({ sharp: e.target.checked })} /></label><p className="note" id="sharp-note">Live satellite pictures from Mapbox. Mapbox then sees which area you look at.</p></>}
      <label className="switch">Always by day<input type="checkbox" role="switch" checked={day} onChange={(e) => ui.set({ day: e.target.checked, dayHere: false })} /></label>
      <label className="switch">Less movement<input type="checkbox" role="switch" checked={calm} onChange={(e) => ui.set({ calm: e.target.checked })} /></label>
      <button type="button" className="forget" onBlur={() => setSure(false)} onClick={() => { if (!sure) return setSure(true); setSure(false); act.forgetAll() }}>{sure ? 'Tap again to forget it all' : 'Forget my places and settings'}</button>
    </>
  )
}
function WeatherPanel() {
  const w = useUI((s) => s.weather); if (!w) return null
  if (w.missing) return <p className="note">The real weather of this place is not known just now. What you see is a made-up mild day. It is asked for again every few minutes.</p>
  // Open-Meteo wants its link beside its numbers.
  return <><dl>{w.zone !== undefined && <><dt>Time here</dt><dd>{clockAt(w.zone)}</dd></>}<dt>Temperature</dt><dd>{Math.round(w.temperature)} °C</dd><dt>Wind</dt><dd>{Math.round(w.wind)} km/h{w.gusts !== undefined && w.gusts >= w.wind + 8 && `, gusts ${Math.round(w.gusts)}`}</dd><dt>Rain</dt><dd>{w.rain < 0.05 ? 'none' : `${w.rain.toFixed(1)} mm an hour`}</dd><dt>Humidity</dt><dd>{Math.round(w.humidity)} %</dd>{w.sight !== undefined && <><dt>You can see</dt><dd>{w.sight < 1000 ? `${Math.round(w.sight / 10) * 10} m` : `${Math.round(w.sight / 1000)} km`} far</dd></>}<dt>Read</dt><dd>{w.age < 90 ? 'just now' : `${Math.round(w.age / 60)} minutes ago`}</dd></dl><p className="note links"><a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Weather data by Open-Meteo.com</a></p></>
}
const TITLES = { menu: '', places: 'Places', settings: 'Settings', credits: 'Credits', weather: 'Weather here', assets: 'My assets', friends: 'People near you' }

function Corner() {
  const panel = useUI((s) => s.panel), mode = useUI((s) => s.mode), weather = useUI((s) => s.weather), credits = useUI((s) => s.credits), sharp = useUI(sharpCredit), kmh = useUI((s) => s.kmh === null ? null : 1), bike = useUI((s) => s.bike), lamps = useUI((s) => s.lamps), friends = useUI((s) => (s.room ? s.room.friends.length : null)), box = useRef<HTMLElement>(null)
  useEffect(() => { if (panel) box.current?.querySelector<HTMLElement>('button, input')?.focus({ preventScroll: true }) }, [panel])
  if (mode === 'flying' || mode === 'making') return null
  return (
    <div className={`corner${panel ? ' open' : ''}`}>
      {mode === 'ground' && weather && (weather.failed || !weather.missing) && <button type="button" className="weather" aria-label={weather.missing ? 'Weather: not known just now' : `Weather: ${weather.words}`} onClick={() => open(panel === 'weather' ? null : 'weather')}><Icon.Weather symbol={weather.missing ? 'cloud' : weather.symbol} />{weather.missing ? '?' : <><Rolling value={Math.round(weather.temperature)} />°</>}</button>}
      {HANDHELD && mode === 'ground' && <ViewButton />}
      <Round className="menu" label={panel ? 'Close' : 'Menu'} onClick={() => open(panel ? null : 'menu')}>{panel ? <Icon.Close /> : <Icon.Menu />}</Round>
      {panel && (
        <section className={`panel${panel === 'menu' ? ' menus' : ''}`} ref={box} key={panel} aria-label={TITLES[panel] || 'Menu'}>
          {HANDHELD && <HintLine />}
          {TITLES[panel] && <h2>{panel !== 'weather' && <button type="button" aria-label="Back" onClick={() => open('menu')}><Icon.Back /></button>}{TITLES[panel]}</h2>}
          {panel === 'menu' && <div className="rows">
            <Row icon={<Icon.Pin />} onClick={() => open('places')}>Places</Row>
            {mode === 'ground' && <Row icon={kmh !== null ? <Icon.Out /> : <Icon.Jeep />} onClick={() => { open(null); if (kmh !== null) act.ride(); else act.jeep() }}>{kmh === null ? 'Take the jeep' : bike ? 'Get off the bike' : 'Leave the jeep'}</Row>}
            {(mode === 'ground' || friends !== null) && <Row icon={<Icon.Friends />} note={friends ? String(friends) : undefined} onClick={() => open('friends')}>People near you</Row>}
            <Row icon={<Icon.Box />} onClick={() => open('assets')}>My assets</Row>
            {mode === 'ground' && <Row icon={<Icon.Star />} onClick={() => { open(null); act.keep() }}>Save this place</Row>}
            {mode === 'ground' && <Row icon={<Icon.Globe />} onClick={() => { open(null); act.earth() }}>Back to the Earth</Row>}
            <Row icon={<Icon.Heart />} onClick={() => window.open('/give', '_blank', 'noopener')}>Make a place better</Row>
            <Row icon={<Icon.Tune />} onClick={() => open('settings')}>Settings</Row>
            <Row icon={<Icon.Info />} onClick={() => open('credits')}>Credits</Row>
            {HANDHELD && kmh !== null && <Row icon={<Icon.Lamp />} onClick={() => { open(null); act.lamps() }}>{lamps ? 'Lamps off' : 'Lamps on'}</Row>}
            {HANDHELD && <FullRow />}
          </div>}
          {panel === 'places' && <Places />}
          {panel === 'assets' && <Assets />}
          {panel === 'friends' && <Friends />}
          {panel === 'settings' && <Settings />}
          {panel === 'weather' && <WeatherPanel />}
          {panel === 'credits' && <ul>{[EARTH, ...credits, ...(sharp ? [sharp] : [])].map((c, i) => <li key={i}>{HANDHELD ? <>{c.text}{/* A link within a line is too small for a finger. */}<span className="links">{c.links.map((l) => <a key={l.url} href={l.url} target="_blank" rel="noreferrer">{l.words}</a>)}</span></> : <CreditText credit={c} />}</li>)}<li>Names of places on the Earth: Natural Earth</li><li>Made with three.js, Rapier and React</li></ul>}
        </section>
      )}
    </div>
  )
}
/** A number that rolls to its new value. */
function Rolling({ value }: { value: number }) {
  const [shown, set] = useState(value), at = useRef(value)
  useEffect(() => {
    const from = at.current, t0 = performance.now(); let id = 0
    const go = (t: number) => { const k = ui.get().calm ? 1 : Math.min(1, (t - t0) / 300); at.current = from + (value - from) * (1 - (1 - k) ** 3); set(Math.round(at.current)); if (k < 1) id = requestAnimationFrame(go) }
    id = requestAnimationFrame(go); return () => cancelAnimationFrame(id)
  }, [value])
  return <>{shown}</>
}

export function App() {
  const calm = useUI((s) => s.calm), mode = useUI((s) => s.mode), panel = useUI((s) => s.panel !== null), big = useUI((s) => s.bigMap), asking = useUI((s) => s.asking !== null), upright = useUI((s) => s.upright), [quiet, setQuiet] = useState(false)
  // After four seconds without touching anything, all of it fades to a third.
  useEffect(() => {
    let id = 0; const down = new Set<number>(), wake = () => { setQuiet(false); clearTimeout(id); id = window.setTimeout(() => { if (down.size) wake(); else if (!ui.get().panel && !ui.get().hint?.action) setQuiet(true) }, 4000) }
    // A thumb that rests on the joystick touches it too.
    const finger = (e: PointerEvent) => { if (e.pointerType === 'mouse') return; if (e.type === 'pointerdown') down.add(e.pointerId); else down.delete(e.pointerId) }, fingers = ['pointerdown', 'pointerup', 'pointercancel'] as const; for (const e of fingers) addEventListener(e, finger, { passive: true, capture: true })
    const on = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'focusin'] as const; for (const e of on) addEventListener(e, wake, { passive: true }); wake()
    const key = (e: KeyboardEvent) => { if (e.key !== 'Escape') return; const s = ui.get(); if (s.asking) act.notNamed(); else if (s.mode === 'flying' || s.mode === 'making') act.skip(); else if (s.bigMap) ui.set({ bigMap: false }); else ui.set({ panel: s.panel === 'menu' || s.panel === 'weather' ? null : 'menu' }) }
    addEventListener('keydown', key); return () => { clearTimeout(id); for (const e of on) removeEventListener(e, wake); for (const e of fingers) removeEventListener(e, finger, { capture: true }); removeEventListener('keydown', key) }
  }, [])
  const all = `all ${mode}${quiet ? ' quiet' : ''}${calm ? ' calm' : ''}${panel ? ' panels' : ''}${big ? ' wide' : ''}${asking ? ' asking' : ''}`
  return (
    <>
      <div className={all} inert={asking || upright}>{!(HANDHELD && panel) && <HintLine />}<NameLine /><MakingLine /><Stick /><Corner /><Speed /><RoundMap /><Controls /><CreditLine /></div>
      <div className={calm ? 'calm' : undefined}><AskName /><TurnPage /></div>
    </>
  )
}
