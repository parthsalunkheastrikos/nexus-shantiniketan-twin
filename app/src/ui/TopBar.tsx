import { MALL_KN } from '../data/kannada'
import { api } from '../server/client'
import { useLive } from '../server/liveStore'
import { type Mode, setMode, useTwin } from '../state/store'
import { clockText, dayText } from '../lib/format'
import { PauseIcon, PlayIcon, SearchIcon } from './icons'

export const MODES: { id: Mode; label: string }[] = [
  { id: 'command', label: 'Command centre' }, { id: 'video', label: 'Security' }, { id: 'energy', label: 'Building' }, { id: 'parking', label: 'Parking' },
  { id: 'tenants', label: 'Tenants' }, { id: 'washrooms', label: 'Washrooms' }, { id: 'crowd', label: 'Crowd' },
]
export function TopBar() {
  const mode = useTwin((s) => s.mode)
  return (
    <header className="absolute inset-x-0 top-0 z-20 flex h-13 items-stretch gap-4 border-b border-rule bg-sheet px-3">
      <div className="flex w-[9.75rem] shrink-0 flex-col justify-center leading-none">
        <span className="brand-line text-lead leading-none font-bold whitespace-nowrap">Nexus Shantiniketan</span>
        <span lang="kn" className="mt-1 text-fine leading-none whitespace-nowrap text-ink-2">{MALL_KN}</span>
      </div>
      <nav aria-label="Systems" className="flex min-w-0 items-stretch max-md:flex-1 max-md:overflow-x-auto">
        {MODES.map((m) => (
          <button key={m.id} onClick={() => setMode(m.id)} aria-current={mode === m.id ? 'page' : undefined}
            className={`relative px-2.5 font-medium whitespace-nowrap transition-colors xl:px-3 ${mode === m.id ? 'text-brand after:absolute after:inset-x-2 after:bottom-0 after:h-[3px] after:bg-brand' : 'text-ink-2 hover:text-ink'}`}>{m.label}</button>
        ))}
        <a href="/advice" className="flex items-center px-2.5 max-md:order-first font-medium whitespace-nowrap text-ink-2 hover:text-ink xl:px-3">What to do</a>
      </nav>
      <button onClick={() => useTwin.setState({ searchOpen: true })} className="my-2 ml-auto flex w-56 min-w-0 shrink max-md:hidden items-center gap-2 rounded-sm bg-well px-3 text-ink-2 hover:bg-brand-wash">
        <SearchIcon /><span className="truncate">Store, unit, camera, plate</span><kbd className="ml-auto text-fine whitespace-nowrap">Ctrl K</kbd>
      </button>
      <ClockControl />
    </header>
  )
}
function ClockControl() {
  const clock = useLive((s) => s.clock), link = useLive((s) => s.link)
  if (!clock || link !== 'live') return <p className="flex w-44 items-center justify-end gap-2 text-fine text-ink-2 max-md:hidden"><i className="size-2 shrink-0 rounded-full bg-attention" />{link === 'lost' ? 'Simulator lost, retrying' : 'Waiting for simulator'}</p>
  return (
    <div className="flex items-center gap-2 max-md:hidden">
      <p className="text-right leading-tight"><span className="num block text-lead leading-none font-semibold">{clockText(clock.time)}</span><span className="text-fine text-ink-2">{dayText(clock.time)}</span></p>
      <button aria-label={clock.paused ? 'Resume the simulated clock' : 'Pause the simulated clock'} onClick={() => void api.sim({ paused: !clock.paused })} className="rounded-sm p-1.5 hover:bg-brand-wash">{clock.paused ? <PlayIcon /> : <PauseIcon />}</button>
      <div role="group" aria-label="Clock speed" className="flex rounded-sm bg-well p-0.5 text-fine">
        {([1, 10, 60] as const).map((s) => <button key={s} aria-pressed={clock.speed === s} onClick={() => void api.sim({ speed: s, paused: false })} className={`num rounded-sm px-1.5 py-1 ${clock.speed === s ? 'bg-brand text-on-brand' : 'hover:bg-brand-wash'}`}>{s}×</button>)}
      </div>
    </div>
  )
}
