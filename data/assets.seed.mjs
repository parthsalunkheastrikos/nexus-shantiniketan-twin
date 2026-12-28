// Seeds every asset of the twin from the digitised mall. Pure and deterministic: same mall in, same assets out.
// Client numbers (fixed): 517 cameras, 9 NVRs, 12 lifts, 18 escalators, 1,385 car and 1,000 two-wheeler bays.
// Everything marked meta.assumed / positionAssumed / splitAssumed is our assumption.
import { buildSite } from '../app/server/model/site.mjs'
import { seedCameras } from '../app/server/seed/cameras.mjs'
import { seedAccess, seedBarriers, seedPlant, seedTransport } from '../app/server/seed/plant.mjs'
import { seedServices } from '../app/server/seed/services.mjs'

/**
 * @typedef {{ id: string, type: string, level: string, at: [number, number], h: number, heading?: number,
 *   label: string, zone?: string, meta?: Record<string, unknown> }} Asset
 *   `h` is metres above the UG floor (the site datum), `heading` is degrees clockwise from north.
 */

/** @param {object} mall contents of data/mall.json @param {ReturnType<typeof buildSite>} [site] @returns {Asset[]} */
export function seedAssets(mall, site = buildSite(mall)) {
  const transport = seedTransport(site)
  const access = seedAccess(site)
  // New kinds go last, so the ids and positions of the older ones never move.
  const known = [...seedCameras(site, transport), ...transport, ...seedPlant(site), ...access, ...seedBarriers(access)]
  return [...known, ...seedServices(site, known)]
}
