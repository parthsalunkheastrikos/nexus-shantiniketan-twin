// "Today" against "With S!aP" for a closed incident. The words come from section 6 of the site visit report.
// The minutes for today are ILLUSTRATIVE (nothing was measured at Nexus); the others are this incident's own times.
import { MIN } from '../lib/time.mjs'

/** Illustrative minutes today: until someone notices, until the cause is known, until it is solved. */
const TODAY = {
  'parking-queue': [20, 15, 30], 'unattended-bag': [10, 10, 30], 'slip-fall': [4, 6, 30], 'camera-tampered': [90, 15, 40], 'after-hours-intrusion': [15, 10, 25],
  'food-court-warm': [60, 45, 75], 'washroom-odour': [40, 10, 35], 'chiller-drift': [480, 120, 240], 'lane-queue': [15, 5, 25], 'footage-request': [30, 120, 90],
  'atrium-crowding': [15, 10, 30], 'entrance-loitering': [25, 10, 20], 'power-failure': [5, 15, 45],
}

/** @returns {object|null} null until the incident is closed */
export function comparison(inc) {
  if (inc.status !== 'closed') return null
  const [notice, understand, solve] = TODAY[inc.def.id]
  const span = (from, to) => Math.max(0, Math.round(((to - from) / MIN) * 10) / 10)
  const now = [span(inc.startedAt, inc.detectedAt), 0, span(inc.detectedAt, inc.closedAt)]
  const sum = (list) => Math.round(list.reduce((a, b) => a + b, 0) * 10) / 10
  const row = (question, today, todayMin, withSiap, withSiapMin) => ({ question, today: { text: today, minutes: todayMin }, withSiap: { text: withSiap, minutes: withSiapMin } })
  const totals = { today: sum([notice, understand, solve]), withSiap: sum(now) }
  return {
    label: 'Illustrative. Today\'s times are not measured at Nexus', illustrative: true,
    rows: [
      row('What went wrong?', 'Found by rounds or complaints', notice, 'Detected automatically by AI video, sensors and system alarms', now[0]),
      row('When did it go wrong?', 'Pieced together from memory and registers', null, 'Exact timeline from the S!aP Datalake', null),
      row('How did it go wrong?', 'NVR-by-NVR playback and phone calls', understand, 'Cross-system chain of events on one screen, with the alert', now[1]),
      row('How do we tackle it?', 'Depends on who is on shift', solve, 'Digital SOP, dispatch, SLA tracking and closure', now[2]),
      row('How do we prevent it?', 'Rarely recorded', null, inc.prevent?.found ? 'S!a found a repeat pattern and advises' : 'S!a checked the history: no repeat pattern', null),
    ],
    totalMinutes: totals, simulated: true,
  }
}
