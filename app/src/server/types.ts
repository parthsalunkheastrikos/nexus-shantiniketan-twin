import type { AreaKind, Asset, AssetType, LevelId, P, Unit } from '../data/types'
export type { AreaKind, Asset, AssetType, LevelId, P, Unit }

/** Contract of docs/API.md. Names and shapes follow that file exactly. */
export interface Clock { time: number; iso: string; speed: 1 | 10 | 60; paused: boolean; open: boolean }
export type Reading = Record<string, number | string | boolean>
export type Readings = Record<string, Reading>
export type MeterSystem = 'chillers' | 'heatRejection' | 'ahus' | 'lighting' | 'verticalTransport' | 'parking' | 'other'
export interface Zone { id: string; name: string; level: LevelId; kind: 'retail' | 'foodCourt' | 'cinema'; polygon: P[]; centre: P; areaSqm: number; comfortCapacity: number }
export interface Entrance { id: string; name: string; side: 'S' | 'W' | 'N' | 'E'; level: LevelId; at: P; zone: string }
export type Role = 'mall-manager' | 'command-centre' | 'security-lead' | 'cctv-operator' | 'guard' | 'first-aider' | 'facility-manager' | 'hvac-technician'
  | 'electrician' | 'plumber' | 'housekeeping-lead' | 'housekeeping' | 'parking-supervisor' | 'parking-marshal' | 'tenant'
export type StaffRole = Exclude<Role, 'tenant'>

export interface Place { level: LevelId; at: P; h: number; label: string; zone: string | null; unitId: string | null; areaId: string | null; assetId: string | null }
export type ScenarioId = string
export interface Step { id: string; title: string; role: StaffRole; kind: 'task' | 'approval'; status: 'pending' | 'done' | 'approved' | 'rejected' | 'skipped'; doneAt: string | null; doneBy: StaffRole | null; note: string | null; module?: Module; auto?: boolean }
export interface Evidence { system: string; label: string; value: number | string; unit?: string; id?: string; channel?: string; at: string; phase: 'detected' | 'recovered'; module?: Module }
export interface Incident {
  id: string; scenarioId: ScenarioId; title: string; useCase: string
  category: 'security' | 'safety' | 'building' | 'housekeeping' | 'energy' | 'parking' | 'crowd' | 'tenant'
  severity: 'critical' | 'high' | 'medium' | 'low'
  status: 'developing' | 'open' | 'in-progress' | 'recovering' | 'closed' | 'rejected'
  what: string | null; when: string | null; how: string | null; tackle: string
  startedAt: string; closedAt: string | null; location: Place | null; cameraIds: string[]; ticketId: string | null
  openStepId: string | null; steps: Step[]; evidence: Evidence[]
  sla: { ackDueAt: string | null; resolveDueAt: string | null; acknowledgedAt: string | null; breached: boolean }
  timeline: { at: string; actor: string; text: string }[]; simulated: true
  loop?: null | LoopStep[]; prevent?: Prevent | null; beats?: { at: string; clock: string; key: string; text: string }[]
  rule?: null | { id: string; name: string; module: Module; logic: string; threshold: number; unit: string; value: number | null }
  comparison?: Comparison | null; autoplay?: boolean; archived?: boolean
}
export type Module = 'Konnekt' | 'Datalake' | 'ML & AI Central' | 'BPM' | 'Viz & AstriVerse' | 'Agentic (S!a)' | 'Sys Admin'
export interface LoopStep { key: 'what' | 'when' | 'how' | 'tackle' | 'prevent'; title: string; text: string; modules: Module[] }
export interface Prevent {
  found: boolean; text: string; needed: number; count: number; searched: { from: string; to: string; days: number }
  occurrences: { id: string; at: string; detectedAt: string; closedAt: string | null; weekday: string; place: string; current: boolean; link: string }[]
  commonFactors: { key: string; label: string; value: string; id?: string; matches: number; of: number }[]
  advice: null | { action: string; role: StaffRole; effect: string; effectIsEstimate: true; needsApproval: true; basedOn: string[]; module: Module }
  module: Module; rule: string; computedAt: string; simulated: true
}
export interface Comparison { label: string; illustrative: true; rows: { question: string; today: { text: string; minutes: number | null }; withSiap: { text: string; minutes: number | null } }[]; totalMinutes: { today: number; withSiap: number } }
export interface Ticket {
  evidence?: Evidence[]; finding?: { cause: string; text: string; zoneId: string; assetId: string; incidentId: string | null }; roundId?: string
  id: string; kind: 'incident' | 'maintenance' | 'washroom' | 'round'; title: string; detail?: string; category?: MaintenanceCategory
  priority: 'P1' | 'P2' | 'P3'; role: StaffRole; assignee?: string; status: 'open' | 'in-progress' | 'closed'
  createdAt: string; dueAt: string; closedAt: string | null; breached: boolean; location: Place
  incidentId?: string; unitId?: string; washroomId?: string; log: { at: string; actor: string; text: string }[]
}
export type MaintenanceCategory = 'hvac' | 'electrical' | 'plumbing' | 'cleaning' | 'other'
export interface Marker { id: string; type: 'bag' | 'person-down' | 'intruder'; level: LevelId; at: P; since: number }
export interface Snapshot { type: 'snapshot'; seq: number; clock: Clock; readings: Readings; markers: Marker[]; incidents: Incident[]; tickets: Ticket[]; rounds?: Round[]; simulated: true }
export interface Delta { type: 'delta'; seq: number; clock: Clock; changes?: Readings; markers?: Marker[]; incidents?: Incident[]; tickets?: Ticket[]; rounds?: Round[] }

