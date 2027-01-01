/** "My avatar": how one looks. Eight that are ready, and those that one's AI made. */
import { READY, type Look } from '../person/avatar'
import { keeping, useKeeping } from '../assets/keeping'
import { ui, useUI } from './store'
import { Twice } from './things'

/** A small figure in the colours of a look. */
function Figure({ look: l }: { look: Look }) {
  const skirt = ['skirt', 'long_skirt', 'mundu'].includes(l.bottom.kind), long = l.bottom.kind !== 'shorts' && l.bottom.kind !== 'skirt', bare = l.top.sleeves !== 'long', hat = l.hat.kind !== 'none', hair = l.hair.style !== 'bald'
  return (
    <svg viewBox="0 0 46 64" aria-hidden="true">
      {(l.hair.style === 'long' || l.hair.style === 'braid') && <rect x="16" y="8" width="14" height="17" rx="5" fill={l.hair.color} />}{l.hair.style === 'ponytail' && <path d="M29 9q5 3 3 12l-3-3z" fill={l.hair.color} />}{l.hair.style === 'bun' && <circle cx="23" cy="4.500" r="3.400" fill={l.hair.color} />}
      <path d="M18.500 58V40M27.500 58V40" stroke={long ? l.bottom.color : l.skin} strokeWidth="6" strokeLinecap="round" /><path d={skirt ? `M16 35h14l${long ? '3 21h-20' : '2 11h-18'}z` : 'M15.500 35h15v8h-15z'} fill={l.bottom.color} />{l.bottom.pattern === 'border' && skirt && <path d={long ? 'M13.500 53h19l.4 3h-19.800z' : 'M14.200 44h17.600l.3 2h-18.200z'} fill={l.bottom.second} />}
      <path d="M14 20.500 10 36M32 20.500 36 36" stroke={bare ? l.skin : l.top.color} strokeWidth="4.600" strokeLinecap="round" />{l.top.kind !== 'none' && bare && l.top.sleeves !== 'none' && <path d="M14 20.500l-1.700 6.500M32 20.500l1.700 6.500" stroke={l.top.color} strokeWidth="5.400" strokeLinecap="round" />}
      <path d={l.top.kind === 'kurta' ? 'M14.500 17.500h17l1 27h-19z' : 'M14.500 17.500h17V37h-17z'} fill={l.top.kind === 'none' ? l.skin : l.top.color} stroke={l.top.kind === 'none' ? l.skin : l.top.color} strokeWidth="2" strokeLinejoin="round" />{l.top.pattern === 'stripes' && <path d="M19 17v20M23 17v20M27 17v20" stroke={l.top.second} strokeWidth="1.400" />}{(l.top.pattern === 'border' || l.top.kind === 'jacket' || l.top.kind === 'shirt') && <path d="M23 17v19" stroke={l.top.second} strokeWidth="1.300" />}
      <circle cx="23" cy="10" r="6.200" fill={l.skin} />{l.face.beard !== 'none' && l.face.beard !== 'stubble' && <path d={l.face.beard === 'moustache' ? 'M20 12.600h6v1.300h-6z' : 'M17.300 11.500a5.900 6 0 0 0 11.400 0q-5.700 2.600-11.400 0z'} fill={l.hair.color} />}{hair && !hat && <path d="M16.500 10a6.500 6.500 0 0 1 13 0q-2-3.600-6.500-3.600T16.500 10z" fill={l.hair.color} />}{hat && <path d={l.hat.kind === 'straw' ? 'M12 8.500h22l-5-1.200q-.8-4.800-6-4.800t-6 4.800z' : 'M16.300 9a6.700 6.900 0 0 1 13.400 0z'} fill={l.hat.color} />}
      <path d="M15.500 60h5.500M25 60h5.500" stroke={l.shoes.kind === 'barefoot' ? l.skin : l.shoes.color} strokeWidth="4" strokeLinecap="round" />
    </svg>
  )
}
export function Avatars() {
  const look = useUI((s) => s.look), { avatars } = useKeeping(), wear = (code: string) => ui.set({ look: code }), mine = avatars.find((a) => a.code === look)
  return (
    <>
      <p className="note">Others see you like this too.</p>
      {avatars.length > 0 && <div className="figures" role="group" aria-label="Made by your AI">{avatars.map((a) => <button type="button" key={a.code} aria-pressed={look === a.code} aria-label={a.name} onClick={() => wear(a.code)}>{a.small ? <img src={a.small} alt="" /> : <Figure look={READY[0].look} />}<span>{a.name}</span></button>)}</div>}
      <div className="figures" role="group" aria-label="Ready to wear">{READY.map((r) => <button type="button" key={r.code} aria-pressed={look === r.code} aria-label={r.name} onClick={() => wear(r.code)}><Figure look={r.look} /><span>{r.name}</span></button>)}</div>
      {mine && <Twice label={`Delete "${mine.name}"`} sure="Tap again: it is gone for good" onClick={() => void keeping.dropAvatar(mine.code)} />}
      <p className="note">Your AI can make you any other: clothes, hair, a crown, your team shirt. Open <button type="button" className="inline" onClick={() => ui.set({ panel: 'assets' })}>My assets</button> to connect it, then say: <q>Make me an avatar with a blue kurta.</q></p>
    </>
  )
}
