import { type ButtonHTMLAttributes, type ReactNode, useState } from 'react'
import { ApiFailure } from '../server/client'
import { CloseIcon } from './icons'

export function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return <section className="border-t border-rule px-4 py-3"><div className="mb-1.5 flex items-baseline justify-between gap-2"><h3 className="font-semibold">{title}</h3>{aside && <span className="text-fine text-ink-2">{aside}</span>}</div>{children}</section>
}
export function PanelHead({ over, title, kn, onClose, children }: { over: ReactNode; title: string; kn?: string; onClose: () => void; children?: ReactNode }) {
  return (
    <header className="flex items-start gap-2 px-4 pt-3.5 pb-3">
      <div className="min-w-0 flex-1">
        <p className="text-fine text-ink-2">{over}</p>
        <h2 className="text-title font-semibold">{title}</h2>
        {kn && <p lang="kn" className="text-lead leading-snug text-ink-2">{kn}</p>}
        {children}
      </div>
      <button aria-label="Close" onClick={onClose} className="-mr-1.5 rounded-sm p-1.5 text-ink-2 hover:bg-brand-wash hover:text-ink"><CloseIcon /></button>
    </header>
  )
}
export function Facts({ rows }: { rows: [string, ReactNode][] }) {
  return <dl className="grid grid-cols-[6.5rem_1fr] gap-x-2 gap-y-0.5">{rows.map(([k, v]) => <div key={k} className="contents"><dt className="text-ink-2">{k}</dt><dd className="num">{v}</dd></div>)}</dl>
}
type Tone = 'plain' | 'ok' | 'attention' | 'critical' | 'brand'
const BADGE: Record<Tone, string> = { plain: 'bg-well text-ink-2', ok: 'bg-ok-wash text-ok', attention: 'bg-attention-wash text-attention-ink', critical: 'bg-critical-wash text-critical', brand: 'bg-brand-wash text-brand' }
export const Badge = ({ tone = 'plain', children }: { tone?: Tone; children: ReactNode }) => <span className={`inline-block rounded-sm px-1.5 py-0.5 text-fine leading-tight font-medium whitespace-nowrap ${BADGE[tone]}`}>{children}</span>
export const Assumed = () => <Badge>Assumed</Badge>

const KIND = { main: 'bg-brand text-on-brand hover:bg-brand-deep disabled:bg-ink-3', quiet: 'bg-well text-ink hover:bg-brand-wash disabled:text-ink-3', stop: 'bg-critical-wash text-critical hover:bg-critical hover:text-on-brand' } as const
export function Button({ kind = 'quiet', className = '', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: keyof typeof KIND }) {
  return <button type="button" {...p} className={`rounded-sm px-3 py-1.5 font-medium transition-colors disabled:cursor-default ${KIND[kind]} ${className}`} />
}
export const field = 'w-full rounded-sm border border-rule bg-sheet px-2.5 py-1.5 text-ink placeholder:text-ink-3'

export function Figure({ value, unit, label, tone }: { value: ReactNode; unit?: string; label: string; tone?: 'attention' | 'critical' }) {
  return <div className="min-w-0"><p className={`num text-title leading-none font-semibold ${tone === 'critical' ? 'text-critical' : tone === 'attention' ? 'text-attention-ink' : ''}`}>{value}{unit && <span className="ml-1 text-fine font-normal text-ink-2">{unit}</span>}</p><p className="mt-1 text-fine text-ink-2">{label}</p></div>
}
export function Gauge({ pct, tone = 'brand', label }: { pct: number; tone?: 'brand' | 'attention' | 'critical' | 'ok'; label: string }) {
  const c = { brand: 'bg-brand', attention: 'bg-attention', critical: 'bg-critical', ok: 'bg-ok' }[tone]
  return <div role="meter" aria-label={label} aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} className="h-1.5 overflow-hidden rounded-sm bg-well"><div className={`h-full ${c}`} style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} /></div>
}
/** Runs a request once, keeps its error next to the button that caused it. */
export function useAction() {
  const [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null)
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true); setError(null)
    try { await fn(); return true } catch (e) { setError(e instanceof ApiFailure ? e.message : 'That did not work. Try again.'); return false } finally { setBusy(false) }
  }
  return { busy, error, run, note: error ? <p role="alert" className="mt-2 text-critical">{error}</p> : null }
}
