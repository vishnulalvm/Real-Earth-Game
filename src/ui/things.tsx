/** "My assets": what the visitor has, where it stands, and what one can do with it. And what other people put here. */
import { useEffect, useRef, useState } from 'react'
import { keeping, useKeeping, type Stands } from '../assets/keeping'
import type { Card, Seen } from '../assets/mine'
import { apart, farWords, isShop, type Own } from '../assets/own'
import { Row } from './App'
import { ConnectAI } from './ai'
import * as Icon from './icons'
import { ui, useUI } from './store'
import './things.css'

/** A shop with its awning. */
export const Shop = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 11v8.500h14V11M4 7.500 5.800 4.500h12.400L20 7.500v1.300a2.700 2.700 0 0 1-5.300 .6 2.700 2.700 0 0 1-5.400 0A2.700 2.700 0 0 1 4 8.800zM10 19.500V14.500h4v5" /></svg>
const Picture = ({ small }: { small: string | null }) => (small ? <img src={small} alt="" /> : <Icon.Box />), ground = () => ui.get().mode === 'ground'
/** In a view inside of the panel its "Back" goes one step back, and not to the menu. */
const steps: (() => void)[] = []
export const stepBack = (): boolean => { const s = steps.at(-1); s?.(); return !!s }
function useStep(back: () => void): void { const now = useRef(back); useEffect(() => { now.current = back }); useEffect(() => { const f = () => now.current(); steps.push(f); return () => { steps.splice(steps.indexOf(f), 1) } }, []) }
/** For what cannot be undone: the first tap asks, the second does it. */
export function Twice({ label, sure: words, onClick }: { label: string; sure: string; onClick: () => void }) { const [sure, setSure] = useState(false); return <button type="button" className="forget" onBlur={() => setSure(false)} onClick={() => { if (!sure) return setSure(true); setSure(false); onClick() }}>{sure ? words : label}</button> }
/** Looks anew every two seconds how far everything is. */
function useAgain(on = true): void { const [, again] = useState(0); useEffect(() => { if (!on) return; const id = setInterval(() => again((n) => n + 1), 2000); return () => clearInterval(id) }, [on]) }
const useAround = (on = true): Stands[] => { const k = useKeeping(); useAgain(on); return on ? keeping.around(k) : [] }

// ---- Shops
/** Shops, stalls and billboards that one could go to now. */
export function useShops(on: boolean): Stands[] { const others = useUI((s) => s.others); return useAround(on).filter((s) => isShop(s.thing) && !s.hidden && (others || s.spot.mine)) }
export function Shops() {
  const list = useShops(useUI((s) => s.mode === 'ground'))
  return list.length ? <div className="list own shops">{list.slice(0, 60).map(({ spot, thing, far }) => <Row key={spot.id} icon={<Shop />} note={farWords(far)} onClick={() => keeping.to(spot, thing.size[2])}><span>{thing.card?.title || thing.name}{(thing.card?.offer || thing.card?.about) && <em>{thing.card.offer || thing.card.about}</em>}</span></Row>)}</div> : <p className="note">No shop is near here. Who has one can build it here with an AI: menu, My assets.</p>
}

// ---- What others put here
function Here({ back }: { back: () => void }) {
  const list = useAround().filter((s) => !s.spot.mine), owner = useKeeping().near?.owner === true, off = !useUI((s) => s.others); useStep(back)
  return (
    <>
      <p className="note">{off ? '"Things of others" is switched off in the settings.' : list.length ? 'Other people put this here. You can hide it for yourself.' : 'Nobody else put anything here yet.'}</p>
      <div className="list own">{list.slice(0, 60).map(({ spot, thing, far, hidden }) => <div className="pairs" key={spot.id}>
        <Row icon={isShop(thing) ? <Shop /> : <Icon.Box />} note={hidden ? 'hidden' : farWords(far)} onClick={() => keeping.to(spot, thing.size[2])}><span>{thing.name}</span></Row>
        <button type="button" className="word" aria-label={`${hidden ? 'Show' : 'Hide'} ${thing.name}`} onClick={() => keeping.hide(spot.id, !hidden)}>{hidden ? 'Show' : 'Hide'}</button>
        {owner && <button type="button" className="bin" aria-label={`Take ${thing.name} away for everybody`} title="Take it away for everybody" onClick={() => void keeping.away(spot.id, thing.name)}><Icon.Close /></button>}
      </div>)}</div>
    </>
  )
}

