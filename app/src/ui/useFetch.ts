import { useEffect, useRef, useState } from 'react'
import { ApiFailure } from '../server/client'
import { useLive } from '../server/liveStore'

/** Reads an endpoint while the simulator is connected, and again every `every` ms. Keeps the last good answer. */
export function useFetch<T>(load: () => Promise<T>, key: string, every = 0): { data: T | null; error: string | null; again: () => void } {
  const [data, setData] = useState<T | null>(null), [error, setError] = useState<string | null>(null), [n, setN] = useState(0)
  const on = useLive((s) => s.link === 'live'), fn = useRef(load)
  fn.current = load
  useEffect(() => {
    if (!on) return
    let live = true
    const run = () => fn.current().then(
      (d) => { if (live) { setData(d); setError(null) } },
      (e: unknown) => { if (live) setError(e instanceof ApiFailure ? e.message : 'Could not read this.') },
    )
    void run()
    const t = every ? setInterval(() => void run(), every) : 0
    return () => { live = false; clearInterval(t) }
  }, [on, n, every, key])
  return { data, error, again: () => setN((x) => x + 1) }
}
