import { useEffect, useRef } from 'react'
import { objectById } from '../data/mall'
import { isActive, useLive } from '../server/liveStore'
import { fly, type Mode, type Panel, useTwin } from '../state/store'
import { insets } from '../twin/insets'
import { wake } from '../twin/rig'
import { AssistantPanel } from './panels/AssistantPanel'
import { AreaPanel } from './panels/AreaPanel'
import { AssetPanel } from './panels/AssetPanel'
import { IncidentPanel } from './panels/IncidentPanel'
import { BuildingPanel } from './panels/BuildingPanel'
import { CommandPanel, CrowdPanel, TenantsPanel, WashroomPanel } from './panels/LayerPanels'
import { ManagementPanel } from './panels/ManagementPanel'
import { ParkingPanel } from './panels/ParkingPanel'
import { RulesPanel } from './panels/RulesPanel'
import { StoriesPanel } from './panels/StoriesPanel'
import { UnitPanel } from './panels/UnitPanel'
import { VideoPanel } from './panels/VideoPanel'
import { useLayout } from './layout'
import { ChevronIcon, CloseIcon } from './icons'
import { MODES } from './TopBar'

const PANEL_W = 352
const LAYER: Record<Mode, () => React.ReactNode> = { command: CommandPanel, video: VideoPanel, parking: ParkingPanel, energy: BuildingPanel, tenants: TenantsPanel, washrooms: WashroomPanel, crowd: CrowdPanel }
const TASK: Record<Exclude<Panel, 'none'>, () => React.ReactNode> = { incident: IncidentPanel, assistant: AssistantPanel, stories: StoriesPanel, management: ManagementPanel, rules: RulesPanel }

/** Right-hand panel: a task in progress, else the selected thing, else the system layer. */
export function SidePanel() {
  const { selected, mode, view, panel, open } = useTwin(), o = selected ? objectById.get(selected) : undefined
  const alerts = useLive((s) => s.incidents).filter(isActive).length
  const layer = open[mode] && view !== 'walk', shown = panel !== 'none' || !!o || layer
  const first = useRef(true)
  useEffect(() => {
    insets.right = shown ? PANEL_W + 24 : 0
    useLayout.setState({ right: shown ? PANEL_W + 12 : 0 })
    wake(900)
    if (first.current) { first.current = false; return }
    const s = useTwin.getState()
    if (!s.selected && !s.focus && s.view !== 'walk') fly({ kind: 'frame' }) // the free part of the screen changed: fit the floor again
  }, [shown])
  const toggle = (v: boolean) => useTwin.setState({ open: { ...open, [mode]: v } })
  if (!shown) return view === 'walk' ? null : (
    <button onClick={() => toggle(true)} className="panel absolute top-16 right-3 z-10 flex items-center gap-2 px-3 py-2 font-medium hover:bg-brand-wash">
      {MODES.find((m) => m.id === mode)!.label}{alerts > 0 && <span className="num rounded-sm bg-critical px-1.5 text-fine text-on-brand">{alerts} open</span>}<span className="rotate-180"><ChevronIcon /></span>
    </button>
  )
  const Task = panel !== 'none' ? TASK[panel] : null, Layer = LAYER[mode]
  return (
    <aside aria-label="Details" className="panel scroll-thin absolute top-16 right-3 z-10 max-h-[calc(100%-5rem)] w-[22rem]">
      {Task ? <Task /> : o?.kind === 'unit' ? <UnitPanel key={o.id} unit={o.unit} /> : o?.kind === 'asset' ? <AssetPanel key={o.id} asset={o.asset} /> : o?.kind === 'area' ? <AreaPanel key={o.id} area={o.area} /> : (
        <><button aria-label="Close panel" onClick={() => toggle(false)} className="absolute top-3 right-2.5 rounded-sm p-1.5 text-ink-2 hover:bg-brand-wash"><CloseIcon /></button><Layer /></>
      )}
    </aside>
  )
}
