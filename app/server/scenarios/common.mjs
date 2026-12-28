// Small builders shared by the scenario files.
import { inPoly } from '../lib/geo.mjs'

/** @returns {import('./engine.mjs').StepDef} */
export const task = (role, title, effect) => ({ kind: 'task', role, title, effect })
/** @returns {import('./engine.mjs').StepDef} */
export const approval = (role, title, effect, options) => ({ kind: 'approval', role, title, effect, ...options })

/** Location block of an incident. `h` is metres above the UG floor. */
export function pointPlace(world, level, at, label, extra = {}) {
  const idx = world.site.levels.get(level)
  return {
    level, at, h: idx.level.floor, label, zone: world.site.zoneAt(level, at)?.id ?? null,
    unitId: null, areaId: idx.areas.find((a) => inPoly(at, a.polygon))?.id ?? null, assetId: null, ...extra,
  }
}

/** Put a moment on the incident's exact timeline, once per key. */
export function mark(world, ctx, key, text) {
  if (!ctx.beats.some((b) => b.key === key)) ctx.beats.push({ at: world.t, key, text })
}

export const assetPlace = (world, asset) => pointPlace(world, asset.level, asset.at, asset.label, { assetId: asset.id })
