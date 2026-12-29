// What S!aP adds on top of the operator's parking system: time parked, overstays, pass notices and today's traffic.
import { dayStart, HOUR, hourOf, iso, MIN } from '../lib/time.mjs'
import { normalisePlate, overstayed } from '../sim/parking.mjs'

export const NO_BAY = 'Gate reads show level and zone; an exact bay needs extra cameras.'

/** Shown in the parking panel: whose data is whose. We sit on top of the operator's system and replace nothing. */
export const SOURCES = {
  fromOperator: ['Entry and exit reads: FASTag and number plate', 'Bay counts by level', 'Barriers, payment and tariff', 'Monthly passes and their renewal'],
  added: ['Time parked and overstay flag', 'Find my car by level and zone', 'Exit-queue and long-stay advice', 'Signs, guards and marshals sent', 'A car\'s time linked to incidents and footage', 'Pass expiry notice'],
}

export function overstays(w) {
  const limitHours = w.rules.value('parking-overstay-hours')
  // ASSUMED: the late shows and the queue at the exit are over by half past eleven.
  const afterClosing = hourOf(w.t) >= 23.5 || hourOf(w.t) < 5
  // After closing, every visitor car still inside matters, however short its stay.
  const list = overstayed(w.parking.state, w.t, afterClosing ? 0 : limitHours).map((v) => ({
    plate: v.plate, kind: v.kind, zoneId: v.zoneId, zoneName: w.parking.state.zones.get(v.zoneId).name, enteredAt: v.enteredAt, minutes: Math.round((w.t - v.enteredAt) / MIN), tag: v.tag,
  }))
  return { limitHours, afterClosing, list }
}

export function passList(w) {
  const noticeDays = w.rules.value('parking-pass-notice-days')
  const passes = [...w.parking.state.passes.values()].map((p) => {
    const daysLeft = Math.floor((p.until - dayStart(w.t)) / (24 * HOUR))
    return { id: p.id, plate: p.plate, until: iso(p.until).slice(0, 10), daysLeft, status: p.until <= w.t ? 'expired' : daysLeft <= noticeDays ? 'expiring' : 'active', parkedNow: w.parking.state.parked.has(normalisePlate(p.plate)) }
  }).sort((a, b) => a.daysLeft - b.daysLeft)
  return { noticeDays, passes }
}

const BANDS = [['Under 1 hour', 60], ['1 to 2 hours', 120], ['2 to 4 hours', 240], ['Over 4 hours', Infinity]]

/** Vehicles that left today: how many, and how long they stayed. */
export function stayReport(w) {
  const list = w.parking.state.stays
  let from = 0
  const stays = BANDS.map(([label, to]) => {
    const visits = list.filter((m) => m >= from && m < to).length
    from = to
    return { label, visits }
  })
  return { entries: w.parking.state.entriesToday, left: list.length, averageStayMin: list.length ? Math.round(list.reduce((a, b) => a + b, 0) / list.length) : null, stays }
}
