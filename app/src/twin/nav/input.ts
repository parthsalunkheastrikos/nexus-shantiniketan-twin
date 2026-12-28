import type { PerspectiveCamera } from 'three'
import { Matrix4, Vector3 } from 'three'
import { goLevel, goView, select, useTwin } from '../../state/store'
import { pickRay } from '../pick'
import { pickLevels, wake } from '../rig'
import { dragMoves, hitShell, insideShell, useNav } from './context'
import { type Held, navigator3d as nav } from './navigator'
import { eyeOf, type Pose, type V3, zoomAbout } from './pose'
import { gazeFor, tiltFor } from './tilt'
import { readWheel } from './wheel'

const SLOP = 5, NEAR = 4
/** Set while a drag is under way, so that hover and click stay out of it. */
export const gesture = { dragging: false, /** time of the last change between floor and whole mall */ switched: 0 }

const m = new Matrix4(), v = new Vector3(), up = new Vector3(0, 1, 0), eye3 = new Vector3(), at3 = new Vector3()
/** Ray through a screen point for any pose, using the lens and the panel offset of the real camera. */
export function rayAt(cam: PerspectiveCamera, el: HTMLElement, p: Pose, x: number, y: number): { o: V3; d: V3 } {
  const r = el.getBoundingClientRect(), o = eyeOf(p)
  m.lookAt(eye3.set(...o), at3.set(p.x, p.y + (useTwin.getState().view === 'level' ? gazeFor(p.d) : 0), p.z), p.el > 1.5 ? new Vector3(-Math.sin(p.az), 0, -Math.cos(p.az)) : up)
  v.set(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2, 0.5).applyMatrix4(cam.projectionMatrixInverse).transformDirection(m)
  return { o, d: v.toArray() as V3 }
}
const onPlane = (ray: { o: V3; d: V3 }, y: number) => { const t = (y - ray.o[1]) / ray.d[1]; return ray.d[1] < -0.02 && t < 1200 ? { x: ray.o[0] + ray.d[0] * t, z: ray.o[2] + ray.d[2] * t, t } : null }

/** What lies under the pointer: a point on the target plane, and how far away the first surface is. */
function under(cam: PerspectiveCamera, el: HTMLElement, x: number, y: number) {
  const ray = rayAt(cam, el, nav.goal, x, y), view = useTwin.getState().view
  const plane = onPlane(ray, nav.goal.y), shell = view === 'exterior' ? hitShell(ray.o, ray.d) : null, hit = view === 'level' ? pickRay(ray.o, ray.d, pickLevels()) : null
  return { ray, plane, shell, reach: shell?.t ?? hit?.t ?? plane?.t ?? nav.goal.d }
}

let pushed = 0, pushTimer = 0
/** Zooming on past the far limit of a floor leads to the whole mall; coming close to the building leads inside. */
function cross(refused: number) {
  const s = useTwin.getState(), now = performance.now()
  if (now - gesture.switched < 1100) { pushed = 0; return }
  if (s.view !== 'level' && s.view !== 'exploded') return
  pushed = refused > 0.001 ? pushed + refused : 0
  window.clearTimeout(pushTimer)
  pushTimer = window.setTimeout(() => { pushed = 0; useNav.setState({ offer: null }) }, 1400)
  useNav.setState({ offer: pushed > 0.05 ? 'Keep zooming out for the whole mall' : null })
  if (pushed > 0.55) { pushed = 0; gesture.switched = now; useNav.setState({ offer: null }); goView('exterior') }
}

