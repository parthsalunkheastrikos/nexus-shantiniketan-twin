import { useEffect } from 'react'
import { connect } from './server/liveStore'
import { goLevel, useTwin } from './state/store'
import { bindUrl } from './state/url'
import { bindDirector } from './twin/director'
import { bindLightmaps } from './twin/lightmaps'
import { bindHeat } from './twin/heat'
import { bindPainter } from './twin/layers'
import { bindTour } from './twin/tour'
import { TwinCanvas } from './twin/TwinCanvas'
import { HoverCard } from './ui/HoverCard'
import { LevelRail } from './ui/LevelRail'
import { MapLabels } from './ui/MapLabels'
import { useLayout } from './ui/layout'
import { NavHint, NavPad } from './ui/NavPad'
import { WalkPad } from './ui/WalkPad'
import { VideoWall } from './ui/VideoWall'
import { TourCaption } from './ui/TourCaption'
import { FacadeSwitch } from './ui/FacadeSwitch'
import { Loading } from './ui/Loading'
import { Search } from './ui/Search'
import { SidePanel } from './ui/SidePanel'
import { StatusBar } from './ui/StatusBar'
import { TopBar } from './ui/TopBar'

export default function TwinApp() {
  const ready = useTwin((s) => s.ready)
  const right = useLayout((s) => s.right)
  useEffect(connect, [])
  useEffect(bindUrl, [])
  useEffect(bindPainter, [])
  useEffect(bindHeat, [])
  useEffect(bindDirector, [])
  useEffect(bindLightmaps, [])
  useEffect(bindTour, [])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); useTwin.setState({ searchOpen: true }); return }
      if (typing) return
      const s = useTwin.getState()
      if (e.key === 'Enter' && s.view === 'exterior' && !(e.target instanceof HTMLButtonElement)) goLevel('UG')
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [])
  return (
    <main className="fixed inset-0 overflow-hidden">
      <h1 className="sr-only">Nexus Shantiniketan digital twin</h1>
      <TwinCanvas />
      <MapLabels />
      <TopBar />
      <LevelRail />
      <SidePanel />
      <StatusBar />
      <NavPad right={right} />
      <WalkPad />
      <NavHint />
      <HoverCard />
      <Search />
      <VideoWall />
      <FacadeSwitch />
      <TourCaption />
      {!ready && <Loading />}
    </main>
  )
}
