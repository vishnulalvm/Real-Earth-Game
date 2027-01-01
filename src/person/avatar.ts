/**
 * How a person looks: body, face, hair and clothes. One form for three: the page that draws it, the people who are near, and the server, which reads this very file when the visitor's AI makes an avatar (server/mcp/avatar.mjs).
 * So there is nothing in here that needs a browser, no import, and only types that Node can leave out by itself. The form is in contract.txt under AVATARS.
 */
export const SHAPES = ['man', 'woman', 'neutral'] as const, HAIR = ['short', 'buzz', 'side', 'curly', 'afro', 'long', 'bun', 'ponytail', 'braid', 'bald'] as const, BEARDS = ['none', 'stubble', 'moustache', 'short', 'full'] as const, GLASSES = ['none', 'round', 'square', 'sun'] as const
export const TOPS = ['tshirt', 'shirt', 'kurta', 'hoodie', 'jacket', 'vest', 'none', 'sari'] as const, SLEEVES = ['short', 'long', 'none'] as const, PATTERNS = ['plain', 'stripes', 'bands', 'checks', 'dots', 'border'] as const
export const BOTTOMS = ['trousers', 'shorts', 'skirt', 'long_skirt', 'mundu'] as const, SHOES = ['shoes', 'boots', 'sandals', 'barefoot'] as const, BAGS = ['backpack', 'none'] as const, HATS = ['none', 'cap', 'straw', 'turban', 'beanie', 'helmet'] as const
type Of<T extends readonly string[]> = T[number]

/** Every colour is "#rrggbb". */
export interface Look {
  /** `height`: metres. `build`: -1 thin, 0 as most are, 1 heavy. */
  body: { shape: Of<typeof SHAPES>; height: number; build: number }
  skin: string
  face: { eyes: string; beard: Of<typeof BEARDS>; glasses: Of<typeof GLASSES> }
  /** The brows and the beard have its colour too. */
  hair: { style: Of<typeof HAIR>; color: string }
  /** `sari`: a short blouse in `color`, and over it the long cloth in the colour of `bottom`, from the right hip over the left shoulder; it is meant for a long_skirt. `second`: the colour of the pattern, and of collar, buttons and hems. stripes go up and down, bands go around, border is one band at the edge. */
  top: { kind: Of<typeof TOPS>; color: string; second: string; pattern: Of<typeof PATTERNS>; sleeves: Of<typeof SLEEVES> }
  bottom: { kind: Of<typeof BOTTOMS>; color: string; second: string; pattern: Of<typeof PATTERNS> }
  shoes: { kind: Of<typeof SHOES>; color: string; sole: string }
  bag: { kind: Of<typeof BAGS>; color: string }
  hat: { kind: Of<typeof HATS>; color: string }
}
/** A look with what was built for it: a GLB with one node for each bone, see WORN. It stands like the figure at rest, in metres, for a body of 1.74 m. */
export interface Dressed { look: Look; worn: ArrayBuffer | null }

/** As everybody looks who chose nothing. */
export const PLAIN: Look = {
  body: { shape: 'man', height: 1.74, build: 0 }, skin: '#9a6a4b', face: { eyes: '#3a2416', beard: 'none', glasses: 'none' }, hair: { style: 'short', color: '#1d1613' },
  top: { kind: 'tshirt', color: '#6b7043', second: '#d8d2c0', pattern: 'plain', sleeves: 'short' }, bottom: { kind: 'trousers', color: '#2d323b', second: '#4a5160', pattern: 'plain' }, shoes: { kind: 'shoes', color: '#b9b2a4', sole: '#d9d5cb' }, bag: { kind: 'backpack', color: '#80462a' }, hat: { kind: 'none', color: '#3a3f4a' },
}
/** Where a part can be fastened, as an AI says it, and the joint of shape.ts that carries it. The names with a side have a twin: a mirrored part goes to the other one. */
export const WORN: Record<string, string> = {
  head: 'head', neck: 'neck', chest: 'chest', belly: 'spine', hips: 'hips',
  ...Object.fromEntries((['right', 'left'] as const).flatMap((s) => [['upper_arm', 'arm'], ['forearm', 'fore'], ['hand', 'hand'], ['thigh', 'thigh'], ['shin', 'shin'], ['foot', 'foot']].map(([say, bone]) => [`${s}_${say}`, `${bone}${s === 'right' ? 'R' : 'L'}`]))),
}

