import assert from 'node:assert/strict'
import { test } from 'node:test'
import { doStep, makeWorld, openStep } from '../fixtures/world.mjs'
import { MIN } from '../lib/time.mjs'

const set = (w, id) => w.power.state.sets.find((s) => s.id === id)

test('power failure: one set takes the load, shedding lowers it, the second set shares it, the grid returns', () => {
  const w = makeWorld()
  const full = w.energy.state.totalKw
  const inc = w.trigger('power-failure')
  assert.equal(inc.status, 'open')
  assert.equal(w.power.state.source, 'dg')
  assert.equal(set(w, 'DG-1').status, 'running')
  assert.equal(set(w, 'DG-2').status, 'failed')
  doStep(w, inc)
  doStep(w, inc) // approve shedding
  w.jump(w.t + 10 * MIN)
  assert.ok(w.energy.state.totalKw < full * 0.95, 'shedding lowers the load')
  doStep(w, inc)
  w.jump(w.t + MIN)
  assert.equal(set(w, 'DG-2').status, 'running')
  assert.ok(set(w, 'DG-1').fuelL < 2000 * 0.82, 'diesel is used')
  while (openStep(inc)) doStep(w, inc)
  w.jump(w.t + 10 * MIN)
  assert.equal(inc.status, 'closed')
  assert.equal(w.power.state.source, 'grid')
  assert.equal(w.energy.state.shed, false)
  assert.equal(set(w, 'DG-1').status, 'standby')
})

test('dimming a floor lowers its lighting and is logged', () => {
  const w = makeWorld()
  const level = [...w.energy.state.levels.keys()][0]
  const lit = () => w.services.state.circuits.filter((c) => w.climate.zones.get(c.zone).level === level).reduce((s, c) => s + c.kw, 0)
  w.jump(w.t + MIN)
  const before = lit()
  w.power.dim(w.t, level, 60, 'facility-manager')
  w.jump(w.t + MIN)
  assert.ok(lit() < before * 0.7)
  assert.match(w.power.state.log.at(-1).text, /60%/)
})
