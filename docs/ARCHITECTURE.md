# Nexus Shantiniketan twin: architecture and contracts

The digital twin is the product. Everything else hangs off it. This file is the contract between builders:
change it only through the orchestrator.

## 1. What must be true

1. A visitor who knows the mall recognises it, outside and inside, within two seconds.
2. Every store is clickable, on every level, and opens the right information.
3. All seven use cases are played out *in the twin* (camera flies there, objects react), not only in charts.
4. Runs offline from `run.bat` on a laptop. No CDN, no remote fonts, no map tiles, no external API.
5. Anything simulated says so. Real: geometry, unit numbers, tenant names (Feb-2024 plan plus later sources).
   Simulated: all telemetry, people, vehicles, tickets, tenant contacts and sales figures. No fake phone numbers or named people:
   use roles ("Store manager", "HVAC technician 2").

## 2. Pipeline: one source of truth

    refs/plans/*.jpg --digitise--> data/mall.json --> blender/build_*.py --> app/public/models/*.glb (+ lightmaps)
                                        |--> app/server (simulator uses the same ids)
                                        '--> app/src    (picking, labels, panels, heatmaps use the same ids)

Nobody hard-codes geometry or ids that exist in `data/mall.json`.

## 3. Coordinates and scale

- Units are metres. 2D points are `[e, n]`: e = east, n = north. Origin = centre of the FF central bridge crossing.
- Heights are relative to UG floor = 0.0 (site datum 890.90).
- three.js: `x = e, y = height, z = -n`. Blender: `x = e, y = n, z = height` (the glTF exporter's +Y up gives exactly the three.js mapping).
- Plan images are drawn at different page offsets, so each level has its own pixel-to-metre transform.
  Scale differs per sheet, 6.41 to 6.91 px/m: use `meta.scalePxPerM` in data/mall.json (fitted to the column grid, RMS under 0.1 m; Toastina's
  printed 39'8" x 42'10" confirms it). The printed scale bar is WRONG: ignore it. OSM draws the mall 3% wider; mall.json wins.

| Level id | Plan | Floor height (m) | Floor-to-floor |
|---|---|---|---|
| LG | Lower Ground | -5.4 | 5.4 |
| UG | Upper Ground | 0.0 | 4.5 |
| FF | First | 4.5 | 4.5 |
| SF | Second | 9.0 | 4.5 |
| TF | Third | 13.5 | 4.5 |
| 4F | Fourth | 18.0 | 6.6 |
| RF | Terrace | 24.6 | - |

## 4. `data/mall.json`

```ts
type P = [number, number]            // [e, n] metres, polygons counter-clockwise, not closed
interface Mall {
  meta: { name: string; units: 'm'; planRevision: 'Feb-24'; scalePxPerM: Record<LevelId, number>; notes: string[] }
  levels: Level[]
  units: Unit[]
  areas: Area[]
  assets: Asset[]                    // seeded by code, not digitised; see section 5
}
type LevelId = 'LG'|'UG'|'FF'|'SF'|'TF'|'4F'|'RF'
interface Level { id: LevelId; name: string; floor: number; height: number; outline: P[]; voids: P[][]; columns: P[]
  walls: P[][] /* solid exterior wall polylines */ }
interface Unit {
  id: string                         // slug: 'UG-014', 'FF-002-004', 'LG-K1', 'TF-KT7-8'
  unitNo: string                     // as printed: 'UGF 014'
  name: string; category: Category; level: LevelId
  polygon: P[]; areaSqft: number     // printed area
  frontage: [P, P][]                 // edges that open on the mall passage (shopfront goes here)
  kiosk: boolean; anchor: boolean
  status: 'operational'|'vacant'|'fitout'|'handover'|'termination'
  source: 'plan-feb24'|'later-source'; note?: string
}
type Category = 'fashion'|'beauty'|'jewellery'|'electronics'|'food'|'anchor'|'entertainment'|'home'|'services'|'kids'
interface Area { id: string; level: LevelId; polygon: P[]; label?: string; bearing?: number
  kind: 'passage'|'bridge'|'atriumVoid'|'steps'|'toilet'|'service'|'liftCore'|'stair'|'escalator'|'lobby'|'parking'|'ramp'|'outdoor'|'seating'|'auditorium'|'pool'|'garden'|'office' }
interface Asset { id: string; type: AssetType; level: LevelId; at: P; h: number; heading?: number; label: string; zone?: string; meta?: Record<string, unknown> }
type AssetType = 'camera'|'nvr'|'ahu'|'chiller'|'coolingTower'|'pump'|'dg'|'meter'|'lift'|'escalator'|'washroom'|'parkingZone'|'gate'|'securityLane'|'signage'|'sensor'
```

## 5. Assets (client numbers are fixed)

517 cameras on 9 NVRs, 12 lifts, 18 escalators/travelators, 1,385 car and 1,000 two-wheeler bays. There is no BMS today,
so equipment counts beyond these are our assumption and are labelled "assumed" in the UI.

## 6. Runtime

- `app/server/index.mjs`: Node, Express + ws on 127.0.0.1:4180. Serves `app/dist`, REST under `/api`, stream at `/ws`.
  Deterministic simulator (seeded), simulated clock with speed control, scenario engine. The UI never calls Math.random for data.
- `app/src`: Vite, React 19, R3F, drei, zustand, Tailwind 4. Dev port 5180.

## 7. Ownership (two writers never touch the same files)

| Area | Paths |
|---|---|
| Plan digitising | `tools/digitise/`, `data/mall.json`, `docs/research/digitise-*` |
| Blender | `blender/`, `app/public/models/`, `app/public/lightmaps/` |
| Simulator | `app/server/`, `data/assets.seed.mjs`, `docs/API.md` |
| Web | `app/src/` |
| Orchestrator | everything else, all reviews |