const KINDS: Record<string, Record<string, readonly string[]>> = { body: { shape: SHAPES }, face: { beard: BEARDS, glasses: GLASSES }, hair: { style: HAIR }, top: { kind: TOPS, pattern: PATTERNS, sleeves: SLEEVES }, bottom: { kind: BOTTOMS, pattern: PATTERNS }, shoes: { kind: SHOES }, bag: { kind: BAGS }, hat: { kind: HATS } }
const AMOUNTS: Record<string, [number, number]> = { height: [1.2, 2.1], build: [-1, 1] }
const show = (v: unknown): string => { const t = JSON.stringify(v) ?? 'nothing'; return t.length > 50 ? `${t.slice(0, 47)}...` : t }, isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
/**
 * A whole look out of what somebody wrote. What is missing comes from `base`. What is wrong comes from there too, and `wrong` hears a sentence about it: the server throws it back at the AI, and the page goes on.
 * `colour`: reads other words for a colour than "#rrggbb"; null: it is none.
 */
export function readLook(raw: unknown, { base = PLAIN, wrong = () => {}, colour = () => null }: { base?: Look; wrong?: (say: string) => void; colour?: (v: string) => string | null } = {}): Look {
  const out = structuredClone(base) as unknown as Record<string, string | Record<string, string | number>>; if (raw === undefined || raw === null) return out as unknown as Look; if (!isObject(raw)) { wrong('The look must be an object.'); return out as unknown as Look }
  const colours = (v: unknown, at: string): string | null => { if (typeof v === 'string') { const t = v.trim().toLowerCase(); if (/^#[\da-f]{6}$/.test(t)) return t; if (/^#[\da-f]{3}$/.test(t)) return t.replace(/[\da-f]/g, '$&$&'); const c = colour(t); if (c) return c } wrong(`"${at}" must be a colour such as "#8a4b2f". It is ${show(v)}.`); return null }
  for (const [k, v] of Object.entries(raw)) {
    if (v === undefined || v === null) continue; if (!Object.hasOwn(out, k)) { wrong(`"${k.slice(0, 30)}" is not known. There are ${Object.keys(PLAIN).join(', ')}.`); continue }
    const part = out[k]; if (typeof part === 'string') { const c = colours(v, k); if (c) out[k] = c; continue }
    if (!isObject(v)) { wrong(`"${k}" must be an object such as ${JSON.stringify(part)}. It is ${show(v)}.`); continue }
    for (const [word, value] of Object.entries(v)) {
      if (value === undefined || value === null) continue; const at = `${k}.${word.slice(0, 30)}`; if (!Object.hasOwn(part, word)) { wrong(`"${at}" is not known. "${k}" has ${Object.keys(part).join(', ')}.`); continue }
      const list = KINDS[k]?.[word], range = AMOUNTS[word]
      if (list) { if (typeof value === 'string' && list.includes(value)) part[word] = value; else wrong(`"${at}" must be one of ${list.join(', ')}. It is ${show(value)}.`) }
      else if (range) { if (typeof value === 'number' && value >= range[0] && value <= range[1]) part[word] = Math.round(value * 100) / 100; else wrong(`"${at}" must be a number from ${range[0]} to ${range[1]}. It is ${show(value)}.`) }
      else { const c = colours(value, at); if (c) part[word] = c }
    }
  }
  return out as unknown as Look
}
/** Only what is different from `base`, for a short message. */
export const shortLook = (l: Look, base: Look = PLAIN): Record<string, unknown> => Object.fromEntries(Object.entries(l).flatMap(([k, v]) => { const b = base[k as keyof Look] as unknown; if (!isObject(v)) return v === b ? [] : [[k, v]]; const d = Object.entries(v).filter(([w, x]) => x !== (b as Record<string, unknown>)[w]); return d.length ? [[k, Object.fromEntries(d)]] : [] }))

/** Looks that are ready, for who has no AI. Their code is "r-" and the name. */
export const READY: { code: string; name: string; look: Look }[] = ([
  ['plain', 'Traveller', {}],
  ['farmer', 'Farmer', { face: { beard: 'moustache' }, top: { kind: 'shirt', color: '#dcd6c6', second: '#a79f8b' }, bottom: { kind: 'mundu', color: '#ece7da', second: '#2f6b4f', pattern: 'border' }, shoes: { kind: 'sandals', color: '#5a3a25', sole: '#3a271a' }, bag: { kind: 'none' }, hat: { kind: 'straw', color: '#c9a862' } }],
  ['student', 'Student', { body: { shape: 'woman', height: 1.62, build: -0.2 }, skin: '#a87551', hair: { style: 'ponytail', color: '#17110e' }, top: { kind: 'hoodie', color: '#c75b4a', second: '#f0e6da' }, bottom: { color: '#3c5a86', second: '#2c4568' }, shoes: { color: '#e8e4dc', sole: '#ffffff' }, bag: { color: '#2f4858' } }],
  ['kurta', 'Festival', { body: { shape: 'woman', height: 1.64, build: 0 }, skin: '#8f5f41', hair: { style: 'braid', color: '#15100d' }, top: { kind: 'kurta', color: '#8c1f4b', second: '#d9a83c', pattern: 'border', sleeves: 'long' }, bottom: { kind: 'long_skirt', color: '#d9a83c', second: '#8c1f4b', pattern: 'border' }, shoes: { kind: 'sandals', color: '#b98a3a', sole: '#6d4f22' }, bag: { kind: 'none' } }],
  ['hiker', 'Hiker', { skin: '#d8a888', hair: { style: 'side', color: '#6b4428' }, face: { beard: 'short', eyes: '#4f6f8a' }, top: { kind: 'jacket', color: '#2f6f8f', second: '#e0802b', sleeves: 'long' }, bottom: { color: '#5b5344', second: '#3f3a30' }, shoes: { kind: 'boots', color: '#5b3a22', sole: '#2a211b' }, bag: { color: '#c9622b' }, hat: { kind: 'beanie', color: '#31343c' } }],
  ['rider', 'Rider', { body: { build: 0.2 }, top: { kind: 'jacket', color: '#1e1f23', second: '#b3261e', sleeves: 'long' }, bottom: { color: '#23262d' }, shoes: { kind: 'boots', color: '#1b1b1d', sole: '#0f0f10' }, bag: { kind: 'none' }, hat: { kind: 'helmet', color: '#b3261e' } }],
  ['elder', 'Elder', { body: { height: 1.68, build: 0.35 }, hair: { style: 'short', color: '#c9c5be' }, face: { beard: 'full', glasses: 'round' }, top: { kind: 'kurta', color: '#e6dfcf', second: '#b9ad93', sleeves: 'long' }, bottom: { color: '#cfc6b2', second: '#b9ad93' }, shoes: { kind: 'sandals', color: '#4a3020', sole: '#33221a' }, bag: { kind: 'none' } }],
  ['runner', 'Runner', { body: { shape: 'woman', height: 1.7, build: -0.35 }, skin: '#5b3a28', hair: { style: 'bun', color: '#120e0c' }, top: { kind: 'vest', color: '#f2c318', second: '#1c2a56', sleeves: 'none' }, bottom: { kind: 'shorts', color: '#1c2a56', second: '#f2c318', pattern: 'border' }, shoes: { color: '#ee5a3a', sole: '#ffffff' }, bag: { kind: 'none' } }],
  ['sari', 'Sari', { body: { shape: 'woman', height: 1.63, build: 0.05 }, skin: '#8a5a3c', hair: { style: 'braid', color: '#14100d' }, top: { kind: 'sari', color: '#7d1a2c', second: '#d2a23a' }, bottom: { kind: 'long_skirt', color: '#1f7a4d', second: '#d2a23a', pattern: 'border' }, shoes: { kind: 'sandals', color: '#9a6c33', sole: '#5c4020' }, bag: { kind: 'none' } }],
] as [string, string, unknown][]).map(([code, name, look]) => ({ code: `r-${code}`, name, look: readLook(look) }))

/** What goes from page to page: a ready look, or an avatar on the server with its version. Nothing else. */
export const CODE = /^(?:r-[a-z]{2,12}|a-[\w-]{16}\.\d{1,6})$/
export const isCode = (v: unknown): v is string => typeof v === 'string' && CODE.test(v)
