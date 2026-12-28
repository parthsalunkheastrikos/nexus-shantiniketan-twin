import { clockText, dayText } from '../../lib/format'
import { api } from '../../server/client'
import type { Scenario } from '../../server/types'
import { setPanel, useTwin } from '../../state/store'
import { Badge, Button, PanelHead, useAction } from '../bits'
import { showIncident, story } from '../../twin/director'
import { useFetch } from '../useFetch'
import { openIncident, Waiting } from './LayerPanels'

export async function playScenario(s: { id: string; story?: unknown }) {
  useTwin.setState({ follow: true })
  if (s.story) await api.sim({ speed: 60, paused: false })
  const r = await api.trigger(s.id, s.story ? { story: true } : { autoJump: true })
  if (s.story) story.running = r.incident.id
  useTwin.setState({ incidentId: r.incident.id, selected: null }); setPanel('incident')
  if (!s.story) showIncident(r.incident)
}

/** Each story disturbs the simulation. What follows is worked out from the readings, not from a script in the app. */
export function StoriesPanel() {
  const { data, again } = useFetch(api.scenarios, 'stories', 6000), a = useAction()
  const list = data?.scenarios ?? [], hero = list.find((s) => s.story), rest = list.filter((s) => s !== hero)
  const play = (s: Scenario) => a.run(async () => {
    if (s.activeIncidentId) { openIncident(s.activeIncidentId); return }
    await playScenario(s)
    again()
  })
  return (
    <>
      <PanelHead over="Simulated events" title="Demo stories" onClose={() => setPanel('none')} />
      {!data && <Waiting />}
      {hero && (
        <div className="mx-4 mb-3 rounded-sm bg-brand p-3 text-on-brand">
          <p className="text-lead leading-snug font-semibold">Saturday evening parking queue</p>
          <p className="mt-1">The barrier at Entry 2 stops at 18:29 and cars back up to the main road. Plays from 18:29 to 18:58 in about two minutes.</p>
          <button disabled={a.busy} onClick={() => void play(hero)} className="mt-3 rounded-sm bg-attention px-3 py-1.5 font-semibold text-ink hover:bg-sheet disabled:opacity-60">{hero.activeIncidentId ? 'Open the running story' : 'Play the story'}</button>
        </div>
      )}
      {a.note && <div className="px-4 pb-2">{a.note}</div>}
      <ul className="px-4 pb-4">{rest.map((s) => (
        <li key={s.id} className="border-t border-rule py-2.5">
          <div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="font-medium">{s.title}</p><p className="text-fine text-ink-2">{s.summary}</p></div><Button disabled={a.busy} onClick={() => void play(s)}>{s.activeIncidentId ? 'Open' : 'Play'}</Button></div>
          {!s.available && !s.activeIncidentId && s.availableAt && <p className="mt-1 text-fine text-attention-ink">Jumps the clock to {dayText(s.availableAt)}, {clockText(s.availableAt)}</p>}
          {s.activeIncidentId && <p className="mt-1"><Badge tone="brand">Running</Badge></p>}
        </li>
      ))}</ul>
      <div className="border-t border-rule px-4 py-3"><Button className="w-full" disabled={a.busy} onClick={() => void a.run(async () => { await api.reset(); useTwin.setState({ incidentId: null, focus: null, follow: true }); again() })}>Reset to Saturday 16:40</Button></div>
    </>
  )
}
