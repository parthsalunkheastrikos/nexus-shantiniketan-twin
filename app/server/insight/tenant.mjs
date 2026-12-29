// What a store learns about its own front: people passing, people coming in, capture rate and stay. Worked out from
// the stored head counts of the zone around the store, so it rises and falls with the mall.
//
// ASSUMPTIONS: which share of the zone passes a front (frontage length, distance to escalators and entrances),
// the capture rate and stay per category, and how each store differs from its category. Nothing here is a sales figure.
import { conflict } from '../lib/errors.mjs'
import { dist, mean } from '../lib/geo.mjs'
import { clamp, round, stream } from '../lib/rng.mjs'
import { DAY, DAY_NAMES, dateKey, dayStart, hourOf, HOUR, iso, QUARTER, weekday } from '../lib/time.mjs'

/** Category -> [share of passers-by who come in, minutes they stay] */
const CATEGORY = {
  fashion: [0.09, 14], beauty: [0.08, 9], jewellery: [0.03, 18], electronics: [0.07, 16], food: [0.15, 32], anchor: [0.28, 28],
  entertainment: [0.18, 75], home: [0.07, 15], services: [0.05, 8], kids: [0.1, 16],
}
const MIN_PEERS = 3 // never show an average that would reveal one other store

/** @type {WeakMap<object, Map<string, object>>} */
const profiles = new WeakMap()

/** The fixed traits of a store front. */
function profileOf(w, unit) {
  const known = profiles.get(w) ?? profiles.set(w, new Map()).get(w)
  if (known.has(unit.id)) return known.get(unit.id)
  const rng = stream(w.seed, `front:${unit.id}`)
  const at = mean(unit.polygon)
  const level = w.site.levelNear(unit.level, w.site.retail)
  const metres = unit.frontage.reduce((s, [a, b]) => s + dist(a, b), 0)
  const magnets = [...w.assets.filter((a) => a.level === level && a.type === 'escalator'), ...w.site.entrances.filter((g) => g.level === level)].map((a) => dist(a.at, at))
  const near = magnets.length ? Math.exp(-Math.min(...magnets) / 18) : 0
  const [capture, stay] = CATEGORY[unit.category]
  const profile = {
    zone: w.site.zoneAt(level, at), frontageM: round(metres, 1),
    passShare: clamp((0.1 + 0.012 * metres + 0.2 * near) * (0.9 + 0.2 * rng.next()), 0.08, 0.7),
    capture: capture * (unit.kiosk ? 0.6 : 1) * (0.8 + 0.45 * rng.next()), stayMin: stay * (unit.kiosk ? 0.4 : 1) * (0.85 + 0.3 * rng.next()),
  }
  known.set(unit.id, profile)
  return profile
}

const bump = (h, at, width) => Math.exp(-(((h - at) / width) ** 2) / 2)
/** Food sells at meal times; other stores catch a little more in the evening. */
const pull = (category, h) => (category === 'food' ? 0.6 + 0.9 * bump(h, 13.5, 1) + 1.1 * bump(h, 20, 1.2) : 0.9 + 0.25 * bump(h, 19, 2))

/** One row per stored quarter hour. */
export function quarters(w, unit, from, to) {
  const p = profileOf(w, unit)
  const stay = w.history.series(p.zone.id, 'dwellMin', from, to)
  return w.history.series(p.zone.id, 'people', from, to).map(({ t, v }, i) => {
    const h = hourOf(t - QUARTER / 2)
    const open = h >= 10 && h < 22
    const passersBy = open ? (v / Math.max(5, stay[i].v)) * 15 * p.passShare : 0
    const noise = 0.88 + 0.24 * stream(w.seed, `${unit.id}:${t}`).next()
    return { t, passersBy, visitors: Math.min(passersBy, passersBy * p.capture * pull(unit.category, h) * noise) }
  })
}

const totals = (rows) => rows.reduce((s, r) => ({ passersBy: s.passersBy + r.passersBy, visitors: s.visitors + r.visitors }), { passersBy: 0, visitors: 0 })
const rate = ({ passersBy, visitors }) => (passersBy ? round((visitors / passersBy) * 100, 1) : null)
const whole = ({ passersBy, visitors }) => ({ passersBy: Math.round(passersBy), visitors: Math.round(visitors) })
const clock = (h) => `${String(h).padStart(2, '0')}:00`

