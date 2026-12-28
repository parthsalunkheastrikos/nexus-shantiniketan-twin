// One task list per role for the phone view: open incident steps, tickets and rounds, most urgent first.
import { dayStart, iso, MIN } from '../lib/time.mjs'
import { ROLES, roleName } from './roles.mjs'

const RANK = { P1: 0, P2: 1, P3: 2 }
const PRIORITY = { critical: 'P1', high: 'P1', medium: 'P2', low: 'P3' }

function stepTasks(w) {
  return [...w.engine.incidents.values()].filter((i) => ['open', 'in-progress'].includes(i.status)).map((i) => {
    const step = i.steps.find((s) => s.status === 'pending')
    const act = (label, action) => ({ label, method: 'POST', path: `/api/incidents/${i.id}/actions`, body: { action, role: step.role, stepId: step.id } })
    return {
      id: `${i.id}/${step.id}`, type: 'incident-step', role: step.role, title: step.title, about: i.def.title, priority: PRIORITY[i.def.severity], status: i.status === 'open' ? 'open' : 'in-progress',
      since: i.detectedAt, dueAt: i.detectedAt + i.def.sla.resolveMin * MIN, location: i.location, incidentId: i.id, stepId: step.id,
      procedure: i.steps.map(({ id, title, role, status }) => ({ id, title, role, status })),
      actions: step.kind === 'approval' ? [act('Approve', 'approve'), act('Reject', 'reject')] : [act('Done', 'complete')],
    }
  })
}

function ticketTasks(w) {
  return [...w.tickets.items.values()].filter((t) => !t.incidentId && t.status !== 'closed').map((t) => {
    const act = (label, action) => ({ label, method: 'POST', path: `/api/tickets/${t.id}/actions`, body: { action, role: t.role } })
    return {
      id: t.id, type: 'ticket', role: t.role, title: t.title, about: t.detail ?? '', priority: t.priority, status: t.status, since: t.createdAt, dueAt: t.dueAt, location: t.location, ticketId: t.id,
      ...(t.assignee && { assignee: t.assignee }), ...(t.roundId && { roundId: t.roundId }), actions: [...(t.status === 'open' ? [act('Start', 'start')] : []), act('Done', 'complete')],
    }
  })
}

function roundTasks(w) {
  return [...w.rounds.items.values()].filter((r) => r.status === 'in-progress').map((r) => {
    const next = r.checkpoints.find((c) => !c.doneAt)
    const { level, at, h, label, zone } = next.asset
    return {
      id: r.id, type: 'round', role: r.route.role, title: r.route.name, about: `Next: ${label}, ${r.checkpoints.filter((c) => c.doneAt).length} of ${r.checkpoints.length} done`, priority: 'P3', status: 'in-progress',
      since: r.startedAt, dueAt: next.dueAt, location: { level, at, h, label, zone: zone ?? null, unitId: null, areaId: null, assetId: next.asset.id }, roundId: r.id, checkpointId: next.id, auto: r.auto,
      actions: r.auto ? [{ label: 'Take over', method: 'POST', path: `/api/rounds/${r.id}/take`, body: { role: r.route.role } }] : [],
    }
  })
}

/** Open tasks of one role; the mall manager sees everybody's. @param {object} w @param {string} role */
export function tasksOf(w, role) {
  return [...stepTasks(w), ...ticketTasks(w), ...roundTasks(w)].filter((t) => role === 'mall-manager' || t.role === role)
    .map((t) => ({ ...t, overdue: w.t > t.dueAt }))
    .sort((a, b) => b.overdue - a.overdue || RANK[a.priority] - RANK[b.priority] || a.dueAt - b.dueAt)
    .map((t) => ({ ...t, since: iso(t.since), dueAt: iso(t.dueAt) }))
}

function doneToday(w, role) {
  const today = dayStart(w.t)
  const mine = (x) => x.doneBy === role && x.doneAt >= today
  return [...w.engine.incidents.values()].flatMap((i) => i.steps).filter(mine).length + [...w.rounds.items.values()].flatMap((r) => r.checkpoints).filter(mine).length
}

/** Every staff role with its team and open work. */
export const staffView = (w) => ROLES.filter((r) => r.staff).map((r) => {
  const tasks = tasksOf(w, r.id).filter((t) => t.role === r.id)
  return { role: r.id, name: roleName(r.id), team: r.team, openTasks: tasks.length, overdue: tasks.filter((t) => t.overdue).length, doneToday: doneToday(w, r.id) }
})
