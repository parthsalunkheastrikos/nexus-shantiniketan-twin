import { clamp, distToEdge, distToSegment, edges, inPoly } from '../../lib/geo'
import type { P } from '../../data/types'

/**
 * Where the camera is, said the way a person moves it: a point on a horizontal plane, how far away, turned how much, tilted how much.
 * x, z are three.js metres; y is the height of the plane. az 0 looks north. el 90 looks straight down. Angles in radians.
 */
export interface Pose { x: number; y: number; z: number; d: number; az: number; el: number }
export type V3 = [number, number, number]

export const eyeOf = (p: Pose): V3 => {
  const h = Math.cos(p.el) * p.d
  return [p.x + Math.sin(p.az) * h, p.y + Math.sin(p.el) * p.d, p.z + Math.cos(p.az) * h]
}
/** Turns an eye and a look-at point into a pose whose target lies on the plane y = plane. */
export function fromEye(eye: V3, look: V3, plane: number): Pose {
  const v: V3 = [eye[0] - look[0], eye[1] - look[1], eye[2] - look[2]], len = Math.hypot(...v), el = Math.asin(clamp(v[1] / len, 0.05, 1)), az = Math.hypot(v[0], v[2]) < 1e-6 ? 0 : Math.atan2(v[0], v[2])
  const d = (eye[1] - plane) / Math.sin(el)
  return { x: eye[0] - Math.sin(az) * Math.cos(el) * d, y: plane, z: eye[2] - Math.cos(az) * Math.cos(el) * d, d, az, el }
}
/** Scales the whole view about a point, so that the point stays where it is on the screen. */
export function zoomAbout(p: Pose, factor: number, about: { x: number; z: number }): Pose {
  return { ...p, d: p.d * factor, x: about.x + (p.x - about.x) * factor, z: about.z + (p.z - about.z) * factor }
}

export interface Limits {
  outline: P[]; /** how far the target may leave the outline */ margin: number
  minD: number; maxD: number; minEl: number; maxEl: number
  /** the camera stays this far above the plane, clear of every wall */ clear: number
}
/** Keeps the target over the floor, the distance in range and the camera above the walls. */
export function bound(p: Pose, l: Limits): Pose {
  const d = clamp(p.d, l.minD, l.maxD), low = Math.asin(clamp(l.clear / d, 0, 0.98)), el = clamp(p.el, Math.max(l.minEl, low), l.maxEl)
  const [x, n] = nearOutline([p.x, -p.z], l.outline, l.margin)
  return { x, y: p.y, z: -n, d, az: p.az, el }
}
export function nearOutline(p: P, outline: P[], margin: number): P {
  if (inPoly(p, outline)) return p
  const away = distToEdge(p, outline)
  if (away <= margin) return p
  let best: P = p, dBest = Infinity
  for (const [a, b] of edges(outline)) {
    const k = distToSegment(p, a, b)
    if (k >= dBest) continue
    const dx = b[0] - a[0], dy = b[1] - a[1], t = clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1)
    dBest = k; best = [a[0] + dx * t, a[1] + dy * t]
  }
  return [best[0] + ((p[0] - best[0]) * margin) / away, best[1] + ((p[1] - best[1]) * margin) / away]
}
const TAU = Math.PI * 2
/** Shortest way round from one bearing to another. */
export const turnTo = (from: number, to: number) => from + ((((to - from + Math.PI) % TAU) + TAU) % TAU) - Math.PI
/** One smoothing step. Distance eases in proportion, so zooming feels even at every scale. */
export function ease(a: Pose, b: Pose, k: number): Pose {
  const m = (x: number, y: number) => x + (y - x) * k
  return { x: m(a.x, b.x), y: m(a.y, b.y), z: m(a.z, b.z), d: Math.exp(m(Math.log(a.d), Math.log(b.d))), az: m(a.az, turnTo(a.az, b.az)), el: m(a.el, b.el) }
}
export const settled = (a: Pose, b: Pose) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.z - b.z) < a.d * 0.0004 && Math.abs(a.d / b.d - 1) < 0.0006 && Math.abs(turnTo(a.az, b.az) - a.az) < 0.0005 && Math.abs(a.el - b.el) < 0.0005
