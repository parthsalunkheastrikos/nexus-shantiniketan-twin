// "What should we do?": S!a answers from the same cards as the What to do page.
import { advise } from '../insight/advice.mjs'
import { storeHealth } from '../insight/stores.mjs'
import { clockText, DAY, dayStart, dayText, HOUR, weekday } from '../lib/time.mjs'
import { peak } from '../sim/history.mjs'
import { overstayed } from '../sim/parking.mjs'
import { focusAsset, fmt, plural, row, whole } from './reply.mjs'

const open = (w) => advise(w).filter((c) => c.status === 'proposed')
const by = (c) => `by ${dayText(c.dueAt)} ${clockText(c.dueAt)}`
const list = (cards) => cards.map((c, i) => `${i + 1}. ${c.title} (${c.who.toLowerCase()}, ${by(c)}).`).join('\n')
const evidence = (cards) => cards.map((c) => row(c.title, c.who, by(c)))
const MORE = ' Approve them on the What to do page.'
const unit = (u) => ({ type: 'focusUnit', id: u.id, label: `Show ${u.name}` })

export function focus(q, w) {
  const cards = open(w)
  if (!cards.length) return { text: 'The readings support no recommendation right now.', evidence: [row('Open recommendations', 0)] }
  const top = cards.slice(0, 4)
  return { text: `${plural(cards.length, 'recommendation')}, security first.\n${list(top)}\n${MORE.trim()}`, evidence: evidence(top) }
}

export function weekend(q, w) {
  // The end of the coming Sunday.
  let end = dayStart(w.t) + DAY
  while (weekday(end - 1) !== 0) end += DAY
  const cards = open(w).filter((c) => c.dueAt <= end).slice(0, 5)
  const last = w.history.series('mall', 'people').filter((x) => x.t < dayStart(w.t) && [0, 6].includes(weekday(x.t)))
  const top = peak(last)
  const before = top ? ` On the last stored weekend the most people inside was ${whole(top.v)}, on ${dayText(top.t)} at ${clockText(top.t)}.` : ''
  return {
    text: `${cards.length ? `Before the weekend ends:\n${list(cards)}\n` : 'Nothing is due before the weekend ends.'}${before}`,
    evidence: [...(top ? [row('Most people inside last weekend', Math.round(top.v), `people, ${dayText(top.t)}`, 'mall', 'people')] : []), ...evidence(cards)],
  }
}

export function overstay(q, w) {
  const hours = Number(q.match(/(\d+)\s*hours?/)?.[1]) || w.rules.value('parking-overstay-hours')
  const long = overstayed(w.parking.state, w.t, hours)
  if (!long.length) return { text: `No visitor vehicle has been inside for ${hours} hours or more.`, evidence: [row('Overstays', 0)] }
  const zone = (v) => w.parking.state.zones.get(v.zoneId).name
  const inside = (v) => fmt((w.t - v.enteredAt) / HOUR)
  return {
    text: `${plural(long.length, 'visitor vehicle')} ${long.length === 1 ? 'has' : 'have'} been inside for ${hours} hours or more. The longest is ${long[0].plate} in ${zone(long[0])}, ${inside(long[0])} hours. Registered and pass vehicles are left out.`,
    evidence: long.slice(0, 10).map((v) => row(v.plate, `${inside(v)} hours`, `${zone(v)}, in at ${clockText(v.enteredAt)}`)),
    actions: [focusAsset(w.assetById.get(long[0].zoneId))],
  }
}

export function stores(q, w) {
  const [top, ...rest] = storeHealth(w).stores.filter((s) => s.score > 0).slice(0, 3)
  if (!top) return { text: 'No store stands out: none had a late request this week or fell behind the mall on visitors.', evidence: [row('Stores needing attention', 0)] }
  const why = (s) => [s.late && `${plural(s.late, 'request')} late this week`, s.comfort && plural(s.comfort, 'open comfort complaint'), (s.behind ?? 0) > 0 && `visitors ${fmt(s.behind)} points behind the mall`].filter(Boolean).join(', ')
  return {
    text: `${top.unit.name} needs attention first: ${why(top)}.${rest.length ? ` Then ${rest.map((s) => `${s.unit.name} (${why(s)})`).join('; ')}.` : ''} Visitor figures are modelled.`,
    evidence: [top, ...rest].map((s) => row(s.unit.name, why(s), undefined, s.unit.id)),
    actions: [top, ...rest].map((s) => unit(s.unit)),
  }
}

export function losing(q, w) {
  const { stores: all, mallPct } = storeHealth(w)
  const down = all.filter((s) => (s.behind ?? 0) > 0).sort((a, b) => b.behind - a.behind).slice(0, 5)
  if (mallPct === null) return { text: 'I need two full weeks of readings to compare.', evidence: [row('Weeks compared', 0)] }
  const signed = (v) => `${v >= 0 ? '+' : ''}${fmt(v)}%`
  if (!down.length) {
    const weakest = all.reduce((a, b) => (b.changePct < a.changePct ? b : a))
    return {
      text: `No store lost visitors against the mall, week on week. The weakest was ${weakest.unit.name}: ${signed(weakest.changePct)}, the mall ${signed(mallPct)}. Visitor figures are modelled.`,
      evidence: [row(weakest.unit.name, Math.round(weakest.changePct * 10) / 10, '% week on week', weakest.unit.id), row('Mall', Math.round(mallPct * 10) / 10, '% week on week', 'mall', 'entries')],
    }
  }
  return {
    text: `Against the mall (${signed(mallPct)} week on week), these fell behind most: ${down.map((s) => `${s.unit.name} (${signed(s.changePct)})`).join(', ')}. Visitor figures are modelled from head counts, not sales.`,
    evidence: down.map((s) => row(s.unit.name, Math.round(s.changePct * 10) / 10, '% week on week', s.unit.id)),
    actions: down.slice(0, 3).map((s) => unit(s.unit)),
  }
}

export function footfall(q, w) {
  const cards = open(w).filter((c) => ['footfall', 'crowd', 'parking', 'washrooms'].includes(c.area)).sort((a, b) => (b.area === 'footfall') - (a.area === 'footfall')).slice(0, 4)
  if (!cards.length) return { text: 'The readings show no quiet day, queue or full level to act on.', evidence: [row('Open recommendations', 0)] }
  return { text: `What the readings support:\n${list(cards)}\nThe effects are estimates.${MORE}`, evidence: evidence(cards) }
}

export function energy(q, w) {
  const cards = open(w).filter((c) => ['lighting', 'power'].includes(c.area))
  if (!cards.length) return { text: 'The readings show no lighting or plant waste to act on right now.', evidence: [row('Open energy recommendations', 0)] }
  return { text: `${cards.map((c, i) => `${i + 1}. ${c.title} (${c.who.toLowerCase()}, ${by(c)}). ${c.effect}`).join('\n')}\n${MORE.trim()}`, evidence: evidence(cards) }
}
