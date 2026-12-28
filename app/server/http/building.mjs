// Building operations in one read: power, lighting, air, water, lifts and fire. One control: common lighting.
import { ApiError } from '../lib/errors.mjs'
import { iso } from '../lib/time.mjs'
import { mayActAs, roleName } from '../ops/roles.mjs'
import { dgReading } from '../sim/power.mjs'
import { liveReadings } from '../sim/readings.mjs'
import { int, oneOf, query } from './validate.mjs'

const OF = { chiller: 'chillers', coolingTower: 'towers', pump: 'pumps', ahu: 'ahus', fcu: 'fcus', tank: 'tanks', stp: 'stp', lift: 'lifts', escalator: 'escalators', firePanel: 'firePanels', ups: 'ups' }

function view(w) {
  const readings = liveReadings(w)
  const plant = Object.fromEntries(Object.values(OF).map((k) => [k, []]))
  for (const a of w.assets) if (OF[a.type]) plant[OF[a.type]].push({ id: a.id, label: a.label, ...readings[a.id] })
  const lighting = [...w.energy.state.levels.keys()].map((level) => {
    const circuits = w.services.state.circuits.filter((c) => w.climate.zones.get(c.zone).level === level)
    return {
      level, set: Math.round((w.energy.state.dim.get(level) ?? 1) * 100),
      levelPct: Math.round((100 * circuits.reduce((s, c) => s + c.level, 0)) / Math.max(1, circuits.length)),
      kw: Math.round(circuits.reduce((s, c) => s + c.kw, 0)), circuits: circuits.length,
    }
  })
  const p = w.power.state
  return {
    power: { source: p.source, grid: p.grid, loadKw: Math.round(w.energy.state.totalKw), shed: w.energy.state.shed, generators: p.sets.map((s) => ({ id: s.id, ...dgReading(s) })) },
    lighting, ...plant,
    log: p.log.slice(-8).reverse().map((l) => ({ at: iso(l.at), by: roleName(l.role), text: l.text })),
    assumed: true, simulated: true,
  }
}

/** @param {import('express').Router} api @param {import('./app.mjs').Context} ctx */
export function buildingRoutes(api, ctx) {
  api.get('/building', (req, res) => {
    query(req, [])
    res.json(view(ctx.w))
  })
  // The UI asks a person to confirm before it sends this. The role check is a demo of the workflow, not authentication.
  api.post('/lighting', (req, res) => {
    const { w } = ctx
    const body = req.body ?? {}
    const level = oneOf(body.level, 'level', ['all', ...w.energy.state.levels.keys()])
    const percent = int(body.percent, 'percent', 40, 100)
    if (!mayActAs(body.role, 'facility-manager')) throw new ApiError(403, 'forbidden_role', 'Only the facility manager or mall manager may change lighting')
    w.power.dim(w.t, level, percent, body.role)
    res.json(view(w))
  })
}
