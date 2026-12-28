// Utility power failure: one generator takes the load, the other does not start, load is shed with approval.
import { round } from '../lib/rng.mjs'
import { clockText } from '../lib/time.mjs'
import { dgReading } from '../sim/power.mjs'
import { approval, assetPlace, task } from './common.mjs'

const seconds = (w, ctx) => Math.round((w.t - ctx.since) / 1000)
const sets = (w) => w.power.state.sets.map((s) => ({ id: s.id, ...dgReading(s) }))

/** @type {import('./engine.mjs').Scenario[]} */
export const POWER = [
  {
    id: 'power-failure', title: 'Utility power failure', useCase: 'UC3 Software BMS', severity: 'critical', category: 'building',
    summary: 'The utility supply fails and one generator does not start. Shed load with approval, start the second set, return to the grid.',
    hours: [10, 22], bestHour: 17, maxLeadMin: 2, sla: { ackMin: 2, resolveMin: 60 },
    start(w) {
      w.power.fail(w.t, 'DG-2')
    },
    rule: 'power-supply', measure: seconds,
    place: (w) => assetPlace(w, w.assetById.get('DG-2')),
    what(w) {
      const [a] = sets(w)
      return `The utility supply is lost. Diesel generator 1 is carrying ${a.kw} kW, ${a.loadPct}% of its rating. Diesel generator 2 did not start.`
    },
    how: (w, ctx) => `Supply lost at ${clockText(ctx.since)}. The UPS held the essential loads until generator 1 took over. Generator 2 failed its start, so one set carries a load meant for two.`,
    tackle: 'Shed non-essential load with approval, start the second generator, watch fuel, return to the grid and restore.',
    evidence(w) {
      const [a, b] = sets(w)
      return [
        { system: 'Electrical meters', label: 'Utility supply', value: w.power.state.grid ? 'present' : 'lost' },
        { system: 'Electrical meters', label: 'Load on common services', value: Math.round(w.energy.state.totalKw), unit: 'kW', id: 'mall', channel: 'kw' },
        { system: 'BMS', label: 'Generator 1', value: `${a.status}, ${a.loadPct}% load`, id: a.id },
        { system: 'BMS', label: 'Generator 2', value: b.status === 'running' ? `running, ${b.loadPct}% load` : b.status, id: b.id },
        { system: 'BMS', label: 'Diesel in generator 1 tank', value: a.fuelPct, unit: '%', id: a.id },
        { system: 'BMS', label: 'UPS-1 load', value: round(w.services.state.ups[0].loadPct, 0), unit: '%', id: 'UPS-1' },
      ]
    },
    steps: [
      task('command-centre', 'Confirm the supply is lost and inform the facility manager'),
      approval('facility-manager', 'Approve load shedding: dim common lighting, stop half the escalators, run two chillers', (w) => w.power.shed(w.t, true, 'facility-manager')),
      task('electrician', 'Reset and start diesel generator 2', (w) => w.power.reset('DG-2')),
      task('electrician', 'Confirm both sets share the load and check the diesel level'),
      task('facility-manager', 'Utility is back: transfer to the grid and restore all loads', (w) => w.power.restore(w.t, 'facility-manager')),
    ],
    recovered: (w) => w.power.state.grid && !w.energy.state.shed,
    onClose: (w) => w.power.restore(w.t, 'facility-manager'),
    prevent: {
      cause: () => ({ key: 'dg2-start', label: 'Generator 2 did not start on a weak start battery' }),
      advise: ({ meanMinutes }) => ({
        action: 'Replace the start battery of generator 2 and test both sets every week, with the battery voltage on the technician round.', role: 'facility-manager', from: null,
        effect: `Estimate: with both sets starting, no load would need to be shed. It would save about ${meanMinutes} minutes of incident time each time.`,
      }),
    },
  },
]
