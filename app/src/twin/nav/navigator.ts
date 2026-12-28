import { bound, ease, type Limits, type Pose, settled, turnTo, zoomAbout } from './pose'

/** What a held key or button does. Zoom keys are read by the camera rig, which knows what is in the way. */
export type Held = 'left' | 'right' | 'ahead' | 'back' | 'turnLeft' | 'turnRight' | 'tiltUp' | 'tiltDown' | 'zoomIn' | 'zoomOut'

const HAND = 16, FLIGHT = 3.7

/**
 * The one owner of the camera pose. Input changes `goal`; `step` moves `now` towards it. No inertia: when the hand stops, the view stops.
 * Knows nothing about three.js or the DOM, so it can be tested with plain numbers.
 */
export class Navigator {
  now: Pose = { x: 0, y: 0, z: 0, d: 200, az: 0, el: 1 }
  goal: Pose = this.now
  flying = false
  /** tilt seen from far away while the tilt follows the distance; null once someone has set it by hand */
  base: number | null = null
  /** a person has moved the view since the last flight */
  touched = false
  readonly held = new Set<Held>()
  private limits: Limits | null = null
  /** called whenever a person, not a flight, moves the camera */ onTouch: () => void = () => undefined

  setLimits(l: Limits) { this.limits = l }
  /** The nearest allowed pose. */
  fit(p: Pose) { return this.clamp(p) }
  private clamp(p: Pose) { return this.limits ? bound(p, this.limits) : p }

  flyTo(p: Pose, smooth: boolean, base: number | null = null) {
    this.base = base
    this.touched = false
    this.goal = { ...p, az: turnTo(this.now.az, p.az) }
    this.flying = smooth
    if (!smooth) this.now = this.goal
  }
  /** A person takes over: drop the flight where it is. */
  take() {
    if (this.flying) { this.goal = this.now; this.flying = false }
    this.touched = true
    this.onTouch()
  }
  /** Changes the goal inside the limits. `direct` also moves the view at once, for dragging. */
  private set(p: Pose, direct = false) { this.goal = this.clamp(p); if (direct) this.now = this.goal }

  zoom(log: number, about: { x: number; z: number } | null, least = 0) {
    this.take()
    const g = this.goal, l = this.limits, lo = Math.max(l?.minD ?? 1, least), want = g.d * Math.exp(log), d = Math.min(l?.maxD ?? Infinity, Math.max(lo, want))
    if (log < 0 && g.d <= lo) return 0
    this.set(about ? zoomAbout(g, d / g.d, about) : { ...g, d })
    // what the limit refused, so that the caller can offer the whole mall
    return Math.log(want / d)
  }
  turn(az: number, el: number, direct = false) { this.take(); if (Math.abs(el) > 1e-4) this.base = null; this.set({ ...this.goal, az: this.goal.az + az, el: this.goal.el + el }, direct) }
  /** Moves over the plane by metres. */
  move(dx: number, dz: number, direct = false) { this.take(); this.set({ ...this.goal, x: this.goal.x + dx, z: this.goal.z + dz }, direct) }
  /** Moves relative to the view: right and ahead, in shares of the distance. */
  slide(right: number, ahead: number) {
    const { az, d } = this.goal, s = Math.sin(az), c = Math.cos(az)
    this.move((c * right - s * ahead) * d, (-s * right - c * ahead) * d)
  }
  topView() { this.take(); this.base = null; this.goal = this.clamp({ ...this.goal, az: turnTo(this.now.az, 0), el: 1.55 }); this.flying = true }

  /** Returns true while the camera still moves. */
  step(dt: number, instant = false) {
    const h = this.held, has = (k: Held) => (h.has(k) ? 1 : 0)
    if (h.size) {
      const right = has('right') - has('left'), ahead = has('ahead') - has('back')
      if (right || ahead) this.slide(right * dt * 0.62, ahead * dt * 0.62)
      const t = has('turnRight') - has('turnLeft'), e = has('tiltUp') - has('tiltDown')
      if (t || e) this.turn(t * dt * 1.3, e * dt * 0.8)
    }
    if (settled(this.now, this.goal)) { this.now = this.goal; this.flying = false; return h.size > 0 }
    this.now = instant && this.flying ? this.goal : ease(this.now, this.goal, 1 - Math.exp(-dt * (this.flying ? FLIGHT : HAND)))
    return true
  }
}
export const navigator3d = new Navigator()
