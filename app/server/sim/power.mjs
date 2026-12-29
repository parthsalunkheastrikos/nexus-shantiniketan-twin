// Utility supply, diesel generators and the common-lighting control.
//
// ASSUMPTIONS: two 1,250 kW sets with 2,000 L day tanks, 0.27 L of diesel per kWh, sets take the load 10 s after the
// supply is lost and run 5 minutes to cool down after it returns. The UPS carries the essential loads in between.
import { badRequest } from '../lib/errors.mjs'
import { MIN } from '../lib/time.mjs'

export const DG_RATING_KW = 1250
export const DG_TANK_L = 2000
const L_PER_KWH = 0.27
const START_SEC = 10

export function createPower(assets, energy) {
  const sets = assets.filter((a) => a.type === 'dg').map((a, i) => ({
    id: a.id, status: 'standby', blocked: false, kw: 0, fuelL: DG_TANK_L * (i ? 0.76 : 0.82), runMin: 0, coolUntil: 0,
  }))
  const state = { grid: true, lostAt: 0, source: 'grid', sets, /** last approved test run */ testedAt: null, /** who changed what, newest last */ log: [] }
  const note = (t, role, text) => {
    state.log.push({ at: t, role, text })
    if (state.log.length > 50) state.log.shift()
  }
  return {
    state, note,
    /** Supply lost. `blocked` names a set that will not start until someone resets it. */
    fail(t, blocked) {
      Object.assign(state, { grid: false, lostAt: t, source: 'ups' })
      for (const s of sets) s.blocked = s.id === blocked
    },
    reset(id) {
      const s = sets.find((x) => x.id === id)
      Object.assign(s, { blocked: false, status: 'standby' })
    },
    shed(t, on, role) {
      if (energy.state.shed === on) return
      energy.state.shed = on
      note(t, role, on ? 'Load shedding on: lighting at 60%, half the escalators stopped, two chillers' : 'Load shedding off: all loads restored')
    },
    restore(t, role) {
      state.grid = true
      for (const s of sets) s.blocked = false
      this.shed(t, false, role)
    },
    /** @param {string} level a floor id or 'all' @param {number} percent of the level the schedule would give */
    dim(t, level, percent, role) {
      const levels = level === 'all' ? [...energy.state.levels.keys()] : [level]
      if (!levels.every((l) => energy.state.levels.has(l))) throw badRequest(`No floor ${level}`)
      for (const l of levels) energy.state.dim.set(l, percent / 100)
      note(t, role, `Common lighting ${level === 'all' ? 'on all floors' : `on ${level}`} set to ${percent}%`)
    },
    step(t, dt) {
      for (const s of sets) {
        if (!state.grid) {
          if (s.status !== 'running' && (t - state.lostAt) / 1000 >= START_SEC) s.status = s.blocked || s.fuelL <= 0 ? 'failed' : 'running'
        } else if (s.status === 'running') Object.assign(s, { status: 'cooling', coolUntil: t + 5 * MIN })
        else if (s.status === 'failed' || (s.status === 'cooling' && t >= s.coolUntil)) s.status = 'standby'
      }
      const on = sets.filter((s) => s.status === 'running')
      state.source = state.grid ? 'grid' : on.length ? 'dg' : 'ups'
      for (const s of sets) {
        s.kw = on.includes(s) && !state.grid ? energy.state.totalKw / on.length : 0
        if (s.status === 'running' || s.status === 'cooling') {
          s.runMin += dt / 60
          // A set cooling down off load still burns about a tenth of its full-load fuel.
          s.fuelL = Math.max(0, s.fuelL - (Math.max(s.kw, DG_RATING_KW * 0.1) * L_PER_KWH * dt) / 3600)
        }
      }
    },
  }
}

export const dgReading = (s) => ({
  status: s.status, kw: Math.round(s.kw), loadPct: Math.round((s.kw / DG_RATING_KW) * 100), ratingKw: DG_RATING_KW,
  fuelPct: Math.round((s.fuelL / DG_TANK_L) * 100), hoursLeft: Math.round((s.fuelL / (Math.max(s.kw, DG_RATING_KW * 0.75) * L_PER_KWH)) * 10) / 10,
})
