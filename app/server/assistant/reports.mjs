// Daily and weekly reports, computed from stored history and the incident and ticket registers.
import { clockText, DAY, dayStart, dayText, iso } from '../lib/time.mjs'
import { advise } from '../insight/advice.mjs'
import { average, peak, total } from '../sim/history.mjs'
import { chart, fmt, openIncident, plural, row, whole } from './reply.mjs'

/** Figures for [from, to]; every number is a query on the store. */
function figures(w, from, to) {
  const h = (id, channel) => w.history.series(id, channel, from, to)
  const inside = peak(h('mall', 'people'))
  const warmFrom = w.rules.value('comfort-temperature')
  const cars = peak(h('mall', 'carsUsed'))
  const warm = w.site.zones.map((z) => ({ zone: z, minutes: h(z.id, 'tempC').filter((x) => x.v >= warmFrom).length * 15, peakC: peak(h(z.id, 'tempC'))?.v })).filter((x) => x.minutes)
  const queue = w.site.entrances.map((g) => ({ gate: g, top: peak(h(g.id, 'queue')) })).sort((a, b) => (b.top?.v ?? 0) - (a.top?.v ?? 0))[0]
  const incidents = [...w.engine.incidents.values()].filter((i) => i.detectedAt > from && i.detectedAt <= to)
  const closed = incidents.filter((i) => i.closedAt && i.closedAt <= to)
  return {
    entries: Math.round(total(h('mall', 'entries'))), inside, cars, queue, warm, warmFrom, incidents, closed,
    kwh: Math.round(total(h('mall', 'kwh'))), peakKw: peak(h('mall', 'kw')),
    minutesToClose: Math.round(average(closed.map((i) => ({ v: (i.closedAt - i.detectedAt) / 60e3 })))),
    washroomVisits: Math.round([...w.washrooms.rooms.keys()].reduce((s, id) => s + total(h(id, 'uses')), 0)),
    alerts: w.vision.events.filter((e) => e.at > from && e.at <= to && e.type !== 'camera-restored').length,
  }
}

/** The advice open now, whatever day the report is about. */
function recommendations(w) {
  const open = advise(w).filter((c) => c.status === 'proposed').slice(0, 5)
  if (!open.length) return 'The readings support no recommendation right now.'
  return `As of ${dayText(w.t)}, ${clockText(w.t)}:\n${open.map((c, i) => `${i + 1}. ${c.title} (${c.who.toLowerCase()}, by ${dayText(c.dueAt)} ${clockText(c.dueAt)}).`).join('\n')}`
}

function sections(w, f) {
  const comfort = f.warm.length
    ? f.warm.map((x) => `${x.zone.name} was at or above ${f.warmFrom} °C in ${x.minutes / 15} quarter-hour readings (peak ${fmt(x.peakC)} °C)`).join('. ')
    : `No zone reached ${f.warmFrom} °C`
  return [
    { title: 'Visitors', text: `${whole(f.entries)} people came in. The most inside at once was ${whole(f.inside.v)}, on ${dayText(f.inside.t)} at ${clockText(f.inside.t)}.` },
    { title: 'Queues', text: `The longest security queue was ${whole(f.queue.top.v)} people at the ${f.queue.gate.name.toLowerCase()}, on ${dayText(f.queue.top.t)} at ${clockText(f.queue.top.t)}.` },
    { title: 'Parking', text: `Car parking peaked at ${whole(f.cars.v)} of 1,385 bays, on ${dayText(f.cars.t)} at ${clockText(f.cars.t)}.` },
    { title: 'Energy', text: `Common services used ${whole(f.kwh)} kWh. The highest load was ${whole(f.peakKw.v)} kW, on ${dayText(f.peakKw.t)} at ${clockText(f.peakKw.t)}.` },
    { title: 'Comfort', text: `${comfort}.` },
    { title: 'Washrooms', text: `${whole(f.washroomVisits)} visits were counted.` },
    { title: 'Incidents', text: f.incidents.length
      ? `${plural(f.incidents.length, 'incident')}, ${f.closed.length} closed${f.closed.length ? ` in ${f.minutesToClose} minutes on average` : ''}: ${f.incidents.map((i) => `${i.def.title} (${i.status})`).join('; ')}.`
      : 'No incidents.' },
    { title: 'Recommendations', text: recommendations(w) },
  ]
}

/** @param {object} w world @param {'daily'|'weekly'} kind @param {number} [day] any time on the reported day */
export function report(w, kind, day = w.t) {
  const range = w.history.range()
  const from = kind === 'daily' ? dayStart(day) : Math.max(range.from, w.t - 7 * DAY)
  const to = Math.min(kind === 'daily' ? from + DAY : w.t, w.t)
  if (!w.history.series('mall', 'people', from, to).length) return null
  const f = figures(w, Math.max(from, range.from), to)
  return {
    kind, from: iso(Math.max(from, range.from)), to: iso(to), partial: kind === 'daily' && (to - from < DAY || from < range.from),
    title: kind === 'daily' ? `Daily report, ${dayText(from)}` : `Weekly report to ${dayText(to)}`,
    totals: { entries: f.entries, peakInside: Math.round(f.inside.v), peakCars: f.cars.v, kwh: f.kwh, peakKw: Math.round(f.peakKw.v), incidents: f.incidents.length, incidentsClosed: f.closed.length, washroomVisits: f.washroomVisits, videoAlerts: f.alerts },
    sections: sections(w, f), incidentIds: f.incidents.map((i) => i.id), simulated: true,
  }
}

export function reportReply(kind) {
  return (q, w, win) => {
    const r = report(w, kind, win.day)
    if (!r) return { answered: false, text: `I have no stored readings for ${win.label} yet.` }
    const [from, to] = [Date.parse(r.from), Date.parse(r.to)]
    return {
      text: `${r.title}${r.partial ? ` (so far, up to ${clockText(to)})` : ''}. ${r.sections.map((s) => `${s.title}: ${s.text}`).join(' ')}`,
      evidence: Object.entries({ entries: 'Visitors', peakInside: 'Most people inside', peakCars: 'Most cars parked', kwh: 'Energy, kWh', incidents: 'Incidents' }).map(([k, label]) => row(label, r.totals[k])),
      charts: [chart(w, 'People inside', [['People', 'mall', 'people']], from, to), chart(w, 'Power', [['Common services', 'mall', 'kw']], from, to)],
      actions: r.incidentIds.slice(-4).map((id) => openIncident(w.engine.get(id))),
      report: r,
    }
  }
}
