/** The voices of animals, without any sound: what each one says, and which voice belongs to an animal that somebody made. So it can be tested in a moment. */
import { part01 } from './plan'

/** One piece of a call: hertz at its beginning, in its middle and at its end. `breath`: 0 is a clear tone, 1 only air. */
export interface Cry { at: number; length: number; from: number; mid: number; to: number; loud: number; breath: number }
export type Who = 'cow' | 'zebu' | 'buffalo' | 'goat' | 'sheep' | 'dog' | 'cat' | 'elephant' | 'camel' | 'ibex' | 'deer' | 'sika' | 'springbok' | 'zebra' | 'horse' | 'capybara' | 'reindeer' | 'llama'
  | 'lion' | 'dino' | 'wolf' | 'monkey' | 'pig' | 'hen' | 'rooster' | 'crow' | 'duck' | 'peacock' | 'parrot' | 'owl' | 'eagle' | 'bird' | 'frog' | 'snake' | 'mouse' | 'robot' | 'bee' | 'tiger' | 'lioness' | 'leopard' | 'bear' | 'boar'
export interface Voice {
  say: (r: () => number) => Cry[]
  /** What the throat and the mouth let through best, in hertz. */ throat: [number, number, number]
  /** It trembles: so often in a second, and by such a share of its height. */ shakes?: [number, number]
  /** Clear like a whistle, and not rough like a throat. */ clear?: boolean
  /** All voices are made equally loud by this, and then as loud as they should be five metres away. Measured with trial/sound.html#check. */ loud?: number
  /** The height of the animal that sounds like this, metres. A larger one is deeper. */ tall: number
  /** Metres after which half of it is left, and seconds between two calls of one animal. */ reach: number; every: number
  /** How often by night, against the day. */ night: number
  /** What it says just as often, more quietly. */ or?: Voice
}
const cry = (at: number, length: number, from: number, mid: number, to: number, loud = 1, breath = 0.08): Cry => ({ at, length, from, mid, to, loud, breath })
/** Some times the same, with a pause between, each a little different. */
const times = (r: () => number, least: number, most: number, pause: number, one: (at: number, i: number) => Cry): Cry[] => { let t = 0; return Array.from({ length: least + Math.floor(r() * (most - least + 1)) }, (_, i) => { const c = one(t, i); t += c.length + pause * (0.75 + 0.5 * r()); return c }) }

