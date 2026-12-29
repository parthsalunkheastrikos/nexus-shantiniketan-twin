// Parking, cameras, washrooms, crowd, energy, assistant and reports.
import { ask, ENGINE, suggestions } from '../assistant/index.mjs'
import { report } from '../assistant/reports.mjs'
import { heatmap } from '../insight/crowd.mjs'
import { NO_BAY, overstays, passList, SOURCES, stayReport } from '../insight/stays.mjs'
import { badRequest, notFound } from '../lib/errors.mjs'
import { DAY, dayStart, iso } from '../lib/time.mjs'
import { NVRS } from '../seed/cameras.mjs'
import { METER_SYSTEMS } from '../seed/plant.mjs'
import { average, total } from '../sim/history.mjs'
import { normalisePlate } from '../sim/parking.mjs'
import { EVENT_TYPES } from '../sim/vision.mjs'
import { ticketView } from '../ops/tickets.mjs'
import { body, int, oneOf, plate, query, text, time } from './validate.mjs'

const NVR_IDS = NVRS.map((n) => n.id)

/** @param {import('express').Router} api @param {import('./app.mjs').Context} ctx */
export function insightRoutes(api, ctx) {
  parkingRoutes(api, ctx)
  cameraRoutes(api, ctx)
  washroomRoutes(api, ctx)
  crowdRoutes(api, ctx)
  energyRoutes(api, ctx)

  api.get('/assistant', (req, res) => res.json({ ...ENGINE, suggestions: suggestions() }))
  api.post('/assistant', (req, res) => {
    const question = text(body(req, ['question']).question, 'question', { min: 2 })
    const reply = ask(ctx.w, question)
    res.json({ ...reply, askedAt: iso(reply.askedAt) })
  })
  api.get('/reports/:kind', (req, res) => {
    const kind = oneOf(req.params.kind, 'kind', ['daily', 'weekly'])
    const day = time(query(req, kind === 'daily' ? ['date'] : []).date, 'date', ctx.w.t)
    const r = day <= ctx.w.t ? report(ctx.w, kind, day) : null
    if (!r) throw notFound('No stored readings for that day')
    res.json({ report: r })
  })
}

function parkingRoutes(api, ctx) {
  api.get('/parking', (req, res) => {
    const { w } = ctx
    const { state } = w.parking
    const readings = ctx.stream.readings()
    res.json({
      totals: { cars: 1385, twoWheelers: 1000, carsFree: readings.mall.carsFree, twFree: readings.mall.twFree, entriesToday: state.entriesToday, exitsToday: state.exitsToday, turnedAwayToday: state.turnedAway },
      zones: [...state.zones.values()].map((z) => ({ id: z.id, name: z.name, level: z.level, gateId: z.gateId, cars: z.cars, twoWheelers: z.twoWheelers, ...readings[z.id], usedPct: z.cars ? Math.round((readings[z.id].carsUsed / z.cars) * 100) : 0, full: readings[z.id].carsUsed >= Math.floor((z.cars * w.rules.value('parking-level-full')) / 100) })),
      gates: [...state.gates.values()].map((g) => ({ id: g.id, label: w.assetById.get(g.id).label, lanes: g.lanes, ...readings[g.id] })),
      barriers: [...state.gates.values()].map((g) => ({ id: g.barrier.id, label: w.assetById.get(g.barrier.id).label, gateId: g.id, entry: w.assetById.get(g.barrier.id).meta.entry, ...readings[g.barrier.id], since: g.barrier.since && iso(g.barrier.since) })),
      redirect: state.redirect,
      signs: ['SIGN-P-BASE', 'SIGN-P-DECK'].map((id) => ({ id, ...w.signs.get(id) })),
    })
  })
  api.get('/parking/find', (req, res) => {
    const wanted = plate(query(req, ['plate']).plate)
    const v = ctx.w.parking.state.parked.get(normalisePlate(wanted))
    if (!v) throw notFound(`${wanted} is not parked here now`)
    const zone = ctx.w.assetById.get(v.zoneId)
    res.json({
      vehicle: {
        plate: v.plate, kind: v.kind, zoneId: v.zoneId, zoneName: zone.label, level: zone.level, levelName: ctx.w.mall.levels.find((l) => l.id === zone.level).name, at: zone.at, h: zone.h,
        basement: zone.meta.basement ?? null, enteredAt: iso(v.enteredAt), minutesParked: Math.round((ctx.w.t - v.enteredAt) / 60e3), whitelisted: !!v.whitelistId, validated: !!v.validationId, note: NO_BAY,
      },
    })
  })
  api.get('/parking/stays', (req, res) => {
    query(req, [])
    const { w } = ctx
    const { list, ...rest } = overstays(w)
    res.json({
      overstays: { ...rest, count: list.length, list: list.slice(0, 20).map((v) => ({ ...v, enteredAt: iso(v.enteredAt) })) },
      exitNotRead: w.parking.state.exitNotRead.slice(-8).reverse().map((v) => ({ plate: v.plate, zoneName: w.parking.state.zones.get(v.zoneId).name, enteredAt: iso(v.enteredAt), leftAt: iso(v.leftAt) })),
      passes: passList(w), report: stayReport(w), sources: SOURCES, simulated: true,
    })
  })
  api.get('/parking/anpr', (req, res) => {
    const q = query(req, ['limit', 'dir'])
    const dir = oneOf(q.dir, 'dir', ['in', 'out'], { optional: true })
    const limit = int(q.limit, 'limit', 1, 200, 50)
    res.json({ reads: ctx.w.parking.state.log.filter((r) => !dir || r.dir === dir).slice(-limit).reverse().map((r) => ({ ...r, at: iso(r.at) })) })
  })
}

