import { dist, interior } from '../lib/geo'
import { ASSETS } from './mall'
import type { Asset, LevelId, P, Unit } from './types'

const cameras = ASSETS.filter((a) => a.type === 'camera' && !a.meta?.basement)
/** Cameras near a point that also face it. Positions are assumed, so this is a likely view, not a survey. */
export function camerasFor(level: LevelId, at: P, limit = 4, reach = 24): Asset[] {
  return cameras.filter((c) => c.level === level).map((c) => {
    const d = dist(c.at, at), bearing = (Math.atan2(at[0] - c.at[0], at[1] - c.at[1]) * 180) / Math.PI
    const off = Math.abs(((bearing - (c.heading ?? 0) + 540) % 360) - 180)
    return { c, score: d + (off > 50 ? off * 0.25 : 0), d, off }
  }).filter((x) => x.d < reach && (x.off < 75 || x.d < 5)).sort((a, b) => a.score - b.score).slice(0, limit).map((x) => x.c)
}
export const unitDoor = (u: Unit): P => {
  const run = u.frontage[0]
  return run ? [(run[0][0] + run[1][0]) / 2, (run[0][1] + run[1][1]) / 2] : interior(u.polygon)
}
