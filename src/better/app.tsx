import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { ai, useLink } from '../assets/link'
import { ConnectAI } from '../ui/ai'
import * as Icon from '../ui/icons'
import { ago, askBetter, askNew, back, drawn, FIRST, full, list, out, type Full, type Kind, type Line, type Version } from './data'
import { createStage, type Stage } from './stage'

const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches
let made: Stage | null = null
/** One for the whole page: a phone has room for few of them. */
const stage = (): Stage => (made ??= createStage({ calm: CALM }))

/** What is open is in the address, so one can send it to somebody: #coconut-palm, or #new. */
const useHash = (): string => useSyncExternalStore((l) => { addEventListener('hashchange', l); return () => removeEventListener('hashchange', l) }, () => location.hash.slice(1))

/** The list, asked anew all the time: so one sees here what one's AI does in the other window. */
function useList() {
  const [all, setAll] = useState<Line[]>(FIRST), [lost, setLost] = useState(false), busy = useRef(false)
  const ask = useCallback(async () => { if (busy.current) return; busy.current = true; try { const l = await list(); setAll((old) => (JSON.stringify(old) === JSON.stringify(l) ? old : l)); setLost(false) } catch { setLost(true) } finally { busy.current = false } }, [])
  useEffect(() => { void ask(); const clock = setInterval(() => { if (!document.hidden) void ask() }, 4000), seen = () => { if (!document.hidden) void ask() }; document.addEventListener('visibilitychange', seen); return () => { clearInterval(clock); document.removeEventListener('visibilitychange', seen) } }, [ask])
  return { all, lost, ask }
}

/** A small picture, drawn when it comes into view, and again when there is a new version. */
function Photo({ of: { id, kind, rev } }: { of: Line }) {
  const canvas = useRef<HTMLCanvasElement>(null), [near, setNear] = useState(false)
  useEffect(() => { const o = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); o.disconnect() } }, { rootMargin: '300px' }); o.observe(canvas.current!); return () => o.disconnect() }, [])
  useEffect(() => { if (!near) return; let off: (() => void) | null = null, gone = false; void drawn({ id, kind, rev }).then((s) => { if (!gone) off = stage().photo(s, canvas.current!) }, () => {}); return () => { gone = true; off?.() } }, [near, id, kind, rev])
  return <canvas ref={canvas} width={600} height={450} aria-hidden="true" />
}
const news = (a: Line): string => (a.at === null ? a.region : `${a.built || a.rev > 1 ? 'Better' : 'New'} ${ago(a.at)}${a.who ? `, with ${a.who}` : ''}`)
function Card({ of: a }: { of: Line }) {
  return <li><a className="card" href={`#${a.id}`}><Photo of={a} /><span className="what"><b>{a.name}</b><small className={a.at === null ? undefined : 'new'}>{news(a)}</small></span></a></li>
}

/** A text to copy. */
function Say({ text }: { text: string }) {
  const box = useRef<HTMLTextAreaElement>(null), [done, setDone] = useState(false), { link } = useLink(); useEffect(() => setDone(false), [text])
  const copy = () => { ai.soon(); const old = () => { box.current?.select(); if (document.execCommand('copy')) setDone(true) }; if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => setDone(true), old); else old() }
  return <div className="say"><textarea ref={box} readOnly value={text} rows={5} aria-label="The words for your AI" /><button type="button" className={link ? 'do' : 'do later'} onClick={copy}>{done ? 'Copied. Now paste it into your AI' : 'Copy for your AI'}</button></div>
}
/** Whether one's AI is there. The long explanation is only open while it is needed. */
function Connect() {
  const { link, used, who } = useLink(), on = used !== null, [open, setOpen] = useState(false)
  return <section className="step" aria-label="Your AI">
    {on && !open ? <p className="state on"><i />{who ?? 'Your AI'} is connected, used {ago(used)}.<button type="button" className="quiet" onClick={() => setOpen(true)}>Show the link</button></p>
      : link || open ? <ConnectAI game /> : <><h2>Connect your AI first</h2><p>Claude, ChatGPT or another AI gets a link from you, once. From then on it can see and change what stands in the game.</p><button type="button" className="do" onClick={() => { setOpen(true); navigator.clipboard?.writeText(ai.make()).catch(() => {}) }}>Make the link</button></>}
  </section>
}
/** The large view, with the one canvas of the page in it. */
function View({ children }: { children?: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { const c = stage().canvas; c.setAttribute('aria-label', 'Drag to turn it, scroll to come nearer.'); box.current!.prepend(c); return () => { stage().show(null); c.remove() } }, [])
  return <div className="view" ref={box}>{children}</div>
}

