// Store-front insights, parking validation against a bill, and comfort tickets with the air handler data.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { startApi } from '../fixtures/api.mjs'
import { makeWorld } from '../fixtures/world.mjs'
import { tenantInsights } from '../insight/tenant.mjs'
import { DAY, MIN } from '../lib/time.mjs'

const { get, post, put, ctx } = startApi()

test('insights follow the stored footfall and add up', () => {
  const w = makeWorld()
  const { from } = w.history.range()
  for (const unit of w.mall.units.filter((u) => u.status === 'operational')) {
    const r = tenantInsights(w, unit, from, w.t)
    assert.ok(r.totals.passersBy > 0 && r.totals.visitors > 0 && r.totals.visitors < r.totals.passersBy, unit.id)
    assert.ok(r.totals.captureRatePct > 0 && r.totals.captureRatePct < 70 && r.totals.dwellMin >= 1, unit.id)
    assert.ok(Math.abs(r.byDay.reduce((s, d) => s + d.visitors, 0) - r.totals.visitors) <= r.byDay.length)
    const day = (name) => r.byDay.find((d) => d.weekday === name && !d.partial).visitors
    assert.ok(day('Sunday') > day('Tuesday'), `${unit.id}: the weekend is busier`)
    assert.ok(r.byHour.length === 12 && r.modelled && r.simulated)
    assert.ok(!/sales|revenue/i.test(JSON.stringify(r)))
  }
  const [unit] = w.mall.units.filter((u) => u.status === 'operational')
  assert.deepEqual(tenantInsights(makeWorld(), unit, from, w.t), tenantInsights(w, unit, from, w.t))
  const recent = tenantInsights(w, unit, w.t - 2 * DAY, w.t)
  assert.ok(recent.previous.visitors > 0)
})

test('insights over HTTP: window checks and vacant units', async () => {
  const { body } = await get('/api/tenant/UG-012/insights')
  assert.equal(body.insights.unitId, 'UG-012')
  for (const q of ['from=2026-12-01', 'to=2027-01-01', 'from=2026-12-19T16:00&to=2026-12-19T16:10', 'unit=UG-027']) assert.equal((await get(`/api/tenant/UG-012/insights?${q}`)).status, 400, q)
  assert.equal((await get('/api/tenant/TF-KT3/insights')).status, 409)
  assert.equal((await get('/api/tenant/ZZ-1/insights')).status, 404)
})

test('parking validation needs a parked car, a large enough bill and a new bill number', async () => {
  const cars = [...ctx.w.parking.state.parked.values()].filter((v) => v.kind === 'car' && !v.whitelistId && v.exitAt > ctx.w.t + 30 * MIN)
  const [first, second, third] = cars
  const validate = (input, unit = 'UG-012') => post(`/api/tenant/${unit}/validations`, { plate: first.plate, billNo: 'B-1001', amount: 900, ...input })
  for (const bad of [{ plate: 'HELLO' }, { amount: '900' }, { amount: -1 }, { amount: 1e9 }, { billNo: '' }, { tip: 5 }]) assert.equal((await validate(bad)).status, 400, JSON.stringify(bad))
  assert.equal((await validate({ plate: 'KA 00 ZZ 0000' })).status, 404)
  const low = await validate({ amount: 499 })
  assert.deepEqual([low.status, low.body.error.details.needed], [409, 500])
  const { status, body } = await validate()
  assert.equal(status, 201)
  assert.deepEqual([body.validation.plate, body.validation.billNo, body.validation.zoneId], [first.plate, 'B-1001', first.zoneId])
  assert.equal((await validate({ billNo: 'B-1002' })).status, 409, 'the visit is already validated')
  assert.equal((await validate({ plate: second.plate, billNo: 'b-1001' })).status, 409, 'the bill was used')
  assert.equal((await validate({ plate: 'KA 00 NX 1001', billNo: 'B-7' })).status, 409, 'staff cars park free anyway')
  await put('/api/rules/tenant-validation-spend', { threshold: 200, role: 'parking-supervisor' })
  assert.equal((await validate({ plate: third.plate, billNo: 'B-1003', amount: 250 })).status, 201, 'the rule decides')

  const mine = (await get('/api/tenant/UG-012/validations')).body
  assert.deepEqual([mine.today, mine.billsToday, mine.minimumBill], [2, 1150, 200])
  assert.equal((await get('/api/tenant/UG-027/validations')).body.total, 0, 'other tenants do not see them')
  assert.equal((await get(`/api/parking/find?plate=${encodeURIComponent(first.plate)}`)).body.vehicle.validated, true)
  ctx.w.jump(first.exitAt + MIN)
  assert.ok(ctx.w.parking.state.log.some((r) => r.dir === 'out' && r.plate === first.plate && r.validated), 'the exit read knows it')
})

test('a comfort complaint carries the air handler data behind it', async () => {
  const { w } = ctx
  const complain = async (unitId) => (await post(`/api/tenant/${unitId}/tickets`, { category: 'hvac', title: 'It is too warm' })).body.ticket
  const calm = await complain('UG-012')
  assert.equal(calm.finding.cause, 'none')
  assert.ok(['tempC', 'co2', 'commandPct', 'damperPct'].every((c) => calm.evidence.some((e) => e.channel === c && e.id)))

  const zone = calm.finding.zoneId
  w.climate.zones.get(zone).ahus[0].stuckAt = 0.05
  w.jump(w.t + 15 * MIN)
  const stuck = await complain('UG-012')
  assert.equal(stuck.finding.cause, 'damper-stuck')
  assert.ok(stuck.finding.text.includes(stuck.finding.assetId))
  assert.equal((await get(`/api/tickets/${stuck.id}`)).body.ticket.evidence.length, stuck.evidence.length)
  assert.equal((await post('/api/tenant/UG-012/tickets', { category: 'plumbing', title: 'Tap drips' })).body.ticket.evidence, undefined)
})
