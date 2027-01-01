/** What kind of machine this is, and with what it begins. Asked once: it does not change during a visit. The one place where the start values of phones and tablets are decided. */
const asks = (q: string) => typeof matchMedia === 'function' && matchMedia(q).matches

/** A phone or a tablet: fingers are the first way to touch it. A laptop with a touch screen is not one. */
export const HANDHELD = asks('(pointer: coarse)')
/** A phone: the short side of its screen is small. */
export const PHONE = HANDHELD && Math.min(screen.width, screen.height) < 600

/** Amounts that stay the same during a visit. A handheld has little memory and a graphics card that gets hot, and its screen is small: what is left out there is hardly seen. */
export interface Amounts {
  /** Squares around the near ones, the fineness of the far pictures, packages kept in the browser (MB) and questions at the same time: see SETTINGS.land. */
  middle: number; farZoom: number; kept: number; asks: number
  /** Metres from the camera beyond which a near square is drawn in its plain form. Infinity: never. */
  plain: number
  /** Metres within which porches and sunshades are drawn. */
  porches: number
  /** Points along a side: the clouds over the land, the picture of the far plants. */
  heaps: [number, number]; plants: number
  /** Map tiles of the Earth that are kept, and how many points of the screen one point of them may fill. */
  tiles: number; tileDots: number
  /** How much wider the net of the person is. 1: as fine as it can be. */
  net: number
  /** Smaller pictures are read so many times for a slanting ground. */
  slant: number
}
const DESKTOP: Amounts = { middle: 4, farZoom: 11, kept: 150, asks: 8, plain: Infinity, porches: 260, heaps: [3072, 512], plants: 2048, tiles: 140, tileDots: 1.15, net: 1, slant: 8 }
/** `memory`: gigabytes, as the browser says it (never more than 8, and an iPhone says nothing). */
export function amountsFor(handheld: boolean, memory = 4): Amounts {
  if (!handheld) return DESKTOP
  const small = memory <= 3
  return { middle: 2, farZoom: 10, kept: small ? 40 : 60, asks: 6, plain: 300, porches: 110, heaps: small ? [1024, 192] : [1536, 256], plants: 1024, tiles: small ? 50 : 70, tileDots: 1.8, net: 1.7, slant: 4 }
}

/** One step of how finely a handheld draws. `dots`: millions of points of the picture. `level`: how much there is, 2 everything. `pace`: pictures a second. */
export interface Step { dots: number; level: 0 | 1 | 2; pace: 30 | 60 }
/** Each step costs more than the one before. 30 steady pictures come before many points, and 60 only when there is much to spare: a picture that stutters is worse than a slow one, and a phone that gets hot becomes slow. The Earth is drawn with three calls, so there 60 come sooner: one turns it with a finger. */
export const STEPS: Record<'earth' | 'ground', readonly Step[]> = {
  earth: [{ dots: 0.5, level: 0, pace: 30 }, { dots: 0.8, level: 0, pace: 30 }, { dots: 0.8, level: 0, pace: 60 }, { dots: 1.2, level: 1, pace: 60 }, { dots: 1.8, level: 2, pace: 60 }],
  ground: [
    { dots: 0.26, level: 0, pace: 30 }, { dots: 0.36, level: 0, pace: 30 }, { dots: 0.48, level: 0, pace: 30 }, { dots: 0.6, level: 1, pace: 30 }, { dots: 0.8, level: 1, pace: 30 }, { dots: 1.05, level: 1, pace: 30 },
    { dots: 1.05, level: 1, pace: 60 }, { dots: 1.4, level: 2, pace: 60 }, { dots: 1.8, level: 2, pace: 60 },
  ],
}
/** What the visitor can choose in the settings, as steps. */
export const CHOSEN = { earth: { low: 1, medium: 3, high: 4 }, ground: { low: 1, medium: 4, high: 7 } } as const

/** How strong a graphics card of a handheld is, from its name: 0 weak, 1 middle, 2 strong. Unknown ones count as middle: the page measures soon enough. */
export function cardPower(name: string): 0 | 1 | 2 {
  const adreno = /Adreno[^0-9]*(\d{3})/i.exec(name); if (adreno) { const n = +adreno[1]; return n >= 800 || (n >= 725 && n < 800) || n === 650 || n === 660 || n === 680 || n === 690 ? 2 : n >= 700 || n === 630 || n === 640 || n === 642 || n === 643 || n === 644 ? 1 : 0 }
  const mali = /Mali-([GT])(\d{2,3})/i.exec(name); if (mali) { const n = +mali[2]; return mali[1].toUpperCase() === 'T' || n < 57 ? 0 : n >= 710 || n === 76 || n === 77 || n === 78 ? 2 : n === 57 ? 0 : 1 }
  if (/Immortalis|Xclipse|Apple (GPU|A1[2-9]|M)/i.test(name)) return 2
  return /PowerVR|SwiftShader|llvmpipe/i.test(name) ? 0 : 1
}
export interface Machine { handheld: boolean; memory?: number; card: string }
export interface Start { earth: number; ground: number }
/** The steps with which a handheld begins. Null: a computer with a mouse, which begins with everything. */
export function startFor({ handheld, memory = 4, card }: Machine): Start | null {
  if (!handheld) return null
  // Strong ones begin with 30 pictures too: 60 have to be earned.
  const power = cardPower(card), less = memory <= 2 ? 1 : 0; return { earth: [1, 2, 4][power] - less, ground: [2, 3, 5][power] - less }
}

export const AMOUNTS = amountsFor(HANDHELD, typeof navigator === 'undefined' ? undefined : (navigator as { deviceMemory?: number }).deviceMemory)
