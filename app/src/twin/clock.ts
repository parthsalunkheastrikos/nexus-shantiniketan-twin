/** Simulated time of day in hours, written by the server client. Late afternoon until the simulator reports. */
let hours = 16.67
export const dayTime = () => hours
export function setDayTime(epochMs: number) { hours = (((epochMs / 3.6e6 + 5.5) % 24) + 24) % 24 }
