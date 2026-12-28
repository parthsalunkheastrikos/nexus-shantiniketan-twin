// Security and safety scenarios: unattended bag, slip and fall, camera tampering, after-hours intrusion.
import { dist } from '../lib/geo.mjs'
import { round } from '../lib/rng.mjs'
import { clockText, isOpen } from '../lib/time.mjs'
import { assetPlace, pointPlace, task, approval } from './common.mjs'

const south = (w) => w.site.entrances.find((e) => e.side === 'S')
const seconds = (w, ctx) => Math.round((w.t - ctx.since) / 1000)
const duration = (s) => (s % 60 ? `${s} seconds` : `${s / 60} minute${s === 60 ? '' : 's'}`)
const limit = (w, id) => duration(w.rules.value(id))
const saves = (minutes) => `Estimate: each incident avoided saves about ${minutes} minutes of staff time.`

/** @type {import('./engine.mjs').Scenario[]} */
export const SECURITY = [
  {
    id: 'unattended-bag', title: 'Unattended bag at the south entrance', useCase: 'UC1 Video analytics', severity: 'critical', category: 'security',
    summary: 'A bag is left near the south entrance. Cordon it, divert visitors, check it and reopen.',
    hours: [10, 21.5], bestHour: 17, maxLeadMin: 5, sla: { ackMin: 2, resolveMin: 30 },
    start(w, ctx) {
      ctx.gate = south(w)
      w.markers.set('MK-BAG', { id: 'MK-BAG', type: 'bag', level: ctx.gate.level, at: ctx.gate.at, since: w.t })
    },
    rule: 'security-unattended-object', measure: seconds,
    place: (w, ctx) => pointPlace(w, ctx.gate.level, ctx.gate.at, 'South entrance', { assetId: ctx.gate.id }),
    what: (w) => `A bag has been standing alone at the south entrance for ${limit(w, 'security-unattended-object')}.`,
    how: (w, ctx) => `Object rule: it has not moved since ${clockText(ctx.since)} and nobody stands beside it. The entrance is in use, so the crowd nearby is exposed.`,
    tackle: 'Verify on video, cordon 10 m, send visitors to the other entrances, let the security lead clear the bag, then reopen.',
    event: { type: 'unattended-object', note: 'Bag stationary, nobody beside it', confidence: 0.91 },
    evidence(w, ctx) {
      const g = w.people.state.gates.get(ctx.gate.id)
      const zone = w.people.state.zones.get(ctx.gate.zone)
      return [
        { system: 'Video analytics', label: 'Bag at the entrance', value: w.markers.has('MK-BAG') ? 'present' : 'removed' },
        { system: 'People counting', label: 'Arrivals at the south entrance', value: round(g.perMin, 1), unit: 'per min', id: ctx.gate.id, channel: 'entries' },
        { system: 'People counting', label: 'People in the zone', value: Math.round(zone.people), unit: 'people', id: ctx.gate.zone, channel: 'people' },
        { system: 'Security lanes', label: 'Queue at the lanes', value: Math.round(g.queue), unit: 'people', id: ctx.gate.id, channel: 'queue' },
      ]
    },
    steps: [
      task('cctv-operator', 'Check the live view and replay who left the bag'),
      approval('security-lead', 'Approve a 10 m cordon and divert visitors to the other entrances', (w, ctx) => {
        w.people.state.gates.get(ctx.gate.id).cordoned = true
        w.sign('SIGN-S', 'Entrance closed. Please use the north or east entrance', 'alert')
      }),
      task('guard', 'Hold the cordon and make the announcement. Do not touch the bag'),
      task('security-lead', 'Check the bag with the detection team and declare it safe', (w) => w.markers.delete('MK-BAG')),
      task('guard', 'Move the bag to lost property and lift the cordon', (w, ctx) => {
        w.people.state.gates.get(ctx.gate.id).cordoned = false
        w.sign('SIGN-S')
      }),
    ],
    recovered(w, ctx) {
      const g = w.people.state.gates.get(ctx.gate.id)
      return !w.markers.has('MK-BAG') && g.perMin >= g.expected * 0.6
    },
    prevent: {
      cause: () => ({ key: 'bag-left', label: 'A bag was left beside the lanes' }),
      driver: (w, ctx) => ({ id: ctx.gate.id, channel: 'entries', label: 'Arrivals at this entrance', unit: 'people an hour' }),
      advise: ({ days, from, place, meanMinutes }) => ({ action: `${days} from ${from}: keep a guard at ${place} and add a bag table after the lanes.`, role: 'security-lead', from, effect: saves(meanMinutes) }),
    },
  },
  {
    id: 'slip-fall', title: 'Slip and fall near an escalator', useCase: 'UC1 Video analytics', severity: 'high', category: 'safety',
    summary: 'A visitor falls beside an escalator. Send first aid, stop the escalator, clean the floor and restart.',
    hours: [10, 21.75], bestHour: 17, maxLeadMin: 2, sla: { ackMin: 1, resolveMin: 25 },
    start(w, ctx) {
      const level = w.site.levelNear('FF', w.site.retail)
      const all = w.assets.filter((a) => a.type === 'escalator')
      ctx.escalator = all.find((a) => a.level === level) ?? all[0]
      w.markers.set('MK-FALL', { id: 'MK-FALL', type: 'person-down', level: ctx.escalator.level, at: ctx.escalator.at, since: w.t })
    },
    rule: 'safety-person-down', measure: seconds,
    place: (w, ctx) => assetPlace(w, ctx.escalator),
    what: (w, ctx) => `A person has fallen beside ${ctx.escalator.label} and is not getting up.`,
    how: (w) => `Posture rule: a person on the floor for ${limit(w, 'safety-person-down')} next to a moving escalator.`,
    tackle: 'Guard to the spot, stop the escalator, first aid, dry the floor, keep the recording, inspect and restart.',
    event: { type: 'slip-fall', note: 'Person on the floor beside an escalator', confidence: 0.88 },
    evidence(w, ctx) {
      const e = w.energy.state.escalators.find((x) => x.id === ctx.escalator.id)
      return [
        { system: 'Video analytics', label: 'Person on the floor', value: w.markers.has('MK-FALL') ? 'yes' : 'no' },
        { system: 'Vertical transport', label: ctx.escalator.label, value: e.running ? 'running' : 'stopped', id: e.id },
        { system: 'People counting', label: 'People in the zone', value: Math.round(w.people.state.zones.get(ctx.escalator.zone)?.people ?? 0), unit: 'people', id: ctx.escalator.zone, channel: 'people' },
      ]
    },
    steps: [
      task('guard', 'Reach the visitor and keep others clear'),
      approval('security-lead', 'Approve stopping the escalator and calling medical help', (w, ctx) => setEscalator(w, ctx, true)),
      task('first-aider', 'Give first aid and record the injury', (w) => w.markers.delete('MK-FALL')),
      task('housekeeping', 'Dry the floor and place a wet-floor sign'),
      task('cctv-operator', 'Save the recording from the nearest cameras'),
      task('facility-manager', 'Inspect the escalator and restart it', (w, ctx) => setEscalator(w, ctx, false)),
    ],
    recovered: (w, ctx) => !w.markers.has('MK-FALL') && !w.energy.state.escalators.find((x) => x.id === ctx.escalator.id).stopped,
    prevent: {
      cause: () => ({ key: 'wet-floor', label: 'The floor beside the escalator was wet' }),
      driver: (w, ctx) => ({ id: ctx.escalator.zone, channel: 'people', label: 'People in the zone', unit: 'people' }),
      advise: ({ days, from, place, meanMinutes }) => ({ action: `${days} from ${from}: check the floor at ${place} every 30 minutes and lay a dry mat.`, role: 'housekeeping-lead', from, effect: saves(meanMinutes) }),
    },
  },
  {
    id: 'camera-tampered', title: 'Camera view blocked at the east entrance', useCase: 'UC1 Camera health', severity: 'medium', category: 'security',
    summary: 'An entrance camera is covered. Use its neighbours, send a guard, restore the view.',
    hours: [0, 24], bestHour: 12, maxLeadMin: 3, sla: { ackMin: 5, resolveMin: 60 },
    start(w, ctx) {
      const gate = w.site.entrances.find((e) => e.side === 'E')
      const byDistance = w.vision.near(gate.level, gate.at, 40).map((id) => w.vision.byId.get(id))
      ctx.camera = byDistance.find((c) => c.meta.view === 'entrance') ?? byDistance[0]
      w.vision.fail(w.t, ctx.camera.id, 'tampered', Infinity, ctx.incidentId)
    },
    rule: 'security-camera-view', measure: seconds,
    place: (w, ctx) => assetPlace(w, ctx.camera),
    // The covered camera first, so that the wall shows what is wrong, then the ones that look at the same place.
    cameras: (w, ctx) => [ctx.camera.id, ...w.vision.watching(ctx.camera.level, ctx.camera.at, 3)],
    what: (w, ctx) => `${ctx.camera.label} on ${ctx.camera.meta.nvr} no longer shows its normal view.`,
    how: (w) => `Health rule: the picture stopped matching its reference for ${limit(w, 'security-camera-view')} while the signal stayed up, which points to a covered or moved camera.`,
    tackle: 'Watch the area on the neighbouring cameras, keep the last recording, send a guard, realign and confirm the picture.',
    evidence: (w, ctx) => [
      { system: 'Camera health', label: ctx.camera.id, value: w.vision.faults.get(ctx.camera.id)?.health ?? 'ok', id: ctx.camera.id },
      { system: 'Camera health', label: 'Cameras working', value: w.vision.cameras.length - w.vision.faults.size, unit: `of ${w.vision.cameras.length}` },
      { system: 'Video', label: 'Neighbouring cameras covering the area', value: w.vision.watching(ctx.camera.level, ctx.camera.at, 3).join(', ') },
    ],
    steps: [
      task('cctv-operator', 'Compare with the last good picture and switch to the neighbouring cameras'),
      approval('security-lead', 'Approve sending a guard and locking the recording'),
      task('guard', 'Inspect the camera and remove any cover'),
      task('electrician', 'Realign the camera and restore the picture', (w, ctx) => w.vision.restore(w.t, ctx.camera.id)),
      task('cctv-operator', 'Confirm the picture matches the reference'),
    ],
    recovered: (w, ctx) => !w.vision.faults.has(ctx.camera.id),
    prevent: {
      cause: (w, ctx) => ({ key: 'view-blocked', label: 'The camera view was covered', id: ctx.camera.id }),
      advise: ({ place, meanMinutes }) => ({ action: `Move camera ${place} higher, out of reach, and fit a dome cover.`, role: 'security-lead', from: null, effect: saves(meanMinutes) }),
    },
  },
  {
    id: 'after-hours-intrusion', title: 'Person in the plant area after hours', useCase: 'UC1 Video analytics', severity: 'critical', category: 'security',
    summary: 'Someone is in a restricted service area at night. Verify, lock down, intercept, reset.',
    hours: [23, 5], bestHour: 23.5, maxLeadMin: 2, sla: { ackMin: 1, resolveMin: 20 },
    start(w, ctx) {
      ctx.spot = w.assetById.get('DG-1')
      // In front of the nearest back-of-house camera, so that the person is in a picture and not inside a machine.
      const [cam] = w.vision.cameras.filter((c) => c.level === ctx.spot.level && !c.meta.basement && c.meta.view === 'backOfHouse' && !w.vision.faults.has(c.id))
        .sort((a, b) => dist(a.at, ctx.spot.at) - dist(b.at, ctx.spot.at))
      const h = ((cam?.heading ?? 0) * Math.PI) / 180
      const at = cam ? [cam.at[0] + Math.sin(h) * 3, cam.at[1] + Math.cos(h) * 3] : ctx.spot.at
      w.markers.set('MK-INTRUDER', { id: 'MK-INTRUDER', type: 'intruder', level: ctx.spot.level, at, since: w.t })
    },
    rule: 'security-restricted-area', measure: seconds,
    place: (w, ctx) => pointPlace(w, ctx.spot.level, ctx.spot.at, 'Plant area (restricted)', { assetId: ctx.spot.id }),
    what: () => 'A person is in the restricted plant area after closing time.',
    how: (w) => `Area rule: nobody is expected here at ${clockText(w.t)}, and no work permit is open.`,
    tackle: 'Verify on video, lock the service corridor, send the nearest guards, keep the recording, check the doors.',
    event: { type: 'intrusion', note: 'Person in a restricted area after hours', confidence: 0.94 },
    evidence: (w) => [
      { system: 'Video analytics', label: 'Person in the restricted area', value: w.markers.has('MK-INTRUDER') ? 'yes' : 'no' },
      { system: 'People counting', label: 'Visitors still inside', value: Math.round(w.people.state.inside), unit: 'people', id: 'mall', channel: 'people' },
      { system: 'Access', label: 'Mall status', value: isOpen(w.t) ? 'open' : 'closed' },
      { system: 'Doors', label: 'Service corridor', value: w.lockdown ? 'locked' : 'normal' },
    ],
    steps: [
      task('cctv-operator', 'Verify the person on video and follow them on nearby cameras'),
      approval('security-lead', 'Approve locking the service corridor and turning the lights on', (w) => (w.lockdown = true)),
      task('guard', 'Go in pairs, meet the person and escort them out', (w) => w.markers.delete('MK-INTRUDER')),
      task('cctv-operator', 'Export the recording for the report'),
      task('security-lead', 'Check all service doors and end the lockdown', (w) => (w.lockdown = false)),
    ],
    recovered: (w) => !w.markers.has('MK-INTRUDER') && !w.lockdown,
    prevent: {
      cause: () => ({ key: 'service-door', label: 'Someone reached the plant area after closing' }),
      advise: ({ from, meanMinutes }) => ({ action: `Lock the service corridor at ${from} every night and add a checkpoint there to the guard tour.`, role: 'security-lead', from, effect: saves(meanMinutes) }),
    },
  },
]

function setEscalator(w, ctx, stopped) {
  w.energy.state.escalators.find((x) => x.id === ctx.escalator.id).stopped = stopped
}
