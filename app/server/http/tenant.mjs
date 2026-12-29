// Tenant portal, second part: footfall insights and customer parking validation.
import { INSIGHT_DAYS, INSIGHT_MIN, tenantInsights } from '../insight/tenant.mjs'
import { badRequest } from '../lib/errors.mjs'
import { DAY, iso } from '../lib/time.mjs'
import { approveShop, finishShop, shopAdvice, shopView } from '../insight/shop.mjs'
import { validationView } from '../ops/validation.mjs'
import { tradingUnit } from './operations.mjs'
import { body, plate, query, text, time } from './validate.mjs'

const MAX_BILL = 1_000_000

/** @param {import('express').Router} api @param {import('./app.mjs').Context} ctx */
export function tenantInsightRoutes(api, ctx) {
  api.get('/tenant/:unitId/insights', (req, res) => {
    const unit = tradingUnit(ctx, req)
    const { w } = ctx
    const q = query(req, ['from', 'to'])
    const range = w.history.range()
    const to = time(q.to, 'to', w.t)
    const from = time(q.from, 'from', Math.max(range.from, to - INSIGHT_DAYS * DAY))
    if (to > w.t) throw badRequest('The window must be in the past')
    if (from < range.from) throw badRequest(`Insights start at ${iso(range.from)}`)
    if (to - from < INSIGHT_MIN) throw badRequest('Ask for at least one hour')
    res.json({ insights: tenantInsights(w, unit, from, to) })
  })

  api.get('/tenant/:unitId/advice', (req, res) => {
    const unit = tradingUnit(ctx, req)
    query(req, [])
    const { cards, ...rest } = shopAdvice(ctx.w, unit)
    res.json({ shop: { ...rest, cards: cards.map(shopView) } })
  })
  api.post('/tenant/:unitId/advice/:card/approve', (req, res) => {
    const card = approveShop(ctx.w, tradingUnit(ctx, req), req.params.card)
    ctx.stream.publish()
    res.status(201).json({ advice: shopView(card) })
  })
  api.post('/tenant/:unitId/advice/:card/done', (req, res) => {
    res.json({ advice: shopView(finishShop(ctx.w, tradingUnit(ctx, req), req.params.card)) })
  })

  api.get('/tenant/:unitId/validations', (req, res) => {
    const unit = tradingUnit(ctx, req)
    query(req, [])
    const { list, ...counts } = ctx.w.validation.of(unit.id)
    res.json({ ...counts, minimumBill: ctx.w.rules.value('tenant-validation-spend'), validations: list.map((v) => validationView(ctx.w, v)) })
  })
  api.post('/tenant/:unitId/validations', (req, res) => {
    const unit = tradingUnit(ctx, req)
    const b = body(req, ['plate', 'billNo', 'amount'])
    if (typeof b.amount !== 'number' || !Number.isFinite(b.amount) || b.amount <= 0 || b.amount > MAX_BILL) throw badRequest(`amount must be a number above 0 and up to ${MAX_BILL}`)
    const item = ctx.w.validation.validate({ unitId: unit.id, plate: plate(b.plate), billNo: text(b.billNo, 'billNo', { max: 30 }), amount: b.amount })
    res.status(201).json({ validation: validationView(ctx.w, item) })
  })
}
