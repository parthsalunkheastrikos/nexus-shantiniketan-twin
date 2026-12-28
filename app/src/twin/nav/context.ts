import { create } from 'zustand'
import { LEVELS, levelById, levelIndex } from '../../data/mall'
import type { LevelId, P } from '../../data/types'
import { distToEdge, inPoly } from '../../lib/geo'
import { offsetPoly } from '../../lib/offset'
import { useTwin } from '../../state/store'
import type { Limits, V3 } from './pose'

/** What a plain drag does. `auto` follows the view: move over a floor, turn around the building. */
export const useNav = create<{ drag: 'auto' | 'move' | 'turn'; help: boolean; /** offer of the next view, while someone keeps zooming out */ offer: string | null; /** as close as it gets: offer to go on by foot */ close: boolean }>()(() => ({ drag: 'auto', help: false, offer: null, close: false }))
export const dragMoves = () => { const d = useNav.getState().drag; return d === 'auto' ? useTwin.getState().view === 'level' : d === 'move' }

const UG = levelById.get('UG')!.outline, SHELL = offsetPoly(UG, 5)
/** Everything a person may want to look at from outside: the building and the roads around it. */
const SITE: P[] = [[-190, -130], [150, -130], [150, 110], [-190, 110]]

/** Limits for the current view. `frame` is the distance at which the whole subject fits the screen. */
export function limitsFor(frame: number): Limits {
  const s = useTwin.getState(), far = frame * 2
  if (s.view === 'exterior') return { outline: SITE, margin: 0, minD: 14, maxD: Math.min(520, far), minEl: 0.09, maxEl: 1.56, clear: 5 }
  if (s.view === 'exploded') return { outline: UG, margin: 40, minD: 30, maxD: far, minEl: 0.12, maxEl: 1.56, clear: 3 }
  return { outline: levelById.get(s.level)!.outline, margin: 10, minD: 7, maxD: far, minEl: 0.24, maxEl: 1.56, clear: 2.7 }
}
/** True when a camera position would be inside the building or closer than 5 m to it. */
export const insideShell = ([x, y, z]: V3) => y < 31 && (inPoly([x, -z], SHELL) || distToEdge([x, -z], SHELL) < 0.2)

/** Where a ray meets the outside of the building, as a box following its outline. */
export function hitShell(o: V3, d: V3): { t: number; level: LevelId } | null {
  let best = Infinity
  for (let i = 0; i < UG.length; i++) {
    const a = UG[i], b = UG[(i + 1) % UG.length], rx = d[0], ry = -d[2], sx = b[0] - a[0], sy = b[1] - a[1], den = rx * sy - ry * sx
    if (Math.abs(den) < 1e-9) continue
    const wx = a[0] - o[0], wy = a[1] + o[2], t = (wx * sy - wy * sx) / den, u = (wx * ry - wy * rx) / den, y = o[1] + d[1] * t
    if (t > 0 && u >= 0 && u <= 1 && y > -5.4 && y < 26 && t < best) best = t
  }
  if (d[1] < 0) { const t = (25.6 - o[1]) / d[1]; if (t > 0 && t < best && inPoly([o[0] + d[0] * t, -(o[2] + d[2] * t)], UG)) best = t }
  if (best === Infinity) return null
  const y = o[1] + d[1] * best, roof = y > 24.4
  return { t: best, level: roof ? '4F' : [...LEVELS].reverse().find((l) => l.floor <= y + 0.01 && levelIndex(l.id) < 6)?.id ?? 'LG' }
}
