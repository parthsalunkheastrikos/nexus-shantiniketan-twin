// Tenant CCTV footage requests: search across recorders, approval, time-limited share, audit trail.
// There is no video in this demo. Clips are references (camera, recorder, time window).
import { ApiError, conflict, notFound } from '../lib/errors.mjs'
import { dist, mean } from '../lib/geo.mjs'
import { stream } from '../lib/rng.mjs'
import { HOUR, iso } from '../lib/time.mjs'
import { roleName } from './roles.mjs'

export const RETENTION_DAYS = 30 // assumed recorder retention

export function createFootage(world, seed) {
  const rng = stream(seed, 'footage')
  const requests = new Map()
  let serial = 0

  const audit = (r, actor, action, detail) => r.audit.push({ at: world.t, actor, action, detail })

  /** Cameras around the unit, then the way out: entrances, vertical transport and parking on other recorders. */
  function findCameras(unit) {
    const at = mean(unit.polygon)
    const byDistance = (list) => list.map((c) => ({ c, d: dist(c.at, at) + (c.level === unit.level ? 0 : 40) })).sort((a, b) => a.d - b.d).map((x) => x.c)
    const view = (...views) => byDistance(world.vision.cameras.filter((c) => views.includes(c.meta.view)))
    const around = byDistance(world.vision.cameras.filter((c) => c.level === unit.level && !c.meta.basement && c.meta.view !== 'backOfHouse')).slice(0, 4)
    const wayOut = [...view('entrance').slice(0, 2), ...view('lift', 'escalator').slice(0, 1), ...view('parking').slice(0, 2), ...view('backOfHouse').slice(0, 1)]
    return [...new Set([...around, ...wayOut])]
  }

  const wasDown = (cameraId, from, to) => world.vision.outages(cameraId).some((o) => o.from < to && o.to > from)

  function get(id) {
    const r = requests.get(id)
    if (!r) throw notFound(`No footage request ${id}`)
    return r
  }

  return {
    requests, get,
    /** @param {{ unitId: string, from: number, to: number, reason: string, incidentId: string }} input */
    create(input) {
      const r = { id: `FR-${String(++serial).padStart(4, '0')}`, status: 'submitted', createdAt: world.t, ...input, clips: [], share: null, audit: [] }
      const unit = world.unitById.get(r.unitId)
      audit(r, roleName('tenant'), 'request', `${unit.name} (${unit.unitNo}): ${r.reason}`)
      r.clips = findCameras(unit).map((c, i) => ({
        id: `${r.id}-C${i + 1}`, cameraId: c.id, nvr: c.meta.nvr, level: c.level, label: c.label,
        available: !wasDown(c.id, r.from, r.to), simulated: true,
      }))
      r.status = 'awaiting-review'
      const recorders = new Set(r.clips.map((c) => c.nvr)).size
      audit(r, 'system', 'search', `Searched ${world.vision.cameras.length} cameras on 9 recorders: ${r.clips.length} matching clips on ${recorders} recorders`)
      requests.set(r.id, r)
      return r
    },
    review(id) {
      const r = get(id)
      r.status = 'awaiting-approval'
      audit(r, roleName('cctv-operator'), 'review', `${r.clips.filter((c) => c.available).length} clips confirmed relevant`)
    },
    decide(id, approved, note) {
      const r = get(id)
      r.status = approved ? 'approved' : 'rejected'
      audit(r, roleName('security-lead'), approved ? 'approve' : 'reject', note ?? '')
    },
    share(id) {
      const r = get(id)
      const hours = world.rules.value('tenant-share-hours')
      const token = Array.from({ length: 4 }, () => rng.int(2 ** 32).toString(36).padStart(7, '0')).join('')
      r.share = { token, url: `/api/share/${token}`, expiresAt: world.t + hours * HOUR, watermark: `${r.id} ${r.unitId}`, views: 0, revoked: false }
      r.status = 'shared'
      audit(r, 'system', 'share', `View-only link issued, valid ${hours} hours, watermarked`)
    },
    revoke(id, role) {
      const r = get(id)
      if (!r.share || r.share.revoked) throw conflict(`${id} has no active share`)
      r.share.revoked = true
      r.status = 'revoked'
      audit(r, roleName(role), 'revoke', 'Share link withdrawn')
      return r
    },
    /** Open a share link; every view is written to the audit trail. */
    open(token) {
      const r = [...requests.values()].find((x) => x.share?.token === token)
      if (!r) throw notFound('Unknown share link')
      if (r.share.revoked || world.t > r.share.expiresAt) {
        audit(r, 'link holder', 'view-denied', r.share.revoked ? 'Link withdrawn' : 'Link expired')
        throw new ApiError(410, 'gone', r.share.revoked ? 'This link was withdrawn' : 'This link has expired')
      }
      r.share.views++
      audit(r, 'link holder', 'view', `View ${r.share.views}`)
      return {
        requestId: r.id, watermark: r.share.watermark, expiresAt: iso(r.share.expiresAt), from: iso(r.from), to: iso(r.to),
        clips: r.clips.filter((c) => c.available), note: 'Demo: clip references only, no video is stored.',
      }
    },
  }
}

export const requestView = (r) => ({
  ...r, createdAt: iso(r.createdAt), from: iso(r.from), to: iso(r.to),
  share: r.share && { ...r.share, expiresAt: iso(r.share.expiresAt) }, audit: r.audit.map((a) => ({ ...a, at: iso(a.at) })),
})
