// Runs incidents. A scenario only disturbs the simulation; the incident is raised when the simulated
// state crosses its detection rule, and it closes when the state is back to normal.
import { LOOP, moduleOf } from '../config/modules.mjs'
import { comparison } from '../insight/compare.mjs'
import { findPattern } from '../insight/pattern.mjs'
import { conflict, forbidden, notFound } from '../lib/errors.mjs'
import { clockText, dayText, hourOf, iso, MIN, nextAt } from '../lib/time.mjs'
import { mayActAs, roleName } from '../ops/roles.mjs'
import { CROWD } from './crowd.mjs'
import { FLOW } from './flow.mjs'
import { PARKING_QUEUE } from './parking.mjs'
import { POWER } from './power.mjs'
import { SECURITY } from './security.mjs'
import { SERVICES } from './services.mjs'

/**
 * @typedef {{ system: string, label: string, value: number|string, unit?: string, id?: string, channel?: string }} Evidence
 * @typedef {{ title: string, role: string, kind: 'task'|'approval', effect?: (w: object, ctx: object, note?: string) => void, rejectEnds?: boolean }} StepDef
 * @typedef {{ id: string, title: string, useCase: string, severity: 'critical'|'high'|'medium'|'low', category: string,
 *   hours: [number, number], bestHour: number, maxLeadMin: number, sla: { ackMin: number, resolveMin: number }, many?: boolean,
 *   summary: string, start: (w: object, ctx: object) => void,
 *   rule: string, measure?: (w: object, ctx: object) => number, watch?: (w: object, ctx: object) => void,
 *   story?: { startAt: (t: number) => number, stepMinutes: number[] },
 *   prevent: { cause: (w: object, ctx: object) => object, driver?: (w: object, ctx: object) => object, advise: (facts: object) => { action: string, effect: string, role: string } },
 *   place: (w: object, ctx: object) => object, cameras?: (w: object, ctx: object) => string[],
 *   what: (w: object, ctx: object) => string, how: (w: object, ctx: object) => string, tackle: string,
 *   evidence: (w: object, ctx: object) => Evidence[], event?: { type: string, note: string, confidence: number },
 *   steps: StepDef[], onReject?: (w: object, ctx: object, note?: string) => void,
 *   recovered: (w: object, ctx: object) => boolean, onClose?: (w: object, ctx: object) => void }} Scenario
 * The incident is raised when `measure` reaches the threshold of `rule` (at once when there is no measure).
 */

/** @type {Scenario[]} */
export const SCENARIOS = [...SECURITY, ...SERVICES, PARKING_QUEUE, ...FLOW, ...CROWD, ...POWER]
const PRIORITY = { critical: 'P1', high: 'P1', medium: 'P2', low: 'P3' }
const DONE = new Set(['closed', 'rejected'])

const inHours = (t, [from, to]) => (from < to ? hourOf(t) >= from && hourOf(t) < to : hourOf(t) >= from || hourOf(t) < to)

