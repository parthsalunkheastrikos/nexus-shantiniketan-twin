// The simulated mall: one object that owns every subsystem and the simulated clock.
// The model runs in fixed steps (5 s live, 60 s for history and jumps), so the state at a given simulated
// time does not depend on the playback speed or on when the server happened to tick.
import { PARKING_STORY } from '../config/story.mjs'
import { createAdviceBook } from '../insight/advice.mjs'
import { recordOf } from '../insight/pattern.mjs'
import { badRequest, conflict } from '../lib/errors.mjs'
import { DAY, MIN, QUARTER, START } from '../lib/time.mjs'
import { createFootage } from '../ops/footage.mjs'
import { STAFF_IDS } from '../ops/roles.mjs'
import { createRounds } from '../ops/rounds.mjs'
import { tasksOf } from '../ops/tasks.mjs'
import { createTenantDesk } from '../ops/tenant-desk.mjs'
import { createTickets } from '../ops/tickets.mjs'
import { createValidation } from '../ops/validation.mjs'
import { assetPlace } from '../scenarios/common.mjs'
import { createAutopilot } from '../scenarios/autopilot.mjs'
import { createEngine, incidentView, SCENARIOS } from '../scenarios/engine.mjs'
import { createClimate } from './climate.mjs'
import { createEnergy } from './energy.mjs'
import { createHistory } from './history.mjs'
import { createParking, normalisePlate } from './parking.mjs'
import { createPeople } from './people.mjs'
import { createPower } from './power.mjs'
import { historyRows } from './readings.mjs'
import { createRules } from './rules.mjs'
import { createServices } from './services.mjs'
import { createVision } from './vision.mjs'
import { createWashrooms } from './washrooms.mjs'

export const DEFAULT_SEED = 20261219
export const SPEEDS = [1, 10, 60]
export const HISTORY_DAYS = 7
export const MAX_JUMP = 7 * DAY
const ARCHIVE_DAYS = 22 // reaches back over the Saturdays before the recorded week
const LIVE_STEP = 5 // seconds
const FAST_STEP = 60

/**
 * Past incidents, played by the autopilot through the same scenario engine, so that history, tickets and reports
 * describe events the model really went through. [start, scenario, minutes per step]; the hero story keeps its own pace.
 * The first list is the recorded week; the second is older and survives as incident records and hourly summaries.
 */
const PAST = /** @type {[string, string, number?][]} */ ([
  ['2026-12-12T17:25', 'atrium-crowding', 3],
  ['2026-12-12T18:31', 'parking-queue'],
  ['2026-12-14T13:10', 'washroom-odour', 4],
  ['2026-12-15T17:30', 'slip-fall', 3],
  ['2026-12-16T15:05', 'chiller-drift', 25],
  ['2026-12-16T20:15', 'entrance-loitering', 3],
  ['2026-12-17T11:20', 'footage-request', 12],
  ['2026-12-17T18:40', 'lane-queue', 3],
  ['2026-12-18T23:20', 'after-hours-intrusion', 3],
  ['2026-12-19T13:20', 'food-court-warm', 14],
])
const OLDER = /** @type {[string, string, number?][]} */ ([
  ['2026-11-28T13:35', 'food-court-warm', 12],
  ['2026-11-28T17:20', 'atrium-crowding', 3],
  ['2026-11-28T18:24', 'parking-queue'],
  ['2026-11-30T11:40', 'power-failure', 6],
  ['2026-11-30T13:05', 'washroom-odour', 5],
  ['2026-12-01T11:35', 'power-failure', 7],
  ['2026-12-02T14:40', 'chiller-drift', 22],
  ['2026-12-02T20:20', 'entrance-loitering', 3],
  ['2026-12-05T13:10', 'food-court-warm', 13],
  ['2026-12-05T17:30', 'atrium-crowding', 3],
  ['2026-12-05T18:36', 'parking-queue'],
  ['2026-12-07T13:15', 'washroom-odour', 4],
  ['2026-12-08T11:45', 'power-failure', 6],
  ['2026-12-09T15:20', 'chiller-drift', 24],
  ['2026-12-09T20:10', 'entrance-loitering', 3],
])

