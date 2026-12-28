import { LEVEL_KN } from '../data/kannada'
import { LEVELS } from '../data/mall'
import type { LevelId } from '../data/types'
import { num } from '../lib/format'
import { useLive } from '../server/liveStore'
import { goLevel, goView, useTwin } from '../state/store'
import { ExplodeIcon, MallIcon, WalkIcon } from './icons'

const NAMES: Record<LevelId, string> = { LG: 'Lower ground', UG: 'Upper ground', FF: 'First', SF: 'Second', TF: 'Third', '4F': 'Fourth', RF: 'Terrace' }
/** Level picker, stacked like the building, with the number of people on each floor. */
export function LevelRail() {
  const view = useTwin((s) => s.view), level = useTwin((s) => s.level)
  const readings = useLive((s) => s.readings)
  const people = (id: LevelId) => Object.entries(readings).reduce((sum, [k, r]) => (k.startsWith(`${id}-`) && typeof r.people === 'number' ? sum + r.people : sum), 0)
  const live = useLive((s) => s.link === 'live')
  const inside = view === 'level' || view === 'walk'
  return (
    <nav aria-label="Levels" className="panel absolute top-16 left-3 z-10 w-[9.75rem] p-1.5">
      <p className="flex justify-between px-2 pb-1 text-fine text-ink-3"><span>Floor</span>{live && <span>people</span>}</p>
      <ol className="flex flex-col-reverse gap-0.5">
        {LEVELS.map((l) => {
          const on = inside && level === l.id, n = people(l.id)
          return (
            <li key={l.id}>
              <button onClick={() => goLevel(l.id)} aria-current={on ? 'true' : undefined} title={LEVEL_KN[l.id]}
                className={`relative block w-full rounded-sm px-2 py-1.5 text-left transition-colors ${on ? 'bg-brand text-on-brand' : 'hover:bg-brand-wash'}`}>
                <span className="flex items-baseline justify-between gap-1">
                  <span className="font-medium">{NAMES[l.id]}</span>
                  <span className={`num text-fine ${on ? 'text-on-brand' : 'text-ink-3'}`}>{n ? <>{num(n)}<span className="sr-only"> people</span></> : null}</span>
                </span>
              </button>
            </li>
          )
        })}
      </ol>
      <div className="mt-1.5 flex flex-col gap-0.5 border-t border-rule pt-1.5">
        <ViewButton on={view === 'exterior'} onClick={() => goView('exterior')} icon={<MallIcon />} label="Whole mall" />
        <ViewButton on={view === 'exploded'} onClick={() => goView('exploded')} icon={<ExplodeIcon />} label="Exploded" />
        <ViewButton on={view === 'walk'} onClick={() => goView('walk')} icon={<WalkIcon />} label="Walk" />
      </div>
    </nav>
  )
}
function ViewButton({ on, onClick, icon, label }: { on: boolean; onClick: () => void; icon: React.ReactNode; label: string }) {
  return (
    <button onClick={onClick} aria-pressed={on} className={`flex items-center gap-2 rounded-sm px-2 py-1.5 transition-colors ${on ? 'bg-brand text-on-brand' : 'hover:bg-brand-wash'}`}>{icon}{label}</button>
  )
}
