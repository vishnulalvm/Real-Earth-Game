/** What the visitor's AI made has come: a line at the top says so, with a button that puts it on the ground. */
import { act, say, ui } from '../ui/store'
import { keeping } from './keeping'
import { ai, type Came } from './link'
import type { AssetShelf } from './shelf'

/** `where`: where the visitor stands and looks, for "here" in what they say to their AI. null: not on the ground. */
export function welcome(shelf: AssetShelf, show: () => Promise<unknown>, where: () => { lat: number; lon: number; heading: number } | null): void {
  /** Nobody is disturbed during a flight: it is said afterwards. */
  const news = new Map<string, Came>(); let offered: { ids: string[]; done: string; text: string } | null = null
  /** Who sees what an AI has put there. */
  const seen = (ids: string[]) => { const open = ids.filter((id) => ui.get().assets.find((a) => a.id === id)?.open).length; return open === ids.length ? 'Everybody who comes there sees it.' : open ? 'Some of them only you see.' : 'Only you see it.' }
  const standing = (ids: string[]) => ids.every((id) => ui.get().assets.find((a) => a.id === id)?.placed)
  function hint(): void {
    const s = ui.get(); if (!news.size || (s.mode !== 'earth' && s.mode !== 'ground')) return
    const all = [...news.values()], last = all.at(-1)!, more = all.length > 1, own = s.assets.find((a) => a.id === last.id), ids = all.map((c) => c.id), done = more ? `${all.length} things stand in the world now.` : `${last.name} stands in the world now.`; news.clear(); if (!own) return
    if (!more && own.placed) return say(`${last.name} is ${last.how === 'new' ? 'here' : 'changed'}.`, { stays: 5 })
    if (more && standing(ids)) return say(`${done} ${seen(ids)}`, { stays: 7 })
    const text = more ? `${all.length} new things are in your assets.` : `${last.name} is ${last.how === 'new' ? 'here' : 'better now'}.`
    offered = { ids, done, text }; say(text, { stays: 25, action: !more && s.mode === 'ground' ? { label: 'Put it here', run: () => act.asset(last.id) } : { label: 'Show', run: () => { say(null); ui.set({ panel: 'assets' }) } } })
  }
  // An AI often puts a thing into the world right after making it: then nobody needs the button any more.
  ui.on(() => { const s = ui.get(); if (offered && s.hint?.text !== offered.text) offered = null; if (offered && standing(offered.ids)) { const { done, ids } = offered; offered = null; say(`${done} ${seen(ids)}`, { stays: 7 }) } hint() })
  ai.start({
    shelf, where, wear: keeping.wear, changed: () => void keeping.changed(), tell(came) { void show().then(() => keeping.changed()).then(() => { for (const c of came) news.set(c.id, news.has(c.id) ? { ...c, how: news.get(c.id)!.how } : c); hint() }) },
    trouble: () => say('There is no room for more own things. Delete one on the page "Photos and maps of your place".', { stays: 9 }),
  })
}
