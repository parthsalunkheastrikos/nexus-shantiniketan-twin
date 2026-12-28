import type { AssetType } from '../../data/types'

/** Pin symbols on a 20 unit grid, stroked. One small atlas texture, built at start. */
const PATHS: Record<string, string> = {
  camera: 'M3 7h10v6H3zM13 9l4-2v6l-4-2', nvr: 'M3 5h14v4H3zM3 11h14v4H3zM6 7h1M6 13h1', ahu: 'M3 5h14v10H3zM10 7.2a2.8 2.8 0 1 0 .01 0M10 10l2-2M10 10l-2-2M10 10v2.8',
  chiller: 'M10 3v14M4 6.5l12 7M16 6.5l-12 7', coolingTower: 'M5 16l1.5-12h7L15 16zM7 3c0-1 2-1 3-2M6 9h8', pump: 'M10 5a5 5 0 1 0 .01 0M10 5h6v3M7 15v2h6v-2',
  dg: 'M11 2 5 11h4l-1 7 7-10h-4z', meter: 'M10 3a7 7 0 1 0 .01 0M10 10l3-3M6 14h8', lift: 'M5 3h10v14H5zM10 3v14M7.5 8l0-2M12.5 6v2', escalator: 'M3 15h4l7-9h3M7 11V8',
  washroom: 'M6 4.2a1 1 0 1 0 .01 0M14 4.2a1 1 0 1 0 .01 0M6 7v5M6 12v5M14 7l-2 6h4zM14 13v4M4 9h4', parkingZone: 'M7 17V3h4a4 4 0 0 1 0 8H7', gate: 'M4 17V4h12v13M10 4v13M8 11h.01M12 11h.01',
  barrier: 'M4 17V8M4 9l13-4M8 7.8l1 2M12 6.6l1 2', securityLane: 'M5 17V4h10v13M5 8h10', signage: 'M3 4h14v9H3zM10 13v4M7 17h6', sensor: 'M9 11V4a1.5 1.5 0 0 1 3 0v7a3.4 3.4 0 1 1-3 0z',
  firePanel: 'M10 2c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 2 2 2 1-2-1-4 1-8z', fcu: 'M3 6h14v6H3zM5 9h10M6 14v2M10 14v2M14 14v2', ups: 'M4 5h10v10H4zM14 8h2v4h-2M9 7l-2 3h3l-2 3',
  lightingCircuit: 'M7 13c-3-3-2-9 3-9s6 6 3 9zM8 16h4', waterTank: 'M4 5h12v11H4zM4 9c2-1.5 4 1.5 6 0s4 1.5 6 0', stp: 'M4 5h12v11H4zM7 12a3 3 0 0 0 6 0M10 8v2', other: 'M10 4a6 6 0 1 0 .01 0',
}
const ORDER = Object.keys(PATHS)
export const ICON_COLS = 6, CELL = 64
export const ICON_ROWS = Math.ceil(ORDER.length / ICON_COLS)
export const iconIndex = (t: AssetType) => { const i = ORDER.indexOf(t); return i < 0 ? ORDER.indexOf('other') : i }

export function iconCanvas() {
  const c = document.createElement('canvas')
  c.width = ICON_COLS * CELL; c.height = ICON_ROWS * CELL
  const g = c.getContext('2d')!
  g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height)
  g.strokeStyle = '#fff'; g.lineWidth = 1.9; g.lineCap = g.lineJoin = 'round'
  ORDER.forEach((k, i) => {
    g.setTransform(CELL / 32, 0, 0, CELL / 32, (i % ICON_COLS) * CELL + 6 * (CELL / 32), Math.floor(i / ICON_COLS) * CELL + 6 * (CELL / 32))
    g.stroke(new Path2D(PATHS[k]))
  })
  return c
}