function cameraRoutes(api, ctx) {
  const health = (id) => ctx.w.vision.faults.get(id)?.health ?? 'ok'
  api.get('/cameras', (req, res) => {
    const q = query(req, ['level', 'zone', 'nvr', 'health', 'q'])
    const nvr = oneOf(q.nvr, 'nvr', NVR_IDS, { optional: true })
    const wanted = oneOf(q.health, 'health', ['ok', 'offline', 'tampered'], { optional: true })
    const words = q.q?.toLowerCase()
    const list = ctx.w.vision.cameras.filter((c) => (!q.level || c.level === q.level) && (!q.zone || c.zone === q.zone) && (!nvr || c.meta.nvr === nvr)
      && (!wanted || health(c.id) === wanted) && (!words || `${c.id} ${c.label} ${c.meta.view}`.toLowerCase().includes(words)))
    res.json({
      total: list.length, cameras: list.map((c) => ({ ...c, health: health(c.id) })),
      nvrs: NVRS.map((n) => ({ id: n.id, name: n.name, cameras: n.count, ok: n.count - [...ctx.w.vision.faults.keys()].filter((id) => ctx.w.vision.byId.get(id).meta.nvr === n.id).length })),
    })
  })
  api.get('/cameras/events', (req, res) => {
    const q = query(req, ['level', 'zone', 'nvr', 'type', 'cameraId', 'from', 'to', 'limit'])
    const to = time(q.to, 'to', ctx.w.t)
    const from = time(q.from, 'from', to - DAY)
    if (from >= to) throw badRequest('from must be before to')
    const type = oneOf(q.type, 'type', EVENT_TYPES, { optional: true })
    const nvr = oneOf(q.nvr, 'nvr', NVR_IDS, { optional: true })
    const limit = int(q.limit, 'limit', 1, 500, 100)
    const list = ctx.w.vision.events.filter((e) => e.at > from && e.at <= to && (!type || e.type === type) && (!nvr || e.nvr === nvr)
      && (!q.level || e.level === q.level) && (!q.zone || e.zone === q.zone) && (!q.cameraId || e.cameraId === q.cameraId))
    res.json({ total: list.length, searched: { cameras: ctx.w.vision.cameras.length, nvrs: NVRS.length }, from: iso(from), to: iso(to), events: list.slice(-limit).reverse().map((e) => ({ ...e, at: iso(e.at) })) })
  })
}

function washroomRoutes(api, ctx) {
  const roomOf = (id) => {
    const room = ctx.w.washrooms.rooms.get(id)
    if (!room) throw notFound(`No washroom ${id}`)
    return room
  }
  api.get('/washrooms', (req, res) => {
    const readings = ctx.stream.readings()
    res.json({
      limits: { odour: ctx.w.rules.value('washroom-odour'), visitsBeforeCleaning: ctx.w.rules.value('washroom-visits') },
      washrooms: [...ctx.w.washrooms.rooms.values()].map((r) => {
        const { label, level, at, h, meta } = ctx.w.assetById.get(r.id)
        return { id: r.id, label, level, at, h, areaId: meta.areaId, cleanedAt: iso(r.cleanedAt), ...readings[r.id] }
      }),
    })
  })
  api.post('/washrooms/:id/feedback', (req, res) => {
    const room = roomOf(req.params.id)
    const { w } = ctx
    const b = body(req, ['rating', 'issue'])
    const rating = int(b.rating, 'rating', 1, 5)
    const issue = text(b.issue, 'issue', { max: 200, optional: true })
    if (rating > 2 && !issue) return void res.json({ ticket: null, thanks: true })
    const asset = w.assetById.get(room.id)
    const ticket = w.tickets.create({
      kind: 'washroom', title: `QR feedback: ${asset.label}`, detail: issue ?? `Rated ${rating} of 5`, priority: rating === 1 ? 'P1' : 'P2', role: 'housekeeping', washroomId: room.id,
      location: { level: asset.level, at: asset.at, h: asset.h, label: asset.label, zone: asset.zone, unitId: null, areaId: asset.meta.areaId, assetId: asset.id },
      assignee: w.tickets.nearestHousekeeper(asset.level, asset.at),
    })
    ctx.stream.publish()
    res.status(201).json({ ticket: ticketView(ticket, w.t), thanks: true })
  })
}

