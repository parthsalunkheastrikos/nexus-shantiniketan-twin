import { useLive } from '../server/liveStore'
import { goLevel, type Panel, setPanel, useTwin } from '../state/store'
import { SignOut } from './AuthGate'

const TOOLS: [Panel, string][] = [['stories', 'Demo stories'], ['assistant', 'Ask S!a'], ['management', 'Management'], ['rules', 'Rules']]

/** Always visible: what is real here and what is not, and the tools that belong to no single layer. */
export function StatusBar() {
  const view = useTwin((s) => s.view), panel = useTwin((s) => s.panel), tour = useTwin((s) => s.tour), link = useLive((s) => s.link)
  return (
    <footer className="absolute bottom-3 left-3 z-10 flex max-w-[45rem] flex-col items-start gap-1.5">
      <nav aria-label="Tools" className="panel flex p-1">
        {TOOLS.map(([id, label]) => <button key={id} aria-pressed={panel === id} onClick={() => setPanel(panel === id ? 'none' : id)} className={`rounded-sm px-2.5 py-2 font-medium whitespace-nowrap transition-colors ${panel === id ? 'bg-brand text-on-brand' : 'hover:bg-brand-wash'}`}>{label}</button>)}
        <button aria-pressed={tour} onClick={() => useTwin.setState({ tour: !tour })} className={`rounded-sm px-2.5 py-2 font-medium transition-colors ${tour ? 'bg-brand text-on-brand' : 'hover:bg-brand-wash'}`}>Tour</button>
      </nav>
      <p className="rounded-sm bg-sheet/90 px-2 py-0.5 text-fine text-ink-2">Layout from the Feb-2024 operational plan. {link === 'live' ? 'All telemetry is simulated.' : 'No telemetry: the simulator is not connected.'} <SignOut className="pointer-events-auto ml-1" /></p>
      {view === 'exterior' && panel === 'none' && !tour && <button onClick={() => goLevel('UG')} className="panel fixed bottom-6 left-1/2 -translate-x-1/2 px-5 py-2.5 text-lead font-semibold hover:bg-brand hover:text-on-brand">Go inside <kbd className="ml-2 text-fine font-normal opacity-70">Enter</kbd></button>}
    </footer>
  )
}
