export type V3 = [number, number, number]
export interface Pose { eye: V3; look: V3 }
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const mix = (a: V3, b: V3, k: number): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]

/**
 * Camera pose that makes a set of points fill the free part of the screen, seen from a given direction.
 * tanX and tanY are half the free width and height at distance 1.
 */
export function fitPoints(points: V3[], azimuthDeg: number, elevationDeg: number, tanX: number, tanY: number): Pose {
  const a = (azimuthDeg * Math.PI) / 180, e = (elevationDeg * Math.PI) / 180
  const back: V3 = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)]
  const right: V3 = [Math.cos(a), 0, -Math.sin(a)]
  const up: V3 = [-Math.sin(a) * Math.sin(e), Math.cos(e), -Math.cos(a) * Math.sin(e)]
  let look = points.reduce<V3>((s, p) => mix(s, p, 1 / points.length), [0, 0, 0]), d = 100
  for (let i = 0; i < 30; i++) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
    for (const p of points) {
      const r: V3 = [p[0] - look[0], p[1] - look[1], p[2] - look[2]], z = Math.max(1, d - dot(r, back))
      const x = dot(r, right) / z, y = dot(r, up) / z
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y)
    }
    look = mix(mix(look, right, ((x0 + x1) / 2) * d), up, ((y0 + y1) / 2) * d)
    d *= Math.max((x1 - x0) / (2 * tanX), (y1 - y0) / (2 * tanY)) ** 0.8
  }
  return { look, eye: mix(look, back, d) }
}
