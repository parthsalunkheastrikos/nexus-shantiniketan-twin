// Glass Box: rules are visible, guarded, logged, and changing one changes what the simulation does.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { startApi } from '../fixtures/api.mjs'
import { makeWorld } from '../fixtures/world.mjs'
import { clockText, HOUR, MIN } from '../lib/time.mjs'
import { SCENARIOS } from '../scenarios/engine.mjs'

const { get, put, post, ctx } = startApi()

test('every scenario has a rule, and energy, comfort and washrooms are covered', async () => {
  const { rules } = (await get('/api/rules')).body
  for (const s of SCENARIOS) assert.ok(rules.some((r) => r.id === s.rule && r.scenarioId === s.id), s.id)
  for (const category of ['energy', 'building', 'housekeeping', 'parking']) assert.ok(rules.some((r) => r.category === category), category)
  for (const r of rules) {
    assert.ok(r.logic.includes(String(r.threshold)), `${r.id} says its own threshold`)
    assert.ok(r.min <= r.threshold && r.threshold <= r.max && r.isDefault && r.lastChanged === null)
  }
})

test('PUT checks range, step and role, and records who changed what and when', async () => {
  const path = '/api/rules/comfort-temperature'
  for (const threshold of [undefined, '25', null, 10, 99, 25.3]) assert.equal((await put(path, { threshold, role: 'facility-manager' })).status, 400, String(threshold))
  assert.equal((await put(path, { threshold: 25, role: 'visitor' })).status, 400)
  assert.equal((await put(path, { threshold: 25, role: 'facility-manager', colour: 'red' })).status, 400)
  assert.equal((await put(path, { threshold: 25, role: 'guard' })).status, 403)
  assert.equal((await put(path, { threshold: 26, role: 'facility-manager' })).status, 409, 'no change')
  assert.equal((await put('/api/rules/nope', { threshold: 1, role: 'mall-manager' })).status, 404)
  const { rule } = (await put(path, { threshold: 25, role: 'facility-manager', note: 'Warm week' })).body
  assert.deepEqual([rule.threshold, rule.isDefault, rule.lastChanged.role, rule.lastChanged.from, rule.lastChanged.to, rule.lastChanged.note], [25, false, 'facility-manager', 26, 25, 'Warm week'])
  assert.equal(Date.parse(rule.lastChanged.at), ctx.w.t)
  assert.match(rule.logic, /25 °C/)
})

test('reset restores the defaults and keeps the log', async () => {
  assert.equal((await post('/api/rules/reset', { role: 'facility-manager' })).status, 403)
  assert.equal((await post('/api/rules/reset', { role: 'mall-manager' })).status, 200)
  const { rules } = (await get('/api/rules')).body
  assert.ok(rules.every((r) => r.isDefault))
  assert.equal(rules.find((r) => r.id === 'comfort-temperature').changes.length, 2)
})

test('a lower parking threshold raises the alert earlier, a higher one later', () => {
  const alertAt = (cars) => {
    const w = makeWorld()
    if (cars) w.rules.set('parking-road-spill', cars, 'parking-supervisor')
    const inc = w.playStory('parking-queue')
    while (inc.status === 'developing') w.tick(5)
    return { at: clockText(inc.detectedAt), rule: inc.rule }
  }
  assert.equal(alertAt().at, '18:42')
  const early = alertAt(10)
  assert.ok(early.at < '18:36', early.at)
  assert.equal(early.rule.threshold, 10)
  assert.ok(alertAt(40).at > '18:48')
})

test('a change acts on an incident that is already developing', () => {
  const w = makeWorld()
  const inc = w.trigger('food-court-warm', { fastForward: false })
  w.jump(w.t + 10 * MIN)
  assert.equal(inc.status, 'developing')
  w.rules.set('comfort-temperature', 24.5, 'facility-manager')
  w.jump(w.t + 5 * MIN)
  assert.equal(inc.status, 'open')
})

test('washroom, parking level and pattern rules change the simulation too', () => {
  const cleans = (visits) => {
    const w = makeWorld()
    if (visits) w.rules.set('washroom-visits', visits, 'housekeeping-lead')
    const times = new Set()
    for (let i = 0; i < 240; i++) {
      w.jump(w.t + MIN)
      for (const r of w.washrooms.rooms.values()) times.add(`${r.id} ${r.cleanedAt}`)
    }
    return times.size
  }
  assert.ok(cleans(60) > 1.5 * cleans(), 'more cleaning rounds')

  const w = makeWorld()
  w.rules.set('parking-level-full', 80, 'parking-supervisor')
  w.jump(w.t + 1.8 * HOUR)
  const b2 = w.parking.state.zones.get('PK-B2')
  assert.ok(w.parking.used(b2, 'car') / b2.cars <= 0.81)
  assert.match(w.signs.get('SIGN-P-BASE').message, /B2/)

  w.rules.set('prevent-min-occurrences', 5, 'mall-manager')
  const { prevent } = w.playStory('parking-queue', { autoplay: false }) && w.trigger('washroom-odour', { autoJump: true })
  assert.equal(prevent.found, false)
  assert.match(prevent.text, /from 5 on/)
})

test('footage rules: longest window and link lifetime', async () => {
  const ask = (hours) => post('/api/tenant/UG-012/footage-requests', { from: '2026-12-18T12:00', to: `2026-12-18T${12 + hours}:00`, reason: 'Lost bag' })
  assert.equal((await ask(6)).status, 400)
  await put('/api/rules/tenant-footage-window', { threshold: 6, role: 'security-lead' })
  await put('/api/rules/tenant-share-hours', { threshold: 24, role: 'security-lead' })
  const { incidentId, request } = (await ask(6)).body
  for (const [action, role] of [['complete', 'cctv-operator'], ['approve', 'security-lead'], ['complete', 'cctv-operator']]) await post(`/api/incidents/${incidentId}/actions`, { action, role })
  const { share } = (await get(`/api/footage-requests/${request.id}`)).body.request
  assert.ok(Math.abs(Date.parse(share.expiresAt) - ctx.w.t - 24 * HOUR) < 60e3)
})
