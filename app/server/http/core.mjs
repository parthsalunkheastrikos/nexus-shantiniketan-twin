// Mall, assets, live state, history, simulation control and scenarios.
import { ENGINE } from '../assistant/index.mjs'
import { MODULES } from '../config/modules.mjs'
import { badRequest, notFound } from '../lib/errors.mjs'
import { round } from '../lib/rng.mjs'
import { DAY, iso } from '../lib/time.mjs'
import { ROLES } from '../ops/roles.mjs'
import { incidentView, SCENARIOS } from '../scenarios/engine.mjs'
import { SUM_CHANNELS, UNITS } from '../sim/history.mjs'
import { MAX_JUMP, SPEEDS } from '../sim/world.mjs'
import { bool, body, int, oneOf, query, text, time } from './validate.mjs'

const scenarioView = (w, s) => {
  const blocked = w.engine.blocked(s)
  return {
    id: s.id, title: s.title, summary: s.summary, useCase: s.useCase, severity: s.severity, category: s.category,
    available: !blocked, reason: blocked?.reason ?? null, availableAt: blocked?.availableAt ? iso(blocked.availableAt) : null,
    activeIncidentId: w.engine.active(s.id)?.id ?? null, ruleId: s.rule, story: s.story ? { startsAt: iso(s.story.startAt(w.t)) } : null,
  }
}

/** @param {import('express').Router} api @param {import('./app.mjs').Context} ctx */
export function coreRoutes(api, ctx) {
  api.get('/meta', (req, res) => {
    const { w, source } = ctx
    const range = w.history.range()
    res.json({
      name: w.mall.meta.name, mallSource: source, seed: w.seed, simulated: true, clock: ctx.clock(),
      history: { from: iso(range.from), to: iso(range.to), stepMin: range.stepMin, summaryFrom: iso(w.past.from) }, modules: MODULES, speeds: SPEEDS, roles: ROLES, assistant: ENGINE,
      disclaimer: 'All telemetry, people, vehicles, tickets and incidents are simulated. Equipment counts beyond cameras, NVRs, lifts, escalators and parking bays are assumed.',
    })
  })
  api.get('/mall', (req, res) => res.json({ ...ctx.w.mall, assets: ctx.w.assets }))
  api.get('/zones', (req, res) => res.json({
    zones: ctx.w.site.zones.map(({ cells, ...z }) => ({ ...z, comfortCapacity: ctx.w.people.state.zones.get(z.id).capacity })),
    entrances: ctx.w.site.entrances,
  }))
  api.get('/assets', (req, res) => {
    const q = query(req, ['type', 'level', 'zone'])
    res.json({ assets: ctx.w.assets.filter((a) => (!q.type || a.type === q.type) && (!q.level || a.level === q.level) && (!q.zone || a.zone === q.zone)) })
  })
  api.get('/assets/:id', (req, res) => {
    const asset = ctx.w.assetById.get(req.params.id)
    if (!asset) throw notFound(`No asset ${req.params.id}`)
    const healthy = asset.type === 'camera' ? { health: 'ok' } : null
    res.json({ asset, readings: ctx.stream.readings()[asset.id] ?? healthy, channels: ctx.w.history.channels(asset.id) })
  })
  api.get('/state', (req, res) => res.json(ctx.stream.snapshot()))

  api.get('/history/catalogue', (req, res) => res.json({ units: UNITS, sumChannels: [...SUM_CHANNELS], entities: ctx.w.history.catalogue() }))
  api.get('/history', (req, res) => {
    const q = query(req, ['id', 'channel', 'from', 'to'])
    const { w } = ctx
    const id = text(q.id, 'id')
    const channels = w.history.channels(id)
    if (!channels.length) throw notFound(`No history for ${id}`)
    const channel = oneOf(q.channel, 'channel', channels)
    const to = time(q.to, 'to', w.t)
    const from = time(q.from, 'from', to - DAY)
    if (from >= to) throw badRequest('from must be before to')
    res.json({
      id, channel, unit: UNITS[channel], kind: SUM_CHANNELS.has(channel) ? 'sum15min' : 'reading', from: iso(from), to: iso(to), stepMin: 15,
      points: w.history.series(id, channel, from, to).map((x) => [x.t, x.v]),
    })
  })

  api.get('/history/summary', (req, res) => {
    const q = query(req, ['id', 'channel', 'from', 'to'])
    const { w } = ctx
    const id = text(q.id, 'id')
    const channels = w.history.channels(id)
    if (!channels.length) throw notFound(`No history for ${id}`)
    const channel = oneOf(q.channel, 'channel', channels)
    const first = w.past.from ?? w.history.range().from
    const [from, to] = [time(q.from, 'from', first), time(q.to, 'to', w.t)]
    if (from >= to) throw badRequest('from must be before to')
    const sum = SUM_CHANNELS.has(channel)
    res.json({
      id, channel, unit: UNITS[channel], kind: sum ? 'sumHour' : 'reading', from: iso(from), to: iso(to), stepMin: 60,
      points: w.history.summary(id, channel, from, to).map((h) => (sum ? [h.t, round(h.sum, 1), round(h.sum, 1)] : [h.t, round(h.avg, 2), h.max])),
    })
  })

  api.get('/sim', (req, res) => res.json(ctx.clock()))
  api.post('/sim', (req, res) => {
    const b = body(req, ['speed', 'paused'])
    const speed = oneOf(b.speed, 'speed', SPEEDS, { optional: true })
    const paused = bool(b.paused, 'paused', ctx.w.paused)
    Object.assign(ctx.w, { speed: speed ?? ctx.w.speed, paused })
    ctx.stream.publish()
    res.json(ctx.clock())
  })
  api.post('/sim/jump', (req, res) => {
    const b = body(req, ['to', 'minutes'])
    if ((b.to === undefined) === (b.minutes === undefined)) throw badRequest('Send either to or minutes')
    ctx.w.jump(b.to === undefined ? ctx.w.t + int(b.minutes, 'minutes', 1, MAX_JUMP / 60e3) * 60e3 : time(b.to, 'to'))
    ctx.stream.publish()
    res.json(ctx.clock())
  })
  api.post('/sim/reset', (req, res) => {
    const b = body(req, ['seed'])
    ctx.reset(int(b.seed, 'seed', 1, 2 ** 31 - 1, ctx.w.seed))
    res.json(ctx.clock())
  })

  api.get('/scenarios', (req, res) => res.json({ scenarios: SCENARIOS.map((s) => scenarioView(ctx.w, s)) }))
  api.post('/scenarios/:id/trigger', (req, res) => {
    if (!SCENARIOS.some((s) => s.id === req.params.id)) throw notFound(`No scenario ${req.params.id}`)
    const b = body(req, ['fastForward', 'autoJump', 'story', 'autoplay'])
    const story = bool(b.story, 'story', false)
    if (story && (b.fastForward !== undefined || b.autoJump !== undefined)) throw badRequest('story sets its own time. Send it without fastForward and autoJump')
    if (!story && b.autoplay !== undefined) throw badRequest('autoplay only works together with story')
    const inc = story
      ? ctx.w.playStory(req.params.id, { autoplay: bool(b.autoplay, 'autoplay', true) })
      : ctx.w.trigger(req.params.id, { fastForward: bool(b.fastForward, 'fastForward', true), autoJump: bool(b.autoJump, 'autoJump', false) })
    ctx.stream.publish()
    // 202: the disturbance is running but the detection rule has not fired yet.
    res.status(inc.status === 'developing' ? 202 : 201).json({ incident: incidentView(inc), clock: ctx.clock() })
  })
}
