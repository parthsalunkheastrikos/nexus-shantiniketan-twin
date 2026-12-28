// Management KPIs, each with the way it is worked out. The period before comes from the hourly summary when stored.
import { dateKey, DAY, dayStart, iso, isOpen, MIN, QUARTER } from '../lib/time.mjs'
import { round } from '../lib/rng.mjs'
import { total } from '../sim/history.mjs'
import { recordOf } from './pattern.mjs'

const CAR_BAYS = 1385

const mean = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null)
const share = (list, good) => (list.length ? (list.filter(good).length / list.length) * 100 : null)

/** Sum of a 15-minute total channel; the hourly summary fills in where the fine history has ended. */
function sumOf(w, channel, from, to) {
  if (from >= w.history.range().from) return total(w.history.series('mall', channel, from, to))
  if (w.past.from === null || from < w.past.from) return null
  return w.history.summary('mall', channel, from, to).reduce((s, h) => s + h.sum, 0)
}

/** One value per calendar day that is completely inside the window. */
function daily(w, channel, from, to, scale = 1) {
  const out = []
  for (let d = dayStart(from - 1) + DAY; d + DAY <= to; d += DAY) out.push({ date: dateKey(d), value: round(sumOf(w, channel, d, d + DAY) * scale, scale === 1 ? 0 : 2) })
  return out
}

const incidentsIn = (w, from, to) => [...w.past.records, ...[...w.engine.incidents.values()].filter((i) => i.detectedAt).map(recordOf)].filter((r) => r.detectedAt > from && r.detectedAt <= to && r.closedAt)
const ticketsIn = (w, from, to) => [...w.tickets.items.values()].filter((t) => t.createdAt > from && t.createdAt <= to)
const onTime = (t) => t.closedAt !== null && t.closedAt <= t.dueAt
/** Tickets that can be judged: closed, or open past their due time. */
const judged = (w, list) => list.filter((t) => t.closedAt !== null || w.t > t.dueAt)

/** A service index, not a survey: how well the things tenants depend on were kept. */
function serviceIndex(w, from, to) {
  /** Share of the open quarter hours in which every one of these places kept its limit. */
  const kept = (ids, channel, limit) => {
    const broken = new Map()
    for (const id of ids) for (const x of w.history.series(id, channel, from, to)) if (isOpen(x.t - QUARTER)) broken.set(x.t, (broken.get(x.t) ?? false) || x.v >= limit)
    return share([...broken.values()], (b) => !b)
  }
  const warm = w.rules.value('comfort-temperature')
  const odour = w.rules.value('washroom-odour')
  const tenantTickets = judged(w, ticketsIn(w, from, to).filter((t) => t.unitId))
  const footage = judged(w, ticketsIn(w, from, to).filter((t) => t.incidentId && w.engine.get(t.incidentId).def.category === 'tenant'))
  const parts = [
    { key: 'comfort', label: 'Opening hours with every area under the temperature limit', weight: 30, value: kept(w.site.zones.map((z) => z.id), 'tempC', warm) },
    { key: 'washrooms', label: 'Opening hours with every washroom under the odour limit', weight: 20, value: kept([...w.washrooms.rooms.keys()], 'odour', odour) },
    { key: 'tickets', label: 'Tenant tickets done in time', weight: 30, value: share(tenantTickets, onTime) },
    { key: 'footage', label: 'Footage requests done in time', weight: 20, value: share(footage, onTime) },
  ]
  const known = parts.filter((p) => p.value !== null)
  const weight = known.reduce((s, p) => s + p.weight, 0)
  return { value: weight ? known.reduce((s, p) => s + p.value * p.weight, 0) / weight : null, parts: parts.map((p) => ({ ...p, value: p.value === null ? null : round(p.value, 1) })) }
}

/** @param {object} w @param {number} from @param {number} to epoch ms */
export function kpis(w, from, to) {
  const length = to - from
  const before = [from - length, from]
  const kpi = (key, label, unit, better, digits, value, previous, method, extra = {}) => ({
    key, label, unit, value: value === null ? null : round(value, digits), previous: previous === null ? null : round(previous, digits),
    changePct: value !== null && previous ? round((value / previous - 1) * 100, 1) : null, better, method, ...extra,
  })
  const days = length / DAY
  const turnover = (a, b) => {
    const cars = sumOf(w, 'carsIn', a, b)
    return cars === null ? null : cars / CAR_BAYS / days
  }
  const minutes = (a, b) => mean(incidentsIn(w, a, b).map((r) => (r.closedAt - r.detectedAt) / MIN))
  const tickets = ticketsIn(w, from, to)
  const visitors = sumOf(w, 'entries', from, to)
  const kwh = sumOf(w, 'kwh', from, to)
  const index = serviceIndex(w, from, to)
  return {
    from: iso(from), to: iso(to), previousFrom: iso(before[0]), days: round(days, 1),
    kpis: [
      kpi('footfall', 'Footfall', 'people', 'up', 0, visitors, sumOf(w, 'entries', ...before), 'People counted at the four entrances.', { byDay: daily(w, 'entries', from, to) }),
      kpi('parkingTurnover', 'Parking turnover', 'cars per bay per day', 'up', 2, turnover(from, to), turnover(...before), `Cars let in, divided by ${CAR_BAYS} bays and the days in the window.`, { byDay: daily(w, 'carsIn', from, to, 1 / CAR_BAYS) }),
      kpi('energy', 'Energy, common services', 'kWh', 'down', 0, kwh, sumOf(w, 'kwh', ...before), 'Main incomer meter. Tenant supplies are not metered.', { byDay: daily(w, 'kwh', from, to), perVisitorKwh: visitors ? round(kwh / visitors, 2) : null }),
      kpi('ticketSla', 'Tickets done in time', '%', 'up', 1, share(judged(w, tickets), onTime), null, 'Closed tickets inside their target time. Open tickets count once they are late.', {
        created: tickets.length, closed: tickets.filter((t) => t.closedAt !== null).length, late: judged(w, tickets).filter((t) => !onTime(t)).length,
      }),
      kpi('resolveMinutes', 'Time to solve an incident', 'min', 'down', 0, minutes(from, to), minutes(...before), 'Average from alert to closure.', { incidents: incidentsIn(w, from, to).length }),
      kpi('tenantSatisfaction', 'Tenant satisfaction', 'index 0-100', 'up', 1, index.value, null, 'A service index, not a survey: weighted share of what was kept. Parts without data are left out.', { parts: index.parts }),
    ],
    simulated: true, module: 'Viz & AstriVerse',
  }
}
