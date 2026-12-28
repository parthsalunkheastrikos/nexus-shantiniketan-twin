// The same life cycles on the digitised mall, when data/mall.json exists.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkLifecycle, worldFactory } from '../fixtures/world.mjs'
import { loadMall } from '../mall/load.mjs'
import { SCENARIOS } from '../scenarios/engine.mjs'
import { peak } from '../sim/history.mjs'

const { mall, source } = loadMall()
const real = source === 'mall.json'
const makeWorld = real ? worldFactory(mall) : null

for (const { id } of SCENARIOS) test(`mall.json, ${id}: starts, is detected, is worked and closes`, { skip: !real }, () => checkLifecycle(makeWorld(), id))

test('mall.json: past incidents closed and queues stayed plausible', { skip: !real }, () => {
  const w = makeWorld()
  assert.ok([...w.engine.incidents.values()].every((i) => i.status === 'closed'))
  for (const g of w.site.entrances) assert.ok(peak(w.history.series(g.id, 'queue')).v < 120, g.id)
})
