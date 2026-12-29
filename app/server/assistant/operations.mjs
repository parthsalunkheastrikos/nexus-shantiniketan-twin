// Answers about footfall, parking, energy, washrooms, queues, cameras, incidents and stores.
import { NO_BAY } from '../insight/stays.mjs'
import { clockText, DAY, dayStart, dayText, iso } from '../lib/time.mjs'
import { chillerExcessPct } from '../sim/energy.mjs'
import { average, peak, total } from '../sim/history.mjs'
import { normalisePlate } from '../sim/parking.mjs'
import { gateLanes, gateWaitSec, queueIn10 } from '../sim/people.mjs'
import { washroomStatus } from '../sim/washrooms.mjs'
import { cannot, chart, fmt, focusAsset, focusZone, openIncident, plural, row, whole } from './reply.mjs'
import { otherDays } from './window.mjs'

const level = (w, id) => w.mall.levels.find((l) => l.id === id).name
const isLive = (i) => ['open', 'in-progress', 'recovering'].includes(i.status)
const latest = (list) => list.reduce((b, x) => (x.t > b ? x.t : b), 0)

export function footfall(q, w, win) {
  const samples = w.history.series('mall', 'entries', win.from, win.to)
  if (!samples.length) return cannot(`I have no footfall for ${win.label} yet.`)
  const count = total(samples)
  const busiest = peak(samples)
  const same = otherDays(win, w).map((d) => ({ v: total(w.history.series('mall', 'entries', d.from, d.to)) }))
  const usual = average(same)
  const compare = same.length && usual ? ` The other ${same.length} days average ${whole(usual)} in the same hours.` : ''
  return {
    text: `${whole(count)} people entered on ${win.label}, counted up to ${clockText(latest(samples))}. The busiest quarter hour ended at ${clockText(busiest.t)} with ${whole(busiest.v)} entries.${compare}`,
    evidence: [
      row('Entries', Math.round(count), 'people', 'mall', 'entries'), ...(compare ? [row('Average of other days, same hours', Math.round(usual), 'people', 'mall', 'entries')] : []),
      ...w.site.entrances.map((g) => row(g.name, Math.round(total(w.history.series(g.id, 'entries', win.from, win.to))), 'people', g.id, 'entries')),
    ],
    charts: [chart(w, 'Entries per 15 minutes', [['Entries', 'mall', 'entries']], win.from, win.to)],
  }
}

export function busiestDay(q, w) {
  const range = w.history.range()
  const days = []
  for (let d = dayStart(range.from) + DAY; d < dayStart(w.t); d += DAY) days.push({ d, v: total(w.history.series('mall', 'entries', d, d + DAY)) })
  const best = peak(days)
  const low = days.reduce((b, x) => (x.v < b.v ? x : b))
  return {
    text: `Of the last ${days.length} full days, ${dayText(best.d)} was the busiest with ${whole(best.v)} visitors. ${dayText(low.d)} was the quietest with ${whole(low.v)}. The average was ${whole(average(days))} a day.`,
    evidence: days.map((x) => row(dayText(x.d), Math.round(x.v), 'people', 'mall', 'entries')),
    charts: [chart(w, 'People inside', [['People', 'mall', 'people']], range.from, w.t)],
  }
}

export function busiestZone(q, w) {
  const ranked = w.site.zones.map((z) => ({ z, s: w.people.state.zones.get(z.id) })).sort((a, b) => b.s.people / b.s.capacity - a.s.people / a.s.capacity)
  const [top] = ranked
  return {
    text: `${top.z.name} is the fullest area now: ${whole(top.s.people)} people, ${whole((top.s.people / top.s.capacity) * 100)}% of its comfort limit. ${whole(w.people.state.inside)} people are in the mall.`,
    evidence: ranked.slice(0, 6).map(({ z, s }) => row(z.name, Math.round(s.people), `people, ${whole((s.people / s.capacity) * 100)}% full`, z.id, 'people')),
    charts: [chart(w, 'People today', ranked.slice(0, 3).map(({ z }) => [z.name, z.id, 'people']), dayStart(w.t), w.t)],
    actions: [focusZone(top.z)],
  }
}

