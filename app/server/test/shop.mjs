// "For your shop": only the shop's own figures, peers only as an average of three or more.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { startApi } from '../fixtures/api.mjs'
import { makeWorld } from '../fixtures/world.mjs'
import { approveShop, finishShop, shopAdvice } from '../insight/shop.mjs'
import { DAY, MIN } from '../lib/time.mjs'

const { get, post } = startApi()
const trading = (w) => w.mall.units.filter((u) => u.status === 'operational')

test('a shop gets its own figures, a week of staffing hours and cards with their readings', () => {
  const w = makeWorld()
  for (const unit of trading(w)) {
    const s = shopAdvice(w, unit)
    assert.equal(s.week.length, 7, unit.id)
    assert.ok(s.week.every((d) => d.busiestHour >= 10 && d.busiestHour < 22 && d.visitors >= 0))
    assert.ok(Number.isFinite(s.compare.youPct) && Number.isFinite(s.compare.mallPct))
    assert.ok(s.cards.some((c) => c.id === 'staff') && s.cards.some((c) => c.id === 'offer'), unit.id)
    assert.ok(s.cards.every((c) => c.title && c.who && c.effect.startsWith('Estimate:') && c.readings.length && c.dueAt > w.t))
    assert.ok(!/NaN|undefined|Infinity/.test(JSON.stringify(s)), unit.id)
  }
})

test('no other shop can be picked out: peers are an average of three or more, without names', () => {
  const w = makeWorld()
  for (const unit of trading(w)) {
    const s = shopAdvice(w, unit)
    const peers = trading(w).filter((u) => u.id !== unit.id && u.category === unit.category && u.kiosk === unit.kiosk)
    if (peers.length < 3) assert.equal(s.compare.category, null, unit.id)
    else assert.equal(s.compare.category.stores, peers.length)
    const text = JSON.stringify(s)
    for (const other of trading(w)) if (other.name !== unit.name && other.name.length > 4) assert.ok(!text.includes(other.name), `${unit.id} sees ${other.name}`)
  }
})

test('approving puts a task on the shop list, and after it the card says what happened', () => {
  const w = makeWorld()
  const [unit] = trading(w)
  const card = shopAdvice(w, unit).cards.find((c) => c.id === 'staff')
  assert.throws(() => finishShop(w, unit, 'staff'), /not approved/)
  assert.equal(approveShop(w, unit, 'staff').status, 'approved')
  assert.throws(() => approveShop(w, unit, 'staff'), /already approved/)
  assert.equal(finishShop(w, unit, 'staff').outcome.worked, null, 'too early')
  w.jump(card.dueAt + 90 * MIN)
  const after = shopAdvice(w, unit).cards.find((c) => c.id === 'staff')
  assert.equal(after.status, 'done')
  assert.match(after.outcome.text, /came in/)
  const other = trading(w)[1]
  assert.equal(shopAdvice(w, other).cards.find((c) => c.id === 'staff').status, 'proposed')
})

test('a stuck damper warns the shop, and approving raises the request', () => {
  const w = makeWorld()
  const unit = w.unitById.get('UG-012')
  const zone = shopAdvice(w, unit).zoneId
  w.climate.zones.get(zone).ahus[0].stuckAt = 0.05
  w.jump(w.t + 15 * MIN)
  const card = shopAdvice(w, unit).cards.find((c) => c.id === 'comfort')
  assert.ok(card)
  const approved = approveShop(w, unit, 'comfort')
  const ticket = w.tickets.get(approved.ticketId)
  assert.deepEqual([ticket.unitId, ticket.category], ['UG-012', 'hvac'])
  w.tickets.act(ticket.id, { action: 'complete', role: ticket.role })
  w.jump(w.t + DAY)
  assert.equal(shopAdvice(w, unit).cards.find((c) => c.id === 'comfort').status, 'done')
})

test('requests and parking validation are counted', () => {
  const w = makeWorld()
  const unit = trading(w).find((u) => [...w.tickets.items.values()].some((t) => t.unitId === u.id))
  const { requests, validation } = shopAdvice(w, unit)
  assert.equal(requests.onTime + requests.late + requests.open, requests.total)
  assert.ok(requests.total > 0)
  assert.equal(validation.week, 0)
})

test('over HTTP: one shop, approve, done, vacant units refused', async () => {
  const { status, body } = await get('/api/tenant/UG-012/advice')
  assert.equal(status, 200)
  assert.equal(body.shop.unitId, 'UG-012')
  assert.match(body.shop.cards[0].dueAt, /\+05:30$/)
  assert.equal((await post('/api/tenant/UG-012/advice/offer/approve')).status, 201)
  assert.equal((await post('/api/tenant/UG-012/advice/offer/done')).status, 200)
  assert.equal((await post('/api/tenant/UG-012/advice/nope/approve')).status, 404)
  assert.equal((await get('/api/tenant/UG-027/advice')).body.shop.cards.find((c) => c.id === 'offer').status, 'proposed')
  assert.equal((await get('/api/tenant/TF-KT3/advice')).status, 409)
  assert.equal((await get('/api/tenant/UG-012/advice?unit=UG-027')).status, 400)
})

test('a week after the facility team is done, the comfort warning can come back', () => {
  const w = makeWorld()
  const unit = w.unitById.get('UG-012')
  const ahu = () => w.climate.zones.get(shopAdvice(w, unit).zoneId).ahus[0]
  ahu().stuckAt = 0.05
  w.jump(w.t + 15 * MIN)
  const { ticketId } = approveShop(w, unit, 'comfort')
  w.tickets.act(ticketId, { action: 'complete', role: w.tickets.get(ticketId).role })
  w.jump(w.t + 7 * DAY)
  w.jump(Date.parse('2026-12-27T15:00:00+05:30'))
  assert.equal(shopAdvice(w, unit).cards.find((c) => c.id === 'comfort').status, 'proposed')
})
