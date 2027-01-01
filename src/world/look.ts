import { Color, Vector2, Vector3 } from 'three'
import { noBare } from './bare'
import { LAYERS, MADE, NO_SNOW, type Layer, type Look } from './parts'

/** A quiet sunny day, with all land there. */
export const makeLook = (): Look => ({
  time: { value: 0 }, wind: { value: new Vector2(2, 0.6) }, wet: { value: 0 }, night: { value: 0 }, snow: { value: NO_SNOW },
  sun: { value: new Vector3(0.45, 0.75, 0.35).normalize() }, haze: { value: new Color('#cfdfe6') }, hazeFrom: { value: 3500 }, hazeTo: { value: 14_000 },
  bare: { value: noBare() }, from: { value: new Vector2() }, made: Object.fromEntries(LAYERS.map((l) => [l, { value: MADE }])) as Record<Layer, { value: number }>,
})
