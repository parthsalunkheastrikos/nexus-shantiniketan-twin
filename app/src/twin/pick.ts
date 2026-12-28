import type { P } from '../data/types'
import { inPoly, left } from '../lib/geo'
import { type Escalator, ESCALATORS, type LevelContext } from './build/context'

export type Vec3 = [number, number, number]
export interface PickLevel { ctx: LevelContext; /** world height of the floor right now */ y: number; /** wall height right now */ cut: number; /** shopfront height right now */ front: number }
export interface Hit { /** the ray met a floor, not a wall */ floor: boolean; t: number; id: string | null; level: string; point: Vec3 }

/** The room, shop or kiosk at a point of the plan. Shops win over the hall they stand in. */
export function objectAt(ctx: LevelContext, p: P): string | null {
  const u = ctx.inUnit(p)
  if (u) {
    if (/Cinepolis/.test(u.name) || u.id === 'LG-014') { const a = ctx.areas.find((x) => (x.kind === 'auditorium' || x.kind === 'liftCore' || x.kind === 'escalator') && inPoly(p, x.polygon)); if (a) return a.id }
    return u.id
  }
  const small = ctx.areas.filter((a) => a.kind !== 'atriumVoid' && !a.id.endsWith('RAMP-CORE') && inPoly(p, a.polygon))
  const order = ['liftCore', 'toilet', 'stair', 'auditorium', 'office', 'service', 'pool', 'garden', 'seating', 'steps', 'bridge', 'lobby', 'passage', 'outdoor', 'ramp', 'parking']
  return small.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))[0]?.id ?? null
}

/**
 * Exact pick against the plan itself: floors, cut walls, shopfronts and escalators. No scene graph involved, so it gives the
 * same answer whether a level is drawn from mall.json or from a Blender file, and it doubles as the label occlusion test.
 */
export function pickRay(o: Vec3, d: Vec3, levels: PickLevel[]): Hit | null {
  let best: Hit | null = null
  const offer = (t: number, id: string | null, level: string, floor = false) => {
    if (t > 0.05 && (!best || t < best.t)) best = { floor, t, id, level, point: [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t] }
  }
  for (const { ctx, y, cut, front } of levels) {
    const at = (t: number): P => [o[0] + d[0] * t, -(o[2] + d[2] * t)]
    const h = (t: number) => o[1] + d[1] * t - y
    const wall = (a: P, b: P, top: number, id: (p: P) => string | null) => {
      const t = crossVertical(o, d, a, b)
      if (t === null) return
      const z = h(t)
      if (z >= 0 && z <= top) offer(t, id(at(t)), ctx.level.id)
    }
    const near = (p: P) => objectAt(ctx, [p[0] - d[0] * 0.3, p[1] + d[2] * 0.3])
    for (const [a, b] of ctx.partitions) wall(a, b, cut, near)
    for (const [a, b] of ctx.exterior) wall(a, b, cut, near)
    for (const u of ctx.units) for (const [a, b] of u.kiosk ? kioskSides(u.polygon) : u.frontage) wall(a, b, u.kiosk ? 1.05 : front, () => u.id)
    if (Math.abs(d[1]) > 1e-6) {
      const t = (y - o[1]) / d[1], p = at(t)
      if (t > 0 && inPoly(p, ctx.level.outline) && !ctx.isVoid(p)) offer(t, objectAt(ctx, p), ctx.level.id, true)
    }
    for (const e of ESCALATORS) if (e.from.id === ctx.level.id) { const t = hitEscalator(o, d, e, y); if (t !== null && !ctx.inUnit(at(t))?.kiosk) offer(t, e.area.id, ctx.level.id) } // a kiosk tucked under the incline stays clickable
  }
  return best
}
const kioskSides = (poly: P[]): [P, P][] => poly.map((p, i) => [p, poly[(i + 1) % poly.length]])

function crossVertical(o: Vec3, d: Vec3, a: P, b: P): number | null {
  const rx = d[0], ry = -d[2], sx = b[0] - a[0], sy = b[1] - a[1], den = rx * sy - ry * sx
  if (Math.abs(den) < 1e-9) return null
  const wx = a[0] - o[0], wy = a[1] + o[2], t = (wx * sy - wy * sx) / den, u = (wx * ry - wy * rx) / den
  return t > 0 && u >= 0 && u <= 1 ? t : null
}
/** Escalators are treated as a band 1 m deep along their incline. */
function hitEscalator(o: Vec3, d: Vec3, e: Escalator, y: number): number | null {
  const side = left(e.dir), len = Math.hypot(e.high[0] - e.low[0], e.high[1] - e.low[1])
  let best: number | null = null
  for (const lift of [0.1, 1]) {
    // plane: height = y0 + slope * distance along
    const slope = (e.y1 - e.y0) / len, along = (x: number, n: number) => (x - e.low[0]) * e.dir[0] + (n - e.low[1]) * e.dir[1]
    const f0 = o[1] - y - lift - e.y0 - slope * along(o[0], -o[2]), f1 = d[1] - slope * (d[0] * e.dir[0] - d[2] * e.dir[1])
    if (Math.abs(f1) < 1e-9) continue
    const t = -f0 / f1, x = o[0] + d[0] * t, n = -(o[2] + d[2] * t), s = along(x, n), w = Math.abs((x - e.low[0]) * side[0] + (n - e.low[1]) * side[1])
    if (t > 0 && s >= 0 && s <= len && w <= e.width / 2 + 0.15 && (best === null || t < best)) best = t
  }
  return best
}

/** True when nothing stands between the eye and a point. */
export function visible(eye: Vec3, target: Vec3, levels: PickLevel[], slack = 0.6) {
  const d: Vec3 = [target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]], len = Math.hypot(...d)
  const hit = pickRay(eye, [d[0] / len, d[1] / len, d[2] / len], levels)
  return !hit || hit.t > len - slack
}