/** @param {object} world @param {{ prefix?: string }} [options] */
export function createEngine(world, { prefix = 'INC-' } = {}) {
  const incidents = new Map()
  const changed = new Set()
  let serial = 0

  const active = (scenarioId) => [...incidents.values()].find((i) => i.def.id === scenarioId && !DONE.has(i.status))
  const log = (inc, actor, text) => {
    inc.timeline.push({ at: world.t, actor, text })
    changed.add(inc.id)
  }

  function start(def, params = {}) {
    const id = `${prefix}${String(++serial).padStart(4, '0')}`
    const inc = {
      id, def, ctx: { ...params, incidentId: id, since: world.t, beats: [] }, status: 'developing', startedAt: world.t, detectedAt: null, acknowledgedAt: null, closedAt: null,
      steps: def.steps.map((s, i) => ({ id: `S${i + 1}`, title: s.title, role: s.role, kind: s.kind, status: 'pending', doneAt: null, doneBy: null, note: null, auto: false })),
      rule: null, peak: null, cause: null, driver: null, prevent: null, autoplay: false,
      evidence: [], timeline: [], cameraIds: [], what: null, how: null, location: null, ticketId: null, slaBreached: false,
    }
    def.start(world, inc.ctx)
    incidents.set(id, inc)
    changed.add(id)
    return inc
  }

  function raise(inc) {
    const { def, ctx } = inc
    inc.status = 'open'
    inc.detectedAt = world.t
    inc.location = def.place(world, ctx)
    inc.what = def.what(world, ctx)
    inc.how = def.how(world, ctx)
    inc.evidence = def.evidence(world, ctx).map((e) => ({ ...e, module: moduleOf(e.system), at: world.t, phase: 'detected' }))
    const { def: rule, threshold } = world.rules.get(def.rule)
    inc.rule = { id: rule.id, name: rule.name, module: rule.module, logic: rule.logic(threshold), threshold, unit: rule.unit, value: def.measure ? Math.round(def.measure(world, ctx) * 10) / 10 : null }
    inc.cause = def.prevent.cause(world, ctx)
    inc.driver = def.prevent.driver?.(world, ctx) ?? null
    inc.cameraIds = def.cameras?.(world, ctx) ?? world.vision.watching(inc.location.level, inc.location.at, 4)
    if (def.event) world.vision.log(world.t, def.event.type, inc.cameraIds[0], def.event.note, def.event.confidence, inc.id)
    inc.ticketId = world.tickets.create({
      kind: 'incident', title: def.title, priority: PRIORITY[def.severity], role: def.steps[0].role, location: inc.location,
      incidentId: inc.id, slaMin: def.sla.resolveMin,
    }).id
    for (const b of ctx.beats) inc.timeline.push({ at: b.at, actor: 'system', text: b.text })
    log(inc, 'system', `Detected: ${inc.what}`)
    inc.prevent = findPattern(world, inc)
  }

  function syncTicket(inc) {
    const ticket = world.tickets.get(inc.ticketId)
    const step = inc.steps.find((s) => s.status === 'pending')
    ticket.status = DONE.has(inc.status) ? 'closed' : inc.status === 'open' ? 'open' : 'in-progress'
    ticket.closedAt = DONE.has(inc.status) ? world.t : null
    if (step) ticket.role = step.role
    world.tickets.note(ticket, 'system', inc.timeline.at(-1).text)
  }

  function finish(inc, status, text) {
    inc.status = status
    inc.closedAt = world.t
    inc.def.onClose?.(world, inc.ctx)
    inc.prevent = findPattern(world, inc)
    log(inc, 'system', text)
    syncTicket(inc)
  }

  function acknowledge(inc, role) {
    inc.acknowledgedAt = world.t
    inc.status = 'in-progress'
    log(inc, roleName(role), 'Acknowledged')
  }

  function decide(inc, index, action, role, note) {
    const step = inc.steps[index]
    const def = inc.def.steps[index]
    if (action === 'reject') {
      inc.autoplay = false
      log(inc, roleName(role), `Rejected: ${step.title}${note ? ` (${note})` : ''}`)
      if (def.rejectEnds) {
        Object.assign(step, { status: 'rejected', doneAt: world.t, doneBy: role, note: note ?? null })
        for (const s of inc.steps) if (s.status === 'pending') s.status = 'skipped'
        inc.def.onReject?.(world, inc.ctx, note)
        finish(inc, 'rejected', 'Closed after rejection')
      } else {
        // Back to the previous task, which has to be done again before the next approval.
        Object.assign(inc.steps[index - 1], { status: 'pending', doneAt: null, doneBy: null, note: note ?? null, auto: false })
      }
      return
    }
    def.effect?.(world, inc.ctx, note)
    Object.assign(step, { status: action === 'approve' ? 'approved' : 'done', doneAt: world.t, doneBy: role, note: note ?? null })
    log(inc, roleName(role), `${action === 'approve' ? 'Approved' : 'Done'}: ${step.title}`)
    if (inc.steps.every((s) => s.status !== 'pending')) {
      inc.status = 'recovering'
      log(inc, 'system', 'All steps done. Waiting for readings to return to normal')
    }
  }

  function get(id) {
    const inc = incidents.get(id)
    if (!inc) throw notFound(`No incident ${id}`)
    return inc
  }

  /** @param {string} id @param {{ action: 'acknowledge'|'approve'|'reject'|'assign'|'complete', role: string, stepId?: string, assignee?: string, note?: string }} input */
  function act(id, { action, role, stepId, assignee, note }) {
    const inc = get(id)
    if (inc.status === 'developing') throw conflict(`${id} has not been detected yet`)
    if (DONE.has(inc.status) || inc.status === 'recovering') throw conflict(`${id} is ${inc.status}: no action is open`)
    if (action === 'acknowledge') {
      if (inc.acknowledgedAt) throw conflict(`${id} is already acknowledged`)
      acknowledge(inc, role)
    } else {
      const index = inc.steps.findIndex((s) => s.status === 'pending')
      const step = inc.steps[index]
      if (stepId && stepId !== step.id) throw conflict(`The open step is ${step.id}, not ${stepId}`, { openStep: step.id })
      if (action === 'assign') {
        if (step.kind === 'approval') throw conflict(`${step.id} is an approval and cannot be reassigned`)
        if (!inc.acknowledgedAt) acknowledge(inc, role)
        step.role = assignee
        log(inc, roleName(role), `Assigned ${step.id} to ${roleName(assignee)}`)
      } else {
        if ((step.kind === 'approval') !== (action !== 'complete')) throw conflict(`${step.id} needs ${step.kind === 'approval' ? 'approve or reject' : 'complete'}`)
        if (!mayActAs(role, step.role)) throw forbidden(`${step.id} belongs to ${roleName(step.role)}, not ${roleName(role)}`)
        if (!inc.acknowledgedAt) acknowledge(inc, role)
        decide(inc, index, action, role, note)
      }
    }
    if (!DONE.has(inc.status)) syncTicket(inc)
    return inc
  }

  return {
    incidents, changed, get, act, active,
    /** After a change of the pattern rule. */
    refreshPatterns() {
      for (const inc of incidents.values()) {
        if (!inc.detectedAt) continue
        inc.prevent = findPattern(world, inc)
        changed.add(inc.id)
      }
    },
    begin: (scenarioId, params) => start(SCENARIOS.find((s) => s.id === scenarioId), params),
    /** Why a scenario cannot start now, or null. */
    blocked(def) {
      if (!def.many && active(def.id)) return { reason: `${active(def.id).id} is still running`, availableAt: null }
      if (inHours(world.t, def.hours)) return null
      return { reason: `Only plausible between ${def.hours.map(clock).join(' and ')}`, availableAt: nextAt(world.t, def.bestHour) }
    },
    step() {
      for (const inc of incidents.values()) {
        if (DONE.has(inc.status)) continue
        const { measure, rule, watch } = inc.def
        const value = measure?.(world, inc.ctx)
        if (measure) inc.peak = Math.max(inc.peak ?? 0, value)
        watch?.(world, inc.ctx)
        if (inc.status === 'developing') {
          if (!measure || value >= world.rules.value(rule)) raise(inc)
          continue
        }
        if (!inc.slaBreached && world.t > inc.detectedAt + inc.def.sla.resolveMin * MIN) {
          inc.slaBreached = true
          log(inc, 'system', 'SLA breached: escalated to Mall manager')
        }
        if (inc.status === 'recovering' && inc.def.recovered(world, inc.ctx)) {
          inc.evidence.push(...inc.def.evidence(world, inc.ctx).map((e) => ({ ...e, module: moduleOf(e.system), at: world.t, phase: 'recovered' })))
          finish(inc, 'closed', 'Readings are back to normal. Incident closed')
        }
      }
    },
  }
}

