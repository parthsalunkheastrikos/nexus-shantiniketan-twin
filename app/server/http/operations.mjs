// Incidents, tickets, the tenant portal and share links.
import { badRequest, conflict, forbidden, notFound } from '../lib/errors.mjs'
import { DAY, dayStart, HOUR, iso } from '../lib/time.mjs'
import { requestView, RETENTION_DAYS } from '../ops/footage.mjs'
import { ROLE_IDS, STAFF_IDS } from '../ops/roles.mjs'
import { CATEGORY_ROLE, ticketView } from '../ops/tickets.mjs'
import { tenantTicket } from '../ops/tenant-desk.mjs'
import { validationView } from '../ops/validation.mjs'
import { incidentView } from '../scenarios/engine.mjs'
import { normalisePlate } from '../sim/parking.mjs'
import { body, oneOf, plate, query, text, time } from './validate.mjs'

const INCIDENT_STATUS = ['developing', 'open', 'in-progress', 'recovering', 'closed', 'rejected']
const MAX_WHITELIST = 25

/** @param {import('express').Router} api @param {import('./app.mjs').Context} ctx */
export function operationsRoutes(api, ctx) {
  api.get('/incidents', (req, res) => {
    const q = query(req, ['status', 'category', 'archived'])
    if (oneOf(q.archived, 'archived', ['true', 'false'], { optional: true }) === 'true') {
      if (q.status !== undefined) throw badRequest('Archived incidents are all closed. Send archived without status')
      return void res.json({ incidents: ctx.w.past.views.filter((v) => !q.category || v.category === q.category).toReversed() })
    }
    const status = q.status === 'active' ? 'active' : oneOf(q.status, 'status', INCIDENT_STATUS, { optional: true })
    const wanted = (i) => !status || (status === 'active' ? !['closed', 'rejected'].includes(i.status) : i.status === status)
    const list = [...ctx.w.engine.incidents.values()].filter((i) => wanted(i) && (!q.category || i.def.category === q.category))
    res.json({ incidents: list.reverse().map(incidentView) })
  })
  const archived = (id) => ctx.w.past.views.find((v) => v.id === id)
  api.get('/incidents/:id', (req, res) => res.json({ incident: archived(req.params.id) ?? incidentView(ctx.w.engine.get(req.params.id)) }))
  api.post('/incidents/:id/actions', (req, res) => {
    if (archived(req.params.id)) throw conflict(`${req.params.id} is archived: no action is open`)
    ctx.w.engine.get(req.params.id)
    const b = body(req, ['action', 'role', 'stepId', 'assignee', 'note'])
    const action = oneOf(b.action, 'action', ['acknowledge', 'approve', 'reject', 'assign', 'complete'])
    const inc = ctx.w.engine.act(req.params.id, {
      action, role: oneOf(b.role, 'role', STAFF_IDS), stepId: text(b.stepId, 'stepId', { max: 8, optional: true }),
      assignee: oneOf(b.assignee, 'assignee', STAFF_IDS, { optional: action !== 'assign' }), note: text(b.note, 'note', { optional: true }),
    })
    ctx.stream.publish()
    res.json({ incident: incidentView(inc) })
  })

  api.get('/tickets', (req, res) => {
    const q = query(req, ['status', 'kind', 'unitId'])
    const status = oneOf(q.status, 'status', ['open', 'in-progress', 'closed'], { optional: true })
    const kind = oneOf(q.kind, 'kind', ['incident', 'maintenance', 'washroom', 'round', 'advice'], { optional: true })
    const list = [...ctx.w.tickets.items.values()].filter((t) => (!status || t.status === status) && (!kind || t.kind === kind) && (!q.unitId || t.unitId === q.unitId))
    res.json({ tickets: list.reverse().map((t) => ticketView(t, ctx.w.t)) })
  })
  api.get('/tickets/:id', (req, res) => res.json({ ticket: ticketView(ctx.w.tickets.get(req.params.id), ctx.w.t) }))
  api.post('/tickets/:id/actions', (req, res) => {
    ctx.w.tickets.get(req.params.id)
    const b = body(req, ['action', 'role', 'assignee', 'note'])
    const action = oneOf(b.action, 'action', ['assign', 'start', 'complete'])
    const ticket = ctx.w.tickets.act(req.params.id, {
      action, role: oneOf(b.role, 'role', STAFF_IDS), assignee: text(b.assignee, 'assignee', { max: 40, optional: action !== 'assign' }), note: text(b.note, 'note', { optional: true }),
    })
    ctx.stream.publish()
    res.json({ ticket: ticketView(ticket, ctx.w.t) })
  })

  tenantRoutes(api, ctx)
  shareRoutes(api, ctx)
}

/** The trading unit in the path; each tenant only reaches its own records. */
export function tradingUnit(ctx, req) {
  const unit = ctx.w.unitById.get(req.params.unitId)
  if (!unit) throw notFound(`No unit ${req.params.unitId}`)
  if (unit.status === 'vacant') throw conflict(`${unit.id} is vacant and has no tenant`)
  return unit
}