function crowdRoutes(api, ctx) {
  api.get('/crowd', (req, res) => {
    const { w } = ctx
    const readings = ctx.stream.readings()
    res.json({
      inside: readings.mall.people, entriesToday: readings.mall.entriesToday,
      zones: w.site.zones.map((z) => ({ id: z.id, name: z.name, level: z.level, kind: z.kind, comfortCapacity: w.people.state.zones.get(z.id).capacity, ...readings[z.id] })),
      entrances: w.site.entrances.map((g) => ({ id: g.id, name: g.name, level: g.level, at: g.at, lanes: w.people.state.gates.get(g.id).lanes, ...readings[g.id] })),
    })
  })
  api.get('/crowd/heatmap', (req, res) => {
    const { w } = ctx
    const q = query(req, ['level', 'at'])
    const level = oneOf(q.level, 'level', w.site.present)
    const at = time(q.at, 'at', w.t)
    const range = w.history.range()
    if (at > w.t || at < range.from) throw badRequest(`at must be between ${iso(range.from)} and now`)
    const past = q.at !== undefined
    const count = (id) => (past ? w.history.series(id, 'people', at - 15 * 60e3, at).at(-1)?.v ?? 0 : w.people.state.zones.get(id).people)
    res.json({ at: iso(at), ...heatmap(w, level, count), unit: 'people per cell', spreadAssumed: true })
  })
  api.get('/crowd/dwell', (req, res) => {
    const { w } = ctx
    const q = query(req, ['from', 'to'])
    const to = time(q.to, 'to', w.t)
    const from = time(q.from, 'from', dayStart(to))
    if (from >= to) throw badRequest('from must be before to')
    res.json({
      from: iso(from), to: iso(to), modelled: true,
      zones: w.site.zones.map((z) => {
        // Hours with almost nobody inside would distort the average.
        const busy = new Set(w.history.series(z.id, 'people', from, to).filter((x) => x.v >= 10).map((x) => x.t))
        const dwell = w.history.series(z.id, 'dwellMin', from, to).filter((x) => busy.has(x.t))
        const people = w.history.series(z.id, 'people', from, to)
        return { id: z.id, name: z.name, level: z.level, kind: z.kind, dwellMin: dwell.length ? Math.round(average(dwell)) : null, averagePeople: Math.round(average(people)) }
      }),
    })
  })
}

function energyRoutes(api, ctx) {
  api.get('/energy', (req, res) => {
    const { w } = ctx
    const q = query(req, ['from', 'to'])
    const to = time(q.to, 'to', w.t)
    const from = time(q.from, 'from', dayStart(to))
    if (from >= to) throw badRequest('from must be before to')
    const readings = ctx.stream.readings()
    const kwh = (id) => Math.round(total(w.history.series(id, 'kwh', from, to)))
    const meters = (prefix, keys) => keys.map((key) => ({ key, meterId: prefix + key, kw: readings[prefix + key].kw, kwh: kwh(prefix + key) }))
    const byHour = Array.from({ length: 24 }, (_, hour) => ({ hour, kwh: 0 }))
    for (const x of w.history.series('mall', 'kwh', from, to)) byHour[Math.floor((x.t - 1 - dayStart(x.t - 1)) / 3600e3)].kwh += x.v
    res.json({
      from: iso(from), to: iso(to), scope: 'Common services only. Tenant supplies are not metered.', kw: readings.mall.kw, kwh: kwh('mall'),
      coolingTr: Math.round(w.energy.state.coolingKw / 3.517),
      systems: meters('MTR-SYS-', METER_SYSTEMS), levels: meters('MTR-LVL-', w.site.retail),
      byHour: byHour.map((x) => ({ hour: x.hour, kwh: Math.round(x.kwh) })),
      chillers: w.energy.state.chillers.map((c) => ({ id: c.id, ...readings[c.id], expectedCop: Math.round(c.expected * 100) / 100 })),
    })
  })
}
