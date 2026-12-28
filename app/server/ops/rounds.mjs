// Digital rounds: routes with checkpoints, a checklist and a time stamp at each, and an alert for a missed one.
// Simulated staff walk every scheduled round. Once a person takes a round or checks in, it is theirs.
import { CHECKS, ROUTES } from '../config/rounds.mjs'
import { badRequest, conflict, forbidden, notFound } from '../lib/errors.mjs'
import { stream } from '../lib/rng.mjs'
import { DAY, dayStart, HOUR, iso, MIN } from '../lib/time.mjs'
import { assetPlace } from '../scenarios/common.mjs'
import { mayActAs, roleName, teamOf } from './roles.mjs'
import { CATEGORY_ROLE } from './tickets.mjs'

const KEEP = 8 * DAY
const GIVE_UP = HOUR // after the last checkpoint was due, an unfinished round ends as incomplete
const LATE_CHANCE = 0.04 // simulated staff forget a checkpoint now and then

const minutesOf = (clock) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3))

export function createRounds(world, seed) {
  const rng = stream(seed, 'rounds')
  const items = new Map()
  const changed = new Set()
  let serial = 0
  const routes = ROUTES.map(({ stops, ...r }) => ({ ...r, assets: stops.map((pick) => pick(world)).filter(Boolean) }))

  const activeOn = (routeId) => [...items.values()].find((r) => r.route.id === routeId && r.status === 'in-progress')

  function begin(route, auto) {
    const id = `RND-${String(++serial).padStart(4, '0')}`
    const round = {
      id, route, status: 'in-progress', startedAt: world.t, endedAt: null, auto,
      checkpoints: route.assets.map((asset, i) => {
        const dueAt = world.t + (i + 1) * route.minutesPerStop * MIN
        // The plan of the simulated staff: usually a minute or two early, sometimes long after the grace time.
        const plannedAt = dueAt + (rng.next() < LATE_CHANCE ? 25 + rng.next() * 15 : -2 * rng.next()) * MIN
        return { id: `C${i + 1}`, asset, dueAt, plannedAt, status: 'pending', doneAt: null, doneBy: null, auto: false, photo: false, note: null, ticketId: null, checks: CHECKS[asset.type].map((c) => ({ ...c, ok: null })) }
      }),
    }
    items.set(id, round)
    changed.add(id)
    return round
  }

  function miss(round, c) {
    c.status = 'missed'
    c.ticketId = world.tickets.create({
      kind: 'round', title: `Missed checkpoint: ${c.asset.label}`, detail: `${round.route.name}, due at ${iso(c.dueAt).slice(11, 16)}`, priority: 'P2', role: round.route.supervisor,
      location: assetPlace(world, c.asset), roundId: round.id, slaMin: 30,
    }).id
    changed.add(round.id)
  }

  function finish(round, status) {
    round.status = status
    round.endedAt = world.t
    changed.add(round.id)
  }

  function done(round, c, role, { auto = false, photo = false, note = null, failed = [] } = {}) {
    Object.assign(c, { status: c.status === 'missed' ? 'late' : 'done', doneAt: world.t, doneBy: role, auto, photo, note })
    for (const check of c.checks) check.ok = !failed.includes(check.key)
    if (c.ticketId) world.tickets.close(c.ticketId, roleName(role), 'Checkpoint reached')
    for (const check of c.checks.filter((x) => !x.ok)) {
      world.tickets.create({
        kind: 'maintenance', category: check.category, title: `Failed check at ${c.asset.label}`, detail: `Not in order: ${check.text}${note ? `. ${note}` : ''}`, priority: 'P2',
        role: CATEGORY_ROLE[check.category], location: assetPlace(world, c.asset), roundId: round.id,
      })
    }
    changed.add(round.id)
    if (round.checkpoints.every((x) => x.doneAt)) finish(round, 'completed')
  }

  function get(id) {
    const round = items.get(id)
    if (!round) throw notFound(`No round ${id}`)
    return round
  }
  function own(round, role) {
    if (!mayActAs(role, round.route.role)) throw forbidden(`This round belongs to ${roleName(round.route.role)}, not ${roleName(role)}`)
    if (round.status !== 'in-progress') throw conflict(`${round.id} is ${round.status}`)
    round.auto = false
    changed.add(round.id)
  }

  return {
    items, changed, routes, get,
    nextStart(route) {
      const today = route.starts.map((s) => dayStart(world.t) + minutesOf(s) * MIN)
      return today.find((t) => t > world.t) ?? today[0] + DAY
    },
    /** @param {number} dt seconds of the step that ends now */
    step(dt) {
      const before = world.t - dt * 1000
      for (const route of routes) {
        const due = route.starts.some((s) => {
          const at = dayStart(world.t) + minutesOf(s) * MIN
          return at > before && at <= world.t
        })
        if (due && !activeOn(route.id)) begin(route, true)
      }
      const grace = world.rules.value('rounds-grace') * MIN
      for (const round of items.values()) {
        if (round.status !== 'in-progress') {
          if (round.endedAt < world.t - KEEP) items.delete(round.id)
          continue
        }
        for (const c of round.checkpoints) {
          if (c.doneAt) continue
          if (round.auto && world.t >= c.plannedAt) done(round, c, round.route.role, { auto: true, photo: true })
          else if (c.status === 'pending' && world.t > c.dueAt + grace) miss(round, c)
        }
        if (round.status === 'in-progress' && world.t > round.checkpoints.at(-1).dueAt + GIVE_UP) finish(round, 'incomplete')
      }
    },
    /** Start an extra round now, walked by a person. */
    start(routeId, role) {
      const route = routes.find((r) => r.id === routeId)
      if (!mayActAs(role, route.role)) throw forbidden(`${route.name} belongs to ${roleName(route.role)}, not ${roleName(role)}`)
      if (activeOn(routeId)) throw conflict(`${activeOn(routeId).id} is still running on this route`)
      return begin(route, false)
    },
    /** Take over a round from the simulated staff. */
    take(id, role) {
      const round = get(id)
      own(round, role)
      return round
    },
    /** @param {string} id @param {string} checkpointId @param {{ role: string, checks: { key: string, ok: boolean }[], photo: boolean, note?: string }} input */
    checkIn(id, checkpointId, { role, checks, photo, note }) {
      const round = get(id)
      const c = round.checkpoints.find((x) => x.id === checkpointId)
      if (!c) throw notFound(`No checkpoint ${checkpointId} in ${id}`)
      const keys = c.checks.map((x) => x.key)
      if (checks.length !== keys.length || !keys.every((k) => checks.some((x) => x.key === k))) throw badRequest(`Answer every check once: ${keys.join(', ')}`, { checks: keys })
      if (c.doneAt) throw conflict(`${c.id} was already checked at ${iso(c.doneAt).slice(11, 16)}`)
      own(round, role)
      done(round, c, role, { photo, note: note ?? null, failed: checks.filter((x) => !x.ok).map((x) => x.key) })
      return round
    },
  }
}

