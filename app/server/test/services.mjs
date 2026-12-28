// The assumed building services: marked as such, tied to the rest of the model, fire panels watch-only.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { startApi } from '../fixtures/api.mjs'
import { makeWorld } from '../fixtures/world.mjs'
import { DAY, dayStart, HOUR } from '../lib/time.mjs'
import { liveReadings } from '../sim/readings.mjs'

const TYPES = ['firePanel', 'fcu', 'ups', 'lightingCircuit', 'tank', 'stp', 'barrier']
const w = makeWorld()
const { get, call } = startApi()

test('every new type exists, is marked assumed and has a state', () => {
  const live = liveReadings(w)
  for (const type of TYPES) {
    const list = w.assets.filter((a) => a.type === type)
    assert.ok(list.length > 0, type)
    for (const a of list) {
      assert.equal(a.meta.assumed, true, a.id)
      assert.equal(typeof live[a.id].status, 'string', a.id)
      assert.ok(!Object.values(live[a.id]).some((v) => Number.isNaN(v)), a.id)
    }
  }
})

test('fire panels are monitor only: no request can change one', async () => {
  const panel = w.assets.find((a) => a.type === 'firePanel')
  assert.equal(panel.meta.monitorOnly, true)
  assert.equal((await get(`/api/assets/${panel.id}`)).body.readings.monitorOnly, true)
  for (const method of ['POST', 'PUT', 'DELETE']) assert.equal((await call(method, `/api/assets/${panel.id}`, {})).status, 404)
})

test('the lighting circuits add up to the lighting meter', () => {
  const sum = w.services.state.circuits.reduce((s, c) => s + c.kw, 0)
  assert.ok(Math.abs(sum - w.energy.state.systems.get('lighting').kw) < 0.01)
})

test('tanks and sewage follow the visitors and stay in range', () => {
  const today = dayStart(w.t)
  const at = (id, channel, hour) => w.history.series(id, channel, today - DAY + hour * HOUR, today - DAY + (hour + 1) * HOUR).at(-1).v
  assert.ok(at('STP-1', 'flowKlh', 19) > 4 * at('STP-1', 'flowKlh', 6))
  for (const a of w.assets.filter((x) => x.type === 'tank')) {
    const levels = w.history.series(a.id, 'levelPct').map((x) => x.v)
    assert.ok(levels.every((v) => v > 25 && v <= 100), a.id)
    if (a.id !== 'TANK-FIRE') assert.ok(Math.max(...levels) - Math.min(...levels) > 5, `${a.id} moves`)
  }
})

test('fan coils and lights go down at night', () => {
  const night = makeWorld()
  night.jump(dayStart(night.t) + DAY + 3 * HOUR)
  const live = liveReadings(night)
  assert.ok(w.assets.filter((a) => a.type === 'fcu').every((a) => live[a.id].status === 'off' && live[a.id].fanPct === 0))
  assert.ok(w.assets.filter((a) => a.type === 'lightingCircuit').every((a) => live[a.id].status === 'night' && live[a.id].levelPct === 12))
})
