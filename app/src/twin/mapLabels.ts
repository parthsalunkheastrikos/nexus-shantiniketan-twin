import { AREAS, levelById, LEVELS, objectById, unitsOn } from '../data/mall'
import { signName } from './build/level'
import type { LevelId, P } from '../data/types'
import { clockText, countdown, num } from '../lib/format'
import { interior } from '../lib/geo'
import { isActive, type LiveState } from '../server/liveStore'
import type { Zone } from '../server/types'
import type { TwinState } from '../state/store'

export type LabelTone = 'plain' | 'brand' | 'attention' | 'critical' | 'ok'
export interface MapLabel { key: string; text: string; sub?: string; level: LevelId; at: P; /** above the floor */ y: number; rank: number; tone: LabelTone; /** hang the label to the right of the point instead of above it */ right?: boolean; target?: { select?: string; incident?: string; level?: LevelId } }

const n0 = (v: unknown) => (typeof v === 'number' ? v : 0)
export const levelPeople = (l: LiveState, id: LevelId) => Object.entries(l.readings).reduce((s, [k, r]) => (k.startsWith(`${id}-`) ? s + n0(r.people) : s), 0)
/** Free bays of one parking level, coloured by how full it is. */
function bays(id: string, name: string, r: Record<string, unknown>, level: LevelId, at: P, y: number): MapLabel {
  const used = n0(r.carsUsed), free = n0(r.carsFree), pct = (used / Math.max(1, used + free)) * 100
  return { key: id, text: `${name}: ${num(free)} free`, sub: `${num(pct)}% full`, level, at, y, rank: 2, tone: pct >= 95 ? 'critical' : pct >= 85 ? 'attention' : 'ok', target: { select: id } }
}
const deckCentre = new Map<string, P>()

