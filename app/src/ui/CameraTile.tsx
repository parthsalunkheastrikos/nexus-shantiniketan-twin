import { useEffect, useRef, useState } from 'react'
import { objectById } from '../data/mall'
import { clockText } from '../lib/format'
import { useLive, useReading } from '../server/liveStore'
import { select } from '../state/store'
import { TILE, tiles } from '../twin/tiles'
import { wake } from '../twin/rig'

/** A camera picture: the twin itself, drawn from where the camera hangs. Never presented as real video. */
export function CameraTile({ id, small = false, fill = false }: { id: string; small?: boolean; /** fill the parent instead of keeping 16:9 */ fill?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null), health = useReading(id)?.health, time = useLive((s) => s.clock?.time), o = objectById.get(id)
  const [ready, setReady] = useState(false)
  const down = health === 'offline' || health === 'tampered', basement = o?.kind === 'asset' && !!o.asset.meta?.basement
  useEffect(() => {
    const canvas = ref.current
    if (!canvas || down || basement) return
    setReady(false)
    const tile = { id, canvas, drawn: 0, onFirst: () => setReady(true) }
    tiles.add(tile)
    wake(900)
    return () => { tiles.delete(tile) }
  }, [id, down, basement])
  return (
    <figure className={`relative overflow-hidden rounded-sm bg-ink text-on-brand ${fill ? 'h-full' : ''}`}>
      <canvas ref={ref} width={TILE.w} height={TILE.h} className={fill ? 'block h-full w-full object-cover' : 'block aspect-video w-full'} aria-label={`Simulated view of ${id}`} />
      {!ready && !down && !basement && <p className="absolute inset-0 grid place-items-center bg-ink text-fine">Loading view</p>}
      {(down || basement) && <p className="absolute inset-0 grid place-items-center px-3 text-center">{basement ? 'Basement: not modelled, no view' : health === 'offline' ? 'No signal' : 'View blocked'}</p>}
      <figcaption className="absolute inset-x-0 bottom-0 flex items-baseline justify-between gap-2 bg-ink/75 px-2 py-0.5 text-fine">
        {small ? <button className="num font-medium underline-offset-2 hover:underline" onClick={() => select(id)}>{id}</button> : <span className="num font-medium">{id}</span>}
        <span className="num truncate opacity-90">{small ? 'Simulated' : 'Simulated view'}{time && !small ? ` ${clockText(time)}` : ''}</span>
      </figcaption>
    </figure>
  )
}
