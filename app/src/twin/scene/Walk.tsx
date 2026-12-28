import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { Euler, MathUtils, type PerspectiveCamera } from 'three'
import { levelById, objectById } from '../../data/mall'
import type { LevelId, P } from '../../data/types'
import { unitDoor } from '../../data/coverage'
import { onFlight, useTwin } from '../../state/store'
import { startOf, step, type Walker } from '../walk'
import { readWheel } from '../nav/wheel'
import { turnTo } from '../nav/pose'
import { walker, walkStart, walkKeys, walkPath } from '../walkControl'
import { wake } from '../rig'

const EYE = 1.62
const KEYS: Record<string, [number, number]> = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], KeyD: [1, 0] }

/** First person: WASD or arrows to move, drag to look, wheel to step. Escalators carry you between floors. */
export function Walk() {
  const { gl, camera } = useThree(), view = useTwin((s) => s.view)
  const me = useRef<Walker>({ level: 'UG', at: [0, -24], h: 0, ride: null }), look = useRef({ yaw: 0, pitch: 0 }), push = useRef(0), dragging = useRef(false)
  useEffect(() => {
    if (view !== 'walk') return
    const s = useTwin.getState(), sel = s.selected ? objectById.get(s.selected) : undefined
    const place = (level: LevelId, at: P, toward?: P) => {
      me.current = startOf(level, at)
      const t = toward ?? [0, 0], d = [t[0] - me.current.at[0], t[1] - me.current.at[1]]
      look.current = { yaw: Math.atan2(-d[0], d[1]), pitch: 0 }
      wake(500)
    }
    const start = walkStart.from
    walkStart.from = null
    if (start) { place(start.level, start.at); look.current = { yaw: start.yaw, pitch: 0 } }
    else if (sel) place(sel.level, sel.kind === 'unit' ? unitDoor(sel.unit) : sel.at, sel.at)
    else if (s.level === 'UG') place('UG', [0, -24], [0, 10])
    else place(s.level, s.level === 'LG' ? [0, 38] : [10, -10], [0, 0])
    const off = onFlight((f) => { if (f.kind === 'object') { const o = objectById.get(f.id); if (o) place(o.level, o.kind === 'unit' ? unitDoor(o.unit) : o.at, o.at) } else if (f.kind === 'point') place(f.level, f.at) })
    const el = gl.domElement, keys = walkKeys
    let drag: { x: number; y: number } | null = null
    const down = (e: KeyboardEvent) => { if (e.target instanceof HTMLElement && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; if (KEYS[e.code] || e.code === 'KeyQ' || e.code === 'KeyE') { keys.add(e.code); walkPath.stops = []; e.preventDefault(); wake(200); if (useTwin.getState().tour) useTwin.setState({ tour: false }) } }
    const up = (e: KeyboardEvent) => keys.delete(e.code), blur = () => keys.clear()
    const press = (e: PointerEvent) => { drag = { x: e.clientX, y: e.clientY }; if (useTwin.getState().tour) useTwin.setState({ tour: false }) }
    const move = (e: PointerEvent) => {
      if (!drag) return
      dragging.current = true
      const k = 0.0034
      look.current.yaw += (e.clientX - drag.x) * k; look.current.pitch = MathUtils.clamp(look.current.pitch + (e.clientY - drag.y) * k, -1.1, 1.2)
      drag = { x: e.clientX, y: e.clientY }
      wake(200)
    }
    const release = () => { drag = null; dragging.current = false }
    const wheel = (e: WheelEvent) => { e.preventDefault(); walkPath.stops = []
      // same feel as everywhere else: up goes forward, sideways turns
      const w = readWheel(e); look.current.yaw -= w.turn; push.current = MathUtils.clamp(push.current - w.zoom * 9, -4, 4); wake(400) }
    addEventListener('keydown', down); addEventListener('keyup', up); addEventListener('blur', blur); el.addEventListener('pointerdown', press); addEventListener('pointermove', move); addEventListener('pointerup', release); el.addEventListener('wheel', wheel, { passive: false })
    return () => { off(); keys.clear(); removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('blur', blur); el.removeEventListener('pointerdown', press); removeEventListener('pointermove', move); removeEventListener('pointerup', release); el.removeEventListener('wheel', wheel) }
  }, [view, gl])

  useFrame((_, raw) => {
    if (view !== 'walk') return
    const cam = camera as PerspectiveCamera, dt = Math.min(raw, 0.06), l = look.current
    let side = 0, ahead = 0
    if (walkKeys.size) walkPath.stops = []
    for (const k of walkKeys) { const m = KEYS[k]; if (m) { side += m[0]; ahead += m[1] } if (k === 'KeyQ') l.yaw += dt * 1.6; if (k === 'KeyE') l.yaw -= dt * 1.6 }
    const wheel = MathUtils.clamp(push.current, -1, 1)
    push.current *= Math.exp(-dt * 5)
    ahead += wheel
    const next = walkPath.stops[0]
    if (next && !me.current.ride) {
      // a click on the floor: follow the route, looking where we go
      const dx = next[0] - me.current.at[0], dy = next[1] - me.current.at[1], far = Math.hypot(dx, dy)
      if (far < 0.35) walkPath.stops.shift()
      else {
        const before = me.current.at, go = Math.min(far, 3.4 * dt)
        step(me.current, [(dx / far) * go, (dy / far) * go], dt)
        if (Math.hypot(me.current.at[0] - before[0], me.current.at[1] - before[1]) < go * 0.2) walkPath.stops.shift()
        if (!dragging.current) l.yaw = turnTo(l.yaw, Math.atan2(-dx, dy)) * (1 - Math.exp(-dt * 3)) + l.yaw * Math.exp(-dt * 3)
        l.pitch *= Math.exp(-dt * 1.5)
      }
      wake(120)
    }
    walker.level = me.current.level; walker.at = me.current.at
    const len = Math.hypot(side, ahead), speed = 3.2 * dt * Math.min(1.4, len)
    if (len > 0.02) {
      const f: P = [-Math.sin(l.yaw), Math.cos(l.yaw)], r: P = [f[1], -f[0]]
      step(me.current, [((f[0] * ahead + r[0] * side) / len) * speed, ((f[1] * ahead + r[1] * side) / len) * speed], dt)
      wake(120)
    } else if (me.current.ride) { step(me.current, [0, 0], dt); wake(120) }
    if (useTwin.getState().level !== me.current.level) useTwin.setState({ level: me.current.level })
    const y = levelById.get(me.current.level)!.floor + me.current.h + EYE
    cam.position.set(me.current.at[0], y, -me.current.at[1])
    cam.quaternion.setFromEuler(new Euler(l.pitch, l.yaw, 0, 'YXZ'))
    if (cam.fov !== 62) { cam.fov = 62; cam.updateProjectionMatrix(); wake(200) }
  }, -1)
  useEffect(() => () => { const cam = camera as PerspectiveCamera; if (view === 'walk') { cam.fov = 32; cam.updateProjectionMatrix() } }, [view, camera])
  return null
}
