import { useEffect, useState } from 'react'
import { api } from '../server/client'
import { useLive } from '../server/liveStore'
import type { History } from '../server/types'
import { Chart } from './Chart'

/** Stored history of one channel. Refreshes when a new quarter hour has been written. */
export function HistoryChart({ id, channel, label }: { id: string; channel: string; label: string }) {
  const quarter = useLive((s) => (s.clock ? Math.floor(s.clock.time / 9e5) : 0))
  const [h, setH] = useState<History | null>(null)
  useEffect(() => {
    if (!quarter) return
    let on = true
    api.history({ id, channel }).then((r) => { if (on) setH(r) }, () => { if (on) setH(null) })
    return () => { on = false }
  }, [id, channel, quarter])
  if (!h) return null
  return <Chart label={label} unit={h.unit} kind={h.kind} series={[{ name: label, points: h.points }]} />
}