const VOICES: Record<Who, Voice> = {
  cow: { say: (r) => { const f = 104 + r() * 22; return [cry(0, 1.1 + 0.8 * r(), f * 0.8, f * 1.3, f * 0.92, 1, 0.07)] }, throat: [430, 930, 2300], loud: 0.32, tall: 1.35, reach: 15, every: 55, night: 0.2 },
  zebu: { say: (r) => { const f = 128 + r() * 30; return [cry(0, 0.8 + 0.8 * r(), f * 0.78, f * 1.25, f * 0.88, 1, 0.09)] }, throat: [480, 1040, 2400], loud: 0.31, tall: 1.2, reach: 14, every: 55, night: 0.2 },
  buffalo: { say: (r) => { const f = 84 + r() * 16; return [cry(0, 0.7 + 0.7 * r(), f * 0.9, f * 1.18, f * 0.84, 1, 0.24)] }, throat: [340, 780, 1900], shakes: [22, 0.03], loud: 0.47, tall: 1.32, reach: 13, every: 60, night: 0.2 },
  goat: { say: (r) => { const f = 215 + r() * 60; return times(r, 1, 2, 0.35, (at) => cry(at, 0.45 + 0.35 * r(), f * 0.94, f * 1.1, f * 0.86, 1, 0.12)) }, throat: [760, 1640, 2750], shakes: [9.5, 0.05], loud: 0.24, tall: 0.68, reach: 11, every: 34, night: 0.15 },
  sheep: { say: (r) => { const f = 150 + r() * 45; return [cry(0, 0.6 + 0.5 * r(), f * 0.95, f * 1.06, f * 0.88, 1, 0.13)] }, throat: [610, 1480, 2600], shakes: [7.5, 0.055], loud: 0.31, tall: 0.72, reach: 11, every: 34, night: 0.15 },
  dog: { say: (r) => { const f = 380 + r() * 150; return times(r, 1, 4, 0.22, (at) => cry(at, 0.11 + 0.04 * r(), f * 0.85, f * 1.5, f * 0.7, 0.8 + 0.2 * r(), 0.3)) }, throat: [760, 1500, 2700], loud: 0.35, tall: 0.52, reach: 16, every: 50, night: 0.9 },
  cat: { say: (r) => { const f = 440 + r() * 130; return [cry(0, 0.45 + 0.35 * r(), f * 0.9, f * 1.35, f * 0.92, 0.7, 0.05)] }, throat: [930, 1750, 3200], loud: 0.24, tall: 0.27, reach: 7, every: 55, night: 0.6 },
  elephant: { say: (r) => [cry(0, 0.8 + 0.6 * r(), 310, 560, 440, 1, 0.3)], throat: [780, 1450, 2600], shakes: [28, 0.05], loud: 0.51, tall: 2.9, reach: 32, every: 60, night: 0.4, or: { say: (r) => [cry(0, 1.8 + 1.4 * r(), 46, 58, 43, 1, 0.2)], throat: [190, 430, 900], shakes: [17, 0.06], loud: 0.51, tall: 2.9, reach: 16, every: 60, night: 0.4 } },
  camel: { say: (r) => [cry(0, 1.3 + 1.1 * r(), 92, 138, 82, 1, 0.3)], throat: [460, 1000, 2100], shakes: [16, 0.09], loud: 0.33, tall: 1.9, reach: 15, every: 60, night: 0.2 },
  ibex: { say: (r) => { const f = 165 + r() * 30; return [cry(0, 0.35 + 0.25 * r(), f * 0.95, f * 1.12, f * 0.85, 0.8, 0.3)] }, throat: [650, 1500, 2600], shakes: [12, 0.04], loud: 0.3, tall: 0.85, reach: 12, every: 90, night: 0.2 },
  deer: { say: (r) => times(r, 1, 2, 0.7, (at) => cry(at, 0.19, 300, 430, 240, 1, 0.36)), throat: [820, 1600, 2700], loud: 0.24, tall: 0.95, reach: 16, every: 100, night: 0.5 },
  sika: { say: (r) => { const f = 690 + r() * 120; return [cry(0, 0.9 + 0.6 * r(), f * 0.8, f * 1.75, f * 0.75, 0.7, 0.1)] }, throat: [1250, 2400, 3500], clear: true, loud: 0.14, tall: 0.85, reach: 18, every: 80, night: 0.4 },
  springbok: { say: (r) => times(r, 1, 3, 0.25, (at) => cry(at, 0.16, 150, 185, 115, 0.8, 0.65)), throat: [620, 1400, 2500], loud: 0.31, tall: 0.78, reach: 11, every: 80, night: 0.3 },
  zebra: { say: (r) => { const n = 3 + Math.floor(3 * r()); return Array.from({ length: n * 2 }, (_, i) => (i % 2 ? cry((i - 1) * 0.19 + 0.2, 0.13, 330, 300, 270, 0.4, 0.7) : cry(i * 0.19, 0.15, 560, 860, 480, 0.9 - 0.05 * i, 0.25))) }, throat: [900, 1800, 2900], loud: 0.19, tall: 1.3, reach: 18, every: 80, night: 0.5 },
  horse: { say: (r) => { const f = 620 + r() * 120; return [cry(0, 1.2 + 0.6 * r(), f * 1.1, f * 1.75, f * 0.5, 0.9, 0.12)] }, throat: [1050, 2050, 3200], shakes: [11.5, 0.085], loud: 0.11, tall: 1.5, reach: 20, every: 75, night: 0.3, or: { say: (r) => [cry(0, 0.45 + 0.25 * r(), 62, 74, 48, 0.8, 0.9)], throat: [420, 1100, 2400], shakes: [23, 0.3], loud: 0.25, tall: 1.5, reach: 9, every: 75, night: 0.3 } },
  capybara: { say: (r) => times(r, 2, 6, 0.09, (at) => cry(at, 0.07, 880, 1220, 1040, 0.5, 0.05)), throat: [1300, 2500, 3600], clear: true, loud: 0.14, tall: 0.52, reach: 8, every: 50, night: 0.4 },
  reindeer: { say: (r) => times(r, 2, 5, 0.22, (at) => cry(at, 0.15, 74, 88, 62, 0.9, 0.45)), throat: [420, 980, 2000], loud: 0.32, tall: 1.05, reach: 11, every: 70, night: 0.3 },
  llama: { say: (r) => { const f = 185 + r() * 35; return [cry(0, 0.7 + 0.5 * r(), f, f * 1.35, f * 1.12, 0.6, 0.03)] }, throat: [310, 820, 1800], loud: 0.28, tall: 1.1, reach: 8, every: 45, night: 0.2 },

  // Only among those that somebody made.
  lion: { say: (r) => { const f = 92 + r() * 20; return [cry(0, 1 + 0.5 * r(), f * 0.9, f * 1.5, f * 0.8, 1, 0.45), ...[0, 1].map((i) => cry(1.75 + i * 0.62, 0.38, f * 0.9, f * 1.15, f * 0.75, 0.6 - 0.18 * i, 0.5))] }, throat: [480, 1050, 2200], shakes: [27, 0.1], loud: 0.58, tall: 1, reach: 30, every: 60, night: 1.2, or: { say: (r) => [cry(0, 0.9 + 0.7 * r(), 52, 62, 46, 0.7, 0.5)], throat: [300, 720, 1600], shakes: [24, 0.14], loud: 0.55, tall: 1, reach: 10, every: 60, night: 1 } },
  dino: { say: (r) => { const f = 74 + r() * 18; return [cry(0, 1.5 + 0.9 * r(), f * 0.95, f * 2.05, f * 0.7, 1, 0.52)] }, throat: [400, 920, 1950], shakes: [31, 0.13], loud: 0.75, tall: 3, reach: 42, every: 45, night: 0.5, or: { say: (r) => [cry(0, 1.3 + 0.9 * r(), 40, 50, 35, 0.8, 0.45)], throat: [230, 560, 1300], shakes: [19, 0.16], loud: 0.67, tall: 3, reach: 20, every: 45, night: 0.4 } },
  wolf: { say: (r) => { const f = 330 + r() * 50; return [cry(0, 2 + 1.2 * r(), f * 0.85, f * 1.75, f * 1.15, 0.8, 0.05)] }, throat: [640, 1300, 2500], clear: true, loud: 0.18, tall: 0.75, reach: 45, every: 80, night: 2.5 },
  // The large cats of the map, the bear and the boar. Their roar is that of the lion, each in its own way.
  tiger: { say: (r) => { const f = 84 + r() * 18; return [cry(0, 0.8 + 0.4 * r(), f * 0.85, f * 1.75, f * 0.75, 1, 0.42)] }, throat: [440, 980, 2100], shakes: [25, 0.09], loud: 0.56, tall: 1, reach: 30, every: 70, night: 1.6, or: { say: (r) => [cry(0, 1 + 0.7 * r(), 54, 66, 47, 0.7, 0.5)], throat: [300, 720, 1600], shakes: [25, 0.15], loud: 0.55, tall: 1, reach: 11, every: 70, night: 1.4 } },
  lioness: { say: (r) => { const f = 108 + r() * 22; return [cry(0, 0.8 + 0.4 * r(), f * 0.9, f * 1.4, f * 0.8, 0.9, 0.46)] }, throat: [520, 1120, 2300], shakes: [28, 0.11], loud: 0.57, tall: 0.95, reach: 24, every: 70, night: 1.2 },
  leopard: { say: (r) => times(r, 3, 6, 0.16, (at) => cry(at, 0.2, 96, 118, 82, 0.8, 0.62)), throat: [560, 1240, 2500], shakes: [33, 0.16], loud: 0.5, tall: 0.66, reach: 18, every: 80, night: 1.8 },
  bear: { say: (r) => { const f = 72 + r() * 16; return [cry(0, 0.9 + 0.6 * r(), f * 0.95, f * 1.45, f * 0.78, 1, 0.5)] }, throat: [380, 860, 1850], shakes: [22, 0.12], loud: 0.58, tall: 1.02, reach: 24, every: 75, night: 0.6, or: { say: (r) => times(r, 1, 3, 0.3, (at) => cry(at, 0.3, 58, 66, 50, 0.6, 0.8)), throat: [320, 780, 1700], loud: 0.5, tall: 1.02, reach: 9, every: 75, night: 0.5 } },
  boar: { say: (r) => times(r, 2, 5, 0.18, (at) => cry(at, 0.16 + 0.1 * r(), 76, 112, 66, 0.9, 0.6)), throat: [470, 1120, 2150], shakes: [34, 0.2], loud: 0.43, tall: 0.82, reach: 11, every: 40, night: 0.8 },
  monkey: { say: (r) => times(r, 3, 7, 0.1, (at, i) => cry(at, 0.13, 300 + i * 26, 430 + i * 34, 330 + i * 20, 0.6 + 0.05 * i, 0.2)), throat: [820, 1700, 2900], loud: 0.29, tall: 0.55, reach: 18, every: 40, night: 0.1 },
  pig: { say: (r) => times(r, 2, 5, 0.16, (at) => cry(at, 0.14 + 0.08 * r(), 88, 128, 78, 0.9, 0.55)), throat: [520, 1250, 2300], shakes: [38, 0.2], loud: 0.42, tall: 0.7, reach: 10, every: 30, night: 0.2 },
  hen: { say: (r) => { const all = times(r, 3, 6, 0.16, (at) => cry(at, 0.07, 480, 720, 430, 0.6, 0.14)), end = all.at(-1)!; return r() < 0.4 ? [...all, cry(end.at + 0.25, 0.3, 560, 980, 760, 0.9, 0.14)] : all }, throat: [950, 1900, 3000], loud: 0.26, tall: 0.3, reach: 9, every: 22, night: 0.02 },
  rooster: { say: (r) => { const f = 0.94 + r() * 0.12; return [cry(0, 0.17, 540 * f, 700 * f, 640 * f, 0.7, 0.12), cry(0.23, 0.13, 680 * f, 780 * f, 720 * f, 0.8, 0.12), cry(0.42, 0.26, 740 * f, 930 * f, 860 * f, 1, 0.14), cry(0.72, 0.85, 860 * f, 960 * f, 500 * f, 0.9, 0.16)] }, throat: [1020, 2080, 3200], loud: 0.15, tall: 0.4, reach: 34, every: 45, night: 0.15 },
  crow: { say: (r) => times(r, 1, 4, 0.22, (at) => cry(at, 0.26 + 0.08 * r(), 430, 490, 390, 0.9, 0.42)), throat: [1280, 2050, 2950], shakes: [54, 0.13], loud: 0.27, tall: 0.3, reach: 24, every: 30, night: 0.02 },
  duck: { say: (r) => times(r, 2, 6, 0.1, (at, i) => cry(at, 0.14, 262, 300, 222, 1 - 0.1 * i, 0.22)), throat: [1050, 2150, 3000], loud: 0.25, tall: 0.3, reach: 14, every: 30, night: 0.1 },
  peacock: { say: (r) => times(r, 1, 3, 0.35, (at) => cry(at, 0.62, 520, 960, 690, 0.9, 0.1)), throat: [1080, 2000, 3100], loud: 0.13, tall: 0.7, reach: 36, every: 55, night: 0.1 },
  parrot: { say: (r) => times(r, 1, 4, 0.14, (at) => cry(at, 0.17, 1050, 1620, 940, 0.6, 0.3)), throat: [1700, 2800, 3900], shakes: [58, 0.09], loud: 0.18, tall: 0.25, reach: 14, every: 25, night: 0.02 },
  owl: { say: () => [cry(0, 0.34, 318, 342, 322, 0.7, 0.04), cry(0.62, 0.2, 322, 338, 322, 0.6, 0.04), cry(0.94, 0.55, 322, 346, 306, 0.8, 0.04)], throat: [350, 720, 1300], clear: true, loud: 0.19, tall: 0.35, reach: 30, every: 45, night: 6 },
  eagle: { say: (r) => times(r, 1, 3, 0.18, (at) => cry(at, 0.45 + 0.25 * r(), 2350, 2750, 1850, 0.5, 0.14)), throat: [2400, 3400, 4600], clear: true, loud: 0.13, tall: 0.6, reach: 34, every: 45, night: 0.02 },
  bird: { say: (r) => times(r, 2, 6, 0.06, (at) => { const f = 2500 + 1400 * r(); return cry(at, 0.05 + 0.07 * r(), f, f * (0.85 + 0.4 * r()), f * (0.8 + 0.3 * r()), 0.45, 0.02) }), throat: [2700, 3900, 5000], clear: true, loud: 0.11, tall: 0.15, reach: 13, every: 15, night: 0.03 },
  frog: { say: (r) => times(r, 2, 6, 0.16, (at) => cry(at, 0.13, 170, 225, 190, 0.7, 0.2)), throat: [850, 2100, 3100], shakes: [66, 0.28], loud: 0.28, tall: 0.1, reach: 12, every: 18, night: 3.5 },
  snake: { say: (r) => [cry(0, 0.7 + 0.8 * r(), 200, 220, 180, 0.5, 1)], throat: [3600, 5400, 7400], loud: 0.25, tall: 0.15, reach: 5, every: 30, night: 0.6 },
  mouse: { say: (r) => times(r, 2, 4, 0.09, (at) => cry(at, 0.06, 2150, 2900, 2450, 0.35, 0.05)), throat: [2600, 3900, 5200], clear: true, loud: 0.14, tall: 0.1, reach: 6, every: 30, night: 1 },
  robot: { say: (r) => times(r, 2, 5, 0.05, (at) => { const f = [440, 587, 740, 880, 1175][Math.floor(r() * 5)]!; return cry(at, 0.09, f, f * 1.01, f, 0.5, 0) }), throat: [900, 1800, 3000], clear: true, loud: 0.19, tall: 1, reach: 11, every: 25, night: 1 },
  bee: { say: (r) => [cry(0, 0.9 + 1.2 * r(), 196, 224, 186, 0.35, 0.1)], throat: [480, 1100, 2300], shakes: [13, 0.03], loud: 0.42, tall: 0.05, reach: 5, every: 9, night: 0.05 },
}
export const WHO = Object.keys(VOICES) as Who[]
export const voiceOf = (who: Who): Voice => VOICES[who]