export function zoomAt(cam: PerspectiveCamera, el: HTMLElement, log: number, x?: number, y?: number) {
  wake(500)
  const now = performance.now()
  // The tail of a swipe must not undo the change of view it has just caused.
  if (now - gesture.switched < 700) return
  const r = el.getBoundingClientRect(), px = x ?? r.left + r.width / 2, py = y ?? r.top + r.height / 2, u = under(cam, el, px, py), view = useTwin.getState().view
  if (log < 0) {
    // Stop short of the first surface in the way, whatever it is.
    log = Math.max(log, Math.min(0, Math.log(NEAR / Math.max(NEAR, u.reach))))
    if (view === 'exterior') {
      if (u.shell && u.reach * Math.exp(log) < 34) { gesture.switched = now; goLevel(u.shell.level); return }
      const about = u.shell ? { x: u.ray.o[0] + u.ray.d[0] * u.reach, z: u.ray.o[2] + u.ray.d[2] * u.reach } : u.plane
      if (about && insideShell(eyeOf(zoomAbout(nav.goal, Math.exp(log), about)))) return
      nav.zoom(log, about)
      return
    }
  }
  cross(nav.zoom(log, x === undefined ? null : u.plane))
  if (view === 'level' && nav.base !== null) settleTilt(cam, el, px, py, x === undefined ? null : u.plane)
}
/** Follows the distance with the tilt, keeps the point under the pointer in place, and rises over whatever would block the view. */
function settleTilt(cam: PerspectiveCamera, el: HTMLElement, x: number, y: number, anchor: { x: number; z: number } | null) {
  nav.goal = nav.fit({ ...nav.goal, el: tiltFor(nav.goal.d, nav.base!) })
  if (nav.goal.d < 45) for (let i = 0; i < 10 && blocked(nav.goal); i++) nav.goal = nav.fit({ ...nav.goal, el: nav.goal.el + 0.08 })
  for (let i = 0; anchor && i < 2; i++) {
    const p = onPlane(rayAt(cam, el, nav.goal, x, y), nav.goal.y)
    if (p) nav.goal = nav.fit({ ...nav.goal, x: nav.goal.x + (anchor.x - p.x) * 0.9, z: nav.goal.z + (anchor.z - p.z) * 0.9 })
  }
}
/** A wall or a shopfront stands between the target and the camera, or right behind the camera. */
function blocked(p: Pose) {
  const e = eyeOf(p), from: V3 = [p.x, p.y + 1, p.z], v: V3 = [e[0] - from[0], e[1] - from[1], e[2] - from[2]], len = Math.hypot(...v), hit = pickRay(from, [v[0] / len, v[1] / len, v[2] / len], pickLevels())
  return !!hit && hit.t < len + 0.6
}
/** Double-click: a good step closer to (or away from) a point. */
export function hop(cam: PerspectiveCamera, el: HTMLElement, x: number, y: number, out: boolean) {
  const u = under(cam, el, x, y)
  if (!out && useTwin.getState().view === 'exterior') { goLevel(u.shell?.level ?? 'UG'); return }
  if (!u.plane) return
  const g = nav.goal, f = out ? 2.1 : Math.max(0.42, (nav.goal.d > 12 ? 9 : NEAR) / g.d)
  nav.take()
  nav.zoom(Math.log(f), out ? null : u.plane)
  if (!out) nav.goal = { ...nav.goal, x: u.plane.x, z: u.plane.z }
  if (useTwin.getState().view === 'level' && nav.base !== null) settleTilt(cam, el, x, y, null)
  nav.flying = true
  wake(1600)
}

const KEYS: Record<string, Held> = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'ahead', KeyW: 'ahead', ArrowDown: 'back', KeyS: 'back',
  KeyQ: 'turnLeft', KeyE: 'turnRight', KeyR: 'tiltUp', KeyF: 'tiltDown', Equal: 'zoomIn', NumpadAdd: 'zoomIn', Minus: 'zoomOut', NumpadSubtract: 'zoomOut',
}
export const press = (k: Held, on: boolean) => { if (on) { nav.held.add(k); nav.take() } else nav.held.delete(k); wake(300) }
export function resetView() {
  const s = useTwin.getState()
  useNav.setState({ drag: 'auto', offer: null })
  if (s.selected) select(s.selected); else if (s.view === 'level') goLevel(s.level); else goView(s.view)
}
/** One step back: store, floor, whole mall. */
export function stepBack() {
  const s = useTwin.getState()
  if (useNav.getState().help) useNav.setState({ help: false })
  else if (s.tour) useTwin.setState({ tour: false })
  else if (s.view === 'walk') goLevel(s.level)
  else if (s.selected || s.focus) goLevel(s.level)
  else if (s.view !== 'exterior') goView('exterior')
}
const typing = (e: KeyboardEvent) => e.target instanceof HTMLElement && (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || !!e.target.closest('dialog'))

