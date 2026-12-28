// Test support: worlds on a given mall, and an operator who works an incident to its end.
import assert from 'node:assert/strict'
import { seedAssets } from '../../../data/assets.seed.mjs'
import { MIN } from '../lib/time.mjs'
import { FIXTURE, loadMall } from '../mall/load.mjs'
import { buildSite } from '../model/site.mjs'
import { incidentView } from '../scenarios/engine.mjs'
import { createWorld } from '../sim/world.mjs'

export const { mall } = loadMall(FIXTURE)

/** Seeds once, then builds as many worlds as needed. */
export function worldFactory(source) {
  const site = buildSite(source)
  const assets = seedAssets(source, site)
  return (seed) => createWorld({ mall: source, site, assets, seed })
}
export const makeWorld = worldFactory(mall)

export const openStep = (inc) => inc.steps.find((s) => s.status === 'pending')

/** Do the open step in the right role. */
export function doStep(w, inc) {
  const step = openStep(inc)
  return w.engine.act(inc.id, { action: step.kind === 'approval' ? 'approve' : 'complete', role: step.role })
}

/** Run minute by minute until the condition holds; false when the limit is reached first. */
export function runUntil(w, done, minutes = 180) {
  for (let i = 0; i < minutes && !done(); i++) w.jump(w.t + MIN)
  return done()
}

/** Start a scenario, check what it reports, work every step and wait for the closure. */
export function checkLifecycle(w, id) {
  const inc = w.trigger(id, { autoJump: true })
  assert.equal(inc.status, 'open')
  const view = incidentView(inc)
  for (const key of ['what', 'when', 'how', 'tackle', 'ticketId']) assert.ok(view[key], key)
  assert.ok(w.site.levels.has(view.location.level))
  assert.equal(view.location.at.length, 2)
  assert.ok(view.cameraIds.length && view.cameraIds.every((c) => w.vision.byId.has(c)))
  assert.ok(view.evidence.length >= 3)
  assert.ok(new Set(view.evidence.map((e) => e.system)).size >= 2, 'evidence links several systems')
  assert.ok(view.steps.some((s) => s.kind === 'approval'))

  while (openStep(inc)) {
    doStep(w, inc)
    w.jump(w.t + MIN)
  }
  assert.ok(runUntil(w, () => inc.status === 'closed', 60), `still ${inc.status} an hour after the last step`)
  assert.equal(w.tickets.get(inc.ticketId).status, 'closed')
  assert.ok(incidentView(inc).evidence.some((e) => e.phase === 'recovered'))
  assert.equal(w.markers.size, 0)
}
