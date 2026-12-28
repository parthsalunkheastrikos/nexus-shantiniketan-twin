import { areaForAsset, AREAS, assetObjects, idxOf, OBJECTS, objectById, unitObjects } from '../data/mall'
import type { AssetType } from '../data/types'
import { isActive, type LiveState, useLive } from '../server/liveStore'
import { useZones, zoneAt } from '../server/zones'
import { type Mode, useTwin, type TwinState } from '../state/store'
import { pinned, shownAssets } from './assetPick'
import { shared } from './materials/materials'
import { clearState, setDim, setHidden, setOwnLight, setPin, setTint } from './materials/stateTexture'
import { wake } from './rig'

export const TONE = { ok: '#3d8a5c', brand: '#7a1f7d', attention: '#e8932a', critical: '#c22f2a', idle: '#b9b1b6', cool: '#5b93b5', wash: '#ded2dd' } as const

/** Equipment each layer brings out. Doors, lanes and screens are part of the building and always stand there. */
const ALWAYS: AssetType[] = ['gate', 'securityLane', 'signage', 'barrier']
const LAYER: Record<Mode, AssetType[]> = {
  command: [], video: ['camera', 'nvr'], parking: ['barrier'],
  energy: ['ahu', 'fcu', 'chiller', 'coolingTower', 'pump', 'dg', 'meter', 'sensor', 'ups', 'lightingCircuit', 'waterTank', 'stp', 'firePanel', 'lift', 'escalator'],
  tenants: [], washrooms: ['washroom'], crowd: ['gate'],
}
const num = (v: unknown) => (typeof v === 'number' ? v : 0)

/** Colour of a thing from its own live reading. Undefined means: nothing to report. */
export function assetTone(id: string, type: AssetType, r: Record<string, unknown> | undefined): keyof typeof TONE | undefined {
  if (type === 'camera') return r && r.health !== undefined && r.health !== 'ok' ? 'critical' : undefined
  if (!r) return undefined
  if (type === 'washroom') return ({ ok: 'ok', due: 'attention', cleaning: 'cool', attention: 'critical' } as const)[String(r.status) as 'ok']
  if (type === 'parkingZone') { const used = num(r.carsUsed), pct = (used / Math.max(1, used + num(r.carsFree))) * 100; return pct >= 95 ? 'critical' : pct >= 85 ? 'attention' : 'ok' }
  if (type === 'barrier') return r.status === 'fault' ? 'critical' : 'ok'
  if (type === 'signage') return r.level === 'alert' ? 'critical' : r.level === 'info' ? 'attention' : undefined
  if (type === 'gate') return num(r.queue) >= 20 ? 'critical' : num(r.queue) >= 10 ? 'attention' : r.status === 'cordoned' ? 'critical' : 'ok'
  if (type === 'securityLane') return r.status === 'open' ? 'ok' : 'idle'
  if (type === 'ahu') return Math.abs(num(r.commandPct) - num(r.damperPct)) > 25 ? 'critical' : r.status === 'night' ? 'idle' : 'ok'
  if (type === 'chiller') return num(r.excessPct) >= 10 ? 'critical' : r.status === 'off' ? 'idle' : 'ok'
  if (type === 'escalator') return r.status === 'stopped' ? 'critical' : r.status === 'off' ? 'idle' : 'ok'
  if (r.status === 'off' || r.status === 'standby' || r.status === 'night') return 'idle'
  if (r.status === 'fault' || r.status === 'alarm') return 'critical'
  return id ? 'ok' : undefined
}
/** Zone temperature: blue below 23, neutral around the 24 degree setpoint, amber and red above. */
export const tempTone = (t: number) => (t >= 26 ? '#cf4a35' : t >= 25 ? '#eb9a4a' : t >= 24.4 ? '#f2cf8d' : t >= 23 ? '#cfe0d6' : '#9fc3d8')
/** Light level: night aubergine when dimmed, lamp yellow at full level. */
export const lightTone = (pct: number) => { const t = Math.min(1, Math.max(0, (pct - 50) / 50)); return `#${[[0x6b, 0xff], [0x5a, 0xd9], [0x80, 0x66]].map(([a, b]) => Math.round(a + (b - a) * t).toString(16).padStart(2, '0')).join('')}` }
export const loadTone = (pct: number) => (pct >= 95 ? '#d2503f' : pct >= 85 ? '#eb9f46' : pct >= 60 ? '#f0d08a' : '#a9cfae')

