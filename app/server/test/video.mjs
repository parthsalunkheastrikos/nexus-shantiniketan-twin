// Recorder capacity in the client's numbers, and the search by clothing.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { startApi } from '../fixtures/api.mjs'
import { makeWorld, worldFactory } from '../fixtures/world.mjs'
import { cameraGraph, exampleSearch, searchAttributes } from '../insight/attributes.mjs'
import { dist } from '../lib/geo.mjs'
import { HOUR } from '../lib/time.mjs'
import { loadMall } from '../mall/load.mjs'

const { get, ctx } = startApi()

test('recorders: 517 of 576 channels used, 59 spare, about 90%', async () => {
  const { body } = await get('/api/cameras/nvrs')
  assert.deepEqual([body.totals.nvrs, body.totals.channels, body.totals.used, body.totals.spare, body.totals.usedPct], [9, 576, 517, 59, 90])
  assert.equal(body.nvrs.reduce((s, n) => s + n.spare, 0), 59)
  assert.ok(body.nvrs.every((n) => n.used + n.spare === 64 && n.recording.recordedPct24h > 90 && n.recording.recordedPct24h <= 100))
})

test('a camera fault shows on its own recorder only', async () => {
  const { w } = ctx
  const id = w.vision.cameras[100].id
  w.vision.fail(w.t, id, 'offline')
  w.jump(w.t + HOUR)
  const { body } = await get('/api/cameras/nvrs')
  const nvr = body.nvrs.find((n) => n.camerasDown.includes(id))
  assert.equal(nvr.id, w.vision.byId.get(id).meta.nvr)
  assert.equal(nvr.health, 'attention')
  assert.ok(nvr.recording.lostMinutes24h >= 60)
})

const { mall, source } = loadMall()
for (const [name, make] of [['fixture', makeWorld], ...(source === 'mall.json' ? [['mall.json', worldFactory(mall)]] : [])]) {
  test(`attribute search on ${name} returns a walk past neighbouring cameras`, () => {
    const w = make()
    const graph = cameraGraph(w)
    const wanted = exampleSearch(w)
    const { total, walks } = searchAttributes(w, wanted, { from: w.t - 2 * HOUR, to: w.t, limit: 20 })
    assert.ok(total >= 1 && walks[0].sightings.length >= 5)
    for (const { sightings } of walks) {
      sightings.forEach((s, i) => {
        for (const [k, v] of Object.entries(wanted)) assert.equal(s.attributes[k], v)
        const camera = w.vision.byId.get(s.cameraId)
        assert.deepEqual([s.nvr, s.level, s.position], [camera.meta.nvr, camera.level, camera.at])
        assert.ok(s.confidence >= 0.7 && s.confidence < 1)
        if (!i) return
        const before = sightings[i - 1]
        const seconds = (Date.parse(s.at) - Date.parse(before.at)) / 1000
        assert.ok(graph.get(before.cameraId).some((x) => x.id === s.cameraId), `${before.cameraId} -> ${s.cameraId} are not neighbours`)
        if (s.level === before.level) assert.ok(dist(s.position, before.position) / seconds < 2, 'nobody runs')
      })
    }
    assert.deepEqual(searchAttributes(make(), wanted, { from: w.t - 2 * HOUR, to: w.t, limit: 20 }), { total, walks }, 'same search, same answer')
  })
}

test('search input is checked, and nothing about identity is returned', async () => {
  for (const q of ['', 'upper=plaid', 'name=Asha', 'upper=red&from=2026-12-18T10:00&to=2026-12-19T12:00', 'upper=red&to=2026-12-25', 'upper=red&from=2026-10-01T10:00&to=2026-10-01T11:00', 'upper=red&level=B7', 'upper=red&limit=0']) {
    assert.equal((await get(`/api/cameras/search?${q}`)).status, 400, q)
  }
  const { attributes, example } = (await get('/api/cameras/search/options')).body
  assert.ok(Object.entries(example).every(([k, v]) => attributes[k].includes(v)))
  const { body } = await get(`/api/cameras/search?${new URLSearchParams(example)}`)
  assert.ok(body.total >= 1 && body.simulated)
  assert.deepEqual(Object.keys(body.sightings[0]).sort(), ['at', 'attributes', 'cameraId', 'confidence', 'h', 'id', 'label', 'level', 'nvr', 'position', 'simulated', 'zone'])
  assert.deepEqual((await get('/api/cameras/search?upper=purple&lower=green&bag=trolley&hat=sun-hat')).body.sightings, [])
})
