// Flow and tenant scenarios: security lane prediction, CCTV footage request.
import { mean } from '../lib/geo.mjs'
import { clockText, DAY, dayStart, HOUR, iso, MIN } from '../lib/time.mjs'
import { gateCapacity, gateLanes, gateWaitSec, queueIn10 } from '../sim/people.mjs'
import { approval, assetPlace, pointPlace, task } from './common.mjs'

const SURGE_MIN = 15

const south = (w) => w.people.state.gates.get('GATE-S')

/** @type {import('./engine.mjs').Scenario[]} */
export const FLOW = [
  {
    id: 'lane-queue', title: 'Security queue about to build at the south entrance', useCase: 'UC6 Crowd and queues', severity: 'medium', category: 'crowd',
    summary: 'Arrivals outrun the open security lanes. The forecast asks for one more lane before the queue forms.',
    hours: [10.5, 21], bestHour: 17, maxLeadMin: 10, sla: { ackMin: 2, resolveMin: 30 },
    start(w) {
      const g = south(w)
      // A coach group arrives: about nine people a minute more than the open lanes can check.
      g.surgeTo = gateCapacity(g) + 9
    },
    rule: 'crowd-lane-forecast', measure: (w) => queueIn10(south(w)),
    place: (w) => assetPlace(w, w.assetById.get('GATE-S')),
    what: (w) => `The south entrance queue is forecast to reach ${Math.round(queueIn10(south(w)))} people in 10 minutes. It is ${Math.round(south(w).queue)} now.`,
    how: (w) => `${Math.round(south(w).perMin)} people arrive each minute and ${gateLanes(south(w))} open lanes check ${gateCapacity(south(w))}. The gap adds up if nothing changes.`,
    tackle: 'Open one more lane now, keep it until the group is through, then stand it down.',
    evidence: (w) => [
      { system: 'People counting', label: 'Arrivals', value: Math.round(south(w).perMin), unit: 'per min', id: 'GATE-S', channel: 'entries' },
      { system: 'Security lanes', label: 'Open lanes', value: gateLanes(south(w)), unit: 'lanes', id: 'GATE-S', channel: 'lanesOpen' },
      { system: 'Security lanes', label: 'Queue now', value: Math.round(south(w).queue), unit: 'people', id: 'GATE-S', channel: 'queue' },
      { system: 'Security lanes', label: 'Wait now', value: Math.round(gateWaitSec(south(w))), unit: 's', id: 'GATE-S', channel: 'waitSec' },
      { system: 'Forecast', label: 'Queue in 10 minutes', value: Math.round(queueIn10(south(w))), unit: 'people', id: 'GATE-S' },
    ],
    steps: [
      task('command-centre', 'Check the forecast against the live camera'),
      approval('security-lead', 'Approve opening one more lane'),
      task('guard', 'Staff and open the lane', (w) => {
        // The rest of the group arrives over the next quarter of an hour.
        Object.assign(south(w), { extraLanes: 1, surgeUntil: w.t + SURGE_MIN * MIN })
        w.sign('SIGN-S', 'New security lane open on the right', 'info')
      }),
      task('security-lead', 'Watch the queue until the group is through'),
    ],
    recovered: (w) => !south(w).surgeTo && south(w).queue < 12 && queueIn10(south(w)) < w.rules.value('crowd-lane-forecast'),
    onClose(w) {
      south(w).extraLanes = 0
      w.sign('SIGN-S')
    },
    prevent: {
      cause: () => ({ key: 'arrivals-above-lanes', label: 'More people arrived than the open lanes could check', id: 'GATE-S' }),
      driver: () => ({ id: 'GATE-S', channel: 'entries', label: 'Arrivals at the south entrance', unit: 'people an hour' }),
      advise: ({ days, from, meanMinutes }) => ({
        action: `${days} from ${from}: put one more lane at the south entrance on the roster.`, role: 'security-lead', from,
        effect: `Estimate: one lane checks 13 more people a minute, more than the usual gap of 9, so no queue would build. It would save about ${meanMinutes} minutes of incident work each time.`,
      }),
    },
  },
  {
    id: 'footage-request', title: 'Tenant asks for CCTV footage', useCase: 'UC4 Tenant portal', severity: 'low', category: 'tenant', many: true,
    summary: 'A store asks for footage. One search covers all 9 recorders, security approves, a secure link is shared.',
    hours: [0, 24], bestHour: 12, maxLeadMin: 1, sla: { ackMin: 30, resolveMin: 240 },
    /** ctx may carry { unitId, from, to, reason } from the tenant portal; otherwise a sample request is used. */
    start(w, ctx) {
      const evening = dayStart(w.t) - DAY + 18 * HOUR
      ctx.unitId ??= (w.mall.units.find((u) => u.status === 'operational' && !u.anchor && !u.kiosk) ?? w.mall.units[0]).id
      ctx.from ??= evening
      ctx.to ??= evening + 30 * MIN
      ctx.reason ??= 'Item missing from the display counter'
      const { unitId, from, to, reason, incidentId } = ctx
      ctx.requestId = w.footage.create({ unitId, from, to, reason, incidentId }).id
    },
    rule: 'tenant-footage-window',
    place(w, ctx) {
      const u = w.unitById.get(ctx.unitId)
      return pointPlace(w, u.level, mean(u.polygon), `${u.name}, ${u.unitNo}`, { unitId: u.id })
    },
    cameras: (w, ctx) => w.footage.get(ctx.requestId).clips.map((c) => c.cameraId),
    what(w, ctx) {
      const u = w.unitById.get(ctx.unitId)
      return `${u.name} (${u.unitNo}) asks for footage of ${iso(ctx.from).slice(0, 10)}, ${clockText(ctx.from)} to ${clockText(ctx.to)}.`
    },
    how(w, ctx) {
      const { clips } = w.footage.get(ctx.requestId)
      return `One search over 9 recorders found ${clips.length} matching clips on ${new Set(clips.map((c) => c.nvr)).size} of them, from the store to the ways out.`
    },
    tackle: 'Review the clips, get security approval, share a view-only link that expires, keep the audit trail.',
    evidence(w, ctx) {
      const r = w.footage.get(ctx.requestId)
      return [
        { system: 'Tenant portal', label: 'Request', value: r.id },
        { system: 'Tenant portal', label: 'Status', value: r.status },
        { system: 'Video search', label: 'Matching clips', value: r.clips.length, unit: 'clips' },
        { system: 'Video search', label: 'Clips with recording', value: r.clips.filter((c) => c.available).length, unit: 'clips' },
      ]
    },
    steps: [
      task('cctv-operator', 'Review the matching clips', (w, ctx) => w.footage.review(ctx.requestId)),
      approval('security-lead', 'Approve releasing the footage', (w, ctx, note) => w.footage.decide(ctx.requestId, true, note), { rejectEnds: true }),
      task('cctv-operator', 'Issue the secure link', (w, ctx) => w.footage.share(ctx.requestId)),
    ],
    onReject: (w, ctx, note) => w.footage.decide(ctx.requestId, false, note),
    recovered: () => true,
    prevent: {
      cause: (w, ctx) => ({ key: ctx.reason.toLowerCase(), label: `Reason given: ${ctx.reason}` }),
      advise: ({ place, meanMinutes }) => ({
        action: `Check the camera view and the display layout at ${place} with the store manager.`, role: 'security-lead', from: null,
        effect: `Estimate: each request avoided saves about ${meanMinutes} minutes of review and approval.`,
      }),
    },
  },
]
