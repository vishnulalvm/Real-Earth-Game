/** The panel of the farm, and the line that says what E does here. React only for this; it follows what the farm says. */
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import './farm.css'
import { rupees, type Shown } from './play'

/** What the panel needs of the farm. */
export interface Shows { readonly state: Shown; on: (listener: () => void) => () => void; act: () => boolean; skipNight: () => void; again: () => void }

/** Money rolls to its new value, like all numbers here. */
function Rolls({ value, calm }: { value: number; calm: boolean }) {
  const [shown, set] = useState(value), at = useRef(value)
  useEffect(() => {
    const from = at.current, t0 = performance.now(); let id = 0; if (from === value) return
    const go = (t: number) => { const k = calm ? 1 : Math.min(1, Math.max(0, t - t0) / 300); at.current = from + (value - from) * (1 - (1 - k) ** 3); set(at.current); if (k < 1) id = requestAnimationFrame(go) }
    id = requestAnimationFrame(go); return () => cancelAnimationFrame(id)
  }, [value, calm])
  return <>{rupees(shown)}</>
}
const Line = ({ name, children, low = false }: { name: string; children: ReactNode; low?: boolean }) => <><dt>{name}</dt><dd className={low ? 'low' : undefined}>{children}</dd></>

export function FarmPanel({ farm, leave, calm = false }: { farm: Shows; /** Back to the quiet world. */ leave: () => void; calm?: boolean }) {
  const s = useSyncExternalStore(farm.on, () => farm.state), [sowing, setSowing] = useState(false)
  useEffect(() => { if (!s.end) setSowing(false) }, [s.end])
  if (s.trouble) return <section className="farm" aria-label="The farm"><p className="note">{s.trouble}</p><button type="button" onClick={leave}>Leave the farm</button></section>
  if (!s.ready) return <section className="farm" aria-label="The farm"><small>Looking for a field</small></section>
  if (s.end) return (
    <section className="farm end" aria-label="The season">
      <header><p>The season is over</p></header>
      <dl>
        <Line name="Sacks of rice">{s.end.sacks}</Line><Line name="Sold for">{rupees(s.end.earned)}</Line><Line name={s.end.profit < 0 ? 'Lost' : 'Left after all costs'}>{rupees(Math.abs(s.end.profit))}</Line>
        {s.end.best > 0 && <Line name="Best day">{s.end.best}</Line>}{s.end.worst > 0 && <Line name="Worst day">{s.end.worst}</Line>}
      </dl>
      <dl><Line name="Your money"><Rolls value={s.money} calm={calm} /></Line></dl>
      <p className="help"><small>What would have helped most</small><br />{s.end.help}</p>
      <button type="button" disabled={sowing} onClick={() => { setSowing(true); farm.again(); setTimeout(() => setSowing(false), 8000) }}>Sow again</button><button type="button" onClick={leave}>Leave the farm</button>
    </section>
  )
  return (
    <>
      <section className="farm" aria-label="The farm">
        <header><p>Day {s.day} <small>of {s.days}</small></p><p><Rolls value={s.money} calm={calm} /></p></header>
        <dl>
          {s.damp === null ? <Line name="Water in the field">{s.water} mm</Line> : <Line name="Water in the rice" low={s.damp > 14}>{s.damp} %</Line>}
          {s.grows && <Line name="Health" low={s.health < 70}>{s.health} %</Line>}
        </dl>
        <dl>{s.forecast.map((f) => <Line key={f.when} name={f.when}>{f.words}</Line>)}</dl>
        {s.hint && <p className="hint-rest" key={s.hint}>{s.hint}</p>}
        {s.night && <button type="button" disabled={s.skipping} onClick={() => farm.skipNight()}>Skip the night</button>}
      </section>
      <div className="does" role="status">
        {s.doing ? <p key={s.doing}>{s.doing}</p> : s.offer && <button type="button" key={s.offer.words} disabled={!s.offer.can} onClick={() => farm.act()}>{s.offer.can && <kbd>E</kbd>}<span>{s.offer.words}</span>{s.offer.note && <small>{s.offer.note}</small>}</button>}
      </div>
    </>
  )
}