// ---- The card of a thing
const FIELDS: { key: 'title' | 'offer' | 'hours' | 'phone' | 'link'; label: string; most: number; hint: string; mode?: 'tel' | 'url' }[] = [{ key: 'title', label: 'Name', most: 60, hint: 'Ravi Tea Stall' }, { key: 'offer', label: 'Offer', most: 120, hint: 'Tea and two snacks: 30 rupees' }, { key: 'hours', label: 'Open', most: 100, hint: 'Every day 6 to 21' }, { key: 'phone', label: 'Phone', most: 24, hint: '+91 …', mode: 'tel' }, { key: 'link', label: 'Website', most: 300, hint: 'example.com', mode: 'url' }]
function Write({ own, back }: { own: Own; back: () => void }) {
  const old = own.card, [v, setV] = useState<Omit<Card, 'to'>>({ title: old?.title ?? (own.what === 'shop' ? own.name : ''), about: old?.about ?? '', offer: old?.offer ?? '', hours: old?.hours ?? '', phone: old?.phone ?? '', link: old?.link ?? '' }), busy = useKeeping().busy !== null
  // A billboard can lead to a shop of the same visitor.
  const all = useKeeping().own, goals = all.filter((o) => o.lib !== own.lib && (o.what === 'shop' || o.what === 'stall')).flatMap((o) => o.spots.map((s) => ({ id: s.id, name: o.card?.title || o.name }))), [to, setTo] = useState(old?.to?.spot ?? ''), empty = !Object.values(v).some((s) => s.trim()); useStep(back)
  const send = async (card: Parameters<typeof keeping.card>[1]) => { if (await keeping.card(own.id, card)) back() }
  return (
    <form className="writes" onSubmit={(e) => { e.preventDefault(); const link = v.link.trim(); void send({ ...v, link: link && !/^https?:/i.test(link) ? `https://${link}` : link, to: to || null }) }}>
      <p className="note">Everybody who stands before {own.name} can read this card. Write only what all may know.</p>
      {FIELDS.map((f) => <label key={f.key}>{f.label}<input value={v[f.key]} maxLength={f.most} placeholder={f.hint} inputMode={f.mode} autoComplete="off" onChange={(e) => setV({ ...v, [f.key]: e.target.value })} /></label>)}
      <label>About<textarea rows={3} maxLength={400} value={v.about} placeholder="What there is, and since when" onChange={(e) => setV({ ...v, about: e.target.value })} /></label>
      {goals.length > 0 && own.what !== 'shop' && <label>It leads to<select value={to} onChange={(e) => setTo(e.target.value)}><option value="">nowhere</option>{goals.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label>}
      <button type="submit" className="main" disabled={busy || empty}>{busy ? 'One moment…' : 'Save the card'}</button>
      {old && <button type="button" className="forget" onClick={() => void send(null)}>Take the card off</button>}
      <button type="button" className="forget" onClick={back}>Cancel</button>
    </form>
  )
}

// ---- One thing
function Put({ own, sign, done }: { own: Own; sign: string; done: () => void }) {
  const field = useRef<HTMLInputElement>(null), [may, setMay] = useState(false), busy = useKeeping().busy === 'picture'
  return <div className="puts"><label className="switch">The picture is mine, or I may show it<input type="checkbox" role="switch" checked={may} onChange={(e) => setMay(e.target.checked)} /></label><p className="note">Everybody who comes there sees it.</p>
    <input ref={field} type="file" accept="image/jpeg,image/png,image/webp" hidden aria-label="The picture" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void keeping.picture(own.id, sign, f).then(done) }} /><button type="button" className="main" disabled={!may || busy} onClick={() => field.current?.click()}>{busy ? 'One moment…' : 'Choose a picture'}</button></div>
}
const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`
const came = (s: Seen) => [s.came && many(s.came, 'person came', 'people came'), s.called && `${s.called} called`, s.link && `${s.link} opened the website`, s.way && `${s.way} asked for the way`].filter(Boolean).join(', ')
/** One place where it stands: who sees it there, and how to change that or take it away. `spot` null: it is only in this browser. */
function Place({ own, spot, at, where, hidden }: { own: Own; spot: string | null; at: { lat: number; lon: number; turn: number }; where: string; hidden: boolean }) {
  const busy = useKeeping().busy !== null
  return <div><Row icon={hidden ? <Icon.Lock /> : <Icon.Friends />} note="Go there" onClick={() => keeping.to(at, own.wide)}><span>{where}<em>{hidden ? 'Private: only you see it' : 'Public: everybody sees it'}</em></span></Row>
    <div className="two">{!own.photo && <button type="button" disabled={busy} onClick={() => void keeping.showTo(own.id, spot, !hidden)}>{hidden ? 'Make it public' : 'Make it private'}</button>}<button type="button" disabled={busy} aria-label={`Remove ${own.name} from there`} onClick={() => void keeping.remove(own.id, spot)}>Remove</button></div></div>
}
function One({ own, back }: { own: Own; back: () => void }) {
  const on = useUI((s) => s.mode === 'ground'), busy = useKeeping().busy !== null, [writes, setWrites] = useState(false), [sign, setSign] = useState<string | null>(null); useAgain(); useStep(back); const me = on ? keeping.here() : null
  const where = (p: { lat: number; lon: number }) => (me ? `${farWords(apart(me, p))} from here` : `${Math.abs(p.lat).toFixed(2)}° ${p.lat < 0 ? 'south' : 'north'}, ${Math.abs(p.lon).toFixed(2)}° ${p.lon < 0 ? 'west' : 'east'}`), sum = own.spots.reduce<Seen>((a, { seen: b }) => ({ came: a.came + b.came, called: a.called + b.called, link: a.link + b.link, way: a.way + b.way }), { came: 0, called: 0, link: 0, way: 0 })
  if (writes) return <Write own={own} back={() => setWrites(false)} />
  return (
    <>
      <div className="whole"><Picture small={own.small} /><b>{own.name}</b></div>
      {own.photo ? <>{on && <button type="button" className="main" disabled={busy} onClick={() => void keeping.alone(own.id)}>{own.alone ? 'Bring it here' : 'Put it here'}</button>}<p className="note">Only you see it. A photo can show people and homes, so it never leaves this browser.</p></>
        : on ? <>
          <button type="button" className="main" disabled={busy} onClick={() => void (own.spots.length ? keeping.share(own.id, { move: own.spots[0].id }) : own.alone ? keeping.alone(own.id) : keeping.put(own.id))}>{busy ? 'One moment…' : own.spots.length || own.alone ? 'Bring it here' : 'Put it here'}</button>
          {own.spots.length ? <div className="two"><button type="button" disabled={busy} onClick={() => void keeping.put(own.id)}>Put another one here</button></div> : !own.alone && <p className="note">You are asked first whether everybody may see it, or only you.</p>}
        </> : !own.spots.length && !own.alone && <p className="note">Go to a place on the ground. There you can put it down.</p>}
      {(own.spots.length > 0 || own.alone) && <div className="list own places">
        {own.spots.map((s) => <Place key={s.id} own={own} spot={s.id} at={s} where={where(s)} hidden={s.private === true} />)}
        {own.alone && <Place own={own} spot={null} at={own.alone} where={where(own.alone)} hidden />}
        {own.spots.length + (own.alone ? 1 : 0) > 1 && <Twice label="Remove it from everywhere" sure="Tap again: it stays in My assets" onClick={() => void keeping.remove(own.id)} />}
      </div>}
      {own.card && own.spots.length > 0 && <p className="note">{came(sum) ? `In the last 30 days: ${came(sum)}.` : 'Nobody has read the card yet.'}</p>}
      {!own.photo && <Row icon={<Icon.Info />} onClick={() => setWrites(true)}>{own.card ? 'Change its card' : 'Write a card for it'}</Row>}
      {own.signs.map((s) => <div key={s.name}><div className="pairs"><Row icon={<Icon.Plus />} onClick={() => setSign(sign === s.name ? null : s.name)}><span>{s.has ? 'Another picture' : 'Put a picture'} on "{s.name}"</span></Row>{s.has && <button type="button" className="bin" aria-label={`Take the picture off "${s.name}"`} title="Take the picture off" onClick={() => void keeping.picture(own.id, s.name, null)}><Icon.Close /></button>}</div>{sign === s.name && <Put own={own} sign={s.name} done={() => setSign(null)} />}</div>)}
      <Twice label="Delete it for good" sure="Tap again: it is gone everywhere" onClick={() => { back(); void keeping.destroy(own.id) }} />
    </>
  )
}

const seenBy = (o: Own): string => { const open = o.spots.filter((s) => !s.private).length, all = o.spots.length + (o.alone ? 1 : 0); return !all ? 'Not in the world' : open === all ? 'Public' : open ? 'Public and private' : 'Private' }
/** Before something is put down: who may see it? */
export function AskWho() { const who = useUI((s) => s.who); return who ? <Who key={who.id} {...who} /> : null }
function Who({ id, name }: { id: string; name: string }) {
  const first = useRef<HTMLButtonElement>(null), shut = () => ui.set({ who: null }); useEffect(() => { first.current?.focus({ preventScroll: true }) }, [])
  const put = (hidden: boolean) => { shut(); void keeping.share(id, { hidden }) }
  return (
    <div className="asks" onClick={(e) => { if (e.target === e.currentTarget) shut() }}>
      <div className="ask who" role="dialog" aria-modal="true" aria-label={`Who may see ${name}?`}>
        <b>Who may see {name}?</b><button type="button" className="shut" aria-label="Close" onClick={shut}><Icon.Close /></button>
        <div><button type="button" ref={first} onClick={() => put(false)}><Icon.Friends /><span>Public<em>Everybody who comes here sees it. It is a part of the game.</em></span></button><button type="button" onClick={() => put(true)}><Icon.Lock /><span>Private<em>Only you see it.</em></span></button></div>
      </div>
    </div>
  )
}

export function Assets() {
  const { own } = useKeeping(), on = useUI((s) => s.mode === 'ground'), [view, setView] = useState<string | null>(null), others = useAround(on && view === null).filter((s) => !s.spot.mine).length, one = own.find((o) => o.id === view)
  useEffect(() => { void keeping.refresh() }, [])
  // A new view begins at its top, and the keyboard goes on from there.
  const top = useRef<HTMLDivElement>(null), first = useRef(true); useEffect(() => { if (first.current) { first.current = false; return } const p = top.current?.closest('.panel'); p?.scrollTo(0, 0); top.current?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true }) }, [view])
  const note = (o: Own) => (o.spots.length > 1 ? `at ${o.spots.length} places` : o.spots.length || o.alone ? (ground() ? farWords(apart(keeping.here()!, o.spots[0] ?? o.alone!)) : 'stands') : undefined), back = () => setView(null)
  return (
    <div ref={top}>
      {view === 'here' ? <Here back={back} /> : one ? <One key={one.id} own={one} back={back} /> : <>
        {own.length > 0 && <div className="list own">{own.map((o) => <Row key={o.id} icon={<Picture small={o.small} />} note={note(o)} onClick={() => setView(o.id)}><span>{o.name}<em>{seenBy(o)}</em></span></Row>)}</div>}
        {!own.length && <p className="note">Your bike, your dog, your house or your shop can stand here. Add a photo or a 3D file, or let your AI build it.</p>}
        <Row icon={<Icon.Plus />} onClick={() => window.open('/give#assets', '_blank', 'noopener')}>Add a photo or 3D file</Row>
        {on && others > 0 && <Row icon={<Icon.Friends />} note={String(others)} onClick={() => setView('here')}>Put here by others</Row>}
        <ConnectAI />
      </>}
    </div>
  )
}
