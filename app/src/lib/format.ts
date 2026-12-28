const IST = { timeZone: 'Asia/Kolkata' } as const
const time = new Intl.DateTimeFormat('en-IN', { ...IST, hour: '2-digit', minute: '2-digit', hour12: false })
const day = new Intl.DateTimeFormat('en-IN', { ...IST, weekday: 'short', day: 'numeric', month: 'short' })
const n = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }), n1 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 })
export const clockText = (t: number | string) => time.format(new Date(t))
export const dayText = (t: number | string) => day.format(new Date(t))
export const num = (v: number, digits = 0) => (digits ? n1 : n).format(v)
export const sqm = (sqft: number) => `${num(sqft)} sq ft (${num(sqft * 0.092903)} m²)`
export function countdown(ms: number) {
  const late = ms < 0, m = Math.floor(Math.abs(ms) / 60000), s = Math.floor((Math.abs(ms) % 60000) / 1000)
  const text = m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : m >= 10 ? `${m} min` : `${m}:${String(s).padStart(2, '0')} min`
  return late ? `${text} over` : text
}
export const roleName = (r: string) => ({ 'hvac-technician': 'HVAC technician', 'cctv-operator': 'CCTV operator', 'command-centre': 'Command centre' } as Record<string, string>)[r] ?? r.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase())
