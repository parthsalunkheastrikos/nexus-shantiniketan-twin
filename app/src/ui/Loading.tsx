import { LEVEL_KN, MALL_KN } from '../data/kannada'

const FLOORS = Object.entries(LEVEL_KN).reverse()
/** The building going up floor by floor while its geometry is computed. */
export function Loading() {
  return (
    <div role="status" className="fixed inset-0 z-50 grid place-items-center bg-paper">
      <div className="w-72">
        <div className="mb-6 flex flex-col-reverse gap-1" aria-hidden>
          {[...FLOORS].reverse().map(([id], i) => <i key={id} className="floor-rise block h-3 origin-left bg-brand" style={{ animationDelay: `${i * 130}ms`, opacity: 0.35 + i * 0.1 }} />)}
        </div>
        <p className="text-lead font-semibold">Nexus Shantiniketan</p>
        <p lang="kn" className="text-ink-2">{MALL_KN}</p>
        <p className="mt-3 text-ink-2">Building seven floors and 154 shops from the operational plan</p>
      </div>
    </div>
  )
}
