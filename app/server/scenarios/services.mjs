// Building-services scenarios: warm food court, washroom odour, chiller efficiency drift.
import { clamp, round } from '../lib/rng.mjs'
import { clockText } from '../lib/time.mjs'
import { SETPOINT } from '../sim/climate.mjs'
import { chillerExcessPct, KW_PER_TR } from '../sim/energy.mjs'
import { approval, assetPlace, pointPlace, task } from './common.mjs'

/** @type {import('./engine.mjs').Scenario[]} */
export const SERVICES = [
  {
    id: 'food-court-warm', title: 'Food court too warm', useCase: 'UC3 Software BMS', severity: 'high', category: 'building',
    summary: 'An AHU damper sticks while the food court fills up. Spread the crowd, free the damper, watch it cool.',
    hours: [11.5, 21.5], bestHour: 13, maxLeadMin: 75, sla: { ackMin: 10, resolveMin: 90 },
    start(w, ctx) {
      ctx.zoneId = w.site.foodCourt.id
      const z = w.climate.zones.get(ctx.zoneId)
      ctx.ahuId = z.ahus.at(-1).id
      z.ahus.at(-1).stuckAt = 0.08
      // A busy spell fills the seats to about 95% of the design crowd.
      const s = w.people.state.zones.get(ctx.zoneId)
      s.surge = clamp((0.95 * s.capacity) / Math.max(1, s.people), 1, 2.6)
    },
    rule: 'comfort-temperature', measure: (w, ctx) => w.climate.zones.get(ctx.zoneId).tempC,
    place: (w, ctx) => pointPlace(w, w.site.foodCourt.level, w.site.foodCourt.centre, 'Food court', { assetId: ctx.ahuId }),
    what: (w, ctx) => `The food court is at ${round(w.climate.zones.get(ctx.zoneId).tempC, 1)} °C against a ${SETPOINT} °C setpoint, with ${Math.round(w.people.state.zones.get(ctx.zoneId).people)} people in it.`,
    how(w, ctx) {
      const a = w.climate.zones.get(ctx.zoneId).ahus.find((x) => x.id === ctx.ahuId)
      return `${ctx.ahuId} is asked for ${Math.round(a.command * 100)}% but its damper stands at ${Math.round(a.damper * 100)}%, so about half of the cool air is missing while the crowd adds heat.`
    },
    tackle: 'Guide visitors to other floors, free the damper by hand, replace the actuator, confirm the temperature falls.',
    evidence(w, ctx) {
      const z = w.climate.zones.get(ctx.zoneId)
      const s = w.people.state.zones.get(ctx.zoneId)
      const a = z.ahus.find((x) => x.id === ctx.ahuId)
      const id = ctx.zoneId
      return [
        { system: 'Climate sensors', label: 'Temperature', value: round(z.tempC, 1), unit: '°C', id, channel: 'tempC' },
        { system: 'Climate sensors', label: 'CO2', value: Math.round(z.co2), unit: 'ppm', id, channel: 'co2' },
        { system: 'People counting', label: 'People in the food court', value: Math.round(s.people), unit: 'people', id, channel: 'people' },
        { system: 'BMS', label: `${a.id} damper command`, value: Math.round(a.command * 100), unit: '%', id: a.id, channel: 'commandPct' },
        { system: 'BMS', label: `${a.id} damper position`, value: Math.round(a.damper * 100), unit: '%', id: a.id, channel: 'damperPct' },
      ]
    },
    steps: [
      task('command-centre', 'Confirm with temperature, CO2 and head count, and inform the facility manager'),
      task('hvac-technician', 'Compare damper command and position at the air handler'),
      approval('facility-manager', 'Approve guiding visitors to other floors and working on the running unit', (w, ctx) => {
        w.people.state.zones.get(ctx.zoneId).surge = 1
        w.sign('SIGN-S', 'Food court is busy. Cafes on other floors have free seats', 'info')
      }),
      task('hvac-technician', 'Free the damper by hand and reset the actuator', (w, ctx) => {
        w.climate.zones.get(ctx.zoneId).ahus.find((x) => x.id === ctx.ahuId).stuckAt = null
      }),
      task('facility-manager', 'Order a replacement actuator', (w) => w.sign('SIGN-S')),
    ],
    recovered: (w, ctx) => w.climate.zones.get(ctx.zoneId).tempC <= SETPOINT + 1,
    prevent: {
      cause: (w, ctx) => ({ key: `damper-${ctx.ahuId}`, label: `The damper of ${ctx.ahuId} was stuck`, id: ctx.ahuId, channel: 'damperPct' }),
      driver: (w, ctx) => ({ id: ctx.zoneId, channel: 'people', label: 'People in the food court', unit: 'people' }),
      advise: ({ days, from, causeId, meanMinutes }) => ({
        action: `Replace the damper actuator of ${causeId} instead of freeing it again. ${days}, test the damper before ${from} until that is done.`, role: 'facility-manager', from,
        effect: `Estimate: with both dampers working the food court holds ${SETPOINT} °C at this crowd. It would avoid about ${meanMinutes} minutes of incident time each time.`,
      }),
    },
  },
  {
    id: 'washroom-odour', title: 'Washroom needs attention', useCase: 'UC5 Smart washroom', severity: 'medium', category: 'housekeeping',
    summary: 'Heavy use, a missed clean and a failed exhaust fan. The nearest housekeeper is sent.',
    hours: [11, 21.5], bestHour: 18, maxLeadMin: 90, sla: { ackMin: 5, resolveMin: 30 },
    start(w, ctx) {
      const busiest = [...w.washrooms.rooms.values()].reduce((b, r) => (r.usesSinceClean > b.usesSinceClean ? r : b))
      ctx.roomId = busiest.id
      Object.assign(busiest, { missed: true, fanFailed: true, surge: 2.2 })
    },
    rule: 'washroom-odour', measure: (w, ctx) => w.washrooms.rooms.get(ctx.roomId).odour,
    place: (w, ctx) => {
      const asset = w.assetById.get(ctx.roomId)
      return { ...assetPlace(w, asset), areaId: asset.meta.areaId }
    },
    what(w, ctx) {
      const r = w.washrooms.rooms.get(ctx.roomId)
      return `${w.assetById.get(r.id).label}: odour index ${Math.round(r.odour)} (limit ${w.rules.value('washroom-odour')}) after ${Math.round(r.usesSinceClean)} visits without cleaning.`
    },
    how: (w, ctx) => `Cleaning is due every ${w.rules.value('washroom-visits')} visits and the last one was at ${clockText(w.washrooms.rooms.get(ctx.roomId).cleanedAt)}. The exhaust fan is not running, so odour stays.`,
    tackle: 'Send the nearest housekeeper, clean and restock, restart the exhaust fan, inspect and sign off.',
    evidence(w, ctx) {
      const r = w.washrooms.rooms.get(ctx.roomId)
      return [
        { system: 'Washroom sensors', label: 'Odour index', value: Math.round(r.odour), unit: 'index 0-100', id: r.id, channel: 'odour' },
        { system: 'Washroom sensors', label: 'Visits since cleaning', value: Math.round(r.usesSinceClean), unit: 'visits', id: r.id, channel: 'uses' },
        { system: 'Washroom sensors', label: 'Tissue left', value: Math.round(r.tissuePct), unit: '%', id: r.id },
        { system: 'BMS', label: 'Exhaust fan', value: r.fanFailed ? 'stopped' : 'running', id: r.id },
      ]
    },
    steps: [
      task('housekeeping-lead', 'Send the nearest housekeeper', (w, ctx) => {
        const asset = w.assetById.get(ctx.roomId)
        const ticket = w.tickets.get(w.engine.get(ctx.incidentId).ticketId)
        ticket.assignee = w.tickets.nearestHousekeeper(asset.level, asset.at)
        w.tickets.note(ticket, 'system', `Assigned to ${ticket.assignee} (nearest)`)
      }),
      task('housekeeping', 'Clean, and refill soap and tissue', (w, ctx) => {
        const r = w.washrooms.rooms.get(ctx.roomId)
        Object.assign(r, { missed: false, surge: 1, soapPct: 100, tissuePct: 100 })
        w.washrooms.clean(r, w.t)
      }),
      task('electrician', 'Restart the exhaust fan', (w, ctx) => (w.washrooms.rooms.get(ctx.roomId).fanFailed = false)),
      approval('housekeeping-lead', 'Inspect and sign off'),
    ],
    recovered: (w, ctx) => w.washrooms.rooms.get(ctx.roomId).odour < 35,
    prevent: {
      cause: () => ({ key: 'missed-clean-fan', label: 'A clean was missed and the exhaust fan had stopped' }),
      driver: (w, ctx) => ({ id: ctx.roomId, channel: 'uses', label: 'Visits to this washroom', unit: 'visits an hour' }),
      advise: ({ days, from, meanMinutes }) => ({
        action: `${days} at ${from}: add a fixed clean and check that the exhaust fans run.`, role: 'housekeeping-lead', from,
        effect: `Estimate: a clean at ${from} resets the visit count before the peak, so the odour index should stay under its limit. It would avoid about ${meanMinutes} minutes of incident time each time.`,
      }),
    },
  },
  {
    id: 'chiller-drift', title: 'Chiller using too much power', useCase: 'UC3 Energy', severity: 'medium', category: 'energy',
    summary: 'A chiller loses efficiency. Switch to the standby machine, clean the condenser, return to normal.',
    hours: [11, 21.5], bestHour: 14, maxLeadMin: 60, sla: { ackMin: 15, resolveMin: 240 },
    start(w, ctx) {
      const c = w.energy.state.chillers.filter((x) => x.running).sort((a, b) => a.priority - b.priority)[0]
      Object.assign(ctx, { chillerId: c.id, priority: c.priority })
      c.healthTarget = 0.7
    },
    rule: 'energy-chiller-excess', measure: (w, ctx) => chillerExcessPct(chiller(w, ctx)),
    place: (w, ctx) => assetPlace(w, w.assetById.get(ctx.chillerId)),
    what: (w, ctx) => `${label(w, ctx)} uses ${Math.round(chillerExcessPct(chiller(w, ctx)))}% more power than it should for the same cooling.`,
    how(w, ctx) {
      const c = chiller(w, ctx)
      return `Its efficiency (COP) is ${round(c.cop, 2)}; at ${Math.round(c.loadPct)}% load and this weather it should be ${round(c.expected, 2)}. The slow drift fits a dirty condenser, not a load change.`
    },
    tackle: 'Check the condenser, switch to the standby chiller, clean the tubes, return the machine to duty.',
    evidence(w, ctx) {
      const c = chiller(w, ctx)
      const id = c.id
      const standby = !c.running
      return [
        { system: 'Energy meters', label: `${id} power`, value: Math.round(c.kw), unit: 'kW', id, channel: 'kw' },
        { system: 'BMS', label: `${id} status`, value: standby ? 'off' : 'running', id },
        ...(standby ? [] : [
          { system: 'BMS', label: `${id} COP`, value: round(c.cop, 2), unit: 'kW/kW', id, channel: 'cop' },
          { system: 'Energy meters', label: `${id} specific power`, value: round(KW_PER_TR / c.cop, 2), unit: 'kW/TR', id },
          { system: 'ML baseline', label: 'Wasted power', value: Math.round(c.kw * (1 - c.cop / c.expected)), unit: 'kW', id },
        ]),
        { system: 'BMS', label: 'Cooling load of the mall', value: Math.round(w.energy.state.coolingKw / KW_PER_TR), unit: 'TR', id: 'mall' },
      ]
    },
    steps: [
      task('hvac-technician', 'Check condenser water flow and approach temperature'),
      approval('facility-manager', 'Approve switching to the standby chiller', (w, ctx) => (chiller(w, ctx).priority = 9)),
      task('hvac-technician', 'Clean the condenser tubes and test the machine', (w, ctx) => Object.assign(chiller(w, ctx), { health: 1, healthTarget: 1 })),
      task('facility-manager', 'Return the chiller to its normal duty', (w, ctx) => (chiller(w, ctx).priority = ctx.priority)),
    ],
    recovered: (w, ctx) => chiller(w, ctx).health > 0.97 && chillerExcessPct(chiller(w, ctx)) < 4,
    prevent: {
      cause: (w, ctx) => ({ key: 'condenser-fouling', label: 'The condenser was dirty', id: ctx.chillerId, channel: 'excessPct' }),
      driver: () => ({ id: 'mall', channel: 'outdoorC', label: 'Outdoor temperature', unit: '°C' }),
      advise: ({ place, gapDays, peak }) => ({
        action: `Clean the condenser of ${place} every ${Math.max(2, Math.floor(gapDays * 0.7))} days and have the condenser water treatment checked.`, role: 'facility-manager', from: null,
        effect: `Estimate: the drift came back after ${gapDays} days on average and reached ${Math.round(peak)}% extra power. Cleaning earlier should keep it below the alert limit.`,
      }),
    },
  },
]

const chiller = (w, ctx) => w.energy.state.chillers.find((c) => c.id === ctx.chillerId)
const label = (w, ctx) => w.assetById.get(ctx.chillerId).label
