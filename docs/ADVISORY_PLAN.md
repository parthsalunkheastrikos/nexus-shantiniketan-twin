# Coverage check, parking answers and advisory design

Status: written 2026-12-29, to be built in a cloud session. Nothing here is built.

## For the session that builds this

- Read AGENTS.md (commands, rules) and docs/ARCHITECTURE.md and docs/API.md. Build section 5 in order, one branch
  and pull request per step. Ask before adding a dependency.
- Not in git, so not available to you: docs/briefs, docs/research, refs/ and the site visit report. This file
  holds what you need from them.
- Rules from those: everything simulated says so; no real names, faces or identities; every control action
  needs a visible approval; advice is computed from data, never canned; there is no Basement 3; no language
  model and no internet requests at run time.
- Start from: server/assistant/ (S!a, reports), server/insight/pattern.mjs (existing advice),
  server/config/rules.mjs (Glass Box rules), server/sim/parking.mjs (no exit lanes yet),
  src/ui/panels/ and src/pages/TenantPage.tsx. Paths are under app/.
- Defaults until the user says otherwise: approach A; integrate with Park+ and 360 Info Solutions, replace
  neither; find-my-car shows level and zone, not a bay; overstay limit 4 h.

Checked by reading the server and main screens, asking S!a questions on a running server, and running the
tests (139 server, 32 app, typecheck: all pass). Screens were not looked at again in a browser.

## 1. What the client wants

The report's promise is one layer above the systems they already have, which ties events together, says what
happened, when and why, sends it to the right person and **advises before it happens again**. It replaces
nothing (360 Info Solutions keeps running parking).

The gap: the twin monitors and reacts well. It hardly advises.

Asked on the running demo:

| Question | What S!a did |
|---|---|
| What should I focus on today? | Refused |
| What should we do before this weekend? | Refused |
| Which store needs attention? | Refused |
| Has any car been parked for more than 4 hours? | Refused |
| Which tenants are losing visitors? | Gave the mall's footfall |
| How can we increase footfall? | Gave the mall's footfall |
| How can we save energy? | Gave kWh used, no saving advice |

The only real advice today is the PREVENT step (after an incident has happened) and one line in the tenant
portal (busiest and quietest hour).

## 2. Coverage

| Use case | Built (simulated) | Missing |
|---|---|---|
| 1 Video and analytics | wall, search over 9 recorders, person search, 5 alert kinds, camera health | advice: repeat hotspots, weak cameras, recorder space |
| 2 Parking and entry | bays by level, entry queues, plate reads, find by plate, signs, supervisor and guard tasks | exit queues, FASTag, time parked, overstay, pass expiry, find-my-car for the customer, traffic and stay reports |
| 3 BMS and energy | plant, lighting, power, DG, follow-visitors comparison, anomaly | ranked savings and maintenance advice |
| 4 Tenant portal | footage with approval and audit, plates, validation, tickets with SLA, footfall | real advice |
| 5 Washrooms | sensors, QR ticket, staff task | rostering and restock forecast |
| 6 Crowd | counts, lane alert, heatmap, dwell | weekend forecast, leasing and events advice |
| 7 Command centre | incident loop, S!a, daily and weekly reports | advice in S!a and reports; warning BEFORE the repeat |

Report items also open: customer guidance on a phone (5.1), new income from parking and media (benefit 8).

## 3. Parking

### How a car is identified

| Method | Gives | Does not give | Hardware |
|---|---|---|---|
| General CCTV | a car is there, picture for evidence | a reliable plate, identity | existing |
| ANPR camera at each lane | plate, in and out time, cars and two-wheelers | which bay | dedicated camera and light (report: new, partner supplied) |
| FASTag reader | tag id; plate and class by bank lookup; payment | two-wheelers; which bay | reader, acquirer onboarding |
| Aisle cameras or bay sensors | which zone or bay | identity (sensors) | new, the costly option |

- General CCTV alone is not enough.
- Recommended: FASTag for payment and identity, ANPR at the same lane as a cross-check and for
  two-wheelers and cars with no working tag. A tag that does not match the plate is flagged (card misuse).
- The demo's "find my car" shows an exact bay. Gate reads cannot know that. Either say the bay needs
  guidance cameras (later phase), or show level/zone only and let the driver scan a pillar QR (no hardware).
