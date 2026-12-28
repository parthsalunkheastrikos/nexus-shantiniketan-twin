import type { Clock, Incident, Marker, Readings, Ticket } from './types'

/** Latest readings for the frame loop. Plain object, mutated in place: reading it never causes a React render. */
export const live: { readings: Readings; markers: Marker[]; clock: Clock | null } = { readings: {}, markers: [], clock: null }
export type { Incident, Ticket }
