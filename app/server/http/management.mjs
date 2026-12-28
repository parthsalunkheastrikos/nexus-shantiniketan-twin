// Management view: KPIs and the indicative impact table.
import { IMPACT } from '../config/impact.mjs'
import { kpis } from '../insight/kpi.mjs'
import { badRequest } from '../lib/errors.mjs'
import { DAY, iso } from '../lib/time.mjs'
import { query, time } from './validate.mjs'

/** @param {import('express').Router} api @param {import('./app.mjs').Context} ctx */
export function managementRoutes(api, ctx) {
  api.get('/kpis', (req, res) => {
    const { w } = ctx
    const q = query(req, ['from', 'to'])
    const range = w.history.range()
    const to = time(q.to, 'to', w.t)
    const from = time(q.from, 'from', Math.max(range.from, to - 7 * DAY))
    if (to > w.t) throw badRequest('The window must be in the past')
    if (from < range.from) throw badRequest(`KPIs start at ${iso(range.from)}`)
    if (to - from < 3600e3) throw badRequest('Ask for at least one hour')
    res.json(kpis(w, from, to))
  })
  api.get('/impact', (req, res) => {
    query(req, [])
    res.json(IMPACT)
  })
}
