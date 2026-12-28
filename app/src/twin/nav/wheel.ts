/**
 * Mouse wheels, precision trackpads and pinches all arrive as wheel events. This turns one event into one small, even step:
 * `zoom` is the natural log of the distance factor (positive = further away), `turn` is radians.
 */
export interface WheelLike { deltaX: number; deltaY: number; deltaMode: number; ctrlKey: boolean }
export interface WheelStep { zoom: number; turn: number }

/** One notch of 100 changes the distance by 14 %. */
const PER_PIXEL = Math.log(1.14) / 100
/** Pinch events carry deltas of 1 to 10. */
const PER_PINCH = 0.011
const TURN = 0.0017
export const MAX_ZOOM = 0.15, MAX_TURN = 0.07
const clamp = (v: number, m: number) => Math.min(m, Math.max(-m, v))

export function readWheel(e: WheelLike): WheelStep {
  const unit = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1, x = e.deltaX * unit, y = e.deltaY * unit
  if (e.ctrlKey) return { zoom: clamp(y * PER_PINCH, MAX_ZOOM), turn: 0 }
  // Fingers never move perfectly straight: only a clearly sideways swipe turns the model.
  if (Math.abs(x) > Math.abs(y) * 1.4) return { zoom: 0, turn: clamp(x * TURN, MAX_TURN) }
  return { zoom: clamp(y * PER_PIXEL, MAX_ZOOM), turn: 0 }
}
