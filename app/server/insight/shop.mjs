// "For your shop": what one store should do, from its own figures. Other stores appear only as an average of three
// or more, never by name. Visitor figures are modelled from head counts (insight/tenant.mjs).
import { conflict, notFound } from '../lib/errors.mjs'
import { mean as centre } from '../lib/geo.mjs'
import { round } from '../lib/rng.mjs'
import { clockText, DAY, DAY_NAMES, dayStart, dayText, HOUR, hourOf, iso, nextAt, QUARTER, weekday } from '../lib/time.mjs'
import { tenantTicket } from '../ops/tenant-desk.mjs'
import { average } from '../sim/history.mjs'
import { comfortEvidence, quarters, visitorReader } from './tenant.mjs'

const WEEK = 7 * DAY
const MIN_PEERS = 3
const hh = (h) => `${String(h).padStart(2, '0')}:00`
const reading = (label, value, unit) => ({ label, value: typeof value === 'number' ? round(value, 1) : value, ...(unit && { unit }) })
const change = (now, before) => (before ? (now / before - 1) * 100 : 0)

/** Passers-by and visitors of each weekday and trading hour, averaged over the stored days. */
function pattern(w, unit) {
  const cells = new Map()
  for (const r of quarters(w, unit, w.history.range().from, w.t)) {
    const hour = Math.floor(hourOf(r.t - QUARTER / 2))
    if (hour < 10 || hour >= 22) continue
    const day = weekday(r.t - QUARTER / 2)
    const c = cells.get(`${day} ${hour}`) ?? cells.set(`${day} ${hour}`, { day, hour, passersBy: 0, visitors: 0, n: 0 }).get(`${day} ${hour}`)
    c.passersBy += r.passersBy
    c.visitors += r.visitors
    c.n++
  }
  // Four quarter hours make one hour, whatever number of days went in.
  return [...cells.values()].map((c) => ({ day: c.day, hour: c.hour, passersBy: (c.passersBy / c.n) * 4, visitors: (c.visitors / c.n) * 4 }))
}

const sum = (list, key) => list.reduce((s, x) => s + x[key], 0)

/** The coming seven days, starting today, each as that weekday usually goes. */
function comingWeek(w, cells) {
  return Array.from({ length: 7 }, (_, i) => {
    const date = dayStart(w.t) + i * DAY
    const hours = cells.filter((c) => c.day === weekday(date))
    const top = hours.reduce((b, c) => (c.visitors > b.visitors ? c : b))
    return { date, weekday: DAY_NAMES[weekday(date)], visitors: sum(hours, 'visitors'), busiestHour: top.hour, atBusiest: top.visitors }
  })
}

/** Change against last week: this shop, the mall, and the average of its category when that hides every single store. */
function compare(w, unit) {
  const read = visitorReader(w)
  const pct = (u) => change(read(u, w.t - WEEK, w.t), read(u, w.t - 2 * WEEK, w.t - WEEK))
  const mall = (from) => w.history.summary('mall', 'entries', from, from + WEEK).reduce((s, h) => s + h.sum, 0)
  const peers = w.mall.units.filter((u) => u.id !== unit.id && u.category === unit.category && u.kiosk === unit.kiosk && u.status === 'operational')
  return {
    youPct: round(pct(unit), 1), mallPct: round(change(mall(w.t - WEEK), mall(w.t - 2 * WEEK)), 1),
    category: peers.length >= MIN_PEERS ? { stores: peers.length, changePct: round(average(peers.map((u) => ({ v: pct(u) }))), 1) } : null,
  }
}

function requests(w, unit) {
  const own = [...w.tickets.items.values()].filter((t) => t.unitId === unit.id)
  const late = own.filter((t) => (t.closedAt ?? w.t) > t.dueAt).length
  const onTime = own.filter((t) => t.closedAt !== null && t.closedAt <= t.dueAt).length
  return { total: own.length, onTime, late, open: own.length - late - onTime }
}

function validationUse(w, unit) {
  const { list, total, today } = w.validation.of(unit.id)
  return { total, today, week: list.filter((v) => v.validatedAt > w.t - WEEK).length }
}

/** The next time it is this weekday and hour. */
function nextSlot(w, day, hour) {
  let t = nextAt(w.t, hour)
  while (weekday(t) !== day) t += DAY
  return t
}