- FASTag parking flow: [NPCI NETC parking](https://www.npci.org.in/PDF/netc/NETC_FASTag_Parking.pdf). The
  plate lookup is documented for tolls; that parking works the same is an inference to confirm with the operator.

### Overstay

Time parked = now minus the entry read. A visible rule (default 4 h, adjustable) flags it; registered staff
and tenant plates are left out; still inside after closing goes to security with the entry picture. A car
whose exit was not read is listed separately, not called an overstay. Repeat weekday long-stayers lead to
advice (for example a higher rate after 4 h).

### Park+

The pasted Park+ text reads as a case study where Park+ fitted RFID readers and a dashboard. To confirm:
is it installed here, and how does it relate to 360 Info Solutions? (docs/research/facts.md also names
"Secure Parking" from a public listing.)

Recommendation: integrate, do not compete. If they already have it, offering FASTag entry and a collections
dashboard as ours offers them what they own.

| Park+ benefit | In the twin now | Proposed |
|---|---|---|
| No ticket or cash | no | show FASTag reads from the parking feed |
| Faster daily closing audit | no | collections summary from the feed |
| Shorter exit queues | no, exits have no queue | model exit lanes, forecast, advise |
| Monthly passes tied to FASTag | plate list only | passes with expiry and 7-day notice |
| Online renewal | no | stays with the operator; show status |
| Real-time insights | occupancy only | traffic, stay length, repeat visits |

What S!aP adds on top: road spill seen on camera, signs, security and marshals dispatched, a car's time
linked to incidents and footage, tenant validation, and advice. Demographics are left out: the report says
no identities.

## 4. Advice

### Approaches

| | Approach | Trade-off |
|---|---|---|
| A (recommended) | Rule-based advisor over stored history and current state | works offline, every rule visible (Glass Box), testable; phrasing is fixed |
| B | A language model writes the advice | flexible; needs internet and a key, can invent, conflicts with "data stays with Nexus" |
| C | Fixed tips on each panel | quick; canned text, which the report requirements rule out |

### Each advice card

What to do, why (the readings), expected effect (marked estimate), who, by when, **Approve** (creates the
task), and afterwards whether it worked. Ranked by urgency and effect. No card when the data does not
support one. Rules are listed with the other Glass Box rules.

### Management and staff, security first

| Source | Extract | Advice |
|---|---|---|
| Video events | hotspots by place and hour | move a guard or round there, before the hour |
| Recorders and camera health | space used, repeat faults | replace camera, plan storage |
| Lighting, power, DG, chillers | waste, drift, fuel and test state | schedule change with estimated saving; service before failure |
| Incident history | repeat patterns | warning the morning before, not after |
| Parking | exit queue, overstay, level filling | open a lane, turn signs early, tariff step |
| People counts | forecast by weekday and hour | lane and cleaner roster |
| Washrooms | visits, soap and tissue rate | restock before the peak |
| Zones and units | passing people, dwell, vacant units | where to put events, kiosks, leasing |
| Tickets and comfort | late, repeated, by tenant | which tenants to call before renewal |

### Tenants (own data only, peers only as an average of 3 or more)

- Is it me or the mall: your change against mall and category change.
- Staffing by day and hour; best slot for an offer.
- Expected busy days, so staff arrive early and stock up.
- Comfort warning for your area before you complain.
- Your requests: on time or late.
- Parking validation: how often your customers used it.

## 5. Order

1. Advisor engine, a management "What to do" screen (security first), S!a answers for the refused questions,
   recommendations in daily and weekly reports.
2. Tenant "For your shop".
3. Parking: FASTag and ANPR reads, exit lanes, time parked and overstay, passes, customer find-my-car.

## 6. Ask the mall

- Who runs what: 360 Info Solutions, Park+, others? Is there an API or export?
- Which lanes have FASTag readers and ANPR cameras, at entry and exit?
- Do they want an overstay limit, and a tariff step?
- Retention period and notice for plates and footage. The DPDP Rules' main duties start in May 2027 by
  [published timelines](https://www.legal500.com/firms/237811-saga-legal/c-india/news-and-developments/the-privacy-timer-starts-now-analysing-the-dpdp-rules-and-its-18-month-countdown); confirm with their legal team.
- Storefront counting: tenant footfall is modelled today and would need a camera view or counter per front.
