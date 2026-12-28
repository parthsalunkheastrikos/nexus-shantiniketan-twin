import { useState } from 'react'
import { clockText, countdown, roleName } from '../lib/format'
import { api } from '../server/client'
import { useLive } from '../server/liveStore'
import type { Checkpoint, Round, StaffRole, StaffTask } from '../server/types'
import { Badge, Button, field, useAction } from '../ui/bits'
import { useFetch } from '../ui/useFetch'
import { Frame } from './frame'

const start = (): StaffRole => (new URLSearchParams(location.search).get('role') as StaffRole | null) ?? 'housekeeping'

/** The phone list for mall staff and 360 Info Solutions parking staff: tasks with one button each, and digital rounds. */
export default function StaffPage() {
  const [role, setRole] = useState<StaffRole>(start), { data: team } = useFetch(api.staff, 'staff', 8000), { data, error, again } = useFetch(() => api.tasks(role), `tasks-${role}`, 5000)
  const now = useLive((s) => s.clock?.time ?? 0), rounds = useLive((s) => s.rounds).filter((r) => r.role === role && r.status === 'in-progress')
  const choose = (r: StaffRole) => { setRole(r); history.replaceState(null, '', `?role=${r}`) }
  const tasks = data?.tasks.filter((t) => t.type !== 'round') ?? []
  return (
    <Frame title="My tasks">
      <label className="block"><span className="text-ink-2">Signed in for the demo as</span>
        <select value={role} onChange={(e) => choose(e.target.value as StaffRole)} className={`${field} mt-1 py-2.5 text-lead font-semibold`}>{(team?.staff ?? [{ role, name: roleName(role), team: '', openTasks: 0, overdue: 0, doneToday: 0 }]).map((s) => <option key={s.role} value={s.role}>{s.name}{s.team ? `, ${s.team}` : ''}{s.openTasks ? ` (${s.openTasks})` : ''}</option>)}</select>
      </label>
      {error && <p role="alert" className="mt-4 text-critical">{error}</p>}
      <h1 className="mt-6 text-title font-semibold">{data ? (tasks.length ? `${tasks.length} ${tasks.length === 1 ? 'task' : 'tasks'}` : 'Nothing to do right now') : 'Loading tasks'}</h1>
      {data && !tasks.length && <p className="text-ink-2">New work shows up here by itself.</p>}
      <ul className="mt-3 space-y-3">{tasks.map((t) => <Task key={t.id} task={t} now={now} onDone={again} />)}</ul>
      {rounds.map((r) => <RoundCard key={r.id} round={r} role={role} now={now} />)}
      <NewRound role={role} busy={rounds.length > 0} />
    </Frame>
  )
}
function Task({ task: t, now, onDone }: { task: StaffTask; now: number; onDone: () => void }) {
  const a = useAction(), left = Date.parse(t.dueAt) - now, [note, setNote] = useState('')
  return (
    <li className="rounded-md bg-sheet p-4 shadow-panel">
      <p className="flex flex-wrap items-baseline justify-between gap-2"><Badge tone={t.priority === 'P1' ? 'critical' : t.priority === 'P2' ? 'attention' : 'plain'}>{t.priority}</Badge><span className={`num ${left < 0 ? 'font-semibold text-critical' : 'text-ink-2'}`}>{countdown(left)}{left >= 0 ? ' left' : ''}</span></p>
      <h2 className="mt-1.5 text-lead leading-snug font-semibold">{t.title}</h2><p className="text-ink-2">{t.about}</p><p>{t.location.label}</p>
      {t.procedure && <ol className="mt-2 text-fine text-ink-2">{t.procedure.map((s, i) => <li key={s.id} className={s.id === t.stepId ? 'font-semibold text-ink' : ''}>{s.status === 'pending' ? `${i + 1}.` : '✓'} {s.title}</li>)}</ol>}
      {t.actions.length > 0 && <input aria-label="Note" placeholder="Add a note (optional)" value={note} onChange={(e) => setNote(e.target.value)} className={`${field} mt-3 py-2`} />}
      <div className="mt-2 flex gap-2">{t.actions.map((x, i) => <Button key={x.label} kind={/reject/i.test(x.label) ? 'stop' : i === 0 ? 'main' : 'quiet'} disabled={a.busy} className="min-h-12 flex-1" onClick={() => void a.run(async () => { await api.doTask(x, note.trim() || undefined); onDone() })}>{x.label}</Button>)}</div>{a.note}
    </li>
  )
}
const MARK: Record<Checkpoint['status'], string> = { pending: 'Next', done: 'Done', missed: 'Missed', late: 'Done late' }
function RoundCard({ round: r, role, now }: { round: Round; role: StaffRole; now: number }) {
  const a = useAction(), next = r.checkpoints.find((c) => c.status === 'pending' || c.status === 'missed')
  return (
    <section className="mt-7"><h2 className="text-title font-semibold">{r.name}</h2><p className="num text-ink-2">{r.done} of {r.of} checkpoints, {r.missed} missed</p>
      {r.auto && <div className="mt-2 rounded-sm bg-brand-wash p-3"><p>Simulated staff are walking this round.</p><Button kind="main" className="mt-2 min-h-12 w-full" disabled={a.busy} onClick={() => void a.run(() => api.takeRound(r.id, role))}>Take it over</Button>{a.note}</div>}
      <ol className="mt-3">{r.checkpoints.map((c) => <li key={c.id} className="border-t border-rule py-2.5"><p className="flex items-baseline justify-between gap-2"><span className="font-medium">{c.label}</span><Badge tone={c.status === 'done' ? 'ok' : c.status === 'missed' ? 'critical' : c.status === 'late' ? 'attention' : 'plain'}>{c.status === 'pending' && c !== next ? clockText(c.dueAt) : MARK[c.status]}</Badge></p>
        {!r.auto && c === next && <CheckIn key={c.id} round={r} point={c} role={role} now={now} />}</li>)}</ol>
    </section>
  )
}
function CheckIn({ round, point, role, now }: { round: Round; point: Checkpoint; role: StaffRole; now: number }) {
  const [ok, setOk] = useState<Record<string, boolean>>({}), a = useAction(), all = point.checks.every((c) => ok[c.key] !== undefined), left = Date.parse(point.dueAt) - now
  return (
    <div className="mt-1"><p className={`num text-fine ${left < 0 ? 'text-critical' : 'text-ink-2'}`}>{countdown(left)}{left >= 0 ? ' left' : ''}</p>
      {point.checks.map((c) => <div key={c.key} className="mt-2 flex items-center justify-between gap-3"><span>{c.text}</span><span role="group" aria-label={c.text} className="flex shrink-0 rounded-sm bg-well">{[true, false].map((v) => <button key={String(v)} aria-pressed={ok[c.key] === v} onClick={() => setOk({ ...ok, [c.key]: v })} className={`min-h-11 rounded-sm px-4 font-medium ${ok[c.key] === v ? (v ? 'bg-ok text-on-brand' : 'bg-critical text-on-brand') : ''}`}>{v ? 'OK' : 'Not OK'}</button>)}</span></div>)}
      <Button kind="main" className="mt-3 min-h-12 w-full" disabled={!all || a.busy} onClick={() => void a.run(() => api.checkIn(round.id, point.id, { role, checks: point.checks.map((c) => ({ key: c.key, ok: ok[c.key] })) }))}>Check in here</Button>{a.note}
    </div>
  )
}
function NewRound({ role, busy }: { role: StaffRole; busy: boolean }) {
  const { data } = useFetch(api.patrolRoutes, 'routes'), a = useAction(), mine = data?.routes.filter((r) => r.role === role) ?? []
  if (!mine.length || busy) return null
  return <section className="mt-7"><h2 className="font-semibold">Rounds</h2>{mine.map((r) => <div key={r.id} className="mt-2 flex items-center justify-between gap-3 rounded-sm bg-sheet p-3"><span><span className="font-medium">{r.name}</span><span className="num block text-fine text-ink-2">{r.checkpoints.length} checkpoints, next at {clockText(r.nextAt)}</span></span><Button className="min-h-11" disabled={a.busy} onClick={() => void a.run(() => api.startRound(r.id, role))}>Start now</Button></div>)}{a.note}</section>
}
