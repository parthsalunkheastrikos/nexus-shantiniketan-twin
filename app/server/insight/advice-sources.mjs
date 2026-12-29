// Where advice comes from. Each source reads stored history and the current state, returns a card only when its
// rule is crossed, and can check later whether the finished task made a difference.
//   make(w) -> drafts · apply(w, card) -> the change a completed task makes in the simulation · check(w, card, doneAt)
import { clockText, DAY, DAY_NAMES, dayStart, dayText, HOUR, hourOf, MIN, nextAt, weekday } from '../lib/time.mjs'
import { CHANNELS, NVRS } from '../seed/cameras.mjs'
import { average, peak } from '../sim/history.mjs'
import { normalisePlate } from '../sim/parking.mjs'
import { DG_TANK_L } from '../sim/power.mjs'
import { overstays } from './stays.mjs'
import { storeHealth } from './stores.mjs'

const QUIET = { from: 10, to: 12 }
const whole = (v) => Math.round(v).toLocaleString('en-IN')
const hh = (h) => `${String(h).padStart(2, '0')}:00`
const reading = (label, value, unit) => ({ label, value: typeof value === 'number' ? Math.round(value * 10) / 10 : value, ...(unit && { unit }) })
const card = (kind, subject, rest) => ({ id: `${kind}:${subject}`, ...rest })
const verdict = (worked, text) => ({ worked, text })
const early = (text) => verdict(null, `Too early to tell. ${text}`)
const storedDays = (w) => Math.max(1, Math.round((w.t - w.history.range().from) / DAY))

// ---- security ----

const ALERTS = new Set(['loitering', 'door-held', 'crowding', 'intrusion', 'unattended-object'])

/** Video alerts per area and clock hour: the days they happened on. */
function hotspots(w) {
  const spots = new Map()
  for (const e of w.vision.events) {
    if (!ALERTS.has(e.type)) continue
    const hour = Math.floor(hourOf(e.at))
    const key = `${e.zone ?? e.level} ${hour}`
    const s = spots.get(key) ?? spots.set(key, { zone: e.zone, level: e.level, hour, events: [], days: new Set() }).get(key)
    s.events.push(e)
    s.days.add(dayStart(e.at))
  }
  return [...spots.values()].sort((a, b) => b.days.size - a.days.size || b.events.length - a.events.length || a.hour - b.hour)
}

const zoneName = (w, id) => w.site.zones.find((z) => z.id === id)?.name ?? w.mall.levels.find((l) => l.id === id)?.name ?? id

const hotspot = {
  make(w) {
    const need = w.rules.value('advice-hotspot-events')
    return hotspots(w).filter((s) => s.days.size >= need).slice(0, 2).map((s) => {
      const name = zoneName(w, s.zone)
      const at = nextAt(w.t, s.hour)
      const kinds = [...new Set(s.events.map((e) => e.type.replace('-', ' ')))].join(', ')
      return card('hotspot', `${s.zone}-${s.hour}`, {
        area: 'security', role: 'security-lead', dueAt: at, urgency: 'high', rule: 'advice-hotspot-events',
        title: `Walk a guard round in ${name} from ${hh(s.hour)} to ${hh((s.hour + 1) % 24)}`,
        readings: [reading('Days with an alert in this hour', s.days.size, `of the last ${storedDays(w)}`), reading('Alerts', s.events.length), reading('Kinds', kinds)],
        effect: `Estimate: a guard in the area at that hour should prevent some of the ${s.events.length} alerts seen in this hour.`,
        data: { zone: s.zone, hour: s.hour, perDay: s.events.length / storedDays(w), assetId: s.events.at(-1).cameraId, place: name },
      })
    })
  },
  check(w, c, doneAt) {
    const { zone, hour, perDay } = c.data
    // Only whole occurrences of the hour count.
    let days = 0
    for (let t = nextAt(doneAt, hour); t + HOUR <= w.t; t += DAY) days++
    if (!days) return early(`Checked after the next ${hh(hour)} hour.`)
    const after = w.vision.events.filter((e) => e.at > doneAt && e.zone === zone && ALERTS.has(e.type) && Math.floor(hourOf(e.at)) === hour).length
    return verdict(after / days < perDay, `${after} alerts in this hour over ${days} days since, against ${(perDay * days).toFixed(1)} expected before.`)
  },
}

