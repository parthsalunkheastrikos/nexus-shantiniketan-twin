import { create } from 'zustand'
import { setDayTime } from '../twin/clock'
import { wake } from '../twin/rig'
import { live } from './live'
import type { Clock, Delta, Incident, Marker, Reading, Readings, Round, Snapshot, Ticket } from './types'
import { socketUrl } from './urls'
import { api, SIGNED_OUT } from './client'

export type Link = 'waiting' | 'live' | 'lost'
export interface LiveState { link: Link; clock: Clock | null; readings: Readings; incidents: Incident[]; tickets: Ticket[]; markers: Marker[]; rounds: Round[] }
export const useLive = create<LiveState>()(() => ({ link: 'waiting', clock: null, readings: {}, incidents: [], tickets: [], markers: [], rounds: [] }))
export const useReading = (id: string | null | undefined): Reading | undefined => useLive((s) => (id ? s.readings[id] : undefined))
export const isActive = (i: Incident) => i.status !== 'closed' && i.status !== 'rejected'

const merge = <T extends { id: string }>(old: T[], next: T[]) => {
  const map = new Map(old.map((x) => [x.id, x]))
  for (const n of next) map.set(n.id, n)
  return [...map.values()]
}
export function applySnapshot(s: LiveState, m: Snapshot): LiveState {
  return { ...s, link: 'live', clock: m.clock, readings: m.readings, incidents: m.incidents, tickets: m.tickets, markers: m.markers, rounds: m.rounds ?? [] }
}
export function applyDelta(s: LiveState, m: Delta): LiveState {
  let readings = s.readings
  if (m.changes) {
    readings = { ...readings }
    for (const [id, fields] of Object.entries(m.changes)) readings[id] = { ...readings[id], ...fields }
  }
  return {
    ...s, clock: m.clock, readings, markers: m.markers ?? s.markers,
    incidents: m.incidents ? merge(s.incidents, m.incidents) : s.incidents, tickets: m.tickets ? merge(s.tickets, m.tickets) : s.tickets,
    rounds: m.rounds ? merge(s.rounds, m.rounds) : s.rounds,
  }
}

/** One socket with quiet reconnects. A gap in the sequence means we missed something: start over from a snapshot. */
export function connect() {
  let ws: WebSocket | null = null, seq = -1, timer = 0, stopped = false, delay = 800
  const open = () => {
    if (stopped) return
    ws = new WebSocket(socketUrl())
    ws.onmessage = (e) => {
      const m = JSON.parse(String(e.data)) as Snapshot | Delta
      if (m.type === 'delta' && seq >= 0 && m.seq !== seq + 1) { ws?.close(); return }
      seq = m.seq
      delay = 800
      useLive.setState((s) => (m.type === 'snapshot' ? applySnapshot(s, m) : applyDelta(s, m)))
      const s = useLive.getState()
      live.readings = s.readings; live.markers = s.markers; live.clock = s.clock
      setDayTime(m.clock.time)
      wake(60)
    }
    ws.onclose = () => {
      seq = -1
      if (stopped) return
      // A refused socket does not say why: ask whether the session is still good.
      void api.session().then((s) => { if (!s.signedIn) window.dispatchEvent(new Event(SIGNED_OUT)) }, () => {})
      useLive.setState((s) => ({ link: s.link === 'waiting' ? 'waiting' : 'lost' }))
      timer = window.setTimeout(open, delay)
      delay = Math.min(delay * 1.6, 6000)
    }
  }
  open()
  return () => { stopped = true; clearTimeout(timer); ws?.close() }
}
