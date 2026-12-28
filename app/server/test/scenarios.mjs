import assert from 'node:assert/strict'
import { test } from 'node:test'
import { doStep, makeWorld, openStep } from '../fixtures/world.mjs'
import { MIN } from '../lib/time.mjs'
import { chillerExcessPct } from '../sim/energy.mjs'
import { gateLanes, queueIn10 } from '../sim/people.mjs'

test('food court keeps warming until the damper is freed, then cools', () => {
  const w = makeWorld()
  const zone = w.climate.zones.get(w.site.foodCourt.id)
  const inc = w.trigger('food-court-warm')
  const atDetection = zone.tempC
  w.jump(w.t + 15 * MIN)
  assert.ok(zone.tempC > atDetection, 'ignoring it makes it worse')
  while (openStep(inc)) doStep(w, inc)
  w.jump(w.t + 30 * MIN)
  assert.ok(zone.tempC < 25)
})

test('parking redirect moves cars from the basement to the decks', () => {
  const w = makeWorld()
  const { gates } = w.parking.state
  const inc = w.trigger('parking-queue')
  const before = gates.get('GATE-P-DECK').perMin
  doStep(w, inc)
  doStep(w, inc)
  w.jump(w.t + 6 * MIN)
  assert.ok(gates.get('GATE-P-DECK').perMin > before * 1.3)
  assert.match(w.signs.get('SIGN-P-BASE').message, /decks/)
})

test('opening a lane removes the forecast queue', () => {
  const w = makeWorld()
  const gate = w.people.state.gates.get('GATE-S')
  const inc = w.trigger('lane-queue')
  assert.ok(gate.queue < 40 && queueIn10(gate) >= 40, 'raised before the queue exists')
  const lanes = gateLanes(gate)
  while (openStep(inc)) doStep(w, inc)
  w.jump(w.t + 5 * MIN)
  assert.equal(gateLanes(gate), lanes + 1)
  assert.ok(queueIn10(gate) < 40)
})

test('a cordon diverts visitors to the other entrances', () => {
  const w = makeWorld()
  const { gates } = w.people.state
  const inc = w.trigger('unattended-bag')
  const [south, north] = [gates.get('GATE-S').perMin, gates.get('GATE-N').perMin]
  doStep(w, inc)
  doStep(w, inc)
  w.jump(w.t + 6 * MIN)
  assert.ok(gates.get('GATE-S').perMin < south * 0.5)
  assert.ok(gates.get('GATE-N').perMin > north * 1.2)
})

test('changing over to the standby chiller stops the waste', () => {
  const w = makeWorld()
  const inc = w.trigger('chiller-drift')
  const faulty = w.energy.state.chillers.find((c) => c.id === inc.ctx.chillerId)
  assert.ok(chillerExcessPct(faulty) >= 12)
  doStep(w, inc)
  doStep(w, inc)
  w.jump(w.t + 2 * MIN)
  assert.equal(faulty.running, false)
  assert.ok(w.energy.state.chillers.some((c) => c.running))
})

test('approval gates: order, role and kind are enforced', () => {
  const w = makeWorld()
  const inc = w.trigger('unattended-bag')
  const act = (input) => () => w.engine.act(inc.id, input)
  assert.throws(act({ action: 'approve', role: 'security-lead' }), { status: 409 })
  assert.throws(act({ action: 'complete', role: 'guard' }), { status: 403 })
  assert.throws(act({ action: 'complete', role: 'cctv-operator', stepId: 'S3' }), { status: 409 })
  w.engine.act(inc.id, { action: 'assign', role: 'command-centre', assignee: 'guard' })
  w.engine.act(inc.id, { action: 'complete', role: 'guard' })
  assert.throws(act({ action: 'complete', role: 'security-lead' }), { status: 409 })
  assert.throws(act({ action: 'approve', role: 'guard' }), { status: 403 })
  assert.throws(act({ action: 'assign', role: 'command-centre', assignee: 'guard' }), { status: 409 })
  w.engine.act(inc.id, { action: 'reject', role: 'security-lead', note: 'Check again' })
  assert.equal(openStep(inc).id, 'S1', 'rejection sends the previous task back')
  assert.equal(w.people.state.gates.get('GATE-S').cordoned, false)
  assert.throws(() => w.trigger('unattended-bag'), { status: 409 })
})

test('rejecting a footage request ends it and shares nothing', () => {
  const w = makeWorld()
  const inc = w.trigger('footage-request')
  doStep(w, inc)
  w.engine.act(inc.id, { action: 'reject', role: 'security-lead', note: 'No police report' })
  const request = w.footage.get(inc.ctx.requestId)
  assert.equal(inc.status, 'rejected')
  assert.equal(request.status, 'rejected')
  assert.equal(request.share, null)
  assert.equal(request.audit.at(-1).detail, 'No police report')
})

test('footage links search several recorders, log views, expire and can be withdrawn', () => {
  const w = makeWorld()
  const open = () => {
    const inc = w.trigger('footage-request')
    while (openStep(inc)) doStep(w, inc)
    return w.footage.get(inc.ctx.requestId)
  }
  const [a, b] = [open(), open()]
  assert.ok(new Set(a.clips.map((c) => c.nvr)).size >= 3)
  w.footage.open(a.share.token)
  assert.deepEqual(a.audit.map((x) => x.action), ['request', 'search', 'review', 'approve', 'share', 'view'])
  w.footage.revoke(b.id, 'security-lead')
  assert.throws(() => w.footage.open(b.share.token), { status: 410 })
  w.jump(w.t + 73 * 60 * MIN)
  assert.throws(() => w.footage.open(a.share.token), { status: 410 })
})

test('the SLA clock runs in simulated time and escalates once', () => {
  const w = makeWorld()
  const inc = w.trigger('slip-fall')
  w.jump(w.t + 26 * MIN)
  assert.equal(inc.slaBreached, true)
  assert.equal(inc.timeline.filter((l) => /SLA breached/.test(l.text)).length, 1)
})

test('night scenarios are refused by day and say when they are possible', () => {
  const w = makeWorld()
  assert.throws(() => w.trigger('after-hours-intrusion'), (e) => e.status === 409 && e.details.availableAt > w.t)
})

test('atrium crowding: detected at the density rule, falls once the escalators are held, and is a repeat pattern', () => {
  const w = makeWorld()
  const inc = w.trigger('atrium-crowding', { autoJump: true })
  const zone = w.people.state.zones.get(inc.ctx.zone.id)
  assert.ok(zone.people / zone.capacity >= 0.95)
  assert.equal(inc.prevent.found, true)
  while (openStep(inc)) doStep(w, inc)
  w.jump(w.t + 30 * MIN)
  assert.equal(inc.status, 'closed')
  assert.ok(zone.people / zone.capacity < 0.85)
  assert.equal(zone.surge, 1)
})

test('loitering: a courtesy check, worded by time and place only', () => {
  const w = makeWorld()
  const inc = w.trigger('entrance-loitering', { autoJump: true })
  assert.equal(inc.prevent.found, true)
  assert.doesNotMatch(`${inc.def.title} ${inc.what} ${inc.how} ${inc.def.tackle}`, /suspicious|wearing|male|female|\bman\b|\bwoman\b/i)
  while (openStep(inc)) doStep(w, inc)
  w.jump(w.t + MIN)
  assert.equal(inc.status, 'closed')
})

test('the recorded week holds past crowding and loitering events', () => {
  const { events } = makeWorld().vision
  for (const type of ['crowding', 'loitering']) assert.ok(events.some((e) => e.type === type && e.incidentId), type)
})
