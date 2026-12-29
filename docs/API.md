# Simulator API

<!-- v2 list -->
## v2 additions

Everything here is additive: no field or endpoint of v1 was renamed or removed. Ids and numbers in the older examples may differ a little from what you see.

1. Five-step loop, PREVENT and the hero parking story: new `Incident` fields (`loop`, `prevent`, `beats`, `rule`, `comparison`), the Saturday story trigger, boom barriers, archived incidents, hourly summary. [Read](#1-five-step-loop-prevent-and-the-hero-parking-story)
2. Recorder capacity and search by clothing: `GET /api/cameras/nvrs` (channels used and spare, recording health) and `GET /api/cameras/search` (sightings by clothing across all 9 recorders). [Read](#2-recorder-capacity-and-search-by-clothing)
3. Rules (Glass Box): `GET /api/rules`, `PUT /api/rules/:id`, `POST /api/rules/reset`: every threshold in plain language, who changed it, and changes that act at once. [Read](#3-rules-glass-box)
4. Staff tasks and digital rounds: `GET /api/staff/tasks?role=` (the phone list for mall and 360 Info Solutions staff) and `/api/rounds` (routes, checkpoints, checklists, missed-checkpoint alerts). [Read](#4-staff-tasks-and-digital-rounds)
5. Tenant insights, parking validation and comfort evidence: `GET /api/tenant/:unitId/insights`, `/api/tenant/:unitId/validations`, and the air handler data on every comfort ticket. [Read](#5-tenant-insights-parking-validation-and-comfort-evidence)
6. Building services: new asset types: fire panels, fan coil units, UPS, lighting circuits, water tanks and the sewage plant, with live state. All marked assumed; fire panels are monitor only. [Read](#6-building-services-new-asset-types)
7. KPIs, indicative impact, before and after, module tags: `GET /api/kpis`, `GET /api/impact`; `comparison` and `module` on incidents (section 1); a new S!a question about repeat patterns. [Read](#7-kpis-indicative-impact-before-and-after-module-tags)
8. Crowding and loitering stories, and a routine task for every staff role. [Read](#8-crowding-and-loitering-stories-routine-tasks)
<!-- /v2 list -->

Start: `node server/index.mjs` in `app/`. Base address `http://127.0.0.1:4180`. In development the Vite server (port 5180) proxies `/api` and `/ws`.
Examples are real responses. Long arrays are cut to their first items.

Everything here is **simulated** except the geometry, unit numbers and tenant names. Show that in the UI.

## Conventions

- JSON in, JSON out. Unknown fields and unknown query parameters are refused with 400.
- Response times are ISO text with `+05:30`. Exceptions, in epoch milliseconds: `clock.time`, chart and history `points`, and `markers[].since`.
- Input times: `2026-12-19T13:30` is read as IST. With an offset in a URL, write `+` as `%2B`. A plain date means midnight IST.
- All times are **simulated** time. Count SLA down against `clock.time`, never the browser clock.
- `h` is metres above the UG floor (three.js `y`). `at` is `[e, n]`; three.js `x = e`, `z = -n`. `heading` is degrees clockwise from north.
- Changing requests need an `Origin` of `localhost` or `127.0.0.1` (any port) or none; others get 403.
- Roles are sent in the body. There are no passwords and **no authentication**: this shows a workflow, not security.

Errors always look like this. Status codes: 400 bad input, 403 wrong role or origin, 404 unknown, 409 not possible in the current state, 410 link expired or withdrawn.

```ts
interface ApiError { error: { code: string; message: string; details?: Record<string, unknown> } }
```

## Shared types

`Mall`, `Unit`, `Area`, `Level`, `LevelId`, `P` and `AssetType` are in `docs/ARCHITECTURE.md`, section 4.

```ts
interface Clock { time: number /* epoch ms */; iso: string; speed: 1 | 10 | 60; paused: boolean; open: boolean /* mall open */ }

interface Asset { id: string; type: AssetType; level: LevelId; at: P; h: number; heading?: number; label: string
  zone?: string            // zone id, 'PARKING', or 'RF'; missing on the terrace for plant
  meta?: Record<string, unknown> }   // assumed | positionAssumed | splitAssumed: true = our assumption
// meta by type
//   camera      { nvr: 'NVR-1'..'NVR-9'; channel: number; view: 'entrance'|'escalator'|'lift'|'passage'|'parking'|'backOfHouse'; basement?: 'B1'|'B2'; positionAssumed: true }
//   nvr         { cameras: number }
//   ahu         { serves: zoneId }           sensor { measures: ['tempC', 'co2'] }
//   lift        { areaId: string|null; use: 'passenger'|'service'; serves: LevelId[] }
//   escalator   { areaId: string|null; direction: 'up'|'down'; directionAssumed: true }
//   washroom    { areaId: string; staff: boolean }
//   parkingZone { cars: number; twoWheelers: number; basement?: 'B1'|'B2'; gate: string }
//   gate        { kind: 'pedestrian'; side: 'S'|'W'|'N'|'E' } | { kind: 'vehicle'; lanes: number; anpr: true }
//   securityLane{ gate: string; lane: number }
//   signage     { audience: 'visitors'|'drivers'; gate?: string }
//   meter       { system?: MeterSystem; meterLevel?: LevelId; covers?: string }
//   chiller     { standby: boolean }

type MeterSystem = 'chillers'|'heatRejection'|'ahus'|'lighting'|'verticalTransport'|'parking'|'other'

interface Zone { id: string            // 'LG-W', 'UG-C', 'TF-FC' (food court), 'TF-CX' (multiplex)
  name: string; level: LevelId; kind: 'retail'|'foodCourt'|'cinema'; polygon: P[]; centre: P; areaSqm: number
  comfortCapacity: number }            // people

interface Entrance { id: string /* gate asset id */; name: string; side: 'S'|'W'|'N'|'E'; level: LevelId; at: P; zone: string }

type Role = 'mall-manager'|'command-centre'|'security-lead'|'cctv-operator'|'guard'|'first-aider'|'facility-manager'|'hvac-technician'
  |'electrician'|'plumber'|'housekeeping-lead'|'housekeeping'|'parking-supervisor'|'tenant'
type StaffRole = Exclude<Role, 'tenant'>       // 'mall-manager' may act for any role
```

Zones are our assumption (thirds of each floor, plus food court and multiplex). A retail zone's polygon can overlap the food court or multiplex: draw those on top.

### Readings

`Readings` maps an id (`'mall'`, a zone id or an asset id) to flat fields. The fields depend on the kind of thing:

```ts
type Readings = Record<string, Record<string, number | string | boolean>>
interface MallReading { open: boolean; people: number; entriesToday: number; kw: number; kwhToday: number; outdoorC: number
  carsUsed: number; carsFree: number; twUsed: number; twFree: number; camerasOk: number; openIncidents: number }
interface ZoneReading { people: number; loadPct: number /* of comfortCapacity */; dwellMin: number; tempC: number; co2: number }
interface AhuReading { status: 'running'|'night'; damperPct: number; commandPct: number; kw: number }
interface EntranceReading { status: 'open'|'closed'|'cordoned'; perMin: number; queue: number; waitSec: number; queueIn10: number; lanesOpen: number; entriesToday: number } // GATE-S/W/N/E
interface LaneReading { status: 'open'|'closed' }
interface ParkingZoneReading { carsUsed: number; carsFree: number; twUsed: number; twFree: number }
interface VehicleGateReading { status: 'open'|'slow'; perMin: number; queue: number }                  // GATE-P-*
interface ChillerReading { status: 'running'|'off'; loadPct: number; kw: number; cop: number; excessPct: number /* power above a healthy chiller */ }
interface TowerPumpReading { status: 'running'|'off'; kw: number }
interface EscalatorReading { status: 'running'|'off'|'stopped' /* stopped by an operator */ }
interface LiftReading { status: 'running'|'night'; tripsPerHour: number }
interface MeterReading { kw: number; kwhToday: number }                                                // MTR-MAIN, MTR-SYS-<system>, MTR-LVL-<level>
interface DgReading { status: 'standby'; kw: 0 }
interface WashroomReading { status: 'ok'|'due'|'cleaning'|'attention'; usesToday: number; usesSinceClean: number; odour: number /* 0-100, limit 60 */
  soapPct: number; tissuePct: number; exhaustFan: 'running'|'stopped' }
interface SignReading { message: string; level: 'normal'|'info'|'alert' }                              // level = tone, not a floor
interface NvrReading { status: 'recording'; camerasOk: number; cameras: number }
interface CameraReading { health: 'ok'|'offline'|'tampered' }
```

A camera is only listed while it is **not** healthy. A camera with no entry is `ok`. `sensor` assets have no entry: read their zone.

### Incidents, tickets, footage

```ts
interface Place { level: LevelId; at: P; h: number; label: string; zone: string | null; unitId: string | null; areaId: string | null; assetId: string | null }

interface Incident { id: string; scenarioId: ScenarioId; title: string; useCase: string
  category: 'security'|'safety'|'building'|'housekeeping'|'energy'|'parking'|'crowd'|'tenant'
  severity: 'critical'|'high'|'medium'|'low'
  status: 'developing'|'open'|'in-progress'|'recovering'|'closed'|'rejected'
  what: string | null; when: string | null; how: string | null; tackle: string   // null while 'developing'
  startedAt: string; closedAt: string | null; location: Place | null; cameraIds: string[]; ticketId: string | null
  openStepId: string | null; steps: Step[]; evidence: Evidence[]
  sla: { ackDueAt: string | null; resolveDueAt: string | null; acknowledgedAt: string | null; breached: boolean }
  timeline: { at: string; actor: string; text: string }[]; simulated: true }
interface Step { id: string; title: string; role: StaffRole; kind: 'task'|'approval'
  status: 'pending'|'done'|'approved'|'rejected'|'skipped'; doneAt: string | null; doneBy: StaffRole | null; note: string | null }
interface Evidence { system: string; label: string; value: number | string; unit?: string
  id?: string; channel?: string        // when both are present, GET /api/history can chart it
  at: string; phase: 'detected'|'recovered' }

type ScenarioId = 'unattended-bag'|'food-court-warm'|'parking-queue'|'washroom-odour'|'lane-queue'|'slip-fall'
  |'camera-tampered'|'footage-request'|'chiller-drift'|'after-hours-intrusion'
  |'atrium-crowding'|'entrance-loitering'

interface Ticket { id: string; kind: 'incident'|'maintenance'|'washroom'; title: string; detail?: string; category?: MaintenanceCategory
  priority: 'P1'|'P2'|'P3'; role: StaffRole; assignee?: string; status: 'open'|'in-progress'|'closed'
  createdAt: string; dueAt: string; closedAt: string | null; breached: boolean; location: Place
  incidentId?: string; unitId?: string; washroomId?: string; log: { at: string; actor: string; text: string }[] }
type MaintenanceCategory = 'hvac'|'electrical'|'plumbing'|'cleaning'|'other'

interface FootageRequest { id: string; unitId: string; incidentId: string; createdAt: string; from: string; to: string; reason: string
  status: 'awaiting-review'|'awaiting-approval'|'approved'|'rejected'|'shared'|'revoked'
  clips: Clip[]; share: null | { token: string; url: string; expiresAt: string; watermark: string; views: number; revoked: boolean }
  audit: { at: string; actor: string; action: string; detail: string }[] }
interface Clip { id: string; cameraId: string; nvr: string; level: LevelId; label: string; available: boolean /* false = camera was down */; simulated: true }
```

How an incident runs:

1. A trigger disturbs the simulation. The incident is `developing` until its detection rule fires, then `open`.
2. Steps are done in order. `task` steps take `complete`, `approval` steps take `approve` or `reject`.
3. A rejected approval sends the previous task back to `pending`. For a footage request it ends the incident (`rejected`).
4. After the last step it is `recovering` until the readings are normal, then it closes itself. Use 10x or 60x to show this.

## Stream: `ws://127.0.0.1:4180/ws`

The first message is a full snapshot. Then one delta about every second, and one right after each change. The client sends nothing.

```ts
interface Snapshot { type: 'snapshot'; seq: number; clock: Clock; readings: Readings; markers: Marker[]; incidents: Incident[]; tickets: Ticket[]; simulated: true }
interface Delta { type: 'delta'; seq: number; clock: Clock
  changes?: Readings         // only changed fields: merge per id
  markers?: Marker[]         // the full new list
  incidents?: Incident[]     // full objects: replace by id
  tickets?: Ticket[] }       // full objects: replace by id
interface Marker { id: string; type: 'bag'|'person-down'|'intruder'; level: LevelId; at: P; since: number }
```

A new `snapshot` can arrive at any time (after a reset, or when a client fell behind): replace everything. `seq` rises by one per message; if you see a gap, reconnect.
The model moves in 5-second steps, so at 1x most deltas carry only the clock. A repaired camera arrives as `{ health: 'ok' }`.

Snapshot:

```json
{
 "type": "snapshot",
 "seq": 5,
 "clock": { "time": 1797678605000, "iso": "2026-12-19T16:40:05+05:30", "speed": 1, "paused": false, "open": true },
 "readings": {
  "mall": { "open": true, "people": 6959, "entriesToday": 22762, "kw": 1359, "kwhToday": 9369, "outdoorC": 26.5, "carsUsed": 929, "carsFree": 456, "twUsed": 783, "twFree": 217, "camerasOk": 517, "openIncidents": 0 },
  "TF-FC": { "people": 528, "loadPct": 44, "dwellMin": 41, "tempC": 24, "co2": 885 },
  "AHU-TF-FC-1": { "status": "running", "damperPct": 43, "commandPct": 43, "kw": 1.7 },
  "GATE-S": { "status": "open", "perMin": 37.7, "queue": 10, "waitSec": 16, "queueIn10": 0, "lanesOpen": 3, "entriesToday": 9608 },
  "LANE-S1": { "status": "open" },
  "PK-B1": { "carsUsed": 263, "carsFree": 117, "twUsed": 278, "twFree": 72 },
  "GATE-P-BASE": { "status": "open", "perMin": 5, "queue": 0 },
  "CH-1": { "status": "running", "loadPct": 71, "kw": 178, "cop": 5.29, "excessPct": 0 },
  "CT-1": { "status": "running", "kw": 11.3 },
  "ESC-01": { "status": "running" },
  "LIFT-01": { "status": "running", "tripsPerHour": 60 },
  "MTR-MAIN": { "kw": 1359, "kwhToday": 9369 },
  "WC-01": { "status": "ok", "usesToday": 981, "usesSinceClean": 82, "odour": 26, "soapPct": 44, "tissuePct": 66, "exhaustFan": "running" },
  "SIGN-S": { "message": "Welcome to Nexus Shantiniketan", "level": "normal" },
  "DG-1": { "status": "standby", "kw": 0 },
  "NVR-1": { "status": "recording", "camerasOk": 58, "cameras": 58 }
 },
 "markers": [],
 "incidents": [
  {
   "id": "INC-0001",
   "scenarioId": "parking-queue",
   "title": "Queue at the basement parking entry",
   "useCase": "UC2 Smart parking",
   "category": "parking",
   "severity": "high",
   "status": "closed",
   "what": "15 cars are waiting at the basement entry.",
   "when": "2026-12-13T18:12:00+05:30",
   "how": "Cars arrive at 5.6 a minute but only 1.6 get down the ramp. The car park decks still have 153 free bays.",
   "tackle": "Point the entry signs to the free decks, clear the ramp, then return the signs to normal.",
   "startedAt": "2026-12-13T18:10:00+05:30",
   "closedAt": "2026-12-13T18:30:00+05:30",
   "location": {
    "level": "LG",
    "at": [-79.52, -0.03],
    "h": -5.4,
    "label": "Basement entry",
    "zone": "LG-W",
    "unitId": null,
    "areaId": "LG-DECK",
    "assetId": "GATE-P-BASE"
   },
   "cameraIds": ["CAM-432", "CAM-481", "CAM-027", "CAM-434"],
   "ticketId": "TKT-0001",
   "openStepId": null,
   "steps": [
    { "id": "S1", "title": "Confirm the queue on camera and check which levels are free", "role": "command-centre", "kind": "task", "status": "done", "doneAt": "2026-12-13T18:16:00+05:30", "doneBy": "command-centre", "note": null },
    { "id": "S2", "title": "Approve sending cars to the car park decks", "role": "parking-supervisor", "kind": "approval", "status": "approved", "doneAt": "2026-12-13T18:20:00+05:30", "doneBy": "parking-supervisor", "note": null }
   ],
   "evidence": [
    { "system": "ANPR gates", "label": "Cars waiting at the basement entry", "value": 15, "unit": "cars", "id": "GATE-P-BASE", "channel": "queue", "at": "2026-12-13T18:12:00+05:30", "phase": "detected" }
   ],
   "sla": { "ackDueAt": "2026-12-13T18:15:00+05:30", "resolveDueAt": "2026-12-13T18:52:00+05:30", "acknowledgedAt": "2026-12-13T18:16:00+05:30", "breached": false },
   "timeline": [
    { "at": "2026-12-13T18:12:00+05:30", "actor": "system", "text": "Detected: 15 cars are waiting at the basement entry." }
   ],
   "simulated": true
  }
 ],
 "tickets": [
  {
   "id": "TKT-0001",
   "status": "closed",
   "createdAt": "2026-12-13T18:12:00+05:30",
   "dueAt": "2026-12-13T18:52:00+05:30",
   "closedAt": "2026-12-13T18:30:00+05:30",
   "kind": "incident",
   "title": "Queue at the basement parking entry",
   "priority": "P1",
   "role": "parking-supervisor",
   "location": {
    "level": "LG",
    "at": [-79.52, -0.03],
    "h": -5.4,
    "label": "Basement entry",
    "zone": "LG-W",
    "unitId": null,
    "areaId": "LG-DECK",
    "assetId": "GATE-P-BASE"
   },
   "incidentId": "INC-0001",
   "log": [
    { "at": "2026-12-13T18:12:00+05:30", "actor": "system", "text": "Ticket created" },
    { "at": "2026-12-13T18:16:00+05:30", "actor": "system", "text": "Done: Confirm the queue on camera and check which levels are free" }
   ],
   "breached": false
  }
 ],
 "simulated": true
}
```

Delta:

```json
{
 "type": "delta",
 "seq": 10,
 "clock": { "time": 1797678610000, "iso": "2026-12-19T16:40:10+05:30", "speed": 1, "paused": false, "open": true },
 "changes": {
  "mall": { "people": 6961, "entriesToday": 22769, "kwhToday": 9370 },
  "AHU-UG-W-1": { "damperPct": 75 },
  "AHU-FF-C-1": { "commandPct": 71 },
  "SF-W": { "people": 214 },
  "SF-C": { "people": 365 },
  "SF-E": { "people": 410 }
 }
}
```

## Core

### GET /api/meta

```ts
interface Meta { name: string; mallSource: 'mall.json'|'fixture'; seed: number; simulated: true; clock: Clock
  history: { from: string; to: string; stepMin: 15 }; speeds: number[]; roles: { id: Role; name: string; staff: boolean }[]
  assistant: { name: string; engine: 'rule-based'; languageModel: false; note: string }; disclaimer: string }
```

`GET /api/meta`, 200:

```json
{
 "name": "Nexus Shantiniketan",
 "mallSource": "mall.json",
 "seed": 20261219,
 "simulated": true,
 "clock": { "time": 1797678605000, "iso": "2026-12-19T16:40:05+05:30", "speed": 1, "paused": false, "open": true },
 "history": { "from": "2026-12-12T16:30:00+05:30", "to": "2026-12-19T16:30:00+05:30", "stepMin": 15 },
 "speeds": [1, 10, 60],
 "roles": [
  { "id": "mall-manager", "name": "Mall manager", "staff": true },
  { "id": "command-centre", "name": "Command centre operator", "staff": true }
 ],
 "assistant": { "name": "S!a (offline demo)", "engine": "rule-based", "languageModel": false, "note": "Matches questions to fixed intents and computes answers from simulated data. It does not use a language model." },
 "disclaimer": "All telemetry, people, vehicles, tickets and incidents are simulated. Equipment counts beyond cameras, NVRs, lifts, escalators and parking bays are assumed."
}
```

### GET /api/mall

The contents of `data/mall.json` with `assets` filled in: `Mall`. About 300 kB; load it once.

`GET /api/mall`, 200:

```json
{
 "meta": {
  "name": "Nexus Shantiniketan",
  "units": "m",
  "planRevision": "Feb-24",
  "scalePxPerM": { "LG": 6.4838, "UG": 6.4127, "FF": 6.7019, "SF": 6.8903, "TF": 6.9131, "4F": 6.7662, "RF": 6.7569 },
  "notes": [
   "Geometry traced from the published Feb-24 operational plans (1200x933 px). Smallest detail that can be trusted is about 0.15 m.",
   "Registration: least-squares fit of the drawn columns to the 8.4 m x 10.8 m structural grid, one scale and offset per sheet. RMS residual 0.07 to 0.09 m.",
   "Each sheet has its own scale (see scalePxPerM); none of them is 6.35.",
   "Origin: north-south atrium axis x east-west passage axis on the First Floor plan.",
   "Helical car ramp: centre [-77.19, -9.85], outer radius 10.6 m, inner radius 5.4 m, all levels.",
   "Area.bearing: compass degrees of the direction of travel UP (0 = north, 90 = east). Escalators are listed once, on their lower level.",
   "18 escalators and travelators outside tenant stores are drawn, matching the published count; 6 more are inside Lifestyle and Westside.",
   "LG-ESC-3 and LG-TRAV-1 are listed on LG although they serve the basement below it.",
   "Cores repeated on every floor are traced once on the First Floor plan and placed on the other levels through the registration.",
   "Areas may overlap: escalators cross voids and passages, auditoriums lie inside the Cinepolis units, TF-SEAT-HALL is the Pixels unit.",
   "areaSqft is the figure printed on the plan. Kiosk figures often do not match the drawn box.",
   "Printed unit numbers that repeat on one plan (UK 02, KF 02, TF 006, TF KT-14 & 15) get distinct ids.",
   "Tenants with no unit on any plan, location unknown: All Sports (LG, Shop 14); Boss Burger (level unknown); California Burrito (TF); Easybuy (level unknown); Melts (4F); Raymond Ready to Wear (SF); Sweet Dreams (SF); WOW! Momo (TF)."
  ]
 },
 "levels": [
  {
   "id": "LG",
   "name": "Lower Ground",
   "floor": -5.4,
   "height": 5.4,
   "outline": [
    [-66.7, -11.23],
    [-66.61, -9.85],
    [-66.7, -8.47]
   ],
   "voids": [
    [
     [-16.27, 30.27],
     [-16.27, 15.31]
    ]
   ],
   "columns": [
    [-67.37, -6.57],
    [-67.37, -17.37]
   ],
   "walls": [
    [
     [-67.71, -28.07],
     [-67.71, -16.38]
    ],
    [
     [-55.1, 3.74],
     [-56.83, 3.74]
    ]
   ]
  },
  {
   "id": "UG",
   "name": "Upper Ground",
   "floor": 0,
   "height": 4.5,
   "outline": [
    [-67.41, -13.9],
    [-67.1, -12.98],
    [-67.04, -13]
   ],
   "voids": [
    [
     [-11.36, 28.58],
     [-11.36, 18.6]
    ],
    [
     [-8.09, 47.37],
     [-8.09, 37]
    ]
   ],
   "columns": [
    [-67.37, -6.57],
    [-67.37, -17.37]
   ],
   "walls": [
    [
     [-7.7, -39.33],
     [-8.09, -39.33]
    ],
    [
     [-56.98, 3.32],
     [-56.98, 5.42]
    ]
   ]
  }
 ],
 "units": [
  {
   "id": "LG-001",
   "unitNo": "LGF- 001",
   "name": "Reliance Digital",
   "category": "electronics",
   "level": "LG",
   "polygon": [
    [-51.05, -16.89],
    [-51.05, -24.71],
    [-50.82, -24.71]
   ],
   "areaSqft": 9959,
   "frontage": [
    [
     [-51.05, -16.89],
     [-51.05, -24.71]
    ],
    [
     [-17.27, -16.89],
     [-51.05, -16.89]
    ]
   ],
   "kiosk": false,
   "anchor": true,
   "status": "operational",
   "source": "plan-feb24"
  },
  {
   "id": "LG-002",
   "unitNo": "LGF 002",
   "name": "Maduloka",
   "category": "food",
   "level": "LG",
   "polygon": [
    [-41.72, -0.81],
    [-41.72, -6.98],
    [-37.09, -6.98]
   ],
   "areaSqft": 314,
   "frontage": [
    [
     [-37.09, -0.81],
     [-41.72, -0.81]
    ]
   ],
   "kiosk": false,
   "anchor": false,
   "status": "operational",
   "source": "plan-feb24"
  }
 ],
 "areas": [
  {
   "id": "LG-LOB-N",
   "level": "LG",
   "kind": "lobby",
   "polygon": [
    [-8.17, 47.39],
    [-8.17, 36.13],
    [8.02, 36.13]
   ],
   "label": "North entrance lobby and display area"
  },
  {
   "id": "LG-P1",
   "level": "LG",
   "kind": "passage",
   "polygon": [
    [-44.53, 40.45],
    [-44.53, 30.89],
    [-18.97, 30.89]
   ],
   "label": "North mall passage"
  }
 ],
 "assets": [
  {
   "id": "CAM-001",
   "type": "camera",
   "level": "LG",
   "at": [-66.02, -25.53],
   "h": -2.2,
   "heading": 60,
   "label": "Entrance 001",
   "zone": "LG-W",
   "meta": { "nvr": "NVR-1", "channel": 1, "view": "entrance", "positionAssumed": true }
  },
  {
   "id": "CAM-002",
   "type": "camera",
   "level": "LG",
   "at": [-55.52, -12.03],
   "h": -2.2,
   "heading": 90,
   "label": "Entrance 002",
   "zone": "LG-W",
   "meta": { "nvr": "NVR-1", "channel": 2, "view": "entrance", "positionAssumed": true }
  }
 ]
}
```

### GET /api/zones

`{ zones: Zone[]; entrances: Entrance[] }`

`GET /api/zones`, 200:

```json
{
 "zones": [
  {
   "id": "LG-W",
   "name": "Lower Ground west",
   "kind": "retail",
   "level": "LG",
   "polygon": [
    [-66.7, -11.23],
    [-66.61, -9.85],
    [-66.7, -8.47]
   ],
   "centre": [-44.77, 3.22],
   "areaSqm": 2056,
   "comfortCapacity": 337
  },
  {
   "id": "LG-C",
   "name": "Lower Ground centre",
   "kind": "retail",
   "level": "LG",
   "polygon": [
    [-29.1, -34.66],
    [-26.53, -34.66],
    [-26.53, -36.13]
   ],
   "centre": [-6.77, 3.22],
   "areaSqm": 3816,
   "comfortCapacity": 626
  }
 ],
 "entrances": [
  {
   "id": "GATE-S",
   "name": "South entrance",
   "side": "S",
   "level": "UG",
   "at": [-1.52, -33.29],
   "zone": "UG-C"
  },
  {
   "id": "GATE-W",
   "name": "West entrance",
   "side": "W",
   "level": "LG",
   "at": [-61.52, -18.03],
   "zone": "LG-W"
  }
 ]
}
```

### GET /api/assets?type=&level=&zone=

`{ assets: Asset[] }`. All filters are optional.

`GET /api/assets?type=chiller`, 200:

```json
{
 "assets": [
  {
   "id": "CH-1",
   "type": "chiller",
   "level": "LG",
   "at": [55.48, -12.03],
   "h": -5.4,
   "label": "Chiller 1",
   "zone": "LG-E",
   "meta": { "assumed": true, "standby": false }
  },
  {
   "id": "CH-2",
   "type": "chiller",
   "level": "LG",
   "at": [14.98, 41.97],
   "h": -5.4,
   "label": "Chiller 2",
   "zone": "LG-E",
   "meta": { "assumed": true, "standby": false }
  }
 ]
}
```

### GET /api/assets/:id

`{ asset: Asset; readings: object | null; channels: string[] }`. `channels` are the stored history channels.

`GET /api/assets/CH-1`, 200:

```json
{
 "asset": {
  "id": "CH-1",
  "type": "chiller",
  "level": "LG",
  "at": [55.48, -12.03],
  "h": -5.4,
  "label": "Chiller 1",
  "zone": "LG-E",
  "meta": { "assumed": true, "standby": false }
 },
 "readings": { "status": "running", "loadPct": 71, "kw": 178, "cop": 5.29, "excessPct": 0 },
 "channels": ["kw", "loadPct", "cop", "excessPct"]
}
```

### GET /api/state

The same `Snapshot` as the stream sends on connect. See above.

Shortened:

```json
{
 "type": "snapshot",
 "seq": 5,
 "clock": { "time": 1797678605000, "iso": "2026-12-19T16:40:05+05:30", "speed": 1, "paused": false, "open": true },
 "readings": {
  "mall": { "open": true, "people": 6959, "entriesToday": 22762, "kw": 1359, "kwhToday": 9369, "outdoorC": 26.5, "carsUsed": 929, "carsFree": 456, "twUsed": 783, "twFree": 217, "camerasOk": 517, "openIncidents": 0 }
 },
 "markers": [],
 "incidents": [],
 "tickets": [],
 "simulated": true
}
```

### GET /api/history/catalogue

`{ units: Record<channel, string>; sumChannels: string[]; entities: Record<id, channel[]> }`

`GET /api/history/catalogue`, 200:

```json
{
 "units": {
  "people": "people",
  "entries": "people",
  "dwellMin": "min",
  "tempC": "°C",
  "co2": "ppm",
  "damperPct": "%",
  "commandPct": "%",
  "kw": "kW",
  "kwh": "kWh",
  "cop": "kW/kW",
  "loadPct": "%",
  "carsUsed": "cars",
  "twUsed": "two-wheelers",
  "queue": "in queue",
  "waitSec": "s",
  "lanesOpen": "lanes",
  "uses": "visits",
  "odour": "index 0-100",
  "outdoorC": "°C",
  "excessPct": "%"
 },
 "sumChannels": ["entries", "kwh", "uses"],
 "entities": {
  "mall": ["people", "entries", "kw", "kwh", "outdoorC", "carsUsed", "twUsed"],
  "TF-FC": ["people", "dwellMin", "tempC", "co2"],
  "CH-1": ["kw", "loadPct", "cop", "excessPct"]
 }
}
```

### GET /api/history?id=&channel=&from=&to=

`id` and `channel` are required. The default window is the last 24 simulated hours. The store keeps 14 days at 15-minute steps.
`kind: 'sum15min'` (channels `entries`, `kwh`, `uses`) means the total of the 15 minutes before the timestamp; draw bars. `'reading'` is a value at that moment; draw a line.

```ts
interface History { id: string; channel: string; unit: string; kind: 'reading'|'sum15min'; from: string; to: string; stepMin: 15; points: [epochMs: number, value: number][] }
```

`GET /api/history?id=TF-FC&channel=tempC&from=2026-12-19T13:00&to=2026-12-19T14:00`, 200:

```json
{
 "id": "TF-FC",
 "channel": "tempC",
 "unit": "°C",
 "kind": "reading",
 "from": "2026-12-19T13:00:00+05:30",
 "to": "2026-12-19T14:00:00+05:30",
 "stepMin": 15,
 "points": [
  [1797666300000, 24.02],
  [1797667200000, 24.89],
  [1797668100000, 25.98]
 ]
}
```

### GET /api/sim and POST /api/sim

GET returns `Clock`. POST body `{ speed?: 1 | 10 | 60; paused?: boolean }` returns `Clock`.

`GET /api/sim`, 200:

```json
{ "time": 1797678605000, "iso": "2026-12-19T16:40:05+05:30", "speed": 1, "paused": false, "open": true }
```

`POST /api/sim` with `{"speed":10}`, 200:

```json
{ "time": 1797678610000, "iso": "2026-12-19T16:40:10+05:30", "speed": 10, "paused": false, "open": true }
```

### POST /api/sim/jump

Body: either `{ minutes: number }` (1 to 10080) or `{ to: string }`. Forward only, at most 7 days. Returns `Clock`.

`POST /api/sim/jump` with `{"minutes":30}`, 200:

```json
{ "time": 1797682215000, "iso": "2026-12-19T17:40:15+05:30", "speed": 10, "paused": false, "open": true }
```

### POST /api/sim/reset

Body `{ seed?: number }`. Back to Saturday 19 December 2026, 16:40. Takes about half a second and sends every client a new snapshot. Returns `Clock`.

`POST /api/sim/reset` with `{}`, 200:

```json
{ "time": 1797678600000, "iso": "2026-12-19T16:40:00+05:30", "speed": 1, "paused": false, "open": true }
```

### GET /api/scenarios

```ts
interface Scenario { id: ScenarioId; title: string; summary: string; useCase: string; severity: Incident['severity']; category: Incident['category']
  available: boolean; reason: string | null; availableAt: string | null; activeIncidentId: string | null }
```

`{ scenarios: Scenario[] }`

`GET /api/scenarios`, 200:

```json
{
 "scenarios": [
  {
   "id": "unattended-bag",
   "title": "Unattended bag at the south entrance",
   "summary": "A bag is left near the south entrance. Cordon it, divert visitors, check it and reopen.",
   "useCase": "UC1 Video analytics",
   "severity": "critical",
   "category": "security",
   "available": true,
   "reason": null,
   "availableAt": null,
   "activeIncidentId": null
  },
  {
   "id": "slip-fall",
   "title": "Slip and fall near an escalator",
   "summary": "A visitor falls beside an escalator. Send first aid, stop the escalator, clean the floor and restart.",
   "useCase": "UC1 Video analytics",
   "severity": "high",
   "category": "safety",
   "available": true,
   "reason": null,
   "availableAt": null,
   "activeIncidentId": null
  }
 ]
}
```

### POST /api/scenarios/:id/trigger

Body `{ fastForward?: boolean; autoJump?: boolean }`. Returns `{ incident: Incident; clock: Clock }`.

- `fastForward` (default true) runs the clock until the incident is detected: seconds for a bag, about 30 minutes for the food court. With `false` you get 202 and a `developing` incident; the stream reports the detection.
- `autoJump` (default false) first jumps to a time when the scenario is possible, for example 23:30 for the intrusion. Without it you get 409 with `details.availableAt` (epoch ms).
- 201 when detected. 409 when the same scenario is still running (footage requests may run side by side).

`POST /api/scenarios/food-court-warm/trigger` with `{}`, 201:

```json
{
 "incident": {
  "id": "INC-0009",
  "scenarioId": "food-court-warm",
  "title": "Food court too warm",
  "useCase": "UC3 Software BMS",
  "category": "building",
  "severity": "high",
  "status": "open",
  "what": "The food court is at 26 °C against a 24 °C setpoint, with 1172 people in it.",
  "when": "2026-12-19T17:10:10+05:30",
  "how": "AHU-TF-FC-2 is asked for 100% but its damper stands at 8%, so about half of the cool air is missing while the crowd adds heat.",
  "tackle": "Guide visitors to other floors, free the damper by hand, replace the actuator, confirm the temperature falls.",
  "startedAt": "2026-12-19T16:40:50+05:30",
  "closedAt": null,
  "location": {
   "level": "TF",
   "at": [-24.77, 20.84],
   "h": 13.5,
   "label": "Food court",
   "zone": "TF-FC",
   "unitId": null,
   "areaId": "TF-SEAT-HALL",
   "assetId": "AHU-TF-FC-2"
  },
  "cameraIds": ["CAM-487", "CAM-270", "CAM-251", "CAM-295"],
  "ticketId": "TKT-0009",
  "openStepId": "S1",
  "steps": [
   { "id": "S1", "title": "Confirm with temperature, CO2 and head count, and inform the facility manager", "role": "command-centre", "kind": "task", "status": "pending", "doneAt": null, "doneBy": null, "note": null },
   { "id": "S2", "title": "Compare damper command and position at the air handler", "role": "hvac-technician", "kind": "task", "status": "pending", "doneAt": null, "doneBy": null, "note": null },
   { "id": "S3", "title": "Approve guiding visitors to other floors and working on the running unit", "role": "facility-manager", "kind": "approval", "status": "pending", "doneAt": null, "doneBy": null, "note": null },
   { "id": "S4", "title": "Free the damper by hand and reset the actuator", "role": "hvac-technician", "kind": "task", "status": "pending", "doneAt": null, "doneBy": null, "note": null },
   { "id": "S5", "title": "Order a replacement actuator", "role": "facility-manager", "kind": "task", "status": "pending", "doneAt": null, "doneBy": null, "note": null }
  ],
  "evidence": [
   { "system": "Climate sensors", "label": "Temperature", "value": 26, "unit": "°C", "id": "TF-FC", "channel": "tempC", "at": "2026-12-19T17:10:10+05:30", "phase": "detected" },
   { "system": "Climate sensors", "label": "CO2", "value": 1282, "unit": "ppm", "id": "TF-FC", "channel": "co2", "at": "2026-12-19T17:10:10+05:30", "phase": "detected" },
   { "system": "People counting", "label": "People in the food court", "value": 1172, "unit": "people", "id": "TF-FC", "channel": "people", "at": "2026-12-19T17:10:10+05:30", "phase": "detected" },
   { "system": "BMS", "label": "AHU-TF-FC-2 damper command", "value": 100, "unit": "%", "id": "AHU-TF-FC-2", "channel": "commandPct", "at": "2026-12-19T17:10:10+05:30", "phase": "detected" },
   { "system": "BMS", "label": "AHU-TF-FC-2 damper position", "value": 8, "unit": "%", "id": "AHU-TF-FC-2", "channel": "damperPct", "at": "2026-12-19T17:10:10+05:30", "phase": "detected" }
  ],
  "sla": { "ackDueAt": "2026-12-19T17:20:10+05:30", "resolveDueAt": "2026-12-19T18:40:10+05:30", "acknowledgedAt": null, "breached": false },
  "timeline": [
   { "at": "2026-12-19T17:10:10+05:30", "actor": "system", "text": "Detected: The food court is at 26 °C against a 24 °C setpoint, with 1172 people in it." }
  ],
  "simulated": true
 },
 "clock": { "time": 1797680410000, "iso": "2026-12-19T17:10:10+05:30", "speed": 10, "paused": false, "open": true }
}
```

## Incidents and tickets

### GET /api/incidents?status=&category=

`{ incidents: Incident[] }`, newest first. `status` takes any incident status or `active` (everything not closed or rejected). The past week holds 8 closed incidents.

`GET /api/incidents?status=active`, 200:

```json
{
 "incidents": [
  {
   "id": "INC-0009",
   "scenarioId": "food-court-warm",
   "title": "Food court too warm",
   "useCase": "UC3 Software BMS",
   "category": "building",
   "severity": "high",
   "status": "open",
   "what": "The food court is at 26 °C against a 24 °C setpoint, with 1172 people in it.",
   "when": "2026-12-19T17:10:10+05:30",
   "how": "AHU-TF-FC-2 is asked for 100% but its damper stands at 8%, so about half of the cool air is missing while the crowd adds heat.",
   "tackle": "Guide visitors to other floors, free the damper by hand, replace the actuator, confirm the temperature falls.",
   "startedAt": "2026-12-19T16:40:50+05:30",
   "closedAt": null,
   "location": {
    "level": "TF",
    "at": [-24.77, 20.84],
    "h": 13.5,
    "label": "Food court",
    "zone": "TF-FC",
    "unitId": null,
    "areaId": "TF-SEAT-HALL",
    "assetId": "AHU-TF-FC-2"
   },
   "cameraIds": ["CAM-487", "CAM-270", "CAM-251", "CAM-295"],
   "ticketId": "TKT-0009",
   "openStepId": "S1",
   "steps": [
    { "id": "S1", "title": "Confirm with temperature, CO2 and head count, and inform the facility manager", "role": "command-centre", "kind": "task", "status": "pending", "doneAt": null, "doneBy": null, "note": null },
    { "id": "S2", "title": "Compare damper command and position at the air handler", "role": "hvac-technician", "kind": "task", "status": "pending", "doneAt": null, "doneBy": null, "note": null },
    { "id": "S3", "title": "Approve guiding visitors to other floors and working on the running unit", "role": "facility-manager", "kind": "approval", "status": "pending", "doneAt": null, "doneBy": null, "note": null },
    { "id": "S4", "title": "Free the damper by hand and reset the actuator", "role": "hvac-technician", "kind": "task", "status": "pending", "doneAt": null, "doneBy": null, "note": null },
    { "id": "S5", "title": "Order a replacement actuator", "role": "facility-manager", "kind": "task", "status": "pending", "doneAt": null, "doneBy": null, "note": null }
   ],
   "evidence": [
    { "system": "Climate sensors", "label": "Temperature", "value": 26, "unit": "°C", "id": "TF-FC", "channel": "tempC", "at": "2026-12-19T17:10:10+05:30", "phase": "detected" },
    { "system": "Climate sensors", "label": "CO2", "value": 1282, "unit": "ppm", "id": "TF-FC", "channel": "co2", "at": "2026-12-19T17:10:10+05:30", "phase": "detected" },
    { "system": "People counting", "label": "People in the food court", "value": 1172, "unit": "people", "id": "TF-FC", "channel": "people", "at": "2026-12-19T17:10:10+05:30", "phase": "detected" },
    { "system": "BMS", "label": "AHU-TF-FC-2 damper command", "value": 100, "unit": "%", "id": "AHU-TF-FC-2", "channel": "commandPct", "at": "2026-12-19T17:10:10+05:30", "phase": "detected" },
    { "system": "BMS", "label": "AHU-TF-FC-2 damper position", "value": 8, "unit": "%", "id": "AHU-TF-FC-2", "channel": "damperPct", "at": "2026-12-19T17:10:10+05:30", "phase": "detected" }
   ],
   "sla": { "ackDueAt": "2026-12-19T17:20:10+05:30", "resolveDueAt": "2026-12-19T18:40:10+05:30", "acknowledgedAt": null, "breached": false },
   "timeline": [
    { "at": "2026-12-19T17:10:10+05:30", "actor": "system", "text": "Detected: The food court is at 26 °C against a 24 °C setpoint, with 1172 people in it." }
   ],
   "simulated": true
  }
 ]
}
```

### GET /api/incidents/:id

`{ incident: Incident }`

`GET /api/incidents/INC-0009`, 200:

```json
{
 "incident": {
  "id": "INC-0009",
  "scenarioId": "food-court-warm",
  "title": "Food court too warm",
  "useCase": "UC3 Software BMS",
  "category": "building",
  "severity": "high",
  "status": "open",
  "what": "The food court is at 26 °C against a 24 °C setpoint, with 1172 people in it.",
  "when": "2026-12-19T17:10:10+05:30",
  "how": "AHU-TF-FC-2 is asked for 100% but its damper stands at 8%, so about half of the cool air is missing while the crowd adds heat.",
  "tackle": "Guide visitors to other floors, free the damper by hand, replace the actuator, confirm the temperature falls.",
  "startedAt": "2026-12-19T16:40:50+05:30",
  "closedAt": null,
  "location": {
   "level": "TF",
   "at": [-24.77, 20.84],
   "h": 13.5,
   "label": "Food court",
   "zone": "TF-FC",
   "unitId": null,
   "areaId": "TF-SEAT-HALL",
   "assetId": "AHU-TF-FC-2"
  },
  "cameraIds": ["CAM-487", "CAM-270", "CAM-251", "CAM-295"],
  "ticketId": "TKT-0009",
  "openStepId": "S1",
  "steps": [
   { "id": "S1", "title": "Confirm with temperature, CO2 and head count, and inform the facility manager", "role": "command-centre", "kind": "task", "status": "pending", "doneAt": null, "doneBy": null, "note": null },
   { "id": "S2", "title": "Compare damper command and position at the air handler", "role": "hvac-technician", "kind": "task", "status": "pending", "doneAt": null, "doneBy": null, "note": null },
   { "id": "S3", "title": "Approve guiding visitors to other floors and working on the running unit", "role": "facility-manager", "kind": "approval", "status": "pending", "doneAt": null, "doneBy": null, "note": null },
   { "id": "S4", "title": "Free the damper by hand and reset the actuator", "role": "hvac-technician", "kind": "task", "status": "pending", "doneAt": null, "doneBy": null, "note": null },
   { "id": "S5", "title": "Order a replacement actuator", "role": "facility-manager", "kind": "task", "status": "pending", "doneAt": null, "doneBy": null, "note": null }
  ],
  "evidence": [
   { "system": "Climate sensors", "label": "Temperature", "value": 26, "unit": "°C", "id": "TF-FC", "channel": "tempC", "at": "2026-12-19T17:10:10+05:30", "phase": "detected" },
   { "system": "Climate sensors", "label": "CO2", "value": 1282, "unit": "ppm", "id": "TF-FC", "channel": "co2", "at": "2026-12-19T17:10:10+05:30", "phase": "detected" },
   { "system": "People counting", "label": "People in the food court", "value": 1172, "unit": "people", "id": "TF-FC", "channel": "people", "at": "2026-12-19T17:10:10+05:30", "phase": "detected" },
   { "system": "BMS", "label": "AHU-TF-FC-2 damper command", "value": 100, "unit": "%", "id": "AHU-TF-FC-2", "channel": "commandPct", "at": "2026-12-19T17:10:10+05:30", "phase": "detected" },
   { "system": "BMS", "label": "AHU-TF-FC-2 damper position", "value": 8, "unit": "%", "id": "AHU-TF-FC-2", "channel": "damperPct", "at": "2026-12-19T17:10:10+05:30", "phase": "detected" }
  ],
  "sla": { "ackDueAt": "2026-12-19T17:20:10+05:30", "resolveDueAt": "2026-12-19T18:40:10+05:30", "acknowledgedAt": null, "breached": false },
  "timeline": [
   { "at": "2026-12-19T17:10:10+05:30", "actor": "system", "text": "Detected: The food court is at 26 °C against a 24 °C setpoint, with 1172 people in it." }
  ],
  "simulated": true
 }
}
```

### POST /api/incidents/:id/actions

```ts
interface IncidentAction { action: 'acknowledge'|'complete'|'approve'|'reject'|'assign'; role: StaffRole
  stepId?: string       // optional guard: 409 when it is not the open step
  assignee?: StaffRole  // required for 'assign'; approvals cannot be reassigned
  note?: string }       // up to 300 characters
```

Returns `{ incident: Incident }`. The role must own the open step (403), except `acknowledge` and `assign`, which any staff role may do. The first action acknowledges the incident.

`POST /api/incidents/INC-0009/actions` with `{"action":"complete","role":"command-centre","note":"Readings confirmed"}`, 200:

```json
{
 "incident": {
  "id": "INC-0009",
  "scenarioId": "food-court-warm",
  "title": "Food court too warm",
  "useCase": "UC3 Software BMS",
  "category": "building",
  "severity": "high",
  "status": "in-progress",
  "what": "The food court is at 26 °C against a 24 °C setpoint, with 1172 people in it.",
  "when": "2026-12-19T17:10:10+05:30",
  "how": "AHU-TF-FC-2 is asked for 100% but its damper stands at 8%, so about half of the cool air is missing while the crowd adds heat.",
  "tackle": "Guide visitors to other floors, free the damper by hand, replace the actuator, confirm the temperature falls.",
  "startedAt": "2026-12-19T16:40:50+05:30",
  "closedAt": null,
  "location": {
   "level": "TF",
   "at": [-24.77, 20.84],
   "h": 13.5,
   "label": "Food court",
   "zone": "TF-FC",
   "unitId": null,
   "areaId": "TF-SEAT-HALL",
   "assetId": "AHU-TF-FC-2"
  },
  "cameraIds": ["CAM-487", "CAM-270", "CAM-251", "CAM-295"],
  "ticketId": "TKT-0009",
  "openStepId": "S2",
  "steps": [
   {
    "id": "S1",
    "title": "Confirm with temperature, CO2 and head count, and inform the facility manager",
    "role": "command-centre",
    "kind": "task",
    "status": "done",
    "doneAt": "2026-12-19T17:10:10+05:30",
    "doneBy": "command-centre",
    "note": "Readings confirmed"
   },
   { "id": "S2", "title": "Compare damper command and position at the air handler", "role": "hvac-technician", "kind": "task", "status": "pending", "doneAt": null, "doneBy": null, "note": null },
   { "id": "S3", "title": "Approve guiding visitors to other floors and working on the running unit", "role": "facility-manager", "kind": "approval", "status": "pending", "doneAt": null, "doneBy": null, "note": null },
   { "id": "S4", "title": "Free the damper by hand and reset the actuator", "role": "hvac-technician", "kind": "task", "status": "pending", "doneAt": null, "doneBy": null, "note": null },
   { "id": "S5", "title": "Order a replacement actuator", "role": "facility-manager", "kind": "task", "status": "pending", "doneAt": null, "doneBy": null, "note": null }
  ],
  "evidence": [
   { "system": "Climate sensors", "label": "Temperature", "value": 26, "unit": "°C", "id": "TF-FC", "channel": "tempC", "at": "2026-12-19T17:10:10+05:30", "phase": "detected" },
   { "system": "Climate sensors", "label": "CO2", "value": 1282, "unit": "ppm", "id": "TF-FC", "channel": "co2", "at": "2026-12-19T17:10:10+05:30", "phase": "detected" },
   { "system": "People counting", "label": "People in the food court", "value": 1172, "unit": "people", "id": "TF-FC", "channel": "people", "at": "2026-12-19T17:10:10+05:30", "phase": "detected" },
   { "system": "BMS", "label": "AHU-TF-FC-2 damper command", "value": 100, "unit": "%", "id": "AHU-TF-FC-2", "channel": "commandPct", "at": "2026-12-19T17:10:10+05:30", "phase": "detected" },
   { "system": "BMS", "label": "AHU-TF-FC-2 damper position", "value": 8, "unit": "%", "id": "AHU-TF-FC-2", "channel": "damperPct", "at": "2026-12-19T17:10:10+05:30", "phase": "detected" }
  ],
  "sla": { "ackDueAt": "2026-12-19T17:20:10+05:30", "resolveDueAt": "2026-12-19T18:40:10+05:30", "acknowledgedAt": "2026-12-19T17:10:10+05:30", "breached": false },
  "timeline": [
   { "at": "2026-12-19T17:10:10+05:30", "actor": "system", "text": "Detected: The food court is at 26 °C against a 24 °C setpoint, with 1172 people in it." },
   { "at": "2026-12-19T17:10:10+05:30", "actor": "Command centre operator", "text": "Acknowledged" }
  ],
  "simulated": true
 }
}
```

### GET /api/tickets?status=&kind=&unitId=

`{ tickets: Ticket[] }`, newest first.

`GET /api/tickets?status=in-progress`, 200:

```json
{
 "tickets": [
  {
   "id": "TKT-0009",
   "status": "in-progress",
   "createdAt": "2026-12-19T17:10:10+05:30",
   "dueAt": "2026-12-19T18:40:10+05:30",
   "closedAt": null,
   "kind": "incident",
   "title": "Food court too warm",
   "priority": "P1",
   "role": "hvac-technician",
   "location": {
    "level": "TF",
    "at": [-24.77, 20.84],
    "h": 13.5,
    "label": "Food court",
    "zone": "TF-FC",
    "unitId": null,
    "areaId": "TF-SEAT-HALL",
    "assetId": "AHU-TF-FC-2"
   },
   "incidentId": "INC-0009",
   "log": [
    { "at": "2026-12-19T17:10:10+05:30", "actor": "system", "text": "Ticket created" },
    { "at": "2026-12-19T17:10:10+05:30", "actor": "system", "text": "Done: Confirm with temperature, CO2 and head count, and inform the facility manager" }
   ],
   "breached": false
  }
 ]
}
```

### GET /api/tickets/:id

`{ ticket: Ticket }`

`GET /api/tickets/TKT-0011`, 200:

```json
{
 "ticket": {
  "id": "TKT-0011",
  "status": "open",
  "createdAt": "2026-12-19T17:10:15+05:30",
  "dueAt": "2026-12-19T19:10:15+05:30",
  "closedAt": null,
  "kind": "maintenance",
  "category": "plumbing",
  "title": "Kitchen drain is slow",
  "priority": "P2",
  "role": "plumber",
  "unitId": "UG-012",
  "location": {
   "level": "UG",
   "at": [-30.215999999999998, 36.954],
   "h": 0,
   "label": "Toscano, UGF 012",
   "zone": "UG-W",
   "unitId": "UG-012",
   "areaId": null,
   "assetId": null
  },
  "log": [
   { "at": "2026-12-19T17:10:15+05:30", "actor": "system", "text": "Ticket created" }
  ],
  "breached": false
 }
}
```

### POST /api/tickets/:id/actions

Body `{ action: 'assign'|'start'|'complete'; role: StaffRole; assignee?: string; note?: string }`. Returns `{ ticket: Ticket }`.
Tickets with an `incidentId` follow their incident and answer 409. Assigning needs `mall-manager`, `command-centre`, `facility-manager` or `housekeeping-lead`. Completing a washroom ticket cleans the washroom.

`POST /api/tickets/TKT-0011/actions` with `{"action":"start","role":"plumber"}`, 200:

```json
{
 "ticket": {
  "id": "TKT-0011",
  "status": "in-progress",
  "createdAt": "2026-12-19T17:10:15+05:30",
  "dueAt": "2026-12-19T19:10:15+05:30",
  "closedAt": null,
  "kind": "maintenance",
  "category": "plumbing",
  "title": "Kitchen drain is slow",
  "priority": "P2",
  "role": "plumber",
  "unitId": "UG-012",
  "location": {
   "level": "UG",
   "at": [-30.215999999999998, 36.954],
   "h": 0,
   "label": "Toscano, UGF 012",
   "zone": "UG-W",
   "unitId": "UG-012",
   "areaId": null,
   "assetId": null
  },
  "log": [
   { "at": "2026-12-19T17:10:15+05:30", "actor": "system", "text": "Ticket created" },
   { "at": "2026-12-19T17:10:15+05:30", "actor": "Plumber", "text": "Work started" }
  ],
  "breached": false
 }
}
```

## Tenant portal

`:unitId` is a unit id from the mall. Vacant units answer 409.

### GET /api/tenant/:unitId

```ts
interface Vehicle { id: string; plate: string; label: string; kind: 'car'|'twoWheeler'; benefit: 'free'|'validated'; addedAt: string; parkedNow: boolean }
interface Tenant { unit: Unit; footageRequests: FootageRequest[]; vehicles: Vehicle[]; tickets: Ticket[] }
```

`GET /api/tenant/UG-012`, 200:

```json
{
 "unit": {
  "id": "UG-012",
  "unitNo": "UGF 012",
  "name": "Toscano",
  "category": "food",
  "level": "UG",
  "polygon": [
   [-40.68, 47.37],
   [-40.68, 42.54],
   [-41.85, 42.54]
  ],
  "areaSqft": 4065,
  "frontage": [
   [
    [-15.26, 25.77],
    [-15.26, 32.09]
   ]
  ],
  "kiosk": false,
  "anchor": false,
  "status": "operational",
  "source": "plan-feb24"
 },
 "footageRequests": [
  {
   "id": "FR-0002",
   "status": "revoked",
   "createdAt": "2026-12-19T17:10:10+05:30",
   "unitId": "UG-012",
   "from": "2026-12-18T19:00:00+05:30",
   "to": "2026-12-18T19:30:00+05:30",
   "reason": "Bag left at a table",
   "incidentId": "INC-0010",
   "clips": [
    { "id": "FR-0002-C1", "cameraId": "CAM-107", "nvr": "NVR-2", "level": "UG", "label": "Passage 107", "available": true, "simulated": true },
    { "id": "FR-0002-C2", "cameraId": "CAM-075", "nvr": "NVR-2", "level": "UG", "label": "Passage 075", "available": true, "simulated": true }
   ],
   "share": { "token": "0bnh25j1tybxte1oc5jcl0ecw1mn", "url": "/api/share/0bnh25j1tybxte1oc5jcl0ecw1mn", "expiresAt": "2026-12-22T17:10:15+05:30", "watermark": "FR-0002 UG-012", "views": 1, "revoked": true },
   "audit": [
    { "at": "2026-12-19T17:10:10+05:30", "actor": "Store manager", "action": "request", "detail": "Toscano (UGF 012): Bag left at a table" },
    { "at": "2026-12-19T17:10:10+05:30", "actor": "system", "action": "search", "detail": "Searched 517 cameras on 9 recorders: 9 matching clips on 4 recorders" }
   ]
  }
 ],
 "vehicles": [],
 "tickets": [
  {
   "id": "TKT-0011",
   "status": "in-progress",
   "createdAt": "2026-12-19T17:10:15+05:30",
   "dueAt": "2026-12-19T19:10:15+05:30",
   "closedAt": null,
   "kind": "maintenance",
   "category": "plumbing",
   "title": "Kitchen drain is slow",
   "priority": "P2",
   "role": "plumber",
   "unitId": "UG-012",
   "location": {
    "level": "UG",
    "at": [-30.215999999999998, 36.954],
    "h": 0,
    "label": "Toscano, UGF 012",
    "zone": "UG-W",
    "unitId": "UG-012",
    "areaId": null,
    "assetId": null
   },
   "log": [
    { "at": "2026-12-19T17:10:15+05:30", "actor": "system", "text": "Ticket created" },
    { "at": "2026-12-19T17:10:15+05:30", "actor": "Plumber", "text": "Work started" }
   ],
   "breached": false
  }
 ]
}
```

### POST /api/tenant/:unitId/footage-requests

Body `{ from: string; to: string; reason: string }`. In the past, at most 4 hours, within 30 days, reason 5 to 300 characters. Returns 201 `{ request: FootageRequest; incidentId: string }`.
Review, approval and sharing are the steps of that incident: `complete` as `cctv-operator`, `approve` as `security-lead`, `complete` as `cctv-operator`.

`POST /api/tenant/UG-012/footage-requests` with `{"from":"2026-12-18T19:00","to":"2026-12-18T19:30","reason":"Bag left at a table"}`, 201:

```json
{
 "request": {
  "id": "FR-0002",
  "status": "awaiting-review",
  "createdAt": "2026-12-19T17:10:10+05:30",
  "unitId": "UG-012",
  "from": "2026-12-18T19:00:00+05:30",
  "to": "2026-12-18T19:30:00+05:30",
  "reason": "Bag left at a table",
  "incidentId": "INC-0010",
  "clips": [
   { "id": "FR-0002-C1", "cameraId": "CAM-107", "nvr": "NVR-2", "level": "UG", "label": "Passage 107", "available": true, "simulated": true },
   { "id": "FR-0002-C2", "cameraId": "CAM-075", "nvr": "NVR-2", "level": "UG", "label": "Passage 075", "available": true, "simulated": true }
  ],
  "share": null,
  "audit": [
   { "at": "2026-12-19T17:10:10+05:30", "actor": "Store manager", "action": "request", "detail": "Toscano (UGF 012): Bag left at a table" },
   { "at": "2026-12-19T17:10:10+05:30", "actor": "system", "action": "search", "detail": "Searched 517 cameras on 9 recorders: 9 matching clips on 4 recorders" }
  ]
 },
 "incidentId": "INC-0010"
}
```

### POST /api/tenant/:unitId/vehicles

Body `{ plate: string; label?: string; kind?: 'car'|'twoWheeler'; benefit?: 'free'|'validated' }`. Returns 201 `{ vehicle: Vehicle }`; 409 for a duplicate. A registered car starts to arrive the next morning. Use plates of the fictional series `KA 00`.

`POST /api/tenant/UG-012/vehicles` with `{"plate":"KA 00 TT 4321","label":"Delivery van","kind":"car","benefit":"validated"}`, 201:

```json
{
 "vehicle": { "id": "WL-013", "plate": "KA 00 TT 4321", "label": "Delivery van", "kind": "car", "benefit": "validated", "addedAt": "2026-12-19T17:10:15+05:30", "parkedNow": false }
}
```

### DELETE /api/tenant/:unitId/vehicles/:id

Returns 204 without a body.

### POST /api/tenant/:unitId/tickets

Body `{ category: MaintenanceCategory; title: string; detail?: string; priority?: 'P1'|'P2'|'P3' }`. Default P2. SLA: P1 30, P2 120, P3 480 minutes. Returns 201 `{ ticket: Ticket }`.

`POST /api/tenant/UG-012/tickets` with `{"category":"plumbing","title":"Kitchen drain is slow","priority":"P2"}`, 201:

```json
{
 "ticket": {
  "id": "TKT-0011",
  "status": "open",
  "createdAt": "2026-12-19T17:10:15+05:30",
  "dueAt": "2026-12-19T19:10:15+05:30",
  "closedAt": null,
  "kind": "maintenance",
  "category": "plumbing",
  "title": "Kitchen drain is slow",
  "priority": "P2",
  "role": "plumber",
  "unitId": "UG-012",
  "location": {
   "level": "UG",
   "at": [-30.215999999999998, 36.954],
   "h": 0,
   "label": "Toscano, UGF 012",
   "zone": "UG-W",
   "unitId": "UG-012",
   "areaId": null,
   "assetId": null
  },
  "log": [
   { "at": "2026-12-19T17:10:15+05:30", "actor": "system", "text": "Ticket created" }
  ],
  "breached": false
 }
}
```

### GET /api/footage-requests/:id

`{ request: FootageRequest }`

`GET /api/footage-requests/FR-0002`, 200:

```json
{
 "request": {
  "id": "FR-0002",
  "status": "shared",
  "createdAt": "2026-12-19T17:10:10+05:30",
  "unitId": "UG-012",
  "from": "2026-12-18T19:00:00+05:30",
  "to": "2026-12-18T19:30:00+05:30",
  "reason": "Bag left at a table",
  "incidentId": "INC-0010",
  "clips": [
   { "id": "FR-0002-C1", "cameraId": "CAM-107", "nvr": "NVR-2", "level": "UG", "label": "Passage 107", "available": true, "simulated": true },
   { "id": "FR-0002-C2", "cameraId": "CAM-075", "nvr": "NVR-2", "level": "UG", "label": "Passage 075", "available": true, "simulated": true }
  ],
  "share": { "token": "0bnh25j1tybxte1oc5jcl0ecw1mn", "url": "/api/share/0bnh25j1tybxte1oc5jcl0ecw1mn", "expiresAt": "2026-12-22T17:10:15+05:30", "watermark": "FR-0002 UG-012", "views": 0, "revoked": false },
  "audit": [
   { "at": "2026-12-19T17:10:10+05:30", "actor": "Store manager", "action": "request", "detail": "Toscano (UGF 012): Bag left at a table" },
   { "at": "2026-12-19T17:10:10+05:30", "actor": "system", "action": "search", "detail": "Searched 517 cameras on 9 recorders: 9 matching clips on 4 recorders" }
  ]
 }
}
```

### POST /api/footage-requests/:id/revoke

Body `{ role: 'security-lead' | 'mall-manager' }`. Withdraws the link. Returns `{ request: FootageRequest }`.

`POST /api/footage-requests/FR-0002/revoke` with `{"role":"security-lead"}`, 200:

```json
{
 "request": {
  "id": "FR-0002",
  "status": "revoked",
  "createdAt": "2026-12-19T17:10:10+05:30",
  "unitId": "UG-012",
  "from": "2026-12-18T19:00:00+05:30",
  "to": "2026-12-18T19:30:00+05:30",
  "reason": "Bag left at a table",
  "incidentId": "INC-0010",
  "clips": [
   { "id": "FR-0002-C1", "cameraId": "CAM-107", "nvr": "NVR-2", "level": "UG", "label": "Passage 107", "available": true, "simulated": true },
   { "id": "FR-0002-C2", "cameraId": "CAM-075", "nvr": "NVR-2", "level": "UG", "label": "Passage 075", "available": true, "simulated": true }
  ],
  "share": { "token": "0bnh25j1tybxte1oc5jcl0ecw1mn", "url": "/api/share/0bnh25j1tybxte1oc5jcl0ecw1mn", "expiresAt": "2026-12-22T17:10:15+05:30", "watermark": "FR-0002 UG-012", "views": 1, "revoked": true },
  "audit": [
   { "at": "2026-12-19T17:10:10+05:30", "actor": "Store manager", "action": "request", "detail": "Toscano (UGF 012): Bag left at a table" },
   { "at": "2026-12-19T17:10:10+05:30", "actor": "system", "action": "search", "detail": "Searched 517 cameras on 9 recorders: 9 matching clips on 4 recorders" }
  ]
 }
}
```

### GET /api/share/:token

Opens a shared link. Every view goes into the audit trail. 410 once expired (72 hours) or withdrawn. There is no video: clips are references.

```ts
interface Share { requestId: string; watermark: string; expiresAt: string; from: string; to: string; clips: Clip[]; note: string }
```

`{ share: Share }`

`GET /api/share/0bnh25j1tybxte1oc5jcl0ecw1mn`, 200:

```json
{
 "share": {
  "requestId": "FR-0002",
  "watermark": "FR-0002 UG-012",
  "expiresAt": "2026-12-22T17:10:15+05:30",
  "from": "2026-12-18T19:00:00+05:30",
  "to": "2026-12-18T19:30:00+05:30",
  "clips": [
   { "id": "FR-0002-C1", "cameraId": "CAM-107", "nvr": "NVR-2", "level": "UG", "label": "Passage 107", "available": true, "simulated": true },
   { "id": "FR-0002-C2", "cameraId": "CAM-075", "nvr": "NVR-2", "level": "UG", "label": "Passage 075", "available": true, "simulated": true }
  ],
  "note": "Demo: clip references only, no video is stored."
 }
}
```

## Parking

### GET /api/parking

```ts
interface Parking { totals: { cars: 1385; twoWheelers: 1000; carsFree: number; twFree: number; entriesToday: number; exitsToday: number; turnedAwayToday: number }
  zones: ({ id: string; name: string; level: LevelId; gateId: string; cars: number; twoWheelers: number } & ParkingZoneReading)[]
  gates: ({ id: string; label: string; lanes: number } & VehicleGateReading)[]
  redirect: boolean; signs: ({ id: string } & SignReading)[] }
```

`cars` and `twoWheelers` on a zone are its bay counts. The split per zone is assumed.

`GET /api/parking`, 200:

```json
{
 "totals": { "cars": 1385, "twoWheelers": 1000, "carsFree": 396, "twFree": 136, "entriesToday": 4824, "exitsToday": 2971, "turnedAwayToday": 0 },
 "zones": [
  { "id": "PK-B2", "name": "Basement 2", "level": "LG", "gateId": "GATE-P-BASE", "cars": 450, "twoWheelers": 0, "carsUsed": 314, "carsFree": 136, "twUsed": 0, "twFree": 0 },
  { "id": "PK-B1", "name": "Basement 1", "level": "LG", "gateId": "GATE-P-BASE", "cars": 380, "twoWheelers": 350, "carsUsed": 276, "carsFree": 104, "twUsed": 313, "twFree": 37 }
 ],
 "gates": [
  { "id": "GATE-P-BASE", "label": "Basement entry", "lanes": 2, "status": "open", "perMin": 5.5, "queue": 0 },
  { "id": "GATE-P-DECK", "label": "Car park entry", "lanes": 2, "status": "open", "perMin": 3.7, "queue": 0 }
 ],
 "redirect": false,
 "signs": [
  { "id": "SIGN-P-BASE", "message": "Basement parking open", "level": "normal" },
  { "id": "SIGN-P-DECK", "message": "Car park decks open", "level": "normal" }
 ]
}
```

### GET /api/parking/find?plate=

`{ vehicle: { plate: string; kind: 'car'|'twoWheeler'; zoneId: string; zoneName: string; levelName: string; minutesParked: number; note: string; level: LevelId; at: P; h: number; basement: 'B1'|'B2'|null; enteredAt: string; whitelisted: boolean } }`

No bay is returned: a gate read cannot know it (`note` says so). `at` is the zone's centre. 404 when the vehicle is not parked. For a demo use `KA 00 NX 1001` to `KA 00 NX 1012` (staff cars, in from about 09:00 to 22:15) or any plate from `/api/parking/anpr`.

`GET /api/parking/find?plate=KA%2000%20NX%201001`, 200:

```json
{
 "vehicle": {
  "plate": "KA 00 NX 1001",
  "kind": "car",
  "zoneId": "PK-M2",
  "zoneName": "Car park deck 2",
  "level": "FF",
  "at": [-64.52, 23.75],
  "h": 4.5,
  "basement": null,
  "enteredAt": "2026-12-19T09:00:00+05:30",
  "whitelisted": true
 }
}
```

### GET /api/parking/anpr?limit=&dir=

`{ reads: { at: string; dir: 'in'|'out'; plate: string; kind: 'car'|'twoWheeler'; gateId: string; zoneId: string; whitelisted: boolean }[] }`, newest first. `limit` 1 to 200, default 50.

`GET /api/parking/anpr?limit=2&dir=in`, 200:

```json
{
 "reads": [
  { "at": "2026-12-19T17:10:15+05:30", "dir": "in", "plate": "KA 00 LC 3174", "kind": "car", "gateId": "GATE-P-BASE", "zoneId": "PK-B2", "whitelisted": false },
  { "at": "2026-12-19T17:10:10+05:30", "dir": "in", "plate": "KA 00 JU 5076", "kind": "twoWheeler", "gateId": "GATE-P-TW", "zoneId": "PK-OPEN", "whitelisted": false }
 ]
}
```

## Cameras

### GET /api/cameras?level=&zone=&nvr=&health=&q=

`{ total: number; cameras: (Asset & { health: 'ok'|'offline'|'tampered' })[]; nvrs: { id: string; name: string; cameras: number; ok: number }[] }`. `q` searches id, label and view.

`GET /api/cameras?level=UG&nvr=NVR-2`, 200:

```json
{
 "total": 64,
 "cameras": [
  {
   "id": "CAM-059",
   "type": "camera",
   "level": "UG",
   "at": [-7.52, -37.79],
   "h": 3.2,
   "heading": 0,
   "label": "Entrance 059",
   "zone": "UG-C",
   "meta": { "nvr": "NVR-2", "channel": 1, "view": "entrance", "positionAssumed": true },
   "health": "ok"
  },
  {
   "id": "CAM-060",
   "type": "camera",
   "level": "UG",
   "at": [5.98, -28.79],
   "h": 3.2,
   "heading": 0,
   "label": "Entrance 060",
   "zone": "UG-C",
   "meta": { "nvr": "NVR-2", "channel": 2, "view": "entrance", "positionAssumed": true },
   "health": "ok"
  }
 ],
 "nvrs": [
  { "id": "NVR-1", "name": "Lower ground mall", "cameras": 58, "ok": 58 },
  { "id": "NVR-2", "name": "Upper ground mall and entrances", "cameras": 64, "ok": 64 }
 ]
}
```

### GET /api/cameras/events?type=&level=&zone=&nvr=&cameraId=&from=&to=&limit=

One search over all recorders, newest first. Default: last 24 hours, 100 rows (at most 500). `total` counts all matches. Events are kept for 8 days.

```ts
type EventType = 'crowding'|'loitering'|'unattended-object'|'intrusion'|'slip-fall'|'door-held'|'camera-offline'|'camera-tampered'|'camera-restored'
interface CameraEvents { total: number; searched: { cameras: number; nvrs: number }; from: string; to: string
  events: { id: string; type: EventType; at: string; cameraId: string; nvr: string; level: LevelId; zone: string; confidence: number; note: string; incidentId?: string }[] }
```

`GET /api/cameras/events?type=loitering&from=2026-12-13&limit=2`, 200:

```json
{
 "total": 46,
 "searched": { "cameras": 517, "nvrs": 9 },
 "from": "2026-12-13T00:00:00+05:30",
 "to": "2026-12-19T17:10:15+05:30",
 "events": [
  { "id": "EV-00113", "type": "loitering", "at": "2026-12-19T15:46:00+05:30", "cameraId": "CAM-040", "nvr": "NVR-1", "level": "LG", "zone": "LG-C", "confidence": 0.8999999999999999, "note": "Person near north entrance for over 12 minutes" },
  { "id": "EV-00112", "type": "loitering", "at": "2026-12-19T15:16:00+05:30", "cameraId": "CAM-040", "nvr": "NVR-1", "level": "LG", "zone": "LG-C", "confidence": 0.7799999999999999, "note": "Person near north entrance for over 9 minutes" }
 ]
}
```

## Washrooms

### GET /api/washrooms

`{ limits: { odour: number; visitsBeforeCleaning: number }; washrooms: ({ id: string; label: string; level: LevelId; at: P; h: number; areaId: string; cleanedAt: string } & WashroomReading)[] }`

`GET /api/washrooms`, 200:

```json
{
 "limits": { "odour": 60, "visitsBeforeCleaning": 180 },
 "washrooms": [
  {
   "id": "WC-01",
   "label": "Washroom LG",
   "level": "LG",
   "at": [-45.74, 11.26],
   "h": -5.4,
   "areaId": "LG-WC",
   "cleanedAt": "2026-12-19T17:04:35+05:30",
   "status": "cleaning",
   "usesToday": 1103,
   "usesSinceClean": 24,
   "odour": 23,
   "soapPct": 98,
   "tissuePct": 50,
   "exhaustFan": "running"
  },
  {
   "id": "WC-02",
   "label": "Staff washroom LG",
   "level": "LG",
   "at": [-65.06, -3.5],
   "h": -5.4,
   "areaId": "LG-WC-STAFF",
   "cleanedAt": "2026-12-19T15:02:00+05:30",
   "status": "ok",
   "usesToday": 37,
   "usesSinceClean": 20,
   "odour": 8,
   "soapPct": 61,
   "tissuePct": 95,
   "exhaustFan": "running"
  }
 ]
}
```

### POST /api/washrooms/:id/feedback

QR feedback. Body `{ rating: 1|2|3|4|5; issue?: string }`. A rating of 1 or 2, or any issue text, creates a ticket for the nearest housekeeper: 201. Otherwise 200 with `ticket: null`. Returns `{ ticket: Ticket | null; thanks: true }`.

`POST /api/washrooms/WC-01/feedback` with `{"rating":2,"issue":"No tissue"}`, 201:

```json
{
 "ticket": {
  "id": "TKT-0012",
  "status": "open",
  "createdAt": "2026-12-19T17:10:15+05:30",
  "dueAt": "2026-12-19T19:10:15+05:30",
  "closedAt": null,
  "kind": "washroom",
  "title": "QR feedback: Washroom LG",
  "detail": "No tissue",
  "priority": "P2",
  "role": "housekeeping",
  "washroomId": "WC-01",
  "location": {
   "level": "LG",
   "at": [-45.74, 11.26],
   "h": -5.4,
   "label": "Washroom LG",
   "zone": "LG-W",
   "unitId": null,
   "areaId": "LG-WC",
   "assetId": "WC-01"
  },
  "assignee": "Housekeeping 7",
  "log": [
   { "at": "2026-12-19T17:10:15+05:30", "actor": "system", "text": "Ticket created" },
   { "at": "2026-12-19T17:10:15+05:30", "actor": "system", "text": "Assigned to Housekeeping 7" }
  ],
  "breached": false
 },
 "thanks": true
}
```

## Crowd

### GET /api/crowd

`{ inside: number; entriesToday: number; zones: ({ id; name; level; kind; comfortCapacity } & ZoneReading)[]; entrances: ({ id; name; level; at: P; lanes: string[] } & EntranceReading)[] }`

`queueIn10` is the queue ten minutes from now if arrivals and open lanes stay as they are.

`GET /api/crowd`, 200:

```json
{
 "inside": 7456,
 "entriesToday": 25329,
 "zones": [
  { "id": "LG-W", "name": "Lower Ground west", "level": "LG", "kind": "retail", "comfortCapacity": 337, "people": 229, "loadPct": 68, "dwellMin": 15, "tempC": 24, "co2": 940 },
  { "id": "LG-C", "name": "Lower Ground centre", "level": "LG", "kind": "retail", "comfortCapacity": 626, "people": 423, "loadPct": 68, "dwellMin": 15, "tempC": 24, "co2": 950 }
 ],
 "entrances": [
  {
   "id": "GATE-S",
   "name": "South entrance",
   "level": "UG",
   "at": [-1.52, -33.29],
   "lanes": ["LANE-S1", "LANE-S2", "LANE-S3", "LANE-S4", "LANE-S5"],
   "status": "open",
   "perMin": 43.5,
   "queue": 4,
   "waitSec": 5,
   "queueIn10": 0,
   "lanesOpen": 4,
   "entriesToday": 10735
  },
  {
   "id": "GATE-W",
   "name": "West entrance",
   "level": "LG",
   "at": [-61.52, -18.03],
   "lanes": ["LANE-W1", "LANE-W2", "LANE-W3", "LANE-W4"],
   "status": "open",
   "perMin": 23.1,
   "queue": 1,
   "waitSec": 1,
   "queueIn10": 0,
   "lanesOpen": 3,
   "entriesToday": 7126
  }
 ]
}
```

### GET /api/crowd/heatmap?level=&at=

`level` is required. `at` picks a past moment (nearest quarter hour before it); without it you get now.

```ts
interface Heatmap { at: string; level: LevelId; cell: 4 /* metres */; origin: P /* south-west corner */; cols: number; rows: number
  values: (number | null)[]   // people per cell, row by row from the south-west; null = not public floor
  max: number; unit: 'people per cell'; spreadAssumed: true }
```

Cell `(col, row)` is `values[row * cols + col]`, centred at `[origin[0] + (col + 0.5) * cell, origin[1] + (row + 0.5) * cell]`. The values add up to the people on that level. RF has no zones, so all its values are null.

`GET /api/crowd/heatmap?level=TF`, 200:

```json
{
 "at": "2026-12-19T17:10:15+05:30",
 "level": "TF",
 "cell": 4,
 "origin": [-87.77, -52.16],
 "cols": 37,
 "rows": 26,
 "values": [null, null, null, null, null, null, null, null, null, null, null, null],
 "max": 46.76,
 "unit": "people per cell",
 "spreadAssumed": true
}
```

### GET /api/crowd/dwell?from=&to=

Default: today so far. `{ from: string; to: string; modelled: true; zones: { id; name; level; kind; dwellMin: number | null; averagePeople: number }[] }`. `dwellMin` is null when the zone was empty.

`GET /api/crowd/dwell`, 200:

```json
{
 "from": "2026-12-19T00:00:00+05:30",
 "to": "2026-12-19T17:10:15+05:30",
 "modelled": true,
 "zones": [
  { "id": "LG-W", "name": "Lower Ground west", "level": "LG", "kind": "retail", "dwellMin": 14, "averagePeople": 61 },
  { "id": "LG-C", "name": "Lower Ground centre", "level": "LG", "kind": "retail", "dwellMin": 14, "averagePeople": 116 }
 ]
}
```

## Energy

### GET /api/energy?from=&to=

Default: today so far. `kw` values are live; `kwh` values cover the window.

```ts
interface Energy { from: string; to: string; scope: string; kw: number; kwh: number; coolingTr: number
  systems: { key: MeterSystem; meterId: string; kw: number; kwh: number }[]
  levels: { key: LevelId; meterId: string; kw: number; kwh: number }[]
  byHour: { hour: number /* 0-23, summed over the days in the window */; kwh: number }[]
  chillers: ({ id: string; expectedCop: number } & ChillerReading)[] }
```

`GET /api/energy`, 200:

```json
{
 "from": "2026-12-19T00:00:00+05:30",
 "to": "2026-12-19T17:10:15+05:30",
 "scope": "Common services only. Tenant supplies are not metered.",
 "kw": 1381,
 "kwh": 9818,
 "coolingTr": 820,
 "systems": [
  { "key": "chillers", "meterId": "MTR-SYS-chillers", "kw": 544, "kwh": 3418 },
  { "key": "heatRejection", "meterId": "MTR-SYS-heatRejection", "kw": 130, "kwh": 815 }
 ],
 "levels": [
  { "key": "LG", "meterId": "MTR-LVL-LG", "kw": 241, "kwh": 1709 },
  { "key": "UG", "meterId": "MTR-LVL-UG", "kw": 249, "kwh": 1738 }
 ],
 "byHour": [
  { "hour": 0, "kwh": 123 },
  { "hour": 1, "kwh": 94 }
 ],
 "chillers": [
  { "id": "CH-1", "status": "running", "loadPct": 72, "kw": 181, "cop": 5.31, "excessPct": 0, "expectedCop": 5.31 },
  { "id": "CH-2", "status": "running", "loadPct": 72, "kw": 181, "cop": 5.31, "excessPct": 0, "expectedCop": 5.31 }
 ]
}
```

## Assistant and reports

### GET /api/assistant

`{ name: string; engine: 'rule-based'; languageModel: false; note: string; suggestions: string[] }`. Show in the UI that it is rule-based.

`GET /api/assistant`, 200:

```json
{
 "name": "S!a (offline demo)",
 "engine": "rule-based",
 "languageModel": false,
 "note": "Matches questions to fixed intents and computes answers from simulated data. It does not use a language model.",
 "suggestions": [
  "Give me the daily report",
  "Give me the weekly report",
  "Where is my car KA 00 NX 1001?",
  "Why was the food court warm on Saturday afternoon?",
  "How is the air quality now?",
  "Which footage requests are waiting?",
  "Which cameras are offline?",
  "Which washroom should be cleaned next?",
  "Is any chiller wasting energy?",
  "How much energy did we use yesterday?",
  "Which incidents are open?",
  "Where is free parking now?",
  "Do we need to open another security lane?",
  "Where do people stay longest?",
  "Which was the busiest day this week?",
  "Which area is the most crowded now?",
  "How many visitors came yesterday?",
  "Where is Lifestyle?"
 ]
}
```

### POST /api/assistant

Body `{ question: string }` (2 to 300 characters).

```ts
interface Answer { question: string; intent: string; answered: boolean; text: string
  evidence: { label: string; value: number | string; unit?: string; id?: string; channel?: string }[]
  charts: { title: string; unit: string; series: { name: string; id: string; channel: string; points: [epochMs: number, value: number][] }[]
    band?: { from: number; to: number; label: string } }[]       // period to highlight, epoch ms
  actions: { type: 'focusLevel'|'focusZone'|'focusUnit'|'focusAsset'|'openIncident'; id: string; label: string }[]
  report?: Report; suggestions?: string[]    // suggestions only when answered is false
  askedAt: string; engine: 'rule-based'; simulated: true }
```

A question it cannot answer returns 200 with `answered: false`.

`POST /api/assistant` with `{"question":"Why was the food court warm on Saturday afternoon?"}`, 200:

```json
{
 "question": "Why was the food court warm on Saturday afternoon?",
 "intent": "why-warm",
 "answered": true,
 "evidence": [
  { "label": "Highest temperature", "value": 26.53, "unit": "°C at 14:15", "id": "TF-FC", "channel": "tempC" },
  { "label": "Usual peak in these hours (6 other days)", "value": 24, "unit": "°C", "id": "TF-FC", "channel": "tempC" },
  { "label": "Most people", "value": 1111, "unit": "people at 17:00", "id": "TF-FC", "channel": "people" },
  { "label": "Usual peak crowd in these hours", "value": 449, "unit": "people", "id": "TF-FC", "channel": "people" },
  { "label": "Highest CO2", "value": 1266, "unit": "ppm at 14:00", "id": "TF-FC", "channel": "co2" },
  { "label": "AHU-TF-FC-2 damper position", "value": 8, "unit": "%", "id": "AHU-TF-FC-2", "channel": "damperPct" },
  { "label": "AHU-TF-FC-2 damper command", "value": 100, "unit": "%", "id": "AHU-TF-FC-2", "channel": "commandPct" }
 ],
 "charts": [
  {
   "title": "Food court temperature",
   "unit": "°C",
   "series": [
    {
     "name": "Temperature",
     "id": "TF-FC",
     "channel": "tempC",
     "points": [
      [1797662700000, 24.01],
      [1797663600000, 24.01],
      [1797664500000, 24.03]
     ]
    }
   ],
   "band": { "from": 1797668100000, "to": 1797670800000, "label": "Above 25.5 °C" }
  },
  {
   "title": "People in the area",
   "unit": "people",
   "series": [
    {
     "name": "People",
     "id": "TF-FC",
     "channel": "people",
     "points": [
      [1797662700000, 243.07],
      [1797663600000, 319.73],
      [1797664500000, 398.03]
     ]
    }
   ]
  }
 ],
 "actions": [
  { "type": "focusZone", "id": "TF-FC", "label": "Show Food court" },
  { "type": "focusAsset", "id": "AHU-TF-FC-2", "label": "Show AHU Food court 2" }
 ],
 "text": "Food court reached 26.5 °C at 14:15 on Saturday 19 Dec afternoon, against a 24 °C setpoint. The data shows two likely causes: AHU-TF-FC-2 did not deliver its air: the control asked for 100% but the damper stood at 8% on average; and the crowd was 148% above the average peak of the other 6 days in these hours (1,111 against 449 people). CO2 also rose to 1,266 ppm, so less fresh air came in. It was back to 25 °C by 14:45. Linked: INC-0008 (closed), INC-0009 (in-progress).",
 "askedAt": "2026-12-19T17:10:15+05:30",
 "simulated": true,
 "engine": "rule-based"
}
```

### GET /api/reports/daily?date= and GET /api/reports/weekly

`date` is a day such as `2026-12-18`; default today. 404 for a day without readings.

```ts
interface Report { kind: 'daily'|'weekly'; from: string; to: string; partial: boolean; title: string
  totals: { entries: number; peakInside: number; peakCars: number; kwh: number; peakKw: number; incidents: number; incidentsClosed: number; washroomVisits: number; videoAlerts: number }
  sections: { title: string; text: string }[]; incidentIds: string[]; simulated: true }
```

`{ report: Report }`

`GET /api/reports/daily?date=2026-12-18`, 200:

```json
{
 "report": {
  "kind": "daily",
  "from": "2026-12-18T00:00:00+05:30",
  "to": "2026-12-19T00:00:00+05:30",
  "partial": false,
  "title": "Daily report, Friday 18 Dec",
  "totals": { "entries": 28737, "peakInside": 5695, "peakCars": 764, "kwh": 16085, "peakKw": 1244, "incidents": 1, "incidentsClosed": 1, "washroomVisits": 10071, "videoAlerts": 18 },
  "sections": [
   { "title": "Visitors", "text": "28,737 people came in. The most inside at once was 5,695, on Friday 18 Dec at 20:00." },
   { "title": "Queues", "text": "The longest security queue was 10 people at the west entrance, on Friday 18 Dec at 20:30." }
  ],
  "incidentIds": ["INC-0007"],
  "simulated": true
 }
}
```

<!-- v2 sections -->

## 1. Five-step loop, PREVENT and the hero parking story

> new `Incident` fields (`loop`, `prevent`, `beats`, `rule`, `comparison`), the Saturday story trigger, boom barriers, archived incidents, hourly summary.

### New fields on every incident

They appear wherever an `Incident` appears: REST, snapshot and deltas.

```ts
type Module = 'Konnekt'|'Datalake'|'ML & AI Central'|'BPM'|'Viz & AstriVerse'|'Agentic (S!a)'|'Sys Admin'
interface Incident /* v2 fields */ {
  loop: null | { key: 'what'|'when'|'how'|'tackle'|'prevent'; title: string; text: string; modules: Module[] }[]   // always five, in this order; null while 'developing'
  prevent: Prevent | null        // null while 'developing'; computed at detection and again at closure
  beats: { at: string; clock: string /* 'HH:MM' */; key: string; text: string }[]   // exact moments, also while 'developing'
  rule: null | { id: string; name: string; module: Module; logic: string; threshold: number; unit: string; value: number | null }   // why it fired, frozen at detection
  comparison: Comparison | null  // before/after, null until 'closed'
  autoplay: boolean              // simulated operators are working it
  archived: boolean }
interface Step /* v2 */ { module: Module; auto: boolean /* done by a simulated operator */ }
interface Evidence /* v2 */ { module: Module }

interface Prevent { found: boolean; text: string      // plain sentence, also when there is no pattern
  needed: number                                      // incidents needed to call it a pattern (rule 'prevent-min-occurrences')
  count: number                                       // occurrences, this one included
  searched: { from: string; to: string; days: number }
  occurrences: { id: string; at: string; detectedAt: string; closedAt: string | null; weekday: string; place: string; current: boolean; link: string }[]   // oldest first
  commonFactors: { key: 'weekday'|'time'|'place'|'cause'|'load'; label: string; value: string; id?: string; matches: number; of: number
    evidence: { incidentId: string; label: string; value: number | string; usual?: number; unit?: string; id?: string; channel?: string }[] }[]
  advice: null | { action: string; role: StaffRole; effect: string /* starts with "Estimate:" */; effectIsEstimate: true; needsApproval: true; basedOn: string[]; module: Module }
  module: Module; rule: string; computedAt: string; simulated: true }

interface Comparison { label: string /* show it */; illustrative: true
  rows: { question: string; today: { text: string; minutes: number | null }; withSiap: { text: string; minutes: number | null } }[]
  totalMinutes: { today: number; withSiap: number }; simulated: true }
```

- PREVENT compares all stored incidents of the same kind. It needs `needed` incidents that share a day or time **and** a place or cause. Otherwise `found` is false, `advice` is null and `text` says why.
- `load` compares the stored reading with the same hour on days without such an incident (`usual`).
- The "today" minutes are illustrative and ours, not measured. The "with S!aP" minutes are the times of this simulated incident.

### Play the hero story

`POST /api/scenarios/parking-queue/trigger` with `{ story: true, autoplay?: boolean }`. It jumps to the next Saturday 18:29, starts the story and answers 202. The beats then come over the stream at the current speed.

| Clock | `beats[].key` | What moves in the twin |
|---|---|---|
| 18:29 | `barrier-fault` | `BAR-P-BASE` status `fault`; cars are let in by hand |
| 18:31 | `queue-begins` | `GATE-P-BASE` queue grows |
| 18:42 | `detected` | status `open`; `GATE-P-BASE` `onRoad` is 1 or more; B2 is 96% full |
| 18:44 | `signs-turned` | signs `SIGN-P-BASE` and `SIGN-P-DECK`; cars go to the decks |
| 18:46 | `security-at-gate` | |
| 18:50 | `barrier-working` | `BAR-P-BASE` status `working`; the queue drains |
| 18:58 | `closed` | ticket closed |

- `autoplay` (default true): simulated operators do each step at its time, including the approval. A person can act first at any moment. A rejection stops the autoplay.
- With `autoplay: false` the alert still comes at 18:42; people then do the steps, so the closing time is theirs.
- `story` cannot be combined with `fastForward` or `autoJump` (400). Scenarios without a story answer 400, a running one 409.
- `GET /api/scenarios` now has `story: { startsAt } | null` and `ruleId` per scenario.
- The title is now "Parking queue at Entry 2". Level names come from one constant on the server, so read them from the texts.

`POST /api/scenarios/parking-queue/trigger` with `{"story":true}`, 202 (shortened):

```json
{
 "id": "INC-0009",
 "status": "developing",
 "startedAt": "2026-12-19T18:29:00+05:30",
 "when": null,
 "beats": [{ "at": "2026-12-19T18:29:00+05:30", "key": "barrier-fault", "text": "The boom barrier at Entry 2 stopped responding", "clock": "18:29" }],
 "loop": null,
 "rule": null,
 "prevent": null,
 "autoplay": true
}
```

The same incident after closing:

`GET /api/incidents/INC-0009`, 200 (shortened):

```json
{
 "id": "INC-0009",
 "status": "closed",
 "closedAt": "2026-12-19T18:58:05+05:30",
 "what": "25 cars are waiting at Entry 2, and the last one stands on Whitefield Main Road.",
 "how": "The barrier stopped responding at 18:29, so cars are let in by hand: 5 a minute while 7 arrive. The 360 Info Solutions feed shows B2 96% full and 143 free bays in the multi-level car park. The sign was not updated: it still says \"B2: bays free\".",
 "beats": [
  { "at": "2026-12-19T18:29:00+05:30", "key": "barrier-fault", "text": "The boom barrier at Entry 2 stopped responding", "clock": "18:29" },
  { "at": "2026-12-19T18:31:05+05:30", "key": "queue-begins", "text": "A queue begins at Entry 2", "clock": "18:31" },
  { "at": "2026-12-19T18:42:05+05:30", "key": "detected", "text": "Alert raised", "clock": "18:42" },
  { "at": "2026-12-19T18:44:05+05:30", "key": "signs-turned", "text": "Signs send cars to the multi-level car park", "clock": "18:44" },
  { "at": "2026-12-19T18:46:05+05:30", "key": "security-at-gate", "text": "Security is at Entry 2", "clock": "18:46" },
  { "at": "2026-12-19T18:50:05+05:30", "key": "barrier-working", "text": "The barrier at Entry 2 works again", "clock": "18:50" },
  { "at": "2026-12-19T18:58:05+05:30", "key": "closed", "text": "Ticket closed", "clock": "18:58" }
 ],
 "rule": {
  "id": "parking-road-spill",
  "name": "Parking queue reaches the road",
  "module": "ML & AI Central",
  "logic": "Raise an alert when 25 or more cars wait at Entry 2. The entry lane holds 24; the rest stand on Whitefield Main Road.",
  "threshold": 25,
  "unit": "cars",
  "value": 25.5
 },
 "loop": [
  {
   "key": "what",
   "title": "What went wrong",
   "modules": ["Konnekt", "ML & AI Central"],
   "text": "25 cars are waiting at Entry 2, and the last one stands on Whitefield Main Road."
  },
  { "key": "when", "title": "When it went wrong", "modules": ["Datalake"], "text": "Started 18:29, detected 18:42, closed 18:58 on Saturday 19 Dec." },
  {
   "key": "how",
   "title": "How it went wrong",
   "modules": ["Datalake", "ML & AI Central"],
   "text": "The barrier stopped responding at 18:29, so cars are let in by hand: 5 a minute while 7 arrive. The 360 Info Solutions feed shows B2 96% full and 143 free bays in the multi-level car park. The sign was not updated: it still says \"B2: bays free\"."
  },
  {
   "key": "tackle",
   "title": "How we tackle it",
   "modules": ["BPM"],
   "text": "Dispatch the parking supervisor, turn the signs to the multi-level car park, alert security at the gate, reset the barrier, then return the signs to normal. 5 of 5 steps done."
  },
  {
   "key": "prevent",
   "title": "How we prevent it",
   "modules": ["Agentic (S!a)"],
   "text": "This also happened on 3 earlier Saturdays, starting between 18:24 and 18:36. In common: Entry 2; the barrier at Entry 2 was not responding; cars parked in B2 95% above the same hour on other days. On Saturdays from 18:00: put extra parking marshals at Entry 2 and send cars to the multi-level car park before B2 fills."
  }
 ],
 "prevent": {
  "found": true,
  "text": "This also happened on 3 earlier Saturdays, starting between 18:24 and 18:36. In common: Entry 2; the barrier at Entry 2 was not responding; cars parked in B2 95% above the same hour on other days.",
  "module": "Agentic (S!a)",
  "rule": "prevent-min-occurrences",
  "needed": 3,
  "computedAt": "2026-12-19T18:58:05+05:30",
  "searched": { "from": "2026-11-27T16:40:00+05:30", "to": "2026-12-19T18:58:05+05:30", "days": 22 },
  "count": 4,
  "occurrences": [
   {
    "id": "INC-A0002",
    "at": "2026-11-28T18:24:00+05:30",
    "detectedAt": "2026-11-28T18:37:00+05:30",
    "closedAt": "2026-11-28T18:53:00+05:30",
    "weekday": "Saturday",
    "place": "Entry 2",
    "current": false,
    "link": "/api/incidents/INC-A0002"
   },
   {
    "id": "INC-A0006",
    "at": "2026-12-05T18:36:00+05:30",
    "detectedAt": "2026-12-05T18:49:00+05:30",
    "closedAt": "2026-12-05T19:05:00+05:30",
    "weekday": "Saturday",
    "place": "Entry 2",
    "current": false,
    "link": "/api/incidents/INC-A0006"
   },
   {
    "id": "INC-0001",
    "at": "2026-12-12T18:31:00+05:30",
    "detectedAt": "2026-12-12T18:44:00+05:30",
    "closedAt": "2026-12-12T19:00:00+05:30",
    "weekday": "Saturday",
    "place": "Entry 2",
    "current": false,
    "link": "/api/incidents/INC-0001"
   },
   {
    "id": "INC-0009",
    "at": "2026-12-19T18:29:00+05:30",
    "detectedAt": "2026-12-19T18:42:05+05:30",
    "closedAt": "2026-12-19T18:58:05+05:30",
    "weekday": "Saturday",
    "place": "Entry 2",
    "current": true,
    "link": "/api/incidents/INC-0009"
   }
  ],
  "simulated": true,
  "commonFactors": [
   {
    "key": "weekday",
    "label": "Day of the week",
    "value": "Saturday",
    "matches": 4,
    "of": 4,
    "evidence": [
     { "incidentId": "INC-A0002", "label": "Saturday 28 Nov", "value": "Saturday" },
     { "incidentId": "INC-A0006", "label": "Saturday 5 Dec", "value": "Saturday" },
     { "incidentId": "INC-0001", "label": "Saturday 12 Dec", "value": "Saturday" },
     { "incidentId": "INC-0009", "label": "Saturday 19 Dec", "value": "Saturday" }
    ]
   },
   {
    "key": "time",
    "label": "Time of day",
    "value": "18:24 to 18:36",
    "matches": 4,
    "of": 4,
    "evidence": [
     { "incidentId": "INC-A0002", "label": "Began on Saturday 28 Nov", "value": "18:24" },
     { "incidentId": "INC-A0006", "label": "Began on Saturday 5 Dec", "value": "18:36" },
     { "incidentId": "INC-0001", "label": "Began on Saturday 12 Dec", "value": "18:31" },
     { "incidentId": "INC-0009", "label": "Began on Saturday 19 Dec", "value": "18:29" }
    ]
   },
   {
    "key": "place",
    "label": "Place",
    "value": "Entry 2",
    "id": "GATE-P-BASE",
    "matches": 4,
    "of": 4,
    "evidence": [
     { "incidentId": "INC-A0002", "label": "Saturday 28 Nov", "value": "Entry 2", "id": "GATE-P-BASE" },
     { "incidentId": "INC-A0006", "label": "Saturday 5 Dec", "value": "Entry 2", "id": "GATE-P-BASE" },
     { "incidentId": "INC-0001", "label": "Saturday 12 Dec", "value": "Entry 2", "id": "GATE-P-BASE" },
     { "incidentId": "INC-0009", "label": "Saturday 19 Dec", "value": "Entry 2", "id": "GATE-P-BASE" }
    ]
   },
   {
    "key": "cause",
    "label": "Cause",
    "value": "The barrier at Entry 2 was not responding",
    "id": "BAR-P-BASE",
    "matches": 4,
    "of": 4,
    "evidence": [
     { "incidentId": "INC-A0002", "label": "Saturday 28 Nov", "value": "The barrier at Entry 2 was not responding", "id": "BAR-P-BASE" },
     { "incidentId": "INC-A0006", "label": "Saturday 5 Dec", "value": "The barrier at Entry 2 was not responding", "id": "BAR-P-BASE" },
     { "incidentId": "INC-0001", "label": "Saturday 12 Dec", "value": "The barrier at Entry 2 was not responding", "id": "BAR-P-BASE" },
     { "incidentId": "INC-0009", "label": "Saturday 19 Dec", "value": "The barrier at Entry 2 was not responding", "id": "BAR-P-BASE" }
    ]
   },
   {
    "key": "load",
    "label": "Cars parked in B2",
    "value": "95% above the same hour on other days",
    "id": "PK-B2",
    "matches": 4,
    "of": 4,
    "evidence": [
     { "incidentId": "INC-A0002", "label": "Cars parked in B2, Saturday 28 Nov", "value": 424, "usual": 220, "unit": "cars", "id": "PK-B2", "channel": "carsUsed" },
     { "incidentId": "INC-A0006", "label": "Cars parked in B2, Saturday 5 Dec", "value": 430, "usual": 220, "unit": "cars", "id": "PK-B2", "channel": "carsUsed" },
     { "incidentId": "INC-0001", "label": "Cars parked in B2, Saturday 12 Dec", "value": 428, "usual": 220, "unit": "cars", "id": "PK-B2", "channel": "carsUsed" },
     { "incidentId": "INC-0009", "label": "Cars parked in B2, Saturday 19 Dec", "value": 431, "usual": 220, "unit": "cars", "id": "PK-B2", "channel": "carsUsed" }
    ]
   }
  ],
  "advice": {
   "action": "On Saturdays from 18:00: put extra parking marshals at Entry 2 and send cars to the multi-level car park before B2 fills.",
   "role": "parking-supervisor",
   "effect": "Estimate: Entry 2 would get about 1.4 cars a minute instead of 7. An attendant can let in 5 a minute by hand, so even a barrier fault would not build a queue. The past queues peaked at 29 cars on average.",
   "effectIsEstimate": true,
   "basedOn": ["INC-A0002", "INC-A0006", "INC-0001", "INC-0009"],
   "needsApproval": true,
   "module": "Agentic (S!a)"
  }
 },
 "comparison": {
  "label": "Illustrative. Today's times are not measured at Nexus",
  "illustrative": true,
  "rows": [
   {
    "question": "What went wrong?",
    "today": { "text": "Found by rounds or complaints", "minutes": 20 },
    "withSiap": { "text": "Detected automatically by AI video, sensors and system alarms", "minutes": 13.1 }
   },
   {
    "question": "When did it go wrong?",
    "today": { "text": "Pieced together from memory and registers", "minutes": null },
    "withSiap": { "text": "Exact timeline from the S!aP Datalake", "minutes": null }
   },
   {
    "question": "How did it go wrong?",
    "today": { "text": "NVR-by-NVR playback and phone calls", "minutes": 15 },
    "withSiap": { "text": "Cross-system chain of events on one screen, with the alert", "minutes": 0 }
   },
   {
    "question": "How do we tackle it?",
    "today": { "text": "Depends on who is on shift", "minutes": 30 },
    "withSiap": { "text": "Digital SOP, dispatch, SLA tracking and closure", "minutes": 16 }
   },
   {
    "question": "How do we prevent it?",
    "today": { "text": "Rarely recorded", "minutes": null },
    "withSiap": { "text": "S!a found a repeat pattern and advises", "minutes": null }
   }
  ],
  "totalMinutes": { "today": 65, "withSiap": 29.1 },
  "simulated": true
 }
}
```

### Boom barriers

New asset type `barrier`: `BAR-P-DECK` (Entry 1), `BAR-P-BASE` (Entry 2), `BAR-P-TW` (Entry 3). `meta: { gate: string; entry: string; assumed: true }`.

```ts
interface BarrierReading { status: 'working'|'fault'; liftedByHand: boolean }                       // BAR-P-*
interface VehicleGateReading /* v2 */ { passPerMin: number /* let in per minute, from ANPR */; onRoad: number /* cars standing on the main road */ }
interface Parking /* v2 */ { barriers: ({ id: string; label: string; gateId: string; entry: string; since: string | null } & BarrierReading)[]
  zones: { usedPct: number; full: boolean }[] }       // added to each zone
type EventType /* v2 */ = 'queue-spill'
```

`GET /api/assets/BAR-P-BASE`, 200:

```json
{
 "asset": {
  "id": "BAR-P-BASE",
  "type": "barrier",
  "level": "LG",
  "at": [-79.52, -0.03],
  "h": -5.4,
  "label": "Boom barrier Entry 2",
  "zone": "PARKING",
  "meta": { "gate": "GATE-P-BASE", "entry": "Entry 2", "assumed": true }
 },
 "readings": { "status": "working", "liftedByHand": false },
 "channels": []
}
```

### GET /api/incidents?archived=true

Closed incidents from before the recorded week, as full `Incident` objects with `archived: true`, `ticketId: null` and ids such as `INC-A0002`. Filter with `category`. `GET /api/incidents/:id` also finds them, so every `prevent.occurrences[].link` works. They are not in the snapshot.

### GET /api/history/summary?id=&channel=&from=&to=

Hourly history over about three weeks (the 15-minute store holds one week at the start). `points` are `[end of hour, average, highest]`; for sum channels both numbers are the hour's total. New history channel: `carsIn` (`mall` and `GATE-P-*`, sum).

```ts
interface HistorySummary { id: string; channel: string; unit: string; kind: 'reading'|'sumHour'; from: string; to: string; stepMin: 60; points: [epochMs: number, value: number, highest: number][] }
```

`GET /api/history/summary?id=PK-B2&channel=carsUsed&from=2026-11-28T17:00&to=2026-11-28T20:00`, 200:

```json
{
 "id": "PK-B2",
 "channel": "carsUsed",
 "unit": "cars",
 "kind": "reading",
 "from": "2026-11-28T17:00:00+05:30",
 "to": "2026-11-28T20:00:00+05:30",
 "stepMin": 60,
 "points": [[1795869000000, 396, 432], [1795872600000, 423.5, 432], [1795876200000, 334.25, 366]]
}
```

`GET /api/meta` now also returns `modules: { id: Module; does: string }[]` and `history.summaryFrom`.

## 2. Recorder capacity and search by clothing

> `GET /api/cameras/nvrs` (channels used and spare, recording health) and `GET /api/cameras/search` (sightings by clothing across all 9 recorders).

### GET /api/cameras/nvrs

The totals are the client's numbers: 517 of 576 channels used, 59 spare. The split per recorder is assumed. The live `NvrReading` also has `channels` and `spare` now.

```ts
interface NvrCapacity { totals: { nvrs: 9; channels: 576; used: 517; spare: 59; usedPct: 90; camerasOk: number }
  nvrs: { id: string; name: string; channels: 64; used: number; spare: number; usedPct: number
    health: 'ok'|'attention' /* a camera on it is down now */; camerasOk: number; camerasDown: string[]
    recording: { status: 'recording'; lostMinutes24h: number /* camera minutes */; recordedPct24h: number; keepsDays: 30 /* assumed */ } }[]
  splitAssumed: true; simulated: true }
```

`GET /api/cameras/nvrs`, 200:

```json
{
 "totals": { "nvrs": 9, "channels": 576, "used": 517, "spare": 59, "usedPct": 90, "camerasOk": 517 },
 "nvrs": [
  {
   "id": "NVR-1",
   "name": "Lower ground mall",
   "channels": 64,
   "used": 58,
   "spare": 6,
   "usedPct": 91,
   "health": "ok",
   "camerasOk": 58,
   "camerasDown": [],
   "recording": { "status": "recording", "lostMinutes24h": 0, "recordedPct24h": 100, "keepsDays": 30 }
  },
  {
   "id": "NVR-2",
   "name": "Upper ground mall and entrances",
   "channels": 64,
   "used": 64,
   "spare": 0,
   "usedPct": 100,
   "health": "ok",
   "camerasOk": 64,
   "camerasDown": [],
   "recording": { "status": "recording", "lostMinutes24h": 0, "recordedPct24h": 100, "keepsDays": 30 }
  }
 ],
 "splitAssumed": true,
 "simulated": true
}
```

### GET /api/cameras/search?upper=&lower=&bag=&hat=&level=&from=&to=&limit=

Searches by clothing. **No faces, no names, no identities**: show `note` beside the results. Send at least one of `upper`, `lower`, `bag`, `hat`. The default window is the last 2 hours, at most 24. `limit` is the number of walks, 1 to 20, default 5.

```ts
interface AttributeSearch { query: Record<string, string>; from: string; to: string; searched: { cameras: 517; nvrs: 9 }
  total: number                 // walks that fit
  sightings: Sighting[]         // the walk with most sightings, in time order: draw this as the path
  walks: { id: string; from: string; to: string; minutes: number; levels: LevelId[]; nvrs: string[]; confidence: number; sightings: Sighting[] }[]
  note: string; module: Module; simulated: true }
interface Sighting { id: string; cameraId: string; nvr: string; at: string; level: LevelId; position: P; h: number; zone: string; label: string
  attributes: { upper: string; lower: string; bag: string; hat: string }; confidence: number; simulated: true }
```

- Sightings of a walk follow each other in time and place: two in a row are always neighbouring cameras, or joined by a lift.
- `position` is the camera's place, not the person's. On a level change draw a vertical line.
- No match gives `total: 0` and empty lists, not an error.

`GET /api/cameras/search/options` returns the allowed values and an `example` that has results right now. Use it to pre-fill the form.

`GET /api/cameras/search/options`, 200:

```json
{
 "attributes": {
  "upper": ["black", "white", "blue", "red", "green", "yellow", "grey", "pink", "orange", "purple"],
  "lower": ["blue", "black", "grey", "brown", "white", "green"],
  "bag": ["none", "handbag", "backpack", "shopping-bag", "trolley"],
  "hat": ["none", "cap", "sun-hat"]
 },
 "example": { "upper": "pink", "lower": "brown", "bag": "trolley", "hat": "cap" },
 "note": "Simulated sightings, matched by clothing only. No faces, no names and no identities are stored or compared."
}
```
`GET /api/cameras/search?upper=pink&lower=brown&bag=trolley&hat=cap`, 200:

```json
{
 "query": { "upper": "pink", "lower": "brown", "bag": "trolley", "hat": "cap" },
 "from": "2026-12-19T17:00:00+05:30",
 "to": "2026-12-19T19:00:00+05:30",
 "searched": { "cameras": 517, "nvrs": 9 },
 "total": 1,
 "sightings": [
  {
   "id": "SG-20261219-0-1",
   "cameraId": "CAM-121",
   "nvr": "NVR-2",
   "at": "2026-12-19T17:40:35+05:30",
   "level": "UG",
   "position": [-1.52, -31.79],
   "h": 3.2,
   "zone": "UG-C",
   "label": "Passage 121",
   "attributes": { "upper": "pink", "lower": "brown", "bag": "trolley", "hat": "cap" },
   "confidence": 0.75,
   "simulated": true
  },
  {
   "id": "SG-20261219-0-2",
   "cameraId": "CAM-059",
   "nvr": "NVR-2",
   "at": "2026-12-19T17:44:53+05:30",
   "level": "UG",
   "position": [-7.52, -37.79],
   "h": 3.2,
   "zone": "UG-C",
   "label": "Entrance 059",
   "attributes": { "upper": "pink", "lower": "brown", "bag": "trolley", "hat": "cap" },
   "confidence": 0.86,
   "simulated": true
  }
 ],
 "walks": [
  {
   "id": "W1",
   "from": "2026-12-19T17:40:35+05:30",
   "to": "2026-12-19T17:50:40+05:30",
   "minutes": 10.1,
   "levels": ["UG"],
   "nvrs": ["NVR-2"],
   "confidence": 0.83,
   "sightings": [
    {
     "id": "SG-20261219-0-1",
     "cameraId": "CAM-121",
     "nvr": "NVR-2",
     "at": "2026-12-19T17:40:35+05:30",
     "level": "UG",
     "position": [-1.52, -31.79],
     "h": 3.2,
     "zone": "UG-C",
     "label": "Passage 121",
     "attributes": { "upper": "pink", "lower": "brown", "bag": "trolley", "hat": "cap" },
     "confidence": 0.75,
     "simulated": true
    },
    {
     "id": "SG-20261219-0-2",
     "cameraId": "CAM-059",
     "nvr": "NVR-2",
     "at": "2026-12-19T17:44:53+05:30",
     "level": "UG",
     "position": [-7.52, -37.79],
     "h": 3.2,
     "zone": "UG-C",
     "label": "Entrance 059",
     "attributes": { "upper": "pink", "lower": "brown", "bag": "trolley", "hat": "cap" },
     "confidence": 0.86,
     "simulated": true
    }
   ]
  }
 ],
 "note": "Simulated sightings, matched by clothing only. No faces, no names and no identities are stored or compared.",
 "module": "ML & AI Central",
 "simulated": true
}
```

## 3. Rules (Glass Box)

> `GET /api/rules`, `PUT /api/rules/:id`, `POST /api/rules/reset`: every threshold in plain language, who changed it, and changes that act at once.

```ts
interface Rule { id: string; name: string; category: string; module: Module; owner: StaffRole   // the role that may change it; 'mall-manager' may change all
  scenarioId: ScenarioId | null     // the incident it raises
  logic: string                     // plain sentence with the current threshold in it
  threshold: number; unit: string; default: number; min: number; max: number; step: number; isDefault: boolean
  lastChanged: RuleChange | null; changes: RuleChange[] /* newest first */; assumed: true }
interface RuleChange { at: string; role: StaffRole; from: number; to: number; note: string | null }
```

"Why did this fire?": open `incident.rule.id` here. `incident.rule` keeps the threshold and the measured value from the moment of detection, even when the rule was changed later.

### GET /api/rules?category=&scenarioId=

`{ rules: Rule[]; note: string }`. `GET /api/rules/:id` returns `{ rule: Rule }`.

`GET /api/rules?category=parking`, 200:

```json
{
 "rules": [
  {
   "id": "parking-road-spill",
   "name": "Parking queue reaches the road",
   "category": "parking",
   "module": "ML & AI Central",
   "owner": "parking-supervisor",
   "scenarioId": "parking-queue",
   "logic": "Raise an alert when 25 or more cars wait at Entry 2. The entry lane holds 24; the rest stand on Whitefield Main Road.",
   "threshold": 25,
   "unit": "cars",
   "default": 25,
   "min": 5,
   "max": 60,
   "step": 1,
   "isDefault": true,
   "lastChanged": null,
   "changes": [],
   "assumed": true
  },
  {
   "id": "parking-queue-start",
   "name": "Parking queue begins",
   "category": "parking",
   "module": "ML & AI Central",
   "owner": "parking-supervisor",
   "scenarioId": "parking-queue",
   "logic": "Write \"queue begins\" on the timeline when 3 or more cars wait at Entry 2. No alert yet.",
   "threshold": 3,
   "unit": "cars",
   "default": 3,
   "min": 1,
   "max": 20,
   "step": 1,
   "isDefault": true,
   "lastChanged": null,
   "changes": [],
   "assumed": true
  }
 ],
 "note": "Every threshold the simulation acts on. The defaults are assumed and to be agreed with Nexus."
}
```

The rules and their defaults (all assumed):

| Id | Default | Range | Changes |
|---|---|---|---|
| `parking-road-spill` | 25 cars | 5 to 60 | when the parking queue alert fires |
| `parking-queue-start` | 3 cars | 1 to 20 | the "queue begins" beat |
| `parking-level-full` | 96% | 70 to 100 | when cars are sent to another level |
| `crowd-lane-forecast` | 40 people | 10 to 150 | the security queue forecast alert |
| `crowd-zone-density` | 95% | 50 to 150 | crowding events |
| `security-unattended-object` | 120 s | 30 to 600 | the bag alert |
| `safety-person-down` | 10 s | 5 to 120 | the fall alert |
| `security-restricted-area` | 10 s | 5 to 120 | the intrusion alert |
| `security-camera-view` | 30 s | 10 to 300 | the blocked camera alert |
| `comfort-temperature` | 26 °C | 24.5 to 30 | the food court alert, "warm" in reports |
| `comfort-co2` | 1100 ppm | 700 to 2000 | what S!a calls stale air |
| `washroom-odour` | 60 | 30 to 90 | the washroom alert and status |
| `washroom-visits` | 180 visits | 50 to 400 | how often washrooms are cleaned |
| `energy-chiller-excess` | 12% | 4 to 40 | the chiller alert |
| `tenant-footage-window` | 4 hours | 1 to 24 | the longest footage request |
| `tenant-share-hours` | 72 hours | 1 to 168 | when a new footage link expires |
| `tenant-validation-spend` | ₹500 | 0 to 10000 | the bill needed for parking validation |
| `rounds-grace` | 10 min | 1 to 60 | when a late checkpoint raises an alert |
| `prevent-min-occurrences` | 3 | 2 to 10 | when S!a calls it a pattern |

### PUT /api/rules/:id

Body `{ threshold: number; role: StaffRole; note?: string }`. Returns `{ rule: Rule }`. The next simulation step uses the new value, also for incidents that are still developing. 400 outside the range or step, 403 for another role than the owner or the mall manager, 409 when nothing changes.

`PUT /api/rules/parking-road-spill` with `{"threshold":15,"role":"parking-supervisor","note":"Try an earlier alert"}`, 200:

```json
{
 "rule": {
  "id": "parking-road-spill",
  "name": "Parking queue reaches the road",
  "category": "parking",
  "module": "ML & AI Central",
  "owner": "parking-supervisor",
  "scenarioId": "parking-queue",
  "logic": "Raise an alert when 15 or more cars wait at Entry 2. The entry lane holds 24; the rest stand on Whitefield Main Road.",
  "threshold": 15,
  "unit": "cars",
  "default": 25,
  "min": 5,
  "max": 60,
  "step": 1,
  "isDefault": false,
  "lastChanged": { "at": "2026-12-19T19:00:00+05:30", "role": "parking-supervisor", "from": 25, "to": 15, "note": "Try an earlier alert" },
  "changes": [{ "at": "2026-12-19T19:00:00+05:30", "role": "parking-supervisor", "from": 25, "to": 15, "note": "Try an earlier alert" }],
  "assumed": true
 }
}
```

### POST /api/rules/reset

Body `{ role: StaffRole; id?: string }`. Without `id` all rules go back to their defaults (mall manager only). Returns `{ rules: Rule[] }` with the rules it looked at. `POST /api/sim/reset` also restores the defaults.


## 4. Staff tasks and digital rounds

> `GET /api/staff/tasks?role=` (the phone list for mall and 360 Info Solutions staff) and `/api/rounds` (routes, checkpoints, checklists, missed-checkpoint alerts).

Roles now carry a team: `GET /api/meta` returns `roles: { id; name; staff; team: 'Nexus'|'360 Info Solutions'|null }[]`. New role: `parking-marshal`.

### GET /api/staff

`{ staff: { role: StaffRole; name: string; team: string; openTasks: number; overdue: number; doneToday: number }[] }`

### GET /api/staff/tasks?role=

`role` is required. `mall-manager` gets everybody's tasks. Overdue first, then by priority and due time.

```ts
interface StaffTasks { role: StaffRole; name: string; team: string; total: number; tasks: StaffTask[] }
interface StaffTask { id: string; type: 'incident-step'|'ticket'|'round'; role: StaffRole; title: string; about: string
  priority: 'P1'|'P2'|'P3'; status: 'open'|'in-progress'; since: string; dueAt: string; overdue: boolean; location: Place
  incidentId?: string; stepId?: string; ticketId?: string; roundId?: string; checkpointId?: string; assignee?: string
  procedure?: { id: string; title: string; role: StaffRole; status: Step['status'] }[]    // the whole SOP, for incident steps
  auto?: boolean                                                                          // rounds: simulated staff are walking it
  actions: { label: string; method: 'POST'; path: string; body: object }[] }              // ready to send: one button each
```

`actions[].body` carries the task's own role. Add `note` if the person typed one. A round without actions is yours already: open it and check in.

`GET /api/staff/tasks?role=cctv-operator`, 200:

```json
{
 "role": "cctv-operator",
 "name": "CCTV operator",
 "team": "Nexus",
 "total": 1,
 "tasks": [
  {
   "id": "INC-0010/S1",
   "type": "incident-step",
   "role": "cctv-operator",
   "title": "Check the live view and replay who left the bag",
   "about": "Unattended bag at the south entrance",
   "priority": "P1",
   "status": "open",
   "since": "2026-12-19T19:02:00+05:30",
   "dueAt": "2026-12-19T19:32:00+05:30",
   "location": { "level": "UG", "at": [-1.52, -33.29], "h": 0, "label": "South entrance", "zone": "UG-C", "unitId": null, "areaId": "UG-LOB-S", "assetId": "GATE-S" },
   "incidentId": "INC-0010",
   "stepId": "S1",
   "procedure": [
    { "id": "S1", "title": "Check the live view and replay who left the bag", "role": "cctv-operator", "status": "pending" },
    { "id": "S2", "title": "Approve a 10 m cordon and divert visitors to the other entrances", "role": "security-lead", "status": "pending" }
   ],
   "actions": [{ "label": "Done", "method": "POST", "path": "/api/incidents/INC-0010/actions", "body": { "action": "complete", "role": "cctv-operator", "stepId": "S1" } }],
   "overdue": false
  }
 ]
}
```

### GET /api/rounds/routes

The routes, their start times and checkpoints. Draw the route through `checkpoints` in order (straight lines; it is not a walking path).

```ts
interface Route { id: string; name: string; role: StaffRole; team: string; supervisor: StaffRole; starts: string[] /* 'HH:MM' */; nextAt: string; minutesPerCheckpoint: number
  checkpoints: (Spot & { id: string; checks: { key: string; text: string }[] })[]; assumed: true }
interface Spot { assetId: string; label: string; level: LevelId; at: P; h: number }
```

`GET /api/rounds/routes`, 200 (shortened):

```json
{
 "id": "technical-plant",
 "name": "Technical round: cooling plant",
 "role": "hvac-technician",
 "team": "Nexus",
 "supervisor": "facility-manager",
 "starts": ["09:00", "13:00"],
 "nextAt": "2026-12-20T09:00:00+05:30",
 "minutesPerCheckpoint": 8,
 "checkpoints": [
  {
   "id": "C1",
   "assetId": "CH-1",
   "label": "Chiller 1",
   "level": "LG",
   "at": [55.48, -12.03],
   "h": -5.4,
   "checks": [{ "key": "noise", "text": "No unusual noise or vibration" }, { "key": "pressure", "text": "Pressures are in the green range" }]
  },
  {
   "id": "C2",
   "assetId": "CH-2",
   "label": "Chiller 2",
   "level": "LG",
   "at": [14.98, 41.97],
   "h": -5.4,
   "checks": [{ "key": "noise", "text": "No unusual noise or vibration" }, { "key": "pressure", "text": "Pressures are in the green range" }]
  }
 ],
 "assumed": true
}
```

### GET /api/rounds?status=&role=&routeId=

`{ rounds: Round[] }`, newest first, about 8 days. `GET /api/rounds/:id` returns `{ round: Round }`.
The stream also carries them: `rounds: Round[]` in the snapshot (running, or ended in the last 12 hours) and `rounds?: Round[]` in deltas (full objects, replace by id).

```ts
interface Round { id: string; routeId: string; name: string; role: StaffRole; team: string; status: 'in-progress'|'completed'|'incomplete'
  auto: boolean                  // simulated staff walk it; false once a person took over
  startedAt: string; dueAt: string; endedAt: string | null; done: number; missed: number; late: number; of: number; checkpoints: Checkpoint[]; simulated: true }
interface Checkpoint extends Spot { id: string; dueAt: string; status: 'pending'|'done'|'missed'|'late' /* done after the alert */
  doneAt: string | null; doneBy: StaffRole | null; auto: boolean; photo: boolean; note: string | null
  ticketId: string | null        // the missed-checkpoint alert
  checks: { key: string; text: string; ok: boolean | null }[] }
```

- Scheduled rounds start by themselves and simulated staff walk them. Now and then they miss a checkpoint, so the alert can be seen.
- A checkpoint later than the grace time (rule `rounds-grace`) becomes `missed` and creates a ticket of the new kind `round` (ids `TKT-R0001`) for the route's supervisor. Checking in late closes it.
- A round that is not finished an hour after its last checkpoint was due ends as `incomplete`.

### POST /api/rounds, POST /api/rounds/:id/take

- `POST /api/rounds` with `{ routeId: string; role: StaffRole }` starts an extra round for a person: 201. 409 when the route is being walked.
- `POST /api/rounds/:id/take` with `{ role: StaffRole }` takes a running round over from the simulated staff.

Both return `{ round: Round }`. Only the route's role or the mall manager may do it (403).

### POST /api/rounds/:id/checkpoints/:checkpointId

Body `{ role: StaffRole; checks: { key: string; ok: boolean }[]; photo?: boolean; note?: string }`. Every check of the checkpoint must be answered once. Any order of checkpoints is fine. Returns `{ round: Round }`.
A check with `ok: false` creates a maintenance ticket for the right trade. `photo` only records that one was taken: no picture is stored.

`POST /api/rounds/RND-0131/checkpoints/C1` with `{"role":"hvac-technician","checks":[{"key":"noise","ok":true},{"key":"pressure","ok":false}],"photo":true,"note":"Pressure a little high"}`, 200:

```json
{
 "round": {
  "id": "RND-0131",
  "routeId": "technical-plant",
  "name": "Technical round: cooling plant",
  "role": "hvac-technician",
  "team": "Nexus",
  "status": "in-progress",
  "auto": false,
  "startedAt": "2026-12-19T19:02:00+05:30",
  "dueAt": "2026-12-19T19:42:00+05:30",
  "endedAt": null,
  "done": 1,
  "missed": 0,
  "late": 0,
  "of": 5,
  "checkpoints": [
   {
    "id": "C1",
    "assetId": "CH-1",
    "label": "Chiller 1",
    "level": "LG",
    "at": [55.48],
    "h": -5.4,
    "dueAt": "2026-12-19T19:10:00+05:30",
    "status": "done",
    "doneAt": "2026-12-19T19:02:00+05:30",
    "doneBy": "hvac-technician",
    "auto": false,
    "photo": true,
    "note": "Pressure a little high",
    "ticketId": null,
    "checks": [{ "key": "noise", "text": "No unusual noise or vibration", "ok": true }]
   }
  ],
  "simulated": true
 }
}
```

## 5. Tenant insights, parking validation and comfort evidence

> `GET /api/tenant/:unitId/insights`, `/api/tenant/:unitId/validations`, and the air handler data on every comfort ticket.

### GET /api/tenant/:unitId/insights?from=&to=

Default: the last 7 days. The window must lie inside the 15-minute history and last at least an hour. Units that are not trading answer 409. There are no sales figures in here, by design.

```ts
interface TenantInsights { unitId: string; name: string; category: Category; from: string; to: string; zone: string; frontageM: number
  totals: { passersBy: number; visitors: number; captureRatePct: number | null; dwellMin: number }
  now: { visitorsLast15Min: number; inStore: number }
  previous: null | { passersBy: number; visitors: number; captureRatePct: number | null }    // same length before; null when it is not stored
  peers: null | { stores: number; captureRatePct: number; basis: string }                    // null with fewer than 3 similar stores
  byDay: { date: string; weekday: string; passersBy: number; visitors: number; captureRatePct: number | null; partial: boolean }[]
  byHour: { hour: number /* 10-21 */; passersBy: number; visitors: number; captureRatePct: number | null }[]   // average per hour of that clock hour
  busiestHour: number; quietestHour: number; advice: string; modelled: true; simulated: true; module: Module }
```

`captureRatePct` is visitors divided by passers-by. All figures are modelled from the head count of the zone.

`GET /api/tenant/UG-012/insights`, 200:

```json
{
 "insights": {
  "unitId": "UG-012",
  "name": "Toscano",
  "category": "food",
  "from": "2026-12-12T19:02:00+05:30",
  "to": "2026-12-19T19:02:00+05:30",
  "zone": "UG-W",
  "frontageM": 6.3,
  "totals": { "passersBy": 15295, "visitors": 2068, "captureRatePct": 13.5, "dwellMin": 35 },
  "now": { "visitorsLast15Min": 14, "inStore": 33 },
  "previous": null,
  "peers": { "stores": 33, "captureRatePct": 16.2, "basis": "Average of the same category over the last day of this window" },
  "byDay": [
   { "date": "2026-12-12", "weekday": "Saturday", "passersBy": 787, "visitors": 140, "captureRatePct": 17.8, "partial": true },
   { "date": "2026-12-13", "weekday": "Sunday", "passersBy": 2830, "visitors": 385, "captureRatePct": 13.6, "partial": false },
   { "date": "2026-12-14", "weekday": "Monday", "passersBy": 1864, "visitors": 256, "captureRatePct": 13.7, "partial": false }
  ],
  "byHour": [
   { "hour": 10, "passersBy": 35, "visitors": 3, "captureRatePct": 7.7 },
   { "hour": 11, "passersBy": 93, "visitors": 9, "captureRatePct": 9.2 },
   { "hour": 12, "passersBy": 145, "visitors": 20, "captureRatePct": 13.9 }
  ],
  "busiestHour": 19,
  "quietestHour": 10,
  "advice": "Staff the 19:00 hour first: about 48 people an hour come in. 10:00 is the quietest hour and suits deliveries or a promotion.",
  "modelled": true,
  "simulated": true,
  "module": "ML & AI Central"
 }
}
```

### GET and POST /api/tenant/:unitId/validations

Customer parking validation linked to a purchase.

- `GET` returns `{ total; today; billsToday; minimumBill; validations: Validation[] }`, newest first. A tenant sees only its own. `GET /api/tenant/:unitId` also has `validations`.
- `POST` takes `{ plate: string; billNo: string; amount: number }` and returns 201 `{ validation: Validation }`.
- 404 when the car is not parked now. 409 when the bill is too small (`details.needed`, rule `tenant-validation-spend`), the visit is already validated, the bill number was used, or the car parks free anyway.

```ts
interface Validation { id: string; unitId: string; plate: string; billNo: string; amount: number /* rupees */; benefit: { freeMinutes: number; assumed: true }
  validatedAt: string; enteredAt: string; freeUntil: string; zoneId: string; zoneName: string; simulated: true }
```

`GET /api/parking/find` and the ANPR reads now carry `validated: boolean`. For a demo take a plate with `dir: 'in'` and `kind: 'car'` from `/api/parking/anpr`.

`POST /api/tenant/UG-012/validations` with `{"plate":"KA 00 YP 9720","billNo":"UG012-4471","amount":1240}`, 201:

```json
{
 "validation": {
  "id": "PV-0001",
  "unitId": "UG-012",
  "plate": "KA 00 YP 9720",
  "billNo": "UG012-4471",
  "amount": 1240,
  "benefit": { "freeMinutes": 120, "assumed": true },
  "validatedAt": "2026-12-19T19:02:00+05:30",
  "enteredAt": "2026-12-19T19:01:55+05:30",
  "zoneId": "PK-B1",
  "zoneName": "Basement 1",
  "freeUntil": "2026-12-19T21:01:55+05:30",
  "simulated": true
 }
}
```

### Comfort tickets

A tenant ticket with category `hvac` now carries the data behind it. Show it on the ticket; every evidence row with `id` and `channel` can be charted.

```ts
interface Ticket /* v2 */ { kind: 'round' /* new value */; roundId?: string
  evidence?: Evidence[]          // hvac only: temperature, CO2, people, and command and position of each damper
  finding?: { cause: 'damper-stuck'|'too-warm'|'none'; text: string; zoneId: string; assetId: string /* the air handler */; incidentId: string | null } }
```

`POST /api/tenant/UG-012/tickets` with `{"category":"hvac","title":"The store is too warm"}`, 201 (shortened):

```json
{
 "id": "TKT-0012",
 "category": "hvac",
 "role": "hvac-technician",
 "evidence": [
  {
   "system": "Climate sensors",
   "label": "Temperature, Upper Ground west",
   "value": 24,
   "unit": "°C",
   "id": "UG-W",
   "channel": "tempC",
   "module": "Konnekt",
   "at": "2026-12-19T19:02:00+05:30",
   "phase": "detected"
  },
  {
   "system": "Climate sensors",
   "label": "CO2, Upper Ground west",
   "value": 1023,
   "unit": "ppm",
   "id": "UG-W",
   "channel": "co2",
   "module": "Konnekt",
   "at": "2026-12-19T19:02:00+05:30",
   "phase": "detected"
  },
  {
   "system": "People counting",
   "label": "People, Upper Ground west",
   "value": 413,
   "unit": "people",
   "id": "UG-W",
   "channel": "people",
   "module": "Konnekt",
   "at": "2026-12-19T19:02:00+05:30",
   "phase": "detected"
  },
  {
   "system": "BMS",
   "label": "AHU-UG-W-1 damper command",
   "value": 73,
   "unit": "%",
   "id": "AHU-UG-W-1",
   "channel": "commandPct",
   "module": "Konnekt",
   "at": "2026-12-19T19:02:00+05:30",
   "phase": "detected"
  },
  {
   "system": "BMS",
   "label": "AHU-UG-W-1 damper position",
   "value": 73,
   "unit": "%",
   "id": "AHU-UG-W-1",
   "channel": "damperPct",
   "module": "Konnekt",
   "at": "2026-12-19T19:02:00+05:30",
   "phase": "detected"
  }
 ],
 "finding": {
  "cause": "none",
  "text": "Upper Ground west is at 24 °C and its air handlers follow their command. The cause is probably inside the store.",
  "zoneId": "UG-W",
  "assetId": "AHU-UG-W-1",
  "incidentId": null
 }
}
```

## 6. Building services: new asset types

> fire panels, fan coil units, UPS, lighting circuits, water tanks and the sewage plant, with live state. All marked assumed; fire panels are monitor only.

They are ordinary assets: `/api/mall`, `/api/assets`, `/api/assets/:id`, the snapshot and the deltas. `meta.assumed` is true on all of them, because no equipment list exists yet.

```ts
type AssetType /* v2 */ = 'barrier'|'firePanel'|'fcu'|'ups'|'lightingCircuit'|'tank'|'stp'
// ids and meta
//   firePanel        FIRE-MAIN, FIRE-<level>   { monitorOnly: true; detectors: number; covers: string }
//   fcu              FCU-<zone>                { serves: zoneId }
//   ups              UPS-1 .. UPS-3            { ratedKva: number }
//   lightingCircuit  LGT-<zone>                { serves: zoneId }
//   tank             TANK-FIRE|DOM|FLUSH|CT    { sizeKl: number }
//   stp              STP-1                     { ratedKlh: number }

interface FirePanelReading { status: 'normal'|'fault' /* a detector does not answer */; alarm: false; detectorsOk: number; detectors: number; monitorOnly: true }
interface FcuReading { status: 'running'|'off'; fanPct: number; tempC: number }
interface UpsReading { status: 'online'; loadPct: number; batteryPct: number; runtimeMin: number }
interface LightingReading { status: 'on'|'dimmed'|'night'; levelPct: number; kw: number }
interface TankReading { status: 'ok'|'filling'|'low'; levelPct: number; volumeKl: number }
interface StpReading { status: 'running'|'idle'; flowKlh: number; treatedTodayKl: number }
```

- **Fire panels are monitor only.** The API has no request that resets, silences or tests one. Say so in the panel.
- The lighting circuits add up to `MTR-SYS-lighting`. Tanks and sewage follow washroom visits and cooling.
- History channels: `LGT-*` `kw` and `levelPct`, `TANK-*` `levelPct`, `UPS-*` `loadPct`, `STP-1` `flowKlh`.

`GET /api/assets/FIRE-MAIN`, 200:

```json
{
 "asset": {
  "id": "FIRE-MAIN",
  "type": "firePanel",
  "level": "LG",
  "at": [53.98, -12.03],
  "h": -4,
  "label": "Main fire panel",
  "zone": "LG-E",
  "meta": { "monitorOnly": true, "detectors": 60, "covers": "plant and basements", "assumed": true }
 },
 "readings": { "status": "normal", "alarm": false, "detectorsOk": 60, "detectors": 60, "monitorOnly": true },
 "channels": []
}
```
`GET /api/assets/LGT-TF-FC`, 200:

```json
{
 "asset": {
  "id": "LGT-TF-FC",
  "type": "lightingCircuit",
  "level": "TF",
  "at": [-12.02, 19.09],
  "h": 17.1,
  "label": "Lighting Food court",
  "zone": "TF-FC",
  "meta": { "serves": "TF-FC", "assumed": true }
 },
 "readings": { "status": "dimmed", "levelPct": 89, "kw": 4.3 },
 "channels": ["kw", "levelPct"]
}
```
`GET /api/assets/TANK-FLUSH`, 200:

```json
{
 "asset": {
  "id": "TANK-FLUSH",
  "type": "tank",
  "level": "LG",
  "at": [52.48, -13.53],
  "h": -5.4,
  "label": "Flushing water tank",
  "zone": "LG-E",
  "meta": { "sizeKl": 150, "assumed": true }
 },
 "readings": { "status": "ok", "levelPct": 61, "volumeKl": 92 },
 "channels": ["levelPct"]
}
```
`GET /api/assets/UPS-1`, 200:

```json
{
 "asset": {
  "id": "UPS-1",
  "type": "ups",
  "level": "LG",
  "at": [55.48, -10.53],
  "h": -5.4,
  "label": "UPS camera recorders",
  "zone": "LG-E",
  "meta": { "ratedKva": 20, "assumed": true }
 },
 "readings": { "status": "online", "loadPct": 55, "batteryPct": 100, "runtimeMin": 16 },
 "channels": ["loadPct"]
}
```
`GET /api/assets/STP-1`, 200:

```json
{
 "asset": {
  "id": "STP-1",
  "type": "stp",
  "level": "LG",
  "at": [52.48, -9.03],
  "h": -5.4,
  "label": "Sewage treatment plant",
  "zone": "LG-E",
  "meta": { "ratedKlh": 12, "assumed": true }
 },
 "readings": { "status": "running", "flowKlh": 14.2, "treatedTodayKl": 71 },
 "channels": ["flowKlh"]
}
```

## 7. KPIs, indicative impact, before and after, module tags

> `GET /api/kpis`, `GET /api/impact`; `comparison` and `module` on incidents (section 1); a new S!a question about repeat patterns.

### GET /api/kpis?from=&to=

Default: the last 7 days. The window must lie inside the 15-minute history and last at least an hour.

```ts
interface Kpis { from: string; to: string; previousFrom: string; days: number; kpis: Kpi[]; simulated: true; module: Module }
interface Kpi { key: 'footfall'|'parkingTurnover'|'energy'|'ticketSla'|'resolveMinutes'|'tenantSatisfaction'
  label: string; unit: string; value: number | null; previous: number | null /* same length before; null when not stored */; changePct: number | null
  better: 'up'|'down'            // which direction is good: colour the change with this
  method: string                 // show it as a tooltip
  byDay?: { date: string; value: number }[]                                  // footfall, parkingTurnover, energy: full days only
  perVisitorKwh?: number | null                                              // energy
  created?: number; closed?: number; late?: number                           // ticketSla
  incidents?: number                                                         // resolveMinutes
  parts?: { key: string; label: string; weight: number; value: number | null }[] }   // tenantSatisfaction
```

Tenant satisfaction is a **service index, not a survey**. Say so beside the number.

`GET /api/kpis`, 200:

```json
{
 "from": "2026-12-12T19:02:00+05:30",
 "to": "2026-12-19T19:02:00+05:30",
 "previousFrom": "2026-12-05T19:02:00+05:30",
 "days": 7,
 "kpis": [
  {
   "key": "footfall",
   "label": "Footfall",
   "unit": "people",
   "value": 211316,
   "previous": 205471,
   "changePct": 2.8,
   "better": "up",
   "method": "People counted at the four entrances.",
   "byDay": [
    { "date": "2026-12-13", "value": 40434 },
    { "date": "2026-12-14", "value": 24741 },
    { "date": "2026-12-15", "value": 25041 },
    { "date": "2026-12-16", "value": 25079 },
    { "date": "2026-12-17", "value": 25964 },
    { "date": "2026-12-18", "value": 28737 }
   ]
  },
  {
   "key": "parkingTurnover",
   "label": "Parking turnover",
   "unit": "cars per bay per day",
   "value": 2.2,
   "previous": 2.14,
   "changePct": 2.8,
   "better": "up",
   "method": "Cars let in, divided by 1385 bays and the days in the window.",
   "byDay": [
    { "date": "2026-12-13", "value": 2.93 },
    { "date": "2026-12-14", "value": 1.79 },
    { "date": "2026-12-15", "value": 1.82 },
    { "date": "2026-12-16", "value": 1.82 },
    { "date": "2026-12-17", "value": 1.88 },
    { "date": "2026-12-18", "value": 2.08 }
   ]
  },
  {
   "key": "energy",
   "label": "Energy, common services",
   "unit": "kWh",
   "value": 113521,
   "previous": 112460,
   "changePct": 0.9,
   "better": "down",
   "method": "Main incomer meter. Tenant supplies are not metered.",
   "byDay": [
    { "date": "2026-12-13", "value": 17177 },
    { "date": "2026-12-14", "value": 15695 },
    { "date": "2026-12-15", "value": 15727 },
    { "date": "2026-12-16", "value": 15781 },
    { "date": "2026-12-17", "value": 15791 },
    { "date": "2026-12-18", "value": 16085 }
   ],
   "perVisitorKwh": 0.54
  },
  {
   "key": "ticketSla",
   "label": "Tickets done in time",
   "unit": "%",
   "value": 100,
   "previous": null,
   "changePct": null,
   "better": "up",
   "method": "Closed tickets inside their target time. Open tickets count once they are late.",
   "created": 38,
   "closed": 35,
   "late": 0
  },
  {
   "key": "resolveMinutes",
   "label": "Time to solve an incident",
   "unit": "min",
   "value": 37,
   "previous": 43,
   "changePct": -13,
   "better": "down",
   "method": "Average from alert to closure.",
   "incidents": 8
  },
  {
   "key": "tenantSatisfaction",
   "label": "Tenant satisfaction",
   "unit": "index 0-100",
   "value": 100,
   "previous": null,
   "changePct": null,
   "better": "up",
   "method": "A service index, not a survey: weighted share of what was kept. Parts without data are left out.",
   "parts": [
    { "key": "comfort", "label": "Area temperatures under the limit", "weight": 30, "value": 100 },
    { "key": "washrooms", "label": "Washroom odour under the limit", "weight": 20, "value": 100 },
    { "key": "tickets", "label": "Tenant tickets done in time", "weight": 30, "value": null },
    { "key": "footage", "label": "Footage requests done in time", "weight": 20, "value": 100 }
   ]
  }
 ],
 "simulated": true,
 "module": "Viz & AstriVerse"
}
```

### GET /api/impact

The indicative ranges of the site visit report. Static. **Always show `label`, and never place these next to a simulated result as if one proved the other.**

```ts
interface Impact { label: string; measured: false; source: string; basis: string
  levers: { key: string; lever: string; lowPct: number; highPct: number; of: string; how: string; measuredBy: string }[] }
```

`GET /api/impact`, 200:

```json
{
 "label": "Indicative, to be confirmed in the baseline study",
 "measured": false,
 "source": "Astrikos site visit report, December 2026, section 8",
 "basis": "Based on typical results for connected building and video intelligence programmes.",
 "levers": [
  {
   "key": "energy",
   "lever": "Energy saving (HVAC and lighting)",
   "lowPct": 10,
   "highPct": 20,
   "of": "of HVAC and lighting energy",
   "how": "Occupancy-linked control, schedule optimisation and fault detection",
   "measuredBy": "Metered kWh against a baseline"
  },
  {
   "key": "maintenance",
   "lever": "Maintenance cost",
   "lowPct": 10,
   "highPct": 15,
   "of": "lower reactive maintenance",
   "how": "Condition alerts and fewer emergency call-outs",
   "measuredBy": "Work order cost and count"
  },
  {
   "key": "monitoring",
   "lever": "Monitoring effort",
   "lowPct": 30,
   "highPct": 40,
   "of": "less manual monitoring time",
   "how": "AI alerts replace continuous screen watching across 517 cameras",
   "measuredBy": "Operator hours per alert handled"
  },
  {
   "key": "response",
   "lever": "Incident handling",
   "lowPct": 40,
   "highPct": 60,
   "of": "faster response and investigation",
   "how": "One timeline, digital SOPs and auto-dispatch",
   "measuredBy": "Mean time to detect and resolve"
  },
  {
   "key": "footfall",
   "lever": "Footfall and dwell time",
   "lowPct": 2,
   "highPct": 5,
   "of": "higher footfall",
   "how": "Faster parking, shorter queues, better comfort and cleaner washrooms",
   "measuredBy": "Entrance counts and dwell analytics"
  }
 ]
}
```

### Before and after, module tags

- `incident.comparison` (section 1) is filled when the incident closes. Show its `label`.
- `module` is on every evidence row, step, rule and `loop[].modules`. `GET /api/meta` explains each module.

### S!a

- New intent `prevent`: "Is there a repeat pattern in the parking queue?", "Which problems keep happening?". It answers from the same pattern finder.
- Fixed: "Which washroom should be cleaned next?" no longer lists a washroom that is being cleaned first. Those rows now come last.

`POST /api/assistant` with `{"question":"Is there a repeat pattern in the washrooms?"}`, 200:

```json
{
 "question": "Is there a repeat pattern in the washrooms?",
 "intent": "prevent",
 "answered": true,
 "evidence": [
  { "label": "INC-A0003", "value": "Monday 30 Nov, 13:05", "unit": "Washroom TF" },
  { "label": "INC-A0007", "value": "Monday 7 Dec, 13:15", "unit": "Washroom TF" },
  { "label": "INC-0002", "value": "Monday 14 Dec, 13:10", "unit": "Washroom TF" }
 ],
 "charts": [],
 "actions": [
  { "type": "openIncident", "id": "INC-A0003", "label": "Open INC-A0003" },
  { "type": "openIncident", "id": "INC-A0007", "label": "Open INC-A0007" },
  { "type": "openIncident", "id": "INC-0002", "label": "Open INC-0002" }
 ],
 "text": "Washroom needs attention, Monday 14 Dec at 13:10. This also happened on 2 earlier Mondays, starting between 13:05 and 13:15. In common: Washroom TF; a clean was missed and the exhaust fan had stopped; visits to this washroom 29% above the same hour on other days. My advice: On Mondays at 12:30: add a fixed clean and check that the exhaust fans run. Estimate: a clean at 12:30 resets the visit count before the peak, so the odour index should stay under its limit. It would avoid about 44 minutes of incident time each time.",
 "askedAt": "2026-12-19T19:02:00+05:30",
 "simulated": true,
 "engine": "rule-based"
}
```

## 8. Crowding and loitering stories, routine tasks

Two more scenarios, listed by `GET /api/scenarios` and started by `POST /api/scenarios/:id/trigger` with `{"autoJump":true}`. Both have the five-step loop, evidence, cameras, before and after, and PREVENT.

| id | detection rule | steps |
|---|---|---|
| `atrium-crowding` | `crowd-zone-density` (95% of the comfort limit) | check cameras, approve, send stewards, hold inflow at the escalators, watch and release |
| `entrance-loitering` | `security-entrance-dwell` (new rule, 8 min, 3 to 30) | live view, approve, guard asks politely whether help is needed, note the outcome |

The loitering rule measures time and place only. Nobody is identified and appearance is not described.

The stored history now holds earlier crowding (Saturdays) and loitering (Wednesdays) incidents, so `GET /api/cameras/events?type=crowding` and `?type=loitering` return them with their `incidentId`. The recorded week has 10 incidents (was 8), so incident ids in the older examples have shifted.

After a reset every staff role has at least one open task: roles with nothing else get one routine `maintenance` ticket (`P3`, id `TKT-P....`) in `GET /api/staff/tasks?role=`.

## Building operations and security analytics (added 24 Dec 2026)

- `GET /api/building`: `power` (source `grid|dg|ups`, load, shed, generators with status `standby|running|cooling|failed`, load, fuel), `lighting` by floor, plant lists (chillers, towers, pumps, ahus, fcus, tanks, stp, lifts, escalators, firePanels, ups) and the control `log`. All assumed and simulated.
- `POST /api/lighting` `{ level: <floor id>|'all', percent: 40..100, role }`: facility or mall manager only (demo role check, not authentication). Returns the same view as `/api/building`.
- `GET /api/security/analytics`: each thing the video analytics watch for, with its rule, count in 24 h and any active incident.
- Scenario `power-failure` and rule `power-supply` were added.

## Advice

Cards worked out from stored readings. Every threshold is a rule of category `advice` (`GET /api/rules?category=advice`), except the repeat
patterns (`prevent-min-occurrences`) and the overstay limit. No card when the readings do not cross a rule.

### GET /api/advice

```ts
interface Advice { id: string; area: 'security'|'lighting'|'power'|'dg'|'parking'|'comfort'|'washrooms'|'crowd'|'tenants'|'footfall'
  title: string; readings: { label: string; value: number|string; unit?: string }[]; effect: string /* starts with "Estimate:" */
  role: StaffRole; who: string; dueAt: string; urgency: 'high'|'medium'|'low'; rule: string
  status: 'proposed'|'approved'|'done'; ticketId?: string; approvedAt?: string; approvedBy?: StaffRole; doneAt?: string
  outcome?: { worked: boolean|null /* null = too early to tell */; text: string } }
```

`{ advice: Advice[]; note: string; simulated: true }`, ranked by area (security first), then urgency, then `dueAt`.

### POST /api/advice/:id/approve

Body `{ role }`: the card's role or `mall-manager`. Creates a ticket of kind `advice` (ids `TKT-A0001`) due at `dueAt`. Returns 201
`{ advice }`; 403 for another role, 404 when the card is gone, 409 when already approved. Completing the ticket applies the change in the
simulation (dims the lights, refills the tank and so on), and `outcome` then compares the readings before and after.

Daily and weekly reports now carry a `Recommendations` section: the advice open at the time of asking.

### GET /api/tenant/:unitId/advice

"For your shop". Only that unit's figures; other stores appear only as `compare.category`, an average of three or more, without names.
409 for a unit that is not trading.

```ts
interface Shop { unitId: string; zoneId: string
  cards: { id: string; title: string; readings: Advice['readings']; effect: string; who: string; dueAt: string; status: Advice['status']; ticketId?: string; outcome?: Advice['outcome'] }[]
  compare: { youPct: number; mallPct: number; category: null | { stores: number; changePct: number } }   // visitors, week on week
  week: { date: string; weekday: string; visitors: number; busiestHour: number; atBusiest: number }[]      // the coming seven days as each weekday usually goes
  requests: { total: number; onTime: number; late: number; open: number }; validation: { total: number; today: number; week: number } }
```

`{ shop: Shop }`. `POST /api/tenant/:unitId/advice/:card/approve` puts the card on the shop's list (the `comfort` card raises an HVAC ticket
instead); `POST .../done` marks the shop's own task done. Both return `{ advice }`.

### GET /api/parking/stays

Time parked, overstays, monthly passes and today's traffic. From 23:30 to 05:00 the overstay list holds every visitor vehicle still inside.
Registered and valid pass vehicles are left out; vehicles whose exit was not read are listed apart.

```ts
interface ParkingStays {
  overstays: { limitHours: number; afterClosing: boolean; count: number; list: { plate: string; kind: 'car'|'twoWheeler'; zoneId: string; zoneName: string; enteredAt: string; minutes: number; tag: 'read'|'none'|'mismatch' }[] /* 20 longest */ }
  exitNotRead: { plate: string; zoneName: string; enteredAt: string; leftAt: string }[]
  passes: { noticeDays: number; passes: { id: string; plate: string; until: string; daysLeft: number; status: 'active'|'expiring'|'expired'; parkedNow: boolean }[] }
  report: { entries: number; left: number; averageStayMin: number|null; stays: { label: string; visits: number }[] }
  sources: { fromOperator: string[]; added: string[] }; simulated: true }
```

ANPR reads now carry `tag` (FASTag read, none, or tag not matching the plate) and `pass`; gates carry `exitQueue` and `exitPerMin`.
