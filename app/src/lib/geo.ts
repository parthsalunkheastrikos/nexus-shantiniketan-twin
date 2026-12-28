import type { P } from '../data/types'

/** Plane geometry in metres. Pure functions, no three.js. */
export const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1]]
export const add = (a: P, b: P): P => [a[0] + b[0], a[1] + b[1]]
export const mul = (a: P, k: number): P => [a[0] * k, a[1] * k]
export const dist = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1])
export const lerp = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
export const unit = (a: P): P => { const l = Math.hypot(a[0], a[1]) || 1; return [a[0] / l, a[1] / l] }
/** Left-hand normal: for a counter-clockwise polygon this points inside. */
export const left = (d: P): P => [-d[1], d[0]]
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export function inPoly([x, y]: P, poly: P[]) {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}
export function signedArea(poly: P[]) {
  let s = 0
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) s += poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1]
  return s / 2
}
export const polyArea = (poly: P[]) => Math.abs(signedArea(poly))
export const ccw = (poly: P[]) => (signedArea(poly) < 0 ? [...poly].reverse() : poly)

export function bbox(poly: P[]) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const [x, y] of poly) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y) }
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 }
}
export const edges = (poly: P[]): [P, P][] => poly.map((p, i) => [p, poly[(i + 1) % poly.length]])

export function distToSegment(p: P, a: P, b: P) {
  const d = sub(b, a), l2 = d[0] * d[0] + d[1] * d[1]
  const t = l2 ? clamp(((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / l2, 0, 1) : 0
  return Math.hypot(p[0] - a[0] - d[0] * t, p[1] - a[1] - d[1] * t)
}
export const distToEdge = (p: P, poly: P[]) => edges(poly).reduce((m, [a, b]) => Math.min(m, distToSegment(p, a, b)), Infinity)

export function gridIn(poly: P[], step: number): P[] {
  const b = bbox(poly), out: P[] = []
  for (let y = b.y0 + step / 2; y < b.y1; y += step) for (let x = b.x0 + step / 2; x < b.x1; x += step) if (inPoly([x, y], poly)) out.push([x, y])
  return out
}
/** A point well inside the polygon, also when it is concave. */
export function interior(poly: P[]): P {
  const b = bbox(poly)
  const pts = gridIn(poly, Math.max(0.2, Math.min(b.w, b.h) / 9))
  let best: P = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2], bestD = -1
  for (const p of pts) { const d = distToEdge(p, poly); if (d > bestD + 1e-6) { best = p; bestD = d } }
  return best
}
/** Parameters (t along p->p+r, u along q->q+s) where two segments cross, or null. */
export function crossing(p: P, p2: P, q: P, q2: P): { t: number; u: number } | null {
  const r = sub(p2, p), s = sub(q2, q), den = r[0] * s[1] - r[1] * s[0]
  if (Math.abs(den) < 1e-9) return null
  const w = sub(q, p), t = (w[0] * s[1] - w[1] * s[0]) / den, u = (w[0] * r[1] - w[1] * r[0]) / den
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? { t, u } : null
}
export const rotate = ([x, y]: P, rad: number): P => [x * Math.cos(rad) - y * Math.sin(rad), x * Math.sin(rad) + y * Math.cos(rad)]
/** Unit vector for a compass bearing (0 = north, 90 = east). */
export const bearingDir = (deg: number): P => [Math.sin((deg * Math.PI) / 180), Math.cos((deg * Math.PI) / 180)]

/** Deterministic 0..1 value for layout variation. Never used for telemetry. */
export function hash(...n: number[]) {
  let h = 2166136261
  for (const v of n) { h ^= Math.round(v * 100) | 0; h = Math.imul(h, 16777619); h ^= h >>> 13 }
  h = Math.imul(h ^ (h >>> 15), 2246822507)
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296
}
