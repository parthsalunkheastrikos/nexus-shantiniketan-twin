// Glass Box: read every rule, change a threshold, go back to the defaults.
import { RULES } from '../config/rules.mjs'
import { STAFF_IDS } from '../ops/roles.mjs'
import { ruleView } from '../sim/rules.mjs'
import { body, oneOf, query, text } from './validate.mjs'

const CATEGORIES = [...new Set(RULES.map((r) => r.category))]

/** @param {import('express').Router} api @param {import('./app.mjs').Context} ctx */
export function rulesRoutes(api, ctx) {
  /** The next simulation step reads the new value; patterns are stored on incidents, so they are worked out again. */
  const applied = () => {
    ctx.w.engine.refreshPatterns()
    ctx.stream.publish()
  }
  api.get('/rules', (req, res) => {
    const q = query(req, ['category', 'scenarioId'])
    const category = oneOf(q.category, 'category', CATEGORIES, { optional: true })
    const list = [...ctx.w.rules.items.values()].filter(({ def }) => (!category || def.category === category) && (!q.scenarioId || def.scenarioId === q.scenarioId))
    res.json({ rules: list.map(ruleView), note: 'Every threshold the simulation acts on. The defaults are assumed and to be agreed with Nexus.' })
  })
  api.get('/rules/:id', (req, res) => res.json({ rule: ruleView(ctx.w.rules.get(req.params.id)) }))
  api.put('/rules/:id', (req, res) => {
    ctx.w.rules.get(req.params.id)
    const b = body(req, ['threshold', 'role', 'note'])
    const rule = ctx.w.rules.set(req.params.id, b.threshold, oneOf(b.role, 'role', STAFF_IDS), text(b.note, 'note', { max: 200, optional: true }))
    applied()
    res.json({ rule: ruleView(rule) })
  })
  api.post('/rules/reset', (req, res) => {
    const b = body(req, ['role', 'id'])
    const rules = ctx.w.rules.reset(oneOf(b.role, 'role', STAFF_IDS), text(b.id, 'id', { max: 40, optional: true }))
    applied()
    res.json({ rules: rules.map(ruleView) })
  })
}
