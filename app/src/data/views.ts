import { bearingDir, inPoly } from '../lib/geo'
import { levelContext } from '../twin/build/context'
import { pickRay } from '../twin/pick'
import { ASSETS, levelById, LEVEL_IDS, UNITS } from './mall'
import type { Asset, LevelId } from './types'

const cache = new Map<LevelId, Asset[]>(), UNIT_IDS = new Set(UNITS.map((u) => u.id))
/** Decks and yards are mostly empty floor: nothing to put on a first wall. */
const BARE = new Set(['parking', 'ramp', 'service', 'stair', 'outdoor'])
/** Cameras of a floor with something to look at, the longest clear view first. Assumed positions sometimes face a wall. */
export function goodViews(level: LevelId): Asset[] {
  const hit = cache.get(level)
  if (hit) return hit
  const ctx = levelContext(levelById.get(level)!), floor = [{ ctx, y: 0, cut: 99, front: 4 }]
  const list = ASSETS.filter((a) => a.type === 'camera' && a.level === level && !a.meta?.basement && a.meta?.view !== 'backOfHouse' && a.meta?.view !== 'parking' && !ctx.areas.some((r) => BARE.has(r.kind) && inPoly(a.at, r.polygon))).map((a) => {
    // Look through the picture: how far does it reach, and how many different shops are in it?
    const hits = [-34, -24, -14, -5, 5, 14, 24, 34].map((off) => { const d = bearingDir((a.heading ?? 0) + off); return pickRay([a.at[0], 1.6, -a.at[1]], [d[0], 0, -d[1]], floor) })
    const reach = hits.map((h) => Math.min(30, h?.t ?? 30)), shops = new Set(hits.filter((h) => h && h.t > 3 && UNIT_IDS.has(h.id ?? '')).map((h) => h!.id)).size
    // Without a single shop in sight it is a picture of concrete, however far it reaches.
    const empty = shops === 0 && a.meta?.view !== 'entrance' ? -100 : 0
    return { a, score: empty + (reach[3] + reach[4]) / 2 + reach.reduce((x, y) => x + y, 0) / 12 + shops * 6 + (a.meta?.view === 'entrance' ? 6 : a.meta?.view === 'escalator' ? 4 : 0) }
  }).sort((x, y) => y.score - x.score).map((x) => x.a)
  cache.set(level, list)
  return list
}
/** A first wall: the best views of every floor in turn. */
export function firstWall(n: number): string[] {
  const floors: LevelId[] = ['UG', 'LG', 'TF', 'FF', 'SF', '4F'], out: string[] = []
  for (let i = 0; out.length < n; i++) { const f = floors[i % floors.length], c = goodViews(f)[Math.floor(i / floors.length) * 3]; if (c) out.push(c.id); if (i > 200) break }
  return out
}
export const CAMERAS = ASSETS.filter((a) => a.type === 'camera').sort((a, b) => LEVEL_IDS.indexOf(a.level) - LEVEL_IDS.indexOf(b.level) || a.id.localeCompare(b.id))
