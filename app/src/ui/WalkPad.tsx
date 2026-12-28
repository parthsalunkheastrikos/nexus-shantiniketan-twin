import type { ReactNode } from 'react'
import { goLevel, useTwin } from '../state/store'
import { walkKeys } from '../twin/walkControl'
import { wake } from '../twin/rig'

const btn = 'grid size-12 touch-none place-items-center rounded-sm select-none hover:bg-brand-wash active:bg-brand active:text-on-brand'
const Arrow = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>
function Key({ code, tip, children }: { code: string; tip: string; children: ReactNode }) {
  const set = (on: boolean) => { if (on) walkKeys.add(code); else walkKeys.delete(code); wake(300) }
  return <button type="button" aria-label={tip} title={tip} className={btn} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); set(true) }} onPointerUp={() => set(false)} onPointerCancel={() => set(false)} onContextMenu={(e) => e.preventDefault()}
    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); set(true); setTimeout(() => set(false), 300) } }}>{children}</button>
}
/** Everything needed to walk without knowing any key. */
export function WalkPad() {
  const view = useTwin((s) => s.view), level = useTwin((s) => s.level)
  if (view !== 'walk') return null
  return (
    <>
      <div className="panel absolute top-16 left-1/2 z-10 flex -translate-x-1/2 items-center gap-4 py-1.5 pr-1.5 pl-4">
        <p>Click a place on the floor to walk there. Drag to look around.</p>
        <button onClick={() => goLevel(level)} className="rounded-sm bg-brand px-4 py-2 font-medium whitespace-nowrap text-on-brand hover:bg-brand-deep">Stop walking</button>
      </div>
      <div role="group" aria-label="Walk" className="panel absolute right-3 bottom-3 z-10 grid grid-cols-3 p-1">
        <Key code="KeyQ" tip="Look left (Q)"><Arrow d="M4 12a8 8 0 1 0 3-6.2M4 4v4.5h4.5" /></Key><Key code="KeyW" tip="Forward (W or up)"><Arrow d="m6 14 6-6 6 6" /></Key><Key code="KeyE" tip="Look right (E)"><Arrow d="M20 12a8 8 0 1 1-3-6.2M20 4v4.5h-4.5" /></Key>
        <Key code="KeyA" tip="Step left (A or left)"><Arrow d="m14 6-6 6 6 6" /></Key><Key code="KeyS" tip="Back (S or down)"><Arrow d="m6 10 6 6 6-6" /></Key><Key code="KeyD" tip="Step right (D or right)"><Arrow d="m10 6 6 6-6 6" /></Key>
      </div>
    </>
  )
}
