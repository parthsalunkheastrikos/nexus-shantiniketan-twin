// Crowding on the atrium event floor, and loitering near an entrance. The loitering wording is about time and
// place only: no identity and no judgement of how a person looks.
import { mean } from '../lib/geo.mjs'
import { clamp } from '../lib/rng.mjs'
import { clockText, MIN } from '../lib/time.mjs'
import { approval, pointPlace, task } from './common.mjs'

/** The event floor: on the lowest shopping level, below the atrium opening of the floor above. */
function atrium(w) {
  const level = w.site.levelNear('LG', w.site.retail)
  const above = w.site.levels.get(w.site.retail[w.site.retail.indexOf(level) + 1])
  const opening = above?.areas.find((a) => a.kind === 'atriumVoid')?.polygon
  const zones = w.site.zones.filter((z) => z.level === level)
  const zone = (opening && w.site.zoneAt(level, mean(opening))) || zones.find((z) => z.id.endsWith('-C'))
  return { level, zone, at: opening ? mean(opening) : zone.centre }
}
const crowd = (w, ctx) => w.people.state.zones.get(ctx.zone.id)
const loadPct = (w, ctx) => (crowd(w, ctx).people / crowd(w, ctx).capacity) * 100
const north = (w) => w.site.entrances.find((e) => e.side === 'N')
const minutes = (w, ctx) => (w.t - ctx.since) / MIN

/** @type {import('./engine.mjs').Scenario[]} */
export const CROWD = [
  {
    id: 'atrium-crowding', title: 'Atrium event floor is crowded', useCase: 'UC1 Video analytics', severity: 'high', category: 'crowd',
    summary: 'A Saturday event fills the atrium floor. Send stewards, hold the inflow at the escalators, watch the density fall.',
    hours: [11, 21.5], bestHour: 17.25, maxLeadMin: 30, sla: { ackMin: 2, resolveMin: 30 },
    start(w, ctx) {
      Object.assign(ctx, atrium(w))
      const s = crowd(w, ctx)
      // The event pulls people towards a quarter more than the comfort limit.
      const inside = w.people.state.inside
      const target = 1.25 * s.capacity
      s.surge = clamp((target * (inside - s.people)) / (Math.max(1, s.people) * Math.max(1, inside - target)), 1, 4)
      w.vision.quiet.add(ctx.zone.id)
    },
    rule: 'crowd-zone-density', measure: loadPct,
    place: (w, ctx) => pointPlace(w, ctx.level, ctx.at, 'Atrium event floor'),
    what: (w, ctx) => `The atrium event floor holds ${Math.round(crowd(w, ctx).people)} people, ${Math.round(loadPct(w, ctx))}% of its comfort limit.`,
    how: (w, ctx) => `Head count rule: an event is drawing people in faster than they leave. The comfort limit of this area is ${crowd(w, ctx).capacity} people.`,
    tackle: 'Verify on video, send stewards, hold the inflow at the escalators, release it when the density has fallen.',
    event: { type: 'crowding', note: 'Atrium event floor above its comfort limit', confidence: 0.92 },
    evidence: (w, ctx) => [
      { system: 'People counting', label: 'People on the event floor', value: Math.round(crowd(w, ctx).people), unit: 'people', id: ctx.zone.id, channel: 'people' },
      { system: 'Video analytics', label: 'Density against the comfort limit', value: Math.round(loadPct(w, ctx)), unit: '%', id: ctx.zone.id },
      { system: 'People counting', label: 'People inside the mall', value: Math.round(w.people.state.inside), unit: 'people', id: 'mall', channel: 'people' },
    ],
    steps: [
      task('cctv-operator', 'Check the density on the atrium cameras'),
      approval('security-lead', 'Approve sending stewards and holding the inflow at the escalators'),
      task('guard', 'Send stewards to the atrium and keep the walkways open'),
      task('guard', 'Hold the inflow at the escalators and point visitors to other floors', (w, ctx) => {
        crowd(w, ctx).surge = 0.7
        w.sign('SIGN-S', 'Atrium is full. Please watch from the upper floors', 'info')
      }),
      task('security-lead', 'Watch the head count and release the escalators'),
    ],
    recovered: (w, ctx) => loadPct(w, ctx) < w.rules.value('crowd-zone-density') - 10,
    onClose(w, ctx) {
      crowd(w, ctx).surge = 1
      w.vision.quiet.delete(ctx.zone.id)
      w.sign('SIGN-S')
    },
    prevent: {
      cause: () => ({ key: 'atrium-event', label: 'An event drew more people than the floor comfortably holds' }),
      driver: (w, ctx) => ({ id: ctx.zone.id, channel: 'people', label: 'People on the event floor', unit: 'people' }),
      advise: ({ days, from, meanMinutes }) => ({
        action: `${days} from ${from}: post stewards at the atrium escalators before the event and set a head count at which the inflow is held.`, role: 'security-lead', from,
        effect: `Estimate: holding early keeps the floor under its comfort limit and saves about ${meanMinutes} minutes of incident work each time.`,
      }),
    },
  },
  {
    id: 'entrance-loitering', title: 'Long wait near the north entrance', useCase: 'UC1 Video analytics', severity: 'low', category: 'security',
    summary: 'Someone has stayed near an entrance for a long time. A guard checks politely whether help is needed.',
    hours: [10, 22], bestHour: 20.25, maxLeadMin: 15, sla: { ackMin: 5, resolveMin: 30 },
    start(w, ctx) {
      ctx.gate = north(w)
    },
    rule: 'security-entrance-dwell', measure: minutes,
    place: (w, ctx) => pointPlace(w, ctx.gate.level, ctx.gate.at, 'North entrance', { assetId: ctx.gate.id }),
    what: (w) => `A person has stayed near the north entrance for more than ${w.rules.value('security-entrance-dwell')} minutes.`,
    how: (w, ctx) => `Dwell rule: present at the same spot since ${clockText(ctx.since)}. The rule measures time and place only and identifies nobody.`,
    tackle: 'Look at the live view, send a guard to ask politely whether help is needed, note the outcome.',
    event: { type: 'loitering', note: 'Long stay near the north entrance', confidence: 0.82 },
    evidence: (w, ctx) => [
      { system: 'Video analytics', label: 'Time near the entrance', value: Math.round(minutes(w, ctx)), unit: 'min' },
      { system: 'People counting', label: 'Arrivals at the north entrance', value: Math.round(w.people.state.gates.get(ctx.gate.id).perMin), unit: 'per min', id: ctx.gate.id, channel: 'entries' },
      { system: 'Security lanes', label: 'Queue at the lanes', value: Math.round(w.people.state.gates.get(ctx.gate.id).queue), unit: 'people', id: ctx.gate.id, channel: 'queue' },
    ],
    steps: [
      task('cctv-operator', 'Look at the live view of the entrance'),
      approval('security-lead', 'Approve a courtesy check by a guard'),
      task('guard', 'Ask politely whether help is needed, for example with a cab or meeting someone', (w, ctx) => (ctx.checked = true)),
      task('cctv-operator', 'Note the outcome and close. No personal details are recorded'),
    ],
    recovered: (w, ctx) => Boolean(ctx.checked),
    prevent: {
      cause: () => ({ key: 'waiting-at-entrance', label: 'People wait at this entrance with nowhere to sit' }),
      advise: ({ days, from, meanMinutes }) => ({
        action: `${days} from ${from}: mark a waiting and pick-up point with seats at the north entrance and station a greeter there.`, role: 'security-lead', from,
        effect: `Estimate: each check avoided saves about ${meanMinutes} minutes of guard and operator time.`,
      }),
    },
  },
]
