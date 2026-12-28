import { route } from '../lib/nav'
import type { LevelId, P } from '../data/types'
import { wake } from './rig'

/** Keys and on-screen arrows held right now, by key code. */
export const walkKeys = new Set<string>()
/** Where a click on the floor sends the walker. */
export const walkPath: { stops: P[] } = { stops: [] }
export function walkTo(level: LevelId, from: P, to: P) {
  const r = route({ level, at: from }, { level, at: to })
  walkPath.stops = r && r.stops.every((s) => s.level === level) ? r.stops.slice(1).map((s) => s.at) : []
  wake(400)
}
/** Set before switching to walk mode to start at a given place. */
export const walkStart: { from: { level: LevelId; at: P; yaw: number } | null } = { from: null }
export const walker: { level: LevelId; at: P } = { level: 'UG', at: [0, 0] }
declare global { interface Window { __walk?: typeof walker } }
if (import.meta.env.DEV && typeof window !== 'undefined') window.__walk = walker
