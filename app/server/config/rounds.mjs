// Digital rounds: who walks where, when, and what to check. All assumed, to be agreed with the mall teams.

/** @typedef {{ key: string, text: string, category: 'hvac'|'electrical'|'plumbing'|'cleaning'|'other' }} Check `category` decides who gets the ticket when a check fails */

/** @type {Record<string, Check[]>} by asset type */
export const CHECKS = {
  gate: [{ key: 'clear', text: 'Way in and out is clear', category: 'other' }, { key: 'lights', text: 'Lights work', category: 'electrical' }],
  barrier: [{ key: 'moves', text: 'Barrier opens and closes', category: 'electrical' }, { key: 'marking', text: 'Lane is clear and marked', category: 'other' }],
  dg: [{ key: 'door', text: 'Door is locked', category: 'other' }, { key: 'leaks', text: 'No fuel or oil on the floor', category: 'other' }],
  escalator: [{ key: 'steps', text: 'Steps and handrail run evenly', category: 'electrical' }, { key: 'floor', text: 'Floor is dry', category: 'cleaning' }],
  sensor: [{ key: 'crowd', text: 'People can move freely', category: 'other' }, { key: 'exits', text: 'Exits are free', category: 'other' }],
  chiller: [{ key: 'noise', text: 'No unusual noise or vibration', category: 'hvac' }, { key: 'pressure', text: 'Pressures are in the green range', category: 'hvac' }],
  pump: [{ key: 'seal', text: 'Seal does not leak', category: 'plumbing' }, { key: 'noise', text: 'No unusual noise', category: 'hvac' }],
  ahu: [{ key: 'filter', text: 'Filter is clean', category: 'hvac' }, { key: 'belt', text: 'Fan and belt run smoothly', category: 'hvac' }],
  coolingTower: [{ key: 'water', text: 'Water level is right', category: 'plumbing' }, { key: 'fan', text: 'Fan runs smoothly', category: 'hvac' }],
  parkingZone: [{ key: 'lanes', text: 'Driving lanes are free', category: 'other' }, { key: 'lights', text: 'Lights work', category: 'electrical' }, { key: 'air', text: 'Exhaust air fans run', category: 'hvac' }],
  ups: [{ key: 'battery', text: 'No battery warning', category: 'electrical' }, { key: 'heat', text: 'Room is cool', category: 'hvac' }],
  firePanel: [{ key: 'normal', text: 'Panel shows normal', category: 'electrical' }],
  tank: [{ key: 'level', text: 'Gauge matches the reading', category: 'plumbing' }, { key: 'leaks', text: 'No leaks', category: 'plumbing' }],
  stp: [{ key: 'smell', text: 'No strong smell', category: 'plumbing' }, { key: 'pumps', text: 'Pumps run smoothly', category: 'plumbing' }],
  meter: [{ key: 'heat', text: 'No heat or burning smell at the board', category: 'electrical' }],
  signage: [{ key: 'message', text: 'Sign shows the right level', category: 'electrical' }],
}

const first = (type, level) => (w) => w.assets.find((a) => a.type === type && (!level || a.level === level))
const byId = (id) => (w) => w.assetById.get(id)
const foodCourt = (type) => (w) => w.assets.find((a) => a.type === type && a.zone === w.site.foodCourt.id)

/** `stops` pick assets of the twin; a stop that a mall does not have is left out. `starts` are IST clock times. */
export const ROUTES = [
  { id: 'guard-entrances', name: 'Guard tour: entrances and plant', role: 'guard', supervisor: 'security-lead', starts: ['10:30', '14:30', '18:15', '22:15'], minutesPerStop: 6,
    stops: [byId('GATE-S'), byId('GATE-E'), byId('GATE-N'), byId('GATE-W'), byId('BAR-P-BASE'), byId('DG-1')] },
  { id: 'guard-floors', name: 'Guard tour: upper floors', role: 'guard', supervisor: 'security-lead', starts: ['12:00', '16:20', '20:30'], minutesPerStop: 7,
    stops: [first('escalator', 'UG'), first('escalator', 'FF'), first('escalator', 'SF'), first('escalator', 'TF'), foodCourt('sensor')] },
  { id: 'technical-plant', name: 'Technical round: cooling plant', role: 'hvac-technician', supervisor: 'facility-manager', starts: ['09:00', '13:00', '17:30'], minutesPerStop: 8,
    stops: [byId('CH-1'), byId('CH-2'), byId('PUMP-1'), byId('CT-1'), foodCourt('ahu')] },
  { id: 'electrical-water', name: 'Technical round: power, fire panel and water', role: 'electrician', supervisor: 'facility-manager', starts: ['09:30', '15:00', '21:00'], minutesPerStop: 6,
    stops: [byId('MTR-MAIN'), byId('UPS-1'), byId('UPS-2'), byId('FIRE-MAIN'), byId('TANK-FIRE'), byId('STP-1')] },
  { id: 'parking-levels', name: 'Parking round: levels and barriers', role: 'parking-marshal', supervisor: 'parking-supervisor', starts: ['11:00', '16:30', '19:30'], minutesPerStop: 6,
    stops: [byId('BAR-P-DECK'), byId('PK-M2'), byId('PK-M4'), byId('BAR-P-BASE'), byId('PK-B1'), byId('PK-B2'), byId('SIGN-P-BASE')] },
]