function paint(s: TwinState, l: LiveState) {
  clearState()
  shared.uSel.value = s.selected ? idxOf(s.selected) : -1
  const type = new Set<AssetType>([...ALWAYS, ...LAYER[s.mode]]), pins = new Set(LAYER[s.mode])
  const incident = l.incidents.find((i) => i.id === s.incidentId)
  const extra = new Set([...(s.focus?.ids ?? []), ...(incident && isActive(incident) ? [...incident.cameraIds, incident.location?.assetId ?? ''] : []), s.selected ?? ''])
  shownAssets.clear(); pinned.clear()
  for (const o of assetObjects) {
    const pinOnly = pins.has(o.asset.type) || extra.has(o.id), show = type.has(o.asset.type) || extra.has(o.id)
    if (show) shownAssets.add(o.id)
    if (pinOnly && !o.asset.meta?.basement) pinned.add(o.id)
    setHidden(o.idx, !show)
    setPin(o.idx, pinned.has(o.id))
    if (o.asset.type === 'camera') setOwnLight(o.idx, extra.has(o.id) || (s.mode === 'video' && assetTone(o.id, 'camera', l.readings[o.id])) ? 1 : 0)
    const tone = assetTone(o.id, o.asset.type, l.readings[o.id])
    if (show && tone) setTint(o.idx, TONE[tone], 1)
    const area = areaForAsset.get(o.id), a = area ? objectById.get(area) : undefined
    if (a && tone && pins.has(o.asset.type) && o.asset.type !== 'parkingZone') { setTint(a.idx, TONE[tone], 0.62); setOwnLight(a.idx, tone === 'critical' ? 0.5 : 0) }
  }
  // Nobody wants to walk through a faded mall or see its outside faded: layers only colour the floors.
  const back = (v: number, keep: (id: string) => boolean) => { if (s.view === 'walk' || s.view === 'exterior') return; for (const o of OBJECTS) if (o && o.kind !== 'asset' && !keep(o.id)) setDim(o.idx, v); setDim(0, v) }
  LAYERS[s.mode]?.(s, l, back)
  if (s.focus?.path || s.focus?.ids.length) for (const id of s.focus.ids) { const o = objectById.get(id); if (o) setTint(o.idx, TONE.attention, o.kind === 'asset' ? 1 : 0.7) }
  if (s.selected) {
    const keep = new Set([s.selected, areaForAsset.get(s.selected) ?? ''])
    if (s.mode === 'command' || s.mode === 'tenants') back(0.72, (id) => keep.has(id) || !!s.focus?.ids.includes(id))
    for (const id of keep) { const o = objectById.get(id); if (o) setDim(o.idx, 0) }
  }
  if (incident && isActive(incident)) for (const id of [incident.location?.unitId, incident.location?.areaId]) { const o = id ? objectById.get(id) : undefined; if (o && o.kind !== 'asset') { setTint(o.idx, incident.severity === 'critical' || incident.severity === 'high' ? TONE.critical : TONE.attention, 0.42); setDim(o.idx, 0) } }
  wake(700)
}

type Back = (v: number, keep: (id: string) => boolean) => void
const isKind = (id: string, kind: string) => { const o = objectById.get(id); return o?.kind === 'area' && o.area.kind === kind }
const LAYERS: Partial<Record<Mode, (s: TwinState, l: LiveState, back: Back) => void>> = {
  video: (_, __, back) => back(0.6, () => false),
  washrooms: (_, __, back) => back(0.85, (id) => isKind(id, 'toilet')),
  parking: (_, l, back) => {
    back(0.92, (id) => isKind(id, 'parking') || isKind(id, 'ramp'))
    for (const o of assetObjects) if (o.asset.type === 'parkingZone' && !o.asset.meta?.basement) {
      const r = l.readings[o.id], area = areaForAsset.get(o.id), a = area ? objectById.get(area) : undefined
      if (r && a) setTint(a.idx, loadTone((num(r.carsUsed) / Math.max(1, num(r.carsUsed) + num(r.carsFree))) * 100), 0.6)
    }
  },
  crowd: (_, __, back) => back(0.8, () => false),
  energy: (s, l) => {
    const { zones } = useZones.getState()
    if (!zones.length) return
    for (const o of OBJECTS) {
      if (!o || o.kind === 'asset' || (o.kind === 'area' && !['passage', 'bridge', 'lobby', 'seating', 'auditorium', 'steps'].includes(o.area.kind))) continue
      const z = zoneAt(zones, o.level, o.at), t = z && l.readings[z.id]?.tempC
      if (s.energyView !== 'air') {
        // by the clock every zone burns at full level while the mall is open
        const level = z && num(l.readings[`LGT-${z.id}`]?.levelPct)
        if (level) setTint(o.idx, lightTone(s.energyView === 'fixed' && l.clock?.open ? 100 : level), 0.8)
        continue
      }
      if (typeof t === 'number') setTint(o.idx, tempTone(t), 0.72)
    }
  },
  tenants: (_, l) => {
    const ticketed = new Set(l.tickets.filter((t) => t.unitId && t.status !== 'closed').map((t) => t.unitId))
    for (const o of unitObjects) {
      if (ticketed.has(o.id)) setTint(o.idx, TONE.attention, 0.85)
      else if (o.unit.status === 'termination') setTint(o.idx, '#c78f7d', 0.75)
      else if (o.unit.status !== 'operational') setTint(o.idx, '#b3abb0', 0.8)
    }
    for (const a of AREAS) setDim(objectById.get(a.id)!.idx, 0.55)
  },
}

/** Repaints when the user changes something, and with the telemetry. Costs a few hundred microseconds. */
export function bindPainter() {
  const run = () => paint(useTwin.getState(), useLive.getState())
  run()
  let t = 0
  // The hovered camera shows its field of view without repainting everything else.
  const cone = (id: string | null, on: boolean) => { const o = id ? objectById.get(id) : undefined; if (o?.kind === 'asset' && o.asset.type === 'camera') { setOwnLight(o.idx, on ? 1 : 0); wake(200) } }
  const offA = useTwin.subscribe((s, p) => { if (s.mode !== p.mode || s.view !== p.view || s.energyView !== p.energyView || s.selected !== p.selected || s.focus !== p.focus || s.incidentId !== p.incidentId) run(); if (s.hovered !== p.hovered) { if (p.hovered !== s.selected) cone(p.hovered, false); cone(s.hovered, true) } })
  const offB = useLive.subscribe((s, p) => { if (s.readings !== p.readings || s.incidents !== p.incidents || s.tickets !== p.tickets) { const now = performance.now(); if (now - t > 900 || s.incidents !== p.incidents) { t = now; run() } } })
  const offC = useZones.subscribe(run)
  return () => { offA(); offB(); offC() }
}
