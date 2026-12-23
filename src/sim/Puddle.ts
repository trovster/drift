/** Half as wide and half as deep as the puddle, in metres. Its middle is at 0, 0. x runs to the right of the picture and z towards you. */
export const PUDDLE = { x: 2.15, z: 1.35 }
/** The middle of a boat never gets further out than this, so its ends stay in the water. */
export const EDGE = 0.86
/** How much of the way out is shallow. */
const SHORE = 0.22
/** m/s² that eases a boat back in. */
const EASE = 0.4

/** How far the uneven edge is, one way round, compared with a plain oval. */
export const wobble = (angle: number) => 1 + 0.09 * Math.sin(angle * 3 + 1) + 0.06 * Math.sin(angle * 5) + 0.03 * Math.sin(angle * 9 + 2)
/** How far out a place is: 0 in the middle to 1 at the edge. */
export function out(x: number, z: number) {
  const u = x / PUDDLE.x, v = z / PUDDLE.z
  return Math.hypot(u, v) / wobble(Math.atan2(v, u))
}
/** The shallows take away the speed towards the edge, all of it by `EDGE`, and ease the boat back in. `v` changes. */
export function shallows(x: number, z: number, v: { x: number; z: number }, dt: number) {
  const near = Math.min(1, (out(x, z) - (EDGE - SHORE)) / SHORE)
  if (near <= 0) return
  // Square to the edge, which isn't the same as away from the middle.
  const e = 1e-3, gx = out(x + e, z) - out(x - e, z), gz = out(x, z + e) - out(x, z - e), long = Math.hypot(gx, gz), nx = gx / long, nz = gz / long
  const less = Math.max(0, v.x * nx + v.z * nz) * near + near * EASE * dt
  v.x -= nx * less; v.z -= nz * less
}
/** Puts something that has been shoved out of the puddle back at its edge. */
export function keepIn(at: { x: number; z: number }) {
  const over = out(at.x, at.z) / EDGE
  if (over > 1) { at.x /= over; at.z /= over }
}
