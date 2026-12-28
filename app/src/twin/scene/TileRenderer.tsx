import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import { DataTexture, MathUtils, NearestFilter, PerspectiveCamera } from 'three'
import { levelById, LEVELS, levelIndex, objectById } from '../../data/mall'
import type { LevelId } from '../../data/types'
import { shared, levelUniforms } from '../materials/materials'
import { useTwin } from '../../state/store'
import { wake } from '../rig'
import { stateTexture } from '../materials/stateTexture'
import { detect, target } from '../detect'
import { found, levelParts, onFloor, overlays, TILE, tiles } from '../tiles'

const plain = new DataTexture(new Uint8Array(stateTexture.image.width * 2 * 4), stateTexture.image.width, 2)
plain.minFilter = plain.magFilter = NearestFilter
plain.needsUpdate = true
const cam = new PerspectiveCamera(78, TILE.w / TILE.h, 0.15, 160)

/**
 * Draws one waiting camera tile into a corner of the canvas just before the real frame covers it, then copies it out.
 * Rendering through the same canvas keeps colours and light identical to the twin.
 */
export function TileRenderer() {
  const last = useRef(0)
  useFrame(({ gl, scene }) => {
    const now = performance.now()
    if (!tiles.size || now - last.current < (useTwin.getState().quality === 'low' ? 500 : useTwin.getState().wall ? 70 : 260)) return
    const tile = [...tiles].reduce((a, b) => (b.drawn < a.drawn ? b : a))
    const o = objectById.get(tile.id), ctx = tile.canvas.getContext('2d')
    if (o?.kind !== 'asset' || !ctx) return
    last.current = now
    const undo = dress(o.level)
    const h = MathUtils.degToRad(o.asset.heading ?? 0), floor = levelById.get(o.level)!.floor, y = floor + Math.min(3.05, o.asset.h - floor)
    cam.position.set(o.at[0] + Math.sin(h) * 0.7, y, -(o.at[1] + Math.cos(h) * 0.7)) // just ahead of the camera's own body
    cam.lookAt(o.at[0] + Math.sin(h) * 8, y - 2.3, -(o.at[1] + Math.cos(h) * 8))
    // A camera on alert turns to the object and zooms in, as a pan-tilt-zoom camera would. The picture is drawn from
    // close by along the camera's own direction, so that a counter or a wall between them does not hide the object.
    const aim = target(tile.id, o.level)
    cam.fov = aim ? 46 : 78
    cam.updateProjectionMatrix()
    if (aim) {
      const dx = cam.position.x - aim.x, dz = cam.position.z - aim.z, d = Math.max(0.1, Math.hypot(dx, dz)), back = Math.min(d, 2.6)
      cam.position.set(aim.x + (dx / d) * back, floor + 3.1, aim.z + (dz / d) * back)
      cam.lookAt(aim.x, aim.y, aim.z)
    }
    const r = gl.getPixelRatio(), w = TILE.w / r, hh = TILE.h / r, auto = gl.shadowMap.needsUpdate
    gl.shadowMap.needsUpdate = false
    gl.setScissorTest(true); gl.setScissor(0, 0, w, hh); gl.setViewport(0, 0, w, hh)
    gl.render(scene, cam)
    ctx.drawImage(gl.domElement, 0, gl.domElement.height - TILE.h, TILE.w, TILE.h, 0, 0, TILE.w, TILE.h)
    detect(ctx, cam, tile.id, o.level)
    if (!tile.drawn) tile.onFirst?.()
    tile.drawn = now
    gl.setScissorTest(false); gl.setViewport(0, 0, gl.domElement.width / r, gl.domElement.height / r)
    gl.shadowMap.needsUpdate = auto
    undo()
    // keep the frames coming while pictures wait
    wake(120)
  }, 0)
  return null
}

/** Shows the building as the camera would see it: full walls, ceilings on, no colour layers. Returns the way back. */
function dress(level: LevelId) {
  const put: (() => void)[] = [], at = levelIndex(level)
  const set = <T extends object, K extends keyof T>(o: T, k: K, v: T[K]) => { const old = o[k]; put.push(() => { o[k] = old }); o[k] = v }
  set(shared.uState, 'value', plain); set(shared.uCut, 'value', 99); set(shared.uSink, 'value', 0)
  for (const o of overlays) set(o, 'visible', false)
  LEVELS.forEach((l, i) => {
    const p = levelParts.get(l.id), u = levelUniforms(l.id)
    if (!p) return
    set(p.group, 'visible', Math.abs(i - at) <= 1)
    set(u.uFade, 'value', 1); set(u.uHeatMix, 'value', 0)
    const y = p.group.position.y
    put.push(() => { p.group.position.y = y })
    p.group.position.y = l.floor
    set(p.plan, 'visible', !p.rich)
    if (p.rich) set(p.rich, 'visible', true)
    if (p.names) set(p.names, 'visible', false)
    if (p.lid) set(p.lid, 'visible', true)
    p.group.updateMatrixWorld(true)
    const extra = onFloor.get(l.id)
    if (extra && Math.abs(i - at) <= 1) { const ey = extra.position.y; put.push(() => { extra.position.y = ey; extra.updateMatrixWorld(true) }); extra.position.y = l.floor; set(extra, 'visible', true); extra.updateMatrixWorld(true) }
  })
  for (const f of found.values()) if (f.level === level) {
    const y = f.object.position.y
    put.push(() => { f.object.position.y = y; f.object.updateMatrixWorld(true) }); f.object.position.y = levelById.get(level)!.floor + 0.06; set(f.object, 'visible', true); f.object.updateMatrixWorld(true)
  }
  return () => { put.reverse().forEach((f) => f()); for (const p of levelParts.values()) p.group.updateMatrixWorld(true) }
}
