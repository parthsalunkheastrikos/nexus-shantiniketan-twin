import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkLifecycle, makeWorld } from '../fixtures/world.mjs'
import { START } from '../lib/time.mjs'
import { SCENARIOS } from '../scenarios/engine.mjs'

const REQUIRED = ['unattended-bag', 'food-court-warm', 'parking-queue', 'washroom-odour', 'lane-queue', 'slip-fall', 'camera-tampered', 'footage-request', 'chiller-drift', 'after-hours-intrusion', 'atrium-crowding', 'entrance-loitering', 'power-failure']

test('all thirteen required scenarios exist', () => assert.deepEqual(SCENARIOS.map((s) => s.id).sort(), REQUIRED.toSorted()))

for (const { id } of SCENARIOS) test(`fixture, ${id}: starts, is detected, is worked and closes`, () => checkLifecycle(makeWorld(), id))

test('the past week is made of closed incidents from the same engine', () => {
  const incidents = [...makeWorld().engine.incidents.values()]
  assert.equal(incidents.length, 10)
  assert.ok(incidents.every((i) => i.status === 'closed' && i.closedAt < START))
})
