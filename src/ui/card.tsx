/** The card of a shop or a billboard before which one stands: what it is, and the way to it in the real world. Everything on it was written by a visitor, so it is only ever shown as text. */
import { useEffect, useState } from 'react'
import { keeping } from '../assets/keeping'
import { safePhone } from '../assets/mine'
import { HANDHELD } from '../visit/device'
import * as Icon from './icons'
import { ui, useUI } from './store'
import './card.css'

/** Milliseconds after which somebody has read it. */
const READ = 3000
export function Reads() {
  const r = useUI((s) => s.reading), busy = useUI((s) => s.mode !== 'ground' || s.bigMap || s.upright || (HANDHELD && s.panel !== null)), [closed, setClosed] = useState<string | null>(null), [open, setOpen] = useState(false), spot = r?.spot ?? null, shown = !!r && !busy && closed !== spot
  useEffect(() => { setOpen(false); if (!spot) setClosed(null) }, [spot])
  useEffect(() => { if (!shown || !spot) return; const own = ui.get().reading!.mine, id = setTimeout(() => keeping.seen(spot, 'came', own), READ); return () => clearTimeout(id) }, [spot, shown])
  if (!shown) return null
  const { card: c, name, mine, what } = r, phone = safePhone(c.phone), host = c.link && new URL(c.link).hostname.replace(/^www\./, ''), at = c.to ?? r, did = (d: 'called' | 'link' | 'way') => keeping.seen(r.spot, d, mine), long = c.about.length > 70 || !!c.hours || c.offer.length > 60
  return (
    <section className={`card${open ? ' whole-card' : ''}`} key={r.spot} aria-label={`Card of ${c.title || name}`}>
      <button type="button" className="shut" aria-label="Close the card" onClick={() => setClosed(r.spot)}><Icon.Close /></button>
      <h2 dir="auto">{c.title || name}</h2>
      {c.offer && <p className="offer" dir="auto">{c.offer}</p>}
      {c.about && <p className="about" dir="auto">{c.about}</p>}
      {c.hours && <p className="hours" dir="auto">{c.hours}</p>}
      {long && <button type="button" className="more" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Less' : 'More'}</button>}
      <div className="ways-to">
        {c.to && <button type="button" onClick={() => keeping.toGoal(c.to!)}>{what === 'billboard' ? 'Go to the shop' : `Go to ${c.to.name || 'it'}`}</button>}
        <a href={`https://www.google.com/maps/dir/?api=1&destination=${at.lat.toFixed(6)},${at.lon.toFixed(6)}`} target="_blank" rel="noopener noreferrer nofollow" title="The way there in the real world, in Google Maps" onClick={() => did('way')}>The real way there</a>
        {phone && <a href={`tel:${phone}`} aria-label={`Call ${c.phone}`} onClick={() => did('called')}>Call<i> {c.phone}</i></a>}
        {host && <a href={c.link} target="_blank" rel="noopener noreferrer nofollow" onClick={() => did('link')}>{host}</a>}
      </div>
    </section>
  )
}
