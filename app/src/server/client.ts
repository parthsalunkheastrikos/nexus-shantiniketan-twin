import type {
  AnprRead, Answer, ApiError, AttributeSearch, CameraEvents, Clip, Clock, Energy, Entrance, FootageRequest, FoundVehicle, Heatmap, History, Incident, NvrCapacity, Parking, ParkingStays, PatrolRoute, Round, Rule, StaffSummary, StaffTask, StaffTasks, TenantInsights, Validation, IncidentAction, LevelId,
  Advice, Analytics, Building, Impact, Kpi, MaintenanceCategory, Report, Scenario, Shop, ShopAdvice, StaffRole, Tenant, Ticket, Vehicle, Zone, Look,
} from './types'
import { apiUrl } from './urls'

/** Sent on the window when the backend says the session is over. */
export const SIGNED_OUT = 'signed-out'

/** Every call to the simulator goes through here. Paths and shapes: docs/API.md. */
export class ApiFailure extends Error {
  constructor(readonly status: number, readonly code: string, message: string, readonly details?: Record<string, unknown>) { super(message) }
}
async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response
  try { res = await fetch(apiUrl(path), { credentials: 'include', ...init }) } catch { throw new ApiFailure(0, 'offline', 'The simulator is not answering.') }
  if (res.status === 401 && !path.startsWith('/auth/')) window.dispatchEvent(new Event(SIGNED_OUT))
  if (res.status === 204) return undefined as T
  const type = res.headers.get('content-type') ?? ''
  if (!type.includes('json')) throw new ApiFailure(res.status, 'offline', 'The simulator is not running.')
  const body: unknown = await res.json()
  if (!res.ok) { const e = (body as ApiError).error; throw new ApiFailure(res.status, e?.code ?? 'error', e?.message ?? `Request failed (${res.status})`, e?.details) }
  return body as T
}
const post = <T>(path: string, body: unknown = {}) => call<T>(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
const query = (o: Record<string, string | number | undefined>) => {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== '') q.set(k, String(v))
  const s = q.toString()
  return s ? `?${s}` : ''
}
const id = encodeURIComponent

