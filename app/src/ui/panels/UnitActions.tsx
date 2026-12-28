import { useState } from 'react'
import { unitDoor } from '../../data/coverage'
import { ASSETS } from '../../data/mall'
import type { Unit } from '../../data/types'
import { route } from '../../lib/nav'
import { api } from '../../server/client'
import { useLive } from '../../server/liveStore'
import type { MaintenanceCategory } from '../../server/types'
import { goView, useTwin } from '../../state/store'
import { Button, field, useAction } from '../bits'

const box = 'border-t border-rule bg-paper px-4 py-3'
const gates = ASSETS.filter((a) => a.type === 'gate' && a.meta?.kind === 'pedestrian')

export function RouteForm({ unit }: { unit: Unit }) {
  const [note, setNote] = useState<string | null>(null)
  const go = (id: string) => {
    const g = gates.find((x) => x.id === id)!, r = route({ level: g.level, at: g.at }, { level: unit.level, at: unitDoor(unit) })
    if (!r) { setNote('No walkable route found on the plan.'); return }
    const levels = new Set(r.stops.map((s) => s.level))
    setNote(`${r.metres} m from the ${g.label.toLowerCase()}, about ${Math.max(1, Math.round(r.metres / 70))} min${levels.size > 1 ? ` over ${levels.size} floors` : ''}.`)
    if (levels.size > 1) goView('exploded')
    useTwin.setState({ focus: { ids: [unit.id], path: r.stops }, selected: unit.id })
  }
  return (
    <div className={box}><p className="mb-2 text-ink-2">Walk from</p>
      <div className="grid grid-cols-2 gap-1.5">{gates.map((g) => <Button key={g.id} onClick={() => go(g.id)}>{g.label}</Button>)}</div>
      {note && <p role="status" className="mt-2 font-medium">{note}</p>}
    </div>
  )
}

const local = (ms: number) => new Date(ms + 5.5 * 3.6e6).toISOString().slice(0, 16)
export function FootageForm({ unit }: { unit: Unit }) {
  const now = useLive((s) => s.clock?.time ?? 0)
  const [from, setFrom] = useState(() => local(now - 90 * 60000)), [to, setTo] = useState(() => local(now - 60 * 60000)), [reason, setReason] = useState('')
  const [done, setDone] = useState<string | null>(null), a = useAction()
  if (done) return <p role="status" className={box}>Request {done} is with the CCTV operator. Sharing needs the security lead's approval.</p>
  return (
    <form className={`${box} grid grid-cols-2 gap-2`} onSubmit={(e) => { e.preventDefault(); void a.run(async () => { const r = await api.requestFootage(unit.id, { from, to, reason }); setDone(r.request.id); useTwin.setState({ focus: { ids: r.request.clips.map((c) => c.cameraId), label: `${r.request.clips.length} clips found` } }) }) }}>
      <label className="text-fine text-ink-2">From<input type="datetime-local" required value={from} onChange={(e) => setFrom(e.target.value)} className={field} /></label>
      <label className="text-fine text-ink-2">To<input type="datetime-local" required value={to} onChange={(e) => setTo(e.target.value)} className={field} /></label>
      <label className="col-span-2 text-fine text-ink-2">Reason<input required minLength={5} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Bag left at the till" className={field} /></label>
      <Button type="submit" kind="main" disabled={a.busy} className="col-span-2">{a.busy ? 'Searching 9 recorders' : 'Request footage'}</Button>
      <div className="col-span-2">{a.note}</div>
    </form>
  )
}
export const REPAIRS: [MaintenanceCategory, string][] = [['hvac', 'Air conditioning'], ['electrical', 'Electrical'], ['plumbing', 'Plumbing'], ['cleaning', 'Cleaning'], ['other', 'Other']]
export function MaintenanceForm({ unit }: { unit: Unit }) {
  const [category, setCategory] = useState<MaintenanceCategory>('hvac'), [title, setTitle] = useState(''), [done, setDone] = useState<string | null>(null), a = useAction()
  if (done) return <p role="status" className={box}>Ticket {done} is open. Its deadline shows under Open tickets.</p>
  return (
    <form className={`${box} space-y-2`} onSubmit={(e) => { e.preventDefault(); void a.run(async () => setDone((await api.addTicket(unit.id, { category, title })).ticket.id)) }}>
      <label className="block text-fine text-ink-2">Trade<select value={category} onChange={(e) => setCategory(e.target.value as MaintenanceCategory)} className={field}>{REPAIRS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
      <label className="block text-fine text-ink-2">What is wrong<input required minLength={3} maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Shop floor is too warm" className={field} /></label>
      <Button type="submit" kind="main" disabled={a.busy} className="w-full">Raise ticket</Button>{a.note}
    </form>
  )
}