export interface Scenario { id: ScenarioId; title: string; summary: string; useCase: string; severity: Incident['severity']; category: Incident['category']; available: boolean; reason: string | null; availableAt: string | null; activeIncidentId: string | null; story?: { startsAt: string } | null; ruleId?: string }
export interface IncidentAction { action: 'acknowledge' | 'complete' | 'approve' | 'reject' | 'assign'; role: StaffRole; stepId?: string; assignee?: StaffRole; note?: string }
export interface History { id: string; channel: string; unit: string; kind: 'reading' | 'sum15min'; from: string; to: string; stepMin: 15; points: [number, number][] }
export interface Heatmap { at: string; level: LevelId; cell: number; origin: P; cols: number; rows: number; values: (number | null)[]; max: number; unit: string; spreadAssumed: true }

export interface Clip { id: string; cameraId: string; nvr: string; level: LevelId; label: string; available: boolean; simulated: true }
export interface FootageRequest {
  id: string; unitId: string; incidentId: string; createdAt: string; from: string; to: string; reason: string
  status: 'awaiting-review' | 'awaiting-approval' | 'approved' | 'rejected' | 'shared' | 'revoked'
  clips: Clip[]; share: null | { token: string; url: string; expiresAt: string; watermark: string; views: number; revoked: boolean }
  audit: { at: string; actor: string; action: string; detail: string }[]
}
export interface Vehicle { id: string; plate: string; label: string; kind: 'car' | 'twoWheeler'; benefit: 'free' | 'validated'; addedAt: string; parkedNow: boolean }
export interface Tenant { unit: Unit; footageRequests: FootageRequest[]; vehicles: Vehicle[]; tickets: Ticket[] }
export interface FoundVehicle { plate: string; kind: 'car' | 'twoWheeler'; zoneId: string; zoneName: string; level: LevelId; levelName: string; at: P; h: number; basement: 'B1' | 'B2' | null; enteredAt: string; minutesParked: number; whitelisted: boolean; validated?: boolean; note: string }
export type EventType = 'crowding' | 'loitering' | 'unattended-object' | 'intrusion' | 'slip-fall' | 'door-held' | 'camera-offline' | 'camera-tampered' | 'camera-restored' | 'queue-spill'
export interface CameraEvent { id: string; type: EventType; at: string; cameraId: string; nvr: string; level: LevelId; zone: string; confidence: number; note: string; incidentId?: string }
export interface CameraEvents { total: number; searched: { cameras: number; nvrs: number }; from: string; to: string; events: CameraEvent[] }
export interface Energy {
  from: string; to: string; scope: string; kw: number; kwh: number; coolingTr: number
  systems: { key: MeterSystem; meterId: string; kw: number; kwh: number }[]; levels: { key: LevelId; meterId: string; kw: number; kwh: number }[]
  byHour: { hour: number; kwh: number }[]
  chillers: { id: string; expectedCop: number; status: string; loadPct: number; kw: number; cop: number; excessPct: number }[]
}
export interface Answer {
  question: string; intent: string; answered: boolean; text: string
  evidence: { label: string; value: number | string; unit?: string; id?: string; channel?: string }[]
  charts: { title: string; unit: string; series: { name: string; id: string; channel: string; points: [number, number][] }[]; band?: { from: number; to: number; label: string } }[]
  actions: { type: 'focusLevel' | 'focusZone' | 'focusUnit' | 'focusAsset' | 'openIncident'; id: string; label: string }[]
  report?: Report; suggestions?: string[]; askedAt: string; engine: 'rule-based'; simulated: true
}
export interface Report {
  kind: 'daily' | 'weekly'; from: string; to: string; partial: boolean; title: string
  totals: Record<string, number>; sections: { title: string; text: string }[]; incidentIds: string[]; simulated: true
}
export interface ApiError { error: { code: string; message: string; details?: Record<string, unknown> } }

