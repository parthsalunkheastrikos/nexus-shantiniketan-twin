import { type ReactNode, useEffect } from 'react'
import { MALL_KN } from '../data/kannada'
import { clockText, dayText } from '../lib/format'
import { connect, useLive } from '../server/liveStore'
import { SignOut } from '../ui/AuthGate'

/** Shared frame of the pages outside the twin. Narrow first: staff and visitors open them on a phone. */
export function Frame({ title, right, children, wide = false }: { title: string; right?: ReactNode; children: ReactNode; wide?: boolean }) {
  const clock = useLive((s) => s.clock), link = useLive((s) => s.link)
  useEffect(connect, [])
  useEffect(() => { document.title = `${title} | Nexus Shantiniketan` }, [title])
  return (
    <div className="scroll-thin h-full bg-paper">
      <header className="sticky top-0 z-10 border-b border-rule bg-sheet">
        <div className={`mx-auto flex items-center justify-between gap-3 px-4 py-2 ${wide ? 'max-w-6xl' : 'max-w-xl'}`}>
          <div><p className="brand-line leading-tight font-bold">Nexus Shantiniketan</p><p lang="kn" className="text-fine leading-tight text-ink-2">{MALL_KN}</p></div>
          {right}
          <p className="text-right leading-tight">{clock && link === 'live' ? <><span className="num font-semibold">{clockText(clock.time)}</span><span className="block text-fine text-ink-2">{dayText(clock.time)}</span></> : <span className="text-fine text-ink-2">Waiting for simulator</span>}</p>
        </div>
      </header>
      <main className={`mx-auto px-4 py-5 ${wide ? 'max-w-6xl' : 'max-w-xl'}`}>{children}</main>
      <footer className={`mx-auto px-4 pb-6 text-fine text-ink-2 ${wide ? 'max-w-6xl' : 'max-w-xl'}`}>Demonstration. All people, vehicles, tickets and readings are simulated. <SignOut /></footer>
    </div>
  )
}
