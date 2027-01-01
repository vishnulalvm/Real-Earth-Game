/** What the visitor's AI made has come: a line at the top says so, with a button that puts it on the ground. */
import { act, say, ui } from '../ui/store'
import { ai, type Came } from './link'
import type { AssetShelf } from './shelf'

export function welcome(shelf: AssetShelf, show: () => Promise<unknown>): void {
  /** Nobody is disturbed during a flight: it is said afterwards. */
  const news = new Map<string, Came>()
  function hint(): void {
    const s = ui.get(); if (!news.size || (s.mode !== 'earth' && s.mode !== 'ground')) return
    const all = [...news.values()], last = all.at(-1)!, more = all.length > 1, own = s.assets.find((a) => a.id === last.id); news.clear(); if (!own) return
    if (!more && own.placed) return say(`${last.name} is ${last.how === 'new' ? 'here' : 'changed'}.`, { stays: 5 })
    const text = more ? `${all.length} new things are in your assets.` : `${last.name} is ${last.how === 'new' ? 'here' : 'better now'}.`
    say(text, { stays: 25, action: !more && s.mode === 'ground' ? { label: 'Put it here', run: () => act.asset(last.id, true) } : { label: 'Show', run: () => { say(null); ui.set({ panel: 'assets' }) } } })
  }
  ui.on(hint)
  ai.start({
    shelf, tell(came) { void show().then(() => { for (const c of came) news.set(c.id, news.has(c.id) ? { ...c, how: news.get(c.id)!.how } : c); hint() }) },
    trouble: () => say('There is no room for more own things. Delete one on the page "Make a place better".', { stays: 9 }),
  })
}
