// Which store needs a call: visitors against the mall's own change, late requests and open comfort complaints.
import { DAY } from '../lib/time.mjs'
import { visitorReader } from './tenant.mjs'

const WEEK = 7 * DAY

/** Trading stores, the one that most needs attention first. */
export function storeHealth(w) {
  const read = visitorReader(w)
  const rows = w.mall.units.filter((u) => u.status === 'operational' && w.site.retail.includes(w.site.levelNear(u.level, w.site.retail))).map((unit) => {
    const now = read(unit, w.t - WEEK, w.t)
    const before = read(unit, w.t - 2 * WEEK, w.t - WEEK)
    return { unit, now, before, changePct: before ? (now / before - 1) * 100 : null }
  })
  const mall = (from) => w.history.summary('mall', 'entries', from, from + WEEK).reduce((s, h) => s + h.sum, 0)
  const before = mall(w.t - 2 * WEEK)
  const mallPct = before ? (mall(w.t - WEEK) / before - 1) * 100 : null
  const tickets = [...w.tickets.items.values()].filter((t) => t.unitId)
  for (const r of rows) {
    const own = tickets.filter((t) => t.unitId === r.unit.id)
    // Done late or still open past the time, raised in the last week.
    r.late = own.filter((t) => t.createdAt > w.t - WEEK && (t.closedAt ?? w.t) > t.dueAt).length
    r.comfort = own.filter((t) => t.status !== 'closed' && t.category === 'hvac').length
    r.behind = r.changePct === null || mallPct === null ? null : mallPct - r.changePct
    r.score = Math.max(0, r.behind ?? 0) + 5 * r.late + 3 * r.comfort
  }
  return { mallPct, stores: rows.sort((a, b) => b.score - a.score || a.unit.id.localeCompare(b.unit.id)) }
}
