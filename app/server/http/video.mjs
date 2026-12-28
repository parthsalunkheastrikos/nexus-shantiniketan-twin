// Recorder capacity and the attribute search. Camera lists and events stay in insight.mjs.
import { ATTRIBUTES, exampleSearch, searchAttributes } from '../insight/attributes.mjs'
import { badRequest } from '../lib/errors.mjs'
import { DAY, HOUR, iso } from '../lib/time.mjs'
import { RETENTION_DAYS } from '../ops/footage.mjs'
import { CHANNELS, NVRS } from '../seed/cameras.mjs'
import { int, oneOf, query, time } from './validate.mjs'

const NOTE = 'Simulated sightings, matched by clothing only. No faces, no names and no identities are stored or compared.'

const ANALYTICS = [
  ['Unattended object', ['unattended-object'], 'security-unattended-object', 'unattended-bag'],
  ['Intrusion into a restricted area', ['intrusion'], 'security-restricted-area', 'after-hours-intrusion'],
  ['Slip and fall', ['slip-fall'], 'safety-person-down', 'slip-fall'],
  ['Loitering near an entrance', ['loitering'], 'security-entrance-dwell', 'entrance-loitering'],
  ['Crowding', ['crowding'], 'crowd-zone-density', 'atrium-crowding'],
  ['Camera blocked or offline', ['camera-tampered', 'camera-offline'], 'security-camera-view', 'camera-tampered'],
  ['Door held open', ['door-held'], null, null],
]

/** Share of the last 24 hours that a recorder really recorded, from the camera outages. */
function recording(w, cameras) {
  const from = w.t - DAY
  const lost = cameras.reduce((s, c) => s + w.vision.outages(c.id).reduce((x, o) => x + Math.max(0, Math.min(o.to, w.t) - Math.max(o.from, from)), 0), 0)
  return { lostMinutes24h: Math.round(lost / 60e3), recordedPct24h: Math.round((1 - lost / (cameras.length * DAY)) * 10000) / 100 }
}

/** @param {import('express').Router} api @param {import('./app.mjs').Context} ctx */
export function videoRoutes(api, ctx) {
  api.get('/cameras/nvrs', (req, res) => {
    query(req, [])
    const { w } = ctx
    const nvrs = NVRS.map((n) => {
      const cameras = w.vision.cameras.filter((c) => c.meta.nvr === n.id)
      const down = cameras.filter((c) => w.vision.faults.has(c.id)).map((c) => c.id)
      return {
        id: n.id, name: n.name, channels: CHANNELS, used: n.count, spare: CHANNELS - n.count, usedPct: Math.round((n.count / CHANNELS) * 100),
        health: down.length ? 'attention' : 'ok', camerasOk: n.count - down.length, camerasDown: down, recording: { status: 'recording', ...recording(w, cameras), keepsDays: RETENTION_DAYS },
      }
    })
    const channels = CHANNELS * NVRS.length
    const used = w.vision.cameras.length
    res.json({ totals: { nvrs: NVRS.length, channels, used, spare: channels - used, usedPct: Math.round((used / channels) * 100), camerasOk: used - w.vision.faults.size }, nvrs, splitAssumed: true, simulated: true })
  })

  // What the video analytics watch for, with the rule behind each and how often it fired in the last day.
  api.get('/security/analytics', (req, res) => {
    query(req, [])
    const { w } = ctx
    const since = w.t - DAY
    const analytics = ANALYTICS.map(([name, types, ruleId, scenarioId]) => {
      const rule = ruleId && w.rules.get(ruleId)
      return {
        name, scenarioId, ruleId, logic: rule ? rule.def.logic(rule.threshold) : 'Logged when a service door stays open.',
        count24h: w.vision.events.filter((e) => e.at >= since && types.includes(e.type)).length,
        activeIncidentId: scenarioId ? (w.engine.active(scenarioId)?.id ?? null) : null,
      }
    })
    res.json({ analytics, camerasOk: w.vision.cameras.length - w.vision.faults.size, cameras: w.vision.cameras.length, simulated: true })
  })

  api.get('/cameras/search/options', (req, res) => {
    query(req, [])
    res.json({ attributes: ATTRIBUTES, example: exampleSearch(ctx.w), note: NOTE })
  })
  api.get('/cameras/search', (req, res) => {
    const { w } = ctx
    const q = query(req, ['upper', 'lower', 'bag', 'hat', 'level', 'from', 'to', 'limit'])
    const wanted = Object.fromEntries(Object.entries(ATTRIBUTES).flatMap(([k, list]) => (q[k] === undefined ? [] : [[k, oneOf(q[k], k, list)]])))
    if (!Object.keys(wanted).length) throw badRequest('Send at least one of upper, lower, bag, hat', { attributes: ATTRIBUTES })
    const level = oneOf(q.level, 'level', w.site.present, { optional: true })
    const to = time(q.to, 'to', w.t)
    const from = time(q.from, 'from', to - 2 * HOUR)
    if (from >= to) throw badRequest('from must be before to')
    if (to > w.t) throw badRequest('The window must be in the past')
    if (to - from > DAY) throw badRequest('Search at most 24 hours at once')
    if (from < w.t - RETENTION_DAYS * DAY) throw badRequest(`Recordings are kept for ${RETENTION_DAYS} days`)
    const found = searchAttributes(w, wanted, { from, to, level, limit: int(q.limit, 'limit', 1, 20, 5) })
    res.json({
      query: { ...wanted, ...(level && { level }) }, from: iso(from), to: iso(to), searched: { cameras: w.vision.cameras.length, nvrs: NVRS.length }, total: found.total,
      sightings: found.walks[0]?.sightings ?? [], walks: found.walks, note: NOTE, module: 'ML & AI Central', simulated: true,
    })
  })
}