/** What a name says of the voice. The first one counts, so what is more exact stands first. null: one hears nothing of it. */
const WORDS: [RegExp, Who | null][] = [
  [/butterfl|caterpillar|\bmoths?\b|fish(?!er)|seahorse|shark|whale|turtle|tortoise|snail|crab\b|octopus|squid|\bworm|spider(?! monkey)|scorpion|\bants?\b|lizard|gecko|giraffe/, null],
  [/dino|rex\b|saur|raptor|dragon(?!fly)|godzilla|monster|kraken|\btroll|mammoth|rhino|hippo|croc|alligator/, 'dino'], [/robot|drone|android|\bmech/, 'robot'],
  [/rooster|cockerel|\bcock\b/, 'rooster'], [/\bhens?\b|chicken|\bchicks?\b|turkey|quail/, 'hen'], [/peacock|peahen|peafowl/, 'peacock'], [/\bduck|\bgoose|\bgeese|\bswan/, 'duck'], [/\bcrows?\b|raven|magpie/, 'crow'], [/parrot|parakeet|macaw|cockatoo|budgie/, 'parrot'], [/\bowl/, 'owl'], [/eagle|\bhawk|falcon|\bkites?\b|vulture|condor|\b(sea)?gull/, 'eagle'],
  [/wolf|wolves|coyote|jackal/, 'wolf'], [/\bsea ?lion|\bseals?\b|walrus|pit ?bull|bulldog/, 'dog'], [/\blion|tiger|leopard|panther|jaguar|cheetah|\bpuma|\blynx|\bbears?\b|\bpanda|hyena/, 'lion'],
  [/monkey|\bapes?\b|gorilla|chimp|langur|macaque|baboon|lemur|orang-?utan/, 'monkey'], [/hedgehog|guinea pig|hamster|\bmouse|\bmice|\brats?\b|squirrel|rabbit|bunny|\bhares?\b|mongoose|ferret|\bbats?\b|weasel|\botter/, 'mouse'], [/\bpig|\bhogs?\b|\bboar/, 'pig'],
  [/elephant|tusker/, 'elephant'], [/zebra/, 'zebra'], [/buffalo|bison|\bgaur|\byaks?\b|wildebeest/, 'buffalo'], [/\bzebu/, 'zebu'], [/camel|dromedary/, 'camel'], [/llama|alpaca/, 'llama'], [/\bibex|chamois|\btahr/, 'ibex'], [/goat|\bkid\b/, 'goat'], [/sheep(?!dog)|\blamb|\bram\b/, 'sheep'], [/reindeer|caribou/, 'reindeer'], [/deer|\bstags?\b|\bmoose|\belks?\b/, 'deer'], [/antelope|gazelle|springbok|impala/, 'springbok'],
  [/horse|\bpony|\bponies|\bfoal|unicorn|donkey|\bmules?\b|pegasus/, 'horse'], [/capybara/, 'capybara'], [/\bcows?\b|cattle|\bbulls?\b|\box\b|\boxen|\bcal(f|ves)\b/, 'cow'], [/dog|\bpup(py|pies|s)?\b|hound|terrier|retriever|labrador|poodle|\bhusky|shepherd|\bcorgi|\bfox/, 'dog'], [/\bcats?\b|kitten|kitty/, 'cat'],
  [/\bfrog|\btoad/, 'frog'], [/snake|cobra|python|\bviper/, 'snake'], [/\bbees?\b|bumblebee|\bwasp|hornet|dragonfly|\bfly\b|beetle|mosquito/, 'bee'], [/bird|sparrow|pigeon|\bdove|finch|\brobin|kingfisher|\bmyna|swallow/, 'bird'],
]
/** What is known of an animal that somebody made. */
export interface Made { way: 'walks' | 'flies'; hunts: boolean; high: number }
/** Its voice, from its name, or else from what it is like. */
export function voiceFor(name: string, is: Made): Voice | null {
  const n = name.toLowerCase(), found = WORDS.find(([words]) => words.test(n)); if (found) return found[1] && VOICES[found[1]]
  return VOICES[is.way === 'flies' ? (is.high > 0.45 ? 'eagle' : 'bird') : is.high > 2.2 ? 'dino' : is.hunts ? 'lion' : is.high < 0.25 ? 'mouse' : 'deer']
}
/** How much higher or deeper one sounds than its kind, because of its size. */
export const size = (v: Voice, high: number): number => high > 0 ? Math.max(0.5, Math.min(1.9, (v.tall / high) ** 0.5)) : 1

