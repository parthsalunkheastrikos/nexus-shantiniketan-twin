import { objectById, LEVEL_IDS } from '../data/mall'
import type { LevelId } from '../data/types'
import { fly, type Mode, useTwin, type View } from './store'

const MODES: Mode[] = ['command', 'video', 'parking', 'energy', 'tenants', 'washrooms', 'crowd']
const VIEWS: View[] = ['exterior', 'level', 'exploded', 'walk']

export function toQuery(s: { view: View; level: LevelId; mode: Mode; selected: string | null; incidentId: string | null }) {
  const q = new URLSearchParams()
  if (s.view !== 'exterior') q.set('view', s.view)
  if (s.view === 'level' || s.view === 'walk') q.set('level', s.level)
  if (s.mode !== 'command') q.set('mode', s.mode)
  if (s.selected) q.set('at', s.selected)
  if (s.incidentId) q.set('incident', s.incidentId)
  const text = q.toString()
  return text ? `?${text}` : ''
}
export function fromQuery(search: string) {
  const q = new URLSearchParams(search)
  const view = VIEWS.find((v) => v === q.get('view')) ?? 'exterior'
  const level = LEVEL_IDS.find((l) => l === q.get('level')) ?? 'UG'
  const mode = MODES.find((m) => m === q.get('mode')) ?? 'command'
  const at = q.get('at'), selected = at && objectById.has(at) ? at : null
  return { view: selected ? (view === 'walk' ? view : 'level' as View) : view, level: selected ? objectById.get(selected)!.level : level, mode, selected, incidentId: q.get('incident') }
}

/** Keeps the address bar and the twin in step, so Back works and a view can be shared. */
export function bindUrl() {
  const restore = () => {
    const s = fromQuery(location.search)
    useTwin.setState({ ...s, panel: s.incidentId ? 'incident' : 'none', tour: false })
    fly(s.selected ? { kind: 'object', id: s.selected } : { kind: 'frame' })
  }
  restore()
  addEventListener('popstate', restore)
  const stop = useTwin.subscribe((s) => {
    if (s.tour) return
    const next = toQuery(s)
    if (next !== location.search) history.pushState(null, '', location.pathname + next)
  })
  return () => { removeEventListener('popstate', restore); stop() }
}