const WELCOME = 'Welcome to Nexus Shantiniketan'
const DEFAULT_SIGNS = {
  'SIGN-S': () => WELCOME, 'SIGN-W': () => WELCOME, 'SIGN-N': () => WELCOME, 'SIGN-E': () => WELCOME,
  // On Saturday evenings the sign names one level by schedule. It does not know whether that level is full.
  'SIGN-P-BASE': (w) => (w.parking.state.guide ? `${PARKING_STORY.full.name}: bays free` : 'Basement parking open'),
  'SIGN-P-DECK': () => 'Car park decks open',
}

/**
 * The world at the start of the demo: a recorded week, and the older archive behind it.
 * @param {{ mall: object, site: object, assets: object[], seed?: number }} input
 */
export function createWorld({ seed = DEFAULT_SEED, ...input }) {
  return build({ ...input, seed, streams: seed, past: archiveOf({ ...input, seed }), from: START - (HISTORY_DAYS + 1) * DAY, recordFrom: START - HISTORY_DAYS * DAY, until: START, script: PAST })
}

const NO_PAST = { from: null, records: [], views: [], hours: () => [] }
/** @type {WeakMap<object[], Map<number, object>>} the archive depends only on the assets and the seed, so a reset reuses it */
const archives = new WeakMap()

/** The weeks before the recorded one: the same model and engine, run once and kept as plain data. */
function archiveOf({ mall, site, assets, seed }) {
  const known = archives.get(assets) ?? archives.set(assets, new Map()).get(assets)
  if (!known.has(seed)) {
    const from = START - ARCHIVE_DAYS * DAY
    const w = build({ mall, site, assets, seed, streams: `${seed}-archive`, past: NO_PAST, from: from - DAY, recordFrom: from, until: START - HISTORY_DAYS * DAY, script: OLDER, prefix: 'INC-A' })
    const incidents = [...w.engine.incidents.values()]
    const { history } = w
    const hours = new Map()
    known.set(seed, {
      from, records: incidents.map(recordOf),
      // Tickets and share links of the archive are not kept.
      views: incidents.map((i) => ({ ...incidentView(i), ticketId: null, archived: true })),
      hours(id, channel) {
        const key = `${id} ${channel}`
        return hours.get(key) ?? hours.set(key, history.summary(id, channel)).get(key)
      },
    })
  }
  return known.get(seed)
}