/** Head count of one zone over the asked window. */
export function zonePeople(zone, w, win) {
  const samples = w.history.series(zone.id, 'people', win.from, win.to)
  if (!samples.length) return cannot(`I have no head counts for ${zone.name} on ${win.label} yet.`)
  const top = peak(samples)
  const now = win.to === w.t ? ` There are ${whole(w.people.state.zones.get(zone.id).people)} now.` : ''
  return {
    text: `${zone.name} held at most ${whole(top.v)} people on ${win.label}, at ${clockText(top.t)}.${now} This is a head count, not the number of visits.`,
    evidence: [row('Most people', Math.round(top.v), `people at ${clockText(top.t)}`, zone.id, 'people'), row('Average', Math.round(average(samples)), 'people', zone.id, 'people')],
    charts: [chart(w, `People in ${zone.name}`, [['People', zone.id, 'people']], win.from, win.to)],
    actions: [focusZone(zone)],
  }
}

export function dwell(q, w) {
  const ranked = w.site.zones.map((z) => ({ z, v: w.people.state.zones.get(z.id).dwellMin })).sort((a, b) => b.v - a.v)
  return {
    text: `People stay longest in ${ranked[0].z.name}: about ${whole(ranked[0].v)} minutes. The shortest stay is in ${ranked.at(-1).z.name}, about ${whole(ranked.at(-1).v)} minutes. Dwell time is modelled, not measured.`,
    evidence: ranked.map(({ z, v }) => row(z.name, Math.round(v), 'min', z.id, 'dwellMin')),
    actions: [focusZone(ranked[0].z)],
  }
}

export function parkingNow(q, w) {
  const { cars, twoWheelers } = w.parking.totals()
  const zones = [...w.parking.state.zones.values()].sort((a, b) => b.free.car.length - a.free.car.length)
  const queued = [...w.parking.state.gates.values()].sort((a, b) => b.queue - a.queue)[0]
  return {
    text: `${whole(1385 - cars)} of 1,385 car bays and ${whole(1000 - twoWheelers)} of 1,000 two-wheeler bays are free. ${zones[0].name} has the most room with ${plural(zones[0].free.car.length, 'free car bay')}. The longest entry queue is ${plural(queued.queue, 'vehicle')} at ${w.assetById.get(queued.id).label.toLowerCase()}.`,
    evidence: zones.map((z) => row(z.name, z.free.car.length, `of ${z.cars} car bays free`, z.id, 'carsUsed')),
    charts: [chart(w, 'Cars parked today', [['Cars', 'mall', 'carsUsed']], dayStart(w.t), w.t)],
    actions: [focusAsset(w.assetById.get(zones[0].id))],
  }
}

export function findCar(q, w) {
  const match = q.toUpperCase().match(/[A-Z]{2}[\s-]?\d{2}[\s-]?[A-Z]{1,3}[\s-]?\d{4}/)
  if (!match) return cannot('Give me the full number plate, for example KA 00 NX 1001.')
  const v = w.parking.state.parked.get(normalisePlate(match[0]))
  if (!v) return cannot(`No vehicle with plate ${match[0]} is parked here now.`)
  const zone = w.parking.state.zones.get(v.zoneId)
  return {
    text: `${v.plate} is in ${zone.name}, on ${level(w, zone.level)}. It came in at ${clockText(v.enteredAt)} on ${dayText(v.enteredAt)}. ${NO_BAY}`,
    evidence: [row('Zone', zone.name, undefined, zone.id), row('Level', level(w, zone.level)), row('Entered', iso(v.enteredAt))],
    actions: [focusAsset(w.assetById.get(zone.id))],
  }
}

const SYSTEM_NAMES = { chillers: 'Chillers', heatRejection: 'Cooling towers and pumps', ahus: 'Air handlers', lighting: 'Lighting', verticalTransport: 'Lifts and escalators', parking: 'Parking', other: 'Other' }

