// Demo roles. There are no passwords: the UI states which role is acting and the server checks that the
// role may do it. This shows the workflow; it is NOT authentication.
export const ROLES = [
  { id: 'mall-manager', name: 'Mall manager', staff: true, team: 'Nexus' },
  { id: 'command-centre', name: 'Command centre operator', staff: true, team: 'Nexus' },
  { id: 'security-lead', name: 'Security lead', staff: true, team: 'Nexus' },
  { id: 'cctv-operator', name: 'CCTV operator', staff: true, team: 'Nexus' },
  { id: 'guard', name: 'Security guard', staff: true, team: 'Nexus' },
  { id: 'first-aider', name: 'First aider', staff: true, team: 'Nexus' },
  { id: 'facility-manager', name: 'Facility manager', staff: true, team: 'Nexus' },
  { id: 'hvac-technician', name: 'HVAC technician', staff: true, team: 'Nexus' },
  { id: 'electrician', name: 'Electrician', staff: true, team: 'Nexus' },
  { id: 'plumber', name: 'Plumber', staff: true, team: 'Nexus' },
  { id: 'housekeeping-lead', name: 'Housekeeping lead', staff: true, team: 'Nexus' },
  { id: 'housekeeping', name: 'Housekeeping', staff: true, team: 'Nexus' },
  { id: 'parking-supervisor', name: 'Parking supervisor', staff: true, team: '360 Info Solutions' },
  { id: 'parking-marshal', name: 'Parking marshal', staff: true, team: '360 Info Solutions' },
  { id: 'tenant', name: 'Store manager', staff: false, team: null },
]

export const ROLE_IDS = ROLES.map((r) => r.id)
export const STAFF_IDS = ROLES.filter((r) => r.staff).map((r) => r.id)
export const roleName = (id) => ROLES.find((r) => r.id === id)?.name ?? id
export const teamOf = (id) => ROLES.find((r) => r.id === id)?.team ?? null
/** The mall manager may stand in for any role. */
export const mayActAs = (role, owner) => role === owner || role === 'mall-manager'