export interface NvrCapacity {
  totals: { nvrs: number; channels: number; used: number; spare: number; usedPct: number; camerasOk: number }
  nvrs: { id: string; name: string; channels: number; used: number; spare: number; usedPct: number; health: 'ok' | 'attention'; camerasOk: number; camerasDown: string[]; recording: { status: string; lostMinutes24h: number; recordedPct24h: number; keepsDays: number } }[]
}
export type Look = 'upper' | 'lower' | 'bag' | 'hat'
export interface Sighting { id: string; cameraId: string; nvr: string; at: string; level: LevelId; position: P; h: number; zone: string; label: string; attributes: Record<Look, string>; confidence: number }
export interface AttributeSearch { from: string; to: string; searched: { cameras: number; nvrs: number }; total: number; sightings: Sighting[]; walks: { id: string; from: string; to: string; minutes: number; levels: LevelId[]; nvrs: string[]; confidence: number; sightings: Sighting[] }[]; note: string }
export interface RuleChange { at: string; role: StaffRole; from: number; to: number; note: string | null }
export interface Rule { id: string; name: string; category: string; module: Module; owner: StaffRole; scenarioId: string | null; logic: string; threshold: number; unit: string; default: number; min: number; max: number; step: number; isDefault: boolean; lastChanged: RuleChange | null; changes: RuleChange[] }
export interface Parking {
  totals: { cars: number; twoWheelers: number; carsFree: number; twFree: number; entriesToday: number; exitsToday: number; turnedAwayToday: number }
  zones: { id: string; name: string; level: LevelId; cars: number; twoWheelers: number; carsUsed: number; carsFree: number; twUsed: number; twFree: number; usedPct: number; full: boolean }[]
  gates: { id: string; label: string; lanes: number; status: string; perMin: number; queue: number; passPerMin: number; onRoad: number; exitQueue: number; exitPerMin: number }[]
  redirect: boolean; signs: { id: string; message: string; level: string }[]; barriers: { id: string; label: string; entry: string; status: string; since: string | null }[]
}
export interface AnprRead { at: string; dir: 'in' | 'out'; plate: string; kind: 'car' | 'twoWheeler'; gateId: string; zoneId: string; whitelisted: boolean; validated?: boolean; pass?: boolean; tag: 'read' | 'none' | 'mismatch' }
export interface StaffTask {
  id: string; type: 'incident-step' | 'ticket' | 'round'; role: StaffRole; title: string; about: string; priority: 'P1' | 'P2' | 'P3'; status: 'open' | 'in-progress'; since: string; dueAt: string; overdue: boolean; location: Place
  incidentId?: string; stepId?: string; ticketId?: string; roundId?: string; checkpointId?: string; assignee?: string
  procedure?: { id: string; title: string; role: StaffRole; status: Step['status'] }[]; auto?: boolean; actions: { label: string; method: 'POST'; path: string; body: Record<string, unknown> }[]
}
export interface StaffTasks { role: StaffRole; name: string; team: string; total: number; tasks: StaffTask[] }
export interface StaffSummary { role: StaffRole; name: string; team: string; openTasks: number; overdue: number; doneToday: number }
interface Spot { assetId: string; label: string; level: LevelId; at: P; h: number }
export interface Checkpoint extends Spot { id: string; dueAt: string; status: 'pending' | 'done' | 'missed' | 'late'; doneAt: string | null; auto: boolean; note: string | null; ticketId: string | null; checks: { key: string; text: string; ok: boolean | null }[] }
export interface Round { id: string; routeId: string; name: string; role: StaffRole; team: string; status: 'in-progress' | 'completed' | 'incomplete'; auto: boolean; startedAt: string; dueAt: string; endedAt: string | null; done: number; missed: number; late: number; of: number; checkpoints: Checkpoint[] }
export interface PatrolRoute { id: string; name: string; role: StaffRole; team: string; starts: string[]; nextAt: string; checkpoints: (Spot & { id: string })[] }
export interface TenantInsights {
  unitId: string; name: string; from: string; to: string; zone: string; totals: { passersBy: number; visitors: number; captureRatePct: number | null; dwellMin: number }; now: { visitorsLast15Min: number; inStore: number }
  previous: null | { passersBy: number; visitors: number; captureRatePct: number | null }; peers: null | { stores: number; captureRatePct: number; basis: string }
  byDay: { date: string; weekday: string; passersBy: number; visitors: number; captureRatePct: number | null; partial: boolean }[]; byHour: { hour: number; passersBy: number; visitors: number; captureRatePct: number | null }[]
  busiestHour: number; quietestHour: number; advice: string
}
export interface Validation { id: string; unitId: string; plate: string; billNo: string; amount: number; benefit: { freeMinutes: number; assumed: true }; validatedAt: string; freeUntil: string; zoneName: string }
export interface Kpi {
  key: string; label: string; unit: string; value: number | null; previous: number | null; changePct: number | null; better: 'up' | 'down'; method: string
  byDay?: { date: string; value: number }[]; perVisitorKwh?: number | null; created?: number; closed?: number; late?: number; incidents?: number
  parts?: { key: string; label: string; weight: number; value: number | null }[]
}
export interface Impact { label: string; measured: false; source: string; basis: string; levers: { key: string; lever: string; lowPct: number; highPct: number; of: string; how: string; measuredBy: string }[] }