const FAULTS = new Set(['camera-offline', 'camera-tampered'])
const camera = {
  make(w) {
    const counts = new Map()
    for (const e of w.vision.events) if (FAULTS.has(e.type)) counts.set(e.cameraId, (counts.get(e.cameraId) ?? 0) + 1)
    const need = w.rules.value('advice-camera-faults')
    return [...counts].filter(([, n]) => n >= need).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id, n]) => card('camera', id, {
      area: 'security', role: 'cctv-operator', dueAt: w.t + DAY, urgency: 'medium', rule: 'advice-camera-faults',
      title: `Repair or replace ${id} (${w.vision.byId.get(id).label})`,
      readings: [reading('Times offline or blocked', n, `in ${storedDays(w)} days`)],
      effect: 'Estimate: fewer gaps in the recording at this spot.', data: { cameraId: id, assetId: id },
    }))
  },
  check(w, c, doneAt) {
    if (w.t - doneAt < DAY) return early('Checked one day after the repair.')
    const after = w.vision.events.filter((e) => e.at > doneAt && e.cameraId === c.data.cameraId && FAULTS.has(e.type)).length
    return verdict(after === 0, `${after} faults since the repair.`)
  },
}

const fullRecorders = (w) => NVRS.filter((n) => (n.count / CHANNELS) * 100 >= w.rules.value('advice-recorder-full'))
const recorder = {
  make(w) {
    const full = fullRecorders(w)
    if (!full.length) return []
    return [card('recorder', 'full', {
      area: 'security', role: 'security-lead', dueAt: w.t + 30 * DAY, urgency: 'low', rule: 'advice-recorder-full',
      title: `Plan another recorder: ${full.map((n) => n.id).join(', ')} ${full.length === 1 ? 'is' : 'are'} full`,
      readings: full.map((n) => reading(`${n.id}, ${n.name}`, n.count, `of ${CHANNELS} channels`)),
      effect: 'Estimate: room for new cameras in those areas without moving existing ones.',
    })]
  },
  check(w) {
    const full = fullRecorders(w)
    return full.length ? verdict(null, `${full.map((n) => n.id).join(', ')} still shows no spare channel. It changes when the new recorder is connected.`) : verdict(true, 'Every recorder has spare channels.')
  },
}

// ---- repeat incidents: the pattern finder's advice, raised before the next time ----

const AREA_OF = { security: 'security', safety: 'security', parking: 'parking', building: 'comfort', housekeeping: 'washrooms', energy: 'power', crowd: 'crowd' }

function latestPatterns(w) {
  const all = [...w.past.views.map((v) => ({ id: v.scenarioId, title: v.title, category: v.category, prevent: v.prevent })),
    ...[...w.engine.incidents.values()].map((i) => ({ id: i.def.id, title: i.def.title, category: i.def.category, prevent: i.prevent }))]
  return [...new Map(all.filter((x) => x.prevent).map((x) => [x.id, x])).values()].filter((x) => x.prevent.advice)
}

/** The next time the pattern's weekday and hour come round. */
function expected(w, prevent) {
  const factor = (key) => prevent.commonFactors.find((f) => f.key === key)?.value
  const clock = factor('time')?.match(/(\d\d):(\d\d)/)
  const hour = clock ? Number(clock[1]) + Number(clock[2]) / 60 : 10
  const day = DAY_NAMES.indexOf(factor('weekday'))
  let t = nextAt(w.t, hour)
  while (day >= 0 && weekday(t) !== day) t += DAY
  return t
}

const repeat = {
  make(w) {
    return latestPatterns(w).map((x) => {
      const at = expected(w, x.prevent)
      return card('repeat', x.id, {
        area: x.id === 'power-failure' ? 'dg' : AREA_OF[x.category] ?? 'crowd', role: x.prevent.advice.role, dueAt: at, urgency: at - w.t <= DAY ? 'high' : 'medium', rule: 'prevent-min-occurrences',
        title: x.prevent.advice.action.replace(/\.$/, ''),
        readings: [reading('Kind of incident', x.title), reading('Times it happened', x.prevent.count, `in ${x.prevent.searched.days} days`),
          ...x.prevent.commonFactors.map((f) => reading(f.label, f.value)), reading('Next expected', `${dayText(at)}, ${clockText(at)}`)],
        effect: x.prevent.advice.effect, data: { scenarioId: x.id, at },
      })
    })
  },
  check(w, c, doneAt) {
    if (w.t < c.data.at + 3 * HOUR) return early(`Checked after ${dayText(c.data.at)}, ${clockText(c.data.at)}.`)
    const again = [...w.engine.incidents.values()].filter((i) => i.def.id === c.data.scenarioId && i.detectedAt > doneAt).length
    return verdict(again === 0, again ? `It happened ${again} more time(s).` : 'It has not happened again.')
  },
}

