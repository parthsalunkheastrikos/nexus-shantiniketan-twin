import { num } from '../../lib/format'
import { api } from '../../server/client'
import { isActive, useLive } from '../../server/liveStore'
import { useTwin } from '../../state/store'
import { Badge, Button, Figure, Section, useAction } from '../bits'
import { CameraTile } from '../CameraTile'
import { useFetch } from '../useFetch'
import { openIncident, row, Waiting } from './LayerPanels'
import { playScenario } from './StoriesPanel'

const SECURITY = new Set(['security', 'safety', 'crowd'])

/** What the video analytics see now, and each thing they watch for with its rule. */
export function SecurityWatch() {
  const { data, error } = useFetch(api.analytics, 'analytics', 4000), a = useAction()
  const active = useLive((s) => s.incidents).filter((i) => SECURITY.has(i.category) && isActive(i) && i.status !== 'developing')
  const lead = active[active.length - 1]
  return (
    <>
      <div className="grid grid-cols-3 gap-3 px-4 pb-3">
        <Figure value={num(active.length)} label="security alerts open" tone={active.length ? 'critical' : undefined} />
        <Figure value={data ? num(data.camerasOk) : '-'} label={`of ${data ? num(data.cameras) : 517} cameras up`} />
        <Figure value={data ? num(data.analytics.reduce((s, x) => s + x.count24h, 0)) : '-'} label="detections in 24 h" />
      </div>
      {lead && (
        <Section title="Live alert">
          <button className={`${row} -mx-2 mb-1.5`} onClick={() => openIncident(lead.id)}><Badge tone="critical">{lead.severity}</Badge><span className="font-medium">{lead.title}</span></button>
          {lead.cameraIds[0] && <CameraTile key={lead.cameraIds[0]} id={lead.cameraIds[0]} />}
        </Section>
      )}
      <Section title="What the AI watches for" aside="in 24 h">
        {!data && !error && <Waiting />}
        <ul>{data?.analytics.map((x) => (
          <li key={x.name} className="border-b border-rule py-2 last:border-0">
            <p className="flex items-baseline gap-2"><span className="font-medium">{x.name}</span><span className="num ml-auto text-ink-2">{num(x.count24h)}</span>
              {x.scenarioId && <Button disabled={a.busy} onClick={() => void a.run(async () => { if (x.activeIncidentId) openIncident(x.activeIncidentId); else await playScenario({ id: x.scenarioId! }) })}>{x.activeIncidentId ? 'Open' : 'Test'}</Button>}</p>
            <p className="text-fine text-ink-2">{x.logic}</p>
          </li>
        ))}</ul>
        {a.note}
        <Button className="mt-2 w-full" onClick={() => useTwin.setState({ panel: 'rules' })}>Change a rule</Button>
      </Section>
    </>
  )
}