export interface Generator { id: string; status: 'standby' | 'running' | 'cooling' | 'failed'; kw: number; loadPct: number; ratingKw: number; fuelPct: number; hoursLeft: number }
export interface Plant { id: string; label: string; status: string; levelPct?: number; loadPct?: number; runtimeMin?: number; flowKlh?: number }
export interface Building {
  power: { source: 'grid' | 'dg' | 'ups'; grid: boolean; loadKw: number; shed: boolean; generators: Generator[] }
  lighting: { level: LevelId; set: number; levelPct: number; kw: number; circuits: number }[]
  chillers: Plant[]; towers: Plant[]; pumps: Plant[]; ahus: Plant[]; fcus: Plant[]; tanks: Plant[]; stp: Plant[]; lifts: Plant[]; escalators: Plant[]; firePanels: Plant[]; ups: Plant[]
  log: { at: string; by: string; text: string }[]
}
export interface Analytics { analytics: { name: string; scenarioId: string | null; ruleId: string | null; logic: string; count24h: number; activeIncidentId: string | null }[]; camerasOk: number; cameras: number }
export interface Advice {
  id: string; area: 'security' | 'lighting' | 'power' | 'dg' | 'parking' | 'comfort' | 'washrooms' | 'crowd' | 'tenants' | 'footfall'; title: string
  readings: { label: string; value: number | string; unit?: string }[]; effect: string; role: StaffRole; who: string; dueAt: string; urgency: 'high' | 'medium' | 'low'; rule: string
  status: 'proposed' | 'approved' | 'done'; ticketId?: string; approvedAt?: string; doneAt?: string; outcome?: { worked: boolean | null; text: string }
}
export interface ShopAdvice { id: string; title: string; readings: Advice['readings']; effect: string; who: string; dueAt: string; status: Advice['status']; ticketId?: string; outcome?: Advice['outcome'] }
export interface Shop {
  unitId: string; zoneId: string; cards: ShopAdvice[]
  compare: { youPct: number; mallPct: number; category: null | { stores: number; changePct: number } }
  week: { date: string; weekday: string; visitors: number; busiestHour: number; atBusiest: number }[]
  requests: { total: number; onTime: number; late: number; open: number }; validation: { total: number; today: number; week: number }
}
export interface ParkingStays {
  overstays: { limitHours: number; afterClosing: boolean; count: number; list: { plate: string; kind: Vehicle['kind']; zoneId: string; zoneName: string; enteredAt: string; minutes: number; tag: AnprRead['tag'] }[] }
  exitNotRead: { plate: string; zoneName: string; enteredAt: string; leftAt: string }[]
  passes: { noticeDays: number; passes: { id: string; plate: string; until: string; daysLeft: number; status: 'active' | 'expiring' | 'expired'; parkedNow: boolean }[] }
  report: { entries: number; left: number; averageStayMin: number | null; stays: { label: string; visits: number }[] }
  sources: { fromOperator: string[]; added: string[] }
}