// ---- lighting ----

const inQuietHours = (x) => hourOf(x.t) > QUIET.from && hourOf(x.t) <= QUIET.to

/** Mean kW of the common lighting on these floors in the quiet hours, over (from, to]. */
function quietKw(w, levels, from, to) {
  const circuits = w.services.state.circuits.filter((c) => levels.includes(w.climate.zones.get(c.zone).level))
  const rows = circuits.map((c) => average(w.history.series(c.id, 'kw', from, to).filter(inQuietHours)))
  return w.history.series(circuits[0].id, 'kw', from, to).some(inQuietHours) ? rows.reduce((a, b) => a + b, 0) : null
}

const lighting = {
  make(w) {
    const limit = w.rules.value('advice-quiet-load')
    const factor = w.rules.value('advice-quiet-lighting') / 100
    const quiet = w.site.retail.map((level) => {
      const zones = w.site.zones.filter((z) => z.level === level)
      const capacity = zones.reduce((s, z) => s + w.people.state.zones.get(z.id).capacity, 0)
      const people = zones.reduce((s, z) => s + average(w.history.series(z.id, 'people').filter(inQuietHours)), 0)
      return { level, load: (people / capacity) * 100 }
    }).filter((f) => f.load < limit && (w.energy.state.dim.get(f.level) ?? 1) > factor
      && !(w.energy.state.quiet?.levels.includes(f.level) && w.energy.state.quiet.factor <= factor))
    if (!quiet.length) return []
    const levels = quiet.map((f) => f.level)
    const kw = quietKw(w, levels, w.history.range().from, w.t)
    if (!kw) return []
    const saving = kw * (1 - factor) * (QUIET.to - QUIET.from) * 7
    return [card('lighting', 'quiet', {
      area: 'lighting', role: 'facility-manager', dueAt: nextAt(w.t, QUIET.from), urgency: 'medium', rule: 'advice-quiet-load',
      title: `Set common lighting to ${factor * 100}% on ${levels.join(', ')} from ${hh(QUIET.from)} to ${hh(QUIET.to)}`,
      readings: [...quiet.map((f) => reading(`${f.level}, how full from ${hh(QUIET.from)} to ${hh(QUIET.to)}`, f.load, '%')), reading('Lighting load in those hours', kw, 'kW')],
      effect: `Estimate: about ${whole(saving)} kWh less a week.`, data: { levels, factor, before: kw },
    })]
  },
  apply(w, c) {
    w.energy.state.quiet = { levels: [...new Set([...(w.energy.state.quiet?.levels ?? []), ...c.data.levels])], ...QUIET, factor: c.data.factor }
  },
  check(w, c, doneAt) {
    const after = quietKw(w, c.data.levels, Math.max(doneAt, w.history.range().from), w.t)
    if (after === null) return early(`Checked after the next morning from ${hh(QUIET.from)}.`)
    return verdict(after < c.data.before * 0.95, `Lighting in those hours: ${whole(after)} kW, was ${whole(c.data.before)} kW.`)
  },
}

// ---- power ----

const excessOf = (w, id, from) => average(w.history.series(id, 'excessPct', from, w.t).filter((x) => x.v > 0))
const chiller = {
  make(w) {
    return w.energy.state.chillers.map((c) => ({ c, excess: excessOf(w, c.id, w.t - DAY) })).filter((x) => x.excess >= w.rules.value('advice-chiller-excess')).map(({ c, excess }) => {
      const kw = average(w.history.series(c.id, 'kw', w.t - DAY, w.t))
      return card('chiller', c.id, {
        area: 'power', role: 'hvac-technician', dueAt: w.t + 2 * DAY, urgency: 'medium', rule: 'advice-chiller-excess',
        title: `Clean the condenser of ${w.assetById.get(c.id).label} before it fails`,
        readings: [reading('Extra power against a healthy chiller, last day', excess, '%'), reading('Average load on the meter', kw, 'kW')],
        effect: `Estimate: about ${whole(((kw * excess) / (100 + excess)) * 24 * 7)} kWh less a week.`, data: { chillerId: c.id, before: excess, assetId: c.id },
      })
    })
  },
  apply(w, c) {
    Object.assign(w.energy.state.chillers.find((x) => x.id === c.data.chillerId), { health: 1, healthTarget: 1 })
  },
  check(w, c, doneAt) {
    if (w.t - doneAt < 6 * HOUR) return early('Checked six hours after the cleaning.')
    const after = excessOf(w, c.data.chillerId, doneAt)
    return verdict(after < c.data.before / 2, `Extra power since: ${after.toFixed(1)}%, was ${c.data.before.toFixed(1)}%.`)
  },
}