export function energyUse(q, w, win) {
  const samples = w.history.series('mall', 'kwh', win.from, win.to)
  if (!samples.length) return cannot(`I have no meter readings for ${win.label} yet.`)
  const used = total(samples)
  const systems = Object.keys(SYSTEM_NAMES).map((s) => ({ s, v: total(w.history.series(`MTR-SYS-${s}`, 'kwh', win.from, win.to)) })).sort((a, b) => b.v - a.v)
  const same = otherDays(win, w).map((d) => ({ v: total(w.history.series('mall', 'kwh', d.from, d.to)) }))
  const usual = average(same)
  const gap = usual ? (used / usual - 1) * 100 : 0
  const compare = same.length ? ` That is ${whole(Math.abs(gap))}% ${gap >= 0 ? 'above' : 'below'} the average of the other ${same.length} days for the same hours.` : ''
  return {
    text: `The common services used ${whole(used)} kWh on ${win.label}, metered up to ${clockText(latest(samples))}. ${SYSTEM_NAMES[systems[0].s]} took the most, ${whole((systems[0].v / used) * 100)}%.${compare} Tenant supplies are not metered here.`,
    evidence: systems.map(({ s, v }) => row(SYSTEM_NAMES[s], Math.round(v), 'kWh', `MTR-SYS-${s}`, 'kwh')),
    charts: [chart(w, 'Power by system', systems.slice(0, 4).map(({ s }) => [SYSTEM_NAMES[s], `MTR-SYS-${s}`, 'kw']), win.from, win.to)],
  }
}

export function chillers(q, w) {
  const list = w.energy.state.chillers
  const worst = list.reduce((b, c) => (chillerExcessPct(c) > chillerExcessPct(b) ? c : b))
  const excess = chillerExcessPct(worst)
  const past = [...w.engine.incidents.values()].filter((i) => i.def.id === 'chiller-drift' && i.detectedAt)
  const running = list.filter((c) => c.running).length
  const now = excess >= 5 ? `${worst.id} uses ${whole(excess)}% more power than a healthy chiller would for the same cooling.` : running ? 'No running chiller is more than 5% off its expected efficiency.' : 'No chiller is running now.'
  return {
    text: `${running} of ${list.length} chillers are running. ${now}${past.length ? ` The last efficiency incident was ${past.at(-1).id} on ${dayText(past.at(-1).detectedAt)} (${past.at(-1).status}).` : ''}`,
    evidence: list.map((c) => row(w.assetById.get(c.id).label, c.running ? `COP ${fmt(c.cop)}, ${whole(c.kw)} kW` : 'off', undefined, c.id, 'cop')),
    charts: [chart(w, 'Extra power against a healthy chiller', list.slice(0, 3).map((c) => [c.id, c.id, 'excessPct']), w.history.range().from, w.t)],
    actions: [focusAsset(w.assetById.get(worst.id)), ...past.slice(-1).map(openIncident)],
  }
}

export function washroomsNow(q, w) {
  // A room that is being cleaned is never the next one to clean, so it goes last.
  const rank = { attention: 0, due: 1, ok: 2, cleaning: 3 }
  const list = [...w.washrooms.rooms.values()].map((r) => ({ r, status: washroomStatus(r, w.t, w.rules) })).sort((a, b) => rank[a.status] - rank[b.status] || b.r.usesSinceClean - a.r.usesSinceClean)
  const need = list.filter((x) => x.status === 'attention' || x.status === 'due')
  const [first] = list
  const name = (r) => w.assetById.get(r.id).label
  if (first.status === 'cleaning') {
    return {
      text: `All ${list.length} washrooms are being cleaned right now, so none is next.`,
      evidence: [row('Washrooms being cleaned', list.length, `of ${list.length}`)],
    }
  }
  return {
    text: `${need.length ? `${plural(need.length, 'washroom')} should be cleaned next: ${need.map((x) => name(x.r)).join(', ')}.` : 'No washroom needs cleaning right now.'} ${name(first.r)} has had ${plural(first.r.usesSinceClean, 'visit')} since it was cleaned at ${clockText(first.r.cleanedAt)}.`,
    evidence: list.map(({ r, status }) => row(name(r), Math.round(r.usesSinceClean), `visits since cleaning, odour ${Math.round(r.odour)}, ${status}`, r.id, 'uses')),
    actions: [focusAsset(w.assetById.get(first.r.id))],
  }
}

