import { DataTexture, NearestFilter, RGBAFormat, UnsignedByteType, Color } from 'three'
import { OBJECT_COUNT } from '../../data/mall'

/**
 * Colour and visibility of every object, one column each, read by the vertex shaders.
 * Row 0: tint rgb + tint strength. Row 1: r = fade back, g = own light, b = hidden, a = no pin.
 * Recolouring the building for a layer means writing a few bytes, not rebuilding geometry.
 */
const WIDTH = Math.max(1024, 2 ** Math.ceil(Math.log2(OBJECT_COUNT)))
const bytes = new Uint8Array(WIDTH * 2 * 4)
const target = new Float32Array(WIDTH * 2 * 4)
const current = new Float32Array(WIDTH * 2 * 4)

export const stateTexture = new DataTexture(bytes, WIDTH, 2, RGBAFormat, UnsignedByteType)
stateTexture.minFilter = stateTexture.magFilter = NearestFilter
stateTexture.needsUpdate = true

const col = new Color()
let moving = true

export function clearState() { target.fill(0); moving = true }
export function setTint(idx: number, hex: string, strength: number) {
  col.set(hex)
  const i = idx * 4
  target[i] = col.r * 255; target[i + 1] = col.g * 255; target[i + 2] = col.b * 255; target[i + 3] = strength * 255
  // A tint that fades in from nothing should already have its own hue.
  if (current[i + 3] < 2) { current[i] = target[i]; current[i + 1] = target[i + 1]; current[i + 2] = target[i + 2] }
  moving = true
}
const flag = (idx: number, ch: number, v: number) => { target[(WIDTH + idx) * 4 + ch] = v * 255; moving = true }
export const setDim = (idx: number, v: number) => flag(idx, 0, v)
export const setOwnLight = (idx: number, v: number) => flag(idx, 1, v)
export function setHidden(idx: number, hidden: boolean) {
  flag(idx, 2, hidden ? 1 : 0)
  // Things appear and vanish at once; only colours ease.
  const i = (WIDTH + idx) * 4 + 2
  current[i] = bytes[i] = hidden ? 255 : 0
}

/** Hides only the pin of an asset; its body stays. */
export function setPin(idx: number, on: boolean) {
  flag(idx, 3, on ? 0 : 1)
  const i = (WIDTH + idx) * 4 + 3
  current[i] = bytes[i] = on ? 0 : 255
}

/** Eases towards the target. Returns true while something is still changing. */
export function stepState(dt: number, instant = false) {
  if (!moving) return false
  const k = instant ? 1 : 1 - Math.exp(-dt * 9)
  let busy = false
  for (let i = 0; i < target.length; i++) {
    const d = target[i] - current[i]
    if (d === 0) { bytes[i] = current[i]; continue }
    if (Math.abs(d) < 1.5) current[i] = target[i]
    else { current[i] += d * k; busy = true }
    bytes[i] = current[i]
  }
  stateTexture.needsUpdate = true
  moving = busy
  return true
}