// ---- diesel generators ----

const fuelPct = (s) => (s.fuelL / DG_TANK_L) * 100
const fuel = {
  make(w) {
    return w.power.state.sets.filter((s) => fuelPct(s) < w.rules.value('advice-dg-fuel')).map((s) => card('dg-fuel', s.id, {
      area: 'dg', role: 'facility-manager', dueAt: nextAt(w.t, 12), urgency: 'medium', rule: 'advice-dg-fuel',
      title: `Refill the day tank of ${w.assetById.get(s.id).label}`,
      readings: [reading('Fuel in the tank', fuelPct(s), '%'), reading('Missing', DG_TANK_L - s.fuelL, 'litres')],
      effect: `Estimate: about ${((DG_TANK_L - s.fuelL) / 250).toFixed(1)} more hours of backup at three quarters load.`, data: { setId: s.id, assetId: s.id },
    }))
  },
  apply(w, c) {
    w.power.state.sets.find((s) => s.id === c.data.setId).fuelL = DG_TANK_L
  },
  check(w, c) {
    const now = fuelPct(w.power.state.sets.find((s) => s.id === c.data.setId))
    return verdict(now >= w.rules.value('advice-dg-fuel'), `The tank reads ${Math.round(now)}%.`)
  },
}

/** The last time the sets carried load: a power failure on record or an approved test run. */
function lastRun(w) {
  const failures = [...w.past.records, ...[...w.engine.incidents.values()].filter((i) => i.detectedAt).map((i) => ({ scenarioId: i.def.id, detectedAt: i.detectedAt }))].filter((r) => r.scenarioId === 'power-failure')
  return Math.max(w.past.from ?? w.history.range().from, w.power.state.testedAt ?? 0, ...failures.map((r) => r.detectedAt))
}
const dgTest = {
  make(w) {
    const days = (w.t - lastRun(w)) / DAY
    if (days < w.rules.value('advice-dg-test-days')) return []
    return [card('dg-test', 'all', {
      area: 'dg', role: 'electrician', dueAt: nextAt(w.t, 9), urgency: 'medium', rule: 'advice-dg-test-days',
      title: 'Test-run both generators before the mall opens',
      readings: [reading('Days since they last carried load', Math.floor(days), 'days'), reading('Last time', dayText(lastRun(w)))],
      effect: 'Estimate: a set that will not start is found on a quiet morning, not during a power cut.', data: { assetId: w.power.state.sets[0].id },
    })]
  },
  apply(w) {
    w.power.state.testedAt = w.t
  },
  check(w) {
    return verdict(true, `Test run recorded on ${dayText(w.power.state.testedAt)}, ${clockText(w.power.state.testedAt)}.`)
  },
}

// ---- washrooms ----

