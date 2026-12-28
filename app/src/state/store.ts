import { create } from 'zustand'
import { objectById } from '../data/mall'
import type { LevelId } from '../data/types'

export type View = 'exterior' | 'level' | 'exploded' | 'walk'
export type Mode = 'command' | 'video' | 'parking' | 'energy' | 'tenants' | 'washrooms' | 'crowd'
export type Panel = 'none' | 'incident' | 'assistant' | 'stories' | 'management' | 'rules'
export type BuildingTab = 'power' | 'lighting' | 'plant' | 'energy'
export type Quality = 'high' | 'medium' | 'low'

export interface TwinState {
  view: View
  level: LevelId
  mode: Mode
  selected: string | null
  hovered: string | null
  incidentId: string | null
  panel: Panel
  /** something to highlight without selecting it: a route, a set of cameras, a zone */
  focus: { ids: string[]; path?: { level: LevelId; at: [number, number] }[]; label?: string; /** a guard or technician round whose checkpoints are marked */ round?: string } | null
  tour: boolean
  /** which stop the tour is at, -1 when it is off */
  tourStop: number
  quality: Quality
  autoQuality: boolean
  searchOpen: boolean
  /** the full-screen video wall */
  wall: boolean
  /** what the energy layer paints: air temperature, or light and air by schedule or by visitors */
  energyView: 'air' | 'follows' | 'fixed'
  buildingTab: BuildingTab
  /** the camera follows a running story until the user takes over */
  follow: boolean
  /** layer panels the user closed or opened by hand; the command panel starts closed so that the plan has room */
  open: Record<Mode, boolean>
  /** show the purple wraps of 2023 instead of today's facade, when the model has both */
  wraps2023: boolean
  ready: boolean
}
export const useTwin = create<TwinState>()(() => ({
  view: 'exterior', level: 'UG', mode: 'command', selected: null, hovered: null, incidentId: null, panel: 'none', focus: null,
  tour: false, tourStop: -1, quality: 'medium', autoQuality: true, searchOpen: false, wall: false, energyView: 'air', buildingTab: 'power', follow: true, open: { command: false, video: true, parking: true, energy: true, tenants: true, washrooms: true, crowd: true }, wraps2023: false, ready: false,
}))
const set = useTwin.setState, get = useTwin.getState

/** Commands the camera listens to. They are events, not state: the user may have moved since. */
type Flight = { kind: 'frame' } | { kind: 'object'; id: string } | { kind: 'point'; level: LevelId; at: [number, number]; distance?: number } | { kind: 'pose'; eye: [number, number, number]; look: [number, number, number] }
const listeners = new Set<(f: Flight) => void>()
export const onFlight = (fn: (f: Flight) => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }
export const fly = (f: Flight) => listeners.forEach((fn) => fn(f))

export const flyTo = (p: { eye: [number, number, number]; look: [number, number, number] }) => fly({ kind: 'pose', ...p })

export function goLevel(level: LevelId) {
  set({ view: 'level', level, selected: null, hovered: null, focus: null, tour: false })
  fly({ kind: 'frame' })
}
export function goView(view: View) {
  set({ view, selected: null, hovered: null, tour: false })
  fly({ kind: 'frame' })
}
export function select(id: string | null, move = true) {
  const o = id ? objectById.get(id) : undefined
  if (!o) { set({ selected: null }); return }
  // Someone who is walking stays on their feet: the panel opens, the place does not change.
  if (get().view === 'walk' && !move) { set({ selected: o.id, hovered: null, panel: get().panel === 'incident' ? 'incident' : 'none' }); return }
  set({ selected: o.id, hovered: null, focus: get().focus?.ids.includes(o.id) ? get().focus : null, level: o.level, view: 'level', tour: false, panel: get().panel === 'incident' ? 'incident' : 'none' })
  if (move) fly({ kind: 'object', id: o.id })
}
export function showPoint(level: LevelId, at: [number, number], distance?: number) {
  set({ view: 'level', level, tour: false })
  fly({ kind: 'point', level, at, distance })
}
export const setMode = (mode: Mode) => set({ mode, focus: null, panel: get().panel === 'incident' ? 'incident' : 'none' })
export const setPanel = (panel: Panel) => set({ panel })
export const setHovered = (id: string | null) => { if (get().hovered !== id) set({ hovered: id }) }
