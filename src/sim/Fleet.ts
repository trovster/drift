import { Afloat, STEP } from './Afloat.ts'
import type { Place } from './Afloat.ts'
import { HALF } from './Boats.ts'
import type { BoatId } from './Boats.ts'
import { clamp } from './Noise.ts'
import { keepIn, out } from './Puddle.ts'

/** How many boats there can be at once. */
export const MOST = 3
/** Where a new sheet can lie: anywhere in the middle of the puddle, to the nearest 10 cm. */
const SPOTS = Array.from({ length: 31 * 21 }, (_, i) => ({ x: (i % 31 - 15) / 10, z: (Math.floor(i / 31) - 10) / 10 })).filter(({ x, z }) => out(x, z) < 0.62)
/** Room for the sheet, in metres from its middle. */
const SHEET = 0.2
/** How much of its speed a boat keeps when it bumps into another. */
const SPRING = 0.5
interface At { x: number; z: number }

/** A hull is a line down its middle, with half its width all round. These are the ends of the line. */
function ends({ id, x, z, heading }: Afloat): [At, At] {
  const { long, wide } = HALF[id], dx = Math.cos(heading) * (long - wide), dz = Math.sin(heading) * (long - wide)
  return [{ x: x - dx, z: z - dz }, { x: x + dx, z: z + dz }]
}
function onto(p: At, [a, b]: [At, At]): At {
  const dx = b.x - a.x, dz = b.z - a.z, t = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1)
  return { x: a.x + dx * t, z: a.z + dz * t }
}
/** Where two boats are nearest to each other: the way from the second to the first, and how far their sides are apart, which is less than 0 if they overlap. */
export function gap(a: Afloat, b: Afloat) {
  const p = ends(a), q = ends(b), pairs = [...p.map(e => [e, onto(e, q)] as const), ...q.map(e => [onto(e, p), e] as const)]
  let least = Infinity, best = pairs[0]!
  for (const pair of pairs) { const d = Math.hypot(pair[0].x - pair[1].x, pair[0].z - pair[1].z); if (d < least) { least = d; best = pair } }
  // Lines that cross have no way apart, so go by their middles.
  const [from, to] = least > 1e-6 ? best : [a, b], dx = from.x - to.x, dz = from.z - to.z, long = Math.hypot(dx, dz)
  return { x: long ? dx / long : 1, z: long ? dz / long : 0, apart: least - HALF[a.id].wide - HALF[b.id].wide, at: { x: (best[0].x + best[1].x) / 2, z: (best[0].z + best[1].z) / 2 } }
}

/** All the boats in the puddle, oldest first. */
export class Fleet {
  boats: Afloat[] = []
  private time = 0
  private bumps: (At & { strength: number })[] = []

  add(id: BoatId, at: Partial<Place>) { const boat = new Afloat(id, at); this.boats.push(boat); this.touch(boat); return boat }
  touch(boat: Afloat) { boat.touched = ++this.time }
  /** Makes room for one more, if there has to be. Returns the boat that has been left alone longest, which is no longer in the puddle. */
  room() {
    if (this.boats.length < MOST) return
    const oldest = this.boats.reduce((a, b) => a.touched < b.touched ? a : b)
    this.boats = this.boats.filter(b => b !== oldest)
    return oldest
  }
  /** Where a new sheet should lie: just nearer to you than the boat you used last, so that one shows behind it, with half a metre to every other boat. */
  spot(): At {
    const { boats } = this
    if (!boats.length) return { x: 0, z: 0.1 }
    const last = boats.reduce((a, b) => a.touched > b.touched ? a : b), x = last.x - Math.sign(last.x || 1) * 0.35, z = last.z + 0.4
    // There's always room: three boats can't fill the puddle.
    return SPOTS.filter(s => boats.every(b => Math.hypot(b.x - s.x, b.z - s.z) > 0.5)).reduce((a, b) => Math.hypot(a.x - x, a.z - z) < Math.hypot(b.x - x, b.z - z) ? a : b)
  }
  /** Where boats have bumped since this was last called. */
  read() { const { bumps } = this; this.bumps = []; return bumps }

  /** `sheet` is where a sheet is lying, which they keep off. */
  step(sheet?: At, dt = STEP) {
    const { boats } = this
    for (const b of boats) b.step(dt)
    for (let i = 0; i < boats.length; i++) for (let j = 0; j < i; j++) this.nudge(boats[i]!, boats[j]!)
    if (sheet) for (const b of boats) {
      const dx = b.x - sheet.x, dz = b.z - sheet.z, d = Math.hypot(dx, dz) || 1, over = SHEET + HALF[b.id].long - d
      if (over <= 0) continue
      // Firm enough to be out of the way before the sheet is a boat.
      b.v.x += dx / d * over * 8 * dt; b.v.z += dz / d * over * 8 * dt
    }
    boats.forEach(keepIn)
  }
  private nudge(a: Afloat, b: Afloat) {
    const { x, z, apart, at } = gap(a, b)
    if (apart >= 0) return
    a.x -= x * apart / 2; a.z -= z * apart / 2; b.x += x * apart / 2; b.z += z * apart / 2
    const closing = -((a.v.x - b.v.x) * x + (a.v.z - b.v.z) * z)
    if (closing <= 0) return
    const push = closing * (1 + SPRING) / 2
    a.v.x += x * push; a.v.z += z * push; b.v.x -= x * push; b.v.z -= z * push
    if (closing > 0.05) this.bumps.push({ ...at, strength: closing })
  }
}