const restock = {
  make(w) {
    const limit = w.rules.value('advice-restock')
    const low = [...w.washrooms.rooms.values()].filter((r) => r.soapPct < limit || r.tissuePct < limit)
    return low.map((r) => {
      const perHour = average(w.history.series(r.id, 'uses', w.t - 2 * DAY, w.t).filter((x) => hourOf(x.t) > 10 && hourOf(x.t) <= 22)) * 4
      // Soap and tissue fall by 0.09 and 0.13 points a visit (sim/washrooms.mjs).
      const hours = perHour ? Math.min(r.soapPct / 0.09, r.tissuePct / 0.13) / perHour : null
      return card('restock', r.id, {
        area: 'washrooms', role: 'housekeeping-lead', dueAt: w.t + Math.max(30 * MIN, Math.min(4 * HOUR, (hours ?? 4) * HOUR)), urgency: hours !== null && hours < 3 ? 'high' : 'medium', rule: 'advice-restock',
        title: `Restock ${w.assetById.get(r.id).label}`,
        readings: [reading('Soap', r.soapPct, '%'), reading('Tissue', r.tissuePct, '%'), ...(perHour ? [reading('Visits an hour, recent days', perHour)] : [])],
        effect: hours === null ? 'Estimate: no empty dispenser.' : `Estimate: without it one dispenser is empty in about ${Math.max(1, Math.round(hours))} hours.`, data: { roomId: r.id, assetId: r.id },
      })
    })
  },
  apply(w, c) {
    Object.assign(w.washrooms.rooms.get(c.data.roomId), { soapPct: 100, tissuePct: 100 })
  },
  check(w, c) {
    const r = w.washrooms.rooms.get(c.data.roomId)
    const limit = w.rules.value('advice-restock')
    return verdict(r.soapPct >= limit && r.tissuePct >= limit, `Now ${Math.round(r.soapPct)}% soap and ${Math.round(r.tissuePct)}% tissue.`)
  },
}

// ---- the coming weekend ----

/** The next Saturday or Sunday at this hour. */
function weekendAt(w, hour) {
  let t = nextAt(w.t, hour)
  while (weekday(t) !== 0 && weekday(t) !== 6) t += DAY
  return t
}

const lanes = {
  make(w) {
    return w.site.entrances.map((g) => {
      const top = peak(w.history.series(g.id, 'queue').filter((x) => weekday(x.t) === 0 || weekday(x.t) === 6))
      return { g, top }
    }).filter((x) => x.top && x.top.v >= w.rules.value('advice-queue')).sort((a, b) => b.top.v - a.top.v).slice(0, 2).map(({ g, top }) => {
      const hour = Math.floor(hourOf(top.t))
      return card('lanes', g.id, {
        area: 'crowd', role: 'security-lead', dueAt: weekendAt(w, hour), urgency: 'medium', rule: 'advice-queue',
        title: `Staff an extra security lane at the ${g.name.toLowerCase()} on the weekend from ${hh(hour)}`,
        readings: [reading('Longest weekend queue', top.v, 'people'), reading('When', `${dayText(top.t)}, ${clockText(top.t)}`)],
        effect: `Estimate: about a quarter shorter queue at that hour, with one more of ${w.people.state.gates.get(g.id).lanes.length} lanes open.`,
        data: { gateId: g.id, before: top.v, hour, assetId: g.id },
      })
    })
  },
  check(w, c, doneAt) {
    const after = peak(w.history.series(c.data.gateId, 'queue', doneAt, w.t).filter((x) => (weekday(x.t) === 0 || weekday(x.t) === 6) && Math.floor(hourOf(x.t)) === c.data.hour))
    if (!after) return early('Checked after the next weekend hour.')
    return verdict(after.v < c.data.before, `Longest queue in that hour since: ${whole(after.v)}, was ${whole(c.data.before)}.`)
  },
}

// ---- parking ----

function fullDays(w, z) {
  const limit = Math.floor((z.cars * w.rules.value('parking-level-full')) / 100)
  const hits = w.history.series(z.id, 'carsUsed').filter((x) => x.v >= limit)
  return { days: new Set(hits.map((x) => dayStart(x.t))).size, first: hits.length ? Math.min(...hits.map((x) => hourOf(x.t))) : null }
}
const level = {
  make(w) {
    return [...w.parking.state.zones.values()].filter((z) => z.cars).map((z) => ({ z, ...fullDays(w, z) })).filter((x) => x.days >= w.rules.value('advice-full-days')).map(({ z, days, first }) => {
      const hour = Math.max(0, Math.floor(first - 0.5))
      return card('level', z.id, {
        area: 'parking', role: 'parking-supervisor', dueAt: nextAt(w.t, hour), urgency: 'medium', rule: 'advice-full-days',
        title: `Turn the entry signs away from ${z.name} from ${hh(hour)}`,
        readings: [reading('Days it counted as full', days, `of the last ${storedDays(w)}`), reading('Earliest time full', `${hh(Math.floor(first))}`)],
        effect: 'Estimate: fewer drivers circling a full level.', data: { zoneId: z.id, assetId: z.id, days },
      })
    })
  },
  check(w, c, doneAt) {
    if (w.t - doneAt < 2 * DAY) return early('Checked two days later.')
    const limit = Math.floor((w.parking.state.zones.get(c.data.zoneId).cars * w.rules.value('parking-level-full')) / 100)
    const full = new Set(w.history.series(c.data.zoneId, 'carsUsed', doneAt, w.t).filter((x) => x.v >= limit).map((x) => dayStart(x.t))).size
    return verdict(full === 0, `Full on ${full} days since.`)
  },
}