/** @param {{ mall: object, site: object, assets: object[], seed: number, streams: number|string, past: object, from: number, recordFrom: number, until: number, script: [string, string, number?][], prefix?: string }} input */
function build({ mall, site, assets, seed, streams, past, from, recordFrom, until, script, prefix }) {
  const people = createPeople(site, assets, streams)
  const climate = createClimate(site, assets, people, streams)
  const rules = createRules(() => w.t)
  const w = {
    mall, site, assets, seed, people, climate, rules, past,
    assetById: new Map(assets.map((a) => [a.id, a])), unitById: new Map(mall.units.map((u) => [u.id, u])),
    energy: createEnergy(site, assets, people, climate), parking: createParking(assets, streams, rules),
    washrooms: createWashrooms(assets, people, site, streams, rules), vision: createVision(site, assets, people, streams, rules),
    history: createHistory({ keepDays: prefix ? ARCHIVE_DAYS : undefined, older: past.hours }),
    t: from, speed: 1, paused: false, lockdown: false,
    /** Things placed in the twin by scenarios (bag, person down, intruder). */ markers: new Map(), signs: new Map(),
    sign: (id, message = DEFAULT_SIGNS[id](w), level = 'normal') => w.signs.set(id, { message, level }),
  }
  for (const id of Object.keys(DEFAULT_SIGNS)) w.sign(id)
  w.services = createServices(assets, w, streams)
  w.power = createPower(assets, w.energy)
  w.tickets = createTickets(w, streams)
  w.footage = createFootage(w, streams)
  w.engine = createEngine(w, { prefix })
  w.autopilot = createAutopilot(w)
  w.rounds = createRounds(w, streams)
  w.validation = createValidation(w)
  w.advice = createAdviceBook()
  const desk = createTenantDesk(w, streams)
  seedWhitelist(w)
  seedPasses(w)

  let recording = false
  function step(dt) {
    const before = Math.floor(w.t / QUARTER)
    w.t += dt * 1000
    people.step(w.t, dt)
    const visitors = [...people.state.gates.values()].reduce((s, g) => s + (g.perMin * dt) / 60, 0)
    const { guide } = w.parking.state
    w.parking.step(w.t, dt, visitors)
    if (guide !== w.parking.state.guide && !w.parking.state.redirect) w.sign('SIGN-P-BASE')
    climate.step(w.t, dt)
    w.energy.step(w.t, dt, w.parking.totals().cars)
    w.power.step(w.t, dt)
    w.washrooms.step(w.t, dt)
    w.services.step(w.t, dt)
    w.vision.step(w.t, dt)
    w.rounds.step(dt)
    desk.step(dt, w.t < until)
    w.autopilot.step()
    w.engine.step()
    const quarter = Math.floor(w.t / QUARTER)
    if (quarter !== before) {
      const rows = historyRows(w) // also restarts the 15-minute totals
      if (recording) w.history.record(quarter * QUARTER, rows)
    }
  }

  function runTo(target) {
    while (w.t < target) step(Math.min(FAST_STEP, (target - w.t) / 1000))
  }
  function begin(id, params, pace) {
    const inc = w.engine.begin(id, params)
    if (pace) w.autopilot.add(inc, pace)
    return inc
  }

  // One unrecorded day to settle, then the recorded days with their scripted incidents.
  runTo(recordFrom)
  recording = true
  for (const [at, id, gap] of script) {
    runTo(Date.parse(`${at}:00+05:30`))
    begin(id, undefined, gap ? { gap } : { minutes: scenario(id).story.stepMinutes })
  }
  runTo(until)
  if (script === PAST) openRoutineTasks(w)
  w.engine.changed.clear()
  w.tickets.changed.clear()
  w.rounds.changed.clear()

  let carry = 0
  return Object.assign(w, {
    /** Advance by real seconds at the current speed. */
    tick(realSeconds) {
      if (w.paused) return
      carry += realSeconds * w.speed
      for (; carry >= LIVE_STEP; carry -= LIVE_STEP) step(LIVE_STEP)
    },
    /** Run forward to a later simulated time. @param {number} target epoch ms */
    jump(target) {
      if (target <= w.t) throw conflict('Can only jump forward. Use reset to go back to the start')
      if (target - w.t > MAX_JUMP) throw conflict('Can jump at most 7 days ahead')
      runTo(target)
    },
    /**
     * Start a scenario. With `fastForward` the clock runs on until the incident is detected.
     * @param {string} id @param {{ fastForward?: boolean, autoJump?: boolean, params?: object }} [options]
     */
    trigger(id, { fastForward = true, autoJump = false, params } = {}) {
      const def = scenario(id)
      let blocked = w.engine.blocked(def)
      if (blocked?.availableAt && autoJump) {
        runTo(blocked.availableAt)
        blocked = w.engine.blocked(def)
      }
      if (blocked) throw conflict(blocked.reason, { availableAt: blocked.availableAt })
      const inc = begin(id, params)
      const limit = w.t + def.maxLeadMin * MIN
      do step(LIVE_STEP)
      while (fastForward && inc.status === 'developing' && w.t < limit)
      return inc
    },
    /**
     * Play a scenario as a story: jump to its start time and let the beats come at the current speed.
     * @param {string} id @param {{ autoplay?: boolean }} [options] autoplay: simulated operators do each step at its time
     */
    playStory(id, { autoplay = true } = {}) {
      const def = scenario(id)
      if (!def.story) throw badRequest(`${id} has no story. Trigger it without story`)
      if (w.engine.active(id)) throw conflict(`${w.engine.active(id).id} is still running`)
      runTo(def.story.startAt(w.t))
      const inc = begin(id, undefined, autoplay ? { minutes: def.story.stepMinutes } : undefined)
      step(LIVE_STEP)
      return inc
    },
  })
}

