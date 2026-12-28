// The indicative impact table of the site visit report, section 8. Static on purpose: nothing here is measured,
// and nothing in the simulation may be presented as proof of it.
const row = (key, lever, low, high, of, how, measuredBy) => ({ key, lever, lowPct: low, highPct: high, of, how, measuredBy })

export const IMPACT = {
  label: 'Indicative, to be confirmed in the baseline study', measured: false,
  source: 'Astrikos site visit report, December 2026, section 8',
  basis: 'Based on typical results for connected building and video intelligence programmes.',
  levers: [
    row('energy', 'Energy saving (HVAC and lighting)', 10, 20, 'of HVAC and lighting energy', 'Occupancy-linked control, schedule optimisation and fault detection', 'Metered kWh against a baseline'),
    row('maintenance', 'Maintenance cost', 10, 15, 'lower reactive maintenance', 'Condition alerts and fewer emergency call-outs', 'Work order cost and count'),
    row('monitoring', 'Monitoring effort', 30, 40, 'less manual monitoring time', 'AI alerts replace continuous screen watching across 517 cameras', 'Operator hours per alert handled'),
    row('response', 'Incident handling', 40, 60, 'faster response and investigation', 'One timeline, digital SOPs and auto-dispatch', 'Mean time to detect and resolve'),
    row('footfall', 'Footfall and dwell time', 2, 5, 'higher footfall', 'Faster parking, shorter queues, better comfort and cleaner washrooms', 'Entrance counts and dwell analytics'),
  ],
}