/** Cars still inside after the mall has closed go to security. */
const afterClose = {
  make(w) {
    const { afterClosing, list } = overstays(w)
    if (!afterClosing || !list.length) return []
    return [card('after-close', 'tonight', {
      area: 'security', role: 'guard', dueAt: w.t + 30 * MIN, urgency: 'high', rule: 'parking-overstay-hours',
      title: `Check the ${list.length} visitor vehicles still inside after closing`,
      readings: list.slice(0, 4).map((v) => reading(`${v.plate}, ${v.zoneName}`, `in at ${clockText(v.enteredAt)}`)),
      effect: 'Estimate: an abandoned or suspicious vehicle is found tonight. The entry picture is with each read.', data: { plates: list.map((v) => v.plate), assetId: list[0].zoneId },
    })]
  },
  check(w, c, doneAt) {
    const still = c.data.plates.filter((p) => w.parking.state.parked.has(normalisePlate(p))).length
    if (w.t - doneAt < HOUR) return early('Checked an hour after the round.')
    return verdict(still === 0, `${still} of those vehicles are still inside.`)
  },
}

const exits = {
  make(w) {
    return [...w.parking.state.gates.keys()].map((id) => ({ id, top: peak(w.history.series(id, 'exitQueue')) })).filter((x) => x.top && x.top.v >= w.rules.value('parking-exit-queue'))
      .sort((a, b) => b.top.v - a.top.v).slice(0, 1).map(({ id, top }) => {
        const hour = Math.floor(hourOf(top.t - 1))
        const gate = w.assetById.get(id).label
        return card('exit-queue', id, {
          area: 'parking', role: 'parking-supervisor', dueAt: nextAt(w.t, hour - 0.5), urgency: 'medium', rule: 'parking-exit-queue',
          title: `Post a marshal and open an extra exit lane at the ${gate.toLowerCase()} from ${hh(hour)}`,
          readings: [reading('Longest wait to get out', top.v, 'cars'), reading('When', `${dayText(top.t)}, ${clockText(top.t)}`)],
          effect: `Estimate: a third lane would let out about half as many again.`, data: { gateId: id, before: top.v, assetId: id },
        })
      })
  },
  check(w, c, doneAt) {
    if (w.t - doneAt < DAY) return early('Checked after a day.')
    const after = peak(w.history.series(c.data.gateId, 'exitQueue', doneAt, w.t))
    return verdict(after.v < c.data.before, `Longest exit queue since: ${whole(after.v)}, was ${whole(c.data.before)}.`)
  },
}

/** Peak number past the limit on each stored weekday, 10:00 to 18:00. */
function weekdayLongStays(w, from) {
  const days = new Map()
  for (const x of w.history.series('mall', 'overstays', from)) {
    const d = weekday(x.t)
    if (d === 0 || d === 6 || hourOf(x.t) < 10 || hourOf(x.t) > 18) continue
    days.set(dayStart(x.t), Math.max(x.v, days.get(dayStart(x.t)) ?? 0))
  }
  return [...days.values()]
}
const longStay = {
  make(w) {
    const limit = w.rules.value('advice-longstay-cars')
    const busy = weekdayLongStays(w).filter((v) => v >= limit)
    if (busy.length < 3) return []
    const hours = w.rules.value('parking-overstay-hours')
    return [card('long-stay', 'weekdays', {
      area: 'parking', role: 'parking-supervisor', dueAt: w.t + 7 * DAY, urgency: 'low', rule: 'advice-longstay-cars',
      title: `Ask 360 Info Solutions about a higher rate after ${hours} hours on weekdays`,
      readings: [reading(`Weekdays with ${limit} or more cars past ${hours} hours`, busy.length), reading('Most on one day', Math.max(...busy), 'cars')],
      effect: 'Estimate: some long stayers move on and free bays for shoppers. The tariff stays with the operator.', data: { before: average(busy.map((v) => ({ v }))) },
    })]
  },
  check(w, c, doneAt) {
    const after = weekdayLongStays(w, doneAt)
    if (after.length < 3) return early('Checked after three weekdays.')
    const now = average(after.map((v) => ({ v })))
    return verdict(now < c.data.before, `${whole(now)} cars past the limit on a weekday, was ${whole(c.data.before)}.`)
  },
}

