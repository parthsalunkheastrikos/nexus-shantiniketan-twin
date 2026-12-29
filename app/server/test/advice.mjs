// Advice cards come from stored readings, can be approved into a task, and say later whether it worked.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ask } from '../assistant/index.mjs'
import { report } from '../assistant/reports.mjs'
import { startApi } from '../fixtures/api.mjs'
import { makeWorld } from '../fixtures/world.mjs'
import { advise, approve } from '../insight/advice.mjs'
import { DAY, HOUR } from '../lib/time.mjs'

const { get, post } = startApi()

const ORDER = ['security', 'lighting', 'power', 'dg']

test('cards carry what, why, effect, who and by when, security first', () => {
  const w = makeWorld()
  const cards = advise(w)
  assert.ok(cards.length >= 3, String(cards.length))
  for (const c of cards) {
    assert.ok(c.title && c.who && c.effect.startsWith('Estimate:'), c.id)
    assert.ok(c.readings.length && c.dueAt > w.t && c.rule, c.id)
    assert.ok(!/NaN|undefined|Infinity/.test(JSON.stringify(c)), c.id)
    assert.equal(c.status, 'proposed')
  }
  assert.equal(new Set(cards.map((c) => c.id)).size, cards.length)
  const rank = cards.map((c) => (ORDER.includes(c.area) ? ORDER.indexOf(c.area) : ORDER.length))
  assert.deepEqual(rank, [...rank].sort((a, b) => a - b))
  assert.equal(cards[0].area, 'security')
  assert.deepEqual(advise(makeWorld()), cards, 'same data, same advice')
})

test('no card when the data does not support one: a rule decides', () => {
  const w = makeWorld()
  assert.ok(advise(w).some((c) => c.id.startsWith('dg-fuel:')))
  w.rules.set('advice-dg-fuel', 50, 'facility-manager')
  assert.ok(!advise(w).some((c) => c.id.startsWith('dg-fuel:')))
})

test('approving makes one task, completing it applies the change and the card says whether it worked', () => {
  const w = makeWorld()
  const card = advise(w).find((c) => c.id.startsWith('dg-fuel:'))
  assert.throws(() => approve(w, card.id, 'guard'), /belongs to/)
  const approved = approve(w, card.id, 'facility-manager')
  assert.equal(approved.status, 'approved')
  assert.equal(w.tickets.get(approved.ticketId).role, card.role)
  assert.equal(w.tickets.get(approved.ticketId).dueAt, card.dueAt)
  assert.throws(() => approve(w, card.id, 'facility-manager'), /already approved/)
  assert.throws(() => approve(w, 'nothing:here', 'mall-manager'), /No advice/)
  w.tickets.act(approved.ticketId, { action: 'complete', role: card.role })
  const done = advise(w).find((c) => c.id === card.id)
  assert.equal(done.status, 'done')
  assert.equal(done.outcome.worked, true)
  assert.match(done.outcome.text, /100%/)
})

test('lighting advice dims only the quiet hours and is checked against the floor meter', () => {
  const w = makeWorld()
  w.rules.set('advice-quiet-load', 60, 'facility-manager')
  const card = advise(w).find((c) => c.area === 'lighting')
  assert.ok(card, 'a quiet floor')
  const { ticketId } = approve(w, card.id, 'mall-manager')
  w.tickets.act(ticketId, { action: 'complete', role: 'mall-manager' })
  assert.equal(advise(w).find((c) => c.id === card.id).outcome.worked, null, 'too early')
  w.jump(w.t + 2 * DAY)
  const later = advise(w).find((c) => c.id === card.id)
  assert.equal(later.outcome.worked, true, later.outcome.text)
})

test('S!a answers the questions it used to refuse', () => {
  const w = makeWorld()
  for (const q of ['What should I focus on today?', 'What should we do before this weekend?', 'Which store needs attention?', 'Has any car been parked for more than 4 hours?',
    'Which tenants are losing visitors?', 'How can we increase footfall?', 'How can we save energy?']) {
    const r = ask(w, q)
    assert.equal(r.answered, true, `${q} -> ${r.text}`)
    assert.notEqual(r.intent, 'fallback', q)
    assert.ok(r.evidence.length, q)
    assert.ok(!/NaN|undefined|Infinity/.test(r.text), r.text)
  }
})

test('the parking answer counts visitor cars past the limit, not staff cars', () => {
  const w = makeWorld()
  const long = [...w.parking.state.parked.values()].filter((v) => !v.whitelistId && !v.passId && w.t - v.enteredAt >= 4 * HOUR)
  assert.ok(long.length)
  assert.ok(ask(w, 'Has any car been parked for more than 4 hours?').text.startsWith(`${long.length} `))
})

test('reports carry recommendations', () => {
  const w = makeWorld()
  for (const kind of ['daily', 'weekly']) {
    const r = report(w, kind)
    assert.ok(r.sections.find((s) => s.title === 'Recommendations').text.includes(advise(w)[0].title))
  }
})

test('advice over HTTP: list and approve', async () => {
  const { body } = await get('/api/advice')
  const card = body.advice.find((c) => c.id.startsWith('dg-fuel:'))
  assert.match(card.dueAt, /\+05:30$/)
  assert.equal((await post(`/api/advice/${encodeURIComponent(card.id)}/approve`, {})).status, 400)
  assert.equal((await post(`/api/advice/${encodeURIComponent(card.id)}/approve`, { role: 'tenant' })).status, 400)
  const made = await post(`/api/advice/${encodeURIComponent(card.id)}/approve`, { role: 'mall-manager' })
  assert.equal(made.status, 201)
  assert.equal(made.body.advice.status, 'approved')
  assert.equal((await get('/api/tickets?kind=advice')).body.tickets.length, 1)
  assert.equal((await post(`/api/advice/${encodeURIComponent(card.id)}/approve`, { role: 'mall-manager' })).status, 409)
})

test('lighting already set for quiet hours is not suggested again', () => {
  const w = makeWorld()
  w.rules.set('advice-quiet-load', 60, 'facility-manager')
  const card = advise(w).find((c) => c.area === 'lighting')
  w.tickets.act(approve(w, card.id, 'mall-manager').ticketId, { action: 'complete', role: 'mall-manager' })
  w.jump(w.t + 7 * DAY)
  const again = advise(w).find((c) => c.id === card.id)
  assert.ok(!again || again.status !== 'proposed', again?.title)
})

test('a task says where: the area of a guard round, and the whole mall when there is no one place', () => {
  const w = makeWorld()
  const place = (prefix) => {
    const card = advise(w).find((c) => c.id.startsWith(prefix))
    return w.tickets.get(approve(w, card.id, 'mall-manager').ticketId).location
  }
  const hotspot = advise(w).find((c) => c.id.startsWith('hotspot:'))
  assert.ok(hotspot.title.includes(place('hotspot:').label))
  assert.deepEqual([place('recorder:').label, w.tickets.get('TKT-A0002').location.assetId], ['Whole mall', null])
})

test('recommendations and S!a list one card to a line', () => {
  const w = makeWorld()
  const lines = (text) => text.split('\n').length
  assert.ok(lines(report(w, 'daily').sections.find((s) => s.title === 'Recommendations').text) > 3)
  assert.ok(lines(ask(w, 'What should I focus on today?').text) > 3)
})