function tenantRoutes(api, ctx) {
  const unitOf = (req) => tradingUnit(ctx, req)
  const whitelistOf = (unitId) => [...ctx.w.parking.state.whitelist.values()].filter((v) => v.unitId === unitId)
    .map(({ id, plate: p, label, kind, benefit, addedAt }) => ({ id, plate: p, label, kind, benefit, addedAt: iso(addedAt), parkedNow: ctx.w.parking.state.parked.has(normalisePlate(p)) }))

  api.get('/tenant/:unitId', (req, res) => {
    const unit = unitOf(req)
    const { w } = ctx
    res.json({
      unit,
      footageRequests: [...w.footage.requests.values()].filter((r) => r.unitId === unit.id).reverse().map(requestView),
      vehicles: whitelistOf(unit.id),
      tickets: [...w.tickets.items.values()].filter((t) => t.unitId === unit.id).reverse().map((t) => ticketView(t, w.t)),
      validations: w.validation.of(unit.id).list.map((v) => validationView(w, v)),
    })
  })

  api.post('/tenant/:unitId/footage-requests', (req, res) => {
    const unit = unitOf(req)
    const { w } = ctx
    const b = body(req, ['from', 'to', 'reason'])
    const from = time(b.from, 'from')
    const to = time(b.to, 'to')
    if (from >= to) throw badRequest('from must be before to')
    const longest = w.rules.value('tenant-footage-window')
    if (to - from > longest * HOUR) throw badRequest(`Ask for at most ${longest} hours`)
    if (to > w.t) throw badRequest('The window must be in the past')
    if (from < w.t - RETENTION_DAYS * DAY) throw badRequest(`Recordings are kept for ${RETENTION_DAYS} days`)
    const inc = w.trigger('footage-request', { params: { unitId: unit.id, from, to, reason: text(b.reason, 'reason', { min: 5 }) } })
    ctx.stream.publish()
    res.status(201).json({ request: requestView(w.footage.get(inc.ctx.requestId)), incidentId: inc.id })
  })

  api.post('/tenant/:unitId/vehicles', (req, res) => {
    const unit = unitOf(req)
    const { w } = ctx
    const b = body(req, ['plate', 'label', 'kind', 'benefit'])
    const clean = plate(b.plate)
    const key = normalisePlate(clean)
    if (w.parking.state.whitelist.has(key)) throw conflict(`${clean} is already on the whitelist`)
    if (whitelistOf(unit.id).length >= MAX_WHITELIST) throw conflict(`A unit can register ${MAX_WHITELIST} vehicles`)
    const entry = {
      plate: clean, unitId: unit.id, label: text(b.label, 'label', { max: 40, optional: true }) ?? 'Staff vehicle',
      kind: oneOf(b.kind ?? 'car', 'kind', ['car', 'twoWheeler']), benefit: oneOf(b.benefit ?? 'free', 'benefit', ['free', 'validated']),
      addedAt: w.t, id: `WL-${String(++w.parking.state.whitelistSerial).padStart(3, '0')}`,
    }
    // Registered cars come to work from the next morning on.
    if (entry.kind === 'car') Object.assign(entry, { commutes: true, arriveHour: 9.5, lastDay: dayStart(w.t) })
    w.parking.state.whitelist.set(key, entry)
    res.status(201).json({ vehicle: whitelistOf(unit.id).find((v) => v.id === entry.id) })
  })
  api.delete('/tenant/:unitId/vehicles/:id', (req, res) => {
    const unit = unitOf(req)
    const hit = [...ctx.w.parking.state.whitelist].find(([, v]) => v.id === req.params.id && v.unitId === unit.id)
    if (!hit) throw notFound(`No vehicle ${req.params.id} for ${unit.id}`)
    ctx.w.parking.state.whitelist.delete(hit[0])
    res.status(204).end()
  })

  api.post('/tenant/:unitId/tickets', (req, res) => {
    const unit = unitOf(req)
    const { w } = ctx
    const b = body(req, ['category', 'title', 'detail', 'priority'])
    const category = oneOf(b.category, 'category', Object.keys(CATEGORY_ROLE))
    const ticket = tenantTicket(w, unit, {
      category, title: text(b.title, 'title', { max: 80, min: 3 }), detail: text(b.detail, 'detail', { max: 500, optional: true }), priority: oneOf(b.priority ?? 'P2', 'priority', ['P1', 'P2', 'P3']),
    })
    ctx.stream.publish()
    res.status(201).json({ ticket: ticketView(ticket, w.t) })
  })
}

function shareRoutes(api, ctx) {
  api.get('/footage-requests/:id', (req, res) => res.json({ request: requestView(ctx.w.footage.get(req.params.id)) }))
  api.post('/footage-requests/:id/revoke', (req, res) => {
    ctx.w.footage.get(req.params.id)
    const role = oneOf(body(req, ['role']).role, 'role', ROLE_IDS)
    if (!['security-lead', 'mall-manager'].includes(role)) throw forbidden('Only the security lead can withdraw a link')
    res.json({ request: requestView(ctx.w.footage.revoke(req.params.id, role)) })
  })
  api.get('/share/:token', (req, res) => res.json({ share: ctx.w.footage.open(req.params.token) }))
}
