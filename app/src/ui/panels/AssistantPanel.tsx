import { useEffect, useRef, useState } from 'react'
import { num } from '../../lib/format'
import { api } from '../../server/client'
import type { Answer } from '../../server/types'
import { useZones } from '../../server/zones'
import { goLevel, select, setPanel, showPoint, useTwin } from '../../state/store'
import { LEVEL_IDS } from '../../data/mall'
import { Badge, Button, field, PanelHead, useAction } from '../bits'
import { Chart } from '../Chart'
import { useFetch } from '../useFetch'
import { openIncident } from './LayerPanels'
import { ReportView } from './ReportView'

/** Answers stay while the panel is closed, so that a look at the twin does not lose the conversation. */
let kept: Answer[] = []

export function AssistantPanel() {
  const { data: about } = useFetch(api.assistant, 'assistant'), [log, setLog] = useState<Answer[]>(kept), [text, setText] = useState(''), a = useAction(), end = useRef<HTMLDivElement>(null)
  useEffect(() => { end.current?.previousElementSibling?.scrollIntoView({ block: 'start' }) }, [log])
  const ask = (question: string) => {
    if (question.trim().length < 2) return
    void a.run(async () => {
      const answer = await api.ask(question.trim())
      kept = [...kept, answer].slice(-12)
      setLog(kept); setText('')
      // The first thing it points at is shown straight away; the rest stay as buttons.
      if (answer.answered && answer.actions[0]) act(answer.actions[0])
    })
  }
  return (
    <>
      <PanelHead over="Rule-based, works offline, no language model" title="Ask S!a" onClose={() => setPanel('none')} />
      <div className="space-y-5 px-4 pb-3">
        {!log.length && <Suggestions list={about?.suggestions.slice(0, 8) ?? []} onPick={ask} />}
        {log.map((x, i) => <Reply key={x.askedAt + String(i)} answer={x} onAsk={ask} />)}
        <div ref={end} />
      </div>
      <form className="sticky bottom-0 flex gap-2 border-t border-rule bg-sheet p-3" onSubmit={(e) => { e.preventDefault(); ask(text) }}>
        <label className="min-w-0 flex-1"><span className="sr-only">Your question</span><input value={text} onChange={(e) => setText(e.target.value)} maxLength={300} placeholder="Why was the food court warm?" className={field} /></label>
        <Button type="submit" kind="main" disabled={a.busy}>Ask</Button>
      </form>
      {a.note && <div className="px-4 pb-3">{a.note}</div>}
    </>
  )
}

function act(x: Answer['actions'][number]) {
  if (x.type === 'openIncident') { openIncident(x.id); return }
  if (x.type === 'focusLevel') { const l = LEVEL_IDS.find((id) => id === x.id); if (l) goLevel(l) }
  else if (x.type === 'focusZone') { const z = useZones.getState().zones.find((q) => q.id === x.id); if (z) showPoint(z.level, z.centre, 80) }
  else select(x.id)
  useTwin.setState({ panel: 'assistant' })
}

const Suggestions = ({ list, onPick }: { list: string[]; onPick: (q: string) => void }) => (
  <ul className="space-y-1">{list.map((q) => <li key={q}><button onClick={() => onPick(q)} className="w-full rounded-sm bg-well px-3 py-1.5 text-left hover:bg-brand-wash">{q}</button></li>)}</ul>
)

function Reply({ answer: x, onAsk }: { answer: Answer; onAsk: (q: string) => void }) {
  return (
    <article className="scroll-mt-3">
      <p className="font-semibold text-brand">{x.question}</p>
      <p className="mt-1 whitespace-pre-line">{x.text}</p>
      {x.actions.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{x.actions.map((k) => <Button key={k.type + k.id} onClick={() => act(k)}>{k.label}</Button>)}</div>}
      {x.charts.map((c) => <div key={c.title} className="mt-3"><Chart label={c.title} unit={c.unit} series={c.series} band={c.band} />{c.band && <p className="text-fine text-ink-2">Shaded: {c.band.label}</p>}</div>)}
      {x.evidence.length > 0 && (
        <details className="mt-2"><summary className="cursor-pointer text-ink-2">Evidence, {x.evidence.length} readings</summary>
          <dl className="mt-1">{x.evidence.map((e) => <div key={e.label} className="flex justify-between gap-3 border-t border-rule py-1"><dt className="text-ink-2">{e.label}</dt><dd className="num text-right">{typeof e.value === 'number' ? num(e.value, 1) : e.value} {e.unit}</dd></div>)}</dl>
        </details>
      )}
      {x.report && <div className="mt-3"><ReportView report={x.report} /></div>}
      {!x.answered && x.suggestions && <div className="mt-2"><Suggestions list={x.suggestions.slice(0, 4)} onPick={onAsk} /></div>}
      <p className="mt-2"><Badge>Worked out from simulated data</Badge></p>
    </article>
  )
}