/** One that may call. `near`: 0..1, how well it is heard. `runs`: something scared it. */
export interface Caller { key: string; voice: Voice; near: number; runs: boolean }
/** How often one of them calls, in a second. Never more than so many, however many there are. */
export const often = (c: Caller, night: number): number => c.near < 0.03 ? 0 : (1 / c.voice.every) * (1 + (c.voice.night - 1) * part01(night)) * (0.3 + 0.9 * Math.sqrt(c.near)) * (c.runs ? 6 : 1)
const MOST = 1 / 7
/** Who of them calls in the next `dt` seconds. Chance decides, so it never sounds like a clock. */
export function whoCalls<T extends Caller>(all: readonly T[], night: number, dt: number, random: () => number): T | null {
  let sum = 0; for (const c of all) sum += often(c, night); if (!(sum > 0) || random() >= Math.min(sum, MOST) * dt) return null
  let left = random() * sum; for (const c of all) { left -= often(c, night); if (left <= 0) return c } return all.at(-1) ?? null
}

/** What one hears from a village that is not far, by the time of the day: null is nobody just now. */
export function village(a: { night: number; morning?: number; warm: number; rain: number }, random: () => number): Who {
  const night = part01(a.night), day = 1 - night, w: [Who, number][] = [['rooster', 2.6 * part01(a.morning) + 0.25 * day], ['dog', 0.5 + 1.3 * night], ['crow', 1.5 * day * part01(a.warm)], ['zebu', 0.35 * day], ['goat', 0.3 * day]]
  let left = random() * w.reduce((s, [, n]) => s + n, 0); for (const [who, n] of w) { left -= n; if (left <= 0) return who } return 'dog'
}
