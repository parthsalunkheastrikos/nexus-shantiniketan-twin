import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { MathUtils, type PerspectiveCamera } from 'three'
import { levelById, objectById } from '../../data/mall'
import type { LevelId, P } from '../../data/types'
import { fitPoints, type Pose as FitPose } from '../../lib/fit'
import { BASEMENT_PLATE, basementY } from '../../data/parking'
import { bbox, dist, lerp } from '../../lib/geo'
import { onFlight, useTwin, type TwinState } from '../../state/store'
import { mergeRuns, orient } from '../build/shopfronts'
import { eye as rigEye, restY, wake } from '../rig'
import { reducedMotion } from '../motion'
import { insets } from '../insets'
import { limitsFor, useNav } from '../nav/context'
import { bindInput, zoomAt } from '../nav/input'
import { baseFor, gazeFor, lensFor } from '../nav/tilt'
import { navigator3d as nav } from '../nav/navigator'
import { eyeOf, fromEye, type Pose, type V3 } from '../nav/pose'

declare global { interface Window { __look?: (eye: V3, look: V3) => void; __nav?: { now: Pose; goal: Pose; flying: boolean; zoom: number; view: string; level: string } } }
export const FOV = 32
const FLOOR_TILT = MathUtils.degToRad(58)

const polar = (look: [number, number, number], distance: number, azimuthDeg: number, elevationDeg: number): FitPose => {
  const a = MathUtils.degToRad(azimuthDeg), e = MathUtils.degToRad(elevationDeg), h = Math.cos(e) * distance
  return { look, eye: [look[0] + Math.sin(a) * h, look[1] + Math.sin(e) * distance, look[2] + Math.cos(a) * h] }
}

/** Distance at which a box w x d (plan metres) fits the free part of the screen. */
function fit(w: number, d: number, elevation: number, size: { width: number; height: number }) {
  const free = size.width - insets.left - insets.right, tan = Math.tan(MathUtils.degToRad(FOV / 2))
  const perPixel = (2 * tan) / size.height
  const freeH = size.height - insets.top - insets.bottom
  return Math.max(w / (perPixel * free), (d * Math.sin(MathUtils.degToRad(elevation)) + 4) / (perPixel * freeH)) * 0.96
}

/** The whole of a level, the stack, or the building from the street side. */
export function framePose(s: Pick<TwinState, 'view' | 'level'> & { mode?: TwinState['mode'] }, size: { width: number; height: number }): FitPose {
  const tan = Math.tan(MathUtils.degToRad(FOV / 2)) / size.height, pad = 14
  const tx = tan * (size.width - insets.left - insets.right - pad * 2), ty = tan * (size.height - insets.top - insets.bottom - pad * 2)
  const at = (id: LevelId, y: number) => levelById.get(id)!.outline.map((p): [number, number, number] => [p[0], y, -p[1]])
  if (s.view === 'exterior') return fitPoints([...at('UG', -4), ...at('UG', 27)], 26, 22, tx * 0.97, ty * 0.92)
  if (s.view === 'exploded' && s.mode === 'parking') {
    const b = BASEMENT_PLATE, low = basementY(1, true)
    return fitPoints([...at('LG', restY(s, 'LG')), ...at('TF', restY(s, 'TF') + 4), [b.x0, low, -b.y0], [b.x1, low, -b.y0], [b.x0, low, -b.y1], [b.x1, low, -b.y1]], -24, 30, tx, ty)
  }
  if (s.view === 'exploded') return fitPoints([...at('LG', restY(s, 'LG')), ...at('RF', restY(s, 'RF') + 2)], 26, 27, tx, ty)
  return fitPoints(at(s.level, restY(s, s.level) + 1), 0, 58, tx, ty)
}

export function objectPose(id: string, s: Pick<TwinState, 'view' | 'level'>, size: { width: number; height: number }): FitPose | null {
  const o = objectById.get(id)
  if (!o) return null
  const y = restY(s, o.level)
  if (o.kind === 'unit' && o.unit.frontage.length && !o.unit.kiosk) {
    const run = mergeRuns(o.unit.frontage).reduce((x, e) => (dist(...e) > dist(...x) ? e : x))
    const { a, b, out } = orient(o.unit, ...run), len = Math.min(dist(a, b), 34), mid = lerp(a, b, 0.5)
    if (o.unit.areaSqft > 3800) {
      // A big store is its floor, not its door: look in from the frontage and fit the whole of it beside the panel.
      const t = Math.tan(MathUtils.degToRad(FOV / 2)) / size.height, tx = t * (size.width - insets.left - insets.right - 30), ty = t * (size.height - insets.top - insets.bottom - 40)
      return fitPoints(o.unit.polygon.flatMap((p): [number, number, number][] => [[p[0], y, -p[1]], [p[0], y + 3.4, -p[1]]]), MathUtils.radToDeg(Math.atan2(out[0], -out[1])), 46, tx, ty)
    }
    const back = Math.max(17, fit(len + 8, 6, 30, size) * 0.96)
    const e = MathUtils.degToRad(33), skew = 0.24
    const eye: P = [mid[0] + (out[0] - out[1] * skew) * Math.cos(e) * back, mid[1] + (out[1] + out[0] * skew) * Math.cos(e) * back]
    return { eye: [eye[0], y + Math.sin(e) * back + 1, -eye[1]], look: [mid[0] - out[0] * 2, y + 1.2, -(mid[1] - out[1] * 2)] }
  }
  const poly = o.kind === 'unit' ? o.unit.polygon : o.kind === 'area' ? o.area.polygon : null
  const b = poly && bbox(poly), w = b ? Math.max(b.w, 7) + 6 : 12, d = b ? Math.max(b.h, 6) + 4 : 9
  const h = o.kind === 'asset' ? Math.max(0, o.asset.h - levelById.get(o.level)!.floor) : 0.8
  return polar([o.at[0], y + h, -o.at[1]], Math.max(14, fit(w, d, 42, size)), 18, 42)
}