const shortly = (v: Version): string => [v.who && `with ${v.who}`, v.at !== null && ago(v.at), v.mine && 'by you'].filter(Boolean).join(', ')
function One({ of: a, ask }: { of: Line; ask: () => Promise<void> }) {
  const [it, setIt] = useState<Full | null>(null), [old, setOld] = useState<number | null>(null), [wish, setWish] = useState(''), [trouble, setTrouble] = useState<string | null>(null), [sure, setSure] = useState<number | null>(null), shown = useRef(''), { id, kind, rev, changes } = a
  useEffect(() => { let gone = false; void full(id).then((f) => { if (!gone) setIt(f) }, () => {}); return () => { gone = true } }, [id, rev, changes])
  // A new version comes into the same view and grows there, so that one sees what became different.
  useEffect(() => { let gone = false; const want = old ?? rev; void drawn({ id, kind, rev: want }).then((s) => { if (gone) return; stage().show(s, shown.current === id); shown.current = id }, () => {}); return () => { gone = true } }, [id, kind, rev, old])
  useEffect(() => { setOld(null) }, [rev])
  useEffect(() => { document.title = `${a.name}: Real Earth`; return () => { document.title = 'Make the game better: Real Earth' } }, [a.name])
  const go = (work: Promise<void>) => { setTrouble(null); setSure(null); void work.then(ask, (e: Error) => setTrouble(e.message)) }, versions = it?.id === id ? it.versions : []
  return <main className="one">
    <View>
      <a className="round leave" href="#" aria-label="Back to all things"><Icon.Back /></a>
      {old !== null && <p className="past">This is how it was in version {old}.<button type="button" onClick={() => setOld(null)}>Show it as it is now</button></p>}
    </View>
    <div className="side">
      <header><h1>{a.name}</h1><p>{a.region}{a.where && !a.built ? <small>{a.where}</small> : null}</p><p className="now" role="status">{a.at === null ? 'As in the beginning. Nobody has changed anything here yet.' : `Version ${a.rev}${a.who ? `, made with ${a.who}` : ''}, ${ago(a.at)}.`}</p></header>
      <Connect />
      <section className="step">
        <h2>What should be better?</h2>
        <label className="ask-for"><span>In your own words, or leave it empty</span><input value={wish} maxLength={300} onChange={(e) => setWish(e.target.value)} placeholder={kind === 'plant' ? 'more fruits, dry leaves below the crown' : 'walls with more colours, larger porches'} /></label>
        <Say text={askBetter(a, wish)} />
        <p className="fine">Your AI makes the change. You see it here after some seconds, and so does everybody in the game.</p>
      </section>
      {versions.length > 1 && <section className="step"><h2>Versions</h2>
        <ol className="versions">{versions.map((v) => <li key={v.rev} className={v.rev === (old ?? rev) ? 'here' : undefined}>
          <span><b>{v.note ?? `Version ${v.rev}`}</b><small>{[v.rev ? `Version ${v.rev}` : null, shortly(v)].filter(Boolean).join(', ')}</small></span>
          {v.rev === rev ? <em>In the game</em> : <span className="acts"><button type="button" className="quiet" onClick={() => setOld(v.rev)}>Look</button><button type="button" className="quiet" onBlur={() => setSure(null)} onClick={() => { if (sure === v.rev) go(back(id, v.rev)); else setSure(v.rev) }}>{sure === v.rev ? 'For everybody?' : 'Go back to it'}</button></span>}
        </li>)}</ol></section>}
      {trouble && <p className="trouble" role="alert">{trouble}</p>}
      {it?.id === id && it.mine && <button type="button" className="quiet out" onBlur={() => setSure(null)} onClick={() => { if (sure === -1) go(out(id).then(() => { location.hash = '' })); else setSure(-1) }}>{sure === -1 ? 'Tap again: it is gone for everybody' : 'Take it out of the game'}</button>}
    </div>
  </main>
}