export function queues(q, w) {
  const list = w.site.entrances.map((e) => ({ e, g: w.people.state.gates.get(e.id) })).sort((a, b) => queueIn10(b.g) - queueIn10(a.g))
  const [top] = list
  if (!gateLanes(top.g)) return { text: 'The security lanes are closed now, so there is no queue.', evidence: [] }
  const next = queueIn10(top.g)
  const advice = next > 40 && gateLanes(top.g) < top.g.lanes.length ? ' Open one more lane there now.' : ' No extra lane is needed.'
  return {
    text: `The longest forecast queue is at the ${top.e.name.toLowerCase()}: ${whole(top.g.queue)} waiting now, ${whole(next)} in 10 minutes if arrivals stay the same.${advice}`,
    evidence: list.map(({ e, g }) => row(e.name, Math.round(g.queue), `waiting, ${Math.round(gateWaitSec(g))} s, ${gateLanes(g)} lanes open, ${Math.round(queueIn10(g))} in 10 min`, e.id, 'queue')),
    charts: [chart(w, 'Queue today', list.map(({ e }) => [e.name, e.id, 'queue']), dayStart(w.t), w.t)],
    actions: [focusAsset(w.assetById.get(top.e.id))],
  }
}

export function cameras(q, w) {
  const bad = [...w.vision.faults].map(([id, f]) => ({ c: w.vision.byId.get(id), f }))
  return {
    text: `${w.vision.cameras.length - bad.length} of ${w.vision.cameras.length} cameras are working.${bad.length ? ` Not working: ${bad.map(({ c, f }) => `${c.id} (${f.health}, ${c.meta.nvr})`).join(', ')}.` : ''}`,
    evidence: bad.map(({ c, f }) => row(`${c.id} ${c.label}`, f.health, `since ${clockText(f.since)}`, c.id)),
    actions: bad.slice(0, 3).map(({ c }) => focusAsset(c)),
  }
}

export function incidentsNow(q, w, win) {
  const all = [...w.engine.incidents.values()].filter((i) => i.detectedAt)
  const list = win.given ? all.filter((i) => i.detectedAt > win.from && i.detectedAt <= win.to) : all.filter(isLive)
  const scope = win.given ? `on ${win.label}` : 'open now'
  if (!list.length) return { text: `There are no incidents ${scope}.`, evidence: [] }
  const late = list.filter((i) => i.slaBreached).length
  return {
    text: `${plural(list.length, 'incident')} ${scope}: ${list.map((i) => `${i.def.title} (${i.status})`).join('; ')}. ${late ? `${late} went past the SLA.` : 'All are within the SLA.'}`,
    evidence: list.map((i) => row(i.id, i.def.title, `${i.status}, detected ${dayText(i.detectedAt)} ${clockText(i.detectedAt)}`)),
    actions: list.slice(-4).map(openIncident),
  }
}

export function footageStatus(q, w) {
  const list = [...w.footage.requests.values()]
  const waiting = list.filter((r) => ['awaiting-review', 'awaiting-approval'].includes(r.status))
  return {
    text: `${plural(waiting.length, 'footage request')} ${waiting.length === 1 ? 'is' : 'are'} waiting. ${plural(list.length, 'request')} in total since ${dayText(w.history.range().from)}.`,
    evidence: list.map((r) => row(r.id, w.unitById.get(r.unitId).name, r.status)),
    actions: waiting.map((r) => openIncident(w.engine.get(r.incidentId))),
  }
}

/** Units named in the question, longest name first. */
export const readUnits = (q, w) => w.mall.units.filter((u) => u.name.length > 2 && ` ${q.replace(/[^a-z0-9&' ]/g, ' ')} `.includes(` ${u.name.toLowerCase()} `)).sort((a, b) => b.name.length - a.name.length)

export function whereIs(q, w) {
  const hits = readUnits(q, w)
  if (!hits.length) return cannot('I do not find that store in the unit list.')
  const same = hits.filter((u) => u.name === hits[0].name)
  return {
    text: `${hits[0].name} is on ${same.map((u) => `${level(w, u.level)} (${u.unitNo})`).join(' and ')}.${same.some((u) => u.source === 'plan-feb24') ? ' This comes from the February 2024 floor plan.' : ''}`,
    evidence: same.map((u) => row(u.unitNo, u.name, `${level(w, u.level)}, ${whole(u.areaSqft)} sq ft, ${u.status}`, u.id)),
    actions: same.map((u) => ({ type: 'focusUnit', id: u.id, label: `Show ${u.name}` })),
  }
}
