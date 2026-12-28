// Plane geometry on [e, n] points in metres. Pure, no Node imports (the seeder may run in a browser).

/** @typedef {[number, number]} P */

/** Even-odd test. @param {P} p @param {P[]} poly */
export function inPoly([x, y], poly) {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]
    const [xj, yj] = poly[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

/** Unsigned area in square metres. @param {P[]} poly */
export function area(poly) {
  let sum = 0
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) sum += poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1]
  return Math.abs(sum) / 2
}

/** @param {P[]} poly */
export function bbox(poly) {
  const es = poly.map((p) => p[0])
  const ns = poly.map((p) => p[1])
  return { minE: Math.min(...es), maxE: Math.max(...es), minN: Math.min(...ns), maxN: Math.max(...ns) }
}

/** @param {P} a @param {P} b */
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])

/** Mean of a point set (not the polygon centroid). @param {P[]} points @returns {P} */
export const mean = (points) => [
  points.reduce((s, p) => s + p[0], 0) / points.length,
  points.reduce((s, p) => s + p[1], 0) / points.length,
]

/** Shortest distance from a point to a polygon's edge. @param {P} p @param {P[]} poly */
export function distToEdge([x, y], poly) {
  let best = Infinity
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[j]
    const dx = poly[i][0] - ax
    const dy = poly[i][1] - ay
    const len2 = dx * dx + dy * dy
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len2))
    best = Math.min(best, Math.hypot(x - ax - t * dx, y - ay - t * dy))
  }
  return best
}

/** Clip a polygon to minE <= e <= maxE (Sutherland-Hodgman). @param {P[]} poly @returns {P[]} */
export function clipEast(poly, minE, maxE) {
  const half = (points, keep, at) => {
    /** @type {P[]} */
    const out = []
    points.forEach((cur, i) => {
      const prev = points[(i + points.length - 1) % points.length]
      const cross = () => [at, prev[1] + ((cur[1] - prev[1]) * (at - prev[0])) / (cur[0] - prev[0])]
      if (keep(cur)) {
        if (!keep(prev)) out.push(cross())
        out.push(cur)
      } else if (keep(prev)) out.push(cross())
    })
    return out
  }
  const left = half(poly, (p) => p[0] >= minE, minE)
  return half(left, (p) => p[0] <= maxE, maxE)
}

/** Regular grid of points covering a polygon's bounding box and lying inside it. @param {P[]} poly @returns {P[]} */
export function gridIn(poly, step) {
  const b = bbox(poly)
  /** @type {P[]} */
  const out = []
  for (let n = b.minN + step / 2; n < b.maxN; n += step) {
    for (let e = b.minE + step / 2; e < b.maxE; e += step) if (inPoly([e, n], poly)) out.push([e, n])
  }
  return out
}

/** A point well inside the polygon, also for concave shapes. @param {P[]} poly @returns {P} */
export function interior(poly) {
  const b = bbox(poly)
  const step = Math.max(0.2, Math.min(b.maxE - b.minE, b.maxN - b.minN) / 9)
  const points = gridIn(poly, step)
  if (!points.length) return mean(poly)
  return points.reduce((best, p) => (distToEdge(p, poly) > distToEdge(best, poly) + 1e-9 ? p : best))
}

/**
 * Farthest-point sampling: n well-spread points from the candidates, away from the ones already used.
 * @param {P[]} candidates @param {number} n @param {P[]} used @returns {P[]}
 */
export function spread(candidates, n, used = []) {
  const gap = candidates.map((c) => used.reduce((m, u) => Math.min(m, dist(c, u)), 1e6))
  /** @type {P[]} */
  const out = []
  while (out.length < n) {
    let best = -1
    for (let i = 0; i < candidates.length; i++) if (gap[i] > 1e-6 && (best < 0 || gap[i] > gap[best])) best = i
    if (best < 0) throw new Error(`Cannot place ${n} distinct points on ${candidates.length} candidates`)
    const p = candidates[best]
    out.push(p)
    for (let i = 0; i < candidates.length; i++) gap[i] = Math.min(gap[i], dist(candidates[i], p))
  }
  return out
}

/** Nearest candidate to a target. @param {P[]} candidates @param {P} target @returns {P} */
export function nearest(candidates, target) {
  if (!candidates.length) throw new Error('No candidate points')
  return candidates.reduce((best, p) => (dist(p, target) < dist(best, target) ? p : best))
}

/** Round a point to centimetres. @param {P} p @returns {P} */
export const round2 = ([e, n]) => [Math.round(e * 100) / 100, Math.round(n * 100) / 100]
