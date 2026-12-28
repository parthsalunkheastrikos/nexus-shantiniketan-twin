// PREVENT: looks through every stored incident of the same kind and tests what they have in common.
// Nothing here is canned: with too few incidents, or nothing in common, it says that there is no pattern.
import { clockText, DAY, DAY_NAMES, dayStart, dayText, HOUR, hourOf, iso, MIN, weekday } from '../lib/time.mjs'
import { round } from '../lib/rng.mjs'
import { SUM_CHANNELS } from '../sim/history.mjs'

const SHARE = 0.75 // a factor counts as common when at least three in four incidents have it
const WINDOW_MIN = 60 // minutes around the middle time
const ABOVE = 1.1 // a reading counts as high when it is 10% above the same hour on other days

/** What the pattern finder keeps of an incident. */
export function recordOf(inc) {
  return {
    id: inc.id, scenarioId: inc.def.id, startedAt: inc.startedAt, detectedAt: inc.detectedAt, closedAt: inc.closedAt, peak: inc.peak,
    place: { id: inc.location.assetId ?? inc.location.unitId ?? inc.location.zone, label: inc.location.label }, cause: inc.cause, driver: inc.driver,
  }
}

const mode = (values) => {
  const counts = new Map()
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1)
  return [...counts].reduce((b, x) => (x[1] > b[1] ? x : b), [null, 0])
}
const mean = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0)

/** Minutes of the day, counted from noon when that keeps incidents around midnight together. */
function clockMinutes(list) {
  const day = list.map((r) => hourOf(r.startedAt) * 60)
  const night = day.map((m) => (m + 720) % 1440)
  const span = (l) => Math.max(...l) - Math.min(...l)
  return span(night) < span(day) ? { minutes: night, shift: 720 } : { minutes: day, shift: 0 }
}
const clockOf = (minutes) => {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}
const ref = (r) => ({ id: r.id, at: iso(r.startedAt) })

function dayFactor(list) {
  const [day, matches] = mode(list.map((r) => weekday(r.startedAt)))
  return {
    key: 'weekday', label: 'Day of the week', value: DAY_NAMES[day], day, matches,
    evidence: list.map((r) => ({ incidentId: r.id, label: dayText(r.startedAt), value: DAY_NAMES[weekday(r.startedAt)] })),
  }
}

function timeFactor(list) {
  const { minutes, shift } = clockMinutes(list)
  const middle = minutes.toSorted((a, b) => a - b)[Math.floor(minutes.length / 2)]
  const inside = minutes.filter((m) => Math.abs(m - middle) <= WINDOW_MIN)
  const [first, last] = [Math.min(...inside) - shift, Math.max(...inside) - shift]
  return {
    key: 'time', label: 'Time of day', value: first === last ? clockOf(first) : `${clockOf(first)} to ${clockOf(last)}`, first, matches: inside.length,
    evidence: list.map((r) => ({ incidentId: r.id, label: `Began on ${dayText(r.startedAt)}`, value: clockText(r.startedAt) })),
  }
}

function placeFactor(list) {
  const [id, matches] = mode(list.map((r) => r.place.id))
  return {
    key: 'place', label: 'Place', value: list.find((r) => r.place.id === id).place.label, id, matches,
    evidence: list.map((r) => ({ incidentId: r.id, label: dayText(r.startedAt), value: r.place.label, ...(r.place.id && { id: r.place.id }) })),
  }
}

function causeFactor(list) {
  const known = list.filter((r) => r.cause)
  if (!known.length) return null
  const [key, matches] = mode(known.map((r) => r.cause.key))
  const { label, id } = known.find((r) => r.cause.key === key).cause
  return {
    key: 'cause', label: 'Cause', value: label, id, matches,
    evidence: list.map((r) => ({ incidentId: r.id, label: dayText(r.startedAt), value: r.cause?.label ?? 'not known', ...(r.cause?.id && { id: r.cause.id }), ...(r.cause?.channel && { channel: r.cause.channel }) })),
  }
}

/** Was the reading that drives this incident higher than in the same hour on days without one? */
function driverFactor(w, list) {
  const driver = list.at(-1).driver
  if (!driver) return null
  const field = SUM_CHANNELS.has(driver.channel) ? 'sum' : 'avg'
  const hours = w.history.summary(driver.id, driver.channel)
  if (!hours.length) return null
  const days = new Set(list.map((r) => dayStart(r.startedAt)))
  const rows = list.flatMap((r) => {
    const at = Math.floor(hourOf(r.startedAt))
    const same = (h) => Math.floor(hourOf(h.t - HOUR)) === at
    const own = hours.find((h) => same(h) && dayStart(h.t - HOUR) === dayStart(r.startedAt))
    const usual = mean(hours.filter((h) => same(h) && !days.has(dayStart(h.t - HOUR))).map((h) => h[field]))
    if (!own || !usual) return []
    return [{ r, value: own[field], usual }]
  })
  if (!rows.length) return null
  const matches = rows.filter((x) => x.value >= x.usual * ABOVE).length
  const extra = mean(rows.map((x) => x.value / x.usual - 1))
  return {
    key: 'load', label: driver.label, value: `${Math.round(extra * 100)}% above the same hour on other days`, id: driver.id, matches,
    evidence: rows.map(({ r, value, usual }) => ({
      incidentId: r.id, label: `${driver.label}, ${dayText(r.startedAt)}`, value: round(value, driver.channel === 'outdoorC' ? 1 : 0), usual: round(usual, driver.channel === 'outdoorC' ? 1 : 0),
      unit: driver.unit, id: driver.id, channel: driver.channel,
    })),
  }
}

