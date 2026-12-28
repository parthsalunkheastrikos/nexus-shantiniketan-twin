import { create } from 'zustand'
import { inPoly } from '../lib/geo'
import { api } from './client'
import { useLive } from './liveStore'
import type { Entrance, LevelId, P, Zone } from './types'

export const useZones = create<{ zones: Zone[]; entrances: Entrance[] }>()(() => ({ zones: [], entrances: [] }))
let asked = false
/** Zones never change, so they are read once, as soon as the simulator answers. */
useLive.subscribe((s) => {
  if (s.link !== 'live' || asked) return
  asked = true
  api.zones().then((z) => useZones.setState(z), () => { asked = false })
})
export function zoneAt(zones: Zone[], level: LevelId, at: P): Zone | undefined {
  const here = zones.filter((z) => z.level === level)
  return here.find((z) => z.kind !== 'retail' && inPoly(at, z.polygon)) ?? here.find((z) => inPoly(at, z.polygon))
}
