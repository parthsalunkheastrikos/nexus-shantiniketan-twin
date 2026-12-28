import { type PerspectiveCamera, Vector3 } from 'three'
import { levelById } from '../data/mall'
import type { LevelId } from '../data/types'
import { isActive, useLive } from '../server/liveStore'
import type { Marker } from '../server/types'
import { TILE } from './tiles'

/** What each marker is called on screen, the incident that raises it, and the size of the thing: half width and height in metres. */
const KIND: Record<Marker['type'], { scenario: string; label: string; half: number; height: number }> = {
  bag: { scenario: 'unattended-bag', label: 'UNATTENDED OBJECT 91%', half: 0.42, height: 0.9 },
  'person-down': { scenario: 'slip-fall', label: 'PERSON DOWN 88%', half: 0.95, height: 0.5 },
  intruder: { scenario: 'after-hours-intrusion', label: 'INTRUSION 94%', half: 0.4, height: 1.8 },
}
const BANNER: Record<string, string> = { 'atrium-crowding': 'CROWDING', 'entrance-loitering': 'LOITERING', 'after-hours-intrusion': 'INTRUSION', 'slip-fall': 'PERSON DOWN', 'unattended-bag': 'UNATTENDED OBJECT' }
const RED = '#ff3b30', p = new Vector3()

/** Where a camera on alert should turn to: the thing that was found. Null: the camera keeps its normal view. */
export function target(cameraId: string, level: LevelId) {
  const { incidents, markers } = useLive.getState()
  const alerts = incidents.filter((i) => isActive(i) && i.status !== 'developing' && i.cameraIds.includes(cameraId))
  const m = markers.find((m) => m.level === level && alerts.some((i) => i.scenarioId === KIND[m.type].scenario))
  return m ? { x: m.at[0], y: levelById.get(level)!.floor + KIND[m.type].height / 2, z: -m.at[1] } : null
}

/** Draws what the analytics found on a camera picture: a box round the thing when it is in view, else the alert's name. */
export function detect(ctx: CanvasRenderingContext2D, cam: PerspectiveCamera, cameraId: string, level: LevelId) {
  const { incidents, markers } = useLive.getState()
  const alerts = incidents.filter((i) => isActive(i) && i.status !== 'developing' && i.cameraIds.includes(cameraId))
  if (!alerts.length) return
  const floor = levelById.get(level)!.floor
  ctx.save()
  ctx.font = '700 17px system-ui, sans-serif'
  ctx.textBaseline = 'middle'
  const tag = (text: string, x: number, y: number) => {
    const w = ctx.measureText(text).width + 14
    const left = Math.max(2, Math.min(TILE.w - w - 2, x)), top = Math.max(26, Math.min(TILE.h - 50, y))
    ctx.fillStyle = RED; ctx.fillRect(left, top, w, 24)
    ctx.fillStyle = '#fff'; ctx.fillText(text, left + 7, top + 13)
  }
  let boxed = false
  for (const m of markers) {
    const k = KIND[m.type]
    if (m.level !== level || !alerts.some((i) => i.scenarioId === k.scenario)) continue
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, behind = false
    for (const dx of [-k.half, k.half]) for (const dz of [-k.half, k.half]) for (const dy of [0, k.height]) {
      p.set(m.at[0] + dx, floor + 0.06 + dy, -m.at[1] + dz).project(cam)
      if (p.z > 1 || p.z < -1) behind = true
      const x = ((p.x + 1) / 2) * TILE.w, y = ((1 - p.y) / 2) * TILE.h
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y)
    }
    if (behind || x1 < 8 || x0 > TILE.w - 8 || y1 < 8 || y0 > TILE.h - 8) continue
    ctx.strokeStyle = RED; ctx.lineWidth = 3
    ctx.strokeRect(x0 - 4, y0 - 4, x1 - x0 + 8, y1 - y0 + 8)
    tag(k.label, x0 - 4, y0 - 30)
    boxed = true
  }
  if (!boxed) {
    const name = BANNER[alerts[0].scenarioId]
    if (name) tag(`ALERT: ${name}`, 6, TILE.h - 50)
  }
  ctx.restore()
}