/** Warns before anyone complains: the air handlers now, or the same hours on stored days. */
function comfortCard(w, unit) {
  const zone = w.site.zoneAt(w.site.levelNear(unit.level, w.site.retail), centre(unit.polygon))
  const limit = w.rules.value('comfort-temperature')
  const { finding } = comfortEvidence(w, unit)
  const warm = w.history.series(zone.id, 'tempC').filter((x) => x.v >= limit)
  const days = new Set(warm.map((x) => dayStart(x.t))).size
  if (finding.cause === 'none' && days < 2) return null
  const usually = warm.length ? Math.floor(average(warm.map((x) => ({ v: hourOf(x.t) })))) : null
  return {
    id: 'comfort', title: 'Ask the facility team to check the air in your area', who: 'Store manager',
    dueAt: finding.cause === 'none' ? nextAt(w.t, Math.max(0, usually - 1)) : w.t + HOUR,
    readings: [reading(`${zone.name} now`, w.climate.zones.get(zone.id).tempC, '°C'),
      ...(finding.cause === 'none' ? [] : [reading('Air handlers', finding.cause === 'damper-stuck' ? 'a damper is stuck' : 'cannot keep up')]),
      ...(days ? [reading('Stored days at or above the limit', days), reading('Usual warm hour', hh(usually))] : [])],
    effect: 'Estimate: a check before the busy hours avoids a warm shop.',
    data: { zoneId: zone.id },
  }
}

function drafts(w, unit, cells, week, against) {
  const out = []
  const mean = sum(week, 'visitors') / week.length
  const best = week.reduce((b, d) => (d.atBusiest > b.atBusiest ? d : b))
  const bestDay = weekday(best.date)
  out.push({
    id: 'staff', title: `Put your full team on the floor on ${best.weekday} from ${hh(best.busiestHour)}`, who: 'Store manager', dueAt: nextSlot(w, bestDay, best.busiestHour),
    readings: [reading('Visitors in that hour, as usual', best.atBusiest), reading('Your average hour that day', best.visitors / 12)],
    effect: 'Estimate: fewer visitors leave without being served in your busiest hour.', data: { day: bestDay, hour: best.busiestHour, usual: best.atBusiest },
  })
  // The hour with the most people walking past who do not usually come in.
  const rate = sum(cells, 'visitors') / sum(cells, 'passersBy')
  const slot = cells.reduce((b, c) => (c.passersBy * rate - c.visitors > b.passersBy * rate - b.visitors ? c : b))
  const missed = slot.passersBy * rate - slot.visitors
  out.push({
    id: 'offer', title: `Run your offer on ${DAY_NAMES[slot.day]} from ${hh(slot.hour)}`, who: 'Store manager', dueAt: nextSlot(w, slot.day, slot.hour),
    readings: [reading('Walk past in that hour', slot.passersBy), reading('Come in', slot.visitors), reading('At your usual rate it would be', slot.passersBy * rate)],
    effect: `Estimate: about ${Math.max(1, Math.round(missed / 2))} more visitors in that hour if the offer closes half the gap.`, data: { day: slot.day, hour: slot.hour, usual: slot.visitors },
  })
  const busy = week.slice(1).find((d) => d.visitors >= mean * (1 + w.rules.value('shop-busy-day') / 100))
  if (busy) {
    out.push({
      id: 'busy', title: `Stock up and bring staff in early for ${busy.weekday}`, who: 'Store manager', dueAt: busy.date + 9 * HOUR,
      readings: [reading(`Visitors on a usual ${busy.weekday}`, busy.visitors), reading('Your average day', mean)],
      effect: `Estimate: about ${Math.round(busy.visitors - mean)} more visitors than on an average day.`, data: { day: weekday(busy.date), usual: busy.visitors },
    })
  }
  const others = against.category?.changePct ?? against.mallPct
  if (against.mallPct - against.youPct >= w.rules.value('advice-visitor-drop')) {
    out.push({
      id: 'visitors', title: 'Change your window display and check who is on the door', who: 'Store manager', dueAt: nextAt(w.t, 10),
      readings: [reading('Your visitors, week on week', against.youPct, '%'), reading('The mall', against.mallPct, '%'), ...(against.category ? [reading('Shops like yours', others, '%')] : [])],
      effect: 'Estimate: winning back part of the gap to the mall.', data: { behind: against.mallPct - against.youPct },
    })
  }
  const comfort = comfortCard(w, unit)
  return comfort ? [...out, comfort] : out
}