/** @param {object} w @param {object} unit @param {number} from @param {number} to epoch ms, inside the stored history */
export function tenantInsights(w, unit, from, to) {
  if (unit.status !== 'operational') throw conflict(`${unit.id} is not trading (${unit.status})`)
  const p = profileOf(w, unit)
  const rows = quarters(w, unit, from, to)
  const all = totals(rows)
  const stayMin = Math.round(p.stayMin)

  const days = new Map()
  for (const r of rows) days.set(dayStart(r.t - 1), [...(days.get(dayStart(r.t - 1)) ?? []), r])
  const byDay = [...days].map(([d, list]) => ({ date: dateKey(d), weekday: DAY_NAMES[weekday(d)], ...whole(totals(list)), captureRatePct: rate(totals(list)), partial: d < from || d + DAY > to }))
  const byHour = Array.from({ length: 12 }, (_, i) => {
    const hour = 10 + i
    const list = rows.filter((r) => Math.floor(hourOf(r.t - 1)) === hour)
    const hours = Math.max(1, list.length / 4)
    const sum = totals(list)
    return { hour, ...whole({ passersBy: sum.passersBy / hours, visitors: sum.visitors / hours }), captureRatePct: rate(sum) }
  })
  const busy = byHour.reduce((b, x) => (x.visitors > b.visitors ? x : b))
  const quiet = byHour.reduce((b, x) => (x.visitors < b.visitors ? x : b))
  const peers = w.mall.units.filter((u) => u.id !== unit.id && u.category === unit.category && u.kiosk === unit.kiosk && u.status === 'operational')
  const peerRate = peers.length >= MIN_PEERS ? round(peers.reduce((s, u) => s + rate(totals(quarters(w, u, Math.max(from, to - DAY), to))), 0) / peers.length, 1) : null
  const before = from - (to - from) >= w.history.range().from ? totals(quarters(w, unit, from - (to - from), from)) : null
  return {
    unitId: unit.id, name: unit.name, category: unit.category, from: iso(from), to: iso(to), zone: p.zone.id, frontageM: p.frontageM,
    totals: { ...whole(all), captureRatePct: rate(all), dwellMin: stayMin },
    now: { visitorsLast15Min: Math.round(rows.at(-1)?.visitors ?? 0), inStore: Math.round(((rows.at(-1)?.visitors ?? 0) / 15) * p.stayMin) },
    previous: before && { ...whole(before), captureRatePct: rate(before) }, peers: peerRate === null ? null : { stores: peers.length, captureRatePct: peerRate, basis: 'Average of the same category over the last day of this window' },
    byDay, byHour, busiestHour: busy.hour, quietestHour: quiet.hour,
    advice: `Staff the ${clock(busy.hour)} hour first: about ${busy.visitors} people an hour come in. ${clock(quiet.hour)} is the quietest hour and suits deliveries or a promotion.`,
    modelled: true, simulated: true, module: 'ML & AI Central',
  }
}

/** The air handler data behind a comfort complaint. @returns {{ evidence: object[], finding: object }} */
export function comfortEvidence(w, unit) {
  const zone = w.site.zoneAt(w.site.levelNear(unit.level, w.site.retail), mean(unit.polygon))
  const z = w.climate.zones.get(zone.id)
  const people = w.people.state.zones.get(zone.id)
  const at = iso(w.t)
  const row = (system, label, value, unitText, id, channel) => ({ system, label, value, unit: unitText, id, channel, module: 'Konnekt', at, phase: 'detected' })
  const pct = (v) => Math.round(v * 100)
  const evidence = [
    row('Climate sensors', `Temperature, ${zone.name}`, round(z.tempC, 1), '°C', zone.id, 'tempC'),
    row('Climate sensors', `CO2, ${zone.name}`, Math.round(z.co2), 'ppm', zone.id, 'co2'),
    row('People counting', `People, ${zone.name}`, Math.round(people.people), 'people', zone.id, 'people'),
    ...z.ahus.flatMap((a) => [row('BMS', `${a.id} damper command`, pct(a.command), '%', a.id, 'commandPct'), row('BMS', `${a.id} damper position`, pct(a.damper), '%', a.id, 'damperPct')]),
  ]
  const stuck = z.ahus.find((a) => a.command - a.damper > 0.25)
  const incident = [...w.engine.incidents.values()].find((i) => i.def.category === 'building' && i.location?.zone === zone.id && !['closed', 'rejected'].includes(i.status))
  const link = { zoneId: zone.id, assetId: (stuck ?? z.ahus[0]).id, incidentId: incident?.id ?? null }
  const temperature = `${zone.name} is at ${round(z.tempC, 1)} °C`
  if (stuck) return { evidence, finding: { cause: 'damper-stuck', text: `${temperature}. ${stuck.id} is asked for ${pct(stuck.command)}% but its damper stands at ${pct(stuck.damper)}%.`, ...link } }
  if (z.tempC >= w.rules.value('comfort-temperature')) return { evidence, finding: { cause: 'too-warm', text: `${temperature}, above the limit. The dampers follow their command, so the load is high.`, ...link } }
  return { evidence, finding: { cause: 'none', text: `${temperature} and its air handlers follow their command. The cause is probably inside the store.`, ...link } }
}

/**
 * Visitors of each store over [from, to], from the hourly summary, which reaches further back than the 15-minute store.
 * @returns {(unit: object, from: number, to: number) => number} zone series are read once per reader
 */
export function visitorReader(w) {
  const zones = new Map()
  const series = (id) => zones.get(id) ?? zones.set(id, { people: w.history.summary(id, 'people'), stay: new Map(w.history.summary(id, 'dwellMin').map((h) => [h.t, h.avg])) }).get(id)
  return (unit, from, to) => {
    const p = profileOf(w, unit)
    const { people, stay } = series(p.zone.id)
    let sum = 0
    for (const h of people) {
      const hour = hourOf(h.t - HOUR / 2)
      if (h.t <= from || h.t > to || hour < 10 || hour >= 22) continue
      sum += (h.avg / Math.max(5, stay.get(h.t))) * 60 * p.passShare * p.capture * pull(unit.category, hour)
    }
    return sum
  }
}

export const INSIGHT_DAYS = 7
export const INSIGHT_MIN = HOUR
