import { BOATS } from './Boats.ts'
import type { BoatId } from './Boats.ts'
import { lerp } from './Noise.ts'
import { shallows } from './Puddle.ts'

export const STEP = 1 / 60
/** m/s. However fast you tap, it goes no faster. */
export const TOP = 0.85
/** m/s² of breeze. */
const BREEZE = 0.033
export interface Place { x: number; z: number; /** Which way it points: 0 is right, and a quarter turn is towards you. */ heading: number; /** How far it leans, in radians, to the right and towards you. */ leanX: number; leanZ: number }
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const copy = ({ x, z, heading, leanX, leanZ }: Place): Place => ({ x, z, heading, leanX, leanZ })

/** One boat in the puddle. */
export class Afloat implements Place {
  id: BoatId
  x = 0
  z = 0
  heading = 0
  leanX = 0
  leanZ = 0
  /** Its speed across the picture and towards you. */
  v = { x: 0, z: 0 }
  /** When you last pushed or chose it. */
  touched = 0
  private rock = { x: 0, z: 0 }
  private time = 0
  private before: Place

  constructor(id: BoatId, at: Partial<Place> = {}) {
    this.id = id
    Object.assign(this, at)
    this.before = copy(this)
  }
  get speed() { return Math.hypot(this.v.x, this.v.z) }

  /** A tap at a place on the boat, from its middle, sends it the other way. Without a place it goes the way it points. Says which way that is. */
  tap(from?: { x: number; z: number }) {
    const { go } = BOATS[this.id], { v } = this, far = from ? Math.hypot(from.x, from.z) : 0
    const way = from && far ? { x: -from.x / far, z: -from.z / far } : { x: Math.cos(this.heading), z: Math.sin(this.heading) }
    v.x += way.x * go; v.z += way.z * go
    const over = this.speed / TOP
    if (over > 1) { v.x /= over; v.z /= over }
    this.rock.x += way.x * 1.5; this.rock.z += way.z * 1.5
    return way
  }

  step(dt = STEP) {
    this.before = copy(this)
    this.time += dt
    const { along, across, turn } = BOATS[this.id], { v, rock } = this, fx = Math.cos(this.heading), fz = Math.sin(this.heading)
    // A hull slips through the water lengthways much more easily than sideways.
    const l = (v.x * fx + v.z * fz) * Math.exp(-along * dt), s = (v.z * fx - v.x * fz) * Math.exp(-across * dt)
    v.x = l * fx - s * fz; v.z = l * fz + s * fx
    // The breeze wanders round, so the boat does too.
    const wind = 2.2 * Math.sin(this.time * 0.11) + 1.7 * Math.sin(this.time * 0.047 + 2)
    v.x += Math.cos(wind) * BREEZE * dt; v.z += Math.sin(wind) * BREEZE * dt
    shallows(this.x, this.z, v, dt)
    const { speed } = this
    if (speed > 0.006) this.heading += wrap(Math.atan2(v.z, v.x) - this.heading) * (1 - Math.exp(-turn * Math.min(1, speed / 0.25) * dt))
    this.x += v.x * dt; this.z += v.z * dt
    // It rocks like a pendulum.
    rock.x += (-70 * this.leanX - 2.4 * rock.x) * dt; rock.z += (-70 * this.leanZ - 2.4 * rock.z) * dt
    this.leanX += rock.x * dt; this.leanZ += rock.z * dt
  }
  /** Where it is between the last two steps, for screens that don't refresh at 60 Hz. */
  between(t: number): Place {
    const { before: b } = this
    return { x: lerp(b.x, this.x, t), z: lerp(b.z, this.z, t), heading: b.heading + wrap(this.heading - b.heading) * t, leanX: lerp(b.leanX, this.leanX, t), leanZ: lerp(b.leanZ, this.leanZ, t) }
  }
}