const spot = (a) => ({ assetId: a.id, label: a.label, level: a.level, at: a.at, h: a.h })

export function roundView(r) {
  const count = (...states) => r.checkpoints.filter((c) => states.includes(c.status)).length
  return {
    id: r.id, routeId: r.route.id, name: r.route.name, role: r.route.role, team: teamOf(r.route.role), status: r.status, auto: r.auto,
    startedAt: iso(r.startedAt), dueAt: iso(r.checkpoints.at(-1).dueAt), endedAt: r.endedAt && iso(r.endedAt), done: count('done', 'late'), missed: count('missed'), late: count('late'), of: r.checkpoints.length,
    checkpoints: r.checkpoints.map((c) => ({
      id: c.id, ...spot(c.asset), dueAt: iso(c.dueAt), status: c.status, doneAt: c.doneAt && iso(c.doneAt), doneBy: c.doneBy, auto: c.auto, photo: c.photo, note: c.note, ticketId: c.ticketId,
      checks: c.checks.map(({ key, text, ok }) => ({ key, text, ok })),
    })),
    simulated: true,
  }
}

export const routeView = (rounds, r) => ({
  id: r.id, name: r.name, role: r.role, team: teamOf(r.role), supervisor: r.supervisor, starts: r.starts, nextAt: iso(rounds.nextStart(r)), minutesPerCheckpoint: r.minutesPerStop,
  checkpoints: r.assets.map((a, i) => ({ id: `C${i + 1}`, ...spot(a), checks: CHECKS[a.type].map(({ key, text }) => ({ key, text })) })), assumed: true,
})
