// FASTag and number-plate reads, exit lanes, time parked, overstays, monthly passes and find my car.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { startApi } from '../fixtures/api.mjs'
import { makeWorld } from '../fixtures/world.mjs'
import { advise } from '../insight/advice.mjs'
import { overstays, passList, stayReport } from '../insight/stays.mjs'
import { clockText, DAY, HOUR, MIN } from '../lib/time.mjs'
import { normalisePlate } from '../sim/parking.mjs'

const { get } = startApi()

test('cars are read by FASTag and plate, two-wheelers by plate only', () => {
  const w = makeWorld()
  const reads = w.parking.state.log
  assert.ok(reads.every((r) => ['read', 'none', 'mismatch'].includes(r.tag)))
  assert.ok(reads.filter((r) => r.kind === 'twoWheeler').every((r) => r.tag === 'none'))
  const cars = reads.filter((r) => r.kind === 'car')
  const share = cars.filter((r) => r.tag !== 'none').length / cars.length
  assert.ok(share > 0.7 && share < 0.95, String(share))
})

test('leaving takes a lane: cars queue at the exit and the queue drains', () => {
  const w = makeWorld()
  const gate = w.parking.state.gates.get('GATE-P-DECK')
  const cars = [...w.parking.state.parked.values()].filter((v) => v.gateId === gate.id).slice(0, 60)
  for (const v of cars) v.exitAt = w.t
  w.jump(w.t + MIN)
  assert.ok(gate.exit.waiting.length > 20, String(gate.exit.waiting.length))
  w.jump(w.t + 20 * MIN)
  assert.ok(cars.every((v) => w.parking.state.parked.get(normalisePlate(v.plate)) !== v), 'they all got out')
  assert.ok(Math.max(...w.history.series(gate.id, 'exitQueue').map((x) => x.v)) >= 0)
})

test('the overstay flag follows the rule and leaves out staff and pass vehicles', () => {
  const w = makeWorld()
  const four = overstays(w)
  assert.ok(four.list.length && four.limitHours === 4)
  assert.ok(four.list.every((v) => v.minutes >= 240 && v.enteredAt <= w.t - 4 * HOUR))
  const held = new Set([...w.parking.state.whitelist.keys(), ...w.parking.state.passes.keys()])
  assert.ok(!four.list.some((v) => held.has(normalisePlate(v.plate))))
  w.rules.set('parking-overstay-hours', 6, 'parking-supervisor')
  assert.ok(overstays(w).list.length < four.list.length)
  assert.equal(four.afterClosing, false)
})

test('a car whose exit was not read is listed apart and is never an overstay', () => {
  const w = makeWorld()
  w.jump(w.t + DAY)
  const { exitNotRead } = w.parking.state
  assert.ok(exitNotRead.length, 'some exits are missed over a day')
  const inside = overstays(w).list
  assert.ok(!exitNotRead.some((v) => inside.some((o) => o.plate === v.plate)))
})

test('after closing, visitor cars still inside go to security', () => {
  const w = makeWorld()
  w.jump(Date.parse('2026-12-19T22:30:00+05:30'))
  assert.equal(overstays(w).afterClosing, false, 'people are still leaving after the late shows')
  w.jump(Date.parse('2026-12-19T23:45:00+05:30'))
  assert.equal(overstays(w).afterClosing, true)
  const left = overstays(w).list.length
  assert.ok(left > 0 && left < 30, `only those left behind: ${left}`)
  const card = advise(w).find((c) => c.id.startsWith('after-close:'))
  assert.ok(card, clockText(w.t))
  assert.deepEqual([card.area, card.role], ['security', 'guard'])
})

test('passes carry their expiry and a notice the rule sets', () => {
  const w = makeWorld()
  const list = passList(w)
  assert.ok(['active', 'expiring', 'expired'].every((s) => list.passes.some((p) => p.status === s)))
  assert.ok(list.passes.filter((p) => p.status === 'expiring').every((p) => p.daysLeft <= 7 && p.daysLeft >= 0))
  w.rules.set('parking-pass-notice-days', 20, 'parking-supervisor')
  assert.ok(passList(w).passes.filter((p) => p.status === 'expiring').length > list.passes.filter((p) => p.status === 'expiring').length)
})

test('today\'s traffic and length of stay add up', () => {
  const w = makeWorld()
  const r = stayReport(w)
  assert.equal(r.stays.reduce((s, x) => s + x.visits, 0), r.left)
  assert.ok(r.averageStayMin > 30 && r.averageStayMin < 400)
})

test('over HTTP: find my car gives level and zone, never a bay', async () => {
  const { body } = await get('/api/parking/find?plate=KA%2000%20NX%201001')
  const v = body.vehicle
  assert.ok(v.zoneName && v.level && v.minutesParked > 0)
  assert.equal(v.bay, undefined)
  assert.match(v.note, /exact bay needs extra cameras/)
  const stays = (await get('/api/parking/stays')).body
  assert.ok(stays.overstays.list.every((x) => /\+05:30$/.test(x.enteredAt)))
  assert.ok(stays.passes.passes.length && stays.sources.fromOperator.length && stays.sources.added.length)
  assert.equal((await get('/api/parking/stays?x=1')).status, 400)
})
