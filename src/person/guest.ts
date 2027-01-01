/** Somebody who rides along: sits on one of the seats of seats.ts, in the jeep or on a bike, and looks around. */
import { Object3D, Vector3 } from 'three'
import type { Fit } from './bike-feel'
import { createRider } from './bike-rider'
import type { Body } from './figure'
import type { Seat } from './seats'

export function createGuest(body?: Body) {
  const slot = new Object3D(), rider = createRider(slot, body), hands = [new Vector3(), new Vector3()], feet = [new Vector3(), new Vector3()]; let on: Seat | null = null, head = 0
  return {
    figure: rider.figure,
    /** Stands on the vehicle where the hips are. */
    slot,
    /** Onto a seat. `vehicle`: what moves as a whole. `rise`: so much higher than usual is the saddle. Without a seat: away from there. */
    sit(vehicle: Object3D | null, seat?: Seat, rise = 0) {
      if (!vehicle || !seat) { slot.removeFromParent(); on = null; return } if (slot.parent !== vehicle) vehicle.add(slot); slot.position.set(seat.at[0], seat.at[1] + rise, seat.at[2]); if (on === seat) return
      on = seat; head = 0; slot.rotation.y = -seat.turn; rider.sit({ hips: [0, 0, 0], lean: seat.lean, hand: seat.hand, foot: seat.foot, eyes: { x: 0, y: 0, z: 0 } } satisfies Fit)
      for (const [i, s] of [[0, -1], [1, 1]] as const) { hands[i].set(s * seat.hand[0], seat.hand[1], seat.hand[2]); feet[i].set(s * seat.foot[0], seat.foot[1], seat.foot[2]) }
    },
    /** `look`: how far the eyes go to the right of the seat, in radians. */
    update(look: number, dt: number) { if (!on) return; head += (Math.min(Math.max(Math.atan2(Math.sin(look), Math.cos(look)), -1.25), 1.25) - head) * (1 - Math.exp(-dt * 8)); rider.update(hands, feet, head, 0, 0, on) },
    dispose() { slot.removeFromParent(); rider.dispose() },
  }
}
export type Guest = ReturnType<typeof createGuest>
