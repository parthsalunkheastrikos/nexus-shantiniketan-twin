// Which S!aP module does what. Used to tag evidence rows, steps and the five-step loop.

export const MODULES = [
  { id: 'Konnekt', does: 'Connects the existing cameras, parking, building and service systems' },
  { id: 'Datalake', does: 'Keeps one time-stamped history of all of them' },
  { id: 'ML & AI Central', does: 'Video analytics, forecasts, baselines and detection rules' },
  { id: 'BPM', does: 'Procedures, approvals, dispatch, tickets and SLA' },
  { id: 'Viz & AstriVerse', does: 'Dashboards and the 3D twin' },
  { id: 'Agentic (S!a)', does: 'Answers questions, finds repeat patterns and advises' },
  { id: 'Sys Admin', does: 'Roles, permissions and the change log' },
]

const ANALYSED = new Set(['Video analytics', 'Entry camera analytics', 'Camera health', 'Video search', 'Forecast', 'ML baseline'])
const WORKFLOW = new Set(['Tenant portal'])

/** @param {string} system the `system` of an evidence row */
export const moduleOf = (system) => (ANALYSED.has(system) ? 'ML & AI Central' : WORKFLOW.has(system) ? 'BPM' : 'Konnekt')

/** The five-step loop, in the words of the site visit report. */
export const LOOP = [
  { key: 'what', title: 'What went wrong', modules: ['Konnekt', 'ML & AI Central'] },
  { key: 'when', title: 'When it went wrong', modules: ['Datalake'] },
  { key: 'how', title: 'How it went wrong', modules: ['Datalake', 'ML & AI Central'] },
  { key: 'tackle', title: 'How we tackle it', modules: ['BPM'] },
  { key: 'prevent', title: 'How we prevent it', modules: ['Agentic (S!a)'] },
]
