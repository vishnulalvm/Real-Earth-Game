/** Which birds there are, how they are built and behave, and where on Earth each of them really lives. Pure tables and calculation. Metres, and colours as the eye sees them. */

export interface Bird {
  /** Body: length, half width, half height, how steep it stands (radians), and how far it leans down to peck. */
  body: [long: number, wide: number, high: number, stands: number, dips: number]
  /** Leg from the ground to the belly, its thickness, half the space between the feet, length of a toe. */
  leg: [long: number, thick: number, apart: number, toe: number]; /** In flight the legs lie behind the tail. */ trails?: boolean; web?: boolean
  /** Neck: length, thickness at the head, how much it is bent like an S, how steep it stands. */
  neck: [long: number, thick: number, bent: number, stands: number]; /** In flight the head is drawn back to the shoulders. */ tucks?: boolean
  head: [half: number, longer: number]; beak: [long: number, thick: number, hook: number]
  /** Half of the width over the wings, depth of a wing, 0 round .. 1 pointed, how far the hand is swept back, fingers at the tips 0..1. */
  wing: [half: number, deep: number, pointed: number, swept: number, fingers: number]
  /** Length, half width at the end, 1 forked .. -1 like a wedge, how steep it stands, 0 flat .. 1 like a roof. */
  tail: [long: number, wide: number, fork: number, stands: number, roof: number]; /** The tail lies on the ground behind it. */ train?: boolean
  /** Height of the comb and of the flaps under the beak, in half heads. A negative comb is a small fan on a stalk. */
  comb?: [number, number]
  /** Marks that are drawn over the plain colours: see MARKS. */
  marks?: keyof typeof MARKS
  colours: { back: string; belly: string; neck?: string; head?: string; face?: string; beak: string; leg: string; wing?: string; /** The long feathers. */ flight?: string; tip?: string; under?: string; underFlight?: string; tail?: string; comb?: string; eye?: string }
  /** How many are together. */
  many: [number, number]
  /** Walking, running and flying, in metres a second, and strokes of the wings a second. */
  walks: number; flies: number; beats: number
  /** It goes up when a walking person comes nearer than this. */
  shy: number; /** It runs and does not fly. */ runs?: boolean; /** It may sit on the water. */ swims?: boolean; /** It may be over water. */ sea?: boolean; /** It is out on snow. */ snow?: boolean; /** It hops. */ hops?: boolean; /** How much lighter and darker one is than another. */ varied?: number
}
export const MARKS = { none: 0, pigeon: 1, myna: 2, sparrow: 3, peacock: 4, dots: 5, hen: 6, gull: 7, kite: 8, kea: 9, magpie: 10, duck: 11, rooster: 12, goose: 13 } as const

const CROW: Bird = { body: [0.27, 0.062, 0.066, 0.42, 0.75], leg: [0.085, 0.0048, 0.034, 0.045], neck: [0.085, 0.034, 0.1, 0.75], head: [0.031, 1.25], beak: [0.056, 0.011, 0.22], wing: [0.47, 0.19, 0.2, 0.3, 0.8], tail: [0.17, 0.075, -0.15, -0.05, 0.1], colours: { back: '#17181b', belly: '#1a1b1e', beak: '#141414', leg: '#161616', wing: '#15171b', flight: '#101216', under: '#1d1f22', underFlight: '#26282b' }, many: [2, 4], walks: 0.42, flies: 10, beats: 3.6, shy: 8, snow: true }
const HEN: Bird = { body: [0.29, 0.09, 0.105, 0.16, 0.6], leg: [0.125, 0.0065, 0.045, 0.05], neck: [0.17, 0.034, 0.35, 1.15], head: [0.028, 1.15], beak: [0.026, 0.0085, 0.25], wing: [0.3, 0.17, 0, 0.1, 0.3], tail: [0.19, 0.075, -0.25, 1.15, 0.8], comb: [0.8, 0.7], marks: 'hen', colours: { back: '#8c4a22', belly: '#a8693a', neck: '#b3682c', head: '#a5542a', face: '#b63a2c', beak: '#c9a15a', leg: '#c9a04a', wing: '#7d411f', flight: '#4a2b18', tail: '#2c211b', comb: '#b9241c' }, many: [2, 4], walks: 0.34, flies: 4, beats: 7, shy: 2.6, runs: true, varied: 0.42 }
const GULL: Bird = { body: [0.27, 0.06, 0.064, 0.1, 0.6], leg: [0.085, 0.0045, 0.03, 0.036], web: true, neck: [0.075, 0.034, 0.1, 0.8], head: [0.031, 1.2], beak: [0.04, 0.0075, 0.2], wing: [0.52, 0.135, 0.85, 0.55, 0], tail: [0.1, 0.06, 0, 0, 0], marks: 'gull', colours: { back: '#b3bac0', belly: '#f6f6f3', neck: '#f6f6f3', head: '#f4f4f1', beak: '#b3322a', leg: '#b3392d', wing: '#aab2b9', flight: '#b9c0c5', tip: '#17191b', under: '#eceeee', underFlight: '#d5dadd', tail: '#fafaf7' }, many: [3, 6], walks: 0.4, flies: 10.5, beats: 2.9, shy: 6, sea: true, swims: true }
const GOOSE: Bird = { body: [0.46, 0.115, 0.125, 0.12, 0.35], leg: [0.14, 0.009, 0.06, 0.07], web: true, neck: [0.3, 0.036, 0.25, 1.25], head: [0.04, 1.35], beak: [0.06, 0.016, 0.1], wing: [0.8, 0.25, 0.55, 0.35, 0.1], tail: [0.12, 0.08, 0, 0, 0], marks: 'goose', colours: { back: '#75695d', belly: '#a2968a', neck: '#81756a', head: '#776b60', beak: '#d98a4a', leg: '#d69478', wing: '#8d8a86', flight: '#4b4641', under: '#8b857e', underFlight: '#55504a', tail: '#5d544c' }, many: [4, 8], walks: 0.4, flies: 15, beats: 4, shy: 12, sea: true, swims: true }