/** Did the slot go better than usual? */
function check(w, unit, card, doneAt) {
  if (card.id === 'comfort') {
    const after = w.history.series(card.data.zoneId, 'tempC', doneAt, w.t)
    if (after.length < 4) return { worked: null, text: 'Too early to tell. Checked an hour after the work.' }
    const warm = after.filter((x) => x.v >= w.rules.value('comfort-temperature')).length
    return { worked: warm === 0, text: `${warm} quarter hours at or above the limit since.` }
  }
  if (card.id === 'visitors') {
    if (w.t - doneAt < WEEK) return { worked: null, text: 'Too early to tell. Checked after a week.' }
    const { youPct, mallPct } = compare(w, unit)
    return { worked: mallPct - youPct < card.data.behind, text: `You are now ${round(mallPct - youPct, 1)} points behind the mall.` }
  }
  const { day, hour, usual } = card.data
  const from = card.dueAt
  const to = card.id === 'busy' ? dayStart(from) + DAY : from + HOUR
  if (w.t < to) return { worked: null, text: `Too early to tell. Checked after ${dayText(to - 1)} ${clockText(to)}.` }
  const rows = quarters(w, unit, card.id === 'busy' ? dayStart(from) : from, to)
    .filter((r) => weekday(r.t - QUARTER / 2) === day && (hour === undefined || Math.floor(hourOf(r.t - QUARTER / 2)) === hour))
  const came = sum(rows, 'visitors')
  return { worked: came > usual, text: `${Math.round(came)} came in, ${Math.round(usual)} on a usual day.` }
}

/** A shop's own task is done when it says so; a request is done when the facility team closes it. */
const doneAtOf = (w, record) => (record.ticketId ? w.tickets.get(record.ticketId).closedAt : record.doneAt)

function approved(w, unit, record) {
  const doneAt = doneAtOf(w, record)
  const done = doneAt !== null
  return { ...record.card, status: done ? 'done' : 'approved', ...(record.ticketId && { ticketId: record.ticketId }), ...(done && { outcome: check(w, unit, record.card, doneAt) }) }
}

/** @param {object} w @param {object} unit a trading unit */
export function shopAdvice(w, unit) {
  if (unit.status !== 'operational') throw conflict(`${unit.id} is not trading (${unit.status})`)
  const cells = pattern(w, unit)
  const week = comingWeek(w, cells)
  const against = compare(w, unit)
  const cards = new Map(drafts(w, unit, cells, week, against).map((c) => [c.id, { ...c, status: 'proposed' }]))
  for (const [key, record] of w.advice.shops) {
    if (!key.startsWith(`${unit.id}:`)) continue
    // A finished card makes room for a new one a week later.
    const doneAt = doneAtOf(w, record)
    if (doneAt === null || w.t - doneAt < WEEK || !cards.has(record.card.id)) cards.set(record.card.id, approved(w, unit, record))
  }
  const zone = w.site.zoneAt(w.site.levelNear(unit.level, w.site.retail), centre(unit.polygon))
  return {
    unitId: unit.id, zoneId: zone.id, compare: against,
    week: week.map((d) => ({ date: iso(d.date).slice(0, 10), weekday: d.weekday, visitors: Math.round(d.visitors), busiestHour: d.busiestHour, atBusiest: Math.round(d.atBusiest) })),
    requests: requests(w, unit), validation: validationUse(w, unit), cards: [...cards.values()], modelled: true, simulated: true,
  }
}

const find = (w, unit, id) => {
  const card = shopAdvice(w, unit).cards.find((c) => c.id === id)
  if (!card) throw notFound(`No advice ${id} for ${unit.id}`)
  return card
}

/** The shop approves a card: its own task, or for comfort a real request to the facility team. */
export function approveShop(w, unit, id) {
  const card = find(w, unit, id)
  if (card.status !== 'proposed') throw conflict(`${id} is already approved`)
  const { status, ...draft } = card
  const ticketId = id === 'comfort' ? tenantTicket(w, unit, { category: 'hvac', title: card.title, priority: 'P2' }).id : null
  const record = { card: draft, approvedAt: w.t, doneAt: null, ticketId }
  w.advice.shops.set(`${unit.id}:${id}`, record)
  return approved(w, unit, record)
}

export function finishShop(w, unit, id) {
  const record = w.advice.shops.get(`${unit.id}:${id}`)
  if (!record) throw conflict(`${id} is not approved`)
  if (record.ticketId) throw conflict(`The facility team closes ${record.ticketId}`)
  record.doneAt ??= w.t
  return approved(w, unit, record)
}

export const shopView = ({ data, ...c }) => ({ ...c, dueAt: iso(c.dueAt) })
