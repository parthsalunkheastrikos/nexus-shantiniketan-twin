import { useId, useState } from 'react'
import { clockText, dayText, num } from '../lib/format'

export interface Series { name: string; points: [number, number][] }
interface Props { series: Series[]; unit: string; kind?: 'reading' | 'sum15min'; band?: { from: number; to: number; label: string }; height?: number; label: string }
const W = 320, STROKE = ['stroke-brand', 'stroke-attention'], DOT = ['fill-brand', 'fill-attention']

/** Small time chart: line for readings, bars for 15-minute totals. Hover or arrow keys read a value. */
export function Chart({ series, unit, kind = 'reading', band, height = 92, label }: Props) {
  const [at, setAt] = useState<number | null>(null), id = useId()
  const all = series.flatMap((s) => s.points)
  if (all.length < 2) return <p className="text-fine text-ink-2">No readings in this window.</p>
  const t0 = Math.min(...all.map((p) => p[0])), t1 = Math.max(...all.map((p) => p[0])), hi = Math.max(...all.map((p) => p[1])), low = Math.min(...all.map((p) => p[1]))
  const base = kind === 'sum15min' || low < (hi - low) * 1.5 ? Math.min(0, low) : low - (hi - low) * 0.25, top = hi + (hi - base) * 0.08 || 1
  const x = (t: number) => ((t - t0) / (t1 - t0 || 1)) * W, y = (v: number) => height - ((v - base) / (top - base || 1)) * height
  const main = series[0].points, i = at === null ? main.length - 1 : at, p = main[i]
  const digits = hi - low < 10 ? 1 : 0
  return (
    <figure>
      <figcaption className="flex items-baseline justify-between gap-2 text-fine text-ink-2"><span>{label}</span><span className="num">{series.map((s) => num(s.points[Math.min(i, s.points.length - 1)][1], digits)).join(' and ')} {unit}, {clockText(p[0])}</span></figcaption>
      <svg viewBox={`0 0 ${W} ${height + (series.length > 1 ? 32 : 16)}`} className="mt-1 block w-full overflow-visible" role="img" aria-labelledby={id} tabIndex={0}
        onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(), t = t0 + ((e.clientX - r.left) / r.width) * (t1 - t0); setAt(main.reduce((b, q, k) => (Math.abs(q[0] - t) < Math.abs(main[b][0] - t) ? k : b), 0)) }}
        onPointerLeave={() => setAt(null)} onKeyDown={(e) => { if (e.key === 'ArrowLeft') setAt(Math.max(0, i - 1)); if (e.key === 'ArrowRight') setAt(Math.min(main.length - 1, i + 1)) }}>
        <title id={id}>{`${label}: between ${num(low, digits)} and ${num(hi, digits)} ${unit}`}</title>
        {band && <rect x={Math.max(0, x(band.from))} width={Math.max(2, Math.min(W, x(band.to)) - Math.max(0, x(band.from)))} y={0} height={height} className="fill-attention-wash" />}
        <line x1={0} x2={W} y1={height} y2={height} className="stroke-rule" />
        {series.map((s, k) => kind === 'sum15min'
          ? s.points.map((q) => <rect key={q[0]} x={x(q[0]) - (W / s.points.length) * 0.4} width={(W / s.points.length) * 0.8} y={y(q[1])} height={height - y(q[1])} className={q[0] === p[0] ? 'fill-attention' : 'fill-brand'} />)
          : <polyline key={s.name} points={s.points.map((q) => `${x(q[0]).toFixed(1)},${y(q[1]).toFixed(1)}`).join(' ')} fill="none" strokeWidth={1.8} strokeLinejoin="round" className={STROKE[k % 2]} />)}
        {series.length > 1 && series.map((s, k) => <g key={`key-${s.name}`}><line x1={k * 160} x2={k * 160 + 14} y1={height + 24} y2={height + 24} strokeWidth={2.4} className={STROKE[k % 2]} /><text x={k * 160 + 19} y={height + 28} className="fill-ink-2 text-[11px]">{s.name}</text></g>)}
        {kind === 'reading' && series.map((s, k) => { const q = s.points[Math.min(i, s.points.length - 1)]; return <circle key={s.name} cx={x(q[0])} cy={y(q[1])} r={3.2} className={DOT[k % 2]} /> })}
        <text x={0} y={height + 13} className="fill-ink-2 text-[11px]">{dayText(t0)} {clockText(t0)}</text><text x={W} y={height + 13} textAnchor="end" className="fill-ink-2 text-[11px]">{clockText(t1)}</text>
      </svg>
    </figure>
  )
}
