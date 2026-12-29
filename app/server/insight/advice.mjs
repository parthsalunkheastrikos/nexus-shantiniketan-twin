// The advisor: collects the cards the readings support, keeps what was approved, and says later whether it worked.
import { conflict, forbidden, notFound } from '../lib/errors.mjs'
import { iso, MIN } from '../lib/time.mjs'
import { mayActAs, roleName } from '../ops/roles.mjs'
import { SOURCES } from './advice-sources.mjs'

/** Security first, then lighting, power and the generators. */
export const AREAS = ['security', 'lighting', 'power', 'dg', 'parking', 'comfort', 'washrooms', 'crowd', 'tenants', 'footfall']
const URGENCY = { high: 0, medium: 1, low: 2 }
const AGAIN_AFTER = 7 * 24 * 60 * MIN // a finished task may be suggested again after a week

/**
 * @typedef {{ id: string, area: string, title: string, readings: { label: string, value: number|string, unit?: string }[], effect: string,
 *   role: string, dueAt: number, urgency: 'high'|'medium'|'low', rule: string, data?: object }} Draft `data` is what the later check needs
 */
export function createAdviceBook() {
  /** Approved cards by id. @type {Map<string, { card: Draft, approvedAt: number, approvedBy: string, ticketId: string, doneAt: number|null }>} */
  const records = new Map()
  return {
    records,
    /** What a shop approved, by `unit:card`. A shop only ever reaches its own. */ shops: new Map(),
    /** The task was completed: the simulation gets the change a person just reported. */
    done(w, ticket) {
      const record = records.get(ticket.adviceId)
      if (!record || record.ticketId !== ticket.id) return
      record.doneAt = w.t
      SOURCES[record.card.id.split(':')[0]].apply?.(w, record.card)
    },
  }
}

const who = (card) => ({ ...card, who: roleName(card.role) })

function approved(w, record) {
  const done = record.doneAt !== null
  return who({
    ...record.card, status: done ? 'done' : 'approved', ticketId: record.ticketId, approvedAt: record.approvedAt, approvedBy: record.approvedBy,
    ...(done && { doneAt: record.doneAt, outcome: SOURCES[record.card.id.split(':')[0]].check(w, record.card, record.doneAt) }),
  })
}

/** Every card: the new ones the data supports and the approved ones, ranked. */
export function advise(w) {
  const { records } = w.advice
  const cards = new Map()
  for (const source of Object.values(SOURCES)) for (const draft of source.make(w)) cards.set(draft.id, who({ ...draft, status: 'proposed' }))
  for (const [id, record] of records) {
    if (record.doneAt === null || w.t - record.doneAt < AGAIN_AFTER || !cards.has(id)) cards.set(id, approved(w, record))
  }
  const area = (c) => AREAS.indexOf(c.area)
  return [...cards.values()].sort((a, b) => area(a) - area(b) || URGENCY[a.urgency] - URGENCY[b.urgency] || a.dueAt - b.dueAt || a.id.localeCompare(b.id))
}

/** A person approves a card: that creates the task. */
export function approve(w, id, role) {
  const card = advise(w).find((c) => c.id === id)
  if (!card) throw notFound(`No advice ${id}`)
  if (card.status !== 'proposed') throw conflict(`${id} is already approved`)
  if (!mayActAs(role, card.role)) throw forbidden(`This advice belongs to ${card.who}`)
  const { status, who: name, ...draft } = card
  const ticket = w.tickets.create({
    kind: 'advice', title: card.title, detail: card.effect, priority: card.urgency === 'high' ? 'P1' : card.urgency === 'medium' ? 'P2' : 'P3', role: card.role,
    location: taskPlace(w, card), adviceId: id, slaMin: (card.dueAt - w.t) / MIN,
  })
  const record = { card: draft, approvedAt: w.t, approvedBy: role, ticketId: ticket.id, doneAt: null }
  w.advice.records.set(id, record)
  return approved(w, record)
}

function taskPlace(w, card) {
  const own = w.assetById.get(card.data?.assetId)
  const asset = own ?? w.assetById.get('MTR-MAIN') ?? w.assets[0]
  return { level: asset.level, at: asset.at, h: asset.h, label: card.data?.place ?? own?.label ?? 'Whole mall', zone: asset.zone ?? null, unitId: null, areaId: null, assetId: own?.id ?? null }
}

export const adviceView = ({ data, ...c }) => ({ ...c, dueAt: iso(c.dueAt), ...(c.approvedAt && { approvedAt: iso(c.approvedAt) }), ...(c.doneAt && { doneAt: iso(c.doneAt) }) })
