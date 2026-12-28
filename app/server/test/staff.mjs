// Task lists per role and digital rounds with a missed-checkpoint alert.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { startApi } from '../fixtures/api.mjs'
import { makeWorld } from '../fixtures/world.mjs'
import { DAY, MIN } from '../lib/time.mjs'
import { roundView } from '../ops/rounds.mjs'
import { STAFF_IDS } from '../ops/roles.mjs'
import { tasksOf } from '../ops/tasks.mjs'

const { get, post } = startApi()
const all = (round, ok = true) => round.checks.map((c) => ({ key: c.key, ok }))

test('simulated staff walk the scheduled rounds, and every round of the past week ended', () => {
  const w = makeWorld()
  const rounds = [...w.rounds.items.values()].map(roundView)
  const over = rounds.filter((r) => r.status !== 'in-progress')
  assert.ok(over.length > 60)
  assert.ok(over.every((r) => r.status === 'completed' && r.done === r.of && r.checkpoints.every((c) => c.doneAt && c.auto && c.checks.every((x) => x.ok === true))))
  const late = over.flatMap((r) => r.checkpoints).filter((c) => c.status === 'late')
  assert.ok(late.length > 0, 'a few checkpoints were missed first')
  for (const c of late) assert.equal(w.tickets.get(c.ticketId).status, 'closed')
  assert.ok(rounds.some((r) => r.status === 'in-progress'), 'one is under way when the demo starts')
})

test('a missed checkpoint raises one alert for the supervisor; arriving late closes it', () => {
  const w = makeWorld()
  const round = w.rounds.start('technical-plant', 'hvac-technician')
  const [c1] = round.checkpoints
  w.jump(c1.dueAt + 9 * MIN)
  assert.equal(c1.status, 'pending', 'still inside the grace time')
  w.jump(c1.dueAt + 12 * MIN)
  assert.equal(c1.status, 'missed')
  const ticket = w.tickets.get(c1.ticketId)
  assert.deepEqual([ticket.kind, ticket.role, ticket.status], ['round', 'facility-manager', 'open'])
  assert.match(ticket.title, /Missed checkpoint: Chiller 1/)
  assert.ok(tasksOf(w, 'facility-manager').some((t) => t.ticketId === ticket.id))
  w.rounds.checkIn(round.id, 'C1', { role: 'hvac-technician', checks: all(c1), photo: true })
  assert.deepEqual([c1.status, ticket.status], ['late', 'closed'])
  assert.equal([...w.tickets.items.values()].filter((t) => t.roundId === round.id && t.title.includes('Chiller 1')).length, 1)
  w.jump(w.t + 3 * 60 * MIN)
  assert.equal(round.status, 'incomplete')
})

test('the grace rule decides when a checkpoint counts as missed', () => {
  const w = makeWorld()
  w.rules.set('rounds-grace', 2, 'security-lead')
  const round = w.rounds.start('technical-plant', 'hvac-technician')
  w.jump(round.checkpoints[0].dueAt + 4 * MIN)
  assert.equal(round.checkpoints[0].status, 'missed')
})

test('taking over stops the simulated staff', () => {
  const w = makeWorld()
  const round = [...w.rounds.items.values()].find((r) => r.status === 'in-progress')
  w.rounds.take(round.id, round.route.role)
  const before = round.checkpoints.filter((c) => c.doneAt).length
  w.jump(w.t + 20 * MIN)
  assert.equal(round.checkpoints.filter((c) => c.doneAt).length, before)
})

test('rounds do not disturb the rest of the simulation', () => {
  const [a, b] = [makeWorld(), makeWorld()]
  b.rounds.start('technical-plant', 'hvac-technician')
  a.jump(a.t + DAY / 4)
  b.jump(b.t + DAY / 4)
  assert.deepEqual(a.history.series('mall', 'kw'), b.history.series('mall', 'kw'))
})

test('check-in over HTTP: checklist, role, repeat, failed check', async () => {
  assert.equal((await post('/api/rounds', { routeId: 'technical-plant', role: 'guard' })).status, 403)
  assert.equal((await post('/api/rounds', { routeId: 'nowhere', role: 'guard' })).status, 400)
  const { round } = (await post('/api/rounds', { routeId: 'technical-plant', role: 'hvac-technician' })).body
  assert.equal((await post('/api/rounds', { routeId: 'technical-plant', role: 'hvac-technician' })).status, 409)
  const path = `/api/rounds/${round.id}/checkpoints/C1`
  const checks = all(round.checkpoints[0])
  for (const bad of [{}, { checks: 'all' }, { checks: [] }, { checks: checks.slice(1) }, { checks: [...checks, checks[0]] }, { checks: checks.map((c) => ({ ...c, ok: 'yes' })) }, { checks, photo: 'x' }]) {
    assert.equal((await post(path, { role: 'hvac-technician', ...bad })).status, 400, JSON.stringify(bad))
  }
  assert.equal((await post(path, { role: 'guard', checks })).status, 403)
  assert.equal((await post(`/api/rounds/${round.id}/checkpoints/C99`, { role: 'hvac-technician', checks })).status, 404)
  const failed = await post(path, { role: 'hvac-technician', checks: checks.map((c, i) => ({ ...c, ok: i > 0 })), photo: true, note: 'Rattles at start' })
  assert.equal(failed.status, 200)
  const [c1] = failed.body.round.checkpoints
  assert.deepEqual([c1.status, c1.photo, c1.note, c1.auto, c1.checks[0].ok], ['done', true, 'Rattles at start', false, false])
  assert.equal((await post(path, { role: 'hvac-technician', checks })).status, 409)
  const { tasks } = (await get('/api/staff/tasks?role=hvac-technician')).body
  assert.ok(tasks.some((t) => t.type === 'ticket' && t.title.includes('Failed check at Chiller 1') && t.roundId === round.id))
})

test('an incident step appears on the right phone, and its own action does it', async () => {
  const { incident } = (await post('/api/scenarios/unattended-bag/trigger')).body
  const tasks = async (role) => (await get(`/api/staff/tasks?role=${role}`)).body.tasks.filter((t) => t.incidentId === incident.id)
  assert.equal((await tasks('security-lead')).length, 0)
  const [mine] = await tasks('cctv-operator')
  assert.deepEqual([mine.stepId, mine.priority, mine.procedure.length], ['S1', 'P1', incident.steps.length])
  assert.equal((await post(mine.actions[0].path, mine.actions[0].body)).status, 200)
  assert.equal((await tasks('cctv-operator')).length, 0)
  const [next] = await tasks('security-lead')
  assert.deepEqual(next.actions.map((a) => a.label), ['Approve', 'Reject'])
  assert.equal((await tasks('mall-manager')).length, 1)
  assert.equal((await get('/api/staff/tasks')).status, 400)
  assert.equal((await get('/api/staff/tasks?role=tenant')).status, 400)
})

test('staff list shows both teams', async () => {
  const { staff } = (await get('/api/staff')).body
  assert.deepEqual([...new Set(staff.map((s) => s.team))], ['Nexus', '360 Info Solutions'])
  assert.ok(staff.find((s) => s.role === 'guard').doneToday > 0)
})

test('after a reset every staff role has an open task', () => {
  const w = makeWorld()
  for (const role of STAFF_IDS) assert.ok(tasksOf(w, role).some((t) => t.role === role), role)
})
