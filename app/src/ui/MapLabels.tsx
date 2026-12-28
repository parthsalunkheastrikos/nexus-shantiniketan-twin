import { useMemo } from 'react'
import { useLive } from '../server/liveStore'
import { useZones } from '../server/zones'
import { goLevel, select, setPanel, useTwin } from '../state/store'
import { type LabelTone, mapLabels, type MapLabel } from '../twin/mapLabels'
import { labelNodes } from '../twin/scene/LabelProjector'

const TONE: Record<LabelTone, string> = {
  plain: 'bg-sheet text-ink border-rule', brand: 'bg-brand text-on-brand border-brand', attention: 'bg-attention text-ink border-attention', critical: 'bg-critical text-on-brand border-critical', ok: 'bg-ok text-on-brand border-ok',
}
/** Labels are ordinary buttons over the canvas. Their place on the screen is set by the label projector, not by React. */
export function MapLabels() {
  const s = useTwin(), l = useLive(), zones = useZones((z) => z.zones)
  const list = useMemo(() => mapLabels(s, l, zones), [s, l, zones])
  return <div data-over-twin className="pointer-events-none absolute inset-0 overflow-hidden">{list.map((x) => <Label key={x.key} label={x} />)}</div>
}
function Label({ label: x }: { label: MapLabel }) {
  const act = () => { if (x.target?.incident) { useTwin.setState({ incidentId: x.target.incident }); setPanel('incident') } else if (x.target?.select) select(x.target.select); else if (x.target?.level) goLevel(x.target.level) }
  const small = x.rank >= 6
  return (
    <button ref={(el) => { if (el) labelNodes.set(x.key, { el, label: x }); else labelNodes.delete(x.key) }} onClick={act} tabIndex={small ? -1 : 0} disabled={!x.target}
      className={`absolute top-0 left-0 origin-bottom rounded-sm border text-left leading-tight whitespace-nowrap opacity-0 transition-opacity duration-150 ${TONE[x.tone]} ${small ? 'px-1.5 py-px text-fine' : 'px-2 py-1 font-semibold'}`}>
      {x.text}{x.sub && <span className="num block text-fine font-normal opacity-85">{x.sub}</span>}
    </button>
  )
}
