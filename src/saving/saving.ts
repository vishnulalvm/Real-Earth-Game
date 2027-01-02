/** Places, the last place and three farms, kept in this browser only. Nothing here ever throws into the page: what went wrong is in `trouble()`, as a sentence for the visitor. */
import { checkFarm, checkLast, checkPlace, coarse, isSlot, readFarm, readHunt, readLast, readPlace, samePlace, VERSION, type Farm, type KeptPlace, type LastPlace } from './checks'
import { browserShelf, memoryShelf, type Shelf } from './shelf'
import { add, NONE, type Deed, type Trophies } from './trophies'
export type { Farm, KeptPlace, LastPlace }

export type FarmSlot = { slot: 1 | 2 | 3; empty: true; /** Something is there, but it cannot be read. */ trouble?: string } | (Farm & { empty: false })
export interface Saves {
  /** The newest first. */
  places: () => Promise<KeptPlace[]>
  /** The same spot again takes the place of the old one. null: it was not kept, see trouble(). */
  keepPlace: (p: { name: string; lat: number; lon: number; picture?: Blob }) => Promise<KeptPlace | null>
  forgetPlace: (id: string) => Promise<boolean>
  last: () => Promise<LastPlace | null>
  /** Only to about 1 km, unless the visitor saved this place: the exact place is not kept after a visit. */
  setLast: (p: { name: string; lat: number; lon: number }) => Promise<boolean>
  /** What was hunted so far, with what happened now. Two open pages both count. null: it could not be read or written. */
  hunt: (deeds?: readonly Deed[]) => Promise<Trophies | null>
  /** Always three, in order. */
  farms: () => Promise<FarmSlot[]>
  /** A farm of a newer version of the page is not written over, unless `over` is true. */
  saveFarm: (slot: 1 | 2 | 3, farm: { day: number; money: number; picture?: Blob; data: unknown }, over?: boolean) => Promise<boolean>
  /** Also the settings, for "everything" means everything. */
  forgetEverything: () => Promise<boolean>
  /** What the last call has to say to the visitor, or null when all is well. */
  trouble: () => string | null
  /** false: it is kept only until the page is closed. */
  lasting: () => Promise<boolean>
}
const SAY = {
  memory: 'This browser does not let the page save. Your places are kept only until you close it.', full: 'It could not be saved, because there is no room left on this computer.', write: 'It could not be saved. Please try again.', read: 'Your saved places could not be read. Please open the page again.',
  brokenPlace: 'One of your saved places is damaged and is not shown.', newerPlace: 'Some places were saved by a newer version of this page. Reload the page to see them.', brokenFarm: 'This farm is damaged and cannot be opened.', newerFarm: 'This farm was saved by a newer version of this page. Reload the page to open it.', wrongPlace: 'This place could not be saved, because it is not on the map.', wrongFarm: 'This farm could not be saved.',
}

/** `shelf` and `clock` are for the tests. */
export function openSaves({ shelf, clock = Date.now }: { shelf?: Shelf; clock?: () => number } = {}): Saves {
  let trouble: string | null = null, lasting = true
  const memory = () => { lasting = false; return memoryShelf() }
  const ready: Promise<Shelf> = shelf ? Promise.resolve(shelf) : typeof indexedDB === 'undefined' ? Promise.resolve(memory()) : browserShelf().catch(memory)
  /** Every call goes through here: one place where nothing gets out. */
  async function safely<T>(otherwise: T, sentence: string, work: (s: Shelf) => Promise<T>): Promise<T> {
    trouble = null
    try { return await work(await ready) } catch (x) { trouble = (x as { name?: string } | null)?.name === 'QuotaExceededError' ? SAY.full : sentence; return otherwise }
  }
  const readPlaces = async (s: Shelf) => { const good: KeptPlace[] = []; let say: string | null = null; for (const raw of await s.all('places')) { const r = readPlace(raw); if (r.ok) good.push(r.value); else say = r.why === 'newer' ? SAY.newerPlace : say ?? SAY.brokenPlace } return { good: good.sort((a, b) => b.at - a.at), say } }

  return {
    places: () => safely([] as KeptPlace[], SAY.read, async (s) => { const { good, say } = await readPlaces(s); trouble = say; return good }),
    keepPlace: (p) => safely(null as KeptPlace | null, SAY.write, async (s) => {
      const old = (await readPlaces(s)).good.find((o) => samePlace(o, p)), id = old?.id ?? `${clock().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
      const place = checkPlace({ ...p, id, at: clock(), picture: p.picture ?? old?.picture }); if (!place) { trouble = SAY.wrongPlace; return null }
      await s.put('places', id, { v: VERSION, ...place }); if (!lasting) trouble = SAY.memory; return place
    }),
    forgetPlace: (id) => safely(false, SAY.write, async (s) => { await s.remove('places', id); return true }),
    last: () => safely(null as LastPlace | null, SAY.read, async (s) => { const raw = await s.get('more', 'last'); if (raw === undefined) return null; const r = readLast(raw); return r.ok ? r.value : null }),
    setLast: (p) => safely(false, SAY.write, async (s) => {
      const kept = (await readPlaces(s)).good.some((o) => samePlace(o, p)), last = checkLast({ ...p, at: clock() }); if (!last) return false
      await s.put('more', 'last', { v: VERSION, ...last, ...(kept ? {} : { lat: coarse(last.lat), lon: coarse(last.lon) }) }); return true
    }),
    hunt: (deeds = []) => safely(null as Trophies | null, SAY.write, async (s) => { const raw = await s.get('more', 'hunt'), r = raw === undefined ? null : readHunt(raw); if (r && !r.ok && r.why === 'newer') return null; const now = deeds.reduce(add, r?.ok ? r.value : NONE); if (deeds.length) await s.put('more', 'hunt', { v: VERSION, ...now }); return now }),
    farms: () => safely(([1, 2, 3] as const).map((slot): FarmSlot => ({ slot, empty: true, trouble: SAY.read })), SAY.read, (s) => Promise.all(([1, 2, 3] as const).map(async (slot): Promise<FarmSlot> => {
      const raw = await s.get('farms', String(slot)); if (raw === undefined) return { slot, empty: true }
      const r = readFarm(raw); return r.ok && r.value.slot === slot ? { ...r.value, empty: false } : { slot, empty: true, trouble: !r.ok && r.why === 'newer' ? SAY.newerFarm : SAY.brokenFarm }
    }))),
    saveFarm: (slot, farm, over = false) => safely(false, SAY.write, async (s) => {
      const good = isSlot(slot) && checkFarm({ ...farm, slot, at: clock() }); if (!good) { trouble = SAY.wrongFarm; return false }
      if (!over) { const r = readFarm(await s.get('farms', String(slot))); if (!r.ok && r.why === 'newer') { trouble = SAY.newerFarm; return false } }
      await s.put('farms', String(slot), { v: VERSION, ...good }); if (!lasting) trouble = SAY.memory; return true
    }),
    forgetEverything: () => safely(false, SAY.write, async (s) => { await s.clear(); try { localStorage.removeItem('settings') } catch { /* there is none */ } return true }),
    trouble: () => trouble,
    lasting: async () => { await ready; return lasting },
  }
}