export const api = {
  session: () => call<{ required: boolean; signedIn: boolean }>('/auth/session'),
  login: (body: { username: string; password: string }) => post<undefined>('/auth/login', body),
  logout: () => post<undefined>('/auth/logout'),
  zones: () => call<{ zones: Zone[]; entrances: Entrance[] }>('/zones'),
  history: (o: { id: string; channel: string; from?: string; to?: string }) => call<History>(`/history${query(o)}`),
  catalogue: () => call<{ units: Record<string, string>; sumChannels: string[]; entities: Record<string, string[]> }>('/history/catalogue'),
  sim: (body: { speed?: 1 | 10 | 60; paused?: boolean }) => post<Clock>('/sim', body),
  jump: (body: { minutes: number } | { to: string }) => post<Clock>('/sim/jump', body),
  reset: () => post<Clock>('/sim/reset'),
  scenarios: () => call<{ scenarios: Scenario[] }>('/scenarios'),
  trigger: (scenario: string, body: { fastForward?: boolean; autoJump?: boolean; story?: boolean; autoplay?: boolean }) => post<{ incident: Incident; clock: Clock }>(`/scenarios/${id(scenario)}/trigger`, body),
  act: (incident: string, body: IncidentAction) => post<{ incident: Incident }>(`/incidents/${id(incident)}/actions`, body),
  actTicket: (ticket: string, body: { action: 'assign' | 'start' | 'complete'; role: StaffRole; assignee?: string; note?: string }) => post<{ ticket: Ticket }>(`/tickets/${id(ticket)}/actions`, body),
  tenant: (unit: string) => call<Tenant>(`/tenant/${id(unit)}`),
  requestFootage: (unit: string, body: { from: string; to: string; reason: string }) => post<{ request: FootageRequest; incidentId: string }>(`/tenant/${id(unit)}/footage-requests`, body),
  addVehicle: (unit: string, body: { plate: string; label?: string; kind?: Vehicle['kind']; benefit?: Vehicle['benefit'] }) => post<{ vehicle: Vehicle }>(`/tenant/${id(unit)}/vehicles`, body),
  removeVehicle: (unit: string, vehicle: string) => call<undefined>(`/tenant/${id(unit)}/vehicles/${id(vehicle)}`, { method: 'DELETE' }),
  addTicket: (unit: string, body: { category: MaintenanceCategory; title: string; detail?: string; priority?: Ticket['priority'] }) => post<{ ticket: Ticket }>(`/tenant/${id(unit)}/tickets`, body),
  footage: (request: string) => call<{ request: FootageRequest }>(`/footage-requests/${id(request)}`),
  share: (token: string) => call<{ share: { requestId: string; watermark: string; expiresAt: string; from: string; to: string; clips: Clip[]; note: string } }>(`/share/${id(token)}`),
  findCar: (plate: string) => call<{ vehicle: FoundVehicle }>(`/parking/find${query({ plate })}`),
  cameraEvents: (o: { type?: string; level?: string; zone?: string; nvr?: string; cameraId?: string; from?: string; to?: string; limit?: number }) => call<CameraEvents>(`/cameras/events${query(o)}`),
  washrooms: () => call<{ limits: { odour: number; visitsBeforeCleaning: number }; washrooms: { id: string; label: string; status: 'ok' | 'due' | 'cleaning' | 'attention'; usesToday: number; usesSinceClean: number; odour: number; soapPct: number; tissuePct: number; cleanedAt: string }[] }>('/washrooms'),
  washroomFeedback: (wc: string, body: { rating: 1 | 2 | 3 | 4 | 5; issue?: string }) => post<{ ticket: Ticket | null; thanks: true }>(`/washrooms/${id(wc)}/feedback`, body),
  heatmap: (level: LevelId) => call<Heatmap>(`/crowd/heatmap${query({ level })}`),
  energy: () => call<Energy>('/energy'),
  building: () => call<Building>('/building'),
  setLighting: (body: { level: LevelId | 'all'; percent: number; role: StaffRole }) => post<Building>('/lighting', body),
  analytics: () => call<Analytics>('/security/analytics'),
  assistant: () => call<{ name: string; note: string; suggestions: string[] }>('/assistant'),
  parking: () => call<Parking>('/parking'),
  anpr: (o: { limit?: number; dir?: 'in' | 'out' }) => call<{ reads: AnprRead[] }>(`/parking/anpr${query(o)}`),
  stays: () => call<ParkingStays>('/parking/stays'),
  nvrs: () => call<NvrCapacity>('/cameras/nvrs'),
  lookOptions: () => call<{ example: Partial<Record<Look, string>> } & Record<string, unknown>>('/cameras/search/options'),
  findLook: (o: Partial<Record<Look, string>>) => call<AttributeSearch>(`/cameras/search${query(o)}`),
  rules: (o: { category?: string } = {}) => call<{ rules: Rule[]; note: string }>(`/rules${query(o)}`),
  setRule: (rule: string, body: { threshold: number; role: StaffRole; note?: string }) => call<{ rule: Rule }>(`/rules/${id(rule)}`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
  resetRules: () => post<{ rules: Rule[] }>('/rules/reset', { role: 'mall-manager' }),
  staff: () => call<{ staff: StaffSummary[] }>('/staff'),
  tasks: (role: StaffRole) => call<StaffTasks>(`/staff/tasks${query({ role })}`),
  /** Task actions come from the server ready to send. */
  doTask: (a: StaffTask['actions'][number], note?: string) => post<unknown>(a.path.replace(/^\/api/, ''), note ? { ...a.body, note } : a.body),
  patrolRoutes: () => call<{ routes: PatrolRoute[] }>('/rounds/routes'),
  startRound: (routeId: string, role: StaffRole) => post<{ round: Round }>('/rounds', { routeId, role }),
  takeRound: (round: string, role: StaffRole) => post<{ round: Round }>(`/rounds/${id(round)}/take`, { role }),
  checkIn: (round: string, checkpoint: string, body: { role: StaffRole; checks: { key: string; ok: boolean }[]; photo?: boolean; note?: string }) => post<{ round: Round }>(`/rounds/${id(round)}/checkpoints/${id(checkpoint)}`, body),
  insights: (unit: string) => call<{ insights: TenantInsights }>(`/tenant/${id(unit)}/insights`).then((r) => r.insights),
  validations: (unit: string) => call<{ total: number; today: number; billsToday: number; minimumBill: number; validations: Validation[] }>(`/tenant/${id(unit)}/validations`),
  validate: (unit: string, body: { plate: string; billNo: string; amount: number }) => post<{ validation: Validation }>(`/tenant/${id(unit)}/validations`, body),
  incidents: (o: { archived?: string; status?: string } = {}) => call<{ incidents: Incident[] }>(`/incidents${query(o)}`),
  kpis: () => call<{ kpis: Kpi[]; from: string; to: string }>('/kpis'),
  impact: () => call<Impact>('/impact'),
  dailyReport: (date?: string) => call<{ report: Report }>(`/reports/daily${query({ date })}`),
  weeklyReport: () => call<{ report: Report }>('/reports/weekly'),
  advice: () => call<{ advice: Advice[]; note: string }>('/advice'),
  approveAdvice: (card: string, role: StaffRole) => post<{ advice: Advice }>(`/advice/${id(card)}/approve`, { role }),
  shop: (unit: string) => call<{ shop: Shop }>(`/tenant/${id(unit)}/advice`).then((r) => r.shop),
  shopAct: (unit: string, card: string, action: 'approve' | 'done') => post<{ advice: ShopAdvice }>(`/tenant/${id(unit)}/advice/${id(card)}/${action}`),
  ask: (question: string) => post<Answer>('/assistant', { question }),
}