const clock = (h) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`

export function incidentView(inc) {
  const { def } = inc
  const at = (ms) => ms && iso(ms)
  return {
    id: inc.id, scenarioId: def.id, title: def.title, useCase: def.useCase, category: def.category, severity: def.severity, status: inc.status,
    what: inc.what, when: at(inc.detectedAt), how: inc.how, tackle: def.tackle, startedAt: at(inc.startedAt), closedAt: at(inc.closedAt),
    location: inc.location, cameraIds: inc.cameraIds, ticketId: inc.ticketId,
    openStepId: DONE.has(inc.status) ? null : inc.steps.find((s) => s.status === 'pending')?.id ?? null,
    steps: inc.steps.map((s) => ({ ...s, doneAt: at(s.doneAt), module: 'BPM' })),
    evidence: inc.evidence.map((e) => ({ ...e, at: at(e.at) })),
    sla: {
      ackDueAt: inc.detectedAt && iso(inc.detectedAt + def.sla.ackMin * MIN), resolveDueAt: inc.detectedAt && iso(inc.detectedAt + def.sla.resolveMin * MIN),
      acknowledgedAt: at(inc.acknowledgedAt), breached: inc.slaBreached,
    },
    timeline: inc.timeline.map((l) => ({ ...l, at: iso(l.at) })), simulated: true,
    beats: beats(inc), rule: inc.rule, prevent: inc.prevent, loop: loop(inc), comparison: comparison(inc), autoplay: inc.autoplay, archived: false,
  }
}

/** The exact moments of the incident, also while it is still developing. */
function beats(inc) {
  const own = inc.ctx.beats.map((b) => ({ ...b }))
  if (inc.detectedAt) own.push({ at: inc.detectedAt, key: 'detected', text: 'Alert raised' })
  if (inc.closedAt) own.push({ at: inc.closedAt, key: 'closed', text: inc.status === 'closed' ? 'Ticket closed' : 'Ended after a rejection' })
  return own.sort((a, b) => a.at - b.at).map((b) => ({ ...b, at: iso(b.at), clock: clockText(b.at) }))
}

/** WHAT, WHEN, HOW, TACKLE, PREVENT. Null while the incident is developing. */
function loop(inc) {
  if (!inc.detectedAt) return null
  const done = inc.steps.filter((s) => s.status === 'done' || s.status === 'approved').length
  const text = {
    what: inc.what, when: `Started ${clockText(inc.startedAt)}, detected ${clockText(inc.detectedAt)}${inc.closedAt ? `, closed ${clockText(inc.closedAt)}` : ''} on ${dayText(inc.detectedAt)}.`,
    how: inc.how, tackle: `${inc.def.tackle} ${done} of ${inc.steps.length} steps done.`, prevent: inc.prevent.advice ? `${inc.prevent.text} ${inc.prevent.advice.action}` : inc.prevent.text,
  }
  return LOOP.map((s) => ({ ...s, text: text[s.key] }))
}
