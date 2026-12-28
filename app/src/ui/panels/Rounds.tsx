import { levelById } from '../../data/mall'
import { clockText } from '../../lib/format'
import { route, type Stop } from '../../lib/nav'
import { useLive } from '../../server/liveStore'
import type { Round } from '../../server/types'
import { goView, showPoint, useTwin } from '../../state/store'
import { Badge, Section } from '../bits'
import { row } from './LayerPanels'

/** Line through the checkpoints. It follows the public floor where it can and goes straight where the way is behind doors. */
function lineOf(r: Round): Stop[] {
  return r.checkpoints.flatMap((c, i): Stop[] => {
    const here = { level: c.level, at: c.at }, before = r.checkpoints[i - 1]
    if (!before) return [here]
    const walk = route({ level: before.level, at: before.at }, here)
    return walk ? [...walk.stops, here] : [here]
  })
}
export function showRound(r: Round) {
  const path = lineOf(r), levels = new Set(path.map((p) => p.level)), mid = r.checkpoints[Math.floor(r.checkpoints.length / 2)]
  if (levels.size > 1) goView('exploded'); else showPoint(mid.level, mid.at, 110)
  useTwin.setState({ focus: { ids: [], path, round: r.id } })
}
/** Running rounds, and the last finished one of each route, drawn in the twin on request. */
export function Rounds() {
  const all = useLive((s) => s.rounds), focus = useTwin((s) => s.focus)
  const last = [...all].sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt)).filter((r, i, l) => l.findIndex((x) => x.routeId === r.routeId) === i), shown = all.find((r) => r.id === focus?.round)
  if (!last.length) return null
  return (
    <Section title="Guard and technician rounds" aside="routes assumed">
      <ul className="-mx-2">{last.map((r) => (
        <li key={r.id}><button aria-pressed={shown?.id === r.id} onClick={() => (shown?.id === r.id ? useTwin.setState({ focus: null }) : showRound(r))} className={`${row} ${shown?.id === r.id ? 'bg-brand-wash' : ''}`}>
          <span className="min-w-0"><span className="block truncate font-medium">{r.name}</span><span className="num text-fine text-ink-2">{r.status === 'in-progress' ? 'Since' : 'Began'} {clockText(r.startedAt)}, {r.done} of {r.of} points</span></span>
          <span className="ml-auto">{r.missed > 0 ? <Badge tone="critical">{r.missed} missed</Badge> : <Badge tone={r.status === 'in-progress' ? 'brand' : 'ok'}>{r.status === 'in-progress' ? 'Under way' : 'Done'}</Badge>}</span>
        </button></li>
      ))}</ul>
      {shown && <ol className="mt-1 border-l-2 border-brand pl-3 text-fine">{shown.checkpoints.map((c, i) => <li key={c.id} className="flex justify-between gap-2 py-0.5"><span>{i + 1}. {c.label}, {levelById.get(c.level)!.name}</span><span className={`num ${c.status === 'missed' ? 'text-critical' : 'text-ink-2'}`}>{c.doneAt ? clockText(c.doneAt) : c.status === 'missed' ? 'missed' : `due ${clockText(c.dueAt)}`}</span></li>)}</ol>}
    </Section>
  )
}
