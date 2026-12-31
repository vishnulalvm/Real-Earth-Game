/** Names of countries and large towns. They fade in when one comes near, a few at a time, and never lie over each other. Real text of the page, so it is crisp on every screen. */
import { onScreen, type Lens, type View } from './view'
interface Name { text: string; lat: number; lon: number; rank: number; country: boolean; wide: number; el: HTMLSpanElement | null; on: boolean; x: number; y: number }
const MOST = 14
export interface Names { update(view: View, lens: Lens, w: number, h: number, show: boolean, dt: number): void; dispose(): void }
export function createNames(dom: HTMLElement): Names {
  const layer = document.createElement('div'); layer.setAttribute('aria-hidden', 'true')
  layer.style.cssText = 'position:absolute;inset:0;overflow:hidden;pointer-events:none;color:#fff;text-shadow:0 0 3px rgba(0,10,30,.75),0 1px 2px rgba(0,10,30,.6);white-space:nowrap;font-weight:500'
  if (!layer.style.fontFamily && dom.parentElement) layer.style.fontFamily = 'inherit'
  dom.insertAdjacentElement('afterend', layer)
  let names: Name[] = [], asked = false, over = false, wait = 0, shown: Name[] = []
  async function load() {
    asked = true
    try {
      const all = await (await fetch(`${import.meta.env.BASE_URL}earth/names.json`)).json() as { countries: [string, number, number, number][]; towns: [string, number, number, number][] }
      const pen = document.createElement('canvas').getContext('2d')!; if (over) return
      const family = getComputedStyle(layer).fontFamily || 'sans-serif', make = (country: boolean) => ([text, lat, lon, rank]: [string, number, number, number]): Name => { pen.font = country ? `500 14px ${family}` : `500 12px ${family}`; return { text, lat, lon, rank, country, wide: pen.measureText(text).width * (country ? 1.08 : 1) + 10, el: null, on: false, x: 0, y: 0 } }
      names = [...all.countries.map(make(true)), ...all.towns.map(make(false))]
    } catch { /* without names the Earth is still whole */ }
  }
  const place = (n: Name, v: View, lens: Lens, w: number, h: number) => { const s = onScreen(v, lens, n); n.x = (s.x * 0.5 + 0.5) * w; n.y = (0.5 - s.y * 0.5) * h; return s.front && Math.abs(s.x) < 0.97 && Math.abs(s.y) < 0.94 }
  const start = (n: Name) => { const e = document.createElement('span'); e.textContent = n.text; e.style.cssText = `position:absolute;left:0;top:0;opacity:0;transition:opacity .35s ease-out;will-change:transform,opacity;font-size:${n.country ? 14 : 12}px;line-height:16px;${n.country ? 'letter-spacing:.06em' : ''}`; layer.append(e); n.el = e; void e.offsetWidth; e.style.opacity = n.country ? '.95' : '.88'; n.on = true }
  const end = (n: Name) => { const e = n.el; n.on = false; n.el = null; if (e) { e.style.opacity = '0'; setTimeout(() => e.remove(), 400) } }
  return {
    update(v, lens, w, h, show, dt) {
      const km = v.height * 6371
      if (show && km < 9000 && !asked) void load()
      if ((wait -= dt) <= 0) {
        wait = 0.18; const boxes: Name[] = [], kept: Name[] = []
        if (show && km < 7500) {
          // The lower one is, the smaller the towns that are named. From close by the names of countries go.
          const land = km > 5000 ? 2 : km > 3000 ? 3 : km > 1500 ? 4 : 6, town = km > 3200 ? -1 : km > 2200 ? 0 : km > 1300 ? 2 : km > 800 ? 4 : km > 400 ? 6 : 8
          const want = names.filter((n) => (n.country ? n.rank <= land && km > 900 : n.rank <= town) && place(n, v, lens, w, h))
          want.sort((a, b) => Number(b.on) - Number(a.on) || Number(b.country) - Number(a.country) || a.rank - b.rank)
          for (const n of want) { if (kept.length >= MOST) break; if (boxes.some((b) => Math.abs(b.x - n.x) < (b.wide + n.wide) / 2 + 14 && Math.abs(b.y - n.y) < 30)) continue; boxes.push(n); kept.push(n) }
        }
        const keep = new Set(kept); for (const n of shown) if (!keep.has(n)) end(n); for (const n of kept) if (!n.on) start(n); shown = kept
      }
      for (const n of shown) { place(n, v, lens, w, h); n.el!.style.transform = `translate(${n.x.toFixed(1)}px,${n.y.toFixed(1)}px) translate(-50%,-50%)` }
    },
    dispose() { over = true; layer.remove(); names = []; shown = [] },
  }
}
