import { levelById, LEVELS, levelIndex } from '../data/mall'
import type { LevelId, P } from '../data/types'
import { crossing, dist, distToSegment, inPoly } from '../lib/geo'
import { navGrid, nearestCell } from '../lib/nav'
import { type Escalator, ESCALATORS, levelContext } from './build/context'

export interface Walker { level: LevelId; at: P; /** height above the level floor */ h: number; ride: { e: Escalator; s: number; up: boolean } | null }
const RIDE_SPEED = 1.1, BODY = 0.32

export function startOf(level: LevelId, at: P): Walker {
  const g = navGrid(level), i = nearestCell(g, at, 30)
  return { level, at: i < 0 ? at : [g.x0 + (i % g.cols) + 0.5, g.y0 + Math.floor(i / g.cols) + 0.5], h: 0, ride: null }
}
/** The blossom tree on the event floor (placed in scene/Props). */
export const BLOSSOM: { level: LevelId; at: P; radius: number } = { level: 'UG', at: [0, -6.6], radius: 2 }
/** The Incube joins the lower and the upper ground floor: twelve tiers between these two lines (n). */
const FOOT = 29.6, TOP = 15.4
const onSteps = (level: LevelId, p: P) => level === 'LG' && p[0] > -7.8 && p[0] < 7.6 && p[1] < FOOT + 0.6 && p[1] > TOP - 0.4
/** Floor you can stand on: public space, or the inside of an open shop. Never a void, never through a wall. */
function free(level: LevelId, from: P, to: P) {
  const ctx = levelContext(levelById.get(level)!)
  if (!inPoly(to, ctx.level.outline) || ctx.isVoid(to)) return false
  if (!ctx.walkable(to) && !ctx.inUnit(to) && !onSteps(level, to)) return false
  if (ctx.units.some((u) => u.kiosk && u.id !== 'UG-TOASTINA' && inPoly(to, u.polygon))) return false
  if (level === BLOSSOM.level && dist(to, BLOSSOM.at) < BLOSSOM.radius) return false
  if (ctx.level.columns.some((c) => Math.abs(c[0] - to[0]) < 0.45 + BODY && Math.abs(c[1] - to[1]) < 0.45 + BODY)) return false
  return [...ctx.partitions, ...ctx.exterior].every(([a, b]) => !crossing(from, to, a, b) && (distToSegment(to, a, b) > BODY || distToSegment(to, a, b) > distToSegment(from, a, b)))
}
/** Moves the walker by a plan vector, sliding along walls and stepping onto escalators. */
export function step(w: Walker, d: P, dt: number) {
  if (w.ride) { ride(w, dt); return }
  const board = ESCALATORS.find((e) => e.to && e.to.id !== e.from.id && ((e.from.id === w.level && near(w.at, e.low, d, e, 1)) || (e.to.id === w.level && near(w.at, e.high, d, e, -1))))
  if (board) { const up = board.from.id === w.level; w.ride = { e: board, s: 0, up }; if (!up) { w.h = board.from.height; w.level = board.from.id } return }
  // From the top of the steps, walking north goes down to the stage.
  if (w.level === 'UG' && Math.abs(w.at[0]) < 7.4 && w.at[1] > 10.2 && w.at[1] < 11.3 && d[1] > Math.abs(d[0])) { w.level = 'LG'; w.at = [w.at[0], TOP + 0.3]; w.h = 5.3; return }
  for (const m of [d, [d[0], 0], [0, d[1]]] as P[]) {
    const to: P = [w.at[0] + m[0], w.at[1] + m[1]]
    if (!(m[0] || m[1]) || !free(w.level, w.at, to)) continue
    w.at = to
    w.h = onSteps(w.level, to) ? Math.min(1, Math.max(0, (FOOT - to[1]) / (FOOT - TOP))) * 5.4 : 0
    if (w.level === 'LG' && onSteps('LG', to) && to[1] < TOP) { w.level = 'UG'; w.h = 0; w.at = [to[0], 10.4] }
    return
  }
}
function near(at: P, end: P, d: P, e: Escalator, sign: number) {
  return dist(at, end) < 1.15 && (d[0] * e.dir[0] + d[1] * e.dir[1]) * sign > 0.4 * Math.hypot(d[0], d[1]) && Math.hypot(d[0], d[1]) > 0
}
function ride(w: Walker, dt: number) {
  const r = w.ride!, len = dist(r.e.low, r.e.high) + 2.4
  r.s += RIDE_SPEED * 1.6 * dt
  const t = Math.min(1, r.s / len), along = (r.up ? t : 1 - t) * len - 1.2, inner = Math.max(0, Math.min(1, (along - 1.1) / (len - 2.4 - 2.2)))
  w.at = [r.e.low[0] + r.e.dir[0] * along, r.e.low[1] + r.e.dir[1] * along]
  w.h = r.e.y0 + (r.e.y1 - r.e.y0) * inner
  if (t < 1) return
  if (r.up) { w.level = LEVELS[levelIndex(r.e.from.id) + 1].id }
  w.h = 0
  w.ride = null
  const settled = startOf(w.level, w.at)
  if (dist(settled.at, w.at) < 6) w.at = settled.at
}