/** Something that the game does not have yet. */
function New({ all }: { all: Line[] }) {
  const [kind, setKind] = useState<Kind>('plant'), [what, setWhat] = useState(''), [where, setWhere] = useState(''), [more, setMore] = useState(''), before = useRef<Set<string> | null>(null)
  before.current ??= new Set(all.map((a) => a.id)); const came = all.filter((a) => !a.built && !before.current!.has(a.id)), word = what.trim().toLowerCase(), has = word.length > 2 ? all.find((a) => a.kind === kind && (a.name.toLowerCase().includes(word) || word.includes(a.name.toLowerCase()))) : undefined
  return <main className="add">
    <header><a className="round leave" href="#" aria-label="Back to all things"><Icon.Back /></a><h1>Add something new</h1><p>A tree that grows where you live, or the look of the houses there. From then on it stands in that region by itself, for everybody.</p></header>
    {came.map((a) => <a className="came" key={a.id} href={`#${a.id}`} role="status"><Photo of={a} /><span><b>{a.name} is in the game now</b><small>Look at it</small></span></a>)}
    <div className="two">
      <section className="step">
        <fieldset><legend>What is it?</legend><div className="choice">{([['plant', 'A plant'], ['houses', 'Houses of a region']] as const).map(([k, t]) => <label key={k}><input type="radio" name="kind" checked={kind === k} onChange={() => setKind(k)} /><span>{t}</span></label>)}</div></fieldset>
        <label className="ask-for"><span>{kind === 'plant' ? 'Name of the plant' : 'Which houses'}</span><input value={what} maxLength={60} onChange={(e) => setWhat(e.target.value)} placeholder={kind === 'plant' ? 'Papaya' : 'Blue houses of the old town'} /></label>
        {has && <p className="fine">The game has <a href={`#${has.id}`}>{has.name}</a> already. You can make that one better.</p>}
        <label className="ask-for"><span>Where</span><input value={where} maxLength={80} onChange={(e) => setWhere(e.target.value)} placeholder="Kerala, India" /></label>
        <label className="ask-for"><span>What one knows it by (if you like)</span><input value={more} maxLength={300} onChange={(e) => setMore(e.target.value)} placeholder={kind === 'plant' ? 'leaves like large hands, fruits on the trunk' : 'white frames, flat roofs'} /></label>
        <Say text={askNew(kind, what, where, more)} />
        <p className="fine">When your AI has added it, it appears on this page.</p>
      </section>
      <Connect />
    </div>
  </main>
}

/** So many pictures at once: each of them takes a megabyte. */
const PAGE = 60
const SHOW = { all: 'All', plant: 'Plants', houses: 'Houses', people: 'From players' } as const
function All({ all, lost }: { all: Line[]; lost: boolean }) {
  const [show, setShow] = useState<keyof typeof SHOW>('all'), [word, setWord] = useState(''), [most, setMost] = useState(PAGE)
  // What changed last stands first: one sees that something happens here.
  const some = useMemo(() => { const w = word.trim().toLowerCase(); return all.filter((a) => (show === 'all' || (show === 'people' ? !a.built || a.changes > 0 : a.kind === show)) && (!w || `${a.name} ${a.region}`.toLowerCase().includes(w))).map((a, i) => ({ a, i })).sort((p, q) => (q.a.at ?? 0) - (p.a.at ?? 0) || p.i - q.i).map((o) => o.a) }, [all, show, word])
  return <main className="all-things">
    <header><h1>Make the game better</h1><p>These plants and houses stand everywhere in the game. Choose one and tell your own AI what should be better. Everybody sees it within seconds.</p></header>
    <div className="tools"><div className="choice" role="radiogroup" aria-label="Show">{(Object.keys(SHOW) as (keyof typeof SHOW)[]).map((k) => <label key={k}><input type="radio" name="show" checked={show === k} onChange={() => setShow(k)} /><span>{SHOW[k]}</span></label>)}</div><input type="search" value={word} onChange={(e) => setWord(e.target.value)} placeholder="Name or region" aria-label="Look for a name or a region" /></div>
    {lost && <p className="trouble" role="status">The server does not answer. You see what the game had in the beginning.</p>}
    <ul className="cards">
      <li><a className="card add-card" href="#new"><span className="plus"><Icon.Plus /></span><span className="what"><b>Add something new</b><small>A tree or houses from where you live</small></span></a></li>
      {some.slice(0, most).map((a) => <Card key={a.id} of={a} />)}
    </ul>
    {some.length > most && <button type="button" className="do later more" onClick={() => setMost(most + PAGE)}>Show more</button>}
    {!some.length && <p className="none">{show === 'people' && !word ? 'Nobody has changed anything yet. You can be the first.' : 'Nothing has this name. You can add it.'}</p>}
    <footer>
      <section><h2>What opens later</h2><p>Animals, temples, schools and other whole buildings, vehicles. Today your AI can already put a building or an animal of your own at one place: see "My assets" in the game.</p></section>
      <section><h2>Photos and maps of your place</h2><p>A drone picture, a walk or a map of houses makes the land itself better. <a href="/give">Give a file</a></p></section>
      <section><h2>Who owns it</h2><p>What you change here belongs to everybody, under the licence <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>. Every version is kept, so anything can come back.</p></section>
    </footer>
  </main>
}

export function Better() {
  const { all, lost, ask } = useList(), hash = useHash(), one = all.find((a) => a.id === hash), y = useRef(0), list_ = !one && hash !== 'new'
  // Back in the list one is where one was.
  useLayoutEffect(() => { if (!list_) { scrollTo(0, 0); return } scrollTo(0, y.current); const keep = () => { y.current = scrollY }; addEventListener('scroll', keep, { passive: true }); return () => removeEventListener('scroll', keep) }, [list_])
  return <><nav className="top"><a href="/">Real Earth</a>{!list_ && <a href="#">All things</a>}</nav>{one ? <One key={one.id} of={one} ask={ask} /> : hash === 'new' ? <New all={all} /> : <All all={all} lost={lost} />}</>
}