export const BIRDS = {
  egret: { body: [0.29, 0.058, 0.066, 0.3, 0.3], leg: [0.25, 0.0048, 0.028, 0.06], trails: true, neck: [0.3, 0.0165, 0.95, 1.25], tucks: true, head: [0.022, 1.5], beak: [0.085, 0.008, 0], wing: [0.47, 0.2, 0.15, 0.2, 0], tail: [0.09, 0.05, 0, 0, 0], colours: { back: '#f3f2ec', belly: '#f6f5f0', beak: '#e0a62c', leg: '#2a2925', face: '#e3c25a', flight: '#f0efe9', under: '#e9e8e0', underFlight: '#e2e1d8' }, many: [2, 5], walks: 0.26, flies: 9.5, beats: 2.7, shy: 11, sea: true },
  blackKite: { body: [0.3, 0.066, 0.068, 0.7, 0.6], leg: [0.06, 0.007, 0.035, 0.04], neck: [0.06, 0.038, 0, 0.9], head: [0.032, 1.15], beak: [0.026, 0.011, 0.7], wing: [0.74, 0.235, 0.25, 0.42, 0.9], tail: [0.27, 0.095, 0.32, 0, 0], marks: 'kite', colours: { back: '#4f3a2a', belly: '#6b4a32', neck: '#75604a', head: '#86735c', beak: '#26241f', leg: '#c7a63e', wing: '#6d5239', flight: '#2f241c', tip: '#1f1914', under: '#5d402b', underFlight: '#443429', tail: '#6a4d35' }, many: [1, 2], walks: 0.3, flies: 9, beats: 2.4, shy: 14 },
  brahminyKite: { body: [0.26, 0.062, 0.064, 0.7, 0.6], leg: [0.05, 0.007, 0.032, 0.036], neck: [0.055, 0.036, 0, 0.9], head: [0.031, 1.15], beak: [0.025, 0.011, 0.7], wing: [0.6, 0.22, 0.25, 0.35, 0.8], tail: [0.2, 0.09, -0.1, 0, 0], colours: { back: '#94491e', belly: '#f1ece2', neck: '#f4f0e8', head: '#f4f0e8', beak: '#8d949a', leg: '#c9ae4c', wing: '#97491d', flight: '#8a431c', tip: '#17120f', under: '#8f4a22', underFlight: '#b87a4c', tail: '#b06a3a' }, many: [1, 1], walks: 0.3, flies: 8.5, beats: 2.5, shy: 14, sea: true },
  gull: GULL,
  kelpGull: { ...GULL, body: [0.35, 0.082, 0.086, 0.1, 0.6], leg: [0.115, 0.0065, 0.042, 0.05], neck: [0.1, 0.045, 0.1, 0.8], head: [0.042, 1.2], beak: [0.056, 0.0115, 0.35], wing: [0.67, 0.175, 0.8, 0.5, 0], tail: [0.13, 0.08, 0, 0, 0], colours: { ...GULL.colours, back: '#1e2022', wing: '#1f2123', flight: '#191b1d', beak: '#e0b02c', leg: '#b5a864', under: '#efefec', underFlight: '#6b7073' }, many: [2, 4], flies: 11, beats: 2.4, shy: 6 },
  frigatebird: { body: [0.36, 0.062, 0.066, 0.3, 0.3], leg: [0.03, 0.006, 0.03, 0.02], neck: [0.09, 0.034, 0, 0.6], head: [0.034, 1.3], beak: [0.11, 0.009, 0.45], wing: [1.1, 0.21, 0.85, 0.75, 0], tail: [0.42, 0.1, 0.62, 0, 0], colours: { back: '#15171b', belly: '#1c1d20', beak: '#8b8f94', leg: '#39302c', wing: '#16181c', flight: '#101115', under: '#1b1c20', underFlight: '#1f2024' }, many: [1, 1], walks: 0.2, flies: 9, beats: 1.5, shy: 20, sea: true },
  blackVulture: { body: [0.36, 0.09, 0.094, 0.35, 0.6], leg: [0.12, 0.0095, 0.05, 0.05], neck: [0.13, 0.03, 0.2, 0.9], head: [0.032, 1.3], beak: [0.036, 0.0095, 0.5], wing: [0.72, 0.31, 0.05, 0.25, 1], tail: [0.13, 0.095, -0.05, 0, 0], colours: { back: '#1a1917', belly: '#201f1c', neck: '#4b4846', head: '#514e4b', beak: '#55504a', leg: '#a8a296', wing: '#1b1a18', flight: '#1c1b19', tip: '#a9a69f', under: '#1f1e1b', underFlight: '#262521' }, many: [2, 3], walks: 0.4, flies: 9.5, beats: 3.2, shy: 9, sea: true },
  chough: { body: [0.21, 0.05, 0.052, 0.35, 0.75], leg: [0.072, 0.0042, 0.028, 0.035], neck: [0.065, 0.028, 0.1, 0.8], head: [0.025, 1.2], beak: [0.031, 0.006, 0.3], wing: [0.39, 0.165, 0.15, 0.2, 0.9], tail: [0.155, 0.07, -0.05, -0.05, 0], colours: { back: '#15161a', belly: '#18191c', beak: '#e6c33a', leg: '#c1391f', wing: '#14161a', flight: '#101115', under: '#121316', underFlight: '#2a2b2e' }, many: [4, 8], walks: 0.4, flies: 10, beats: 3.2, shy: 3.5, snow: true },
  goldenEagle: { body: [0.46, 0.115, 0.12, 0.75, 0.6], leg: [0.11, 0.017, 0.055, 0.07], neck: [0.1, 0.06, 0, 0.9], head: [0.05, 1.2], beak: [0.05, 0.018, 0.75], wing: [1.05, 0.4, 0.12, 0.3, 1], tail: [0.32, 0.15, -0.1, 0, 0], colours: { back: '#3d2b1d', belly: '#38281b', neck: '#9a6c34', head: '#8d6130', beak: '#2b2a29', leg: '#cfae3e', wing: '#5a4129', flight: '#2f231a', tip: '#1c1611', under: '#3a2a1c', underFlight: '#4f4335', tail: '#40321f' }, many: [1, 1], walks: 0.3, flies: 11.5, beats: 1.9, shy: 60, snow: true },
  swift: { body: [0.105, 0.02, 0.02, 0, 0], leg: [0.01, 0.001, 0.006, 0.004], neck: [0.012, 0.015, 0, 0.2], head: [0.0155, 1.1], beak: [0.005, 0.003, 0.3], wing: [0.21, 0.052, 1, 1.35, 0], tail: [0.058, 0.02, 0.45, 0, 0], colours: { back: '#2a2622', belly: '#2d2925', beak: '#1a1917', leg: '#1a1917', face: '#7d766e' }, many: [6, 11], walks: 0, flies: 17, beats: 8, shy: 30 },
  crow: CROW,
  houseCrow: { ...CROW, body: [0.235, 0.054, 0.058, 0.42, 0.75], head: [0.028, 1.25], beak: [0.052, 0.0105, 0.25], wing: [0.41, 0.17, 0.2, 0.3, 0.8], tail: [0.155, 0.065, -0.15, -0.05, 0.1], colours: { ...CROW.colours, neck: '#77716b', belly: '#3b3937', head: '#17181b' }, many: [2, 5], shy: 5, snow: false },
  raven: { ...CROW, body: [0.36, 0.084, 0.09, 0.4, 0.75], leg: [0.11, 0.0065, 0.045, 0.058], neck: [0.12, 0.046, 0.1, 0.75], head: [0.04, 1.3], beak: [0.078, 0.016, 0.35], wing: [0.63, 0.24, 0.25, 0.35, 0.9], tail: [0.24, 0.1, -0.4, -0.05, 0.1], many: [1, 2], flies: 11, beats: 3, shy: 11 },
  griffon: { body: [0.62, 0.15, 0.16, 0.6, 0.6], leg: [0.2, 0.017, 0.08, 0.08], neck: [0.26, 0.045, 0.5, 0.9], tucks: true, head: [0.048, 1.4], beak: [0.06, 0.017, 0.6], wing: [1.28, 0.56, 0.05, 0.25, 1], tail: [0.24, 0.16, -0.1, 0, 0], marks: 'none', colours: { back: '#a78458', belly: '#a07c55', neck: '#ded6c8', head: '#e2dbcf', beak: '#7d776b', leg: '#8f8a80', wing: '#ae8b5d', flight: '#2e261f', tip: '#1d1814', under: '#9a7a55', underFlight: '#3a322a', tail: '#2c241d' }, many: [1, 1], walks: 0.3, flies: 11, beats: 1.6, shy: 60 },
  egyptianVulture: { body: [0.4, 0.09, 0.095, 0.4, 0.6], leg: [0.13, 0.0095, 0.05, 0.055], neck: [0.13, 0.042, 0.2, 0.9], head: [0.034, 1.35], beak: [0.056, 0.0085, 0.45], wing: [0.8, 0.3, 0.15, 0.25, 0.9], tail: [0.2, 0.1, -0.6, 0, 0], colours: { back: '#ebe3d2', belly: '#efe8da', neck: '#ece0c6', head: '#e6b63c', face: '#eab42c', beak: '#4c463c', leg: '#d8b59a', wing: '#e8dfcc', flight: '#1c1a18', tip: '#171513', under: '#ece4d4', underFlight: '#1f1d1b', tail: '#efe8da' }, many: [1, 1], walks: 0.35, flies: 9.5, beats: 2.2, shy: 40 },
  goose: GOOSE,
  canadaGoose: { ...GOOSE, neck: [0.36, 0.036, 0.25, 1.25], colours: { ...GOOSE.colours, back: '#6b5a48', belly: '#c3b8a8', neck: '#16161a', head: '#141417', face: '#f0eee8', beak: '#17171a', leg: '#26262a', wing: '#6d5c4a', flight: '#3a322a', tail: '#191919' } },
  kea: { body: [0.28, 0.072, 0.074, 0.5, 0.7], leg: [0.06, 0.0065, 0.034, 0.04], neck: [0.075, 0.042, 0.05, 0.85], head: [0.037, 1.15], beak: [0.048, 0.0105, 0.85], wing: [0.46, 0.19, 0.15, 0.2, 0.6], tail: [0.14, 0.065, -0.05, -0.1, 0.1], marks: 'kea', colours: { back: '#5d6a2e', belly: '#6d6c3c', neck: '#6a7038', head: '#6f7440', face: '#4c4a30', beak: '#3a3633', leg: '#55524a', wing: '#566530', flight: '#3e5a42', under: '#c4552a', underFlight: '#80713c', tail: '#4f6b48' }, many: [1, 3], walks: 0.45, flies: 11, beats: 3.6, shy: 1.6, snow: true, hops: true },
  pigeon: { body: [0.2, 0.054, 0.056, 0.28, 0.6], leg: [0.05, 0.0042, 0.025, 0.028], neck: [0.075, 0.026, 0.15, 1.1], head: [0.0205, 1.2], beak: [0.017, 0.0042, 0.25], wing: [0.33, 0.13, 0.55, 0.42, 0.1], tail: [0.11, 0.045, 0, -0.1, 0], marks: 'pigeon', colours: { back: '#99a0a8', belly: '#7f8790', neck: '#4f5f63', head: '#59636d', beak: '#4a4a4c', leg: '#b0453f', wing: '#a6adb4', flight: '#6e767e', tip: '#474d54', under: '#dfe2e4', underFlight: '#b4babf', tail: '#6f7780', eye: '#b5562a' }, many: [4, 7], walks: 0.38, flies: 11, beats: 6, shy: 2.6, varied: 0.28 },
  myna: { body: [0.135, 0.036, 0.038, 0.45, 0.75], leg: [0.052, 0.0032, 0.019, 0.026], neck: [0.045, 0.0195, 0.05, 0.9], head: [0.0175, 1.2], beak: [0.02, 0.0045, 0.12], wing: [0.21, 0.092, 0.3, 0.3, 0.2], tail: [0.08, 0.035, -0.05, -0.05, 0], marks: 'myna', colours: { back: '#6b4a35', belly: '#8a6a50', neck: '#231f1e', head: '#1c1a1b', face: '#e5b425', beak: '#e6b52c', leg: '#dba62c', wing: '#61422f', flight: '#2b2220', under: '#cfc6ba', underFlight: '#564a42', tail: '#1f1b1a' }, many: [2, 5], walks: 0.42, flies: 9.5, beats: 5.5, shy: 4 },
  hen: HEN,
  rooster: { ...HEN, body: [0.33, 0.1, 0.115, 0.32, 0.55], leg: [0.17, 0.0075, 0.05, 0.058], neck: [0.22, 0.04, 0.3, 1.25], head: [0.031, 1.15], tail: [0.46, 0.1, -0.35, 1.3, 1], comb: [1.35, 1.2], marks: 'rooster', colours: { ...HEN.colours, back: '#8d3713', belly: '#1f1a18', neck: '#c57a24', head: '#b9531f', wing: '#742c12', flight: '#1d3230', tail: '#122b29', comb: '#c01f17' }, many: [1, 1], shy: 3, varied: 0.1 },
  sparrow: { body: [0.085, 0.024, 0.025, 0.4, 0.75], leg: [0.021, 0.0016, 0.01, 0.013], neck: [0.022, 0.0165, 0, 0.8], head: [0.0145, 1.12], beak: [0.011, 0.0048, 0.1], wing: [0.115, 0.055, 0.25, 0.25, 0], tail: [0.052, 0.019, 0.08, 0.1, 0], marks: 'sparrow', colours: { back: '#7c5a3a', belly: '#b7aea1', neck: '#8a5a38', head: '#6f6c68', face: '#d8d2c8', beak: '#3a3532', leg: '#a87f68', wing: '#80532f', flight: '#4b3a2b', under: '#b5aca0', underFlight: '#8f8578', tail: '#4f4032' }, many: [4, 8], walks: 0.5, flies: 9, beats: 11, shy: 4, hops: true, snow: true },
  peacock: { body: [0.42, 0.105, 0.115, 0.18, 0.55], leg: [0.27, 0.0095, 0.055, 0.075], neck: [0.4, 0.03, 0.55, 1.35], head: [0.029, 1.25], beak: [0.034, 0.0085, 0.3], wing: [0.7, 0.3, 0, 0.1, 0.5], tail: [1.2, 0.24, -0.35, 0, 0.35], train: true, comb: [-1.9, 0], marks: 'peacock', colours: { back: '#2e5a37', belly: '#0f2a33', neck: '#0f3f9c', head: '#134aa8', face: '#e6e8e6', beak: '#8f8b80', leg: '#8d8274', wing: '#a58f6c', flight: '#a5552a', under: '#8b7350', underFlight: '#9c5630', tail: '#3b6a2c', comb: '#1a55a8' }, many: [1, 1], walks: 0.36, flies: 7, beats: 4, shy: 9, runs: true },
  duck: { body: [0.33, 0.088, 0.082, 0.18, 0.4], leg: [0.06, 0.0065, 0.04, 0.05], web: true, neck: [0.125, 0.031, 0.3, 1.2], head: [0.031, 1.35], beak: [0.052, 0.0125, -0.12], wing: [0.45, 0.125, 0.6, 0.35, 0], tail: [0.08, 0.05, -0.2, 0.25, 0], marks: 'duck', colours: { back: '#7c6a56', belly: '#a8977f', neck: '#8b775f', head: '#5f4d3b', beak: '#c98f35', leg: '#d3742c', wing: '#75644f', flight: '#4a4036', under: '#ded9cf', underFlight: '#a8a198', tail: '#b8aa94' }, many: [3, 6], walks: 0.3, flies: 15, beats: 7, shy: 5, sea: true, swims: true },
  guineafowl: { body: [0.36, 0.115, 0.13, 0.05, 0.6], leg: [0.14, 0.0075, 0.05, 0.05], neck: [0.16, 0.022, 0.25, 1.15], head: [0.026, 1.1], beak: [0.024, 0.008, 0.35], wing: [0.42, 0.21, 0, 0.1, 0.4], tail: [0.12, 0.07, -0.2, -0.45, 0.8], comb: [0.7, 0.5], marks: 'dots', colours: { back: '#3a3c40', belly: '#3b3c40', neck: '#4a5f7c', head: '#4f86b4', face: '#5b9ac6', beak: '#b9a47a', leg: '#3a3835', wing: '#3a3c40', flight: '#34363a', tail: '#36383c', comb: '#a5492c' }, many: [4, 7], walks: 0.45, flies: 8, beats: 6, shy: 6, runs: true },
  magpie: { ...CROW, body: [0.17, 0.046, 0.048, 0.35, 0.75], leg: [0.068, 0.0038, 0.026, 0.034], neck: [0.055, 0.026, 0.05, 0.8], head: [0.0235, 1.2], beak: [0.032, 0.0075, 0.25], wing: [0.28, 0.14, 0.1, 0.2, 0.5], tail: [0.25, 0.045, -0.75, 0.08, 0], marks: 'magpie', colours: { back: '#15171b', belly: '#f1f1ee', neck: '#141619', head: '#121417', beak: '#121212', leg: '#161616', wing: '#182a4a', flight: '#1a3350', under: '#26282b', underFlight: '#e6e7e6', tail: '#17403a' }, many: [1, 2], walks: 0.42, flies: 8.5, beats: 5.5, shy: 8, hops: true },
} as const satisfies Record<string, Bird>
export type BirdName = keyof typeof BIRDS
export const NAMES = Object.keys(BIRDS) as BirdName[]
export const birdOf = (n: BirdName): Bird => BIRDS[n]
export const numberOf = (n: BirdName): number => NAMES.indexOf(n)

