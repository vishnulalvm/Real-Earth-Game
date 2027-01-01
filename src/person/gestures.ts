/** What a person does with the hands and the body so that others see it. The number of each goes over the wire (byte 25, 0 is none), so a new one comes at the end. */
export const GESTURES = ['wave', 'point', 'clap', 'dance', 'sit'] as const
export type Gesture = (typeof GESTURES)[number]
/** Seconds after which it ends by itself. What is not in here goes on until one walks. */
export const LASTS: Partial<Record<Gesture, number>> = { wave: 3.2, point: 3, clap: 3.6 }
export const numberOf = (g: Gesture | null): number => (g ? GESTURES.indexOf(g) + 1 : 0)