/** Listens on the canvas and the labels above it. Panels keep their own scrolling. */
export function bindInput(cam: PerspectiveCamera, canvas: HTMLElement) {
  const walk = () => useTwin.getState().view === 'walk', ours = (t: EventTarget | null) => t === canvas || (t instanceof Element && !!t.closest('[data-over-twin]'))
  const down = new Map<number, { x: number; y: number }>()
  let from: { x: number; y: number } | null = null, moves = true, two: { gap: number; turn: number; x: number; y: number } | null = null

  const wheel = (e: WheelEvent) => {
    if (!ours(e.target)) return
    e.preventDefault() // also keeps a pinch from zooming the page
    if (walk()) return
    const s = readWheel(e)
    if (s.turn) { nav.turn(s.turn, 0); wake(300) }
    if (s.zoom) zoomAt(cam, canvas, s.zoom, e.clientX, e.clientY)
  }
  const pointerdown = (e: PointerEvent) => {
    if (walk() || e.button === 1) return
    down.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const other = e.button === 2 || e.shiftKey || e.ctrlKey || e.metaKey
    moves = dragMoves() !== other
    from = { x: e.clientX, y: e.clientY }
    if (down.size === 2) two = spread()
  }
  const spread = () => { const [a, b] = [...down.values()]; return { gap: Math.hypot(a.x - b.x, a.y - b.y), turn: Math.atan2(b.y - a.y, b.x - a.x), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }
  const pointermove = (e: PointerEvent) => {
    const p = down.get(e.pointerId)
    if (!p || !from) return
    p.x = e.clientX; p.y = e.clientY
    if (two && down.size >= 2) {
      const n = spread()
      gesture.dragging = true
      if (Math.abs(n.gap / two.gap - 1) > 0.004) zoomAt(cam, canvas, Math.log(two.gap / n.gap), n.x, n.y)
      nav.turn(-(((n.turn - two.turn + Math.PI * 3) % (Math.PI * 2)) - Math.PI), (n.y - two.y) * 0.004, true)
      two = n
      return
    }
    if (!gesture.dragging) {
      if (Math.hypot(e.clientX - from.x, e.clientY - from.y) < SLOP) return
      gesture.dragging = true
      canvas.setPointerCapture(e.pointerId)
      canvas.style.cursor = moves ? 'grabbing' : 'move'
    }
    const dx = e.clientX - from.x, dy = e.clientY - from.y
    if (moves) {
      // The floor sticks to the pointer: move by the difference between the two points on the floor plane.
      nav.take()
      const a = onPlane(rayAt(cam, canvas, nav.goal, from.x, from.y), nav.goal.y), b = onPlane(rayAt(cam, canvas, nav.goal, e.clientX, e.clientY), nav.goal.y), most = nav.goal.d * 0.35
      if (a && b) { const x = a.x - b.x, z = a.z - b.z, k = Math.min(1, most / Math.max(1e-6, Math.hypot(x, z))); nav.move(x * k, z * k, true) }
    } else nav.turn(-dx * 0.0052, dy * 0.0042, true)
    from = { x: e.clientX, y: e.clientY }
    wake(150)
  }
  const pointerup = (e: PointerEvent) => {
    if (!down.delete(e.pointerId)) return
    two = null
    from = down.size ? { ...[...down.values()][0] } : null
    if (down.size) return
    canvas.style.cursor = ''
    // The click that follows a drag must still see that it was a drag.
    setTimeout(() => { gesture.dragging = false }, 0)
  }
  const dblclick = (e: MouseEvent) => { if (!walk()) hop(cam, canvas, e.clientX, e.clientY, e.shiftKey) }
  const menu = (e: Event) => { if (ours(e.target)) e.preventDefault() }
  const keydown = (e: KeyboardEvent) => {
    if (typing(e) || e.altKey) return
    if (e.key === 'Escape') { stepBack(); return }
    if (e.key === '?') { useNav.setState((s) => ({ help: !s.help })); return }
    if (walk() || e.ctrlKey || e.metaKey) return
    if (e.key === 'Home' || e.key === '0') { e.preventDefault(); resetView(); return }
    if (e.key.toLowerCase() === 't') { nav.topView(); wake(1500); return }
    const k = KEYS[e.code]
    if (!k) return
    e.preventDefault()
    if (!nav.held.has(k)) press(k, true)
  }
  const keyup = (e: KeyboardEvent) => { const k = KEYS[e.code]; if (k) press(k, false) }
  const letGo = () => { nav.held.clear(); down.clear(); from = null; gesture.dragging = false }

  addEventListener('wheel', wheel, { passive: false }); canvas.addEventListener('pointerdown', pointerdown); addEventListener('pointermove', pointermove); addEventListener('pointerup', pointerup); addEventListener('pointercancel', pointerup)
  canvas.addEventListener('dblclick', dblclick); addEventListener('contextmenu', menu); addEventListener('keydown', keydown); addEventListener('keyup', keyup); addEventListener('blur', letGo)
  canvas.style.touchAction = 'none'
  return () => {
    letGo()
    removeEventListener('wheel', wheel); canvas.removeEventListener('pointerdown', pointerdown); removeEventListener('pointermove', pointermove); removeEventListener('pointerup', pointerup); removeEventListener('pointercancel', pointerup)
    canvas.removeEventListener('dblclick', dblclick); removeEventListener('contextmenu', menu); removeEventListener('keydown', keydown); removeEventListener('keyup', keyup); removeEventListener('blur', letGo)
  }
}