/** What is written over the model right now, most important first. Collisions are settled by rank. */
export function mapLabels(s: TwinState, l: LiveState, zones: Zone[]): MapLabel[] {
  const out: MapLabel[] = []
  if (s.view === 'walk') return out
  const now = l.clock?.time ?? 0
  const round = s.focus?.round ? l.rounds.find((r) => r.id === s.focus!.round) : undefined
  // A round drawn through the stacked floors must stay readable: its labels hang beside the line and nothing else sits on it.
  const stacked = !!round && s.view === 'exploded'
  for (const i of l.incidents) if (!stacked && isActive(i) && i.location && (i.id === s.incidentId || s.view !== 'exterior' || i.category === 'parking')) {
    const due = i.sla.resolveDueAt ? countdown(Date.parse(i.sla.resolveDueAt) - now) : undefined
    out.push({ key: i.id, text: i.title, sub: i.status === 'developing' ? 'Developing' : due && `Due in ${due}`, level: i.location.level, at: i.location.at, y: 3 + (i.location.h - levelById.get(i.location.level)!.floor), rank: 0, tone: i.severity === 'critical' || i.severity === 'high' ? 'critical' : 'attention', target: { incident: i.id } })
  }
  if (s.view === 'exterior') return out
  if (s.focus?.label && s.focus.ids[0]) { const o = objectById.get(s.focus.ids[0]); if (o) out.push({ key: 'focus', text: s.focus.label, level: o.level, at: o.at, y: 2.5, rank: 1, tone: 'brand', target: { select: o.id } }) }
  round?.checkpoints.forEach((c, i) => { if (s.view === 'exploded' || c.level === s.level) out.push({ key: `R-${c.id}`, text: `${i + 1}. ${c.label}`, sub: stacked ? undefined : c.status === 'missed' ? 'Missed' : c.doneAt ? `Done ${clockText(c.doneAt)}` : `Due ${clockText(c.dueAt)}`, level: c.level, at: c.at, y: 2, right: stacked, rank: 1, tone: c.status === 'missed' ? 'critical' : c.status === 'late' ? 'attention' : c.status === 'done' ? 'ok' : 'brand', target: { select: c.assetId } }) })
  if (s.view === 'exploded' && s.mode !== 'parking' && !round) {
    for (const v of LEVELS) { const p = v.id === 'RF' ? 0 : levelPeople(l, v.id); out.push({ key: `L-${v.id}`, text: v.name, sub: p ? `${num(p)} people` : undefined, level: v.id, at: [59, -14], y: 1, rank: 2, tone: 'plain', right: true, target: { level: v.id } }) }
  }
  const shown = s.view === 'exploded' ? LEVELS.map((v) => v.id) : [s.level]
  if (s.mode === 'parking') for (const o of AREAS) if (o.kind === 'parking' && shown.includes(o.level)) {
    const id = `PK-M${['LG', 'UG', 'FF', 'SF', 'TF'].indexOf(o.level)}`, r = l.readings[id]
    if (!deckCentre.has(o.id)) deckCentre.set(o.id, interior(o.polygon))
    if (r) out.push(bays(id, `Deck ${id.slice(-1)}`, r, o.level, deckCentre.get(o.id)!, 2))
  }
  if (s.mode === 'parking' && s.view === 'exploded') for (const [i, id] of (['PK-B1', 'PK-B2'] as const).entries()) {
    const r = l.readings[id]
    if (r) { const b = bays(id, `Basement ${i + 1}`, r, 'LG', [-30, -34], -(i + 1) * 17 + 2); out.push({ ...b, sub: `${b.sub}, layout assumed` }) }
  }
  if (s.mode === 'energy' && s.energyView !== 'air') for (const z of zones) if (shown.includes(z.level)) {
    const light = l.readings[`LGT-${z.id}`], fixed = s.energyView === 'fixed' && l.clock?.open
    if (light) out.push({ key: z.id, text: `Light ${fixed ? 100 : num(n0(light.levelPct))}%`, sub: `${num(n0(l.readings[z.id]?.loadPct))}% full`, level: z.level, at: z.centre, y: 1.5, rank: 3, tone: 'plain' })
  }
  if ((s.mode === 'energy' && s.energyView === 'air') || s.mode === 'crowd') for (const z of zones) if (shown.includes(z.level)) {
    const r = l.readings[z.id]
    if (r) out.push({ key: z.id, text: s.mode === 'energy' ? `${num(n0(r.tempC), 1)} °C` : `${num(n0(r.people))} people`, sub: s.mode === 'energy' ? `CO2 ${num(n0(r.co2))} ppm` : `stay ${num(n0(r.dwellMin))} min`, level: z.level, at: z.centre, y: 1.5, rank: 3, tone: s.mode === 'energy' && n0(r.tempC) >= 25.5 ? 'critical' : s.mode === 'crowd' && n0(r.loadPct) > 90 ? 'attention' : 'plain' })
  }
  if (s.mode === 'crowd' || s.mode === 'command') for (const [id, r] of Object.entries(l.readings)) if (/^GATE-[SWNE]$/.test(id)) {
    const o = objectById.get(id)
    if (o && shown.includes(o.level) && (s.mode === 'crowd' || n0(r.queue) >= 15)) out.push({ key: id, text: `${num(n0(r.queue))} waiting`, sub: `${n0(r.lanesOpen)} lanes open`, level: o.level, at: o.at, y: 2.6, rank: 3, tone: n0(r.queue) >= 20 ? 'critical' : n0(r.queue) >= 10 ? 'attention' : 'plain', target: { select: id } })
  }
  if (s.view === 'level' && (s.mode === 'command' || s.mode === 'tenants')) for (const o of unitsOn(s.level)) if (o.unit.kiosk && o.id !== 'UG-TOASTINA') out.push({ key: o.id, text: signName(o.id, o.name), level: s.level, at: o.at, y: 2.7, rank: 6, tone: 'plain', target: { select: o.id } })
  return out.sort((a, b) => a.rank - b.rank)
}
