// The live thresholds. Every subsystem asks `rules.value(id)` each step, so a change acts at once.
import { RULES } from '../config/rules.mjs'
import { badRequest, conflict, forbidden, notFound } from '../lib/errors.mjs'
import { iso } from '../lib/time.mjs'
import { mayActAs, roleName } from '../ops/roles.mjs'

/** @param {() => number} now simulated time, epoch ms */
export function createRules(now) {
  const items = new Map(RULES.map((def) => [def.id, { def, threshold: def.threshold, log: [] }]))

  function get(id) {
    const rule = items.get(id)
    if (!rule) throw notFound(`No rule ${id}`)
    return rule
  }
  function change(rule, threshold, role, note) {
    if (!mayActAs(role, rule.def.owner)) throw forbidden(`${rule.def.name} belongs to ${roleName(rule.def.owner)}, not ${roleName(role)}`)
    rule.log.push({ at: now(), role, from: rule.threshold, to: threshold, note: note ?? null })
    rule.threshold = threshold
  }

  return {
    items, get,
    value: (id) => get(id).threshold,
    /** @param {string} id @param {number} threshold @param {string} role @param {string} [note] */
    set(id, threshold, role, note) {
      const rule = get(id)
      const { min, max, step, unit } = rule.def
      if (typeof threshold !== 'number' || !Number.isFinite(threshold) || threshold < min || threshold > max) throw badRequest(`threshold must be a number from ${min} to ${max} (${unit})`, { min, max, step })
      const steps = (threshold - min) / step
      if (Math.abs(steps - Math.round(steps)) > 1e-6) throw badRequest(`threshold must move in steps of ${step} from ${min}`, { min, max, step })
      if (threshold === rule.threshold) throw conflict(`${rule.def.name} is already ${threshold}`)
      change(rule, threshold, role, note)
      return rule
    },
    /** Back to the defaults: one rule, or all of them (mall manager only). */
    reset(role, id) {
      if (!id && role !== 'mall-manager') throw forbidden('Only the mall manager can reset all rules')
      const list = id ? [get(id)] : [...items.values()]
      for (const rule of list) if (rule.threshold !== rule.def.threshold) change(rule, rule.def.threshold, role, 'Reset to default')
      return list
    },
  }
}

export function ruleView({ def, threshold, log }) {
  const changes = log.map((c) => ({ ...c, at: iso(c.at) })).reverse()
  return {
    id: def.id, name: def.name, category: def.category, module: def.module, owner: def.owner, scenarioId: def.scenarioId, logic: def.logic(threshold),
    threshold, unit: def.unit, default: def.threshold, min: def.min, max: def.max, step: def.step, isDefault: threshold === def.threshold,
    lastChanged: changes[0] ?? null, changes, assumed: true,
  }
}
