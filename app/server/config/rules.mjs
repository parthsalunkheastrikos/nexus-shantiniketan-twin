// Glass Box: every threshold the simulation acts on, in plain language. The defaults are our assumptions.
import { PARKING_STORY as P } from './story.mjs'

const AI = 'ML & AI Central'

/**
 * @typedef {{ id: string, name: string, category: string, module: string, owner: string, scenarioId: string|null, unit: string,
 *   threshold: number, min: number, max: number, step: number, logic: (v: number) => string }} RuleDef
 * `owner` is the role that may change it; the mall manager may change every rule.
 */

/** @type {RuleDef[]} */
export const RULES = [
  { id: 'parking-road-spill', name: 'Parking queue reaches the road', category: 'parking', module: AI, owner: 'parking-supervisor', scenarioId: 'parking-queue', unit: 'cars', threshold: 25, min: 5, max: 60, step: 1,
    logic: (v) => `Raise an alert when ${v} or more cars wait at ${P.entry}. The entry lane holds ${P.laneHolds}; the rest stand on ${P.road}.` },
  { id: 'parking-queue-start', name: 'Parking queue begins', category: 'parking', module: AI, owner: 'parking-supervisor', scenarioId: 'parking-queue', unit: 'cars', threshold: 3, min: 1, max: 20, step: 1,
    logic: (v) => `Write "queue begins" on the timeline when ${v} or more cars wait at ${P.entry}. No alert yet.` },
  { id: 'parking-level-full', name: 'Parking level counts as full', category: 'parking', module: 'Konnekt', owner: 'parking-supervisor', scenarioId: null, unit: '%', threshold: 96, min: 70, max: 100, step: 1,
    logic: (v) => `Stop sending cars to a level when ${v}% of its bays are taken. The last bays are hard to find.` },
  { id: 'crowd-lane-forecast', name: 'Security queue forecast', category: 'crowd', module: AI, owner: 'security-lead', scenarioId: 'lane-queue', unit: 'people', threshold: 40, min: 10, max: 150, step: 5,
    logic: (v) => `Ask for one more lane when the south entrance queue will reach ${v} people in ten minutes.` },
  { id: 'crowd-zone-density', name: 'Area is crowded', category: 'crowd', module: AI, owner: 'security-lead', scenarioId: 'atrium-crowding', unit: '% of comfort limit', threshold: 95, min: 50, max: 150, step: 5,
    logic: (v) => `Log a crowding event when an area holds more than ${v}% of its comfort limit.` },
  { id: 'security-entrance-dwell', name: 'Long stay near an entrance', category: 'security', module: AI, owner: 'security-lead', scenarioId: 'entrance-loitering', unit: 'min', threshold: 8, min: 3, max: 30, step: 1,
    logic: (v) => `Ask for a courtesy check when a person stays near an entrance for ${v} minutes. Time and place only; nobody is identified.` },
  { id: 'security-unattended-object', name: 'Unattended object', category: 'security', module: AI, owner: 'security-lead', scenarioId: 'unattended-bag', unit: 's', threshold: 120, min: 30, max: 600, step: 10,
    logic: (v) => `Raise an alert when an object has not moved for ${v} seconds and nobody stands beside it.` },
  { id: 'safety-person-down', name: 'Person on the floor', category: 'safety', module: AI, owner: 'security-lead', scenarioId: 'slip-fall', unit: 's', threshold: 10, min: 5, max: 120, step: 5,
    logic: (v) => `Raise an alert when a person stays on the floor for ${v} seconds.` },
  { id: 'security-restricted-area', name: 'Person in a restricted area', category: 'security', module: AI, owner: 'security-lead', scenarioId: 'after-hours-intrusion', unit: 's', threshold: 10, min: 5, max: 120, step: 5,
    logic: (v) => `After closing time, raise an alert when a person is in the plant area for ${v} seconds.` },
  { id: 'security-camera-view', name: 'Camera view blocked', category: 'security', module: AI, owner: 'security-lead', scenarioId: 'camera-tampered', unit: 's', threshold: 30, min: 10, max: 300, step: 5,
    logic: (v) => `Raise an alert when a picture has not matched its reference for ${v} seconds while the signal is up.` },
  { id: 'power-supply', name: 'Utility supply lost', category: 'building', module: 'Konnekt', owner: 'facility-manager', scenarioId: 'power-failure', unit: 's', threshold: 15, min: 10, max: 60, step: 5,
    logic: (v) => `Raise an alert when the utility supply has been lost for ${v} seconds.` },
  { id: 'comfort-temperature', name: 'Area too warm', category: 'building', module: AI, owner: 'facility-manager', scenarioId: 'food-court-warm', unit: '°C', threshold: 26, min: 24.5, max: 30, step: 0.5,
    logic: (v) => `Raise an alert when the food court reaches ${v} °C. Reports count any area at or above it as warm.` },
  { id: 'comfort-co2', name: 'Air is stale', category: 'building', module: AI, owner: 'facility-manager', scenarioId: null, unit: 'ppm', threshold: 1100, min: 700, max: 2000, step: 50,
    logic: (v) => `Count an area as stale when CO2 is above ${v} ppm.` },
  { id: 'washroom-odour', name: 'Washroom odour', category: 'housekeeping', module: AI, owner: 'housekeeping-lead', scenarioId: 'washroom-odour', unit: 'index 0-100', threshold: 60, min: 30, max: 90, step: 5,
    logic: (v) => `Raise an alert when the odour index of a washroom reaches ${v}.` },
  { id: 'washroom-visits', name: 'Clean a washroom after use', category: 'housekeeping', module: 'BPM', owner: 'housekeeping-lead', scenarioId: null, unit: 'visits', threshold: 180, min: 50, max: 400, step: 10,
    logic: (v) => `Clean a washroom after ${v} visits, or after two and a half hours if that comes first.` },
  { id: 'energy-chiller-excess', name: 'Chiller wastes power', category: 'energy', module: AI, owner: 'facility-manager', scenarioId: 'chiller-drift', unit: '%', threshold: 12, min: 4, max: 40, step: 1,
    logic: (v) => `Raise an alert when a chiller uses ${v}% more power than a healthy one for the same cooling.` },
  { id: 'tenant-footage-window', name: 'Longest footage request', category: 'tenant', module: 'Sys Admin', owner: 'security-lead', scenarioId: 'footage-request', unit: 'hours', threshold: 4, min: 1, max: 24, step: 1,
    logic: (v) => `A tenant may ask for at most ${v} hours of footage in one request. Every request opens an incident and needs approval.` },
  { id: 'tenant-share-hours', name: 'Footage link expires', category: 'tenant', module: 'Sys Admin', owner: 'security-lead', scenarioId: null, unit: 'hours', threshold: 72, min: 1, max: 168, step: 1,
    logic: (v) => `A shared footage link stops working after ${v} hours.` },
  { id: 'tenant-validation-spend', name: 'Purchase for parking validation', category: 'tenant', module: 'BPM', owner: 'parking-supervisor', scenarioId: null, unit: '₹', threshold: 500, min: 0, max: 10000, step: 50,
    logic: (v) => `Validate a customer's parking when the bill is ₹${v} or more.` },
  { id: 'rounds-grace', name: 'Missed checkpoint', category: 'security', module: 'BPM', owner: 'security-lead', scenarioId: null, unit: 'min', threshold: 10, min: 1, max: 60, step: 1,
    logic: (v) => `Raise an alert when a checkpoint is ${v} minutes late.` },
  { id: 'prevent-min-occurrences', name: 'Repeat pattern', category: 'management', module: 'Agentic (S!a)', owner: 'mall-manager', scenarioId: null, unit: 'incidents', threshold: 3, min: 2, max: 10, step: 1,
    logic: (v) => `Call it a pattern when the same kind of incident happened ${v} times or more and shares a day or time and a place or cause.` },
]