/* ---------- where they live ---------- */

export interface Spot {
  lat: number; lon: number; /** 1..12 */ month: number; /** Metres above the sea. */ high: number
  /** What is around: a town with streets, or a few houses with gardens. */
  town?: boolean; village?: boolean
  /** Wet fields; fresh water near; the sea near; dry open land without green. */
  rice?: boolean; water?: boolean; sea?: boolean; dry?: boolean
}
export type Chances = Partial<Record<BirdName, number>>
/** Who passes in a flock, who circles high up, who stands on the ground, and who sits on the water. The numbers say how often, against each other. */
export interface Living { flock: Chances; circle: Chances; ground: Chances; swim: Chances }

const within = (p: Spot, s: number, n: number, w: number, e: number) => p.lat >= s && p.lat <= n && p.lon >= w && p.lon <= e
export type Land = 'ice' | 'newzealand' | 'australia' | 'japan' | 'india' | 'asia' | 'desert' | 'africa' | 'cape' | 'alps' | 'europe' | 'north' | 'northamerica' | 'southamerica'
/** Rough boxes, asked from the small ones to the large ones. */
export function landOf(p: Spot): Land {
  if (p.lat < -58) return 'ice'
  if (within(p, -48, -34, 165, 180)) return 'newzealand'
  if (within(p, -45, -10, 112, 155)) return 'australia'
  if (within(p, 30, 46, 128.5, 147)) return 'japan'
  if (within(p, 5, 36, 61, 98)) return p.dry && p.lon < 73 && p.lat > 24 ? 'desert' : 'india'
  if (within(p, 15, 33, -18, 61) && p.lat < (p.lon < 12 ? 35 : 32.5)) return within(p, 22, 32, 29.8, 33) && !p.dry ? 'africa' : 'desert'
  if (within(p, -36, -22, 11, 41)) return 'cape'
  if (within(p, -36, 15, -18, 52)) return 'africa'
  if (within(p, 43.4, 48.2, 5.4, 16.5) && p.high > 850) return 'alps'
  if (within(p, 33, 71, -25, 45)) return 'europe'
  if (p.lon < -30) return p.lat > 15 ? (p.lat > 64 ? 'north' : 'northamerica') : 'southamerica'
  return p.lat > 47 ? 'north' : 'asia'
}
export function living(p: Spot): Living {
  const o = livingIn(p)
  // ducks like quiet fresh water: not the open sea, and no torrent in the mountains
  if (p.sea || p.high > 1300) delete o.swim.duck
  return o
}
function livingIn(p: Spot): Living {
  const o: Living = { flock: {}, circle: {}, ground: {}, swim: {} }, { flock, circle, ground, swim } = o, land = landOf(p), m = p.month, built = p.town || p.village
  const add = (to: Chances, more: Chances) => { for (const k in more) { const n = k as BirdName; to[n] = (to[n] ?? 0) + more[n]! } }
  switch (land) {
    case 'ice': if (p.sea && (m > 9 || m < 4)) add(circle, { kelpGull: 1 }); return o
    case 'india':
      // high in the Himalaya other birds live than in the plains
      if (p.high > 2600) { add(flock, { chough: 2 }); add(circle, { griffon: 1, goldenEagle: 0.6 }); add(ground, { chough: 2, raven: 1, ...(built ? { sparrow: 1, pigeon: 0.6 } : {}) }); return o }
      add(flock, p.lat < 30 && p.high < 1300 ? { egret: 3, houseCrow: 1 } : { crow: 1, houseCrow: 0.5 }); add(circle, { blackKite: 3 }); if (p.sea || (p.lat < 23 && (p.water || p.rice) && p.high < 500)) add(circle, { brahminyKite: 3 })
      add(ground, p.high > 1200 ? { myna: 2, crow: 1.5 } : { myna: 2, houseCrow: 1.5 }); if (p.town) add(ground, { pigeon: 2.5, houseCrow: 1, hen: 0.5 }); if (p.village) add(ground, { hen: 3, sparrow: 0.8 }); if (!p.town && p.high < 1500) add(ground, { peacock: p.rice || p.village ? 0.22 : 0.35 })
      if ((p.rice || p.water) && p.high < 1300) add(ground, { egret: p.rice ? 7 : 2.5 }); if (p.sea) { add(ground, { egret: 1, ...(m > 9 || m < 5 ? { gull: 2 } : {}) }); if (m > 9 || m < 5) add(flock, { gull: 2 }) }
      add(swim, p.high < 1300 ? { duck: 1 } : {}); return o
    case 'japan':
      add(flock, { crow: 2, ...(m > 4 && m < 10 ? { egret: 1 } : {}), ...(m > 9 || m < 4 ? { goose: p.lat > 37 ? 2 : 0.4 } : {}) }); add(circle, { blackKite: 3 }); add(ground, { crow: 2, sparrow: 2.5 }); if (p.town) add(ground, { pigeon: 3 }); if (p.rice || p.water) add(ground, { egret: 3 }); if (p.sea) { add(flock, { gull: 2 }); add(ground, { gull: 1.5 }) }
      add(swim, { duck: 1 }); return o
    case 'asia':
      if (p.high > 2800) { add(circle, { griffon: 1, goldenEagle: 1 }); add(flock, { chough: 1 }); add(ground, { chough: 1, raven: 1, ...(built ? { sparrow: 1 } : {}) }); return o }
      add(flock, p.lat < 32 ? { egret: 3 } : { crow: 2, ...(m === 3 || m === 4 || m === 10 || m === 11 ? { goose: 2 } : {}) }); add(circle, p.lat < 12 ? { brahminyKite: 2 } : { blackKite: 2 }); add(ground, { sparrow: 2, ...(p.lat < 26 ? { myna: 2.5 } : { crow: 1, magpie: 1.5 }) }); if (p.town) add(ground, { pigeon: 2 }); if (p.village) add(ground, { hen: 2.5 }); if (p.rice || p.water) add(ground, { egret: 4 }); if (p.sea && p.lat > 20) add(flock, { gull: 2 })
      add(swim, { duck: 1 }); return o
    case 'desert':
      add(circle, { egyptianVulture: 2, griffon: 2 }); add(ground, { raven: 1.2 }); if (built) { add(ground, { sparrow: 2.5, pigeon: 2 }); if (p.village) add(ground, { hen: 1.2 }) } if (p.sea) { add(flock, { gull: 2 }); add(ground, { gull: 2 }) } if (p.rice || (p.water && !p.sea)) { add(ground, { egret: 2 }); add(flock, { egret: 1 }) }
      return o
    case 'africa':
      add(flock, { egret: 2.5 }); add(circle, { blackKite: 3, griffon: p.town ? 0.2 : 1.2 }); add(ground, { egret: 1.5, sparrow: 1 }); if (!built) add(ground, { guineafowl: 2 }); if (p.town) add(ground, { pigeon: 2.5 }); if (p.village) add(ground, { hen: 3 }); if (p.sea) add(flock, { gull: 1.5 }); add(swim, { duck: 0.6 }); return o
    case 'cape':
      add(flock, p.sea ? { kelpGull: 4, egret: 1 } : { egret: 2, crow: 0.5 }); add(circle, p.sea ? { kelpGull: 2 } : {}); if (m > 8 || m < 4) add(circle, { blackKite: 1.5 }); else if (!p.sea) add(circle, { raven: 1 })
      add(ground, { guineafowl: 2, crow: 0.6, egret: p.town ? 0.3 : 1.5 }); if (built) add(ground, { sparrow: 1.2 }); if (p.town) add(ground, { pigeon: 2.5 }); if (p.village && !p.sea) add(ground, { hen: 0.25 }); if (p.sea) add(ground, { kelpGull: 4, gull: 1.5 }); add(swim, { duck: 1, ...(p.sea ? { kelpGull: 1 } : {}) }); return o
    case 'alps':
      add(flock, { chough: p.high > 1300 ? 3 : 1, crow: 0.8 }); add(circle, { goldenEagle: 1.6, ...(p.high > 1300 ? { chough: 1.6 } : {}) }); add(ground, p.high > 1300 ? { chough: 3, raven: 0.7 } : { crow: 2, magpie: 1 }); if (built) add(ground, { sparrow: 1.6 }); if (p.village && p.high < 1500) add(ground, { hen: 0.6 }); add(swim, { duck: 1 }); return o
    case 'europe':
      if (p.high > 2300) { add(flock, { chough: 2 }); add(circle, { goldenEagle: 1, ...(p.lat < 45 ? { griffon: 1 } : {}) }); add(ground, { chough: 2, raven: 1 }); return o }
      if (m > 4 && m < 8 && p.lat < 62) add(flock, { swift: 5 }); add(flock, { crow: 2 }); if (p.lat > 57 ? m > 3 && m < 11 : p.lat > 44 && (m > 9 || m < 4)) add(flock, { goose: p.town ? 0.5 : 2 }); if (p.sea) add(flock, { gull: 5 })
      add(circle, p.lat < 42 ? { griffon: p.town || p.lon > 10 ? 0 : 1.5, blackKite: m > 2 && m < 10 ? 1.5 : 0 } : m > 2 && m < 9 && !p.town && p.lat < 47.5 ? { blackKite: 1 } : {}); if (p.sea) add(circle, { gull: 1.5 })
      add(ground, p.town ? { pigeon: 4, sparrow: 2, crow: 1, magpie: 0.7 } : { crow: 2, magpie: 1.6 }); if (p.village) add(ground, { sparrow: 1.5, hen: 1, pigeon: 0.5 }); if (p.sea) add(ground, { gull: 3 }); else if (p.water) add(ground, { gull: 0.6 }); add(swim, { duck: 1, ...(p.sea ? { gull: 1 } : {}) }); return o
    case 'north':
      // geese come for the summer; in the long winter only few stay
      if (m > 4 && m < 10) { add(flock, { goose: 3, crow: 1 }); add(swim, { duck: 1, goose: 0.5 }) } if (p.lat < 66 && m > 3 && m < 10 && p.lon > 40) add(circle, { blackKite: 1 }); add(circle, { raven: 1 }); add(ground, { raven: 1 }); if (built) add(ground, { crow: 1.5, ...(p.lat < 66 ? { sparrow: 1.2, pigeon: 0.8, magpie: 1 } : {}) }); if (p.sea && m > 3 && m < 11) { add(flock, { gull: 3 }); add(ground, { gull: 2 }) }
      return o
    case 'northamerica':
      add(flock, { crow: 2, ...((p.lat > 45 ? m > 3 && m < 11 : m > 9 || m < 4) ? { canadaGoose: 3 } : {}) }); add(circle, p.lat < 41 ? { blackVulture: 2.5 } : p.high > 1200 ? { goldenEagle: 1, raven: 1 } : { raven: 0.6 }); if (p.dry) add(circle, { goldenEagle: 0.8 }); add(ground, { crow: 2, ...(p.high > 1500 ? { raven: 1 } : {}) }); if (built) add(ground, { sparrow: 2 }); if (p.town) add(ground, { pigeon: 3 }); if (p.water && !p.dry) add(ground, { canadaGoose: 1.5 }); if (p.sea) { add(flock, { gull: 3 }); add(ground, { gull: 3 }) } add(swim, { duck: 1, ...(p.sea ? {} : { canadaGoose: 0.6 }) }); return o
    case 'southamerica':
      if (p.high > 3000) { add(circle, { goldenEagle: 0 }); add(ground, built ? { pigeon: 1, sparrow: 1 } : {}); return o }
      if (p.lat > -30) { add(circle, { blackVulture: 3 }); add(flock, { egret: 2 }); if (p.sea) { add(circle, { frigatebird: 3 }); add(flock, { frigatebird: 0.8 }) } } else { add(flock, p.sea ? { kelpGull: 2 } : { goose: 0.6 }); add(circle, { blackVulture: 1 }) }
      if (p.sea && p.lat < -18) { add(ground, { kelpGull: 2 }); add(flock, { kelpGull: 1 }) } if (!p.dry) add(ground, { egret: p.water ? 3 : 0.8, blackVulture: p.town ? 0.4 : 1 }); if (built) add(ground, { sparrow: 1.5 }); if (p.town) add(ground, { pigeon: 3 }); if (p.village) add(ground, { hen: 2.5 }); add(swim, { duck: 1 }); return o
    case 'newzealand': {
      const kea = p.lat < -40.5 ? (p.high > 700 ? 4 : p.high > 250 ? 1.3 : 0) : 0
      add(flock, { gull: 1.5, kelpGull: 1.5, ...(kea ? { kea: kea * 0.5 } : {}) }); add(circle, { kelpGull: 1.5, ...(kea ? { kea } : {}) }); if (kea) add(ground, { kea }); if (p.high < 900) add(ground, { sparrow: 1.6, ...(p.water || p.sea ? { gull: 2, kelpGull: 1 } : { kelpGull: 0.5 }) }); if (p.town) add(ground, { pigeon: 1 }); add(swim, { duck: 1.5, gull: 0.5 }); return o
    }
    case 'australia':
      add(flock, p.sea ? { gull: 3 } : { crow: 1.5 }); add(circle, p.lat > -28 ? { blackKite: 2 } : { raven: 0.5 }); if (p.sea && p.lat > -28) add(circle, { brahminyKite: 1.5 }); add(ground, { crow: 1.6 }); if (built) add(ground, { pigeon: 1.5, ...(p.lon > 138 ? { myna: 2 } : {}) }); if (p.sea || p.water) add(ground, { gull: 2, egret: 1 }); add(swim, { duck: 1 }); return o
  }
}
/** One of them by a number 0..1, the likelier ones more often. Null: nobody lives there. */
export function choose(c: Chances, lot: number): BirdName | null {
  let sum = 0; for (const k in c) sum += c[k as BirdName]!; if (sum <= 0) return null
  let left = lot * sum, last: BirdName | null = null; for (const k in c) { const n = k as BirdName, w = c[n]!; if (w <= 0) continue; last = n; if ((left -= w) <= 0) return n }
  return last
}
