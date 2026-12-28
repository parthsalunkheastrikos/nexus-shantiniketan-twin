import { isActive, useLive } from '../server/liveStore'
import type { Incident } from '../server/types'
import { api } from '../server/client'
import { fly, flyTo, setMode, useTwin } from '../state/store'

/** The story this browser started. Only that one may set the clock speed. */
export const story: { running: string | null } = { running: null }
type Shot = { eye: [number, number, number]; look: [number, number, number] }
/** Camera positions for the car park entry, from the south-west where the main road, the drum and Entry 2 are all in view. */
const ENTRY: Record<'barrier' | 'queue' | 'road' | 'signs', Shot> = {
  barrier: { eye: [-112, 9, 14], look: [-86, -4, 1] },
  queue: { eye: [-138, 30, 52], look: [-88, -5, 14] },
  road: { eye: [-150, 44, 118], look: [-84, -6, 28] },
  signs: { eye: [-118, 12, 66], look: [-88, -2, 28] },
}
const BEATS: Record<string, keyof typeof ENTRY> = { 'barrier-fault': 'barrier', 'queue-begins': 'queue', detected: 'road', 'signs-turned': 'signs', 'security-at-gate': 'queue', 'barrier-working': 'barrier', closed: 'road' }

const entry = (shot: keyof typeof ENTRY) => { useTwin.setState({ view: 'exterior', selected: null, focus: null }); flyTo(ENTRY[shot]) }

/** Shows the place of an incident in the way that explains the step on screen. */
export function showIncident(i: Incident, step: 'what' | 'when' | 'how' | 'tackle' | 'prevent' = 'what') {
  if (!i.location) return
  if (i.category === 'parking') {
    if (step === 'how') { setMode('parking'); useTwin.setState({ view: 'exploded', panel: 'incident', selected: null }); fly({ kind: 'frame' }) }
    else entry(step === 'tackle' ? 'signs' : step === 'when' ? 'queue' : 'road')
    return
  }
  useTwin.setState({ view: 'level', level: i.location.level, selected: null, focus: null })
  // A power failure is explained by the building layer: what runs on diesel and what was switched down.
  if (i.scenarioId === 'power-failure') useTwin.setState({ mode: 'energy', buildingTab: 'power', energyView: 'follows' })
  else if (i.category === 'security' || i.category === 'safety') useTwin.setState({ mode: 'video' })
  fly({ kind: 'point', level: i.location.level, at: i.location.at, distance: step === 'how' ? 75 : 38 })
}

/** Follows running incidents: flies there when one opens, and beat by beat through the parking story. */
export function bindDirector() {
  const seen = new Map<string, number>(), known = new Set<string>()
  let ready = false
  return useLive.subscribe((l, p) => {
    if (l.incidents === p.incidents) return
    // A reset starts the numbering again: forget what is gone, or a replayed story would look like an old one.
    const here = new Set(l.incidents.map((i) => i.id))
    for (const id of known) if (!here.has(id)) { known.delete(id); seen.delete(id); if (useTwin.getState().incidentId === id) useTwin.setState({ incidentId: null, panel: useTwin.getState().panel === 'incident' ? 'none' : useTwin.getState().panel }) }
    for (const i of l.incidents) {
      const beats = i.beats?.length ?? 0, before = seen.get(i.id) ?? 0, fresh = !known.has(i.id)
      seen.set(i.id, beats); known.add(i.id)
      if (!ready || i.archived) continue
      const s = useTwin.getState(), mine = s.incidentId === i.id && s.panel === 'incident'
      if (fresh && isActive(i) && s.panel !== 'incident') { useTwin.setState({ incidentId: i.id, panel: 'incident', selected: null, tour: false }); if (i.category !== 'parking') showIncident(i) }
      if (i.category === 'parking' && beats > before && (fresh || mine) && s.follow) { const shot = BEATS[i.beats![beats - 1].key]; if (shot) entry(shot)
        // Fast up to the alert, slower while people act, so that there is time to talk.
        const pace = { detected: 10, closed: 1 }[i.beats![beats - 1].key] as 10 | 1 | undefined
        if (pace && story.running === i.id) void api.sim({ speed: pace }) }
    }
    ready = true
  })
}
