/** What one sees while hunting: where the last shot hit, how one feels, the frame of the slow motion, and the dark after an animal was stronger. And "My profile". */
import { useState, type CSSProperties } from 'react'
import { nextTitle, perfect, PART_WORDS, PICTURES, PREY, TITLES, titleFor } from '../animals/hunt'
import { rate } from '../saving/trophies'
import { useUI } from './store'
import './hunting.css'

/** A cross for a moment: white, and red for the head or the heart. Below it what it was, and what is left of its life. */
function Mark() {
  const mark = useUI((s) => (s.mode === 'ground' && !s.bigMap ? s.mark : null)), shots = useUI((s) => s.hunt.shots); if (!mark) return null
  return <div className={`mark${perfect(mark.part) ? ' best' : ''}`} key={shots}><svg viewBox="-12 -12 24 24" aria-hidden="true"><path d="M-9-9-4-4M9-9 4-4M-9 9-4 4M9 9 4 4" /></svg><p>{mark.name}<small>{PART_WORDS[mark.part]}</small></p>{mark.left > 0 && <i style={{ '--left': mark.left } as CSSProperties} />}</div>
}
/** The edge gets red with each bite, and stays so a little while one is weak. */
function Hurt() {
  const life = useUI((s) => (s.mode === 'ground' ? s.life : null)), bites = useUI((s) => s.bites); if (life === null) return null
  return <><div className="hurt" key={bites} style={{ '--weak': 1 - life / 100 } as CSSProperties} /><div className="life" role="meter" aria-label="How you feel" aria-valuemin={0} aria-valuemax={100} aria-valuenow={life}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19.500C6.500 15.800 4 12.900 4 9.700A4.200 4.200 0 0 1 12 8a4.200 4.200 0 0 1 8 1.700c0 3.200-2.500 6.100-8 9.800z" /></svg><i style={{ '--left': life / 100 } as CSSProperties} /></div></>
}
export function Hunting() { return <><Hurt /><Mark /></> }

/** Over everything: the two dark bars of a film, and the dark. */
export function Film() {
  const film = useUI((s) => s.film), faint = useUI((s) => s.faint)
  return <>{film && <div className="film"><p key={film.title}><b>{film.title}</b>{film.line}</p></div>}<div className={`faint${faint ? ' on' : ''}`} aria-hidden="true" /></>
}

const KINDS = Object.entries(PREY)
function Picture({ at }: { at: number }) { const { file, columns } = PICTURES, rows = Math.ceil(KINDS.length / columns); return <i className="beast" style={{ backgroundImage: `url(${file})`, backgroundSize: `${columns * 100}% ${rows * 100}%`, backgroundPosition: `${((at % columns) / (columns - 1)) * 100}% ${(Math.floor(at / columns) / (rows - 1)) * 100}%` }} /> }
export function Profile() {
  const t = useUI((s) => s.hunt), called = useUI((s) => s.called), [open, setOpen] = useState<string | null>(null), title = titleFor(t.kills), next = nextTitle(t.kills), last = TITLES.findLast(([n]) => t.kills >= n)?.[0] ?? 0, got = KINDS.filter(([k]) => t.kinds[k]).length, made = t.kinds.made
  return (
    <div className="profile">
      <div className="rank"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8.500 13.500-2.300 7 3-.9 1.900 2.400 1.500-5M15.500 13.500l2.300 7-3-.9-1.900 2.400-1.500-5" /><circle cx="12" cy="8.800" r="6.300" /><path d="m12 5.700 1 2 2.200.3-1.600 1.500.4 2.200-2-1-2 1 .4-2.200-1.600-1.500 2.200-.3z" /></svg><p><b>{title ?? 'No title yet'}</b>{called && <small>{called}</small>}</p><output aria-label="Animals">{t.kills}</output></div>
      {next ? <div className="next"><i style={{ '--left': (t.kills - last) / (next[0] - last) } as CSSProperties} /><small>{next[0] - t.kills} more to “{next[1]}”</small></div> : <p className="note">There is no higher title.</p>}
      {t.shots > 0 && <dl><dt>Head and heart shots</dt><dd>{t.perfect}</dd><dt>Longest shot</dt><dd>{t.far ? `${t.far} m` : '–'}</dd>{t.farName && <><dt>It hit</dt><dd>{t.farName}</dd></>}<dt>Shots that hit</dt><dd>{rate(t)} %</dd>{t.faints > 0 && <><dt>The animal was stronger</dt><dd>{t.faints} ×</dd></>}</dl>}
      <h3>Collection<small>{got} of {KINDS.length}</small></h3>
      <div className="beasts">{KINDS.map(([k, p], i) => { const have = t.kinds[k], on = open === k; return <button type="button" key={k} className={have ? undefined : 'not'} aria-expanded={on} aria-label={`${p.name}: ${have ? have.n : 'not yet'}`} onClick={() => setOpen(on ? null : k)}><Picture at={i} /><span><b>{p.name}</b>{have && <em>{have.n}</em>}{on && <small>{p.home}.{p.fights ? ' It attacks.' : ''}{have?.far ? ` Longest shot ${have.far} m.` : ''}</small>}</span></button> })}</div>
      {made && <p className="note">And {made.n} {made.n === 1 ? 'animal that somebody' : 'animals that people'} made with an AI.</p>}
      <p className="note">{t.shots ? 'Kept only in this browser.' : 'You need a gun. In My assets you can ask your AI for one.'}</p>
    </div>
  )
}
