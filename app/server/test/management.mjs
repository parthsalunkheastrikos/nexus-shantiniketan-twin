// KPIs, the static impact table, and the assistant's new and corrected answers.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ask } from '../assistant/index.mjs'
import { startApi } from '../fixtures/api.mjs'
import { makeWorld } from '../fixtures/world.mjs'
import { kpis } from '../insight/kpi.mjs'
import { DAY, dayStart, MIN } from '../lib/time.mjs'
import { total } from '../sim/history.mjs'
import { washroomStatus } from '../sim/washrooms.mjs'

const { get, ctx } = startApi()
const w = makeWorld()

test('KPIs add up from stored history and carry their method', () => {
  const { from } = w.history.range()
  const r = kpis(w, from, w.t)
  const by = Object.fromEntries(r.kpis.map((k) => [k.key, k]))
  assert.deepEqual(Object.keys(by), ['footfall', 'parkingTurnover', 'energy', 'ticketSla', 'resolveMinutes', 'tenantSatisfaction'])
  assert.equal(by.footfall.value, Math.round(total(w.history.series('mall', 'entries', from, w.t))))
  assert.equal(by.energy.value, Math.round(total(w.history.series('mall', 'kwh', from, w.t))))
  assert.ok(by.parkingTurnover.value > 1 && by.parkingTurnover.value < 5)
  assert.ok(by.ticketSla.value > 0 && by.ticketSla.value <= 100)
  assert.ok(by.ticketSla.late > 0 && by.ticketSla.value < 100, 'the past week was not perfect')
  assert.ok(by.tenantSatisfaction.value > 70 && by.tenantSatisfaction.value < 100)
  assert.ok(by.tenantSatisfaction.parts.every((p) => p.value !== null))
  assert.ok(by.tenantSatisfaction.parts.find((p) => p.key === 'comfort').value < 100, 'the warm food court counts')
  assert.match(by.tenantSatisfaction.method, /not a survey/)
  assert.ok(r.kpis.every((k) => k.method && k.unit && ['up', 'down'].includes(k.better)))
  // The week before comes from the archive and is of the same size.
  for (const key of ['footfall', 'parkingTurnover', 'energy']) assert.ok(Math.abs(by[key].changePct) < 25, `${key} ${by[key].changePct}`)
  assert.ok(by.resolveMinutes.previous > 0)
  assert.equal(by.footfall.byDay.length, 6)
})

test('a late ticket lowers the SLA figure', () => {
  const x = makeWorld()
  const from = x.t
  const inc = x.trigger('slip-fall')
  x.jump(x.t + 90 * MIN)
  const sla = kpis(x, from, x.t).kpis.find((k) => k.key === 'ticketSla')
  assert.ok(sla.late >= 1 && sla.value < 100, `${inc.id} is late`)
})

test('KPI window is checked', async () => {
  assert.equal((await get('/api/kpis')).body.kpis.length, 6)
  for (const q of ['from=2026-11-01', 'to=2027-01-01', 'from=2026-12-19T16:20&to=2026-12-19T16:30', 'shop=1']) assert.equal((await get(`/api/kpis?${q}`)).status, 400, q)
})

test('the impact table repeats the report and never claims a measurement', async () => {
  const { body } = await get('/api/impact')
  assert.equal(body.label, 'Indicative, to be confirmed in the baseline study')
  assert.equal(body.measured, false)
  assert.deepEqual(body.levers.map((l) => [l.key, l.lowPct, l.highPct]), [['energy', 10, 20], ['maintenance', 10, 15], ['monitoring', 30, 40], ['response', 40, 60], ['footfall', 2, 5]])
  assert.equal(ctx.w.engine.active('slip-fall'), undefined)
})

test('"Which washroom should be cleaned next?" never starts with one that is being cleaned', () => {
  const x = makeWorld()
  let withCleaning = 0
  const end = dayStart(x.t) + DAY - 3 * 3600e3
  while (x.t < end) {
    x.jump(x.t + 3 * MIN)
    const status = (id) => washroomStatus(x.washrooms.rooms.get(id), x.t, x.rules)
    const { evidence, actions } = ask(x, 'Which washroom should be cleaned next?')
    const states = [...x.washrooms.rooms.keys()].map(status)
    if (!states.includes('cleaning')) continue
    withCleaning++
    if (states.every((s) => s === 'cleaning')) {
      assert.equal(evidence[0].id, undefined, 'no washroom is named when all are being cleaned')
      continue
    }
    assert.notEqual(status(evidence[0].id), 'cleaning')
    assert.equal(actions[0].id, evidence[0].id)
  }
  assert.ok(withCleaning > 5, 'the case really occurred')
})

test('S!a answers with the pattern it found, and admits when there is none', () => {
  const x = makeWorld()
  x.playStory('parking-queue')
  x.jump(x.t + 20 * MIN)
  const r = ask(x, 'Is there a repeat pattern in the parking queue?')
  assert.equal(r.intent, 'prevent')
  assert.match(r.text, /3 earlier Saturdays.*18:00.*Estimate/)
  assert.equal(r.evidence.length, 4)
  assert.match(ask(x, 'Did the slip and fall happen before? Is it a pattern?').text, /No pattern/)
  assert.match(ask(x, 'Which problems keep happening?').text, /repeat patterns: .*Parking queue at Entry 2 \(4 times\)/)
})
