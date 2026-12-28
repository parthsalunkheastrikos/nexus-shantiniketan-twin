// Building blocks of an assistant reply.

/**
 * @typedef {{ label: string, value: number|string, unit?: string, id?: string, channel?: string }} Row
 * @typedef {{ title: string, unit: string, series: { name: string, id: string, channel: string, points: [number, number][] }[], band?: { from: number, to: number, label: string } }} Chart
 * @typedef {{ type: 'focusLevel'|'focusZone'|'focusUnit'|'focusAsset'|'openIncident', id: string, label: string }} Action
 * @typedef {{ text: string, evidence?: Row[], charts?: Chart[], actions?: Action[], answered?: boolean }} Reply
 */
import { UNITS } from '../sim/history.mjs'

const number = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 })
export const fmt = (v) => number.format(v)
export const whole = (v) => number.format(Math.round(v))
export const plural = (n, word) => `${whole(n)} ${word}${Math.round(n) === 1 ? '' : 's'}`

/** @returns {Row} */
export const row = (label, value, unit, id, channel) => ({ label, value, ...(unit && { unit }), ...(id && { id }), ...(channel && { channel }) })

/** Chart of stored history. @param {[string, string, string][]} lines [name, id, channel] @returns {Chart} */
export function chart(w, title, lines, from, to, band) {
  return {
    title, unit: UNITS[lines[0][2]],
    series: lines.map(([name, id, channel]) => ({ name, id, channel, points: w.history.series(id, channel, from, to).map((x) => [x.t, x.v]) })),
    ...(band && { band }),
  }
}

export const focusZone = (z) => ({ type: 'focusZone', id: z.id, label: `Show ${z.name}` })
export const focusAsset = (a) => ({ type: 'focusAsset', id: a.id, label: `Show ${a.label}` })
export const openIncident = (i) => ({ type: 'openIncident', id: i.id, label: `Open ${i.id}` })

/** @returns {Reply} */
export const cannot = (text) => ({ answered: false, text })
