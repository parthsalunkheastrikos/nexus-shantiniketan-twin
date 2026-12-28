import { useEffect, useMemo, useRef, useState } from 'react'
import { ASSETS, levelById } from '../data/mall'
import { CAMERAS, firstWall } from '../data/views'
import { clockText, num } from '../lib/format'
import { isActive, useLive } from '../server/liveStore'
import { select, useTwin } from '../state/store'
import { Badge, Button, field } from './bits'
import { CameraTile } from './CameraTile'
import { CloseIcon } from './icons'
import { openIncident } from './panels/LayerPanels'

const SIZES = [2, 3, 4] as const
const NVRS = ASSETS.filter((a) => a.type === 'nvr')
/** What was on the wall stays there between visits. */
let kept: string[] | null = null

/** Every camera from every recorder on one screen. The camera of an open alert comes to the first place by itself. */
export function VideoWall() {
  const open = useTwin((s) => s.wall)
  return open ? <Wall /> : null
}
function Wall() {
  const ref = useRef<HTMLDialogElement>(null), [size, setSize] = useState<2 | 3 | 4>(3), [slots, setSlots] = useState<string[]>(() => kept ?? firstWall(16)), [active, setActive] = useState<number | null>(null)
  const incidents = useLive((s) => s.incidents), time = useLive((s) => s.clock?.time), ok = useLive((s) => s.readings.mall?.camerasOk)
  const alert = useMemo(() => incidents.filter((i) => isActive(i) && i.cameraIds.length && i.status !== 'developing').sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt))[0], [incidents])
  useEffect(() => { ref.current?.showModal() }, [])
  useEffect(() => { kept = slots }, [slots])
  const close = () => useTwin.setState({ wall: false })
  // The alerting cameras go first, the rest keep their order. Nothing is lost: when the alert ends, the wall is as it was.
  const lead = alert ? alert.cameraIds.slice(0, size === 2 ? 2 : 3) : [], shown = [...lead, ...slots.filter((id) => !lead.includes(id))].slice(0, size * size)
  const put = (id: string) => { const at = active === null ? 0 : slots.indexOf(shown[active]); setSlots((s) => { const n = s.filter((x) => x !== id); n.splice(Math.max(0, at), at >= 0 && s.length > n.length ? 0 : 1, id); return [...n, ...firstWall(16).filter((x) => !n.includes(x))].slice(0, 16) }); setActive(null) }
  return (
    <dialog ref={ref} onClose={close} aria-label="Video wall" className="m-0 h-dvh max-h-none w-dvw max-w-none bg-ink p-0 text-on-brand">
      <div className="flex h-full flex-col">
        <header className="flex flex-wrap items-center gap-x-5 gap-y-1 px-3 py-2">
          <h2 className="text-lead font-semibold">Video wall</h2>
          <p className="num text-fine opacity-85">{typeof ok === 'number' ? `${num(ok)} of 517 cameras up, 9 recorders` : 'Waiting for simulator'}{time && `, ${clockText(time)}`}</p>
          <Badge tone="attention">Simulated views, drawn from the twin</Badge>
          <div role="group" aria-label="Pictures" className="ml-auto flex rounded-sm bg-[oklch(0.36_0.07_325)]">{SIZES.map((n) => <button key={n} aria-pressed={size === n} onClick={() => { setSize(n); setActive(null) }} className={`num rounded-sm px-3 py-1.5 font-medium ${size === n ? 'bg-attention text-ink' : ''}`}>{n} × {n}</button>)}</div>
          <button aria-label="Close the wall" onClick={close} className="rounded-sm p-2 hover:bg-[oklch(0.36_0.07_325)]"><CloseIcon /></button>
        </header>
        <ul className="grid min-h-0 flex-1 gap-1 px-1 pb-1" style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${size}, minmax(0, 1fr))` }}>
          {shown.map((id, i) => <WallTile key={id} id={id} picked={active === i} alert={lead.includes(id) ? alert!.title : null} onPick={() => setActive(active === i ? null : i)} onTwin={() => { close(); select(id) }} onIncident={() => { close(); openIncident(alert!.id) }} />)}
        </ul>
        {active !== null && <Picker taken={shown} onPick={put} onClose={() => setActive(null)} />}
      </div>
    </dialog>
  )
}
function WallTile({ id, picked, alert, onPick, onTwin, onIncident }: { id: string; picked: boolean; alert: string | null; onPick: () => void; onTwin: () => void; onIncident: () => void }) {
  const cam = CAMERAS.find((c) => c.id === id)
  return (
    <li className={`group relative min-h-0 overflow-hidden rounded-sm ${alert ? 'outline-3 -outline-offset-3 outline-critical' : picked ? 'outline-3 -outline-offset-3 outline-attention' : ''}`}>
      <CameraTile id={id} fill />
      <button onClick={onPick} aria-pressed={picked} aria-label={`Change ${id}`} className="absolute inset-0" />
      <p className="pointer-events-none absolute top-0 left-0 bg-ink/75 px-2 py-0.5 text-fine">{cam && `${levelById.get(cam.level)!.name}, ${cam.label.replace(/ \d+$/, '')}, ${String(cam.meta?.nvr)}`}</p>
      {alert ? <button onClick={onIncident} className="absolute top-0 right-0 bg-critical px-2 py-1 text-left text-fine font-semibold hover:underline">{alert}</button>
        : <button onClick={onTwin} className="absolute top-0 right-0 bg-ink/75 px-2 py-0.5 text-fine opacity-0 group-hover:opacity-100 focus-visible:opacity-100">Show in the twin</button>}
    </li>
  )
}
function Picker({ taken, onPick, onClose }: { taken: string[]; onPick: (id: string) => void; onClose: () => void }) {
  const [nvr, setNvr] = useState(''), [text, setText] = useState('')
  const hits = CAMERAS.filter((c) => !taken.includes(c.id) && !c.meta?.basement && (!nvr || c.meta?.nvr === nvr) && (!text || `${c.id} ${c.label} ${levelById.get(c.level)!.name}`.toLowerCase().includes(text.toLowerCase()))).slice(0, 40)
  return (
    <section aria-label="Choose a camera" className="bg-sheet p-3 text-ink">
      <div className="flex flex-wrap items-center gap-2"><p className="font-medium">Put another camera here</p>
        <select aria-label="Recorder" value={nvr} onChange={(e) => setNvr(e.target.value)} className={`${field} w-72!`}><option value="">All 9 recorders</option>{NVRS.map((n) => <option key={n.id} value={n.id}>{n.label}</option>)}</select>
        <input autoFocus aria-label="Search cameras" placeholder="Camera, place or floor" value={text} onChange={(e) => setText(e.target.value)} className={`${field} w-56!`} /><Button className="ml-auto" onClick={onClose}>Cancel</Button></div>
      <ul className="scroll-thin mt-2 flex max-h-24 flex-wrap gap-1">{hits.map((c) => <li key={c.id}><button onClick={() => onPick(c.id)} className="num rounded-sm bg-well px-2 py-1 text-fine hover:bg-brand hover:text-on-brand">{c.id}, {c.label.replace(/ \d+$/, '')}, {c.level}</button></li>)}{!hits.length && <li className="text-ink-2">No camera matches.</li>}</ul>
      <p className="mt-1 text-fine text-ink-2">Basement cameras are left out: the basements have no model to draw.</p>
    </section>
  )
}
