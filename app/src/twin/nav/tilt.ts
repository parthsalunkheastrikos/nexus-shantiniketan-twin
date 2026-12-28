import type { Pose } from './pose'

const RAD = Math.PI / 180
/** Tilt at the closest distance, and the range over which it eases in (metres). */
export const LOW = 20 * RAD, NEAR_D = 9, FAR_D = 45
const share = (d: number) => { const t = Math.min(1, Math.max(0, (d - NEAR_D) / (FAR_D - NEAR_D))); return t * t * (3 - 2 * t) }

/** The closer, the flatter: from a plan view to a look along the corridor. `base` is the tilt from far away. */
export const tiltFor = (d: number, base: number) => LOW + (base - LOW) * share(d)
/** The far tilt that belongs to a pose already close in, so that zooming on from there starts without a jump. */
export function baseFor(p: Pick<Pose, 'd' | 'el'>, usual: number) {
  const s = share(p.d)
  return s < 0.08 ? usual : Math.min(75 * RAD, Math.max(35 * RAD, LOW + (p.el - LOW) / s))
}
/** Very close, the lens opens and the gaze lifts to eye height, as when standing there. Store framings stay beyond this range. */
const nearby = (d: number) => { const t = Math.min(1, Math.max(0, (16 - d) / 8)); return t * t * (3 - 2 * t) }
export const lensFor = (d: number, far: number) => far + (52 - far) * nearby(d)
export const gazeFor = (d: number) => 1.5 * nearby(d)
