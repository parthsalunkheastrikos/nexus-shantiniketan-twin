import type { P } from '../data/types'
import { add, ccw, left, mul, sub, unit } from './geo'

/** Moves every edge of a polygon outwards by d and joins them with mitres (limited, so sharp corners do not spike). */
export function offsetPoly(poly: P[], d: number): P[] {
  const ring = ccw(poly), n = ring.length
  return ring.map((p, i) => {
    const a = unit(sub(p, ring[(i + n - 1) % n])), b = unit(sub(ring[(i + 1) % n], p))
    const na = mul(left(a), -1), nb = mul(left(b), -1), m = add(na, nb), k = (m[0] * m[0] + m[1] * m[1]) / 2
    return add(p, mul(m, d / Math.max(k, 0.35)))
  })
}