/** Facts the scenario's own advice may use; every one is computed from the occurrences. */
function advice(def, list, common) {
  const by = Object.fromEntries(common.map((f) => [f.key, f]))
  const done = list.filter((r) => r.closedAt)
  const gaps = list.slice(1).map((r, i) => (r.startedAt - list[i].startedAt) / DAY)
  // Act before the earliest occurrence: a quarter of an hour of margin, rounded down to a half hour.
  const from = clockOf(Math.floor(((by.time?.first ?? hourOf(list.at(-1).startedAt) * 60) - 15) / 30) * 30)
  const { action, effect, role } = def.prevent.advise({
    days: by.weekday ? `On ${by.weekday.value}s` : 'Every day', from, place: by.place?.value ?? list.at(-1).place.label, causeId: by.cause?.id,
    meanMinutes: Math.round(mean(done.map((r) => (r.closedAt - r.startedAt) / MIN))), peak: mean(done.map((r) => r.peak ?? 0)), gapDays: Math.max(1, Math.round(mean(gaps))),
  })
  return { action, role, effect, effectIsEstimate: true, basedOn: list.map((r) => r.id), needsApproval: true, module: 'Agentic (S!a)' }
}

const lower = (text) => text[0].toLowerCase() + text.slice(1)
const times = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`)

/**
 * @param {object} w world @param {object} inc a detected incident
 * @returns {object} see `Prevent` in docs/API.md
 */
export function findPattern(w, inc) {
  const { def } = inc
  const all = [...w.past.records, ...[...w.engine.incidents.values()].filter((i) => i.detectedAt).map(recordOf)]
    .filter((r) => r.scenarioId === def.id && r.detectedAt <= inc.detectedAt).sort((a, b) => a.detectedAt - b.detectedAt || a.id.localeCompare(b.id))
  const earlier = all.filter((r) => r.id !== inc.id)
  const need = w.rules.value('prevent-min-occurrences')
  const since = w.past.from ?? w.history.range().from
  const base = {
    module: 'Agentic (S!a)', rule: 'prevent-min-occurrences', needed: need, computedAt: iso(w.t), searched: { from: iso(since), to: iso(w.t), days: Math.round((w.t - since) / DAY) },
    count: all.length, occurrences: all.map((r) => ({ ...ref(r), detectedAt: iso(r.detectedAt), closedAt: r.closedAt && iso(r.closedAt), weekday: DAY_NAMES[weekday(r.startedAt)], place: r.place.label, current: r.id === inc.id, link: `/api/incidents/${r.id}` })),
    simulated: true,
  }
  const none = (text) => ({ found: false, text, ...base, commonFactors: [], advice: null })
  if (all.length < need) {
    return none(earlier.length
      ? `No pattern yet. This happened ${times(all.length)} in ${base.searched.days} days, and S!a calls it a pattern from ${need} on.`
      : `No pattern. This is the first incident of its kind in ${base.searched.days} days of stored history.`)
  }
  const common = [dayFactor(all), timeFactor(all), placeFactor(all), causeFactor(all), driverFactor(w, all)].filter((f) => f && f.matches / all.length >= SHARE)
  const has = (...keys) => common.some((f) => keys.includes(f.key))
  if (!has('weekday', 'time') || !has('place', 'cause')) return none(`No pattern. This happened ${times(all.length)} in ${base.searched.days} days, but not at a common time and place.`)

  const day = common.find((f) => f.key === 'weekday')
  const time = common.find((f) => f.key === 'time')
  const onDay = day && earlier.every((r) => weekday(r.startedAt) === day.day)
  const when = `${onDay ? `on ${earlier.length} earlier ${day.value}${earlier.length === 1 ? '' : 's'}` : `${times(earlier.length)} before`}${time ? `, starting ${time.value.includes(' to ') ? `between ${time.value.replace(' to ', ' and ')}` : `at ${time.value}`}` : ''}`
  const shared = common.filter((f) => ['place', 'cause', 'load'].includes(f.key)).map((f) => (f.key === 'load' ? `${lower(f.label)} ${f.value}` : f.key === 'cause' ? lower(f.value) : f.value)).join('; ')
  return {
    found: true, text: `This also happened ${when}. In common: ${shared}.`, ...base,
    commonFactors: common.map(({ key, label, value, id, matches, evidence }) => ({ key, label, value, ...(id && { id }), matches, of: all.length, evidence })),
    advice: advice(def, all, common),
  }
}
