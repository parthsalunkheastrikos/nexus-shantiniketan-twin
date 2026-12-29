// Work tickets with an SLA clock. Incidents own one ticket each (mirrored); tenants and washroom QR
// feedback create stand-alone ones.
import { conflict, forbidden, notFound } from '../lib/errors.mjs'
import { dist } from '../lib/geo.mjs'
import { stream } from '../lib/rng.mjs'
import { iso, MIN } from '../lib/time.mjs'
import { LEVEL_ORDER } from '../model/site.mjs'
import { mayActAs, roleName } from './roles.mjs'

/** Minutes to resolve, by priority (assumed SLA). */
export const SLA_MIN = { P1: 30, P2: 120, P3: 480 }
export const CATEGORY_ROLE = { hvac: 'hvac-technician', electrical: 'electrician', plumbing: 'plumber', cleaning: 'housekeeping', other: 'facility-manager' }
const HOUSEKEEPERS = 8

export function createTickets(world, seed) {
  const rng = stream(seed, 'staff')
  const items = new Map()
  const changed = new Set()
  let serial = 0
  const extra = { round: 0, past: 0, advice: 0 }
  /** Simulated housekeeping positions; ids only, no names. */
  const housekeepers = Array.from({ length: HOUSEKEEPERS }, (_, i) => {
    const level = world.site.retail[i % world.site.retail.length]
    return { id: `Housekeeping ${i + 1}`, level, at: rng.pick(world.site.levels.get(level).grid) }
  })

  function nearestHousekeeper(level, at) {
    // One floor apart counts like a 60 m walk.
    const cost = (h) => dist(h.at, at) + 60 * Math.abs(LEVEL_ORDER.indexOf(h.level) - LEVEL_ORDER.indexOf(level))
    return housekeepers.reduce((b, h) => (cost(h) < cost(b) ? h : b)).id
  }

  function get(id) {
    const ticket = items.get(id)
    if (!ticket) throw notFound(`No ticket ${id}`)
    return ticket
  }
  const note = (ticket, actor, text) => {
    ticket.log.push({ at: world.t, actor, text })
    changed.add(ticket.id)
  }

  return {
    items, changed, get, note, nearestHousekeeper,
    /** @param {{ kind: string, title: string, priority: 'P1'|'P2'|'P3', role: string, location: object, detail?: string, assignee?: string, incidentId?: string, unitId?: string, washroomId?: string, roundId?: string, past?: boolean, slaMin?: number }} t */
    create({ slaMin, past = false, ...t }) {
      // Round alerts and simulated past requests have their own numbers, so the others stay in step with the incidents.
      const series = t.kind === 'round' || t.kind === 'advice' ? t.kind : past ? 'past' : null
      const id = series ? `TKT-${series[0].toUpperCase()}${String(++extra[series]).padStart(4, '0')}` : `TKT-${String(++serial).padStart(4, '0')}`
      const ticket = { id, status: 'open', createdAt: world.t, dueAt: world.t + (slaMin ?? SLA_MIN[t.priority]) * MIN, closedAt: null, ...t, log: [] }
      items.set(id, ticket)
      note(ticket, 'system', 'Ticket created')
      if (ticket.assignee) note(ticket, 'system', `Assigned to ${ticket.assignee}`)
      return ticket
    },
    /** Close a ticket because its reason is gone. Does nothing when somebody closed it already. */
    close(id, actor, text) {
      const ticket = get(id)
      if (ticket.status === 'closed') return
      Object.assign(ticket, { status: 'closed', closedAt: world.t })
      note(ticket, actor, text)
    },
    /** @param {string} id @param {{ action: 'assign'|'start'|'complete', role: string, assignee?: string, note?: string }} input */
    act(id, { action, role, assignee, note: text }) {
      const ticket = get(id)
      if (ticket.incidentId) throw conflict(`${id} follows incident ${ticket.incidentId}: act on the incident instead`)
      if (ticket.status === 'closed') throw conflict(`${id} is already closed`)
      if (action === 'assign') {
        if (!['mall-manager', 'command-centre', 'facility-manager', 'housekeeping-lead', 'security-lead', 'parking-supervisor'].includes(role)) throw forbidden(`${roleName(role)} cannot assign tickets`)
        ticket.assignee = assignee
        note(ticket, roleName(role), `Assigned to ${assignee}`)
      } else {
        if (!mayActAs(role, ticket.role)) throw forbidden(`This ticket belongs to ${roleName(ticket.role)}`)
        ticket.status = action === 'start' ? 'in-progress' : 'closed'
        if (action === 'complete') {
          ticket.closedAt = world.t
          if (ticket.washroomId) world.washrooms.clean(world.washrooms.rooms.get(ticket.washroomId), world.t)
          if (ticket.adviceId) world.advice.done(world, ticket)
        }
        note(ticket, roleName(role), action === 'start' ? 'Work started' : 'Work completed')
      }
      if (text) note(ticket, roleName(role), text)
      return ticket
    },
  }
}

export const ticketView = (t, now) => ({
  ...t, createdAt: iso(t.createdAt), dueAt: iso(t.dueAt), closedAt: t.closedAt && iso(t.closedAt),
  breached: (t.closedAt ?? now) > t.dueAt, log: t.log.map((l) => ({ ...l, at: iso(l.at) })),
})
