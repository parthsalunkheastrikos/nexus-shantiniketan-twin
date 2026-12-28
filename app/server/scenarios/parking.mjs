// The hero story: Saturday evening queue at the basement entry (figure 2 of the site visit report).
// The only disturbances are a wave of cars and a dead barrier; queue, ANPR rate, bays and signs follow from the model.
import { PARKING_STORY as P } from '../config/story.mjs'
import { round } from '../lib/rng.mjs'
import { clockText, dayStart, DAY, HOUR, MIN, weekday } from '../lib/time.mjs'
import { carsOnRoad, DIVERTED_SHARE, gatePerMin } from '../sim/parking.mjs'
import { approval, assetPlace, mark, task } from './common.mjs'

const gate = (w) => w.parking.state.gates.get(P.gateId)
const freeBays = (w) => [...w.parking.state.zones.values()].filter((z) => z.gateId === P.free.gateId).reduce((s, z) => s + z.free.car.length, 0)
const fullPct = (w) => {
  const z = w.parking.state.zones.get(P.full.zoneId)
  return Math.round((w.parking.used(z, 'car') / z.cars) * 100)
}
const sign = (w) => w.signs.get('SIGN-P-BASE').message
const barrierText = (w) => (gate(w).barrier.status === 'working' ? 'working' : 'not responding')

/** Next Saturday 18:29, or now when it is exactly that time. */
function storyStart(t) {
  const today = dayStart(t) + P.startHour * HOUR
  const days = (P.weekday - weekday(t) + 7) % 7
  const at = Math.round((today + days * DAY) / MIN) * MIN
  return at >= t ? at : at + 7 * DAY
}

/** @type {import('./engine.mjs').Scenario} */
export const PARKING_QUEUE = {
  id: 'parking-queue', title: `Parking queue at ${P.entry}`, useCase: 'UC2 Smart parking', severity: 'high', category: 'parking',
  summary: `A boom barrier stops responding on Saturday evening and cars back up to ${P.road}. The signs still point to a full level.`,
  hours: [11, 21], bestHour: 17, maxLeadMin: 60, sla: { ackMin: 3, resolveMin: 40 },
  rule: 'parking-road-spill', measure: (w) => gate(w).queue,
  story: { startAt: storyStart, stepMinutes: P.stepMinutes },
  start(w, ctx) {
    w.parking.state.wave = P.arrivalsPerMin
    w.parking.setBarrier(P.gateId, 'fault', w.t)
    mark(w, ctx, 'barrier-fault', `The boom barrier at ${P.entry} stopped responding`)
  },
  watch(w, ctx) {
    if (gate(w).queue >= w.rules.value('parking-queue-start')) mark(w, ctx, 'queue-begins', `A queue begins at ${P.entry}`)
  },
  place: (w) => ({ ...assetPlace(w, w.assetById.get(P.gateId)), label: P.entry }),
  what(w) {
    const road = carsOnRoad(gate(w))
    return `${Math.round(gate(w).queue)} cars are waiting at ${P.entry}${road ? `, and ${road === 1 ? 'the last one stands' : `${road} of them stand`} on ${P.road}` : ''}.`
  },
  how: (w, ctx) => `The barrier stopped responding at ${clockText(ctx.since)}, so cars are let in by hand: ${round(gate(w).passPerMin, 1)} a minute while ${round(gate(w).perMin, 1)} arrive. `
    + `The 360 Info Solutions feed shows ${P.full.name} ${fullPct(w)}% full and ${freeBays(w)} free bays in ${P.free.name}. The sign was not updated: it still says "${sign(w)}".`,
  tackle: `Dispatch the parking supervisor, turn the signs to ${P.free.name}, alert security at the gate, reset the barrier, then return the signs to normal.`,
  event: { type: 'queue-spill', note: `Cars queue from ${P.entry} onto ${P.road}`, confidence: 0.93 },
  evidence: (w) => [
    { system: 'ANPR gates', label: `Cars waiting at ${P.entry}`, value: Math.round(gate(w).queue), unit: 'cars', id: P.gateId, channel: 'queue' },
    { system: 'ANPR gates', label: 'Cars let in', value: round(gate(w).passPerMin, 1), unit: 'per min', id: P.gateId, channel: 'carsIn' },
    { system: 'ANPR gates', label: 'Cars arriving', value: round(gate(w).perMin, 1), unit: 'per min', id: P.gateId },
    { system: 'Entry camera analytics', label: `Cars standing on ${P.road}`, value: carsOnRoad(gate(w)), unit: 'cars', id: P.gateId },
    { system: 'Boom barrier', label: `Barrier at ${P.entry}`, value: barrierText(w), id: P.barrierId },
    { system: '360 Info Solutions', label: `${P.full.name} occupancy`, value: fullPct(w), unit: '%', id: P.full.zoneId, channel: 'carsUsed' },
    { system: '360 Info Solutions', label: `Free bays in ${P.free.name}`, value: freeBays(w), unit: 'bays' },
    { system: 'Signage', label: `Sign at ${P.entry}`, value: sign(w), id: 'SIGN-P-BASE' },
  ],
  steps: [
    task('command-centre', 'Confirm the queue on the entry cameras and dispatch the parking supervisor'),
    approval('parking-supervisor', `Approve turning the signs to ${P.free.name}`, (w, ctx) => {
      w.parking.state.redirect = true
      w.sign('SIGN-P-BASE', `${P.full.name} full. Use the ${P.free.sign}`, 'alert')
      w.sign('SIGN-P-DECK', `Decks open: ${freeBays(w)} bays free`, 'info')
      mark(w, ctx, 'signs-turned', `Signs send cars to ${P.free.name}`)
    }),
    task('guard', `Go to ${P.entry} and keep ${P.road} clear`, (w, ctx) => mark(w, ctx, 'security-at-gate', `Security is at ${P.entry}`)),
    task('parking-supervisor', 'Reset the barrier and test it with three cars', (w, ctx) => {
      w.parking.setBarrier(P.gateId, 'working', w.t)
      mark(w, ctx, 'barrier-working', `The barrier at ${P.entry} works again`)
    }),
    task('parking-supervisor', 'Return the signs to normal and close the ticket', (w) => {
      // From here on the sign no longer names a level that is full.
      Object.assign(w.parking.state, { redirect: false, wave: 0, guide: false, guideOffDay: dayStart(w.t) })
      w.sign('SIGN-P-BASE')
      w.sign('SIGN-P-DECK')
    }),
  ],
  recovered: (w) => gate(w).queue <= 4,
  prevent: {
    cause: (w) => ({ key: `barrier-${gate(w).barrier.status}`, label: `The barrier at ${P.entry} was ${barrierText(w)}`, id: P.barrierId }),
    driver: () => ({ id: P.full.zoneId, channel: 'carsUsed', label: `Cars parked in ${P.full.name}`, unit: 'cars' }),
    advise: ({ days, from, peak }) => ({
      action: `${days} from ${from}: put extra parking marshals at ${P.entry} and send cars to ${P.free.name} before ${P.full.name} fills.`,
      role: 'parking-supervisor', from,
      effect: `Estimate: ${P.entry} would get about ${round(P.arrivalsPerMin * (1 - DIVERTED_SHARE), 1)} cars a minute instead of ${P.arrivalsPerMin}. An attendant can let in ${gatePerMin({ barrier: { status: 'fault' } })} a minute by hand, so even a barrier fault would not build a queue. The past queues peaked at ${Math.round(peak)} cars on average.`,
    }),
  },
}
