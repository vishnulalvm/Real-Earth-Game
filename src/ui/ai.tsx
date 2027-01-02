/** "Make things with your AI", inside "My assets", and the same on the page "Make the game better": the link to give to an AI, and how each of them takes it. The names of their menus are from their own help pages, read on 1 January 2027. */
import { useEffect, useRef, useState } from 'react'
import { ai, useLink } from '../assets/link'
import { onlyHere } from '../together/wire'
import { ui } from './store'
import './ai.css'

const HERE = onlyHere(location.hostname), SAFE = location.protocol === 'https:' && !HERE
type Which = 'claude' | 'chatgpt' | 'code' | 'other'
const NAMES: Record<Which, string> = { claude: 'Claude', chatgpt: 'ChatGPT', code: 'Claude Code', other: 'Others' }
/** What one can say to it, besides the first thing. */
const ASKS = ['Plant a big mango tree here.', 'Build my tea shop here, with its name over the door and tables inside.', 'Put a billboard for my shop at this road.', 'Make me an avatar with a blue jacket.', 'Here are photos of this place. Make it look like that.']
const ago = (at: number): string => { const m = Math.floor((Date.now() - at) / 60_000); return m < 1 ? 'just now' : m < 60 ? `${m} ${m === 1 ? 'minute' : 'minutes'} ago` : m < 1440 ? `${Math.floor(m / 60)} ${m < 120 ? 'hour' : 'hours'} ago` : 'some days ago' }

/** A line that one copies with one tap. Where the browser has no clipboard for pages, as on an address without https, the old way still works. */
function Copy({ text, label, done }: { text: string; label: string; done?: boolean }) {
  const field = useRef<HTMLInputElement>(null), [copied, setCopied] = useState(!!done), late = useRef(0)
  useEffect(() => { if (copied) late.current = window.setTimeout(() => setCopied(false), 2500); return () => clearTimeout(late.current) }, [copied])
  const copy = () => { ai.soon(); const ok = () => setCopied(true), old = () => { field.current?.select(); if (document.execCommand('copy')) ok() }; if (navigator.clipboard) navigator.clipboard.writeText(text).then(ok, old); else old() }
  return <div className="field link"><input ref={field} readOnly value={text} aria-label={label} onFocus={(e) => e.target.select()} /><button type="button" onClick={copy}>{copied ? 'Copied' : 'Copy'}</button></div>
}
function How({ to, link, renewed }: { to: Which; link: string; renewed: boolean }) {
  if (to === 'code') return <><p className="note">Paste this line once into the terminal, then start Claude Code:</p><Copy text={`${renewed ? 'claude mcp remove --scope user real-earth; ' : ''}claude mcp add --transport http --scope user real-earth ${link}`} label="The line for Claude Code" /></>
  return <p className="note how">{to === 'claude' ? <>Open <b>claude.ai</b> in a browser. <b>Customize</b>, <b>Connectors</b>, <b>Add</b>, <b>Add custom connector</b>. Paste the link and choose <b>No sign-in</b>.</>
    : to === 'chatgpt' ? <>Open <b>chatgpt.com/plugins</b> in a browser. Plus button, <b>Add custom MCP server</b>. Paste the link as <b>Server URL</b>, choose <b>No authentication</b>, then <b>Create as a plugin</b>. In the chat type <b>@</b> to choose it.</>
      : <>Cursor and other programs: paste the link where they ask for the <b>URL</b> of an <b>MCP server</b>.</>}</p>
}

/** `game`: on the page where the things of the game itself are made better. */
export function ConnectAI({ game = false }: { game?: boolean }) {
  const { link, used, who, lost, full } = useLink(), [to, setTo] = useState<Which>(HERE ? 'code' : 'claude'), [sure, setSure] = useState(false), [fresh, setFresh] = useState(false), /* The program has the old link under the same name. */ [renewed, setRenewed] = useState(false)
  useEffect(() => ai.watch(), [])
  // The panel of a phone is low: what was just made or chosen moves into it by itself.
  const box = useRef<HTMLElement>(null), how = useRef<HTMLDivElement>(null), show = (e: HTMLElement | null, block: 'start' | 'nearest') => requestAnimationFrame(() => e?.scrollIntoView({ block, behavior: ui.get().calm ? 'auto' : 'smooth' }))
  // Copied in the same tap: a browser allows it only then.
  const make = () => { setRenewed(!!link); show(box.current, 'start'); const l = ai.make(); setSure(false); setFresh(false); navigator.clipboard?.writeText(l).then(() => setFresh(true), () => {}) }
  return (
    <section className="ai" aria-labelledby="ai-h" ref={box}>
      <h3 id="ai-h">{game ? 'Connect your AI' : 'Make things with your AI'}</h3>
      {!link ? <>
        <p className="note">{game ? 'Claude, ChatGPT or another AI gets a link from you, once. From then on it can see and change what stands in the game.' : 'Tell Claude, ChatGPT or another AI what you want, for example a red bicycle, your shop with its tables, a billboard or new clothes. It comes here by itself.'}</p>
        <button type="button" className="main" onClick={make}>Make and copy the link</button>
      </> : <>
        <p className={`note state${used ? ' on' : ''}`} role="status"><i />{lost ? 'The server does not answer. It is tried again.' : used ? `${who ?? 'Your AI'} used it ${ago(used)}.` : 'Waiting for your AI.'}</p>
        {full && <p className="note care">There is no room for what came. Delete something on the page "Photos and maps of your place", then open this again.</p>}
        <Copy key={`${link} ${fresh}`} text={link} label="The link for your AI" done={fresh} />
        <div className="choice" role="radiogroup" aria-label="Your AI">{(Object.keys(NAMES) as Which[]).map((w) => <label key={w}><input type="radio" name="ai" checked={to === w} onChange={() => { setTo(w); show(how.current, 'nearest') }} /><span>{NAMES[w]}</span></label>)}</div>
        <div className="hows" ref={how}>
        {!SAFE && (to === 'claude' || to === 'chatgpt') && <p className="note care">{HERE ? `${NAMES[to]} cannot reach this computer from outside. It works when the game is online with https. Until then take Claude Code on this computer.` : `${NAMES[to]} needs an address with https that everybody can reach. This page does not have one.`}</p>}
        <How to={to} link={link} renewed={renewed} />
        <p className="note">Then say: <q>{game ? 'Show me what is in the game.' : 'Make me a red bicycle.'}</q></p>
        </div>
        {!game && <><ul className="note tells">{ASKS.map((a) => <li key={a}><q>{a}</q></li>)}</ul>
        <p className="note">While you stand on the ground, your AI is told where that is. So it knows what "here" means. On the Earth it is told nothing.</p></>}
        <p className="note">Keep the link to yourself. Who has it can put things into the world in your place, and take yours away.</p>
        <button type="button" className="forget" onBlur={() => setSure(false)} onClick={() => { if (sure) make(); else setSure(true) }}>{sure ? 'Tap again: the old link ends' : 'Make a new link'}</button>
      </>}
    </section>
  )
}
