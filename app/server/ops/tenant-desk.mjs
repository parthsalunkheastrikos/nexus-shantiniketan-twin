// Maintenance requests from tenants. One function creates them for the portal and for the simulated past, so that
// the ticket KPIs of the recorded week have something real to count, late ones included.
import { comfortEvidence } from '../insight/tenant.mjs'
import { mean } from '../lib/geo.mjs'
import { stream } from '../lib/rng.mjs'
import { isOpen } from '../lib/time.mjs'
import { pointPlace } from '../scenarios/common.mjs'
import { roleName } from './roles.mjs'
import { CATEGORY_ROLE } from './tickets.mjs'

const PER_HOUR = 0.35 // ASSUMED: about four requests a day
const LATE = 0.12 // ASSUMED share done after the target time
const TITLES = { hvac: 'Store feels warm', electrical: 'Spot lights are out', plumbing: 'Tap drips', cleaning: 'Spill at the store entrance', other: 'Shutter is hard to close' }

/** @param {object} w @param {object} unit @param {{ category: string, title: string, detail?: string, priority: 'P1'|'P2'|'P3', past?: boolean }} input */
export function tenantTicket(w, unit, { category, ...input }) {
  const at = mean(unit.polygon)
  return w.tickets.create({
    kind: 'maintenance', category, ...input, role: CATEGORY_ROLE[category], unitId: unit.id,
    location: pointPlace(w, unit.level, at, `${unit.name}, ${unit.unitNo}`, { unitId: unit.id }),
    // A comfort complaint carries the air handler data behind it.
    ...(category === 'hvac' && comfortEvidence(w, unit)),
    ...(category === 'cleaning' && { assignee: w.tickets.nearestHousekeeper(unit.level, at) }),
  })
}

export function createTenantDesk(world, seed) {
  const rng = stream(seed, 'tenant-desk')
  const units = world.mall.units.filter((u) => u.status === 'operational')
  let open = []
  return {
    /** @param {number} dt seconds @param {boolean} past new requests are only simulated before the demo starts; afterwards people send them */
    step(dt, past) {
      if (past && isOpen(world.t) && rng.next() < (PER_HOUR * dt) / 3600) {
        const category = rng.pick(Object.keys(TITLES))
        const ticket = tenantTicket(world, rng.pick(units), { category, title: TITLES[category], priority: rng.next() < 0.7 ? 'P2' : 'P3', past: true })
        const share = rng.next() < LATE ? 1.1 + 0.5 * rng.next() : 0.3 + 0.6 * rng.next()
        open.push({ ticket, doneAt: ticket.createdAt + share * (ticket.dueAt - ticket.createdAt) })
      }
      for (const { ticket } of open.filter((x) => world.t >= x.doneAt)) world.tickets.close(ticket.id, roleName(ticket.role), 'Work completed')
      open = open.filter((x) => world.t < x.doneAt)
    },
  }
}
