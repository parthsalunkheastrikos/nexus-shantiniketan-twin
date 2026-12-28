import { useEffect, useRef, useState } from 'react'
import { clockText, dayText, num, roleName } from '../../lib/format'
import { api } from '../../server/client'
import { useLive } from '../../server/liveStore'
import type { Rule } from '../../server/types'
import { setPanel, useTwin } from '../../state/store'
import { Badge, Button, PanelHead, useAction } from '../bits'
import { useFetch } from '../useFetch'

/** Glass Box: every threshold in plain words, with who changed it. A change acts on the next simulation step. */
export function RulesPanel() {
  const { data, again } = useFetch(() => api.rules(), 'rules'), incidentId = useTwin((s) => s.incidentId), fired = useLive((s) => s.incidents).find((i) => i.id === incidentId)?.rule?.id
  const groups = [...new Set(data?.rules.map((r) => r.category))]
  return (
    <>
      <PanelHead over="Glass Box" title="Rules and thresholds" onClose={() => setPanel(incidentId ? 'incident' : 'none')}><p className="text-ink-2">Nothing is hidden. Nexus can change every one.</p></PanelHead>
      {data ? groups.sort((a, b) => Number(data.rules.some((r) => r.category === b && r.id === fired)) - Number(data.rules.some((r) => r.category === a && r.id === fired))).map((g) => (
        <section key={g} className="border-t border-rule px-4 py-2"><h3 className="font-semibold first-letter:uppercase">{g}</h3>
          {data.rules.filter((r) => r.category === g).map((r) => <RuleRow key={r.id} rule={r} fired={r.id === fired} onChange={again} />)}
        </section>
      )) : <p className="px-4 pb-4 text-ink-2">Waiting for simulator.</p>}
    </>
  )
}
function RuleRow({ rule: r, fired, onChange }: { rule: Rule; fired: boolean; onChange: () => void }) {
  const [v, setV] = useState(r.threshold), a = useAction(), ref = useRef<HTMLDivElement>(null)
  useEffect(() => { setV(r.threshold) }, [r.threshold])
  useEffect(() => { if (fired) ref.current?.scrollIntoView({ block: 'nearest' }) }, [fired])
  const last = r.lastChanged
  return (
    <div ref={ref} className={`my-1 py-2 ${fired ? 'rounded-sm bg-attention-wash px-2' : ''}`}>
      <p className="flex items-baseline justify-between gap-2"><span className="font-medium">{r.name}</span>{fired && <Badge tone="attention">Raised this alert</Badge>}</p>
      <p className="text-fine text-ink-2">{r.logic}</p>
      <div className="mt-1 flex items-center gap-2">
        <input type="range" min={r.min} max={r.max} step={r.step} value={v} aria-label={`${r.name} threshold`} onChange={(e) => setV(Number(e.target.value))} className="min-w-0 flex-1 accent-brand" />
        <span className="num w-24 text-right">{num(v, 1)} {r.unit}</span>
      </div>
      {v !== r.threshold && <div className="mt-1 flex items-center gap-1.5"><Button kind="main" disabled={a.busy} onClick={() => void a.run(async () => { await api.setRule(r.id, { threshold: v, role: r.owner }); onChange() })}>Change as {roleName(r.owner).toLowerCase()}</Button><Button onClick={() => setV(r.threshold)}>Undo</Button></div>}
      <p className="mt-1 text-fine text-ink-3">{r.module}. {last ? `${roleName(last.role)} changed it from ${num(last.from, 1)} on ${dayText(last.at)}, ${clockText(last.at)}` : 'Default, never changed'}</p>{a.note}
    </div>
  )
}