export function pointPose(level: LevelId, at: P, distance: number) {
  return polar([at[0], restY({ view: 'level', level }, level) + 1, -at[1]], distance, 16, 44)
}

/** Height of the plane the view moves over: the floor in view, the ground outside, the middle of the stack. */
const planeOf = (s: Pick<TwinState, 'view' | 'level'>) => (s.view === 'level' ? restY(s, s.level) : s.view === 'exploded' ? 12 : 4)

export function CameraRig() {
  const { gl, size } = useThree(), camera = useThree((s) => s.camera) as PerspectiveCamera
  const view = useTwin((s) => s.view), level = useTwin((s) => s.level), ready = useTwin((s) => s.ready)
  const sizeRef = useRef(size), was = useRef(view)
  sizeRef.current = size
  const lastSize = useRef(size), framed = useRef(true)

  const limits = () => {
    const s = useTwin.getState()
    if (s.view === 'walk') return
    const f = framePose(s, sizeRef.current)
    nav.setLimits(limitsFor(fromEye(f.eye, f.look, planeOf(s)).d))
  }
  const go = (p: FitPose | null, smooth: boolean) => {
    if (!p) return
    limits()
    camera.zoom = 1
    const s = useTwin.getState(), pose = fromEye(p.eye, p.look, planeOf(s))
    nav.flyTo(pose, smooth && !reducedMotion(), s.view === 'level' ? baseFor(pose, FLOOR_TILT) : null)
    wake(2600)
  }
  const home = () => { const s = useTwin.getState(); return s.selected ? objectPose(s.selected, s, sizeRef.current) : framePose(s, sizeRef.current) }

  useEffect(() => {
    nav.onTouch = () => { const s = useTwin.getState(); if (s.tour || (s.follow && s.panel === 'incident')) useTwin.setState({ tour: false, follow: false }) }
    const off = onFlight((f) => {
      const s = useTwin.getState()
      if (s.view === 'walk') return
      framed.current = f.kind === 'frame' || f.kind === 'object'
      if (f.kind === 'frame') go(framePose(s, sizeRef.current), true)
      else if (f.kind === 'pose') go({ eye: f.eye, look: f.look }, true)
      else if (f.kind === 'object') go(objectPose(f.id, s, sizeRef.current), true)
      else go(pointPose(f.level, f.at, f.distance ?? 34), true)
    })
    if (import.meta.env.DEV) window.__look = (eye, look) => go({ eye, look }, false)
    go(home(), false)
    return off
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => bindInput(camera, gl.domElement), [camera, gl])
  useEffect(() => {
    limits()
    const old = lastSize.current
    lastSize.current = size
    // A different canvas needs a different distance. Leave it alone once someone has chosen their own view.
    if (view !== 'walk' && framed.current && !nav.touched && (Math.abs(old.width - size.width) > 4 || Math.abs(old.height - size.height) > 4)) go(home(), false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, level, size])
  useEffect(() => { if (ready) wake(1500) }, [ready])
  // Coming back from walking, the orbit view starts from a clean frame.
  useEffect(() => { if (was.current === 'walk' && view !== 'walk') go(home(), false); was.current = view })

  const shift = useRef({ x: 0, y: 0 })
  useFrame((_, raw) => {
    const walk = view === 'walk', dt = Math.min(raw, 0.05)
    const tx = walk ? 0 : (insets.right - insets.left) / 2, ty = walk ? 0 : (insets.bottom - insets.top) / 2, s = shift.current, k = reducedMotion() ? 1 : 1 - Math.exp(-dt * 6)
    s.x += (tx - s.x) * k; s.y += (ty - s.y) * k
    if (Math.abs(tx - s.x) > 0.5 || Math.abs(ty - s.y) > 0.5) wake(80); else { s.x = tx; s.y = ty }
    // Near and far follow the distance: enough depth precision close up and from the road.
    const d = walk ? 5 : nav.now.d, near = walk ? 0.08 : Math.max(0.35, d * 0.02)
    camera.near = near; camera.far = walk ? 420 : Math.max(700, d * 4)
    if (!walk) camera.fov = view === 'level' ? lensFor(nav.now.d, FOV) : FOV
    camera.setViewOffset(size.width, size.height, s.x, s.y, size.width, size.height)
    if (walk) return
    const z = Number(nav.held.has('zoomOut')) - Number(nav.held.has('zoomIn'))
    if (z) zoomAt(camera, gl.domElement, z * dt * 1.25)
    if (nav.step(dt, reducedMotion())) wake(100)
    const p = nav.now, e = eyeOf(p)
    camera.position.set(...e)
    if (p.el > 1.5) camera.up.set(-Math.sin(p.az), 0, -Math.cos(p.az)); else camera.up.set(0, 1, 0)
    camera.lookAt(p.x, p.y + (view === 'level' ? gazeFor(p.d) : 0), p.z)
    const n = useNav.getState(), close = view === 'level' && (n.close ? p.d < 13 : p.d < 10)
    if (close !== n.close) useNav.setState({ close })
    if (Math.abs(rigEye.distance - p.d) > 0.5) { rigEye.distance = p.d; wake(120) }
    if (import.meta.env.DEV) window.__nav = { now: p, goal: nav.goal, flying: nav.flying, zoom: camera.zoom, view, level }
  }, -1)
  return null
}
