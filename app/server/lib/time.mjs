// Simulated time is epoch milliseconds; the mall's wall clock is IST (fixed +05:30, no DST).

const IST_MS = 5.5 * 3600e3
export const MIN = 60e3
export const HOUR = 3600e3
export const DAY = 86400e3
export const QUARTER = 15 * MIN

export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/** Simulated start: Saturday 19 Dec 2026, 16:40 IST. */
export const START = Date.parse('2026-12-19T16:40:00+05:30')
export const OPEN_HOUR = 10
export const CLOSE_HOUR = 22

/** ISO string with the +05:30 offset. */
export const iso = (ms) => `${new Date(ms + IST_MS).toISOString().slice(0, 19)}+05:30`

/** Decimal hour of the day in IST, 0..24. */
export const hourOf = (ms) => (((ms + IST_MS) % DAY) + DAY) % DAY / HOUR

/** Midnight IST at the start of the day containing ms. */
export const dayStart = (ms) => Math.floor((ms + IST_MS) / DAY) * DAY - IST_MS

export const weekday = (ms) => new Date(ms + IST_MS).getUTCDay()

export const isWeekend = (ms) => weekday(ms) === 0 || weekday(ms) === 6

export const isOpen = (ms) => hourOf(ms) >= OPEN_HOUR && hourOf(ms) < CLOSE_HOUR

/** 'YYYY-MM-DD' in IST. */
export const dateKey = (ms) => iso(ms).slice(0, 10)

/** 'HH:MM' in IST. */
export const clockText = (ms) => iso(ms).slice(11, 16)

/** 'Saturday 19 Dec' */
export function dayText(ms) {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const d = new Date(ms + IST_MS)
  return `${DAY_NAMES[d.getUTCDay()]} ${d.getUTCDate()} ${months[d.getUTCMonth()]}`
}

/** Next time (strictly after ms) at which the IST clock shows the given decimal hour. */
export function nextAt(ms, hour) {
  const t = dayStart(ms) + hour * HOUR
  return t > ms ? t : t + DAY
}