/** Routine work, one item for every staff role that would otherwise start the demo with an empty list. */
const ROUTINE = {
  'mall-manager': ['Sign off the weekend duty roster', 'MTR-MAIN'],
  'command-centre': ['Check that all recorders answered the afternoon health poll', 'MTR-MAIN'],
  'security-lead': ['Brief the evening shift at the south entrance', 'GATE-S'],
  'cctv-operator': ['Spot-check the entrance camera pictures', 'GATE-E'],
  guard: ['Check the north entrance before the evening rush', 'GATE-N'],
  'first-aider': ['Check the first aid kit', 'GATE-S'],
  'facility-manager': ['Review tonight\'s plant schedule', 'CH-1'],
  'hvac-technician': ['Monthly filter check', 'CH-2'],
  electrician: ['Read the main meter and check the board', 'MTR-MAIN'],
  plumber: ['Check the pump seals', 'PUMP-1'],
  'housekeeping-lead': ['Check the cleaning supplies for the evening', 'GATE-W'],
  housekeeping: ['Wipe the handrails at the south entrance', 'GATE-S'],
  'parking-supervisor': ['Confirm the marshals for the evening exit', 'BAR-P-BASE'],
  'parking-marshal': ['Check the cones and signs at the deck entry', 'BAR-P-DECK'],
}

function openRoutineTasks(w) {
  for (const role of STAFF_IDS) {
    if (tasksOf(w, role).some((t) => t.role === role)) continue
    const [title, assetId] = ROUTINE[role]
    const asset = w.assetById.get(assetId) ?? w.assets[0]
    // Numbered with the past requests, so live ticket numbers stay as they were.
    w.tickets.create({ kind: 'maintenance', category: 'other', title, detail: 'Routine task', priority: 'P3', role, location: assetPlace(w, asset), past: true })
  }
}

const scenario = (id) => SCENARIOS.find((s) => s.id === id)

/** Twelve staff cars of the first trading stores, all with fictional plates. */
function seedWhitelist(w) {
  const units = w.mall.units.filter((u) => u.status === 'operational').slice(0, 12)
  units.forEach((u, i) => {
    const plate = `KA 00 NX ${1001 + i}`
    w.parking.state.whitelist.set(normalisePlate(plate), {
      id: `WL-${String(++w.parking.state.whitelistSerial).padStart(3, '0')}`, plate, unitId: u.id, label: 'Staff car', kind: 'car', benefit: 'free', addedAt: w.t,
      commutes: true, arriveHour: 9 + (i * 5) / 60,
    })
  })
}

/** Twenty monthly passes, some expired or about to. Holders are numbers, never names; the operator renews them. */
function seedPasses(w) {
  for (let i = 0; i < 20; i++) {
    const plate = `KA 00 MP ${2001 + i}`
    // Days left from the start of the demo: a few gone, a few within the notice time, the rest later.
    const left = [-9, -3, -1, 2, 4, 6, 7, 12, 16, 19][i] ?? 21 + (i - 10) * 3
    w.parking.state.passes.set(normalisePlate(plate), {
      id: `MP-${String(i + 1).padStart(3, '0')}`, plate, kind: 'car', until: START + left * DAY,
      commutes: true, arriveHour: 9.5 + (i % 8) / 6,
    })
  }
}