// ---- tenants and footfall ----

const store = {
  make(w) {
    const limit = w.rules.value('advice-visitor-drop')
    const { stores, mallPct } = storeHealth(w)
    return stores.filter((s) => (s.behind ?? 0) >= limit || s.late).slice(0, 3).map((s) => card('store', s.unit.id, {
      area: 'tenants', role: 'mall-manager', dueAt: nextAt(w.t, 12), urgency: s.late ? 'high' : 'low', rule: 'advice-visitor-drop',
      title: `Call ${s.unit.name} (${s.unit.unitNo || s.unit.id}) about ${s.late ? 'its late requests' : 'falling visitors'}`,
      readings: [...(s.changePct === null ? [] : [reading('Its visitors, week on week (modelled)', s.changePct, '%'), reading('The mall, week on week', mallPct, '%')]),
        reading('Requests late this week', s.late), reading('Open comfort complaints', s.comfort)],
      effect: 'Estimate: a problem is raised with the tenant before it affects renewal.', data: { unitId: s.unit.id },
    }))
  },
  check(w, c, doneAt) {
    if (w.t - doneAt < 7 * DAY) return early('Checked a week after the call.')
    const s = storeHealth(w).stores.find((x) => x.unit.id === c.data.unitId)
    return verdict(!s.late && (s.behind ?? 0) < w.rules.value('advice-visitor-drop'), `${s.late} late requests in the last week; ${(s.behind ?? 0).toFixed(1)} points behind the mall.`)
  },
}

/** Average entries of each weekday over the full days on record. */
function weekdayEntries(w) {
  const days = new Map()
  for (const h of w.history.summary('mall', 'entries')) {
    const d = dayStart(h.t - HOUR)
    days.set(d, (days.get(d) ?? 0) + h.sum)
  }
  const full = [...days].filter(([d]) => d >= (w.past.from ?? w.history.range().from) && d + DAY <= w.t)
  const by = DAY_NAMES.map((name, i) => ({ name, day: i, v: average(full.filter(([d]) => weekday(d) === i).map(([, v]) => ({ v }))) })).filter((x) => x.v)
  return { by, mean: average(by) }
}
const offer = {
  make(w) {
    const { by, mean } = weekdayEntries(w)
    if (by.length < 7) return []
    const low = by.reduce((b, x) => (x.v < b.v ? x : b))
    const gap = (1 - low.v / mean) * 100
    if (gap < w.rules.value('advice-quiet-day')) return []
    let due = nextAt(w.t, 10)
    while (weekday(due) !== low.day) due += DAY
    return [card('offer', 'weekday', {
      area: 'footfall', role: 'mall-manager', dueAt: due, urgency: 'low', rule: 'advice-quiet-day',
      title: `Run an offer or event on ${low.name}s`,
      readings: [reading(`Average visitors on a ${low.name}`, low.v), reading('Average day', mean), reading('Gap', gap, '%')],
      effect: `Estimate: closing a third of the gap is about ${whole((mean - low.v) / 3)} more visitors each ${low.name}.`, data: { day: low.day, before: low.v },
    })]
  },
  check(w, c, doneAt) {
    let d = dayStart(doneAt) + DAY
    while (weekday(d) !== c.data.day) d += DAY
    if (d + DAY > w.t) return early(`Checked after the next ${DAY_NAMES[c.data.day]}.`)
    const after = w.history.summary('mall', 'entries', d, d + DAY).reduce((s, h) => s + h.sum, 0)
    return verdict(after > c.data.before, `${whole(after)} visitors, the average before was ${whole(c.data.before)}.`)
  },
}

/** The key is the start of every card id. */
export const SOURCES = { hotspot, camera, recorder, repeat, lighting, chiller, 'dg-fuel': fuel, 'dg-test': dgTest, restock, lanes, level, store, offer, 'after-close': afterClose, 'exit-queue': exits, 'long-stay': longStay }
