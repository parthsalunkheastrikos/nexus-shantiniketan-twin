// Reads a time window out of a question ("Saturday afternoon", "yesterday", "14 Dec").
import { clockText, DAY, DAY_NAMES, dayStart, dayText, HOUR, weekday } from '../lib/time.mjs'

const PARTS = [
  [/\bmorning\b/, 'morning', 10, 12],
  [/\blunch(time)?\b/, 'lunchtime', 12, 15],
  [/\bafternoon\b/, 'afternoon', 12, 18],
  [/\bevening\b/, 'evening', 17, 22],
  [/\b(to)?night\b/, 'night', 20, 24],
]
const MONTHS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ')

function findDay(q, now) {
  const today = dayStart(now)
  if (/\bday before yesterday\b/.test(q)) return today - 2 * DAY
  if (/\byesterday\b|\blast night\b/.test(q)) return today - DAY
  const named = q.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/)
  if (named) {
    const year = new Date(now).getUTCFullYear()
    const text = `${year}-${String(MONTHS.indexOf(named[2]) + 1).padStart(2, '0')}-${named[1].padStart(2, '0')}T00:00:00+05:30`
    return Date.parse(text) || null
  }
  const i = DAY_NAMES.findIndex((d) => new RegExp(`\\b${d.toLowerCase()}s?\\b`).test(q))
  if (i < 0) return /\btoday\b|\btonight\b|\bthis (morning|afternoon|evening)\b/.test(q) ? today : null
  const back = (weekday(now) - i + 7) % 7
  return today - (back === 0 && /\blast\b/.test(q) ? 7 : back) * DAY
}

/**
 * @typedef {{ from: number, to: number, day: number, label: string, given: boolean, problem: string|null, hours: [number, number] }} Window
 * @param {string} q lower-case question @param {object} w world @returns {Window}
 */
export function readWindow(q, w) {
  const range = w.history.range()
  const found = findDay(q, w.t)
  const day = found ?? dayStart(w.t)
  const part = PARTS.find(([re]) => re.test(q))
  const hours = part ? [part[2], part[3]] : [0, 24]
  const start = day + hours[0] * HOUR
  const end = day + hours[1] * HOUR
  const label = `${dayText(day)}${part ? ` ${part[1]}` : ''}`
  let problem = null
  if (start >= w.t) problem = `${label} has not happened yet in the simulation. It is ${dayText(w.t)}, ${clockText(w.t)}.`
  else if (end <= range.from) problem = `My data starts on ${dayText(range.from)}, ${clockText(range.from)}. ${label} is before that.`
  return { from: Math.max(start, range.from), to: Math.min(end, w.t), day, label, given: found !== null || !!part, problem, hours }
}

/** The same clock hours on every other day with complete data. */
export function otherDays(window, w) {
  const range = w.history.range()
  const days = []
  for (let d = dayStart(range.from); d <= dayStart(w.t); d += DAY) {
    const from = d + (window.from - window.day)
    const to = d + (window.to - window.day)
    if (d !== window.day && from >= range.from && to <= range.to) days.push({ day: d, from, to })
  }
  return days
}
