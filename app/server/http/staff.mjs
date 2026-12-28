// Phone view for mall and 360 Info Solutions staff: task lists and digital rounds.
import { badRequest } from '../lib/errors.mjs'
import { ROLES, STAFF_IDS } from '../ops/roles.mjs'
import { roundView, routeView } from '../ops/rounds.mjs'
import { staffView, tasksOf } from '../ops/tasks.mjs'
import { bool, body, oneOf, query, text } from './validate.mjs'

const STATUS = ['in-progress', 'completed', 'incomplete']

function checksOf(value) {
  if (!Array.isArray(value) || value.length > 10) throw badRequest('checks must be a list of { key, ok }')
  return value.map((c) => {
    if (c === null || typeof c !== 'object' || typeof c.key !== 'string' || typeof c.ok !== 'boolean' || Object.keys(c).length !== 2) throw badRequest('Each check needs exactly a key (text) and ok (true or false)')
    return { key: c.key, ok: c.ok }
  })
}

/** @param {import('express').Router} api @param {import('./app.mjs').Context} ctx */
export function staffRoutes(api, ctx) {
  api.get('/staff', (req, res) => {
    query(req, [])
    res.json({ staff: staffView(ctx.w) })
  })
  api.get('/staff/tasks', (req, res) => {
    const role = oneOf(query(req, ['role']).role, 'role', STAFF_IDS)
    const { name, team } = ROLES.find((r) => r.id === role)
    const tasks = tasksOf(ctx.w, role)
    res.json({ role, name, team, total: tasks.length, tasks })
  })

  const routeIds = () => ctx.w.rounds.routes.map((r) => r.id)
  api.get('/rounds/routes', (req, res) => {
    query(req, [])
    res.json({ routes: ctx.w.rounds.routes.map((r) => routeView(ctx.w.rounds, r)) })
  })
  api.get('/rounds', (req, res) => {
    const q = query(req, ['status', 'role', 'routeId'])
    const status = oneOf(q.status, 'status', STATUS, { optional: true })
    const role = oneOf(q.role, 'role', STAFF_IDS, { optional: true })
    const routeId = oneOf(q.routeId, 'routeId', routeIds(), { optional: true })
    const list = [...ctx.w.rounds.items.values()].filter((r) => (!status || r.status === status) && (!role || r.route.role === role) && (!routeId || r.route.id === routeId))
    res.json({ rounds: list.reverse().map(roundView) })
  })
  api.get('/rounds/:id', (req, res) => res.json({ round: roundView(ctx.w.rounds.get(req.params.id)) }))

  const answer = (res, status, round) => {
    ctx.stream.publish()
    res.status(status).json({ round: roundView(round) })
  }
  api.post('/rounds', (req, res) => {
    const b = body(req, ['routeId', 'role'])
    answer(res, 201, ctx.w.rounds.start(oneOf(b.routeId, 'routeId', routeIds()), oneOf(b.role, 'role', STAFF_IDS)))
  })
  api.post('/rounds/:id/take', (req, res) => {
    ctx.w.rounds.get(req.params.id)
    answer(res, 200, ctx.w.rounds.take(req.params.id, oneOf(body(req, ['role']).role, 'role', STAFF_IDS)))
  })
  api.post('/rounds/:id/checkpoints/:checkpointId', (req, res) => {
    ctx.w.rounds.get(req.params.id)
    const b = body(req, ['role', 'checks', 'photo', 'note'])
    answer(res, 200, ctx.w.rounds.checkIn(req.params.id, req.params.checkpointId, {
      role: oneOf(b.role, 'role', STAFF_IDS), checks: checksOf(b.checks), photo: bool(b.photo, 'photo', false), note: text(b.note, 'note', { optional: true }),
    }))
  })
}
