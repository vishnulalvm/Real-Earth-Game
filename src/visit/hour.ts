/** Which time the light shows: the real one, or a morning of the same day when the visitor wants to see the place by day. The sun glides from one to the other. */
import { sunFrom } from '../sky/sun'
import type { Place } from '../world/geo'

const DAY = 864e5, MORNING = 9.75 * 36e5, GLIDE = 2.8
/** Morning by the sun of the place, on the day it is there now. */
export function morning(p: Place, now: number): number { const east = (p.lon / 360) * DAY; return Math.floor((now + east) / DAY) * DAY + MORNING - east }
/** Height of the sun: -1 .. 1. */
export const sunHigh = (p: Place, at: number): number => sunFrom(p, new Date(at)).y
/** Where even a morning is dark (the winter near a pole) nothing is offered. */
export const isNight = (p: Place, now = Date.now()): boolean => sunHigh(p, now) < -0.05 && sunHigh(p, morning(p, now)) > 0.05

/** What a clock at the place shows, "6:42 pm", written as the visitor is used to it. `zone`: minutes that it is ahead of UTC. */
export const clockAt = (zone: number, now = Date.now(), language?: string): string => new Intl.DateTimeFormat(language, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(now + zone * 60_000)

export function createHour(day: boolean) {
  let part = day ? 1 : 0
  return {
    at(p: Place, now: number, wanted: boolean, dt: number, calm: boolean): Date {
      part = calm ? +wanted : Math.min(1, Math.max(0, part + (wanted ? dt : -dt) / GLIDE)); const k = part * part * (3 - 2 * part)
      return new Date(now + (morning(p, now) - now) * k)
    },
  }
}
