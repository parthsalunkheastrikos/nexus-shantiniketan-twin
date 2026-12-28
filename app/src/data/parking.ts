import { bearingDir, dist, distToEdge, inPoly, left, mul, add, hash } from '../lib/geo'
import { AREAS, ASSETS, levelById } from './mall'
import type { LevelId, P } from './types'

export interface Bay { at: P; /** direction the car points */ dir: P }
/** The car park block is turned about 12 degrees from the mall grid. */
const AXIS = bearingDir(12.6)

/** Bay layout of a deck: double rows along the block with driving aisles. Bay count per deck is the simulator's split, not a survey. */
function layout(level: LevelId, count: number): Bay[] {
  const deck = AREAS.find((a) => a.level === level && a.kind === 'parking')
  if (!deck) return []
  const across = mul(left(AXIS), -1), cols = levelById.get(level)!.columns, bays: Bay[] = []
  const origin = deck.polygon.reduce((s, p) => (p[0] * across[0] + p[1] * across[1] < s[0] * across[0] + s[1] * across[1] ? p : s))
  // Row pattern across the block, metres from the west edge: bay, aisle, back-to-back bays, aisle, bays.
  for (const [x, face] of [[3.2, 1], [14.3, -1], [19.4, 1], [30.6, -1]] as const) for (let y = -60; y < 70; y += 2.55) {
    const at = add(origin, add(mul(across, x), mul(AXIS, y)))
    if (!inPoly(at, deck.polygon) || distToEdge(at, deck.polygon) < 2.4 || cols.some((c) => dist(c, at) < 1.7)) continue
    bays.push({ at, dir: mul(across, -face) })
  }
  // Same bay order every time, filled from a shuffled list so that a half-full deck looks natural.
  return bays.sort((a, b) => hash(...a.at) - hash(...b.at)).slice(0, count)
}
const cache = new Map<string, Bay[]>()
export function baysOf(zoneId: string): Bay[] {
  let b = cache.get(zoneId)
  if (!b) {
    const z = ASSETS.find((a) => a.id === zoneId)!
    cache.set(zoneId, (b = z.meta?.basement ? basement(Number(z.meta.cars)) : zoneId === 'PK-OPEN' ? [] : layout(z.level, Number(z.meta?.cars ?? 0))))
  }
  return b
}
export const DECKS = ASSETS.filter((a) => a.type === 'parkingZone' && !a.meta?.basement && a.id !== 'PK-OPEN')
export const BASEMENTS = ASSETS.filter((a) => a.type === 'parkingZone' && a.meta?.basement)

/** The basements are not on the published plans. This is a schematic grid with the right number of bays. */
export const BASEMENT_PLATE = { x0: -48, x1: 54, y0: -34, y1: 46 }
function basement(count: number): Bay[] {
  const bays: Bay[] = []
  for (let y = -31; y <= 44 && bays.length < count; y += 8.2) for (const [dy, f] of [[0, -1], [5, 1]] as const) {
    if (y + dy > 44) continue
    for (let x = -45.5; x <= 52 && bays.length < count; x += 2.55) if (Math.abs(((x + 45.5) / 2.55) % 9 - 8) > 0.5) bays.push({ at: [x, y + dy], dir: [0, f] })
  }
  return bays.sort((a, b) => hash(...a.at) - hash(...b.at))
}
/** World height of basement plate i (0 = B1). Spread out with the exploded view: its lower ground floor stands 45 m down. */
export const basementY = (i: number, exploded: boolean) => (exploded ? -50.4 - (i + 1) * 17 : -5.4 - (i + 1) * 3.6 - i * 0.2)
