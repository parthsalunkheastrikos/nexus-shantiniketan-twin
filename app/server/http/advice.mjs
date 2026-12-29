// The "What to do" list and its Approve button.
import { advise, approve, adviceView } from '../insight/advice.mjs'
import { STAFF_IDS } from '../ops/roles.mjs'
import { body, oneOf, query } from './validate.mjs'

/** @param {import('express').Router} api @param {import('./app.mjs').Context} ctx */
export function adviceRoutes(api, ctx) {
  api.get('/advice', (req, res) => {
    query(req, [])
    res.json({ advice: advise(ctx.w).map(adviceView), note: 'Worked out from stored readings by rules you can change. Effects are estimates.', simulated: true })
  })
  api.post('/advice/:id/approve', (req, res) => {
    const role = oneOf(body(req, ['role']).role, 'role', STAFF_IDS)
    const card = approve(ctx.w, req.params.id, role)
    ctx.stream.publish()
    res.status(201).json({ advice: adviceView(card) })
  })
}
