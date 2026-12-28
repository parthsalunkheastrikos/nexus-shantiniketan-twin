import type { LevelId } from '../data/types'
import { fly, flyTo, useTwin, type TwinState } from '../state/store'
import { walkStart } from './walkControl'

type Stop = { title: string; text: string; set: Partial<TwinState>; go?: () => void; seconds?: number }
const floor = (level: LevelId, mode: TwinState['mode'] = 'command'): Partial<TwinState> => ({ view: 'level', level, mode })
const frame = () => fly({ kind: 'frame' })
/** The views worth showing to someone who has never seen the twin. Plain words, about eight seconds each. */
export const STOPS: Stop[] = [
  { title: 'Nexus Shantiniketan', text: 'The whole mall, seven levels, as one live model.', set: { view: 'exterior', mode: 'command' }, go: frame },
  { title: 'South entrance', text: 'The main way in from ITPL Main Road.', set: { view: 'exterior', mode: 'command' }, go: () => flyTo({ eye: [4, 27, 124], look: [0, 5, 42] }) },
  { title: 'Upper ground', text: 'Every shop from the operational plan. Click one to visit it.', set: floor('UG'), go: frame },
  { title: 'The atrium', text: 'The same model, seen from the event floor.', set: { view: 'walk', level: 'UG', mode: 'command' }, seconds: 9 },
  { title: 'Third floor', text: 'Food court, multiplex and Hamleys.', set: floor('TF'), go: frame },
  { title: 'Where people are', text: 'Simulated head counts, painted on the floor.', set: { view: 'exploded', mode: 'crowd' }, go: frame },
  { title: 'Parking, level by level', text: 'Free bays on every deck and in both basements.', set: { view: 'exploded', mode: 'parking' }, go: frame },
  { title: 'Light and air', text: 'Each zone gets what its visitors need.', set: { ...floor('TF', 'energy'), energyView: 'follows', buildingTab: 'energy' }, go: frame },
]

/** Runs while `tour` is on. Any touch of the mouse, the wheel or the keyboard ends it where it is. */
export function bindTour() {
  let timer = 0
  const show = (i: number) => {
    const s = STOPS[i]
    if (s.set.view === 'walk') walkStart.from = { level: 'UG', at: [0, -24], yaw: 0 }
    useTwin.setState({ ...s.set, selected: null, hovered: null, focus: null, panel: 'none', incidentId: null, tour: true, tourStop: i })
    s.go?.()
    timer = window.setTimeout(() => { if (i + 1 < STOPS.length) show(i + 1); else useTwin.setState({ tour: false }) }, (s.seconds ?? 8) * 1000)
  }
  const off = useTwin.subscribe((s, p) => {
    if (s.tour && !p.tour && s.tourStop < 0) show(0)
    if (!s.tour && p.tour) { clearTimeout(timer); useTwin.setState({ tourStop: -1, energyView: 'air' }) }
  })
  return () => { clearTimeout(timer); off() }
}
