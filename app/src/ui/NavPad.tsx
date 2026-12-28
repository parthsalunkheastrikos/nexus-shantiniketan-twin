import { type ReactNode, useEffect, useState } from 'react'
import { isActive, useLive } from '../server/liveStore'
import { goView, useTwin } from '../state/store'
import { walkStart } from '../twin/walkControl'
import { useNav } from '../twin/nav/context'
import { press, resetView } from '../twin/nav/input'
import type { Held } from '../twin/nav/navigator'
import { navigator3d } from '../twin/nav/navigator'
import { wake } from '../twin/rig'

const G = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>
const cell = 'grid size-11 place-items-center rounded-sm transition-colors hover:bg-brand-wash active:bg-brand active:text-on-brand'

/** Works while held, and once per key press for people on the keyboard. */
function Hold({ k, tip, children }: { k: Held; tip: string; children: ReactNode }) {
  const stop = () => press(k, false)
  return (
    <button type="button" aria-label={tip} title={tip} className={`${cell} touch-none select-none`}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); press(k, true) }} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop} onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); press(k, true); setTimeout(stop, 180) } }}>{children}</button>
  )
}

/** Goes on by foot from the point in view, looking the same way. */
function walkHere() {
  const g = navigator3d.goal
  walkStart.from = { level: useTwin.getState().level, at: [g.x, -g.z], yaw: g.az }
  goView('walk')
}

/** Zoom, move or turn, top view and reset for people who do not know the gestures. Stays clear of open panels. */
export function NavPad({ right }: { right: number }) {
  const view = useTwin((s) => s.view), { drag, offer, close } = useNav(), moves = drag === 'auto' ? view === 'level' : drag === 'move'
  if (view === 'walk') return null
  return (
    <>
      <div role="group" aria-label="Move the view" className="panel absolute bottom-3 z-10 flex p-1" style={{ right: right + 12 }}>
        <div className="grid grid-cols-2">
          <Hold k="zoomIn" tip="Zoom in (+)"><G d="M12 5v14M5 12h14" /></Hold><Hold k="zoomOut" tip="Zoom out (-)"><G d="M5 12h14" /></Hold>
          <Hold k="turnLeft" tip="Turn left (Q)"><G d="M4 12a8 8 0 1 0 3-6.2M4 4v4.5h4.5" /></Hold><Hold k="turnRight" tip="Turn right (E)"><G d="M20 12a8 8 0 1 1-3-6.2M20 4v4.5h-4.5" /></Hold>
        </div>
        <div className="ml-1 flex flex-col border-l border-rule pl-1">
          <div role="group" aria-label="What dragging does" className="flex rounded-sm bg-well">
            {([['move', 'Move', 'Drag moves the floor'], ['turn', 'Turn', 'Drag turns the model (or hold Shift)']] as const).map(([k, label, tip]) => (
              <button key={k} type="button" title={tip} aria-pressed={(k === 'move') === moves} onClick={() => useNav.setState({ drag: k })} className={`h-11 px-3 font-medium transition-colors ${(k === 'move') === moves ? 'rounded-sm bg-brand text-on-brand' : 'hover:text-brand'}`}>{label}</button>
            ))}
          </div>
          <div className="flex justify-between">
            <button type="button" className={cell} aria-label="Look straight down (T)" title="Look straight down (T)" onClick={() => { navigator3d.topView(); wake(1500) }}><G d="M5 5h14v14H5zM12 5v14M5 12h14" /></button>
            <button type="button" className={cell} aria-label="Reset the view (0 or Home)" title="Reset the view (0 or Home)" onClick={resetView}><G d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></button>
            <button type="button" className={`${cell} text-lead font-semibold`} aria-label="How to move (?)" title="How to move (?)" onClick={() => useNav.setState((s) => ({ help: !s.help }))}>?</button>
          </div>
        </div>
      </div>
      {close && !offer && <button onClick={walkHere} className="panel absolute bottom-6 left-1/2 z-10 -translate-x-1/2 px-5 py-2.5 text-lead font-semibold hover:bg-brand hover:text-on-brand">Walk here</button>}
      {offer && <p role="status" className="pointer-events-none absolute bottom-32 left-1/2 z-10 -translate-x-1/2 rounded-sm bg-ink px-4 py-2 font-medium text-on-brand">{offer}</p>}
    </>
  )
}

const SEEN = 'twin-moves-seen'
const ROWS: [string, string, string][] = [
  ['Move', 'Press and drag', 'Drag with the left button'], ['Zoom', 'Two fingers up or down, or pinch', 'Scroll the wheel'], ['Turn', 'Two fingers sideways, or Shift and drag', 'Drag with the right button'],
]
/** Shown once on the first visit, and again with "?". Leads with the device in use. */
export function NavHint() {
  const { help } = useNav(), ready = useTwin((s) => s.ready), view = useTwin((s) => s.view), [first, setFirst] = useState(() => { try { return !localStorage.getItem(SEEN) } catch { return true } }), [pad, setPad] = useState(true)
  const panel = useTwin((s) => s.panel), busy = useLive((s) => s.incidents.some(isActive))
  useEffect(() => {
    // Whole notches of 100 or 120 come from a wheel; anything finer comes from fingers.
    const read = (e: WheelEvent) => setPad(!(e.deltaMode === 1 || (e.deltaX === 0 && Math.abs(e.deltaY) >= 100 && Math.abs(e.deltaY) % 20 === 0)))
    addEventListener('wheel', read, { passive: true })
    return () => removeEventListener('wheel', read)
  }, [])
  // Never on top of an alert or a story: those have the stage.
  const show = ready && view !== 'walk' && (help || (first && view === 'level' && panel === 'none' && !busy))
  if (!show) return null
  const close = () => { try { localStorage.setItem(SEEN, '1') } catch { /* private window: show it again next time */ } setFirst(false); useNav.setState({ help: false }) }
  return (
    <section aria-label="How to move" className="panel absolute bottom-32 left-1/2 z-20 w-[min(34rem,92vw)] -translate-x-1/2 p-4">
      <div className="flex items-baseline justify-between"><h2 className="text-lead font-semibold">Moving around</h2>
        <div role="group" aria-label="Device" className="flex rounded-sm bg-well text-fine">{[true, false].map((v) => <button key={String(v)} aria-pressed={pad === v} onClick={() => setPad(v)} className={`rounded-sm px-2.5 py-1 ${pad === v ? 'bg-brand text-on-brand' : ''}`}>{v ? 'Trackpad' : 'Mouse'}</button>)}</div></div>
      <dl className="mt-2 grid grid-cols-[4.5rem_1fr] gap-x-3 gap-y-1">{ROWS.map(([k, t, m]) => <div key={k} className="contents"><dt className="font-semibold text-brand">{k}</dt><dd>{pad ? t : m}</dd></div>)}</dl>
      <p className="mt-2 text-fine text-ink-2">{view === 'level' ? '' : 'Outside the building a plain drag turns it. '}Double-click goes closer. Click a shop to visit it, Esc goes back. Keys: arrows move, Q and E turn, + and - zoom, 0 resets.</p>
      <button onClick={close} className="mt-3 rounded-sm bg-brand px-4 py-1.5 font-medium text-on-brand hover:bg-brand-deep">Got it</button>
    </section>
  )
}
